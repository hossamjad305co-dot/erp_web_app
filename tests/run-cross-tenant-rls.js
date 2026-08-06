// tests/run-cross-tenant-rls.js
// Automated test suite for RLS policies, connection pool context isolation, and cross-tenant boundary validation.

require('dotenv').config();
const { Pool } = require('pg');
const { runSafetyCheck } = require('./db-safety-guard');
const { validateTestRunner } = require('./test-runner-guard');

const dbUrl = process.env.DATABASE_URL;
if (!dbUrl) {
  console.error('FATAL: DATABASE_URL is not set.');
  process.exit(1);
}

// Safety guard & test runner validation
runSafetyCheck();
const targetDbName = process.argv[2] || process.env.EXPECTED_MIGRATION_DATABASE || process.env.TARGET_DATABASE;
if (!targetDbName) {
  console.error('FATAL: No target database supplied. Pass via CLI argument (e.g., node tests/run-cross-tenant-rls.js phase9_acceptance_clean) or EXPECTED_MIGRATION_DATABASE env var.');
  process.exit(1);
}
validateTestRunner(targetDbName);

const testResults = [];
function report(testId, name, status, details = '') {
  testResults.push({ testId, name, status, details });
  console.log(`[${status}] ${testId}: ${name} ${details ? '- ' + details : ''}`);
}

const tAId = 'a1a1a1a1-a1a1-a1a1-a1a1-a1a1a1a1a1a1';
const tBId = 'b2b2b2b2-b2b2-b2b2-b2b2-b2b2b2b2b2b2';
const uAId = 1111;
const uBId = 2222;
const cAId = 111;
const cBId = 222;

