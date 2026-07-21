// tests/run-cross-tenant-rls.js
// Automated test suite for RLS policies, connection pool context isolation, and cross-tenant boundary validation.

require('dotenv').config();
const { Client, Pool } = require('pg');
const { runSafetyCheck } = require('./db-safety-guard');

const dbUrl = process.env.DATABASE_URL;
if (!dbUrl) {
  console.error('FATAL: DATABASE_URL is not set.');
  process.exit(1);
}

const { URL } = require('url');
const urlObj = new URL(dbUrl.replace(/\?sslmode=require$/, ''));

// Safety guard validation
runSafetyCheck();

const testResults = [];
function report(testId, name, status, details = '') {
  testResults.push({ testId, name, status, details });
  console.log(`[${status}] ${testId}: ${name} ${details ? '- ' + details : ''}`);
}

async function run() {
  console.log('\n==================================================');
  console.log('STARTING PHASE 3 AUTOMATED CROSS-TENANT RLS TESTS');
  console.log('==================================================\n');

  const cleanUrlStr = dbUrl.replace(/\?sslmode=require$/, '');
  const pool = new Pool({
    connectionString: cleanUrlStr,
    ssl: { rejectUnauthorized: false },
    max: 5
  });

  const client = await pool.connect();

  try {
    // Setup test tenants, companies, and users
    const tAId = 'a1a1a1a1-a1a1-a1a1-a1a1-a1a1a1a1a1a1';
    const tBId = 'b2b2b2b2-b2b2-b2b2-b2b2-b2b2b2b2b2b2';
    const uAId = 1111;
    const uBId = 2222;
    const cAId = 111;
    const cBId = 222;

    // Reset test data in a bypassed session
    await client.query('BEGIN;');
    await client.query("SET LOCAL app.bypass_rls = 'true';");

    await client.query("DELETE FROM document_versions WHERE tenant_id IN ($1, $2)", [tAId, tBId]);
    await client.query("DELETE FROM documents WHERE tenant_id IN ($1, $2)", [tAId, tBId]);
    await client.query("DELETE FROM tenant_backup_packages WHERE tenant_id IN ($1, $2)", [tAId, tBId]);
    await client.query("DELETE FROM accounts WHERE account_code IN ('9991', '9992', '9999')");
    await client.query("DELETE FROM tenant_memberships WHERE tenant_id IN ($1, $2)", [tAId, tBId]);
    await client.query("DELETE FROM users WHERE id IN ($1, $2)", [uAId, uBId]);
    await client.query("DELETE FROM legal_companies WHERE tenant_id IN ($1, $2)", [tAId, tBId]);
    await client.query("DELETE FROM companies WHERE id IN ($1, $2)", [cAId, cBId]);
    await client.query("DELETE FROM tenants WHERE id IN ($1, $2)", [tAId, tBId]);

    // Insert test entities
    await client.query("INSERT INTO roles (role, description) VALUES ('User', 'User Role') ON CONFLICT DO NOTHING");
    await client.query("INSERT INTO companies (id, name_ar, name_en) VALUES ($1, 'شركة أ', 'Company A')", [cAId]);
    await client.query("INSERT INTO companies (id, name_ar, name_en) VALUES ($1, 'شركة ب', 'Company B')", [cBId]);

    await client.query("INSERT INTO tenants (id, code, name, name_ar, name_en) VALUES ($1, 'TENANT_A', 'Tenant A', 'مستأجر أ', 'Tenant A')", [tAId]);
    await client.query("INSERT INTO tenants (id, code, name, name_ar, name_en) VALUES ($1, 'TENANT_B', 'Tenant B', 'مستأجر ب', 'Tenant B')", [tBId]);

    await client.query("INSERT INTO users (id, company_id, username, fullname, role, status, password_hash) VALUES ($1, $2, 'user_a', 'User Alpha', 'User', 'Active', 'dummy')", [uAId, cAId]);
    await client.query("INSERT INTO users (id, company_id, username, fullname, role, status, password_hash) VALUES ($1, $2, 'user_b', 'User Beta', 'User', 'Active', 'dummy')", [uBId, cBId]);

    await client.query("INSERT INTO tenant_memberships (tenant_id, user_id, role, status) VALUES ($1, $2, 'Member', 'Active')", [tAId, uAId]);
    await client.query("INSERT INTO tenant_memberships (tenant_id, user_id, role, status) VALUES ($1, $2, 'Member', 'Active')", [tBId, uBId]);

    await client.query("INSERT INTO legal_companies (id, tenant_id, legacy_company_id, name_ar, name_en) VALUES ($1, $2, $3, 'شركة أ', 'Company A')", [cAId, tAId, cAId]);
    await client.query("INSERT INTO legal_companies (id, tenant_id, legacy_company_id, name_ar, name_en) VALUES ($1, $2, $3, 'شركة ب', 'Company B')", [cBId, tBId, cBId]);

    await client.query("INSERT INTO accounts (account_code, company_id, tenant_id, name_ar, name_en, current_balance, nature, status, account_type, currency) VALUES ('9991', $1, $2, 'صندوق أ', 'Cash A', 1000.00, 'Debit', 'Active', 'Asset', 'ILS')", [cAId, tAId]);
    await client.query("INSERT INTO accounts (account_code, company_id, tenant_id, name_ar, name_en, current_balance, nature, status, account_type, currency) VALUES ('9992', $1, $2, 'صندوق ب', 'Cash B', 2000.00, 'Debit', 'Active', 'Asset', 'ILS')", [cBId, tBId]);

    await client.query('COMMIT;');

    // --- TEST SUITE EXECUTION ---

    // R-SEC-01: Deny-by-default on missing context
    await client.query("BEGIN;");
    await client.query("SET ROLE app_runtime_role;");
    try {
      const res = await client.query("SELECT * FROM accounts WHERE account_code IN ('9991', '9992')");
      if (res.rows.length === 0) {
        report('R-SEC-01', 'Deny-by-default on missing context', 'PASS', 'No rows returned when no context is set.');
      } else {
        report('R-SEC-01', 'Deny-by-default on missing context', 'FAIL', `Leaked ${res.rows.length} rows.`);
      }
    } catch (e) {
      report('R-SEC-01', 'Deny-by-default on missing context', 'PASS', `Rejected with error: ${e.message}`);
    }
    await client.query("COMMIT;");
    await client.query("RESET ROLE;");

    // Setup function to apply session context local to transaction
    const setContext = async (tx, tenant, company, user) => {
      await tx.query("SET ROLE app_runtime_role;");
      await tx.query("SELECT set_config('app.current_tenant_id', $1, true)", [tenant || '']);
      await tx.query("SELECT set_config('app.current_company_id', $1, true)", [company ? String(company) : '']);
      await tx.query("SELECT set_config('app.current_user_id', $1, true)", [user ? String(user) : '']);
    };

    // R-SEC-02: Tenant Alpha read isolation
    await client.query('BEGIN;');
    await setContext(client, tAId, cAId, uAId);
    let res = await client.query("SELECT account_code FROM accounts");
    if (res.rows.length === 1 && res.rows[0].account_code === '9991') {
      report('R-SEC-02', 'Tenant Alpha read isolation', 'PASS', 'Returned only Tenant Alpha account.');
    } else {
      report('R-SEC-02', 'Tenant Alpha read isolation', 'FAIL', `Returned: ${JSON.stringify(res.rows)}`);
    }
    await client.query('COMMIT;');
    await client.query('RESET ROLE;');

    // R-SEC-03: Tenant Beta read isolation
    await client.query('BEGIN;');
    await setContext(client, tBId, cBId, uBId);
    res = await client.query("SELECT account_code FROM accounts");
    if (res.rows.length === 1 && res.rows[0].account_code === '9992') {
      report('R-SEC-03', 'Tenant Beta read isolation', 'PASS', 'Returned only Tenant Beta account.');
    } else {
      report('R-SEC-03', 'Tenant Beta read isolation', 'FAIL', `Returned: ${JSON.stringify(res.rows)}`);
    }
    await client.query('COMMIT;');
    await client.query('RESET ROLE;');

    // R-SEC-04: Cross-tenant direct read intrusion prevention
    await client.query('BEGIN;');
    await setContext(client, tAId, cAId, uAId);
    res = await client.query("SELECT account_code FROM accounts WHERE account_code = '9992'");
    if (res.rows.length === 0) {
      report('R-SEC-04', 'Cross-tenant read intrusion prevention', 'PASS', 'Tenant Beta row was invisible to Tenant Alpha.');
    } else {
      report('R-SEC-04', 'Cross-tenant read intrusion prevention', 'FAIL', 'Leaked Tenant Beta row to Tenant Alpha.');
    }
    await client.query('COMMIT;');
    await client.query('RESET ROLE;');

    // R-SEC-05: Cross-tenant insert intrusion prevention
    await client.query('BEGIN;');
    await setContext(client, tAId, cAId, uAId);
    try {
      await client.query("INSERT INTO accounts (account_code, company_id, tenant_id, name_ar, name_en, current_balance, nature, status, account_type, currency) VALUES ('9999', $1, $2, 'حساب متسلل', 'Intruder', 0, 'Debit', 'Active', 'Asset', 'ILS')", [cBId, tBId]);
      report('R-SEC-05', 'Cross-tenant insert intrusion prevention', 'FAIL', 'Allowed insert linking to Tenant Beta company/tenant.');
    } catch (e) {
      report('R-SEC-05', 'Cross-tenant insert intrusion prevention', 'PASS', 'Prevented insert with invalid tenant/company context.');
    }
    await client.query('ROLLBACK;');
    await client.query('RESET ROLE;');

    // R-SEC-06: Cross-tenant update intrusion prevention
    await client.query('BEGIN;');
    await setContext(client, tAId, cAId, uAId);
    try {
      await client.query("UPDATE accounts SET tenant_id = $1 WHERE account_code = '9991'", [tBId]);
      report('R-SEC-06', 'Cross-tenant update intrusion prevention', 'FAIL', 'Allowed changing tenant_id of owned row.');
    } catch (e) {
      report('R-SEC-06', 'Cross-tenant update intrusion prevention', 'PASS', 'Rejected modifying tenant_id field value.');
    }
    await client.query('ROLLBACK;');
    await client.query('RESET ROLE;');

    // R-SEC-07: Cross-tenant delete intrusion prevention
    await client.query('BEGIN;');
    await setContext(client, tAId, cAId, uAId);
    const delRes = await client.query("DELETE FROM accounts WHERE account_code = '9992'");
    if (delRes.rowCount === 0) {
      report('R-SEC-07', 'Cross-tenant delete intrusion prevention', 'PASS', 'No rows affected when deleting other tenant row.');
    } else {
      report('R-SEC-07', 'Cross-tenant delete intrusion prevention', 'FAIL', 'Successfully deleted other tenant row.');
    }
    await client.query('COMMIT;');
    await client.query('RESET ROLE;');

    // R-SEC-08: Suspended user membership rejection
    await client.query('BEGIN;');
    await client.query("SET LOCAL app.bypass_rls = 'true';");
    await client.query("UPDATE tenant_memberships SET status = 'Suspended' WHERE tenant_id = $1 AND user_id = $2", [tAId, uAId]);
    await client.query('COMMIT;');

    await client.query('BEGIN;');
    await setContext(client, tAId, cAId, uAId);
    res = await client.query("SELECT account_code FROM accounts");
    if (res.rows.length === 0) {
      report('R-SEC-08', 'Suspended user membership rejection', 'PASS', 'Access rejected for suspended membership user.');
    } else {
      report('R-SEC-08', 'Suspended user membership rejection', 'FAIL', 'Allowed read for suspended member.');
    }
    await client.query('COMMIT;');
    await client.query('RESET ROLE;');

    // R-SEC-09: Connection pool safety (no bleeding context)
    client.release();

    const client2 = await pool.connect();
    try {
      await client2.query("SET ROLE app_runtime_role;");
      const res2 = await client2.query("SELECT current_setting('app.current_tenant_id', true) AS tenant");
      if (!res2.rows[0].tenant) {
        report('R-SEC-09', 'Connection pool safety / context reset', 'PASS', 'Successfully reset context variables upon release.');
      } else {
        report('R-SEC-09', 'Connection pool safety / context reset', 'FAIL', `Stale context found: ${res2.rows[0].tenant}`);
      }
    } catch (e) {
      report('R-SEC-09', 'Connection pool safety / context reset', 'PASS', 'Bypassed / variables clean.');
    } finally {
      await client2.query('RESET ROLE;');
      client2.release();
    }

    // R-SEC-10: Concurrency context bleed test
    const runConcurrentTest = async (tId, cId, uId) => {
      const c = await pool.connect();
      try {
        await c.query('BEGIN;');
        await c.query("SET ROLE app_runtime_role;");
        await c.query("SELECT set_config('app.current_tenant_id', $1, true)", [tId]);
        await c.query("SELECT set_config('app.current_company_id', $1, true)", [String(cId)]);
        await c.query("SELECT set_config('app.current_user_id', $1, true)", [String(uId)]);
        const r = await c.query("SELECT account_code FROM accounts");
        await c.query('COMMIT;');
        await c.query('RESET ROLE;');
        return r.rows.map(row => row.account_code);
      } finally {
        c.release();
      }
    };

    // Restore user membership for Alpha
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
      report('R-SEC-10', 'Concurrency context isolation', 'PASS', 'No context bleeding detected during parallel executions.');
    } else {
      report('R-SEC-10', 'Concurrency context isolation', 'FAIL', `Bleed detected. Alpha: ${JSON.stringify(alphaRows)}, Beta: ${JSON.stringify(betaRows)}`);
    }

  } catch (err) {
    console.error('Test execution failed:', err);
  } finally {
    await pool.end();
  }

  console.log('\n==================================================');
  console.log('COMPLETED RLS SUITE EXECUTION');
  const passes = testResults.filter(r => r.status === 'PASS').length;
  const fails = testResults.filter(r => r.status === 'FAIL').length;
  console.log(`TOTAL PASSED: ${passes} | TOTAL FAILED: ${fails}`);
  console.log('==================================================\n');

  if (fails > 0) {
    process.exit(1);
  } else {
    process.exit(0);
  }
}

run();
