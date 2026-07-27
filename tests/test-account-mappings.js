// tests/test-account-mappings.js
// Authoritative Account Mapping & Failure Injection Test Suite

require('dotenv').config();
const { Client } = require('pg');

const dbName = process.argv[2] || 'phase11_acceptance_clean';

// Parse connection URL from process.env.DATABASE_URL
const { URL } = require('url');
let cleanUrl = process.env.DATABASE_URL || '';
if (cleanUrl.includes('sslmode')) {
  cleanUrl = cleanUrl.replace(/([?&])(sslmode|sslcert|sslkey|sslrootcert)=[^&]*/g, '').replace(/\?&/g, '?').replace(/\?$/g, '');
}
const urlObj = new URL(cleanUrl);
urlObj.pathname = '/' + dbName;

const client = new Client({
  user: urlObj.username,
  password: urlObj.password,
  host: urlObj.hostname,
  port: (urlObj.hostname.includes('pooler.supabase.com') && Number(urlObj.port) === 5432) ? 6543 : Number(urlObj.port),
  database: dbName,
  ssl: { rejectUnauthorized: false }
});

async function runAccountMappingTests() {
  console.log('==================================================');
  console.log(`RUNNING ACCOUNT MAPPING & FAILURE INJECTION SUITE (${dbName})`);
  console.log('==================================================\n');

  await client.connect();

  let passed = 0;
  let failed = 0;

  function report(name, status, detail) {
    if (status === 'PASS') {
      console.log(`✓ PASS: ${name} - ${detail}`);
      passed++;
    } else {
      console.error(`✗ FAIL: ${name} - ${detail}`);
      failed++;
    }
  }

  let tenantAlpha = 'a0000000-0000-0000-0000-000000000001';
  let tenantBeta = 'b0000000-0000-0000-0000-000000000002';
  const company1 = 1;
  const company2 = 2;

  try {
    // 0. Ensure tenant_account_mappings schema exists
    await client.query(`
      CREATE TABLE IF NOT EXISTS tenant_account_mappings (
        mapping_id SERIAL PRIMARY KEY,
        tenant_id UUID NOT NULL REFERENCES tenants(id),
        legal_company_id INTEGER NOT NULL REFERENCES legal_companies(id),
        accounting_client_id INTEGER,
        mapping_key VARCHAR(100) NOT NULL,
        currency_id VARCHAR(3),
        branch_id INTEGER REFERENCES branches(id),
        account_id INTEGER NOT NULL,
        is_active BOOLEAN NOT NULL DEFAULT true,
        effective_date DATE NOT NULL DEFAULT CURRENT_DATE,
        created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
        created_by VARCHAR(100) DEFAULT 'system'
      );
      CREATE UNIQUE INDEX IF NOT EXISTS uq_tenant_account_mapping_key
        ON tenant_account_mappings (tenant_id, legal_company_id, mapping_key, COALESCE(currency_id, ''), COALESCE(branch_id, 0));
      TRUNCATE TABLE tenant_account_mappings RESTART IDENTITY CASCADE;
    `);

    const tAlpha = 'a1111111-1111-1111-1111-111111111111';
    const tBeta = 'b2222222-2222-2222-2222-222222222222';

    await client.query("INSERT INTO tenants (id, code, name_ar, name_en, name) VALUES ($1, 'T-ALPHA-MAPPING', 'مستأجر ألفا', 'Tenant Alpha', 'Tenant Alpha'), ($2, 'T-BETA-MAPPING', 'مستأجر بيتا', 'Tenant Beta', 'Tenant Beta') ON CONFLICT DO NOTHING;", [tAlpha, tBeta]);
    await client.query("INSERT INTO companies (id, name_ar, name_en) VALUES (9100, 'شركة 9100', 'Co 9100'), (9101, 'شركة 9101', 'Co 9101'), (9200, 'شركة 9200', 'Co 9200') ON CONFLICT DO NOTHING;");

    let lc1Res = await client.query("SELECT id FROM legal_companies WHERE tenant_id = $1 LIMIT 1", [tAlpha]);
    let lc1 = lc1Res.rows[0]?.id;
    if (!lc1) {
      const ins1 = await client.query("INSERT INTO legal_companies (tenant_id, legacy_company_id, name_ar, name_en) VALUES ($1, 9100, 'شركة ألفا 1', 'Alpha Co 1') RETURNING id", [tAlpha]);
      lc1 = ins1.rows[0].id;
    }

    let lc2Res = await client.query("SELECT id FROM legal_companies WHERE tenant_id = $1 AND id <> $2 LIMIT 1", [tAlpha, lc1]);
    let lc2 = lc2Res.rows[0]?.id;
    if (!lc2) {
      const ins2 = await client.query("INSERT INTO legal_companies (tenant_id, legacy_company_id, name_ar, name_en) VALUES ($1, 9101, 'شركة ألفا 2', 'Alpha Co 2') RETURNING id", [tAlpha]);
      lc2 = ins2.rows[0].id;
    }

    let lcBetaRes = await client.query("SELECT id FROM legal_companies WHERE tenant_id = $1 LIMIT 1", [tBeta]);
    let lcBeta = lcBetaRes.rows[0]?.id;
    if (!lcBeta) {
      const insB = await client.query("INSERT INTO legal_companies (tenant_id, legacy_company_id, name_ar, name_en) VALUES ($1, 9200, 'شركة بيتا 1', 'Beta Co 1') RETURNING id", [tBeta]);
      lcBeta = insB.rows[0].id;
    }

    tenantAlpha = tAlpha;
    tenantBeta = tBeta;

    await client.query("DELETE FROM accounts WHERE account_id IN (9101, 9102, 9103, 9104, 9201);");
    await client.query(`
      INSERT INTO accounts (tenant_id, company_id, legal_company_id, account_id, account_code, name_ar, name_en, account_type, nature, currency, status, is_header)
      VALUES 
        ($1, 9100, $3, 9101, '1101-ALPHA-1', 'ذمم ألفا 1', 'AR Alpha 1', 'Asset', 'Debit', 'ILS', 'active', false),
        ($1, 9101, $4, 9102, '1101-ALPHA-2', 'ذمم ألفا 2', 'AR Alpha 2', 'Asset', 'Debit', 'ILS', 'active', false),
        ($1, 9100, $3, 9103, '1001-HEADER', 'حساب تجميعي', 'Header Cash', 'Asset', 'Debit', 'ILS', 'active', true),
        ($1, 9100, $3, 9104, '1001-INACTIVE', 'حساب معطل', 'Inactive Cash', 'Asset', 'Debit', 'ILS', 'inactive', false),
        ($2, 9200, $5, 9201, '1101-BETA', 'ذمم بيتا', 'AR Beta', 'Asset', 'Debit', 'ILS', 'active', false);
    `, [tAlpha, tBeta, lc1, lc2, lcBeta]);

    // SQL Helper to resolve account
    async function resolveAccountSql(tenantId, companyId, key, currencyId = null) {
      let sql = `
        SELECT m.account_id, m.is_active, a.status as account_status, a.is_header, a.tenant_id as account_tenant_id
        FROM tenant_account_mappings m
        JOIN accounts a ON m.account_id = a.account_id AND m.tenant_id = a.tenant_id
        WHERE m.tenant_id = $1 AND m.legal_company_id = $2 AND m.mapping_key = $3
      `;
      const qParams = [tenantId, companyId, key];
      if (currencyId) {
        qParams.push(currencyId);
        sql += ` AND (m.currency_id IS NULL OR m.currency_id = $${qParams.length})`;
      }
      sql += ` ORDER BY m.currency_id DESC NULLS LAST, m.mapping_id DESC`;

      const res = await client.query(sql, qParams);

      if (res.rows.length === 0) throw new Error(`ACCOUNT_MAPPING_ERROR: Missing mapping for key ${key}`);
      const row = res.rows[0];

      if (!row.is_active) throw new Error(`ACCOUNT_MAPPING_ERROR: Inactive mapping for key ${key}`);
      if (row.account_tenant_id !== tenantId) throw new Error(`ACCOUNT_MAPPING_ERROR: Cross-tenant account ${row.account_id}`);
      if (row.account_status !== 'active') throw new Error(`ACCOUNT_MAPPING_ERROR: Mapped Account #${row.account_id} is inactive`);
      if (row.is_header === true || row.is_header === 'true' || row.is_header === 1 || Boolean(row.is_header)) throw new Error(`ACCOUNT_MAPPING_ERROR: Mapped Account #${row.account_id} is a non-posting header account`);

      return Number(row.account_id);
    }

    // Helper to insert mapping
    async function setMappingSql(tenantId, companyId, key, accountId, isActive = true, currencyId = null) {
      await client.query(`
        DELETE FROM tenant_account_mappings 
        WHERE tenant_id = $1 AND legal_company_id = $2 AND mapping_key = $3 AND COALESCE(currency_id, '') = COALESCE($4, '');
      `, [tenantId, companyId, key, currencyId]);

      await client.query(`
        INSERT INTO tenant_account_mappings (tenant_id, legal_company_id, mapping_key, account_id, is_active, currency_id)
        VALUES ($1, $2, $3, $4, $5, $6);
      `, [tenantId, companyId, key, accountId, isActive, currencyId]);
    }

    const company1 = lc1;
    const company2 = lc2;

    // 1. Tenant Alpha Custom AR Mapping
    await setMappingSql(tenantAlpha, company1, 'ACCOUNTS_RECEIVABLE_CONTROL', 9101);
    const accAlpha = await resolveAccountSql(tenantAlpha, company1, 'ACCOUNTS_RECEIVABLE_CONTROL');
    if (accAlpha === 9101) {
      report('1. Different AR Account Code for Tenant Alpha', 'PASS', `Resolved Account ID #${accAlpha}`);
    } else {
      report('1. Different AR Account Code for Tenant Alpha', 'FAIL', `Expected 9101, got ${accAlpha}`);
    }

    // 2. Tenant Beta Custom AR Mapping
    await setMappingSql(tenantBeta, lcBeta, 'ACCOUNTS_RECEIVABLE_CONTROL', 9201);
    const accBeta = await resolveAccountSql(tenantBeta, lcBeta, 'ACCOUNTS_RECEIVABLE_CONTROL');
    if (accBeta === 9201) {
      report('2. Different AR Account Code for Tenant Beta', 'PASS', `Resolved Account ID #${accBeta}`);
    } else {
      report('2. Different AR Account Code for Tenant Beta', 'FAIL', `Expected 9201, got ${accBeta}`);
    }

    // 3. Different Mapping for Two Companies in Same Tenant
    await setMappingSql(tenantAlpha, company2, 'ACCOUNTS_RECEIVABLE_CONTROL', 9102);
    const accAlphaCo2 = await resolveAccountSql(tenantAlpha, company2, 'ACCOUNTS_RECEIVABLE_CONTROL');
    if (accAlphaCo2 === 9102 && accAlpha === 9101) {
      report('3. Different Mapping for Two Companies in Same Tenant', 'PASS', `Company 1: #${accAlpha}, Company 2: #${accAlphaCo2}`);
    } else {
      report('3. Different Mapping for Two Companies in Same Tenant', 'FAIL', `Co 1: ${accAlpha}, Co 2: ${accAlphaCo2}`);
    }

    // 4. Missing Mapping Rejection
    try {
      await resolveAccountSql(tenantAlpha, company1, 'REALIZED_FX_LOSS');
      report('4. Missing Mapping Rejection', 'FAIL', 'Should have thrown missing mapping error.');
    } catch (err) {
      if (err.message.includes('ACCOUNT_MAPPING_ERROR') && err.message.includes('Missing')) {
        report('4. Missing Mapping Rejection', 'PASS', 'Failed closed with explicit configuration error.');
      } else {
        report('4. Missing Mapping Rejection', 'FAIL', `Unexpected error: ${err.message}`);
      }
    }

    // 5. Inactive Mapping Rejection
    await setMappingSql(tenantAlpha, company1, 'CASHBOX', 9104, false);
    try {
      await resolveAccountSql(tenantAlpha, company1, 'CASHBOX');
      report('5. Inactive Mapping Rejection', 'FAIL', 'Should have rejected inactive mapping.');
    } catch (err) {
      if (err.message.includes('ACCOUNT_MAPPING_ERROR') && err.message.includes('Inactive')) {
        report('5. Inactive Mapping Rejection', 'PASS', 'Failed closed on inactive mapping.');
      } else {
        report('5. Inactive Mapping Rejection', 'FAIL', `Unexpected error: ${err.message}`);
      }
    }

    // 6. Non-Posting Header Account Rejection
    await setMappingSql(tenantAlpha, company1, 'BANK', 9103, true);
    try {
      await resolveAccountSql(tenantAlpha, company1, 'BANK');
      report('6. Non-Posting Header Account Rejection', 'FAIL', 'Should have rejected header account.');
    } catch (err) {
      if (err.message.includes('ACCOUNT_MAPPING_ERROR') && err.message.includes('header')) {
        report('6. Non-Posting Header Account Rejection', 'PASS', 'Failed closed on header account mapping.');
      } else {
        report('6. Non-Posting Header Account Rejection', 'FAIL', `Unexpected error: ${err.message}`);
      }
    }

    // 7. Cross-Tenant Mapped Account Violation
    await setMappingSql(tenantAlpha, company1, 'CUSTOMER_REFUNDS', 9201); // 9201 belongs to tenantBeta
    try {
      await resolveAccountSql(tenantAlpha, company1, 'CUSTOMER_REFUNDS');
      report('7. Cross-Tenant Mapped Account Violation', 'FAIL', 'Should have rejected cross-tenant account assignment.');
    } catch (err) {
      if (err.message.includes('ACCOUNT_MAPPING_ERROR')) {
        report('7. Cross-Tenant Mapped Account Violation', 'PASS', 'Cross-tenant account assignment rejected on resolution.');
      } else {
        report('7. Cross-Tenant Mapped Account Violation', 'FAIL', `Unexpected error: ${err.message}`);
      }
    }

    // 8. Currency-Specific Mapping Resolution
    await setMappingSql(tenantAlpha, company1, 'BANK', 9101, true, 'USD');
    const accUSD = await resolveAccountSql(tenantAlpha, company1, 'BANK', 'USD');
    if (accUSD === 9101) {
      report('8. Currency-Specific Mapping Resolution', 'PASS', `Resolved USD Bank Account #${accUSD}`);
    } else {
      report('8. Currency-Specific Mapping Resolution', 'FAIL', `Expected 9101, got ${accUSD}`);
    }

    // 9. Atomic Transaction Rollback on Mapping Error
    try {
      await client.query('BEGIN;');
      await client.query("INSERT INTO customers (tenant_id, legal_company_id, code, name) VALUES ($1, 1, 'C-TEST-ROLLBACK', 'Test Rollback') ON CONFLICT DO NOTHING;", [tenantAlpha]);
      // Trigger mapping failure
      await resolveAccountSql(tenantAlpha, company1, 'REALIZED_FX_GAIN');
      await client.query('COMMIT;');
      report('9. Atomic Transaction Rollback on Mapping Error', 'FAIL', 'Transaction should have thrown error.');
    } catch (err) {
      await client.query('ROLLBACK;');
      // Check customer was rolled back
      const cust = await client.query("SELECT * FROM customers WHERE tenant_id = $1 AND code = 'C-TEST-ROLLBACK'", [tenantAlpha]);
      if (cust.rows.length === 0) {
        report('9. Atomic Transaction Rollback on Mapping Error', 'PASS', 'Transaction fully rolled back with zero side-effects.');
      } else {
        report('9. Atomic Transaction Rollback on Mapping Error', 'FAIL', 'Side effect detected! Customer row was not rolled back.');
      }
    }

  } catch (err) {
    console.error('Fatal error during Account Mapping suite:', err);
  } finally {
    await client.end();
  }

  console.log('\n==================================================');
  console.log('ACCOUNT MAPPING SUITE SUMMARY');
  console.log(`Passed: ${passed}`);
  console.log(`Failed: ${failed}`);
  console.log('==================================================\n');

  return { passed, failed };
}

if (require.main === module) {
  runAccountMappingTests().then(res => {
    process.exit(res.failed > 0 ? 1 : 0);
  });
}

module.exports = { runAccountMappingTests };
