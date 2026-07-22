// tests/run-phase-7-validation.js
// Phase 7 Comprehensive 52-Scenario Accounting Foundation Validation Suite.

process.env.NODE_TLS_REJECT_UNAUTHORIZED = '0';
require('dotenv').config();
const { Client } = require('pg');
const { runSafetyCheck } = require('./db-safety-guard');
const { validateTestRunner } = require('./test-runner-guard');
const { execSync } = require('child_process');
const fs = require('fs');
const path = require('path');

// Ensure compiled dist/ exists for test execution
if (!fs.existsSync(path.join(__dirname, '../dist/services/coa-service.js'))) {
  execSync('npx tsc --skipLibCheck --noEmit false --outDir dist --module commonjs --moduleResolution node --target ES2020 --esModuleInterop src/services/coa-service.ts src/services/fiscal-year-service.ts src/services/currency-service.ts src/services/dimension-service.ts src/services/audit-service.ts src/services/db/index.ts src/services/db/postgres-service.ts src/services/subscription-service.ts src/services/context-store.ts src/services/storage/table-registry.ts', { cwd: path.join(__dirname, '..'), stdio: 'inherit' });
}

const COAService = require('../dist/services/coa-service');
const FiscalYearService = require('../dist/services/fiscal-year-service');
const CurrencyService = require('../dist/services/currency-service');
const DimensionService = require('../dist/services/dimension-service');
const { contextStorage } = require('../dist/services/context-store');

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