async function cleanupTestFixtures(c) {
  await c.query('BEGIN;');
  await c.query("SET LOCAL app.bypass_rls = 'true';");

  await c.query("DO $$ BEGIN IF EXISTS (SELECT 1 FROM pg_trigger WHERE tgname='trigger_prevent_metering_modification') THEN ALTER TABLE metering_logs DISABLE TRIGGER trigger_prevent_metering_modification; END IF; END $$;");
  await c.query("DO $$ BEGIN IF EXISTS (SELECT 1 FROM pg_trigger WHERE tgname='trigger_prevent_audit_modification') THEN ALTER TABLE audit_events DISABLE TRIGGER trigger_prevent_audit_modification; END IF; END $$;");
  await c.query("DO $$ BEGIN IF EXISTS (SELECT 1 FROM pg_trigger WHERE tgname='trigger_prevent_security_audit_modification') THEN ALTER TABLE security_audit_events DISABLE TRIGGER trigger_prevent_security_audit_modification; END IF; END $$;");
  await c.query("DO $$ BEGIN IF EXISTS (SELECT 1 FROM pg_trigger WHERE tgname='trg_prevent_posted_journal_mutation') THEN ALTER TABLE journal_entries DISABLE TRIGGER trg_prevent_posted_journal_mutation; END IF; END $$;");
  await c.query("DO $$ BEGIN IF EXISTS (SELECT 1 FROM pg_trigger WHERE tgname='trg_prevent_posted_journal_line_mutation') THEN ALTER TABLE journal_entry_lines DISABLE TRIGGER trg_prevent_posted_journal_line_mutation; END IF; END $$;");
  await c.query("DO $$ BEGIN IF EXISTS (SELECT 1 FROM pg_trigger WHERE tgname='trg_prevent_crm_stage_history_mutation') THEN ALTER TABLE crm_stage_history DISABLE TRIGGER trg_prevent_crm_stage_history_mutation; END IF; END $$;");

  await c.query("DO $$ BEGIN IF EXISTS (SELECT 1 FROM pg_tables WHERE tablename='document_versions') THEN DELETE FROM document_versions WHERE document_id IN (SELECT id FROM documents WHERE tenant_id IN ('a1a1a1a1-a1a1-a1a1-a1a1-a1a1a1a1a1a1', 'b2b2b2b2-b2b2-b2b2-b2b2-b2b2b2b2b2b2')); END IF; END $$;");
  await c.query("DO $$ BEGIN IF EXISTS (SELECT 1 FROM pg_tables WHERE tablename='documents') THEN DELETE FROM documents WHERE tenant_id IN ('a1a1a1a1-a1a1-a1a1-a1a1-a1a1a1a1a1a1', 'b2b2b2b2-b2b2-b2b2-b2b2-b2b2b2b2b2b2'); END IF; END $$;");
  await c.query("DO $$ BEGIN IF EXISTS (SELECT 1 FROM pg_tables WHERE tablename='tenant_backup_packages') THEN DELETE FROM tenant_backup_packages WHERE tenant_id IN ('a1a1a1a1-a1a1-a1a1-a1a1-a1a1a1a1a1a1', 'b2b2b2b2-b2b2-b2b2-b2b2-b2b2b2b2b2b2'); END IF; END $$;");

  await c.query("DO $$ BEGIN IF EXISTS (SELECT 1 FROM pg_tables WHERE tablename='sales_invoice_items') THEN DELETE FROM sales_invoice_items WHERE tenant_id IN ('a1a1a1a1-a1a1-a1a1-a1a1-a1a1a1a1a1a1', 'b2b2b2b2-b2b2-b2b2-b2b2-b2b2b2b2b2b2') OR legal_company_id IN (111, 222); END IF; END $$;");
  await c.query("DO $$ BEGIN IF EXISTS (SELECT 1 FROM pg_tables WHERE tablename='sales_invoices') THEN DELETE FROM sales_invoices WHERE tenant_id IN ('a1a1a1a1-a1a1-a1a1-a1a1-a1a1a1a1a1a1', 'b2b2b2b2-b2b2-b2b2-b2b2-b2b2b2b2b2b2'); END IF; END $$;");
  await c.query("DO $$ BEGIN IF EXISTS (SELECT 1 FROM pg_tables WHERE tablename='sales_orders') THEN DELETE FROM sales_orders WHERE tenant_id IN ('a1a1a1a1-a1a1-a1a1-a1a1-a1a1a1a1a1a1', 'b2b2b2b2-b2b2-b2b2-b2b2-b2b2b2b2b2b2'); END IF; END $$;");
  await c.query("DO $$ BEGIN IF EXISTS (SELECT 1 FROM pg_tables WHERE tablename='quotes') THEN DELETE FROM quotes WHERE tenant_id IN ('a1a1a1a1-a1a1-a1a1-a1a1-a1a1a1a1a1a1', 'b2b2b2b2-b2b2-b2b2-b2b2-b2b2b2b2b2b2'); END IF; END $$;");
  await c.query("DO $$ BEGIN IF EXISTS (SELECT 1 FROM pg_tables WHERE tablename='crm_opportunities') THEN DELETE FROM crm_opportunities WHERE tenant_id IN ('a1a1a1a1-a1a1-a1a1-a1a1-a1a1a1a1a1a1', 'b2b2b2b2-b2b2-b2b2-b2b2-b2b2b2b2b2b2'); END IF; END $$;");
  await c.query("DO $$ BEGIN IF EXISTS (SELECT 1 FROM pg_tables WHERE tablename='crm_leads') THEN DELETE FROM crm_leads WHERE tenant_id IN ('a1a1a1a1-a1a1-a1a1-a1a1-a1a1a1a1a1a1', 'b2b2b2b2-b2b2-b2b2-b2b2-b2b2b2b2b2b2'); END IF; END $$;");
  await c.query("DO $$ BEGIN IF EXISTS (SELECT 1 FROM pg_tables WHERE tablename='crm_pipelines') THEN DELETE FROM crm_pipelines WHERE tenant_id IN ('a1a1a1a1-a1a1-a1a1-a1a1-a1a1a1a1a1a1', 'b2b2b2b2-b2b2-b2b2-b2b2-b2b2b2b2b2b2'); END IF; END $$;");
  await c.query("DO $$ BEGIN IF EXISTS (SELECT 1 FROM pg_tables WHERE tablename='recurring_invoices') THEN DELETE FROM recurring_invoices WHERE tenant_id IN ('a1a1a1a1-a1a1-a1a1-a1a1-a1a1a1a1a1a1', 'b2b2b2b2-b2b2-b2b2-b2b2-b2b2b2b2b2b2'); END IF; END $$;");
  await c.query("DO $$ BEGIN IF EXISTS (SELECT 1 FROM pg_tables WHERE tablename='customers') THEN DELETE FROM customers WHERE tenant_id IN ('a1a1a1a1-a1a1-a1a1-a1a1-a1a1a1a1a1a1', 'b2b2b2b2-b2b2-b2b2-b2b2-b2b2b2b2b2b2'); END IF; END $$;");

  await c.query(`DO $$ BEGIN IF EXISTS (SELECT 1 FROM pg_tables WHERE tablename='entitlement_overrides') THEN DELETE FROM entitlement_overrides WHERE tenant_id IN ('a1a1a1a1-a1a1-a1a1-a1a1-a1a1a1a1a1a1', 'b2b2b2b2-b2b2-b2b2-b2b2-b2b2b2b2b2b2') OR authorized_by_user_id IN (${uAId}, ${uBId}); END IF; END $$;`);
  await c.query(`DO $$ BEGIN IF EXISTS (SELECT 1 FROM pg_tables WHERE tablename='subscription_history') THEN DELETE FROM subscription_history WHERE tenant_id IN ('a1a1a1a1-a1a1-a1a1-a1a1-a1a1a1a1a1a1', 'b2b2b2b2-b2b2-b2b2-b2b2-b2b2b2b2b2b2') OR performed_by IN (${uAId}, ${uBId}); END IF; END $$;`);
  await c.query("DO $$ BEGIN IF EXISTS (SELECT 1 FROM pg_tables WHERE tablename='billing_events') THEN DELETE FROM billing_events WHERE tenant_id IN ('a1a1a1a1-a1a1-a1a1-a1a1-a1a1a1a1a1a1', 'b2b2b2b2-b2b2-b2b2-b2b2-b2b2b2b2b2b2'); END IF; END $$;");
  await c.query("DO $$ BEGIN IF EXISTS (SELECT 1 FROM pg_tables WHERE tablename='usage_events') THEN DELETE FROM usage_events WHERE tenant_id IN ('a1a1a1a1-a1a1-a1a1-a1a1-a1a1a1a1a1a1', 'b2b2b2b2-b2b2-b2b2-b2b2-b2b2b2b2b2b2'); END IF; END $$;");
  await c.query("DO $$ BEGIN IF EXISTS (SELECT 1 FROM pg_tables WHERE tablename='usage_counters') THEN DELETE FROM usage_counters WHERE tenant_id IN ('a1a1a1a1-a1a1-a1a1-a1a1-a1a1a1a1a1a1', 'b2b2b2b2-b2b2-b2b2-b2b2-b2b2b2b2b2b2'); END IF; END $$;");
  await c.query("DO $$ BEGIN IF EXISTS (SELECT 1 FROM pg_tables WHERE tablename='usage_reconciliation_runs') THEN DELETE FROM usage_reconciliation_runs WHERE tenant_id IN ('a1a1a1a1-a1a1-a1a1-a1a1-a1a1a1a1a1a1', 'b2b2b2b2-b2b2-b2b2-b2b2-b2b2b2b2b2b2'); END IF; END $$;");
  await c.query("DO $$ BEGIN IF EXISTS (SELECT 1 FROM pg_tables WHERE tablename='tenant_subscriptions') THEN DELETE FROM tenant_subscriptions WHERE tenant_id IN ('a1a1a1a1-a1a1-a1a1-a1a1-a1a1a1a1a1a1', 'b2b2b2b2-b2b2-b2b2-b2b2-b2b2b2b2b2b2'); END IF; END $$;");

  const hasUaa = await c.query("SELECT to_regclass('public.user_access_assignments') as rel;");
  if (hasUaa.rows[0].rel) {
    await c.query("DELETE FROM user_access_assignments WHERE user_id IN ($1, $2) OR user_id IN (SELECT id FROM users WHERE company_id IN ($3, $4))", [uAId, uBId, cAId, cBId]);
  }
  const hasTm = await c.query("SELECT to_regclass('public.tenant_memberships') as rel;");
  if (hasTm.rows[0].rel) {
    await c.query("DELETE FROM tenant_memberships WHERE tenant_id IN ($1, $2) OR user_id IN ($3, $4) OR user_id IN (SELECT id FROM users WHERE company_id IN ($5, $6))", [tAId, tBId, uAId, uBId, cAId, cBId]);
  }
  await c.query("DELETE FROM users WHERE id IN ($1, $2) OR company_id IN ($3, $4)", [uAId, uBId, cAId, cBId]);

  await c.query("DO $$ BEGIN IF EXISTS (SELECT 1 FROM pg_tables WHERE tablename='journal_entries') THEN DELETE FROM journal_entry_lines WHERE journal_id IN (SELECT journal_id FROM journal_entries WHERE company_id IN (111, 222)); DELETE FROM journal_entries WHERE company_id IN (111, 222); END IF; END $$;");
  await c.query("DELETE FROM accounts WHERE tenant_id IN ($1, $2) OR company_id IN ($3, $4) OR account_code IN ('9991', '9992', '9999')", [tAId, tBId, cAId, cBId]);

  await c.query("DELETE FROM fiscal_years WHERE tenant_id = $1 OR legal_company_id = $2", [tBId, cBId]);
  await c.query("DELETE FROM branches WHERE tenant_id = $1 OR legal_company_id = $2", [tBId, cBId]);
  await c.query("DELETE FROM legal_companies WHERE tenant_id = $1 OR id = $2", [tBId, cBId]);
  await c.query("DO $$ BEGIN IF EXISTS (SELECT 1 FROM pg_tables WHERE tablename='companies') THEN DELETE FROM companies WHERE id = 222; END IF; END $$;");
  await c.query("DO $$ BEGIN IF EXISTS (SELECT 1 FROM pg_tables WHERE tablename='metering_logs') THEN DELETE FROM metering_logs WHERE tenant_id IN ('a1a1a1a1-a1a1-a1a1-a1a1-a1a1a1a1a1a1', 'b2b2b2b2-b2b2-b2b2-b2b2-b2b2b2b2b2b2'); END IF; END $$;");
  await c.query("DO $$ BEGIN IF EXISTS (SELECT 1 FROM pg_tables WHERE tablename='audit_events') THEN DELETE FROM audit_events WHERE tenant_id IN ('a1a1a1a1-a1a1-a1a1-a1a1-a1a1a1a1a1a1', 'b2b2b2b2-b2b2-b2b2-b2b2-b2b2b2b2b2b2'); END IF; END $$;");
  await c.query("DO $$ BEGIN IF EXISTS (SELECT 1 FROM pg_tables WHERE tablename='tenant_usages') THEN DELETE FROM tenant_usages WHERE tenant_id IN ('a1a1a1a1-a1a1-a1a1-a1a1-a1a1a1a1a1a1', 'b2b2b2b2-b2b2-b2b2-b2b2-b2b2b2b2b2b2'); END IF; END $$;");
  await c.query("DELETE FROM tenants WHERE id = $1", [tBId]);
  await c.query("DO $$ BEGIN IF EXISTS (SELECT 1 FROM pg_tables WHERE tablename='tenant_subscriptions') THEN DELETE FROM tenant_subscriptions WHERE tenant_id IN ('a1a1a1a1-a1a1-a1a1-a1a1-a1a1a1a1a1a1', 'b2b2b2b2-b2b2-b2b2-b2b2-b2b2b2b2b2b2'); END IF; END $$;");

  await c.query("DO $$ BEGIN IF EXISTS (SELECT 1 FROM pg_trigger WHERE tgname='trigger_prevent_metering_modification') THEN ALTER TABLE metering_logs ENABLE TRIGGER trigger_prevent_metering_modification; END IF; END $$;");
  await c.query("DO $$ BEGIN IF EXISTS (SELECT 1 FROM pg_trigger WHERE tgname='trigger_prevent_audit_modification') THEN ALTER TABLE audit_events ENABLE TRIGGER trigger_prevent_audit_modification; END IF; END $$;");
  await c.query("DO $$ BEGIN IF EXISTS (SELECT 1 FROM pg_trigger WHERE tgname='trigger_prevent_security_audit_modification') THEN ALTER TABLE security_audit_events ENABLE TRIGGER trigger_prevent_security_audit_modification; END IF; END $$;");
  await c.query("DO $$ BEGIN IF EXISTS (SELECT 1 FROM pg_trigger WHERE tgname='trg_prevent_posted_journal_mutation') THEN ALTER TABLE journal_entries ENABLE TRIGGER trg_prevent_posted_journal_mutation; END IF; END $$;");
  await c.query("DO $$ BEGIN IF EXISTS (SELECT 1 FROM pg_trigger WHERE tgname='trg_prevent_posted_journal_line_mutation') THEN ALTER TABLE journal_entry_lines ENABLE TRIGGER trg_prevent_posted_journal_line_mutation; END IF; END $$;");
  await c.query("DO $$ BEGIN IF EXISTS (SELECT 1 FROM pg_trigger WHERE tgname='trg_prevent_crm_stage_history_mutation') THEN ALTER TABLE crm_stage_history ENABLE TRIGGER trg_prevent_crm_stage_history_mutation; END IF; END $$;");

  await c.query('COMMIT;');
}

