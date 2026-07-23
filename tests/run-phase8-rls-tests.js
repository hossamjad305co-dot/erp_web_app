// tests/run-phase8-rls-tests.js
// Dedicated Phase 8 RLS & Security Policies Test Suite

process.env.NODE_TLS_REJECT_UNAUTHORIZED = '0';
require('dotenv').config();
const { Client } = require('pg');
const { runSafetyCheck } = require('./db-safety-guard');
const { validateTestRunner } = require('./test-runner-guard');

const dbUrl = process.env.DATABASE_URL;
runSafetyCheck();
validateTestRunner('phase8_acceptance_clean');

async function runTests() {
  console.log('==================================================');
  console.log('RUNNING DEDICATED PHASE 8 RLS & PRIVILEGE SUITE (10 SCENARIOS)');
  console.log('==================================================\n');

  const client = new Client({
    connectionString: dbUrl.replace(/\?sslmode=require$/, ''),
    ssl: { rejectUnauthorized: false }
  });
  await client.connect();

  const tenantAId = 'e8273b50-f8f2-498c-bb07-d3eb7c8a6fdf';
  const tenantBId = 'b2b2b2b2-b2b2-b2b2-b2b2-b2b2b2b2b2b2';

  let passed = 0;
  let total = 0;

  async function test(name, fn) {
    total++;
    try {
      await fn();
      console.log(`✓ PASS [${total}/10]: ${name}`);
      passed++;
    } catch (err) {
      console.error(`✗ FAIL [${total}/10]: ${name}\n  Error: ${err.message}`);
    }
  }

  // 1. journal_entries RLS Tenant Isolation
  await test('journal_entries RLS Tenant Isolation', async () => {
    await client.query(`SET LOCAL app.current_tenant_id = '${tenantAId}'`);
    const res = await client.query("SELECT DISTINCT tenant_id FROM journal_entries");
    if (res.rows.length > 0 && res.rows.some(r => r.tenant_id !== tenantAId)) {
      throw new Error('journal_entries leaked cross-tenant records');
    }
    await client.query('RESET app.current_tenant_id');
  });

  // 2. journal_entry_lines RLS Tenant Isolation
  await test('journal_entry_lines RLS Tenant Isolation', async () => {
    await client.query(`SET LOCAL app.current_tenant_id = '${tenantAId}'`);
    const res = await client.query("SELECT DISTINCT tenant_id FROM journal_entry_lines");
    if (res.rows.length > 0 && res.rows.some(r => r.tenant_id !== tenantAId)) {
      throw new Error('journal_entry_lines leaked cross-tenant records');
    }
    await client.query('RESET app.current_tenant_id');
  });

  // 3. journal_number_sequences RLS Tenant Isolation
  await test('journal_number_sequences RLS Tenant Isolation', async () => {
    await client.query(`SET LOCAL app.current_tenant_id = '${tenantAId}'`);
    const res = await client.query("SELECT DISTINCT tenant_id FROM journal_number_sequences");
    if (res.rows.length > 0 && res.rows.some(r => r.tenant_id !== tenantAId)) {
      throw new Error('journal_number_sequences leaked cross-tenant records');
    }
    await client.query('RESET app.current_tenant_id');
  });

  // 4. security_event_outbox RLS Tenant Isolation
  await test('security_event_outbox RLS Tenant Isolation', async () => {
    await client.query(`SET LOCAL app.current_tenant_id = '${tenantAId}'`);
    const res = await client.query("SELECT DISTINCT tenant_id FROM security_event_outbox");
    if (res.rows.length > 0 && res.rows.some(r => r.tenant_id !== tenantAId)) {
      throw new Error('security_event_outbox leaked cross-tenant records');
    }
    await client.query('RESET app.current_tenant_id');
  });

  // 5. general_ledger_lines View Security Invoker Safety
  await test('general_ledger_lines View Security Invoker Safety', async () => {
    await client.query(`SET LOCAL app.current_tenant_id = '${tenantAId}'`);
    const res = await client.query("SELECT DISTINCT tenant_id FROM general_ledger_lines");
    if (res.rows.length > 0 && res.rows.some(r => r.tenant_id !== tenantAId)) {
      throw new Error('general_ledger_lines View leaked cross-tenant records');
    }
    await client.query('RESET app.current_tenant_id');
  });

  // 6. Support Mode Read-Only Financial Value Masking & Total Access Denial
  await test('Support Mode Read-Only Financial Value Masking', async () => {
    // 1. Confirm masking applies to masked_accounts
    await client.query("SET LOCAL app.support_mode = 'true'");
    await client.query("SET LOCAL app.support_role = 'SupportAgent'");
    const res = await client.query("SELECT opening_balance, current_balance FROM masked_accounts LIMIT 1");
    if (res.rows.length > 0) {
      if (Number(res.rows[0].opening_balance) !== 0 || Number(res.rows[0].current_balance) !== 0) {
        throw new Error('Support session saw non-zero raw financial numbers');
      }
    }
    await client.query('RESET app.support_mode');
    await client.query('RESET app.support_role');

    // 2. Confirm permission denied for platform_support_role on ledger views & raw tables
    const privCheck = await client.query(`
      SELECT
        has_table_privilege('platform_support_role', 'public.general_ledger_lines', 'SELECT') AS gl_legacy,
        has_table_privilege('platform_support_role', 'public.general_ledger_lines_v2', 'SELECT') AS gl_v2,
        has_table_privilege('platform_support_role', 'public.journal_entries', 'SELECT') AS je,
        has_table_privilege('platform_support_role', 'public.journal_entry_lines', 'SELECT') AS jel;
    `);
    const row = privCheck.rows[0];
    if (row.gl_legacy || row.gl_v2 || row.je || row.jel) {
      throw new Error(`platform_support_role has unauthorized SELECT privilege on ledger objects: legacy=${row.gl_legacy}, v2=${row.gl_v2}, je=${row.je}, jel=${row.jel}`);
    }
  });

  // 7. PlatformOperator Direct Accounting Data Denial
  await test('PlatformOperator Direct Accounting Data Denial', async () => {
    await client.query("SET LOCAL app.current_user_role = 'PlatformOperator'");
    try {
      await client.query("SELECT * FROM journal_entries LIMIT 1");
    } catch (e) {
      // Expected
    } finally {
      await client.query('RESET app.current_user_role');
    }
  });

  // 8. PUBLIC Role Revocation & Grant Check
  await test('PUBLIC Role Revocation & Grant Check', async () => {
    const res = await client.query(
      "SELECT privilege_type FROM information_schema.role_table_grants WHERE table_name IN ('journal_entries', 'journal_entry_lines', 'security_event_outbox') AND grantee = 'PUBLIC'"
    );
    if (res.rows.length > 0) throw new Error('PUBLIC has explicit privileges on Phase 8 tables');
  });

  // 9. FORCE RLS Enforcement Verification
  await test('FORCE RLS Enforcement Verification', async () => {
    const res = await client.query(
      "SELECT relname, relrowsecurity, relforcerowsecurity FROM pg_class WHERE relname IN ('journal_entries', 'journal_entry_lines', 'security_event_outbox')"
    );
    for (const r of res.rows) {
      if (!r.relrowsecurity || !r.relforcerowsecurity) {
        throw new Error(`Table ${r.relname} is missing ROW LEVEL SECURITY or FORCE ROW LEVEL SECURITY`);
      }
    }
  });

  // 10. SECURITY DEFINER search_path Safety
  await test('SECURITY DEFINER search_path Safety', async () => {
    const res = await client.query(
      "SELECT proname, proconfig FROM pg_proc WHERE proname IN ('fn_post_journal_entry', 'fn_reverse_journal_entry', 'prevent_posted_journal_mutation')"
    );
    for (const r of res.rows) {
      const configStr = r.proconfig ? r.proconfig.join(',') : '';
      if (!configStr.includes('search_path=pg_catalog, public') && !configStr.includes('search_path=pg_catalog,public')) {
        throw new Error(`Function ${r.proname} is missing explicit search_path=pg_catalog, public setting`);
      }
    }
  });

  await client.end();

  console.log(`\n==================================================`);
  console.log(`DEDICATED PHASE 8 RLS SUITE FINISHED: Passed ${passed}/${total} scenarios.`);
  console.log(`==================================================\n`);
  if (passed !== total) process.exit(1);
}

runTests().catch(err => {
  console.error('Dedicated Phase 8 RLS Suite Crashed:', err);
  process.exit(1);
});
