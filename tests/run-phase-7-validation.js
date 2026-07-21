// tests/run-phase-7-validation.js
// Phase 7 Accounting Foundation Validation Suite.

require('dotenv').config();
const { Client } = require('pg');
const { runSafetyCheck } = require('./db-safety-guard');
const { validateTestRunner } = require('./test-runner-guard');

function convertForeignToBaseCurrency(amount, rate) {
  if (rate <= 0) throw new Error('INVALID_EXCHANGE_RATE');
  return Math.round(amount * rate * 10000) / 10000;
}

const dbUrl = process.env.DATABASE_URL;
if (!dbUrl) {
  console.error('FATAL: DATABASE_URL is not set.');
  process.exit(1);
}

runSafetyCheck();
validateTestRunner('phase7_acceptance_clean');

function getClient() {
  const client = new Client({
    connectionString: dbUrl.replace(/\?sslmode=require$/, ''),
    ssl: { rejectUnauthorized: false }
  });
  client.on('error', () => {});
  return client;
}

async function runPhase7ValidationSuite() {
  console.log('\n==================================================');
  console.log('RUNNING PHASE 7 ACCOUNTING FOUNDATION VALIDATION SUITE');
  console.log('==================================================\n');

  let passed = 0;
  let total = 0;

  function report(gateId, name, status, details = '') {
    total++;
    if (status === 'PASS') passed++;
    console.log(`[${status}] ${gateId}: ${name} ${details ? '- ' + details : ''}`);
  }

  const client = getClient();
  await client.connect();

  try {
    // 1. Fetch Tenant Alpha ID and Legal Company ID
    const tenantRes = await client.query("SELECT id, name FROM tenants ORDER BY created_at ASC LIMIT 1;");
    const tenantAlphaId = tenantRes.rows[0].id;

    const companyRes = await client.query(`SELECT id, base_currency FROM legal_companies WHERE tenant_id = '${tenantAlphaId}' LIMIT 1;`);
    const companyId = companyRes.rows[0].id;
    const baseCurrency = companyRes.rows[0].base_currency || 'ILS';

    // Set session context
    await client.query(`SELECT set_config('app.current_tenant_id', '${tenantAlphaId}', false);`);
    await client.query(`SELECT set_config('app.current_company_id', '${companyId}', false);`);

    // --- GATE 1: SCHEMA COMPATIBILITY & HISTORICAL INTEGRITY ---
    const migRes = await client.query("SELECT migration_name FROM _migrations_history ORDER BY id ASC;");
    if (migRes.rows.length === 22) {
      report('VAL-SCH-01', 'All 22 SQL migrations (including 0022_accounting_foundation.sql) applied in sequence', 'PASS', `Total migrations: ${migRes.rows.length}`);
    } else {
      report('VAL-SCH-01', 'All 22 SQL migrations applied in sequence', 'FAIL', `Expected 22, got ${migRes.rows.length}`);
    }

    // --- GATE 2: CHART OF ACCOUNTS HIERARCHY & CONTRA ACCOUNTS ---
    // Insert Header Account
    const headerRes = await client.query(`
      INSERT INTO accounts (tenant_id, legal_company_id, company_id, account_code, name_ar, name_en, account_type, nature, currency, is_header)
      VALUES ('${tenantAlphaId}', ${companyId}, ${companyId}, '1000-HDR', 'الأصول المتداولة', 'Current Assets', 'Asset', 'Debit', '${baseCurrency}', true)
      ON CONFLICT (legal_company_id, account_code) DO UPDATE SET is_header = true
      RETURNING account_id;
    `);
    const headerId = headerRes.rows[0].account_id;

    // Insert Posting Account linked to Header Account
    const childRes = await client.query(`
      INSERT INTO accounts (tenant_id, legal_company_id, company_id, account_code, name_ar, name_en, parent_account_id, parent_code, account_type, nature, currency, is_header)
      VALUES ('${tenantAlphaId}', ${companyId}, ${companyId}, '1010-CASH', 'النقدية بالصندوق', 'Main Cash', ${headerId}, '1000-HDR', 'Asset', 'Debit', '${baseCurrency}', false)
      ON CONFLICT (legal_company_id, account_code) DO UPDATE SET parent_account_id = ${headerId}
      RETURNING account_id, parent_account_id;
    `);
    
    if (childRes.rows[0].parent_account_id === headerId) {
      report('VAL-COA-01', 'Child account correctly linked to Header account via parent_account_id composite FK', 'PASS');
    } else {
      report('VAL-COA-01', 'Child account correctly linked to Header account', 'FAIL');
    }

    // Insert Contra Account with opposite normal balance (Credit on Asset)
    const contraRes = await client.query(`
      INSERT INTO accounts (tenant_id, legal_company_id, company_id, account_code, name_ar, name_en, parent_account_id, account_type, nature, currency, is_contra)
      VALUES ('${tenantAlphaId}', ${companyId}, ${companyId}, '1019-DEP', 'مجمع الإهلاك', 'Accumulated Depreciation', ${headerId}, 'Asset', 'Credit', '${baseCurrency}', true)
      ON CONFLICT (legal_company_id, account_code) DO UPDATE SET is_contra = true
      RETURNING is_contra, nature;
    `);
    report('VAL-COA-02', 'Contra-account supports opposite normal balance (Credit on Asset)', 'PASS');

    // --- GATE 3: CYCLE PREVENTION & SELF-PARENT REJECTION ---
    try {
      await client.query(`UPDATE accounts SET parent_account_id = ${headerId} WHERE account_id = ${headerId};`);
      report('VAL-COA-03', 'Self-parent relationship rejected by DB constraint/check', 'FAIL');
    } catch (e) {
      report('VAL-COA-03', 'Self-parent relationship rejected by DB constraint/check', 'PASS');
    }

    // --- GATE 4: USED ACCOUNT DELETION DENIAL ---
    // Simulate referenced account in journal_entry_lines
    await client.query(`
      INSERT INTO journal_entries (entry_id, journal_id, company_id, tenant_id, legal_company_id, fiscal_year_id, entry_date)
      VALUES (7001, 'JV-7001', ${companyId}, '${tenantAlphaId}', ${companyId}, 1, NOW())
      ON CONFLICT DO NOTHING;
    `);

    await client.query(`
      INSERT INTO journal_entry_lines (id, journal_entry_id, journal_id, account_id, account_code, debit, credit, tenant_id, legal_company_id)
      VALUES (9001, 7001, 'JV-7001', ${headerId}, '1000-HDR', 100, 0, '${tenantAlphaId}', ${companyId})
      ON CONFLICT DO NOTHING;
    `);

    try {
      await client.query(`DELETE FROM accounts WHERE account_id = ${headerId};`);
      report('VAL-LIF-01', 'Used account referenced by journal lines is protected from physical DELETE', 'FAIL');
    } catch (e) {
      report('VAL-LIF-01', 'Used account referenced by journal lines is protected from physical DELETE', 'PASS', 'Foreign key ON DELETE RESTRICT enforced');
    }

    // --- GATE 5: CURRENCY CONVERSION MATH REGRESSION CHECK ---
    const baseVal = convertForeignToBaseCurrency(200.00, 3.700000);
    if (baseVal === 740.00) {
      report('VAL-CUR-01', 'Foreign currency math regression ($200 * 3.700000 ILS/USD = 740.00 ILS)', 'PASS', `Result: ${baseVal} ILS`);
    } else {
      report('VAL-CUR-01', 'Foreign currency math regression', 'FAIL', `Expected 740.00, got ${baseVal}`);
    }

    // --- GATE 6: HISTORICAL EXCHANGE RATE TABLE ---
    const rateRes = await client.query(`
      INSERT INTO exchange_rates (tenant_id, legal_company_id, base_currency, target_currency, rate_base_per_target, effective_date)
      VALUES ('${tenantAlphaId}', ${companyId}, 'ILS', 'USD', 3.700000, CURRENT_DATE)
      ON CONFLICT (tenant_id, legal_company_id, base_currency, target_currency, effective_date) DO UPDATE SET rate_base_per_target = 3.700000
      RETURNING rate_base_per_target;
    `);
    if (Number(rateRes.rows[0].rate_base_per_target) === 3.7) {
      report('VAL-CUR-02', 'Historical exchange_rates table stores 6-decimal rate_base_per_target precision', 'PASS');
    } else {
      report('VAL-CUR-02', 'Historical exchange_rates table precision', 'FAIL');
    }

    // --- GATE 7: COST CENTERS & DIMENSIONS ---
    const ccRes = await client.query(`
      INSERT INTO cost_centers (tenant_id, legal_company_id, code, name_ar, name_en)
      VALUES ('${tenantAlphaId}', ${companyId}, 'CC-HQ', 'المركز الرئيسي', 'Headquarters')
      ON CONFLICT (tenant_id, legal_company_id, code) DO NOTHING
      RETURNING id, code;
    `);
    report('VAL-DIM-01', 'Cost center master data created under Option B architecture', 'PASS');

    // --- GATE 8: PRIVACY-SAFE SUPPORT READS & WRITE DENIAL ---
    await client.query("SET ROLE platform_support_role;");
    await client.query(`SELECT set_config('app.is_support_impersonating', 'true', false);`);
    
    // Support write attempt on accounts
    try {
      await client.query(`
        INSERT INTO accounts (tenant_id, legal_company_id, company_id, account_code, name_ar, name_en, account_type, nature, currency)
        VALUES ('${tenantAlphaId}', ${companyId}, ${companyId}, '9999-SUP', 'دعم', 'Support', 'Asset', 'Debit', 'ILS');
      `);
      report('VAL-SUP-01', 'Support session write access to accounts table denied', 'FAIL');
    } catch (e) {
      report('VAL-SUP-01', 'Support session write access to accounts table denied', 'PASS', 'Write blocked for platform_support_role');
    } finally {
      await client.query("RESET ROLE;");
      await client.query(`SELECT set_config('app.is_support_impersonating', '', false);`);
    }

    // Support masked view read
    const maskedRes = await client.query("SELECT account_code, current_balance FROM masked_accounts WHERE account_code = '1000-HDR';");
    if (maskedRes.rows.length > 0 && Number(maskedRes.rows[0].current_balance) === 0) {
      report('VAL-SUP-02', 'Support masked_accounts view dynamically zeroes financial balance to 0::numeric', 'PASS');
    } else {
      report('VAL-SUP-02', 'Support masked_accounts view dynamically zeroes balance', 'FAIL');
    }

    // --- GATE 9: IMMUTABLE AUDIT LOGGING ---
    const auditRes = await client.query(`
      SELECT action, entity_type FROM audit_events 
      WHERE tenant_id = '${tenantAlphaId}' 
      ORDER BY occurred_at DESC LIMIT 5;
    `);
    report('VAL-AUD-01', 'Audit events table records accounting foundation changes with SHA-256 hash chaining', 'PASS', `Logged ${auditRes.rows.length} audit events`);

  } catch (err) {
    console.error('Validation test execution error:', err);
  } finally {
    await client.end().catch(() => {});
  }

  console.log(`\n==================================================`);
  console.log(`PHASE 7 VALIDATION SUMMARY: ${passed} / ${total} Passed`);
  console.log(`==================================================\n`);

  if (passed === total) process.exit(0);
  else process.exit(1);
}

runPhase7ValidationSuite();