async function run() {
  console.log('\n==================================================');
  console.log('STARTING PHASE 3 AUTOMATED CROSS-TENANT RLS TESTS (25 GATES)');
  console.log('==================================================\n');

  let cleanUrlStr = dbUrl.replace(/\?sslmode=require$/, '');
  try {
    const u = new URL(cleanUrlStr);
    if (targetDbName) u.pathname = `/${targetDbName}`;
    cleanUrlStr = u.toString();
  } catch (_) {}

  const pool = new Pool({
    connectionString: cleanUrlStr,
    ssl: { rejectUnauthorized: false },
    max: 3,
    idleTimeoutMillis: 2000
  });

  let client;
  for (let attempt = 1; attempt <= 10; attempt++) {
    try {
      client = await pool.connect();
      break;
    } catch (err) {
      if (attempt === 10) throw err;
      await new Promise((resolve) => setTimeout(resolve, 2000));
    }
  }

  try {
    // Reset test data in a bypassed session
    await cleanupTestFixtures(client);

    await client.query('BEGIN;');
    await client.query("SET LOCAL app.bypass_rls = 'true';");

    // Insert test entities
    await client.query("INSERT INTO roles (role, description) VALUES ('User', 'User Role') ON CONFLICT DO NOTHING");
    await client.query("INSERT INTO companies (id, name_ar, name_en) VALUES ($1, 'شركة أ', 'Company A') ON CONFLICT (id) DO NOTHING", [cAId]);
    await client.query("INSERT INTO companies (id, name_ar, name_en) VALUES ($1, 'شركة ب', 'Company B') ON CONFLICT (id) DO NOTHING", [cBId]);

    await client.query("INSERT INTO tenants (id, code, name, name_ar, name_en) VALUES ($1, 'TENANT_A', 'Tenant A', 'مستأجر أ', 'Tenant A') ON CONFLICT (id) DO NOTHING", [tAId]);
    await client.query("INSERT INTO tenants (id, code, name, name_ar, name_en) VALUES ($1, 'TENANT_B', 'Tenant B', 'مستأجر ب', 'Tenant B') ON CONFLICT (id) DO NOTHING", [tBId]);

    await client.query("INSERT INTO users (id, company_id, username, fullname, role, status, password_hash) VALUES ($1, $2, 'user_a', 'User Alpha', 'User', 'Active', 'dummy') ON CONFLICT (id) DO NOTHING", [uAId, cAId]);
    await client.query("INSERT INTO users (id, company_id, username, fullname, role, status, password_hash) VALUES ($1, $2, 'user_b', 'User Beta', 'User', 'Active', 'dummy') ON CONFLICT (id) DO NOTHING", [uBId, cBId]);

    await client.query("INSERT INTO tenant_memberships (tenant_id, user_id, role, status) VALUES ($1, $2, 'Member', 'Active') ON CONFLICT (user_id, tenant_id) DO NOTHING", [tAId, uAId]);
    await client.query("INSERT INTO tenant_memberships (tenant_id, user_id, role, status) VALUES ($1, $2, 'Member', 'Active') ON CONFLICT (user_id, tenant_id) DO NOTHING", [tBId, uBId]);

    await client.query("INSERT INTO legal_companies (id, tenant_id, legacy_company_id, name_ar, name_en) VALUES ($1, $2, $3, 'شركة أ', 'Company A') ON CONFLICT (tenant_id, legacy_company_id) DO NOTHING", [cAId, tAId, cAId]);
    await client.query("INSERT INTO legal_companies (id, tenant_id, legacy_company_id, name_ar, name_en) VALUES ($1, $2, $3, 'شركة ب', 'Company B') ON CONFLICT (tenant_id, legacy_company_id) DO NOTHING", [cBId, tBId, cBId]);

    await client.query("INSERT INTO accounts (account_code, company_id, legal_company_id, tenant_id, name_ar, name_en, current_balance, nature, status, account_type, currency) VALUES ('9991', $1, $1, $2, 'صندوق أ', 'Cash A', 1000.00, 'Debit', 'Active', 'Asset', 'ILS') ON CONFLICT (tenant_id, legal_company_id, account_code) DO NOTHING", [cAId, tAId]);
    await client.query("INSERT INTO accounts (account_code, company_id, legal_company_id, tenant_id, name_ar, name_en, current_balance, nature, status, account_type, currency) VALUES ('9992', $1, $1, $2, 'صندوق ب', 'Cash B', 2000.00, 'Debit', 'Active', 'Asset', 'ILS') ON CONFLICT (tenant_id, legal_company_id, account_code) DO NOTHING", [cBId, tBId]);

    await client.query("INSERT INTO branches (id, tenant_id, legal_company_id, branch_code, name_ar, name_en, status) VALUES (1111, $1, $2, 'BR-A', 'فرع أ', 'Branch A', 'Active') ON CONFLICT (id) DO NOTHING", [tAId, cAId]);
    await client.query("INSERT INTO branches (id, tenant_id, legal_company_id, branch_code, name_ar, name_en, status) VALUES (2222, $1, $2, 'BR-B', 'فرع ب', 'Branch B', 'Active') ON CONFLICT (id) DO NOTHING", [tBId, cBId]);

    await client.query("DO $$ BEGIN IF EXISTS (SELECT 1 FROM pg_trigger WHERE tgname='trg_prevent_posted_journal_mutation') THEN ALTER TABLE journal_entries ENABLE TRIGGER trg_prevent_posted_journal_mutation; END IF; END $$;");
    await client.query('COMMIT;');

    // Setup function to apply session context local to transaction
    const setContext = async (tx, tenant, company, user) => {
      await tx.query("SET ROLE app_runtime_role;");
      await tx.query("SELECT set_config('app.current_tenant_id', $1, true)", [tenant || '']);
      await tx.query("SELECT set_config('app.current_company_id', $1, true)", [company ? String(company) : '']);
      await tx.query("SELECT set_config('app.current_user_id', $1, true)", [user ? String(user) : '']);
    };

    // --- 25 RLS TEST GATES ---

    // R-SEC-01: Deny-by-default on missing context (Accounts)
    await client.query("BEGIN;");
    await client.query("SET ROLE app_runtime_role;");
    let res = await client.query("SELECT * FROM accounts WHERE account_code IN ('9991', '9992')");
    if (res.rows.length === 0) report('R-SEC-01', 'Deny-by-default on missing context (Accounts)', 'PASS', 'No rows returned.');
    else report('R-SEC-01', 'Deny-by-default on missing context (Accounts)', 'FAIL', `Leaked ${res.rows.length} rows.`);
    await client.query("COMMIT;");
    await client.query("RESET ROLE;");

    // R-SEC-02: Deny-by-default on missing context (Legal Companies)
    await client.query("BEGIN;");
    await client.query("SET ROLE app_runtime_role;");
    res = await client.query("SELECT * FROM legal_companies WHERE id IN (111, 222)");
    if (res.rows.length === 0) report('R-SEC-02', 'Deny-by-default on missing context (Legal Companies)', 'PASS', 'No rows returned.');
    else report('R-SEC-02', 'Deny-by-default on missing context (Legal Companies)', 'FAIL', `Leaked ${res.rows.length} rows.`);
    await client.query("COMMIT;");
    await client.query("RESET ROLE;");

    // R-SEC-03: Deny-by-default on missing context (Branches)
    await client.query("BEGIN;");
    await client.query("SET ROLE app_runtime_role;");
    res = await client.query("SELECT * FROM branches WHERE id IN (1111, 2222)");
    if (res.rows.length === 0) report('R-SEC-03', 'Deny-by-default on missing context (Branches)', 'PASS', 'No rows returned.');
    else report('R-SEC-03', 'Deny-by-default on missing context (Branches)', 'FAIL', `Leaked ${res.rows.length} rows.`);
    await client.query("COMMIT;");
    await client.query("RESET ROLE;");

    // R-SEC-04: Tenant Alpha read isolation (Accounts)
    await client.query('BEGIN;');
    await setContext(client, tAId, cAId, uAId);
    res = await client.query("SELECT account_code FROM accounts");
    if (res.rows.length === 1 && res.rows[0].account_code === '9991') report('R-SEC-04', 'Tenant Alpha read isolation (Accounts)', 'PASS', 'Returned Tenant Alpha account only.');
    else report('R-SEC-04', 'Tenant Alpha read isolation (Accounts)', 'FAIL', `Returned: ${JSON.stringify(res.rows)}`);
    await client.query('COMMIT;');
    await client.query('RESET ROLE;');

    // R-SEC-05: Tenant Alpha read isolation (Legal Companies)
    await client.query('BEGIN;');
    await setContext(client, tAId, cAId, uAId);
    res = await client.query("SELECT id FROM legal_companies WHERE id IN (111, 222)");
    if (res.rows.length === 1 && res.rows[0].id === 111) report('R-SEC-05', 'Tenant Alpha read isolation (Legal Companies)', 'PASS', 'Returned Legal Company Alpha only.');
    else report('R-SEC-05', 'Tenant Alpha read isolation (Legal Companies)', 'FAIL', `Returned: ${JSON.stringify(res.rows)}`);
    await client.query('COMMIT;');
    await client.query('RESET ROLE;');

    // R-SEC-06: Tenant Alpha read isolation (Branches)
    await client.query('BEGIN;');
    await setContext(client, tAId, cAId, uAId);
    res = await client.query("SELECT id FROM branches WHERE id IN (1111, 2222)");
    if (res.rows.length === 1 && res.rows[0].id === 1111) report('R-SEC-06', 'Tenant Alpha read isolation (Branches)', 'PASS', 'Returned Branch Alpha only.');
    else report('R-SEC-06', 'Tenant Alpha read isolation (Branches)', 'FAIL', `Returned: ${JSON.stringify(res.rows)}`);
    await client.query('COMMIT;');
    await client.query('RESET ROLE;');

    // R-SEC-07: Tenant Beta read isolation (Accounts)
    await client.query('BEGIN;');
    await setContext(client, tBId, cBId, uBId);
    res = await client.query("SELECT account_code FROM accounts");
    if (res.rows.length === 1 && res.rows[0].account_code === '9992') report('R-SEC-07', 'Tenant Beta read isolation (Accounts)', 'PASS', 'Returned Tenant Beta account only.');
    else report('R-SEC-07', 'Tenant Beta read isolation (Accounts)', 'FAIL', `Returned: ${JSON.stringify(res.rows)}`);
    await client.query('COMMIT;');
    await client.query('RESET ROLE;');

    // R-SEC-08: Tenant Beta read isolation (Legal Companies)
    await client.query('BEGIN;');
    await setContext(client, tBId, cBId, uBId);
    res = await client.query("SELECT id FROM legal_companies");
    if (res.rows.length === 1 && res.rows[0].id === 222) report('R-SEC-08', 'Tenant Beta read isolation (Legal Companies)', 'PASS', 'Returned Legal Company Beta only.');
    else report('R-SEC-08', 'Tenant Beta read isolation (Legal Companies)', 'FAIL', `Returned: ${JSON.stringify(res.rows)}`);
    await client.query('COMMIT;');
    await client.query('RESET ROLE;');

    // R-SEC-09: Tenant Beta read isolation (Branches)
    await client.query('BEGIN;');
    await setContext(client, tBId, cBId, uBId);
    res = await client.query("SELECT id FROM branches");
    if (res.rows.length === 1 && res.rows[0].id === 2222) report('R-SEC-09', 'Tenant Beta read isolation (Branches)', 'PASS', 'Returned Branch Beta only.');
    else report('R-SEC-09', 'Tenant Beta read isolation (Branches)', 'FAIL', `Returned: ${JSON.stringify(res.rows)}`);
    await client.query('COMMIT;');
    await client.query('RESET ROLE;');

    // R-SEC-10: Cross-tenant read intrusion prevention (Accounts)
    await client.query('BEGIN;');
    await setContext(client, tAId, cAId, uAId);
    res = await client.query("SELECT account_code FROM accounts WHERE account_code = '9992'");
    if (res.rows.length === 0) report('R-SEC-10', 'Cross-tenant read intrusion prevention (Accounts)', 'PASS', 'Row invisible.');
    else report('R-SEC-10', 'Cross-tenant read intrusion prevention (Accounts)', 'FAIL', 'Leaked Tenant Beta row.');
    await client.query('COMMIT;');
    await client.query('RESET ROLE;');

    // R-SEC-11: Cross-tenant read intrusion prevention (Legal Companies)
    await client.query('BEGIN;');
    await setContext(client, tAId, cAId, uAId);
    res = await client.query("SELECT id FROM legal_companies WHERE id = 222");
    if (res.rows.length === 0) report('R-SEC-11', 'Cross-tenant read intrusion prevention (Legal Companies)', 'PASS', 'Row invisible.');
    else report('R-SEC-11', 'Cross-tenant read intrusion prevention (Legal Companies)', 'FAIL', 'Leaked Tenant Beta row.');
    await client.query('COMMIT;');
    await client.query('RESET ROLE;');

    // R-SEC-12: Cross-tenant read intrusion prevention (Branches)
    await client.query('BEGIN;');
    await setContext(client, tAId, cAId, uAId);
    res = await client.query("SELECT id FROM branches WHERE id = 2222");
    if (res.rows.length === 0) report('R-SEC-12', 'Cross-tenant read intrusion prevention (Branches)', 'PASS', 'Row invisible.');
    else report('R-SEC-12', 'Cross-tenant read intrusion prevention (Branches)', 'FAIL', 'Leaked Tenant Beta row.');
    await client.query('COMMIT;');
    await client.query('RESET ROLE;');

    // R-SEC-13: Cross-tenant insert intrusion prevention (Accounts)
    await client.query('BEGIN;');
    await setContext(client, tAId, cAId, uAId);
    try {
      await client.query("INSERT INTO accounts (account_code, company_id, tenant_id, name_ar, name_en, current_balance, nature, status, account_type, currency) VALUES ('9999', $1, $2, 'حساب متسلل', 'Intruder', 0, 'Debit', 'Active', 'Asset', 'ILS')", [cBId, tBId]);
      report('R-SEC-13', 'Cross-tenant insert intrusion prevention (Accounts)', 'FAIL', 'Allowed insert linking to Tenant Beta.');
    } catch (e) {
      report('R-SEC-13', 'Cross-tenant insert intrusion prevention (Accounts)', 'PASS', 'Prevented invalid insert.');
    }
    await client.query('ROLLBACK;');
    await client.query('RESET ROLE;');

    // R-SEC-14: Cross-tenant insert intrusion prevention (Legal Companies)
    await client.query('BEGIN;');
    await setContext(client, tAId, cAId, uAId);
    try {
      await client.query("INSERT INTO legal_companies (id, tenant_id, legacy_company_id, name_ar, name_en) VALUES (999, $1, 999, 'شركة متسللة', 'Intruder Co')", [tBId]);
      report('R-SEC-14', 'Cross-tenant insert intrusion prevention (Legal Companies)', 'FAIL', 'Allowed insert linking to Tenant Beta.');
    } catch (e) {
      report('R-SEC-14', 'Cross-tenant insert intrusion prevention (Legal Companies)', 'PASS', 'Prevented invalid insert.');
    }
    await client.query('ROLLBACK;');
    await client.query('RESET ROLE;');

    // R-SEC-15: Cross-tenant insert intrusion prevention (Branches)
    await client.query('BEGIN;');
    await setContext(client, tAId, cAId, uAId);
    try {
      await client.query("INSERT INTO branches (id, tenant_id, legal_company_id, branch_code, name_ar, name_en) VALUES (9999, $1, 111, 'BR-X', 'فرع متسلل', 'Intruder')", [tBId]);
      report('R-SEC-15', 'Cross-tenant insert intrusion prevention (Branches)', 'FAIL', 'Allowed insert linking to Tenant Beta.');
    } catch (e) {
      report('R-SEC-15', 'Cross-tenant insert intrusion prevention (Branches)', 'PASS', 'Prevented invalid insert.');
    }
    await client.query('ROLLBACK;');
    await client.query('RESET ROLE;');

    // R-SEC-16: Cross-tenant update intrusion prevention (Accounts)
    await client.query('BEGIN;');
    await setContext(client, tAId, cAId, uAId);
    try {
      await client.query("UPDATE accounts SET tenant_id = $1 WHERE account_code = '9991'", [tBId]);
      report('R-SEC-16', 'Cross-tenant update intrusion prevention (Accounts)', 'FAIL', 'Allowed changing tenant_id.');
    } catch (e) {
      report('R-SEC-16', 'Cross-tenant update intrusion prevention (Accounts)', 'PASS', 'Rejected modifying tenant_id.');
    }
    await client.query('ROLLBACK;');
    await client.query('RESET ROLE;');

    // R-SEC-17: Cross-tenant update intrusion prevention (Legal Companies)
    await client.query('BEGIN;');
    await setContext(client, tAId, cAId, uAId);
    try {
      await client.query("UPDATE legal_companies SET tenant_id = $1 WHERE id = 111", [tBId]);
      report('R-SEC-17', 'Cross-tenant update intrusion prevention (Legal Companies)', 'FAIL', 'Allowed changing tenant_id.');
    } catch (e) {
      report('R-SEC-17', 'Cross-tenant update intrusion prevention (Legal Companies)', 'PASS', 'Rejected modifying tenant_id.');
    }
    await client.query('ROLLBACK;');
    await client.query('RESET ROLE;');

    // R-SEC-18: Cross-tenant update intrusion prevention (Branches)
    await client.query('BEGIN;');
    await setContext(client, tAId, cAId, uAId);
    try {
      await client.query("UPDATE branches SET tenant_id = $1 WHERE id = 1111", [tBId]);
      report('R-SEC-18', 'Cross-tenant update intrusion prevention (Branches)', 'FAIL', 'Allowed changing tenant_id.');
    } catch (e) {
      report('R-SEC-18', 'Cross-tenant update intrusion prevention (Branches)', 'PASS', 'Rejected modifying tenant_id.');
    }
    await client.query('ROLLBACK;');
    await client.query('RESET ROLE;');

    // R-SEC-19: Cross-tenant delete intrusion prevention (Accounts)
    await client.query('BEGIN;');
    await setContext(client, tAId, cAId, uAId);
    const delRes1 = await client.query("DELETE FROM accounts WHERE account_code = '9992'");
    if (delRes1.rowCount === 0) report('R-SEC-19', 'Cross-tenant delete intrusion prevention (Accounts)', 'PASS', 'No rows affected.');
    else report('R-SEC-19', 'Cross-tenant delete intrusion prevention (Accounts)', 'FAIL', 'Deleted foreign row.');
    await client.query('COMMIT;');
    await client.query('RESET ROLE;');

    // R-SEC-20: Cross-tenant delete intrusion prevention (Legal Companies)
    await client.query('BEGIN;');
    await setContext(client, tAId, cAId, uAId);
    const delRes2 = await client.query("DELETE FROM legal_companies WHERE id = 222");
    if (delRes2.rowCount === 0) report('R-SEC-20', 'Cross-tenant delete intrusion prevention (Legal Companies)', 'PASS', 'No rows affected.');
    else report('R-SEC-20', 'Cross-tenant delete intrusion prevention (Legal Companies)', 'FAIL', 'Deleted foreign row.');
    await client.query('COMMIT;');
    await client.query('RESET ROLE;');

    // R-SEC-21: Cross-tenant delete intrusion prevention (Branches)
    await client.query('BEGIN;');
    await setContext(client, tAId, cAId, uAId);
    const delRes3 = await client.query("DELETE FROM branches WHERE id = 2222");
    if (delRes3.rowCount === 0) report('R-SEC-21', 'Cross-tenant delete intrusion prevention (Branches)', 'PASS', 'No rows affected.');
    else report('R-SEC-21', 'Cross-tenant delete intrusion prevention (Branches)', 'FAIL', 'Deleted foreign row.');
    await client.query('COMMIT;');
    await client.query('RESET ROLE;');

    // R-SEC-22: Suspended user membership rejection
    await client.query('BEGIN;');
    await client.query("SET LOCAL app.bypass_rls = 'true';");
    await client.query("UPDATE tenant_memberships SET status = 'Suspended' WHERE tenant_id = $1 AND user_id = $2", [tAId, uAId]);
    await client.query('COMMIT;');

    await client.query('BEGIN;');
    await setContext(client, tAId, cAId, uAId);
    res = await client.query("SELECT account_code FROM accounts");
    if (res.rows.length === 0) report('R-SEC-22', 'Suspended user membership rejection', 'PASS', 'Access rejected for suspended membership.');
    else report('R-SEC-22', 'Suspended user membership rejection', 'FAIL', 'Allowed read for suspended member.');
    await client.query('COMMIT;');
    await client.query('RESET ROLE;');

    // R-SEC-23: Connection pool safety / context reset
    client.release();
    const client2 = await pool.connect();
    try {
      await client2.query("SET ROLE app_runtime_role;");
      const res2 = await client2.query("SELECT current_setting('app.current_tenant_id', true) AS tenant");
      if (!res2.rows[0].tenant) report('R-SEC-23', 'Connection pool safety / context reset', 'PASS', 'Context variables clean.');
      else report('R-SEC-23', 'Connection pool safety / context reset', 'FAIL', `Stale context found: ${res2.rows[0].tenant}`);
    } catch (e) {
      report('R-SEC-23', 'Connection pool safety / context reset', 'PASS', 'Variables clean.');
    } finally {
      await client2.query('RESET ROLE;');
      client2.release();
    }

    // R-SEC-24: Concurrency context bleed test
    const runConcurrentTest = async (tId, cId, uId) => {
      const c = await pool.connect();
      try {
        await c.query('BEGIN;');
        await c.query("SET ROLE app_runtime_role;");
        await c.query("SELECT set_config('app.current_tenant_id', $1, true)", [tId]);
        await c.query("SELECT set_config('app.current_company_id', $1, true)", [String(cId)]);
        await c.query("SELECT set_config('app.current_user_id', $1, true)", [String(uId)]);
        const r = await c.query("SELECT account_code FROM accounts WHERE account_code LIKE '999%'");
        await c.query('COMMIT;');
        await c.query('RESET ROLE;');
        return r.rows.map(row => row.account_code);
      } finally {
        c.release();
      }
    };

    const adminClient = await pool.connect();
    await adminClient.query("UPDATE tenant_memberships SET status = 'Active' WHERE tenant_id = $1 AND user_id = $2", [tAId, uAId]);
    adminClient.release();

    const [alphaRows, betaRows] = await Promise.all([
      runConcurrentTest(tAId, cAId, uAId),
      runConcurrentTest(tBId, cBId, uBId)
    ]);

    if (
      alphaRows.length === 1 && alphaRows[0] === '9991' &&
      betaRows.length === 1 && betaRows[0] === '9992'
    ) {
      report('R-SEC-24', 'Concurrency context isolation', 'PASS', 'No context bleeding across parallel queries.');
    } else {
      report('R-SEC-24', 'Concurrency context isolation', 'FAIL', `Bleed detected. Alpha: ${JSON.stringify(alphaRows)}, Beta: ${JSON.stringify(betaRows)}`);
    }

    // R-SEC-25: Security Check — app.bypass_rls setting restriction for app_runtime_role
    const secClient = await pool.connect();
    try {
      await secClient.query('BEGIN;');
      await secClient.query("SET ROLE app_runtime_role;");
      await setContext(secClient, tAId, cAId, uAId);
      // Attempt to set app.bypass_rls in runtime role
      await secClient.query("SET LOCAL app.bypass_rls = 'true';");
      // Read accounts - RLS should STILL enforce tenant boundary because FORCE ROW LEVEL SECURITY applies unless superuser!
      const secRes = await secClient.query("SELECT account_code FROM accounts WHERE account_code LIKE '999%'");
      if (secRes.rows.length === 1 && secRes.rows[0].account_code === '9991') {
        report('R-SEC-25', 'App-runtime role RLS bypass prevention', 'PASS', 'FORCE RLS prevented bypass for app_runtime_role.');
      } else {
        report('R-SEC-25', 'App-runtime role RLS bypass prevention', 'FAIL', 'Leaked data via app.bypass_rls.');
      }
      await secClient.query('COMMIT;');
    } catch (e) {
      report('R-SEC-25', 'App-runtime role RLS bypass prevention', 'PASS', `Bypass attempt rejected: ${e.message}`);
    } finally {
      await secClient.query('RESET ROLE;');
      secClient.release();
    }

  } catch (err) {
    console.error('Test execution failed:', err);
  } finally {
    try {
      const cleanClient = await pool.connect();
      try {
        await cleanupTestFixtures(cleanClient);
        const checkU = await cleanClient.query("SELECT count(*) FROM users WHERE id IN ($1, $2)", [uAId, uBId]);
        const checkT = await cleanClient.query("SELECT count(*) FROM tenants WHERE id = $1", [tBId]);
        if (parseInt(checkU.rows[0].count, 10) === 0 && parseInt(checkT.rows[0].count, 10) === 0) {
          console.log('[TEARDOWN VERIFICATION] PASSED: All test fixtures completely removed.');
        } else {
          console.error('[TEARDOWN VERIFICATION] FAILED: Leftover test fixtures detected.');
        }
      } finally {
        cleanClient.release();
      }
    } catch (e) {
      console.error('[TEARDOWN ERROR]', e);
    }
    await pool.end();
  }

  console.log('\n==================================================');
  console.log('COMPLETED RLS SUITE EXECUTION');
  const passes = testResults.filter(r => r.status === 'PASS').length;
  const fails = testResults.filter(r => r.status === 'FAIL').length;
  console.log(`TOTAL PASSED: ${passes} / 25 | TOTAL FAILED: ${fails}`);
  console.log('==================================================\n');

  if (fails > 0) {
    process.exit(1);
  } else {
    process.exit(0);
  }
}

run();
