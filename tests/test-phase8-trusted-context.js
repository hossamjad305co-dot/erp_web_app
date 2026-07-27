process.env.NODE_TLS_REJECT_UNAUTHORIZED = '0';
require('dotenv').config();
const { Client } = require('pg');

const { URL } = require('url');
const urlObj = new URL(process.env.DATABASE_URL.replace(/\?sslmode=require$/, ''));
const port = (urlObj.hostname.includes('pooler.supabase.com') && Number(urlObj.port) === 5432) ? 6543 : Number(urlObj.port || 5432);

let testCount = 0;
let passCount = 0;

function assert(condition, message) {
  testCount++;
  if (condition) {
    passCount++;
    console.log(`✓ PASS [${passCount}/${testCount}]: ${message}`);
  } else {
    console.error(`✗ FAIL [${testCount}]: ${message}`);
    throw new Error(`Test failed: ${message}`);
  }
}

async function runTests() {
  console.log('==================================================');
  console.log('RUNNING TRUSTED-CONTEXT & RAW-DML CLOSURE SUITE');
  console.log('==================================================\n');

  const client = new Client({
    user: urlObj.username,
    password: urlObj.password,
    host: urlObj.hostname,
    port,
    database: urlObj.pathname.slice(1) || 'phase11_acceptance_clean',
    ssl: { rejectUnauthorized: false }
  });
  await client.connect();

  const lcRes = await client.query("SELECT tenant_id FROM legal_companies WHERE id = 1 LIMIT 1;");
  const tenantId = lcRes.rows[0] ? lcRes.rows[0].tenant_id : '00000000-0000-0000-0000-000000000001';
  const companyId = 1;
  const fyRes = await client.query("SELECT id FROM fiscal_years WHERE legal_company_id = 1 AND status = 'Open' LIMIT 1;");
  let fiscalYearId = fyRes.rows[0] ? fyRes.rows[0].id : 1;
  const entryDate = '2026-01-15T00:00:00Z';

  await client.query("DELETE FROM fiscal_periods WHERE tenant_id = $1 AND legal_company_id = $2 AND start_date <= '2026-01-15' AND end_date >= '2026-01-15';", [tenantId, companyId]);
  await client.query(`
    INSERT INTO fiscal_periods (tenant_id, legal_company_id, fiscal_year_id, period_name, period_number, start_date, end_date, status)
    VALUES ($1, $2, $3, 'P-TEST-2026', 1, '2026-01-01', '2026-12-31', 'Open');
  `, [tenantId, companyId, fiscalYearId]);
  const nonce = Date.now();

  try {
    // Pick 2 active non-header non-reserved accounts
    const accsRes = await client.query(`SELECT account_id, account_code, nature FROM accounts WHERE tenant_id = $1 AND status = 'Active' AND is_header = false AND is_system_reserved = false LIMIT 2;`, [tenantId]);
    const acc1 = accsRes.rows[0];
    const acc2 = accsRes.rows[1];

    // G.1 app_runtime_role direct journal INSERT denied
    const g1 = await client.query("SELECT has_table_privilege('app_runtime_role', 'journal_entries', 'INSERT');");
    assert(g1.rows[0].has_table_privilege === false, 'G.1 app_runtime_role direct journal INSERT denied');

    // G.2 app_runtime_role direct journal UPDATE denied
    const g2 = await client.query("SELECT has_table_privilege('app_runtime_role', 'journal_entries', 'UPDATE');");
    assert(g2.rows[0].has_table_privilege === false, 'G.2 app_runtime_role direct journal UPDATE denied');

    // G.3 authenticated direct journal INSERT denied
    const g3 = await client.query("SELECT has_table_privilege('authenticated', 'journal_entries', 'INSERT');");
    assert(g3.rows[0].has_table_privilege === false, 'G.3 authenticated direct journal INSERT denied');

    // G.4 service_role direct journal DML denied
    const g4 = await client.query("SELECT has_table_privilege('service_role', 'journal_entries', 'INSERT');");
    assert(g4.rows[0].has_table_privilege === false, 'G.4 service_role direct journal DML denied');

    // G.5 Canonical API posting succeeds
    let postedEntryId = null;
    try {
      await client.query(`
        INSERT INTO journal_number_sequences (tenant_id, legal_company_id, fiscal_year_id, journal_type, current_val)
        VALUES ($1, $2, $3, 'JV', (SELECT COALESCE(MAX(entry_id), 0) + 1000 FROM journal_entries))
        ON CONFLICT (tenant_id, legal_company_id, fiscal_year_id, journal_type)
        DO UPDATE SET current_val = journal_number_sequences.current_val + 1000;
      `, [tenantId, companyId, fiscalYearId]);
      await client.query('BEGIN;');
      await client.query("SELECT set_config('app.current_tenant_id', $1, true), set_config('app.current_company_id', $2, true), set_config('app.current_user_id', '1', true);", [tenantId, String(companyId)]);

      const lines = [
        { accountId: acc1.account_id, accountCode: acc1.account_code, debit: 100, credit: 0 },
        { accountId: acc2.account_id, accountCode: acc2.account_code, debit: 0, credit: 100 }
      ];

      const res = await client.query(
        `SELECT sp_post_journal_entry($1, $2, $3, $4::timestamptz, 'Manual', $5, 'G5 Test', 'ILS', 1, 'admin', NULL, NULL, 'JV', $6::jsonb) AS result;`,
        [tenantId, companyId, fiscalYearId, entryDate, `REF-G5-${nonce}`, JSON.stringify(lines)]
      );

      postedEntryId = res.rows[0].result.entryId;
      await client.query('COMMIT;');
      assert(postedEntryId > 0, 'G.5 Canonical API posting succeeds');
    } catch (err) {
      await client.query('ROLLBACK;');
      throw err;
    }

    // G.6 Canonical reversal succeeds
    let reversalEntryId = null;
    try {
      await client.query('BEGIN;');
      await client.query("SELECT set_config('app.current_tenant_id', $1, true), set_config('app.current_company_id', $2, true), set_config('app.current_user_id', '1', true);", [tenantId, String(companyId)]);

      const res = await client.query(
        `SELECT sp_reverse_journal_entry($1, $2, $3, 1, 'admin', $4::timestamptz) AS new_entry_id;`,
        [tenantId, companyId, postedEntryId, entryDate]
      );

      reversalEntryId = res.rows[0].new_entry_id;
      await client.query('COMMIT;');
      assert(reversalEntryId > 0, 'G.6 Canonical reversal succeeds');
    } catch (err) {
      await client.query('ROLLBACK;');
      throw err;
    }

    // G.7 Missing tenant context rejected
    try {
      await client.query('BEGIN;');
      await client.query("SELECT set_config('app.current_tenant_id', '', true);");
      await client.query("SELECT set_config('app.current_company_id', $1, true), set_config('app.current_user_id', '1', true);", [String(companyId)]);

      const lines = [
        { accountId: acc1.account_id, accountCode: acc1.account_code, debit: 100, credit: 0 },
        { accountId: acc2.account_id, accountCode: acc2.account_code, debit: 0, credit: 100 }
      ];

      await client.query(
        `SELECT sp_post_journal_entry($1, $2, $3, $4::timestamptz, 'Manual', $5, 'G7 Test', 'ILS', 1, 'admin', NULL, NULL, 'JV', $6::jsonb);`,
        [tenantId, companyId, fiscalYearId, entryDate, `REF-G7-${nonce}`, JSON.stringify(lines)]
      );
      await client.query('ROLLBACK;');
      assert(false, 'G.7 Missing tenant context should be rejected');
    } catch (err) {
      await client.query('ROLLBACK;');
      assert(err.message.includes('UNAUTHORIZED_TENANT_CONTEXT') || err.code === '42501', 'G.7 Missing tenant context rejected');
    }

    // G.8 Missing company context rejected
    try {
      await client.query('BEGIN;');
      await client.query("SELECT set_config('app.current_tenant_id', $1, true), set_config('app.current_user_id', '1', true);", [tenantId]);
      await client.query("SELECT set_config('app.current_company_id', '', true);");

      const lines = [
        { accountId: acc1.account_id, accountCode: acc1.account_code, debit: 100, credit: 0 },
        { accountId: acc2.account_id, accountCode: acc2.account_code, debit: 0, credit: 100 }
      ];

      await client.query(
        `SELECT sp_post_journal_entry($1, $2, $3, $4::timestamptz, 'Manual', $5, 'G8 Test', 'ILS', 1, 'admin', NULL, NULL, 'JV', $6::jsonb);`,
        [tenantId, companyId, fiscalYearId, entryDate, `REF-G8-${nonce}`, JSON.stringify(lines)]
      );
      await client.query('ROLLBACK;');
      assert(false, 'G.8 Missing company context should be rejected');
    } catch (err) {
      await client.query('ROLLBACK;');
      assert(err.message.includes('UNAUTHORIZED_COMPANY_CONTEXT') || err.code === '42501', 'G.8 Missing company context rejected');
    }

    // G.9 Caller-supplied Tenant B rejected under Tenant A session
    const fakeTenantB = '00000000-0000-0000-0000-000000000002';
    try {
      await client.query('BEGIN;');
      await client.query("SELECT set_config('app.current_tenant_id', $1, true), set_config('app.current_company_id', $2, true), set_config('app.current_user_id', '1', true);", [tenantId, String(companyId)]);

      const lines = [
        { accountId: acc1.account_id, accountCode: acc1.account_code, debit: 100, credit: 0 },
        { accountId: acc2.account_id, accountCode: acc2.account_code, debit: 0, credit: 100 }
      ];

      await client.query(
        `SELECT sp_post_journal_entry($1, $2, $3, $4::timestamptz, 'Manual', $5, 'G9 Test', 'ILS', 1, 'admin', NULL, NULL, 'JV', $6::jsonb);`,
        [fakeTenantB, companyId, fiscalYearId, entryDate, `REF-G9-${nonce}`, JSON.stringify(lines)]
      );
      await client.query('ROLLBACK;');
      assert(false, 'G.9 Forged Tenant B should be rejected under Tenant A session');
    } catch (err) {
      await client.query('ROLLBACK;');
      assert(err.message.includes('UNAUTHORIZED_TENANT_CONTEXT') || err.code === '42501', 'G.9 Caller-supplied Tenant B rejected under Tenant A session');
    }

    // G.10 Caller-supplied Company B rejected under Company A session
    const fakeCompanyB = 99999;
    try {
      await client.query('BEGIN;');
      await client.query("SELECT set_config('app.current_tenant_id', $1, true), set_config('app.current_company_id', $2, true), set_config('app.current_user_id', '1', true);", [tenantId, String(companyId)]);

      const lines = [
        { accountId: acc1.account_id, accountCode: acc1.account_code, debit: 100, credit: 0 },
        { accountId: acc2.account_id, accountCode: acc2.account_code, debit: 0, credit: 100 }
      ];

      await client.query(
        `SELECT sp_post_journal_entry($1, $2, $3, $4::timestamptz, 'Manual', $5, 'G10 Test', 'ILS', 1, 'admin', NULL, NULL, 'JV', $6::jsonb);`,
        [tenantId, fakeCompanyB, fiscalYearId, entryDate, `REF-G10-${nonce}`, JSON.stringify(lines)]
      );
      await client.query('ROLLBACK;');
      assert(false, 'G.10 Forged Company B should be rejected under Company A session');
    } catch (err) {
      await client.query('ROLLBACK;');
      assert(err.message.includes('UNAUTHORIZED_COMPANY_CONTEXT') || err.code === '42501', 'G.10 Caller-supplied Company B rejected under Company A session');
    }

    // G.14 Support financial invocation rejected
    try {
      await client.query('BEGIN;');
      await client.query("SELECT set_config('app.current_tenant_id', $1, true), set_config('app.current_company_id', $2, true), set_config('app.current_user_id', '1', true);", [tenantId, String(companyId)]);
      await client.query("SELECT set_config('app.is_support_impersonating', 'true', true);");

      const lines = [
        { accountId: acc1.account_id, accountCode: acc1.account_code, debit: 100, credit: 0 },
        { accountId: acc2.account_id, accountCode: acc2.account_code, debit: 0, credit: 100 }
      ];

      await client.query(
        `SELECT sp_post_journal_entry($1, $2, $3, $4::timestamptz, 'Manual', $5, 'G14 Test', 'ILS', 1, 'admin', NULL, NULL, 'JV', $6::jsonb);`,
        [tenantId, companyId, fiscalYearId, entryDate, `REF-G14-${nonce}`, JSON.stringify(lines)]
      );
      await client.query('ROLLBACK;');
      assert(false, 'G.14 Support impersonation posting should be rejected');
    } catch (err) {
      await client.query('ROLLBACK;');
      assert(err.message.includes('SUPPORT_WRITE_DENIED') || err.code === '42501', 'G.14 Support financial invocation rejected (SUPPORT_WRITE_DENIED)');
    }

    // G.15 PlatformOperator financial invocation rejected
    const g15 = await client.query("SELECT has_function_privilege('platform_support_role', 'sp_post_journal_entry(uuid,int,int,timestamptz,varchar,varchar,text,varchar,int,varchar,varchar,varchar,varchar,jsonb)', 'EXECUTE');");
    assert(g15.rows[0].has_function_privilege === false, 'G.15 PlatformOperator financial invocation rejected');

    // G.17 Context is cleared after rollback
    await client.query('BEGIN;');
    await client.query("SELECT set_config('app.current_tenant_id', $1, true);", [tenantId]);
    await client.query('ROLLBACK;');
    const ctxAfterRollback = await client.query("SELECT current_setting('app.current_tenant_id', true) AS val;");
    assert(!ctxAfterRollback.rows[0].val, 'G.17 Context is cleared after rollback');

    // G.18 Context is cleared after successful commit (when using transaction-local set_config)
    await client.query('BEGIN;');
    await client.query("SELECT set_config('app.current_tenant_id', $1, true);", [tenantId]);
    await client.query('COMMIT;');
    const ctxAfterCommit = await client.query("SELECT current_setting('app.current_tenant_id', true) AS val;");
    assert(!ctxAfterCommit.rows[0].val, 'G.18 Context is cleared after successful commit');

    // G.19 General Ledger Tenant A cannot read Tenant B
    try {
      await client.query('BEGIN;');
      await client.query("SELECT set_config('app.current_tenant_id', $1::text, true);", [fakeTenantB]);
      await client.query("SELECT set_config('app.current_company_id', $1::text, true);", [String(companyId)]);
      const glRes = await client.query(`SELECT COUNT(*) FROM general_ledger_lines WHERE tenant_id = $1::uuid;`, [tenantId]);
      await client.query('ROLLBACK;');
      assert(Number(glRes.rows[0].count) === 0, 'G.19 General Ledger Tenant A cannot read Tenant B (0 rows returned)');
    } catch (err) {
      await client.query('ROLLBACK;');
      throw err;
    }

    console.log('\n==================================================');
    console.log(`TRUSTED-CONTEXT SUITE FINISHED: Passed ${passCount}/${testCount} tests.`);
    console.log('==================================================\n');

  } finally {
    await client.end();
  }
}

runTests().catch(err => {
  console.error('Test execution error:', err);
  process.exit(1);
});
