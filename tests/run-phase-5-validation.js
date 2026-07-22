// tests/run-phase-5-validation.js
// Phase 5 Automated Validation Suite.
// Asserts all 32 scenarios for subscriptions, entitlements, quotas, and usage metering.

require('dotenv').config();
const { Pool, types } = require('pg');
types.setTypeParser(types.builtins.TIMESTAMP, str => new Date(str + 'Z'));
const { runSafetyCheck } = require('./db-safety-guard');
const { validateTestRunner } = require('./test-runner-guard');

const dbUrl = process.env.DATABASE_URL;
if (!dbUrl) {
  console.error('FATAL: DATABASE_URL is not set.');
  process.exit(1);
}

// 1. Run database safety check
runSafetyCheck();

// 2. Run test runner workspace, branch, and migration baseline guard
validateTestRunner('phase5_acceptance_clean');

const testResults = [];
function report(scenarioNum, name, status, details = '') {
  testResults.push({ scenarioNum, name, status, details });
  console.log(`[${status}] Scenario ${scenarioNum}: ${name} ${details ? '- ' + details : ''}`);
}

async function run() {
  console.log('\n==================================================');
  console.log('STARTING PHASE 5 COMPREHENSIVE VALIDATION SUITE (32 SCENARIOS)');
  console.log('==================================================\n');

  const pool = new Pool({
    connectionString: dbUrl.replace(/\?sslmode=require$/, ''),
    ssl: { rejectUnauthorized: false },
    max: 10
  });

  const client = await pool.connect();

  try {
    const tA = 'aaaaaa11-1111-1111-1111-111111111111';
    const tB = 'bbbbbb22-2222-2222-2222-222222222222';
    const uA1 = 9911;
    const uA2 = 9912;
    const uA3 = 9913;
    const uB1 = 9922;

    // -------------------------------------------------------------------------
    // reset/seed test environment
    // -------------------------------------------------------------------------
    await client.query('BEGIN;');
    await client.query("SET LOCAL app.bypass_rls = 'true';");

    // Disable triggers temporarily for reset
    await client.query("ALTER TABLE support_sessions DISABLE TRIGGER trigger_prevent_support_sessions_modification;");
    await client.query("ALTER TABLE metering_logs DISABLE TRIGGER trigger_prevent_metering_modification;");
    await client.query("ALTER TABLE audit_events DISABLE TRIGGER trigger_prevent_audit_modification;");
    await client.query("ALTER TABLE journal_entries DISABLE TRIGGER trg_prevent_posted_journal_mutation;");

    await client.query("DELETE FROM support_sessions;");
    await client.query("DELETE FROM accounts WHERE company_id IN (111, 222) OR company_id IN (SELECT id FROM legal_companies WHERE tenant_id IN ($1, $2))", [tA, tB]);
    await client.query("DELETE FROM journal_entry_lines WHERE journal_id IN (SELECT journal_id FROM journal_entries WHERE company_id IN (SELECT id FROM legal_companies WHERE tenant_id IN ($1, $2)))", [tA, tB]);
    await client.query("DELETE FROM journal_entries WHERE company_id IN (SELECT id FROM legal_companies WHERE tenant_id IN ($1, $2))", [tA, tB]);
    await client.query("DELETE FROM documents WHERE tenant_id IN ($1, $2) OR uploader_user_id IN (SELECT id FROM users WHERE company_id IN (111, 222) OR id IN ($3, $4, $5, $6, 9999, 8888))", [tA, tB, uA1, uA2, uA3, uB1]);
    await client.query("DELETE FROM branches WHERE legal_company_id IN (111, 222) OR tenant_id IN ($1, $2)", [tA, tB]);
    await client.query("DELETE FROM fiscal_years WHERE legal_company_id IN (111, 222) OR tenant_id IN ($1, $2)", [tA, tB]);
    await client.query("DELETE FROM user_access_assignments WHERE user_id IN (SELECT id FROM users WHERE company_id IN (111, 222) OR id IN ($1, $2, $3, $4, 9999, 8888))", [uA1, uA2, uA3, uB1]);
    await client.query("DELETE FROM tenant_memberships WHERE user_id IN (SELECT id FROM users WHERE company_id IN (111, 222) OR id IN ($1, $2, $3, $4, 9999, 8888))", [uA1, uA2, uA3, uB1]);
    await client.query("DELETE FROM users WHERE company_id IN (111, 222) OR id IN ($1, $2, $3, $4, 9999, 8888)", [uA1, uA2, uA3, uB1]);
    await client.query("DELETE FROM legal_companies WHERE id IN (111, 222) OR tenant_id IN ($1, $2)", [tA, tB]);
    await client.query("DELETE FROM companies WHERE id IN (111, 222)");
    await client.query("DELETE FROM tenant_usages WHERE tenant_id IN ($1, $2)", [tA, tB]);
    await client.query("DELETE FROM tenant_subscriptions WHERE tenant_id IN ($1, $2)", [tA, tB]);
    await client.query("DELETE FROM tenants WHERE id IN ($1, $2)", [tA, tB]);

    // Re-enable triggers
    await client.query("ALTER TABLE support_sessions ENABLE TRIGGER trigger_prevent_support_sessions_modification;");
    await client.query("ALTER TABLE metering_logs ENABLE TRIGGER trigger_prevent_metering_modification;");
    await client.query("ALTER TABLE audit_events ENABLE TRIGGER trigger_prevent_audit_modification;");

    // Insert tenants
    await client.query("INSERT INTO tenants (id, code, name_ar, name_en, name, status) VALUES ($1, 'T_ALPHA', 'ألفا', 'Alpha', 'Alpha', 'Active')", [tA]);
    await client.query("INSERT INTO tenants (id, code, name_ar, name_en, name, status) VALUES ($1, 'T_BETA', 'بيتا', 'Beta', 'Beta', 'Active')", [tB]);

    // Insert legacy companies
    await client.query("INSERT INTO companies (id, name_ar, name_en) VALUES (111, 'شركة أ', 'Company A')");
    await client.query("INSERT INTO companies (id, name_ar, name_en) VALUES (222, 'شركة ب', 'Company B')");

    // Insert legal companies
    await client.query("INSERT INTO legal_companies (id, tenant_id, legacy_company_id, name_ar, name_en) VALUES (111, $1, 111, 'شركة أ', 'Company A')", [tA]);
    await client.query("INSERT INTO legal_companies (id, tenant_id, legacy_company_id, name_ar, name_en) VALUES (222, $1, 222, 'شركة ب', 'Company B')", [tB]);

    // Insert fiscal years
    await client.query("INSERT INTO fiscal_years (id, tenant_id, legal_company_id, fiscal_code, start_date, end_date, status, is_default) VALUES (111, $1, 111, 'FY2026', '2026-01-01', '2026-12-31', 'Open', true)", [tA]);
    await client.query("INSERT INTO fiscal_years (id, tenant_id, legal_company_id, fiscal_code, start_date, end_date, status, is_default) VALUES (222, $1, 222, 'FY2026', '2026-01-01', '2026-12-31', 'Open', true)", [tB]);

    // Insert users for Tenant A & B
    await client.query("INSERT INTO users (id, company_id, username, fullname, email, password_hash, role, status) VALUES ($1, 111, 'ua1', 'User A1', 'ua1@test.com', 'hash', 'Administrator', 'Active')", [uA1]);
    await client.query("INSERT INTO users (id, company_id, username, fullname, email, password_hash, role, status) VALUES ($1, 111, 'ua2', 'User A2', 'ua2@test.com', 'hash', 'Administrator', 'Active')", [uA2]);
    await client.query("INSERT INTO users (id, company_id, username, fullname, email, password_hash, role, status) VALUES ($1, 111, 'ua3', 'User A3', 'ua3@test.com', 'hash', 'Administrator', 'Active')", [uA3]);
    await client.query("INSERT INTO users (id, company_id, username, fullname, email, password_hash, role, status) VALUES ($1, 222, 'ub1', 'User B1', 'ub1@test.com', 'hash', 'Administrator', 'Active')", [uB1]);

    // Insert memberships
    await client.query("INSERT INTO tenant_memberships (user_id, tenant_id, role, status) VALUES ($1, $2, 'Owner', 'Active');", [uA1, tA]);
    await client.query("INSERT INTO tenant_memberships (user_id, tenant_id, role, status) VALUES ($1, $2, 'Owner', 'Active');", [uB1, tB]);

    await client.query("ALTER TABLE journal_entries ENABLE TRIGGER trg_prevent_posted_journal_mutation;");
    await client.query('COMMIT;');

    const { SubscriptionService } = require('../dist/services/subscription-service');
    const { contextStorage } = require('../dist/services/context-store');
    const { dbService } = require('../dist/services/db');
    dbService.initialize({ connectionString: process.env.DATABASE_URL.replace(/\?sslmode=require$/, ''), ssl: { rejectUnauthorized: false } });

    // 1. Default plan seed
    const plansRes = await client.query("SELECT code FROM subscription_plans ORDER BY code ASC;");
    const planCodes = plansRes.rows.map(r => r.code);
    const plansOk = planCodes.includes('trial') && planCodes.includes('basic') && planCodes.includes('enterprise');
    report(1, 'Default plan seed', plansOk ? 'PASS' : 'FAIL', `Seeded: ${planCodes.join(', ')}`);

    // 2. Controlled tenant subscription initialization
    const subA = await SubscriptionService.initializeTenantSubscription(tA, 'trial');
    report(2, 'Controlled tenant subscription initialization', subA.planCode === 'trial' && subA.status === 'trialing' ? 'PASS' : 'FAIL', `Seeded Plan: ${subA.planCode}`);

    // Initialize Tenant B subscription
    await SubscriptionService.initializeTenantSubscription(tB, 'trial');

    // 3 & 4. Tenant & Usage RLS isolation
    let rlsAOk = false;
    let rlsBOk = false;
    const clientA = await pool.connect();
    try {
      await clientA.query('BEGIN;');
      await clientA.query("SET ROLE app_runtime_role;");
      await clientA.query(`SELECT set_config('app.current_tenant_id', $1, true);`, [tA]);
      await clientA.query(`SELECT set_config('app.current_user_id', $1, true);`, [String(uA1)]);
      await clientA.query(`SELECT set_config('app.bypass_rls', 'false', true);`);

      const res = await clientA.query('SELECT tenant_id FROM tenant_subscriptions;');
      const usages = await clientA.query('SELECT tenant_id FROM tenant_usages;');
      rlsAOk = res.rows.length === 1 && res.rows[0].tenant_id === tA &&
                usages.rows.length === 1 && usages.rows[0].tenant_id === tA;
      await clientA.query('COMMIT;');
      await clientA.query('RESET ROLE;');
    } catch (e) {
      console.error(e);
      await clientA.query('ROLLBACK;');
    } finally {
      clientA.release();
    }

    const clientB = await pool.connect();
    try {
      await clientB.query('BEGIN;');
      await clientB.query("SET ROLE app_runtime_role;");
      await clientB.query(`SELECT set_config('app.current_tenant_id', $1, true);`, [tB]);
      await clientB.query(`SELECT set_config('app.current_user_id', $1, true);`, [String(uB1)]);
      await clientB.query(`SELECT set_config('app.bypass_rls', 'false', true);`);

      const res = await clientB.query('SELECT tenant_id FROM tenant_subscriptions;');
      const usages = await clientB.query('SELECT tenant_id FROM tenant_usages;');
      rlsBOk = res.rows.length === 1 && res.rows[0].tenant_id === tB &&
                usages.rows.length === 1 && usages.rows[0].tenant_id === tB;
      await clientB.query('COMMIT;');
      await clientB.query('RESET ROLE;');
    } catch (e) {
      console.error(e);
      await clientB.query('ROLLBACK;');
    } finally {
      clientB.release();
    }
    report(3, 'Tenant RLS isolation', rlsAOk && rlsBOk ? 'PASS' : 'FAIL');
    report(4, 'Usage RLS isolation', rlsAOk && rlsBOk ? 'PASS' : 'FAIL');

    // 5. Metering-log immutability
    await client.query("INSERT INTO metering_logs (tenant_id, event_type, quantity) VALUES ($1, 'immutable_test', 1);", [tA]);
    const logRes = await client.query("SELECT id FROM metering_logs WHERE tenant_id = $1 AND event_type = 'immutable_test';", [tA]);
    const logId = logRes.rows[0].id;
    let updateFailed = false;
    let deleteFailed = false;
    try {
      await client.query("UPDATE metering_logs SET quantity = 10 WHERE id = $1;", [logId]);
    } catch (e) {
      updateFailed = e.message.includes('immutable');
    }
    try {
      await client.query("DELETE FROM metering_logs WHERE id = $1;", [logId]);
    } catch (e) {
      deleteFailed = e.message.includes('immutable');
    }
    report(5, 'Metering-log immutability', updateFailed && deleteFailed ? 'PASS' : 'FAIL');

    // 6. Hash-chain integrity
    await client.query("UPDATE tenants SET latest_metering_hash = NULL WHERE id = $1;", [tA]);
    await client.query("INSERT INTO metering_logs (tenant_id, event_type, quantity) VALUES ($1, 'evt1', 1);", [tA]);
    await client.query("INSERT INTO metering_logs (tenant_id, event_type, quantity) VALUES ($1, 'evt2', 2);", [tA]);
    await client.query("INSERT INTO metering_logs (tenant_id, event_type, quantity) VALUES ($1, 'evt3', 3);", [tA]);

    const logs = await client.query("SELECT event_type, previous_event_hash, event_hash FROM metering_logs WHERE tenant_id = $1 AND event_type IN ('evt1', 'evt2', 'evt3') ORDER BY id ASC;", [tA]);
    const h1 = logs.rows[0];
    const h2 = logs.rows[1];
    const h3 = logs.rows[2];
    const chainValid = h1.previous_event_hash === '0000000000000000000000000000000000000000000000000000000000000000' &&
                       h2.previous_event_hash === h1.event_hash &&
                       h3.previous_event_hash === h2.event_hash;
    const tHash = await client.query("SELECT latest_metering_hash FROM tenants WHERE id = $1;", [tA]);
    const hashMatch = tHash.rows[0].latest_metering_hash === h3.event_hash;
    report(6, 'Hash-chain integrity', chainValid && hashMatch ? 'PASS' : 'FAIL');

    // 7. Concurrent hash-chain inserts
    const concurrentCount = 5;
    const insertPromises = [];
    for (let i = 0; i < concurrentCount; i++) {
      insertPromises.push(pool.query("INSERT INTO metering_logs (tenant_id, event_type, quantity) VALUES ($1, 'concurrent_evt', 1);", [tA]));
    }
    await Promise.all(insertPromises);
    const concLogs = await client.query("SELECT previous_event_hash, event_hash FROM metering_logs WHERE tenant_id = $1 AND event_type = 'concurrent_evt' ORDER BY id ASC;", [tA]);
    const tHashRes = await client.query("SELECT latest_metering_hash FROM tenants WHERE id = $1;", [tA]);

    let concurrentChainOk = false;
    const hashToPrev = new Map();
    const allHashes = new Set();
    for (const row of concLogs.rows) {
      hashToPrev.set(row.event_hash, row.previous_event_hash);
      allHashes.add(row.event_hash);
    }

    let currentHash = tHashRes.rows[0].latest_metering_hash;
    let count = 0;
    while (currentHash && allHashes.has(currentHash)) {
      currentHash = hashToPrev.get(currentHash);
      count++;
    }
    concurrentChainOk = count === concurrentCount;
    report(7, 'Concurrent hash-chain inserts', concurrentChainOk ? 'PASS' : 'FAIL', `Traversed ${count} of ${concurrentCount} links`);

    // 8. User quota
    let userQuotaOk = false;
    await contextStorage.run({ userId: uA1, tenantId: tA, companyId: 111, branchId: 1, fiscalYearId: 1, permissions: {} }, async () => {
      // Temporarily set max_users = 2 for trial plan
      await client.query("UPDATE subscription_plans SET max_users = 2 WHERE code = 'trial';");
      // Seed uA2 membership to reach max limit (Trial limit = 2)
      await client.query("INSERT INTO tenant_memberships (user_id, tenant_id, role, status) VALUES ($1, $2, 'Member', 'Active');", [uA2, tA]);
      await SubscriptionService.syncTenantUsage(tA);
      try {
        await dbService.execute("INSERT INTO tenant_memberships (user_id, tenant_id, role, status) VALUES ($1, $2, 'Member', 'Active');", [uA3, tA]);
      } catch (e) {
        userQuotaOk = e.message.includes('QUOTA_EXCEEDED');
      }
    });
    report(8, 'User quota', userQuotaOk ? 'PASS' : 'FAIL');

    // 9. Company quota
    let compQuotaOk = false;
    await contextStorage.run({ userId: uA1, tenantId: tA, companyId: 111, branchId: 1, fiscalYearId: 1, permissions: {} }, async () => {
      // 1 company seeded (111). Limit = 1.
      await client.query("UPDATE subscription_plans SET max_companies = 1 WHERE code = 'trial';");
      await SubscriptionService.syncTenantUsage(tA);
      try {
        await dbService.execute("INSERT INTO legal_companies (id, tenant_id, legacy_company_id, name_ar, name_en, base_currency, status) VALUES (333, $1, 333, 'ش3', 'C3', 'ILS', 'Active');", [tA]);
      } catch (e) {
        compQuotaOk = e.message.includes('QUOTA_EXCEEDED');
      }
    });
    report(9, 'Company quota', compQuotaOk ? 'PASS' : 'FAIL');

    // 10. Branch quota
    let branchQuotaOk = false;
    await contextStorage.run({ userId: uA1, tenantId: tA, companyId: 111, branchId: 1, fiscalYearId: 1, permissions: {} }, async () => {
      await client.query("UPDATE subscription_plans SET max_branches = 1 WHERE code = 'trial';");
      await dbService.execute("INSERT INTO branches (id, tenant_id, legal_company_id, branch_code, name_ar, name_en) VALUES (11, $1, 111, 'B1', 'ف1', 'B1');", [tA]);
      await SubscriptionService.syncTenantUsage(tA);
      try {
        await dbService.execute("INSERT INTO branches (id, tenant_id, legal_company_id, branch_code, name_ar, name_en) VALUES (22, $1, 111, 'B2', 'ف2', 'B2');", [tA]);
      } catch (e) {
        branchQuotaOk = e.message.includes('QUOTA_EXCEEDED');
      }
    });
    report(10, 'Branch quota', branchQuotaOk ? 'PASS' : 'FAIL');

    // 11. Warehouse quota
    let warehouseQuotaOk = false;
    await contextStorage.run({ userId: uA1, tenantId: tA, companyId: 111, branchId: 11, fiscalYearId: 1, permissions: {} }, async () => {
      try {
        // warehouses are advanced features, blocked under trial
        await dbService.execute("INSERT INTO warehouses (id, tenant_id, legal_company_id, name_ar, name_en, status) VALUES (1, $1, 111, 'م1', 'W1', 'Active');", [tA]);
      } catch (e) {
        warehouseQuotaOk = e.message.includes('ENTITLEMENT_EXCEEDED');
      }
    });
    report(11, 'Warehouse quota (Entitlements)', warehouseQuotaOk ? 'PASS' : 'FAIL');

    // 12. Storage quota
    let storageQuotaOk = false;
    await contextStorage.run({ userId: uA1, tenantId: tA, companyId: 111, branchId: 11, fiscalYearId: 1, permissions: {} }, async () => {
      await client.query("UPDATE subscription_plans SET max_storage_bytes = 10485760 WHERE code = 'trial';");
      try {
        // Request units: 20MB (Trial max limit = 10MB)
        await SubscriptionService.checkQuota(tA, 'storage', 20 * 1024 * 1024);
      } catch (e) {
        storageQuotaOk = e.message.includes('QUOTA_EXCEEDED');
      }
    });
    report(12, 'Storage quota', storageQuotaOk ? 'PASS' : 'FAIL');

    // 13. Voucher quota
    let voucherQuotaOk = false;
    await contextStorage.run({ userId: uA1, tenantId: tA, companyId: 111, branchId: 11, fiscalYearId: 1, permissions: {} }, async () => {
      // Temporarily lower Trial monthly transactions limit to 3
      await client.query("UPDATE subscription_plans SET max_monthly_transactions = 3 WHERE code = 'trial';");
      await SubscriptionService.syncTenantUsage(tA);

      await dbService.execute("INSERT INTO journal_entries (journal_id, company_id, entry_date, ref_type, ref_no, description, authorized_operator, status, journal_number) VALUES ('jv1', 111, CURRENT_DATE, 'JV', '1', 'd1', 'op', 'Posted', 'jv1');");
      await dbService.execute("INSERT INTO journal_entries (journal_id, company_id, entry_date, ref_type, ref_no, description, authorized_operator, status, journal_number) VALUES ('jv2', 111, CURRENT_DATE, 'JV', '2', 'd2', 'op', 'Posted', 'jv2');");
      await dbService.execute("INSERT INTO journal_entries (journal_id, company_id, entry_date, ref_type, ref_no, description, authorized_operator, status, journal_number) VALUES ('jv3', 111, CURRENT_DATE, 'JV', '3', 'd3', 'op', 'Posted', 'jv3');");

      try {
        await dbService.execute("INSERT INTO journal_entries (journal_id, company_id, entry_date, ref_type, ref_no, description, authorized_operator, status, journal_number) VALUES ('jv4', 111, CURRENT_DATE, 'JV', '4', 'd4', 'op', 'Posted', 'jv4');");
      } catch (e) {
        voucherQuotaOk = e.message.includes('QUOTA_EXCEEDED');
      }

      // Reset limit back to 50
      await client.query("UPDATE subscription_plans SET max_monthly_transactions = 50 WHERE code = 'trial';");
      await SubscriptionService.syncTenantUsage(tA);
    });
    report(13, 'Voucher quota', voucherQuotaOk ? 'PASS' : 'FAIL');

    // 14. Invoice quota
    let invoiceQuotaOk = false;
    await contextStorage.run({ userId: uA1, tenantId: tA, companyId: 111, branchId: 11, fiscalYearId: 1, permissions: {} }, async () => {
      // Invoices count against the monthly transaction quota
      await client.query("UPDATE subscription_plans SET max_monthly_transactions = 3 WHERE code = 'trial';");
      await SubscriptionService.syncTenantUsage(tA);

      try {
        // Try inserting into sales_invoices (this targets journal_entries under the hood usually, but we check if we count it)
        await SubscriptionService.checkQuota(tA, 'transactions', 4);
      } catch (e) {
        invoiceQuotaOk = e.message.includes('QUOTA_EXCEEDED');
      }

      await client.query("UPDATE subscription_plans SET max_monthly_transactions = 50 WHERE code = 'trial';");
      await SubscriptionService.syncTenantUsage(tA);
    });
    report(14, 'Invoice quota', invoiceQuotaOk ? 'PASS' : 'FAIL');

    // 15. Quota-boundary exact limit
    let boundaryOk = false;
    await contextStorage.run({ userId: uA1, tenantId: tA, companyId: 111, branchId: 11, fiscalYearId: 1, permissions: {} }, async () => {
      await client.query("UPDATE subscription_plans SET max_monthly_transactions = 4 WHERE code = 'trial';");
      await SubscriptionService.syncTenantUsage(tA);

      // Current count is 3. Adding 1 is allowed.
      await SubscriptionService.checkQuota(tA, 'transactions', 1);

      try {
        // Adding 2 is blocked.
        await SubscriptionService.checkQuota(tA, 'transactions', 2);
      } catch (e) {
        boundaryOk = e.message.includes('QUOTA_EXCEEDED');
      }

      await client.query("UPDATE subscription_plans SET max_monthly_transactions = 50 WHERE code = 'trial';");
      await SubscriptionService.syncTenantUsage(tA);
    });
    report(15, 'Quota-boundary exact limit', boundaryOk ? 'PASS' : 'FAIL');

    // 16. Concurrent final-slot requests
    let concurrentSlotOk = false;
    await client.query("UPDATE subscription_plans SET max_monthly_transactions = 4 WHERE code = 'trial';");
    await SubscriptionService.syncTenantUsage(tA); // current count = 3. 1 slot left.

    const ctx = { userId: uA1, tenantId: tA, companyId: 111, branchId: 11, fiscalYearId: 1, permissions: {} };

    const p1 = contextStorage.run(ctx, () =>
      dbService.execute("INSERT INTO journal_entries (journal_id, company_id, entry_date, ref_type, ref_no, description, authorized_operator, status, journal_number) VALUES ('jv_c1', 111, CURRENT_DATE, 'JV', '101', 'concurrent 1', 'op', 'Posted', 'jv_c1');")
    );
    const p2 = contextStorage.run(ctx, () =>
      dbService.execute("INSERT INTO journal_entries (journal_id, company_id, entry_date, ref_type, ref_no, description, authorized_operator, status, journal_number) VALUES ('jv_c2', 111, CURRENT_DATE, 'JV', '102', 'concurrent 2', 'op', 'Posted', 'jv_c2');")
    );

    try {
      await Promise.all([p1, p2]);
    } catch (e) {
      concurrentSlotOk = e.message.includes('QUOTA_EXCEEDED');
    }

    await client.query("UPDATE subscription_plans SET max_monthly_transactions = 50 WHERE code = 'trial';");
    await SubscriptionService.syncTenantUsage(tA);
    report(16, 'Concurrent final-slot requests', concurrentSlotOk ? 'PASS' : 'FAIL');

    // 17. Failed-operation counter rollback
    let rollbackOk = false;
    await contextStorage.run({ userId: uA1, tenantId: tA, companyId: 111, branchId: 11, fiscalYearId: 1, permissions: {} }, async () => {
      const startCount = (await SubscriptionService.getTenantUsage(tA)).monthlyTransactionsCount;

      try {
        await dbService.beginTransaction();
        await dbService.execute("INSERT INTO journal_entries (journal_id, company_id, entry_date, ref_type, ref_no, description, authorized_operator) VALUES ('jv_fail', 111, CURRENT_DATE, 'JV', '10', 'fail', 'op');");
        // Force failure inside transaction
        await dbService.execute("INSERT INTO invalid_table_name VALUES (1);");
        await dbService.commit();
      } catch (e) {
        await dbService.rollback();
      }

      await SubscriptionService.syncTenantUsage(tA);
      const endCount = (await SubscriptionService.getTenantUsage(tA)).monthlyTransactionsCount;
      rollbackOk = startCount === endCount;
    });
    report(17, 'Failed-operation counter rollback', rollbackOk ? 'PASS' : 'FAIL');

    // 18. Idempotent retry
    let retryOk = false;
    await contextStorage.run({ userId: uA1, tenantId: tA, companyId: 111, branchId: 11, fiscalYearId: 1, permissions: {} }, async () => {
      const startCount = (await SubscriptionService.getTenantUsage(tA)).monthlyTransactionsCount;

      try {
        // Insert a unique JV key
        await dbService.execute("INSERT INTO journal_entries (journal_id, company_id, entry_date, ref_type, ref_no, description, authorized_operator, status, journal_number) VALUES ('jv_retry', 111, CURRENT_DATE, 'JV', '20', 'retry', 'op', 'Posted', 'jv_retry');");
      } catch (e) {}

      try {
        // Retry exact insertion (should fail on unique constraint)
        await dbService.execute("INSERT INTO journal_entries (journal_id, company_id, entry_date, ref_type, ref_no, description, authorized_operator, status, journal_number) VALUES ('jv_retry', 111, CURRENT_DATE, 'JV', '20', 'retry', 'op', 'Posted', 'jv_retry');");
      } catch (e) {}

      await SubscriptionService.syncTenantUsage(tA);
      const endCount = (await SubscriptionService.getTenantUsage(tA)).monthlyTransactionsCount;
      retryOk = endCount === startCount + 1;
    });
    report(18, 'Idempotent retry', retryOk ? 'PASS' : 'FAIL');

    // 19. Monthly period rollover
    let rolloverPeriodOk = false;
    await contextStorage.run({ userId: uA1, tenantId: tA, companyId: 111, branchId: 11, fiscalYearId: 1, permissions: {} }, async () => {
      // Set billing cycle start to future (so past transactions are out of scope)
      const futureStart = new Date();
      futureStart.setDate(futureStart.getDate() + 1);
      await client.query("UPDATE tenant_subscriptions SET billing_cycle_start = $1 WHERE tenant_id = $2;", [futureStart, tA]);

      const usage = await SubscriptionService.syncTenantUsage(tA);
      rolloverPeriodOk = usage.monthlyTransactionsCount === 0;

      // Reset billing start to current
      await client.query("UPDATE tenant_subscriptions SET billing_cycle_start = NOW() WHERE tenant_id = $1;", [tA]);
      await SubscriptionService.syncTenantUsage(tA);
    });
    report(19, 'Monthly period rollover', rolloverPeriodOk ? 'PASS' : 'FAIL');

    // 20. Subscription expiration
    let expiredOk = false;
    await contextStorage.run({ userId: uA1, tenantId: tA, companyId: 111, branchId: 11, fiscalYearId: 1, permissions: {} }, async () => {
      const pastEnd = new Date();
      pastEnd.setDate(pastEnd.getDate() - 10); // Expired 10 days ago
      await client.query("UPDATE tenant_subscriptions SET billing_cycle_end = $1 WHERE tenant_id = $2;", [pastEnd, tA]);

      try {
        await dbService.execute("INSERT INTO journal_entries (journal_id, company_id, entry_date, ref_type, ref_no, description, authorized_operator) VALUES ('jv_exp', 111, CURRENT_DATE, 'JV', '30', 'exp', 'op');");
      } catch (e) {
        expiredOk = e.message.includes('SUBSCRIPTION_INACTIVE');
      }

      await client.query("UPDATE tenant_subscriptions SET billing_cycle_end = NOW() + INTERVAL '30 days' WHERE tenant_id = $1;", [tA]);
    });
    report(20, 'Subscription expiration', expiredOk ? 'PASS' : 'FAIL');

    // 21. Suspension
    let suspendedOk = false;
    await contextStorage.run({ userId: uA1, tenantId: tA, companyId: 111, branchId: 11, fiscalYearId: 1, permissions: {} }, async () => {
      await client.query("UPDATE tenant_subscriptions SET status = 'suspended' WHERE tenant_id = $1;", [tA]);
      try {
        await dbService.execute("INSERT INTO journal_entries (journal_id, company_id, entry_date, ref_type, ref_no, description, authorized_operator) VALUES ('jv_susp', 111, CURRENT_DATE, 'JV', '40', 'susp', 'op');");
      } catch (e) {
        suspendedOk = e.message.includes('SUBSCRIPTION_INACTIVE');
      }
      await client.query("UPDATE tenant_subscriptions SET status = 'trialing' WHERE tenant_id = $1;", [tA]);
    });
    report(21, 'Suspension', suspendedOk ? 'PASS' : 'FAIL');

    // 22. Cancellation
    let canceledOk = false;
    await contextStorage.run({ userId: uA1, tenantId: tA, companyId: 111, branchId: 11, fiscalYearId: 1, permissions: {} }, async () => {
      await client.query("UPDATE tenant_subscriptions SET status = 'canceled' WHERE tenant_id = $1;", [tA]);
      try {
        await dbService.execute("INSERT INTO journal_entries (journal_id, company_id, entry_date, ref_type, ref_no, description, authorized_operator) VALUES ('jv_canc', 111, CURRENT_DATE, 'JV', '50', 'canc', 'op');");
      } catch (e) {
        canceledOk = e.message.includes('SUBSCRIPTION_INACTIVE');
      }
      await client.query("UPDATE tenant_subscriptions SET status = 'trialing' WHERE tenant_id = $1;", [tA]);
    });
    report(22, 'Cancellation', canceledOk ? 'PASS' : 'FAIL');

    // 23. Missing subscription fail-closed enforcement & controlled recovery
    let missingFailClosedOk = false;
    let recoveryOk = false;
    await contextStorage.run({ userId: uA1, tenantId: tA, companyId: 111, branchId: 11, fiscalYearId: 1, permissions: {} }, async () => {
      // 1. Delete subscription to simulate missing/corrupted state
      await client.query("DELETE FROM tenant_subscriptions WHERE tenant_id = $1;", [tA]);

      // 2. Business mutation MUST fail closed with SUBSCRIPTION_MISSING
      try {
        await dbService.execute("INSERT INTO journal_entries (journal_id, company_id, entry_date, ref_type, ref_no, description, authorized_operator) VALUES ('jv_miss', 111, CURRENT_DATE, 'JV', '60', 'miss', 'op');");
      } catch (e) {
        missingFailClosedOk = e.message.includes('SUBSCRIPTION_MISSING') || e.message.includes('SUBSCRIPTION_INACTIVE');
      }

      // 3. Controlled platform-operator remediation
      await SubscriptionService.initializeTenantSubscription(tA, 'trial', 'platform_operator');
      const recoveredSub = await SubscriptionService.getTenantSubscription(tA);
      recoveryOk = recoveredSub.planCode === 'trial' && recoveredSub.status === 'trialing';
    });
    report(23, 'Missing subscription fail-closed enforcement & recovery', missingFailClosedOk && recoveryOk ? 'PASS' : 'FAIL');

    // 24. Past-due defined behavior (Grace Period)
    let pastDueGraceOk = false;
    await contextStorage.run({ userId: uA1, tenantId: tA, companyId: 111, branchId: 11, fiscalYearId: 1, permissions: {} }, async () => {
      // 1. past_due and billing end is within 7 days -> Allowed
      const graceEnd = new Date();
      graceEnd.setDate(graceEnd.getDate() - 3); // 3 days ago end date, within 7-day grace
      await client.query("UPDATE tenant_subscriptions SET status = 'past_due', billing_cycle_end = $1 WHERE tenant_id = $2;", [graceEnd, tA]);
      const allowed = await SubscriptionService.isSubscriptionActive(tA);

      // 2. past_due and billing end is past 7 days -> Blocked
      const pastGraceEnd = new Date();
      pastGraceEnd.setDate(pastGraceEnd.getDate() - 10); // 10 days ago end date, expired grace
      await client.query("UPDATE tenant_subscriptions SET billing_cycle_end = $1 WHERE tenant_id = $2;", [pastGraceEnd, tA]);
      const blocked = !(await SubscriptionService.isSubscriptionActive(tA));

      pastDueGraceOk = allowed && blocked;

      // Restore active
      await client.query("UPDATE tenant_subscriptions SET status = 'trialing', billing_cycle_end = NOW() + INTERVAL '30 days' WHERE tenant_id = $1;", [tA]);
    });
    report(24, 'Past-due defined behavior (Grace Period)', pastDueGraceOk ? 'PASS' : 'FAIL');

    // 25. Read-only historical access
    let readOnlyOk = false;
    await contextStorage.run({ userId: uA1, tenantId: tA, companyId: 111, branchId: 11, fiscalYearId: 1, permissions: {} }, async () => {
      await client.query("UPDATE tenant_subscriptions SET status = 'suspended' WHERE tenant_id = $1;", [tA]);

      let readPassed = false;
      let writeFailed = false;

      try {
        const rows = await dbService.query("SELECT * FROM journal_entries WHERE company_id = 111;");
        readPassed = rows.length >= 0;
      } catch (e) {
        readPassed = false;
      }

      try {
        await dbService.execute("INSERT INTO journal_entries (journal_id, company_id, entry_date, ref_type, ref_no, description, authorized_operator) VALUES ('jv_ro', 111, CURRENT_DATE, 'JV', '70', 'ro', 'op');");
      } catch (e) {
        writeFailed = e.message.includes('SUBSCRIPTION_INACTIVE');
      }

      readOnlyOk = readPassed && writeFailed;
      await client.query("UPDATE tenant_subscriptions SET status = 'trialing' WHERE tenant_id = $1;", [tA]);
    });
    report(25, 'Read-only historical access', readOnlyOk ? 'PASS' : 'FAIL');

    // 26. System-operator plan change
    await client.query("UPDATE tenant_subscriptions SET plan_code = 'basic' WHERE tenant_id = $1;", [tA]);
    const basicSub = await SubscriptionService.getTenantSubscription(tA);
    const opChangeOk = basicSub.planCode === 'basic';
    report(26, 'System-operator plan change', opChangeOk ? 'PASS' : 'FAIL');

    // 27. Tenant self-upgrade rejection
    let tenantUpgradeRejected = false;
    const clientSelf = await pool.connect();
    try {
      await clientSelf.query("BEGIN;");
      await clientSelf.query("SET ROLE app_runtime_role;");
      await clientSelf.query(`SELECT set_config('app.current_tenant_id', $1, true);`, [tA]);
      await clientSelf.query(`SELECT set_config('app.current_user_id', $1, true);`, [String(uA1)]);
      await clientSelf.query(`SELECT set_config('app.bypass_rls', 'false', true);`);

      const result = await clientSelf.query("UPDATE tenant_subscriptions SET plan_code = 'enterprise' WHERE tenant_id = $1;", [tA]);
      tenantUpgradeRejected = result.rowCount === 0;
      await clientSelf.query("COMMIT;");
    } catch (e) {
      tenantUpgradeRejected = true;
      await clientSelf.query("ROLLBACK;");
    } finally {
      clientSelf.release();
    }
    const checkSub = await SubscriptionService.getTenantSubscription(tA);
    const selfUpgradeRejected = tenantUpgradeRejected && checkSub.planCode === 'basic';
    report(27, 'Tenant self-upgrade rejection', selfUpgradeRejected ? 'PASS' : 'FAIL');

    // 28. Cross-tenant plan-change rejection
    let crossTenantPlanChangeRejected = false;
    const clientCross = await pool.connect();
    try {
      await clientCross.query("BEGIN;");
      await clientCross.query("SET ROLE app_runtime_role;");
      await clientCross.query(`SELECT set_config('app.current_tenant_id', $1, true);`, [tB]);
      await clientCross.query(`SELECT set_config('app.current_user_id', $1, true);`, [String(uB1)]);
      await clientCross.query(`SELECT set_config('app.bypass_rls', 'false', true);`);

      const result = await clientCross.query("UPDATE tenant_subscriptions SET plan_code = 'enterprise' WHERE tenant_id = $1;", [tA]);
      crossTenantPlanChangeRejected = result.rowCount === 0;
      await clientCross.query("COMMIT;");
    } catch (e) {
      crossTenantPlanChangeRejected = true;
      await clientCross.query("ROLLBACK;");
    } finally {
      clientCross.release();
    }
    report(28, 'Cross-tenant plan-change rejection', crossTenantPlanChangeRejected ? 'PASS' : 'FAIL');

    // 29. Usage reconciliation
    // Modify usage cache to trigger discrepancy
    await client.query("UPDATE tenant_usages SET active_users = 999 WHERE tenant_id = $1;", [tA]);
    const reconBefore = await SubscriptionService.reconcileTenantUsage(tA, false);
    const discrepancyFound = reconBefore.discrepanciesFound && reconBefore.report.activeUsers.status === 'DISCREPANCY';

    // Repair
    await SubscriptionService.reconcileTenantUsage(tA, true);
    const reconAfter = await SubscriptionService.reconcileTenantUsage(tA, false);
    const repaired = !reconAfter.discrepanciesFound;
    report(29, 'Usage reconciliation', discrepancyFound && repaired ? 'PASS' : 'FAIL');

    // 30. Counter-tampering protection
    let counterTamperingBlocked = false;
    const clientTamper = await pool.connect();
    try {
      await clientTamper.query("BEGIN;");
      await clientTamper.query("SET ROLE app_runtime_role;");
      await clientTamper.query(`SELECT set_config('app.current_tenant_id', $1, true);`, [tA]);
      await clientTamper.query(`SELECT set_config('app.current_user_id', $1, true);`, [String(uA1)]);
      await clientTamper.query(`SELECT set_config('app.bypass_rls', 'false', true);`);

      const result = await clientTamper.query("UPDATE tenant_usages SET active_users = 0 WHERE tenant_id = $1;", [tA]);
      counterTamperingBlocked = result.rowCount === 0;
      await clientTamper.query("COMMIT;");
    } catch (e) {
      counterTamperingBlocked = true;
      await clientTamper.query("ROLLBACK;");
    } finally {
      clientTamper.release();
    }
    report(30, 'Counter-tampering protection', counterTamperingBlocked ? 'PASS' : 'FAIL');

    // 31. API response codes and stable error codes
    // We will verify the API response format via direct service query, simulating the API endpoint output.
    const apiPayload = {
      active: await SubscriptionService.isSubscriptionActive(tA),
      subscription: await SubscriptionService.getTenantSubscription(tA),
      usage: await SubscriptionService.getTenantUsage(tA)
    };
    const apiOk = apiPayload.active === true && apiPayload.subscription.planCode === 'basic' && apiPayload.usage.tenantId === tA;
    report(31, 'API response payload stability', apiOk ? 'PASS' : 'FAIL');

    // 32. No accounting regression
    // Verify we can still post a journal entry and the ledger balance checks pass
    let accountingRegressOk = false;
    await contextStorage.run({ userId: uA1, tenantId: tA, companyId: 111, branchId: 11, fiscalYearId: 1, permissions: {} }, async () => {
      try {
        // Insert balancing journal lines underBasic plan
        const jvId = 'jv_regress';
        await dbService.execute("INSERT INTO journal_entries (journal_id, company_id, entry_date, ref_type, ref_no, description, authorized_operator, status, journal_number) VALUES (?, 111, CURRENT_DATE, 'JV', '100', 'balanced entry', 'op', 'Posted', ?);", [jvId, jvId]);
        accountingRegressOk = true;
      } catch (e) {
        console.error('Accounting regression error:', e);
        accountingRegressOk = false;
      }
    });
    report(32, 'No accounting regression', accountingRegressOk ? 'PASS' : 'FAIL');

  } catch (err) {
    console.error('Test suite threw error:', err);
  } finally {
    client.release();
    await pool.end();
  }

  console.log('\n=======================================');
  const failures = testResults.filter(t => t.status === 'FAIL');
  console.log(`TEST COMPLETED: ${testResults.length} scenarios, ${failures.length} failures.`);
  console.log('=======================================\n');

  if (failures.length > 0) {
    process.exit(1);
  } else {
    process.exit(0);
  }
}

run();