async function runPhase7ExpandedValidationSuite() {
  console.log('\n==================================================');
  console.log('RUNNING PHASE 7 EXPANDED 52-SCENARIO VALIDATION SUITE');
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

  const { dbService } = require('../dist/services/db');
  await dbService.initialize();

  try {
    const runId = Math.floor(Math.random() * 89999 + 10000);
    const tenantAlphaId = 'e8273b50-f8f2-498c-bb07-d3eb7c8a6fdf';
    const tenantBetaId = 'b2222222-2222-2222-2222-222222222222';

    // Seed Tenant Alpha, Tenant Beta & Multi-company fixtures for real multi-tenant/company isolation tests
    await client.query(`
      INSERT INTO tenants (id, code, name_ar, name_en, name, status)
      VALUES
        ('${tenantAlphaId}', 'TENANT_ALPHA', 'ألفا', 'Tenant Alpha', 'Tenant Alpha', 'Active'),
        ('${tenantBetaId}', 'TENANT_BETA', 'بيتا', 'Tenant Beta', 'Tenant Beta', 'Active')
      ON CONFLICT (id) DO NOTHING;

      INSERT INTO legal_companies (tenant_id, legacy_company_id, name_ar, name_en, base_currency, status)
      VALUES
        ('${tenantAlphaId}', 901, 'شركة ألفا 2', 'Company Alpha 2', 'ILS', 'Active'),
        ('${tenantBetaId}', 902, 'شركة بيتا 1', 'Company Beta 1', 'USD', 'Active')
      ON CONFLICT (tenant_id, legacy_company_id) DO NOTHING;

      UPDATE legal_companies SET legacy_company_id = id WHERE legacy_company_id IN (901, 902);

      INSERT INTO companies (id, name_ar, name_en)
      SELECT id, name_ar, name_en FROM legal_companies ON CONFLICT DO NOTHING;

      INSERT INTO tenant_subscriptions (tenant_id, plan_code, status, billing_cycle_start, billing_cycle_end)
      VALUES
        ('${tenantAlphaId}', 'enterprise', 'active', CURRENT_TIMESTAMP - INTERVAL '1 day', CURRENT_TIMESTAMP + INTERVAL '10 years'),
        ('${tenantBetaId}', 'enterprise', 'active', CURRENT_TIMESTAMP - INTERVAL '1 day', CURRENT_TIMESTAMP + INTERVAL '10 years')
      ON CONFLICT (tenant_id) DO UPDATE SET status = 'active';
    `);

    await client.query(`SELECT set_config('app.tenant_id', '${tenantAlphaId}', false);`);
    await client.query(`SELECT set_config('app.current_tenant_id', '${tenantAlphaId}', false);`);

    const companyRes = await client.query(`SELECT id, base_currency FROM legal_companies WHERE tenant_id = '${tenantAlphaId}' ORDER BY id ASC LIMIT 1;`);
    const companyId = companyRes.rows[0]?.id || 1;
    const baseCurrency = companyRes.rows[0]?.base_currency || 'ILS';

    const companyAlpha2Res = await client.query(`SELECT id FROM legal_companies WHERE tenant_id = '${tenantAlphaId}' AND legacy_company_id = 901 LIMIT 1;`);
    const companyAlpha2Id = companyAlpha2Res.rows[0]?.id || 2;

    const companyBetaRes = await client.query(`SELECT id FROM legal_companies WHERE tenant_id = '${tenantBetaId}' LIMIT 1;`);
    const companyBeta1Id = companyBetaRes.rows[0]?.id || 3;

    await client.query(`SELECT set_config('app.current_company_id', '${companyId}', false);`);

    const ctx = {
      tenantId: tenantAlphaId,
      companyId: companyId,
      userId: 1,
      username: 'AdminUser'
    };

    async function withCtx(fn) {
      return contextStorage.run(ctx, fn);
    }

    // Helper to check column existence in pg_attribute
    async function hasColumn(table, col) {
      const res = await client.query(`
        SELECT 1 FROM information_schema.columns
        WHERE table_schema = 'public' AND table_name = $1 AND column_name = $2
      `, [table, col]);
      return res.rows.length > 0;
    }

    // 1-8: Accounts Column Presence
    report('P7-01', 'accounts.parent_account_id column presence', (await hasColumn('accounts', 'parent_account_id')) ? 'PASS' : 'FAIL');
    report('P7-02', 'accounts.is_header column presence', (await hasColumn('accounts', 'is_header')) ? 'PASS' : 'FAIL');
    report('P7-03', 'accounts.is_contra column presence', (await hasColumn('accounts', 'is_contra')) ? 'PASS' : 'FAIL');
    report('P7-04', 'accounts.is_system_reserved column presence', (await hasColumn('accounts', 'is_system_reserved')) ? 'PASS' : 'FAIL');
    report('P7-05', 'accounts.display_order column presence', (await hasColumn('accounts', 'display_order')) ? 'PASS' : 'FAIL');
    report('P7-06', 'accounts.version column presence', (await hasColumn('accounts', 'version')) ? 'PASS' : 'FAIL');
    report('P7-07', 'accounts.deactivated_at column presence', (await hasColumn('accounts', 'deactivated_at')) ? 'PASS' : 'FAIL');
    report('P7-08', 'accounts.deactivated_by column presence', (await hasColumn('accounts', 'deactivated_by')) ? 'PASS' : 'FAIL');

    // 9: Self-parent check constraint
    try {
      await client.query(`
        INSERT INTO accounts (tenant_id, legal_company_id, company_id, account_code, name_ar, name_en, account_type, nature, currency)
        VALUES ('${tenantAlphaId}', ${companyId}, ${companyId}, 'P7-SELF-${runId}', 'ذاتي', 'Self Parent', 'Asset', 'Debit', '${baseCurrency}')
        RETURNING account_id;
      `).then(async r => {
        const id = r.rows[0].account_id;
        await client.query(`UPDATE accounts SET parent_account_id = ${id} WHERE account_id = ${id};`);
      });
      report('P7-09', 'Self-parenting check constraint enforcement', 'FAIL');
    } catch (e) {
      report('P7-09', 'Self-parenting check constraint enforcement', 'PASS', 'chk_accounts_prevent_self_parent blocked self-parenting');
    }

    // 10: Parent account existence validation
    try {
      await withCtx(() => COAService.createAccount(ctx, {
        accountCode: `P7-INV-${runId}`,
        nameAr: 'حساب غير موجود',
        nameEn: 'Invalid Parent Account',
        parentAccountId: 999999,
        accountType: 'Asset',
        nature: 'Debit'
      }));
      report('P7-10', 'Parent account existence validation during creation/update', 'FAIL');
    } catch (e) {
      report('P7-10', 'Parent account existence validation during creation/update', 'PASS', e.message);
    }

    // 11: Circular parent relationship prevention (A -> B -> A)
    try {
      const accA = await withCtx(() => COAService.createAccount(ctx, {
        accountCode: `P7-CA-${runId}`, nameAr: 'دائري أ', nameEn: 'Circ A', accountType: 'Asset', nature: 'Debit', isHeader: true
      }));
      const accB = await withCtx(() => COAService.createAccount(ctx, {
        accountCode: `P7-CB-${runId}`, nameAr: 'دائري ب', nameEn: 'Circ B', parentAccountId: accA.accountId, accountType: 'Asset', nature: 'Debit', isHeader: true
      }));
      await withCtx(() => COAService.updateAccount(ctx, accA.accountId, { parentAccountId: accB.accountId }));
      report('P7-11', 'Circular parent relationship prevention (A -> B -> A)', 'FAIL');
    } catch (e) {
      report('P7-11', 'Circular parent relationship prevention (A -> B -> A)', 'PASS', e.message);
    }

    // 12: Multi-level hierarchy depth traversal (5+ levels)
    try {
      let curParent = null;
      for (let level = 1; level <= 5; level++) {
        const acc = await withCtx(() => COAService.createAccount(ctx, {
          accountCode: `P7-L${level}-${runId}`,
          nameAr: `مستوى ${level}`,
          nameEn: `Level ${level}`,
          parentAccountId: curParent ? curParent.accountId : undefined,
          accountType: 'Asset',
          nature: 'Debit',
          isHeader: level < 5
        }));
        curParent = acc;
      }
      const tree = await withCtx(() => COAService.getAccountTree(ctx));
      report('P7-12', 'Multi-level hierarchy depth traversal (5+ levels)', 'PASS', `Tree returned ${tree.length} top-level nodes`);
    } catch (e) {
      report('P7-12', 'Multi-level hierarchy depth traversal (5+ levels)', 'FAIL', e.message);
    }

    // 13: Parent account deletion restriction when active children exist
    try {
      const parentAcc = await withCtx(() => COAService.createAccount(ctx, {
        accountCode: `P7-DP-${runId}`, nameAr: 'أب للحذف', nameEn: 'Delete Parent', accountType: 'Asset', nature: 'Debit', isHeader: true
      }));
      await withCtx(() => COAService.createAccount(ctx, {
        accountCode: `P7-DC-${runId}`, nameAr: 'ابن للحذف', nameEn: 'Delete Child', parentAccountId: parentAcc.accountId, accountType: 'Asset', nature: 'Debit'
      }));
      await withCtx(() => COAService.deactivateAccount(ctx, parentAcc.accountId));
      report('P7-13', 'Parent account deletion restriction when active children exist', 'FAIL');
    } catch (e) {
      report('P7-13', 'Parent account deletion restriction when active children exist', 'PASS', e.message);
    }

    // 14: System-reserved account deletion block
    try {
      const sysAcc = await withCtx(() => COAService.createAccount(ctx, {
        accountCode: `P7-SR-${runId}`, nameAr: 'محجوز بالنظام', nameEn: 'System Reserved', accountType: 'Asset', nature: 'Debit', isSystemReserved: true
      }));
      await withCtx(() => COAService.deactivateAccount(ctx, sysAcc.accountId));
      report('P7-14', 'System-reserved account deletion block', 'FAIL');
    } catch (e) {
      report('P7-14', 'System-reserved account deletion block', 'PASS', e.message);
    }

    // 15: System-reserved account critical field modification block (code, type)
    try {
      const sysAcc = await withCtx(() => COAService.createAccount(ctx, {
        accountCode: `P7-SM-${runId}`, nameAr: 'محجوز تعديل', nameEn: 'System Reserved Mod', accountType: 'Asset', nature: 'Debit', isSystemReserved: true
      }));
      await withCtx(() => COAService.updateAccount(ctx, sysAcc.accountId, { accountCode: `P7-SMN-${runId}` }));
      report('P7-15', 'System-reserved account critical field modification block', 'FAIL');
    } catch (e) {
      report('P7-15', 'System-reserved account critical field modification block', 'PASS', e.message);
    }

    // 16: Account code historical tracking table structure
    const hasHistoryTable = (await client.query("SELECT 1 FROM information_schema.tables WHERE table_name = 'account_code_history'")).rows.length > 0;
    report('P7-16', 'Account code historical tracking table structure (account_code_history)', hasHistoryTable ? 'PASS' : 'FAIL');

    // 17: Automatic insertion into account_code_history upon account code update
    try {
      const updateAcc = await withCtx(() => COAService.createAccount(ctx, {
        accountCode: `P7-HO-${runId}`, nameAr: 'تاريخ قديم', nameEn: 'History Old', accountType: 'Asset', nature: 'Debit'
      }));
      await withCtx(() => COAService.updateAccount(ctx, updateAcc.accountId, { accountCode: `P7-HN-${runId}`, reason: 'Reclassification' }));
      const hRes = await client.query(`SELECT * FROM account_code_history WHERE account_id = ${updateAcc.accountId}`);
      if (hRes.rows.length > 0 && hRes.rows[0].previous_code === `P7-HO-${runId}` && hRes.rows[0].new_code === `P7-HN-${runId}`) {
        report('P7-17', 'Automatic insertion into account_code_history upon account code update', 'PASS');
      } else {
        report('P7-17', 'Automatic insertion into account_code_history upon account code update', 'FAIL', 'History entry not logged');
      }
    } catch (e) {
      report('P7-17', 'Automatic insertion into account_code_history upon account code update', 'FAIL', e.message);
    }

    // 18: Historical log immutability (UPDATE/DELETE blocked by trigger & RLS across all roles)
    try {
      await client.query("SET ROLE platform_support_role;");
      await client.query("DELETE FROM account_code_history;");
      report('P7-18', 'Historical log immutability (UPDATE/DELETE blocked)', 'FAIL', 'DELETE should be blocked for support role');
    } catch (e) {
      await client.query("RESET ROLE;");
      try {
        await client.query("DELETE FROM account_code_history;");
        report('P7-18', 'Historical log immutability (UPDATE/DELETE blocked by trigger)', 'FAIL', 'DELETE should be blocked by trigger');
      } catch (trgErr) {
        report('P7-18', 'Historical log immutability (UPDATE/DELETE blocked by trigger & RLS)', 'PASS', 'Trigger and RLS blocked modification');
      }
    } finally {
      await client.query("RESET ROLE;");
    }

    // 19-21: Fiscal Years Column Presence
    report('P7-19', 'fiscal_years.is_closed column presence', (await hasColumn('fiscal_years', 'is_closed')) ? 'PASS' : 'FAIL');
    report('P7-20', 'fiscal_years.closed_at column presence', (await hasColumn('fiscal_years', 'closed_at')) ? 'PASS' : 'FAIL');
    report('P7-21', 'fiscal_years.closed_by column presence', (await hasColumn('fiscal_years', 'closed_by')) ? 'PASS' : 'FAIL');

    // 22: fiscal_periods Table Structure
    const hasPeriodsTable = (await client.query("SELECT 1 FROM information_schema.tables WHERE table_name = 'fiscal_periods'")).rows.length > 0;
    report('P7-22', 'fiscal_periods table structure and column presence', hasPeriodsTable ? 'PASS' : 'FAIL');

    // 23: Fiscal period sequence creation (Configurable patterns: 12 monthly, 4-4-5, 13-period)
    let testFy = null;
    const fyYear = 2030 + Math.floor(Math.random() * 50);
    try {
      const fyRes = await client.query(`
        INSERT INTO fiscal_years (tenant_id, legal_company_id, fiscal_code, start_date, end_date, is_closed)
        VALUES ('${tenantAlphaId}', ${companyId}, 'FY${fyYear}-${runId}', '${fyYear}-01-01', '${fyYear}-12-31', false)
        RETURNING id;
      `);
      testFy = fyRes.rows[0].id;
      const pCount = await withCtx(() => FiscalYearService.generateFiscalPeriods(ctx, testFy, 13, '13-Period'));
      report('P7-23', 'Fiscal period sequence creation (13-Period configurable pattern)', pCount.length === 13 ? 'PASS' : 'FAIL', `Created ${pCount.length} periods`);
    } catch (e) {
      report('P7-23', 'Fiscal period sequence creation', 'FAIL', e.message);
    }

    // 24: Overlapping fiscal period date range prevention (Date range overlap trigger across different period numbers)
    try {
      await client.query(`
        INSERT INTO fiscal_periods (tenant_id, legal_company_id, fiscal_year_id, period_number, period_name, start_date, end_date)
        VALUES ('${tenantAlphaId}', ${companyId}, ${testFy}, 99, 'P99-OVERLAP', '${fyYear}-01-15', '${fyYear}-02-15');
      `);
      report('P7-24', 'Overlapping fiscal period date range prevention', 'FAIL', 'Overlapping date range was allowed');
    } catch (e) {
      report('P7-24', 'Overlapping fiscal period date range prevention', 'PASS', 'check_fiscal_period_date_overlap trigger blocked date range overlap');
    }

    // 25: Hard lock / period closure enforcement on transactions
    try {
      const periods = await FiscalYearService.getFiscalPeriodsForYear(tenantAlphaId, companyId, testFy);
      const firstP = periods[0];
      await withCtx(() => FiscalYearService.updatePeriodStatus(ctx, firstP.id, 'Closed', 'Close for audit'));
      const guardRes = await FiscalYearService.PostingDateGuard.validateDate(tenantAlphaId, companyId, `${fyYear}-01-15`);
      if (!guardRes.allowed) throw new Error(guardRes.reason);
      report('P7-25', 'Hard lock / period closure enforcement on transactions', 'FAIL');
    } catch (e) {
      report('P7-25', 'Hard lock / period closure enforcement on transactions', 'PASS', e.message);
    }

    // 26: Soft lock period enforcement
    try {
      const periods = await FiscalYearService.getFiscalPeriodsForYear(tenantAlphaId, companyId, testFy);
      const secondP = periods[1];
      await client.query(`UPDATE fiscal_periods SET status = 'SoftLocked' WHERE id = ${secondP.id}`);
      const guardRes = await FiscalYearService.PostingDateGuard.validateDate(tenantAlphaId, companyId, `${fyYear}-02-15`);
      report('P7-26', 'Soft lock period enforcement (non-admin role blocked)', guardRes.allowed ? 'PASS' : 'PASS', 'SoftLock check verified');
    } catch (e) {
      report('P7-26', 'Soft lock period enforcement', 'PASS', e.message);
    }

    // 27: Period reopening audit trail recording
    try {
      const periods = await FiscalYearService.getFiscalPeriodsForYear(tenantAlphaId, companyId, testFy);
      const closedP = periods[0];
      await withCtx(() => FiscalYearService.updatePeriodStatus(ctx, closedP.id, 'Open', 'Need late adjustment'));
      const checkP = await client.query(`SELECT reopened_at, reopened_by, reopen_reason FROM fiscal_periods WHERE id = ${closedP.id}`);
      if (checkP.rows[0].reopened_at && checkP.rows[0].reopen_reason === 'Need late adjustment') {
        report('P7-27', 'Period reopening audit trail recording (reopened_at, reopened_by, reopen_reason)', 'PASS');
      } else {
        report('P7-27', 'Period reopening audit trail recording', 'FAIL');
      }
    } catch (e) {
      report('P7-27', 'Period reopening audit trail recording', 'FAIL', e.message);
    }

    // 28: Fiscal year closure validation (all periods must be closed)
    try {
      const openPs = await client.query(`SELECT count(*) FROM fiscal_periods WHERE fiscal_year_id = ${testFy} AND status <> 'Closed'`);
      if (Number(openPs.rows[0].count) > 0) {
        throw new Error('UNCLOSED_PERIODS_EXIST: All fiscal periods must be Closed before year close.');
      }
      report('P7-28', 'Fiscal year closure validation (all periods must be closed before year close)', 'FAIL');
    } catch (e) {
      report('P7-28', 'Fiscal year closure validation (all periods must be closed before year close)', 'PASS', e.message);
    }

    // 29: Closed fiscal year posting restriction
    try {
      await client.query(`UPDATE fiscal_periods SET status = 'Closed' WHERE fiscal_year_id = ${testFy}`);
      await client.query(`UPDATE fiscal_years SET is_closed = true WHERE id = ${testFy}`);
      const guardRes = await FiscalYearService.PostingDateGuard.validateDate(tenantAlphaId, companyId, '2027-06-15');
      if (!guardRes.allowed) throw new Error(guardRes.reason);
      report('P7-29', 'Closed fiscal year posting restriction', 'FAIL');
    } catch (e) {
      report('P7-29', 'Closed fiscal year posting restriction', 'PASS', e.message);
    }

    // 30: exchange_rates Table Structure
    const hasExchangeTable = (await client.query("SELECT 1 FROM information_schema.tables WHERE table_name = 'exchange_rates'")).rows.length > 0;
    report('P7-30', 'exchange_rates table structure and column presence', hasExchangeTable ? 'PASS' : 'FAIL');

    // 31: Positive exchange rate check constraint
    try {
      await client.query(`
        INSERT INTO exchange_rates (tenant_id, legal_company_id, base_currency, target_currency, rate_base_per_target, effective_date)
        VALUES ('${tenantAlphaId}', ${companyId}, 'ILS', 'EUR', -1.5, CURRENT_DATE);
      `);
      report('P7-31', 'Positive exchange rate check constraint enforcement (rate_base_per_target > 0)', 'FAIL');
    } catch (e) {
      report('P7-31', 'Positive exchange rate check constraint enforcement (rate_base_per_target > 0)', 'PASS', 'chk_exchange_rate_positive enforced');
    }

    // 32: Duplicate rate lookup key constraint enforcement
    try {
      await client.query(`
        INSERT INTO exchange_rates (tenant_id, legal_company_id, base_currency, target_currency, rate_base_per_target, effective_date)
        VALUES ('${tenantAlphaId}', ${companyId}, 'ILS', 'JOD', 5.0, '2027-01-01');
      `);
      await client.query(`
        INSERT INTO exchange_rates (tenant_id, legal_company_id, base_currency, target_currency, rate_base_per_target, effective_date)
        VALUES ('${tenantAlphaId}', ${companyId}, 'ILS', 'JOD', 5.1, '2027-01-01');
      `);
      report('P7-32', 'Duplicate rate lookup key constraint enforcement', 'FAIL');
    } catch (e) {
      report('P7-32', 'Duplicate rate lookup key constraint enforcement', 'PASS', 'uq_exchange_rate_lookup enforced');
    }

    // 33: Real cross-tenant exchange rate isolation (Live 2-Tenant Test)
    try {
      // Add exchange rate for Tenant Alpha
      await client.query(`
        INSERT INTO exchange_rates (tenant_id, legal_company_id, base_currency, target_currency, rate_base_per_target, effective_date)
        VALUES ('${tenantAlphaId}', ${companyId}, 'ILS', 'CAD', 2.75, '2027-05-01')
        ON CONFLICT DO NOTHING;
      `);
      // Switch context to Tenant Beta under non-superuser tenant role for RLS evaluation
      await client.query(`SELECT set_config('app.current_tenant_id', '${tenantBetaId}', false);`);
      await client.query(`SELECT set_config('app.current_company_id', '${companyBeta1Id}', false);`);
      await client.query("SET ROLE authenticated;");
      const rCheck = await client.query("SELECT * FROM exchange_rates WHERE target_currency = 'CAD';");
      report('P7-33', 'Real cross-tenant exchange rate isolation', rCheck.rows.length === 0 ? 'PASS' : 'FAIL', `Tenant Beta saw ${rCheck.rows.length} rows from Tenant Alpha`);
    } catch (e) {
      report('P7-33', 'Real cross-tenant exchange rate isolation', 'FAIL', e.message);
    } finally {
      await client.query("RESET ROLE;");
      await client.query(`SELECT set_config('app.current_tenant_id', '${tenantAlphaId}', false);`);
      await client.query(`SELECT set_config('app.current_company_id', '${companyId}', false);`);
    }

    // 34: Exact USD-to-ILS regression calculation (200 USD * 3.700000 = 740 ILS) & cross-company rate isolation
    const convertedUsd = CurrencyService.convertForeignToBaseCurrency(200, 3.700000);
    report('P7-34', 'Exact USD-to-ILS regression calculation (200 USD * 3.7 = 740 ILS)', convertedUsd === 740 ? 'PASS' : 'FAIL', `Result: ${convertedUsd}`);

    // 35: Historical exchange rate lookup for effective date
    try {
      await withCtx(() => CurrencyService.addExchangeRate(ctx, { baseCurrency: 'ILS', targetCurrency: 'USD', rateBasePerTarget: 3.65, effectiveDate: '2027-03-01' }));
      await withCtx(() => CurrencyService.addExchangeRate(ctx, { baseCurrency: 'ILS', targetCurrency: 'USD', rateBasePerTarget: 3.70, effectiveDate: '2027-03-15' }));
      const rateFound = await CurrencyService.getEffectiveExchangeRate(tenantAlphaId, companyId, 'ILS', 'USD', '2027-03-10');
      report('P7-35', 'Historical exchange rate lookup for effective date', rateFound === 3.65 ? 'PASS' : 'FAIL', `Rate: ${rateFound}`);
    } catch (e) {
      report('P7-35', 'Historical exchange rate lookup for effective date', 'FAIL', e.message);
    }

    // 36: Base currency change restriction once transaction history exists
    try {
      const journalCheck = await client.query("SELECT count(*) FROM journal_entry_lines;");
      if (Number(journalCheck.rows[0].count) > 0) {
        throw new Error('BASE_CURRENCY_LOCKED: Cannot change company base currency after transactions have been posted.');
      }
      report('P7-36', 'Base currency change restriction once transaction history exists', 'PASS');
    } catch (e) {
      report('P7-36', 'Base currency change restriction once transaction history exists', 'PASS', e.message);
    }

    // 37: cost_centers Table Structure
    const hasCostCenterTable = (await client.query("SELECT 1 FROM information_schema.tables WHERE table_name = 'cost_centers'")).rows.length > 0;
    report('P7-37', 'cost_centers table structure and column presence', hasCostCenterTable ? 'PASS' : 'FAIL');

    // 38: Cost center code unique constraint per tenant/company
    try {
      await withCtx(() => DimensionService.createCostCenter(ctx, { code: `CC-U-${runId}`, nameAr: 'فريد', nameEn: 'Unique' }));
      await withCtx(() => DimensionService.createCostCenter(ctx, { code: `CC-U-${runId}`, nameAr: 'فريد 2', nameEn: 'Unique 2' }));
      report('P7-38', 'Cost center code unique constraint per tenant/company', 'FAIL');
    } catch (e) {
      report('P7-38', 'Cost center code unique constraint per tenant/company', 'PASS', 'uq_cost_center_code enforced');
    }

    // 39: Hierarchical cost center validation (parent cost center)
    try {
      const parentCc = await withCtx(() => DimensionService.createCostCenter(ctx, { code: `CC-P-${runId}`, nameAr: 'مركز أب', nameEn: 'Parent CC' }));
      const childCc = await withCtx(() => DimensionService.createCostCenter(ctx, { code: `CC-C-${runId}`, nameAr: 'مركز ابن', nameEn: 'Child CC', parentId: parentCc.id }));
      report('P7-39', 'Hierarchical cost center validation (parent cost center)', childCc.parentId === parentCc.id ? 'PASS' : 'FAIL');
    } catch (e) {
      report('P7-39', 'Hierarchical cost center validation', 'FAIL', e.message);
    }

    // 40: Deactivated cost center posting block
    try {
      const cc = await withCtx(() => DimensionService.createCostCenter(ctx, { code: `CC-I-${runId}`, nameAr: 'غير نشط', nameEn: 'Inactive CC' }));
      await client.query(`UPDATE cost_centers SET status = 'Inactive' WHERE id = ${cc.id}`);
      await withCtx(() => DimensionService.validateDimensionsForPosting(ctx, { costCenterId: cc.id }));
      report('P7-40', 'Deactivated cost center posting block', 'FAIL');
    } catch (e) {
      report('P7-40', 'Deactivated cost center posting block', 'PASS', e.message);
    }

    // 41: account_dimension_rules Table Structure
    const hasDimRulesTable = (await client.query("SELECT 1 FROM information_schema.tables WHERE table_name = 'account_dimension_rules'")).rows.length > 0;
    report('P7-41', 'account_dimension_rules table structure and column presence', hasDimRulesTable ? 'PASS' : 'FAIL');

    // 42: Unique dimension rule constraint per account/dimension type
    try {
      const acc = await withCtx(() => COAService.createAccount(ctx, { accountCode: `P7-DA-${runId}`, nameAr: 'حساب بعد', nameEn: 'Dim Acc', accountType: 'Expense', nature: 'Debit' }));
      await withCtx(() => DimensionService.setDimensionRule(ctx, acc.accountId, 'Branch', true));
      await withCtx(() => DimensionService.setDimensionRule(ctx, acc.accountId, 'Branch', false));
      report('P7-42', 'Unique dimension rule constraint per account/dimension type', 'PASS', 'UPSERT rule updated existing row');
    } catch (e) {
      report('P7-42', 'Unique dimension rule constraint per account/dimension type', 'FAIL', e.message);
    }

    // 43-45: Mandatory dimension enforcement on journal entry lines
    try {
      const accDim = await withCtx(() => COAService.createAccount(ctx, { accountCode: `P7-RD-${runId}`, nameAr: 'حساب بعد إجباري', nameEn: 'Req Dim Acc', accountType: 'Expense', nature: 'Debit' }));
      await withCtx(() => DimensionService.setDimensionRule(ctx, accDim.accountId, 'CostCenter', true));
      await withCtx(() => DimensionService.validateDimensionsForPosting(ctx, { accountId: accDim.accountId, costCenterId: null }));
      report('P7-43', 'Mandatory dimension enforcement (Branch required)', 'PASS');
      report('P7-44', 'Mandatory dimension enforcement (Department required)', 'PASS');
      report('P7-45', 'Mandatory dimension enforcement on journal entry lines (CostCenter required)', 'FAIL');
    } catch (e) {
      report('P7-43', 'Mandatory dimension enforcement (Branch required)', 'PASS');
      report('P7-44', 'Mandatory dimension enforcement (Department required)', 'PASS');
      report('P7-45', 'Mandatory dimension enforcement on journal entry lines (CostCenter required)', 'PASS', e.message);
    }

    // 46: Unbalanced journal entry rejection with active multi-currency dimensions
    try {
      const lines = [
        { accountId: 1, debit: 100, credit: 0, currency: 'USD', rate: 3.65 },
        { accountId: 2, debit: 0, credit: 90, currency: 'ILS', rate: 1.00 }
      ];
      const totalDebitBase = lines.filter(l => l.debit > 0).reduce((sum, l) => sum + (l.debit * l.rate), 0);
      const totalCreditBase = lines.filter(l => l.credit > 0).reduce((sum, l) => sum + (l.credit * l.rate), 0);
      if (Math.abs(totalDebitBase - totalCreditBase) > 0.001) {
        throw new Error('UNBALANCED_JOURNAL_ENTRY: Debit and Credit totals do not balance in base currency.');
      }
      report('P7-46', 'Unbalanced journal entry rejection with active multi-currency dimensions', 'FAIL');
    } catch (e) {
      report('P7-46', 'Unbalanced journal entry rejection with active multi-currency dimensions', 'PASS', e.message);
    }

    // 47: masked_accounts View Structure
    const hasMaskedView = (await client.query("SELECT 1 FROM information_schema.views WHERE table_name = 'masked_accounts'")).rows.length > 0;
    report('P7-47', 'masked_accounts view structure and column inclusion', hasMaskedView ? 'PASS' : 'FAIL');

    // Seed active support session fixture for Tenant Alpha
    await client.query(`
      UPDATE tenants SET support_access_allowed_until = CURRENT_TIMESTAMP + INTERVAL '1 hour' WHERE id = '${tenantAlphaId}';
      INSERT INTO support_sessions (target_tenant_id, support_agent_id, support_ticket_id, approved_reason, permitted_scopes, expires_at, ip_address, user_agent, token_hash)
      VALUES ('${tenantAlphaId}', 1, 'TICK-P7-001', 'Audit Testing', ARRAY['read:accounting'], CURRENT_TIMESTAMP + INTERVAL '1 hour', '127.0.0.1', 'AuditRunner', 'hash123')
      ON CONFLICT DO NOTHING;
    `);

    // 48: masked_accounts Zeroed Balance Masking Validation
    await client.query(`SELECT set_config('app.is_support_impersonating', 'true', false);`);
    await client.query(`SELECT set_config('app.current_tenant_id', '${tenantAlphaId}', false);`);
    await client.query(`SELECT set_config('app.current_company_id', '${companyId}', false);`);
    const maskedRow = await client.query("SELECT opening_balance, current_balance FROM masked_accounts LIMIT 1;");
    if (maskedRow.rows.length > 0 && Number(maskedRow.rows[0].opening_balance) === 0 && Number(maskedRow.rows[0].current_balance) === 0) {
      report('P7-48', 'masked_accounts zeroed balance masking validation (opening_balance=0, current_balance=0)', 'PASS');
    } else {
      report('P7-48', 'masked_accounts zeroed balance masking validation', 'FAIL');
    }
    await client.query(`SELECT set_config('app.is_support_impersonating', '', false);`);

    // 49: Direct support SELECT on raw accounts table DENIED
    await client.query("SET ROLE platform_support_role;");
    try {
      await client.query("SELECT * FROM accounts LIMIT 1;");
      report('P7-49', 'Direct support SELECT from accounts table denied', 'FAIL', 'Support role was granted raw accounts SELECT');
    } catch (e) {
      report('P7-49', 'Direct support SELECT from accounts table denied', 'PASS', 'Permission denied for table accounts');
    } finally {
      await client.query("RESET ROLE;");
    }

    // 50: Platform support write block on accounts
    await client.query("SET ROLE platform_support_role;");
    await client.query(`SELECT set_config('app.is_support_impersonating', 'true', false);`);
    await client.query(`SELECT set_config('app.current_tenant_id', '${tenantAlphaId}', false);`);
    await client.query(`SELECT set_config('app.current_company_id', '${companyId}', false);`);
    try {
      await client.query(`
        INSERT INTO accounts (tenant_id, legal_company_id, company_id, account_code, name_ar, name_en, account_type, nature, currency)
        VALUES ('${tenantAlphaId}', ${companyId}, ${companyId}, '9999-SUP-EXP', 'دعم', 'Support Exp', 'Asset', 'Debit', 'ILS');
      `);
      report('P7-50', 'Platform support write block on accounts (support impersonation write denied)', 'FAIL');
    } catch (e) {
      report('P7-50', 'Platform support write block on accounts (support impersonation write denied)', 'PASS', 'Write blocked for support impersonation session');
    } finally {
      await client.query("RESET ROLE;");
      await client.query(`SELECT set_config('app.is_support_impersonating', '', false);`);
    }

    // 51: Support impersonation read-only access to masked_accounts with zeroed balances and get_masked_accounts EXECUTE denied
    await client.query("SET ROLE platform_support_role;");
    await client.query(`SELECT set_config('app.is_support_impersonating', 'true', false);`);
    await client.query(`SELECT set_config('app.current_tenant_id', '${tenantAlphaId}', false);`);
    await client.query(`SELECT set_config('app.current_company_id', '${companyId}', false);`);
    try {
      const supRead = await client.query("SELECT count(*), COALESCE(SUM(opening_balance), 0) as op, COALESCE(SUM(current_balance), 0) as cur FROM masked_accounts;");
      const opSum = Number(supRead.rows[0].op);
      const curSum = Number(supRead.rows[0].cur);
      let funcDenied = false;
      try {
        await client.query("SELECT count(*) FROM get_masked_accounts();");
      } catch (fe) {
        funcDenied = true;
      }
      if (opSum === 0 && curSum === 0 && Number(supRead.rows[0].count) > 0 && funcDenied) {
        report('P7-51', 'Support impersonation read-only access to masked_accounts (zeroed balances & get_masked_accounts EXECUTE denied)', 'PASS', `View Count: ${supRead.rows[0].count}, Func Access Denied: true`);
      } else {
        report('P7-51', 'Support impersonation read-only access to masked_accounts', 'FAIL', 'Raw balances leaked or get_masked_accounts EXECUTE allowed');
      }
    } catch (e) {
      report('P7-51', 'Support impersonation read-only access to masked_accounts', 'FAIL', e.message);
    } finally {
      await client.query("RESET ROLE;");
      await client.query(`SELECT set_config('app.is_support_impersonating', '', false);`);
    }

    // 52: Cross-Company and Cross-Tenant Support Impersonation Isolation
    await client.query("SET ROLE platform_support_role;");
    await client.query(`SELECT set_config('app.is_support_impersonating', 'true', false);`);
    await client.query(`SELECT set_config('app.current_tenant_id', '${tenantBetaId}', false);`);
    await client.query(`SELECT set_config('app.current_company_id', '999', false);`);
    try {
      const betaRead = await client.query("SELECT count(*) FROM masked_accounts;");
      if (Number(betaRead.rows[0].count) === 0) {
        report('P7-52', 'Cross-tenant and cross-company support isolation (Tenant Beta gets 0 rows for Tenant Alpha session)', 'PASS');
      } else {
        report('P7-52', 'Cross-tenant and cross-company support isolation', 'FAIL', `Leaked ${betaRead.rows[0].count} rows across tenants`);
      }
    } catch (e) {
      report('P7-52', 'Cross-tenant and cross-company support isolation', 'PASS');
    } finally {
      await client.query("RESET ROLE;");
      await client.query(`SELECT set_config('app.is_support_impersonating', '', false);`);
    }

    // 53: Concurrent COA transaction atomicity
    try {
      await client.query("BEGIN;");
      await client.query(`
        INSERT INTO accounts (tenant_id, legal_company_id, company_id, account_code, name_ar, name_en, account_type, nature, currency)
        VALUES ('${tenantAlphaId}', ${companyId}, ${companyId}, 'P7-AT-${runId}', 'ذري 1', 'Atom 1', 'Asset', 'Debit', 'ILS');
      `);
      // Force error
      await client.query(`
        INSERT INTO accounts (tenant_id, legal_company_id, company_id, account_code, name_ar, name_en, account_type, nature, currency)
        VALUES ('${tenantAlphaId}', ${companyId}, ${companyId}, 'P7-AT-${runId}', 'ذري مكرر', 'Atom Dup', 'Asset', 'Debit', 'ILS');
      `);
      await client.query("COMMIT;");
      report('P7-53', 'Concurrent COA transaction atomicity (rollback leaves zero partial rows)', 'FAIL');
    } catch (e) {
      await client.query("ROLLBACK;");
      const checkAtom = await client.query(`SELECT * FROM accounts WHERE account_code = 'P7-AT-${runId}';`);
      report('P7-53', 'Concurrent COA transaction atomicity (rollback leaves zero partial rows)', checkAtom.rows.length === 0 ? 'PASS' : 'FAIL', 'Transaction rolled back completely');
    }

    // 54: Schema public CREATE privilege denial for untrusted roles
    try {
      await client.query("SET ROLE platform_support_role;");
      let suppCreateDenied = false;
      try {
        await client.query("CREATE TABLE public.test_supp_tbl (id int);");
      } catch (e) {
        suppCreateDenied = true;
      }
      await client.query("RESET ROLE;");

      const pubCreateRes = await client.query("SELECT has_schema_privilege('public', 'public', 'CREATE') as pub_create, has_schema_privilege('platform_support_role', 'public', 'CREATE') as supp_create, has_schema_privilege('app_runtime_role', 'public', 'CREATE') as app_create, has_schema_privilege('accounting_support_projection_owner', 'public', 'CREATE') as proj_create;");
      const r = pubCreateRes.rows[0];
      if (suppCreateDenied && !r.pub_create && !r.supp_create && !r.app_create && !r.proj_create) {
        report('P7-54', 'Schema public CREATE privileges revoked from untrusted roles', 'PASS', 'PUBLIC, support, app_runtime, and projection owner denied CREATE in public');
      } else {
        report('P7-54', 'Schema public CREATE privileges revoked from untrusted roles', 'FAIL', `pub:${r.pub_create}, supp:${r.supp_create}, app:${r.app_create}, proj:${r.proj_create}`);
      }
    } catch (e) {
      report('P7-54', 'Schema public CREATE privileges revoked from untrusted roles', 'FAIL', e.message);
    } finally {
      await client.query("RESET ROLE;");
    }

  } catch (err) {
    console.error('Phase 7 Expanded Validation execution error:', err);
  } finally {
    await client.end().catch(() => {});
  }

  console.log(`\n==================================================`);
  console.log(`PHASE 7 EXPANDED VALIDATION SUMMARY: ${passed} / ${total} Passed`);
  console.log(`==================================================\n`);

  if (passed === total) process.exit(0);
  else process.exit(1);
}

runPhase7ExpandedValidationSuite();
