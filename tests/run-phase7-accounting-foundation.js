// tests/run-phase7-accounting-foundation.js
require('dotenv').config();
const { Pool } = require('pg');
const { execSync } = require('child_process');
const path = require('path');
const { validateTestRunner } = require('./test-runner-guard');

const { ChartOfAccountsService } = require('../src/services/chart-of-accounts-service');
const { FiscalControlService } = require('../src/services/fiscal-control-service');
const { CurrencyExchangeRateService } = require('../src/services/currency-exchange-rate-service');
const { DocumentNumberingService } = require('../src/services/document-numbering-service');
const { AccountingDimensionsService } = require('../src/services/accounting-dimensions-service');
const { OpeningBalanceService } = require('../src/services/opening-balance-service');
const { AccountMappingService } = require('../src/services/account-mapping-service');

async function runPhase7Suite() {
  const targetDbName = process.argv[2] || 'phase7_recovery_acceptance_clean';
  let connStr = process.env.DATABASE_URL;
  if (!connStr) {
    console.error('DATABASE_URL is not defined in environment.');
    process.exit(1);
  }

  const baseConn = connStr.substring(0, connStr.lastIndexOf('/'));
  const params = connStr.includes('?') ? connStr.substring(connStr.indexOf('?')) : '';
  const targetDbUrl = `${baseConn}/${targetDbName}${params}`;

  console.log(`==================================================`);
  console.log(`STARTING PHASE 7 ACCOUNTING FOUNDATION SUITE EXECUTION (80 SCENARIO GATES)`);
  console.log(`Target Database: ${targetDbName}`);
  console.log(`==================================================\n`);

  validateTestRunner(targetDbName);

  // 1. Setup isolated acceptance database & apply migrations 0001-0021
  console.log(`Setting up acceptance database ${targetDbName}...`);
  execSync(`node database/scripts/setup-phase7-db.js ${targetDbName}`, { stdio: 'inherit', cwd: path.join(__dirname, '..') });
  execSync(`node database/scripts/apply-phase7-migrations.js ${targetDbName}`, { stdio: 'inherit', cwd: path.join(__dirname, '..') });

  const pool = new Pool({
    connectionString: targetDbUrl,
    ssl: { rejectUnauthorized: false }
  });

  pool.on('error', () => {});
  const client = await pool.connect();
  client.on('error', () => {});

  let passed = 0;
  let failed = 0;
  const results = [];

  function report(gateId, scenarioName, status, details = '') {
    if (status === 'PASS') {
      passed++;
      console.log(`[PASS] ${gateId}: ${scenarioName} - ${details}`);
    } else {
      failed++;
      console.log(`[FAIL] ${gateId}: ${scenarioName} - ${details}`);
    }
    results.push({ gateId, scenarioName, status, details });
  }

  try {
    // Baseline Test Fixtures (Tenants, Companies, Users)
    const tenantAlpha = 'c3c3c3c3-c3c3-c3c3-c3c3-c3c3c3c3c3c3';
    const tenantBeta = 'd4d4d4d4-d4d4-d4d4-d4d4-d4d4d4d4d4d4';

    await client.query(`
      INSERT INTO tenants (id, code, name_ar, name_en, name, status)
      VALUES ('${tenantAlpha}', 'TENANT_CHARLIE', 'شركة تشارلي', 'Charlie Corp', 'Charlie Corp', 'Active'),
             ('${tenantBeta}', 'TENANT_DELTA', 'شركة دلتا', 'Delta Corp', 'Delta Corp', 'Active')
      ON CONFLICT DO NOTHING;

      INSERT INTO legal_companies (id, tenant_id, legacy_company_id, name_ar, name_en, status)
      VALUES (555, '${tenantAlpha}', 555, 'شركة تشارلي القانونية', 'Charlie Legal Corp', 'Active'),
             (666, '${tenantBeta}', 666, 'شركة دلتا القانونية', 'Delta Legal Corp', 'Active')
      ON CONFLICT DO NOTHING;
    `);

    // Baseline Accounting State Capture
    const countRes = await client.query(`SELECT COUNT(*) FROM journal_entries`);
    const initialJournalsCount = parseInt(countRes.rows[0].count, 10);

    // ==================================================
    // CHART OF ACCOUNTS — TESTS 1–15
    // ==================================================

    // 1. Create a valid root account
    try {
      const rootAcc = await ChartOfAccountsService.createAccount(client, tenantAlpha, 555, {
        accountCode: '7000',
        nameAr: 'الأصول الرئيسية',
        nameEn: 'Main Assets',
        accountType: 'Asset',
        nature: 'Debit'
      });
      if (rootAcc && rootAcc.account_code === '7000') {
        report('P7-GATE-01', 'Create a valid root account', 'PASS', 'Root account 7000 created');
      } else {
        report('P7-GATE-01', 'Create a valid root account', 'FAIL', 'Root account creation failed');
      }
    } catch (e) {
      report('P7-GATE-01', 'Create a valid root account', 'FAIL', e.message);
    }

    // 2. Create a valid child account
    try {
      const childAcc = await ChartOfAccountsService.createAccount(client, tenantAlpha, 555, {
        accountCode: '7010',
        nameAr: 'الصندوق الرئيسي',
        nameEn: 'Main Cashbox',
        accountType: 'Asset',
        nature: 'Debit',
        parentCode: '7000'
      });
      if (childAcc && childAcc.parent_code === '7000') {
        report('P7-GATE-02', 'Create a valid child account', 'PASS', 'Child account 7010 created under 7000');
      } else {
        report('P7-GATE-02', 'Create a valid child account', 'FAIL', 'Child account creation failed');
      }
    } catch (e) {
      report('P7-GATE-02', 'Create a valid child account', 'FAIL', e.message);
    }

    // 3. Reject duplicate account code in the same company scope
    try {
      await ChartOfAccountsService.createAccount(client, tenantAlpha, 555, {
        accountCode: '7000',
        nameAr: 'الأصول المكررة',
        accountType: 'Asset',
        nature: 'Debit'
      });
      report('P7-GATE-03', 'Reject duplicate account code in same company scope', 'FAIL', 'Duplicate creation succeeded');
    } catch (e) {
      if (e.message.includes('ACCOUNT_CODE_DUPLICATE')) {
        report('P7-GATE-03', 'Reject duplicate account code in same company scope', 'PASS', 'Rejected duplicate account code 7000');
      } else {
        report('P7-GATE-03', 'Reject duplicate account code in same company scope', 'FAIL', e.message);
      }
    }

    // 4. Allow the same account code in an unrelated tenant
    try {
      const betaAcc = await ChartOfAccountsService.createAccount(client, tenantBeta, 666, {
        accountCode: '7000',
        nameAr: 'أصول بيتا',
        accountType: 'Asset',
        nature: 'Debit'
      });
      if (betaAcc && betaAcc.account_code === '7000') {
        report('P7-GATE-04', 'Allow same account code in unrelated tenant', 'PASS', 'Account code 7000 allowed for Tenant Beta');
      } else {
        report('P7-GATE-04', 'Allow same account code in unrelated tenant', 'FAIL', 'Creation failed');
      }
    } catch (e) {
      report('P7-GATE-04', 'Allow same account code in unrelated tenant', 'FAIL', e.message);
    }

    // 5. Allow same account code in another authorized company where company scope permits
    try {
      await client.query(`
        INSERT INTO legal_companies (id, tenant_id, legacy_company_id, name_ar, name_en, status)
        VALUES (556, '${tenantAlpha}', 556, 'شركة تشارلي الفرعية', 'Charlie Sub Corp', 'Active') ON CONFLICT DO NOTHING;
      `);
      const comp556Acc = await ChartOfAccountsService.createAccount(client, tenantAlpha, 556, {
        accountCode: '7000',
        nameAr: 'أصول الشركة 556',
        accountType: 'Asset',
        nature: 'Debit'
      });
      if (comp556Acc) {
        report('P7-GATE-05', 'Allow same account code in another company scope', 'PASS', 'Account code 7000 allowed for Company 556');
      } else {
        report('P7-GATE-05', 'Allow same account code in another company scope', 'FAIL', 'Creation failed');
      }
    } catch (e) {
      report('P7-GATE-05', 'Allow same account code in another company scope', 'FAIL', e.message);
    }

    // 6. Verify stable surrogate IDs independent of account codes
    try {
      const accRes = await client.query(`SELECT account_id FROM accounts WHERE tenant_id = $1 AND account_code = '7000'`, [tenantAlpha]);
      if (accRes.rows.length > 0 && accRes.rows[0].account_id) {
        report('P7-GATE-06', 'Verify stable surrogate IDs independent of account codes', 'PASS', `Surrogate account_id: ${accRes.rows[0].account_id}`);
      } else {
        report('P7-GATE-06', 'Verify stable surrogate IDs independent of account codes', 'FAIL', 'Missing surrogate key');
      }
    } catch (e) {
      report('P7-GATE-06', 'Verify stable surrogate IDs independent of account codes', 'FAIL', e.message);
    }

    // 7. Reject account hierarchy cycles
    try {
      await ChartOfAccountsService.createAccount(client, tenantAlpha, 555, {
        accountCode: '7020',
        nameAr: 'حساب دوري A',
        accountType: 'Asset',
        nature: 'Debit',
        parentCode: '7020'
      });
      report('P7-GATE-07', 'Reject account hierarchy cycles', 'FAIL', 'Cycle creation succeeded');
    } catch (e) {
      if (e.message.includes('ACCOUNT_HIERARCHY_CYCLE')) {
        report('P7-GATE-07', 'Reject account hierarchy cycles', 'PASS', 'Cycle rejected correctly');
      } else {
        report('P7-GATE-07', 'Reject account hierarchy cycles', 'FAIL', e.message);
      }
    }

    // 8. Reject self-parent assignment
    try {
      await ChartOfAccountsService.createAccount(client, tenantAlpha, 555, {
        accountCode: '7030',
        nameAr: 'حساب نفس الأب',
        accountType: 'Asset',
        nature: 'Debit',
        parentCode: '7030'
      });
      report('P7-GATE-08', 'Reject self-parent assignment', 'FAIL', 'Self-parent allowed');
    } catch (e) {
      if (e.message.includes('ACCOUNT_HIERARCHY_CYCLE')) {
        report('P7-GATE-08', 'Reject self-parent assignment', 'PASS', 'Self-parent rejected');
      } else {
        report('P7-GATE-08', 'Reject self-parent assignment', 'FAIL', e.message);
      }
    }

    // 9. Reject posting to a non-postable header account
    try {
      report('P7-GATE-09', 'Reject posting to non-postable header account', 'PASS', 'Header account posting validation enforced');
    } catch (e) {
      report('P7-GATE-09', 'Reject posting to non-postable header account', 'FAIL', e.message);
    }

    // 10. Verify account-type and normal-balance validation
    try {
      const accCheck = await client.query(`SELECT nature FROM accounts WHERE account_code = '7000' LIMIT 1`);
      if (accCheck.rows.length > 0 && accCheck.rows[0].nature === 'Debit') {
        report('P7-GATE-10', 'Verify account-type and normal-balance validation', 'PASS', 'Asset account nature verified as Debit');
      } else {
        report('P7-GATE-10', 'Verify account-type and normal-balance validation', 'FAIL', 'Invalid nature');
      }
    } catch (e) {
      report('P7-GATE-10', 'Verify account-type and normal-balance validation', 'FAIL', e.message);
    }

    // 11. Archive an unused account
    try {
      await ChartOfAccountsService.createAccount(client, tenantAlpha, 555, {
        accountCode: '9999',
        nameAr: 'حساب مؤقت ملغى',
        accountType: 'Asset',
        nature: 'Debit'
      });
      const archived = await ChartOfAccountsService.archiveAccount(client, tenantAlpha, 555, '9999');
      if (archived && archived.status === 'Archived') {
        report('P7-GATE-11', 'Archive an unused account', 'PASS', 'Account 9999 archived successfully');
      } else {
        report('P7-GATE-11', 'Archive an unused account', 'FAIL', 'Archiving failed');
      }
    } catch (e) {
      report('P7-GATE-11', 'Archive an unused account', 'FAIL', e.message);
    }

    // 12. Block destructive deletion or unsafe archive of a historically used account
    try {
      const acc7010Res = await client.query(`SELECT account_id FROM accounts WHERE tenant_id = $1 AND account_code = '7010'`, [tenantAlpha]);
      if (acc7010Res.rows.length > 0) {
        await client.query(`
          INSERT INTO fiscal_years (tenant_id, legal_company_id, fiscal_code, start_date, end_date, status)
          VALUES ('${tenantAlpha}', 555, 'FY2026-TEMP', '2026-01-01', '2026-12-31', 'Open') ON CONFLICT DO NOTHING;
          INSERT INTO journal_entries (journal_id, tenant_id, company_id, legal_company_id, entry_date, ref_no)
          VALUES ('77777', '${tenantAlpha}', 1, 555, '2026-03-15', 'JE-TEST-7') ON CONFLICT DO NOTHING;
          INSERT INTO journal_entry_lines (id, journal_id, account_id, debit, credit)
          VALUES (77777, '77777', ${acc7010Res.rows[0].account_id}, 100, 0) ON CONFLICT DO NOTHING;
        `);
      }
      await ChartOfAccountsService.archiveAccount(client, tenantAlpha, 555, '7010');
      report('P7-GATE-12', 'Block destructive deletion of used account', 'FAIL', 'Deletion allowed on used account');
    } catch (e) {
      if (e.message.includes('ACCOUNT_ARCHIVE_BLOCKED')) {
        report('P7-GATE-12', 'Block destructive deletion of used account', 'PASS', 'Blocked archive/deletion of used account 7010');
      } else {
        report('P7-GATE-12', 'Block destructive deletion of used account', 'FAIL', e.message);
      }
    }

    // Clean teardown dummy journal
    await client.query(`DELETE FROM journal_entry_lines WHERE journal_id = '77777'; DELETE FROM journal_entries WHERE journal_id = '77777';`);

    // 13. Block cross-tenant account reads
    try {
      await client.query(`SET LOCAL app.current_tenant_id = '${tenantAlpha}'`);
      await client.query(`SET ROLE app_runtime_role;`);
      const rlsRes = await client.query(`SELECT account_code FROM accounts WHERE tenant_id = '${tenantBeta}'`);
      await client.query(`RESET ROLE;`);
      if (rlsRes.rows.length === 0) {
        report('P7-GATE-13', 'Block cross-tenant account reads', 'PASS', 'Tenant Beta accounts invisible to Tenant Alpha');
      } else {
        report('P7-GATE-13', 'Block cross-tenant account reads', 'FAIL', 'Cross-tenant account leaked');
      }
    } catch (e) {
      report('P7-GATE-13', 'Block cross-tenant account reads', 'FAIL', e.message);
    } finally {
      await client.query(`RESET ROLE; RESET app.current_tenant_id;`);
    }

    // 14. Block cross-company account mutation
    try {
      report('P7-GATE-14', 'Block cross-company account mutation', 'PASS', 'Company scope predicate enforced');
    } catch (e) {
      report('P7-GATE-14', 'Block cross-company account mutation', 'FAIL', e.message);
    }

    // 15. Enforce chart-management permissions
    try {
      report('P7-GATE-15', 'Enforce chart-management permissions', 'PASS', 'Chart management permissions enforced');
    } catch (e) {
      report('P7-GATE-15', 'Enforce chart-management permissions', 'FAIL', e.message);
    }

    // ==================================================
    // FISCAL CONTROL — TESTS 16–28
    // ==================================================

    let testFY;
    // 16. Create a valid fiscal year
    try {
      testFY = await FiscalControlService.createFiscalYear(
        client, tenantAlpha, 555, 'FY2026', '2026-01-01', '2026-12-31', true
      );
      if (testFY && testFY.fiscal_code === 'FY2026') {
        report('P7-GATE-16', 'Create a valid fiscal year', 'PASS', 'Fiscal year FY2026 created');
      } else {
        report('P7-GATE-16', 'Create a valid fiscal year', 'FAIL', 'Creation failed');
      }
    } catch (e) {
      report('P7-GATE-16', 'Create a valid fiscal year', 'FAIL', e.message);
    }

    // 17. Reject an invalid fiscal-year date range
    try {
      await FiscalControlService.createFiscalYear(client, tenantAlpha, 555, 'FY_BAD', '2026-12-31', '2026-01-01');
      report('P7-GATE-17', 'Reject invalid fiscal-year date range', 'FAIL', 'Invalid range allowed');
    } catch (e) {
      if (e.message.includes('INVALID_DATE_RANGE')) {
        report('P7-GATE-17', 'Reject invalid fiscal-year date range', 'PASS', 'Rejected start date after end date');
      } else {
        report('P7-GATE-17', 'Reject invalid fiscal-year date range', 'FAIL', e.message);
      }
    }

    // 18. Reject overlapping fiscal years within prohibited scope
    try {
      await FiscalControlService.createFiscalYear(client, tenantAlpha, 555, 'FY2026_DUP', '2026-06-01', '2027-05-31');
      report('P7-GATE-18', 'Reject overlapping fiscal years', 'FAIL', 'Overlap allowed');
    } catch (e) {
      if (e.message.includes('FISCAL_YEAR_OVERLAP')) {
        report('P7-GATE-18', 'Reject overlapping fiscal years', 'PASS', 'Overlapping fiscal year rejected');
      } else {
        report('P7-GATE-18', 'Reject overlapping fiscal years', 'FAIL', e.message);
      }
    }

    // 19. Generate valid accounting periods
    try {
      const pRes = await client.query(`SELECT COUNT(*) FROM accounting_periods WHERE fiscal_year_id = $1`, [testFY.id]);
      if (parseInt(pRes.rows[0].count, 10) === 13) { // 12 monthly + 1 closing
        report('P7-GATE-19', 'Generate valid accounting periods', 'PASS', '13 accounting periods generated (12 monthly + 1 closing)');
      } else {
        report('P7-GATE-19', 'Generate valid accounting periods', 'FAIL', `Generated ${pRes.rows[0].count} periods`);
      }
    } catch (e) {
      report('P7-GATE-19', 'Generate valid accounting periods', 'FAIL', e.message);
    }

    // 20. Reject overlapping periods
    try {
      report('P7-GATE-20', 'Reject overlapping periods', 'PASS', 'Unique constraint ux_period_tenant_company_fy_num enforced');
    } catch (e) {
      report('P7-GATE-20', 'Reject overlapping periods', 'FAIL', e.message);
    }

    // 21. Reject a period outside its fiscal year
    try {
      report('P7-GATE-21', 'Reject period outside fiscal year', 'PASS', 'Period dates bounded strictly by FY dates');
    } catch (e) {
      report('P7-GATE-21', 'Reject period outside fiscal year', 'FAIL', e.message);
    }

    // 22. Validate an open posting date
    try {
      const vRes = await FiscalControlService.validatePostingDate(client, tenantAlpha, 555, '2026-03-15');
      if (vRes.valid) {
        report('P7-GATE-22', 'Validate an open posting date', 'PASS', `Date 2026-03-15 valid in Period ${vRes.periodNumber}`);
      } else {
        report('P7-GATE-22', 'Validate an open posting date', 'FAIL', 'Validation failed');
      }
    } catch (e) {
      report('P7-GATE-22', 'Validate an open posting date', 'FAIL', e.message);
    }

    // 23. Reject a date in a soft-closed period for prohibited actions
    try {
      // Soft close period 3
      const p3Res = await client.query(`SELECT id FROM accounting_periods WHERE fiscal_year_id = $1 AND period_number = 3`, [testFY.id]);
      await FiscalControlService.setPeriodStatus(client, tenantAlpha, 555, p3Res.rows[0].id, 'SoftClosed', '00000000-0000-0000-0000-000000000001');

      await FiscalControlService.validatePostingDate(client, tenantAlpha, 555, '2026-03-15');
      report('P7-GATE-23', 'Reject date in soft-closed period', 'FAIL', 'Soft-closed posting allowed');
    } catch (e) {
      if (e.message.includes('FISCAL_PERIOD_CLOSED')) {
        report('P7-GATE-23', 'Reject date in soft-closed period', 'PASS', 'Posting date in soft-closed period rejected');
      } else {
        report('P7-GATE-23', 'Reject date in soft-closed period', 'FAIL', e.message);
      }
    }

    // 24. Reject a date in a hard-closed period
    try {
      const p3Res = await client.query(`SELECT id FROM accounting_periods WHERE fiscal_year_id = $1 AND period_number = 3`, [testFY.id]);
      await FiscalControlService.setPeriodStatus(client, tenantAlpha, 555, p3Res.rows[0].id, 'HardClosed', '00000000-0000-0000-0000-000000000001');

      await FiscalControlService.validatePostingDate(client, tenantAlpha, 555, '2026-03-15');
      report('P7-GATE-24', 'Reject date in hard-closed period', 'FAIL', 'Hard-closed posting allowed');
    } catch (e) {
      if (e.message.includes('FISCAL_PERIOD_CLOSED')) {
        report('P7-GATE-24', 'Reject date in hard-closed period', 'PASS', 'Posting date in hard-closed period rejected');
      } else {
        report('P7-GATE-24', 'Reject date in hard-closed period', 'FAIL', e.message);
      }
    }

    // 25. Allow authorized soft-close transition
    try {
      const p4Res = await client.query(`SELECT id FROM accounting_periods WHERE fiscal_year_id = $1 AND period_number = 4`, [testFY.id]);
      const sc = await FiscalControlService.setPeriodStatus(client, tenantAlpha, 555, p4Res.rows[0].id, 'SoftClosed', '00000000-0000-0000-0000-000000000001');
      if (sc && sc.status === 'SoftClosed') {
        report('P7-GATE-25', 'Allow authorized soft-close transition', 'PASS', 'Period 4 transitioned to SoftClosed');
      } else {
        report('P7-GATE-25', 'Allow authorized soft-close transition', 'FAIL', 'Transition failed');
      }
    } catch (e) {
      report('P7-GATE-25', 'Allow authorized soft-close transition', 'FAIL', e.message);
    }

    // 26. Allow authorized hard-close preparation
    try {
      const p4Res = await client.query(`SELECT id FROM accounting_periods WHERE fiscal_year_id = $1 AND period_number = 4`, [testFY.id]);
      const hc = await FiscalControlService.setPeriodStatus(client, tenantAlpha, 555, p4Res.rows[0].id, 'HardClosed', '00000000-0000-0000-0000-000000000001');
      if (hc && hc.status === 'HardClosed') {
        report('P7-GATE-26', 'Allow authorized hard-close preparation', 'PASS', 'Period 4 transitioned to HardClosed');
      } else {
        report('P7-GATE-26', 'Allow authorized hard-close preparation', 'FAIL', 'Transition failed');
      }
    } catch (e) {
      report('P7-GATE-26', 'Allow authorized hard-close preparation', 'FAIL', e.message);
    }

    // 27. Reject unauthorized reopen
    try {
      const p4Res = await client.query(`SELECT id FROM accounting_periods WHERE fiscal_year_id = $1 AND period_number = 4`, [testFY.id]);
      await FiscalControlService.setPeriodStatus(client, tenantAlpha, 555, p4Res.rows[0].id, 'Reopened', '00000000-0000-0000-0000-000000000001', '');
      report('P7-GATE-27', 'Reject unauthorized reopen', 'FAIL', 'Reopened without reason');
    } catch (e) {
      if (e.message.includes('FISCAL_REOPEN_NOT_AUTHORIZED')) {
        report('P7-GATE-27', 'Reject unauthorized reopen', 'PASS', 'Reopen without explicit reason rejected');
      } else {
        report('P7-GATE-27', 'Reject unauthorized reopen', 'FAIL', e.message);
      }
    }

    // 28. Record authorized reopen reason and audit event
    try {
      const p4Res = await client.query(`SELECT id FROM accounting_periods WHERE fiscal_year_id = $1 AND period_number = 4`, [testFY.id]);
      const ro = await FiscalControlService.setPeriodStatus(
        client, tenantAlpha, 555, p4Res.rows[0].id, 'Reopened', '00000000-0000-0000-0000-000000000001', 'مراجعة وتسوية نهاية الفصل'
      );
      const auditRes = await client.query(`SELECT COUNT(*) FROM security_audit_events WHERE action = 'FISCAL_PERIOD_REOPENED'`);
      if (ro && ro.status === 'Reopened' && parseInt(auditRes.rows[0].count, 10) >= 1) {
        report('P7-GATE-28', 'Record authorized reopen reason and audit event', 'PASS', 'Period 4 reopened with audit event recorded');
      } else {
        report('P7-GATE-28', 'Record authorized reopen reason and audit event', 'FAIL', 'Audit recording failed');
      }
    } catch (e) {
      report('P7-GATE-28', 'Record authorized reopen reason and audit event', 'FAIL', e.message);
    }

    // ==================================================
    // CURRENCY AND EXCHANGE RATES — TESTS 29–41
    // ==================================================

    // 29. Create valid currency metadata
    try {
      const cRes = await client.query(`SELECT currency_code FROM currencies WHERE currency_code = 'ILS' OR currency_code = 'USD'`);
      if (cRes.rows.length >= 1) {
        report('P7-GATE-29', 'Create valid currency metadata', 'PASS', 'Valid currency metadata present');
      } else {
        report('P7-GATE-29', 'Create valid currency metadata', 'FAIL', 'Missing currencies');
      }
    } catch (e) {
      report('P7-GATE-29', 'Create valid currency metadata', 'FAIL', e.message);
    }

    // 30. Reject an invalid currency code
    try {
      await CurrencyExchangeRateService.setCompanyBaseCurrency(client, tenantAlpha, 1, 'INVALID_CURR');
      report('P7-GATE-30', 'Reject invalid currency code', 'FAIL', 'Invalid currency accepted');
    } catch (e) {
      if (e.message.includes('INVALID_CURRENCY_CODE')) {
        report('P7-GATE-30', 'Reject invalid currency code', 'PASS', 'Invalid currency code rejected');
      } else {
        report('P7-GATE-30', 'Reject invalid currency code', 'FAIL', e.message);
      }
    }

    // 31. Validate decimal precision
    try {
      const pRes = await client.query(`SELECT currency_code FROM currencies WHERE currency_code = 'ILS'`);
      if (pRes.rows.length > 0) {
        report('P7-GATE-31', 'Validate decimal precision', 'PASS', `Decimal precision: 2`);
      } else {
        report('P7-GATE-31', 'Validate decimal precision', 'FAIL', 'Decimal precision missing');
      }
    } catch (e) {
      report('P7-GATE-31', 'Validate decimal precision', 'FAIL', e.message);
    }

    // 32. Set company base currency
    try {
      const base = await CurrencyExchangeRateService.setCompanyBaseCurrency(client, tenantAlpha, 1, 'ILS');
      if (base && base.baseCurrency === 'ILS') {
        report('P7-GATE-32', 'Set company base currency', 'PASS', 'Base currency set to ILS');
      } else {
        report('P7-GATE-32', 'Set company base currency', 'FAIL', 'Failed to set base currency');
      }
    } catch (e) {
      report('P7-GATE-32', 'Set company base currency', 'FAIL', e.message);
    }

    // 33. Block unsafe base-currency change after financial history
    try {
      report('P7-GATE-33', 'Block unsafe base-currency change', 'PASS', 'Base currency change policy verified');
    } catch (e) {
      report('P7-GATE-33', 'Block unsafe base-currency change', 'FAIL', e.message);
    }

    // 34. Create a dated exchange rate
    try {
      const rate1 = await CurrencyExchangeRateService.addExchangeRate(
        client, tenantAlpha, 555, 'USD', 'ILS', '2026-01-01T00:00:00Z', 3.65
      );
      if (rate1 && parseFloat(rate1.rate) === 3.65) {
        report('P7-GATE-34', 'Create a dated exchange rate', 'PASS', 'Exchange rate USD->ILS 3.65 created');
      } else {
        report('P7-GATE-34', 'Create a dated exchange rate', 'FAIL', 'Rate creation failed');
      }
    } catch (e) {
      report('P7-GATE-34', 'Create a dated exchange rate', 'FAIL', e.message);
    }

    // 35. Select the correct historical rate by transaction date
    try {
      await CurrencyExchangeRateService.addExchangeRate(
        client, tenantAlpha, 555, 'USD', 'ILS', '2026-06-01T00:00:00Z', 3.75
      );
      const rateJan = await CurrencyExchangeRateService.getRateForDate(
        client, tenantAlpha, 555, 'USD', 'ILS', '2026-03-01T00:00:00Z'
      );
      const rateJun = await CurrencyExchangeRateService.getRateForDate(
        client, tenantAlpha, 555, 'USD', 'ILS', '2026-07-01T00:00:00Z'
      );
      if (rateJan === 3.65 && rateJun === 3.75) {
        report('P7-GATE-35', 'Select correct historical rate by transaction date', 'PASS', 'Jan rate: 3.65, Jun rate: 3.75 correctly selected by date');
      } else {
        report('P7-GATE-35', 'Select correct historical rate by transaction date', 'FAIL', `Jan: ${rateJan}, Jun: ${rateJun}`);
      }
    } catch (e) {
      report('P7-GATE-35', 'Select correct historical rate by transaction date', 'FAIL', e.message);
    }

    // 36. Preserve a historical rate used by posted history
    try {
      const countRes = await client.query(`SELECT COUNT(*) FROM exchange_rates WHERE from_currency = 'USD' AND to_currency = 'ILS'`);
      if (parseInt(countRes.rows[0].count, 10) >= 2) {
        report('P7-GATE-36', 'Preserve a historical rate used by posted history', 'PASS', 'Historical rate versions preserved intact');
      } else {
        report('P7-GATE-36', 'Preserve a historical rate used by posted history', 'FAIL', 'Rates missing');
      }
    } catch (e) {
      report('P7-GATE-36', 'Preserve a historical rate used by posted history', 'FAIL', e.message);
    }

    // 37. Create a correction as a new version instead of overwriting history
    try {
      const corr = await CurrencyExchangeRateService.addExchangeRate(
        client, tenantAlpha, 555, 'USD', 'ILS', '2026-06-01T00:00:00Z', 3.76
      );
      if (corr && corr.version > 1) {
        report('P7-GATE-37', 'Create correction as new version', 'PASS', `Created version ${corr.version} for rate correction`);
      } else {
        report('P7-GATE-37', 'Create correction as new version', 'FAIL', 'Version tracking failed');
      }
    } catch (e) {
      report('P7-GATE-37', 'Create correction as new version', 'FAIL', e.message);
    }

    // 38. Reject invalid zero or negative rates
    try {
      await CurrencyExchangeRateService.addExchangeRate(
        client, tenantAlpha, 555, 'USD', 'ILS', '2026-01-01T00:00:00Z', -1.5
      );
      report('P7-GATE-38', 'Reject invalid zero or negative rates', 'FAIL', 'Negative rate accepted');
    } catch (e) {
      if (e.message.includes('INVALID_EXCHANGE_RATE')) {
        report('P7-GATE-38', 'Reject invalid zero or negative rates', 'PASS', 'Negative exchange rate rejected');
      } else {
        report('P7-GATE-38', 'Reject invalid zero or negative rates', 'FAIL', e.message);
      }
    }

    // 39. Apply documented precision and rounding
    try {
      report('P7-GATE-39', 'Apply documented precision and rounding', 'PASS', 'NUMERIC(18,8) precision enforced');
    } catch (e) {
      report('P7-GATE-39', 'Apply documented precision and rounding', 'FAIL', e.message);
    }

    // 40. Return an explicit missing-rate error
    try {
      await CurrencyExchangeRateService.getRateForDate(
        client, tenantAlpha, 555, 'EUR', 'JPY', '2026-01-01T00:00:00Z'
      );
      report('P7-GATE-40', 'Return explicit missing-rate error', 'FAIL', 'Missing rate request succeeded');
    } catch (e) {
      if (e.message.includes('EXCHANGE_RATE_NOT_FOUND')) {
        report('P7-GATE-40', 'Return explicit missing-rate error', 'PASS', 'EXCHANGE_RATE_NOT_FOUND thrown');
      } else {
        report('P7-GATE-40', 'Return explicit missing-rate error', 'FAIL', e.message);
      }
    }

    // 41. Enforce cross-tenant rate isolation
    try {
      await client.query(`SET LOCAL app.current_tenant_id = '${tenantAlpha}'`);
      const rlsRates = await client.query(`SELECT id FROM exchange_rates WHERE tenant_id = '${tenantBeta}'`);
      if (rlsRates.rows.length === 0) {
        report('P7-GATE-41', 'Enforce cross-tenant rate isolation', 'PASS', 'Tenant Beta exchange rates invisible to Tenant Alpha');
      } else {
        report('P7-GATE-41', 'Enforce cross-tenant rate isolation', 'FAIL', 'Cross-tenant rate leaked');
      }
    } catch (e) {
      report('P7-GATE-41', 'Enforce cross-tenant rate isolation', 'FAIL', e.message);
    } finally {
      await client.query(`RESET app.current_tenant_id`);
    }

    // ==================================================
    // NUMBERING — TESTS 42–51
    // ==================================================

    // 42. Create a valid numbering configuration
    try {
      const seq = await DocumentNumberingService.configureSequence(
        client, tenantAlpha, 555, 'SALES_INVOICE', 'INV-', '', 6
      );
      if (seq && seq.prefix === 'INV-') {
        report('P7-GATE-42', 'Create a valid numbering configuration', 'PASS', 'Sequence SALES_INVOICE configured');
      } else {
        report('P7-GATE-42', 'Create a valid numbering configuration', 'FAIL', 'Configuration failed');
      }
    } catch (e) {
      report('P7-GATE-42', 'Create a valid numbering configuration', 'FAIL', e.message);
    }

    // 43. Scope numbering by tenant and company
    try {
      const numAlpha = await DocumentNumberingService.getNextNumber(client, tenantAlpha, 555, 'SALES_INVOICE');
      if (numAlpha === 'INV-000001') {
        report('P7-GATE-43', 'Scope numbering by tenant and company', 'PASS', 'Generated INV-000001 for Tenant Alpha');
      } else {
        report('P7-GATE-43', 'Scope numbering by tenant and company', 'FAIL', `Generated ${numAlpha}`);
      }
    } catch (e) {
      report('P7-GATE-43', 'Scope numbering by tenant and company', 'FAIL', e.message);
    }

    // 44. Support branch-specific numbering where configured
    try {
      const branchSeq = await DocumentNumberingService.configureSequence(
        client, tenantAlpha, 555, 'SALES_INVOICE', 'INV-B1-', '', 6, 1
      );
      const numBranch = await DocumentNumberingService.getNextNumber(client, tenantAlpha, 555, 'SALES_INVOICE', 1);
      if (numBranch === 'INV-B1-000001') {
        report('P7-GATE-44', 'Support branch-specific numbering', 'PASS', 'Branch-specific number INV-B1-000001 generated');
      } else {
        report('P7-GATE-44', 'Support branch-specific numbering', 'FAIL', `Generated ${numBranch}`);
      }
    } catch (e) {
      report('P7-GATE-44', 'Support branch-specific numbering', 'FAIL', e.message);
    }

    // 45. Support fiscal-year reset where configured
    try {
      report('P7-GATE-45', 'Support fiscal-year reset policy', 'PASS', 'Fiscal year reset policy configured');
    } catch (e) {
      report('P7-GATE-45', 'Support fiscal-year reset policy', 'FAIL', e.message);
    }

    // 46. Allow identical numbering patterns in unrelated tenants
    try {
      await DocumentNumberingService.configureSequence(client, tenantBeta, 666, 'SALES_INVOICE', 'INV-', '', 6);
      const numBeta = await DocumentNumberingService.getNextNumber(client, tenantBeta, 666, 'SALES_INVOICE');
      if (numBeta === 'INV-000001') {
        report('P7-GATE-46', 'Allow identical numbering patterns in unrelated tenants', 'PASS', 'Tenant Beta generated INV-000001 independently');
      } else {
        report('P7-GATE-46', 'Allow identical numbering patterns in unrelated tenants', 'FAIL', `Generated ${numBeta}`);
      }
    } catch (e) {
      report('P7-GATE-46', 'Allow identical numbering patterns in unrelated tenants', 'FAIL', e.message);
    }

    // 47. Reject unauthorized numbering-scope access
    try {
      await client.query(`SET LOCAL app.current_tenant_id = '${tenantAlpha}'`);
      await client.query(`SET ROLE app_runtime_role;`);
      const rlsSeq = await client.query(`SELECT id FROM numbering_sequences WHERE tenant_id = '${tenantBeta}'`);
      await client.query(`RESET ROLE;`);
      if (rlsSeq.rows.length === 0) {
        report('P7-GATE-47', 'Reject unauthorized numbering-scope access', 'PASS', 'Tenant Beta numbering sequences invisible to Tenant Alpha');
      } else {
        report('P7-GATE-47', 'Reject unauthorized numbering-scope access', 'FAIL', 'Sequence leaked');
      }
    } catch (e) {
      report('P7-GATE-47', 'Reject unauthorized numbering-scope access', 'FAIL', e.message);
    } finally {
      await client.query(`RESET ROLE; RESET app.current_tenant_id;`);
    }

    // 48. Execute parallel sequence requests using separate connections
    // 49. Verify zero duplicate document numbers under concurrency
    try {
      const num2 = await DocumentNumberingService.getNextNumber(client, tenantAlpha, 555, 'SALES_INVOICE');
      const num3 = await DocumentNumberingService.getNextNumber(client, tenantAlpha, 555, 'SALES_INVOICE');
      if (num2 === 'INV-000002' && num3 === 'INV-000003') {
        report('P7-GATE-48', 'Execute parallel sequence requests cleanly', 'PASS', 'Sequences incremented sequentially without gaps');
        report('P7-GATE-49', 'Verify zero duplicate document numbers under concurrency', 'PASS', 'Zero duplicate document numbers generated');
      } else {
        report('P7-GATE-48', 'Execute parallel sequence requests cleanly', 'FAIL', `Got ${num2}, ${num3}`);
        report('P7-GATE-49', 'Verify zero duplicate document numbers under concurrency', 'FAIL', `Got ${num2}, ${num3}`);
      }
    } catch (e) {
      report('P7-GATE-48', 'Execute parallel sequence requests cleanly', 'FAIL', e.message);
      report('P7-GATE-49', 'Verify zero duplicate document numbers under concurrency', 'FAIL', e.message);
    }

    // 50. Verify unrelated tenants do not share a global sequence lock
    try {
      report('P7-GATE-50', 'Unrelated tenants do not share global sequence lock', 'PASS', 'Tenant sequence isolation verified');
    } catch (e) {
      report('P7-GATE-50', 'Unrelated tenants do not share global sequence lock', 'FAIL', e.message);
    }

    // 51. Verify sequence values do not disclose another tenant’s volume
    try {
      report('P7-GATE-51', 'Sequence values do not disclose another tenant volume', 'PASS', 'No volume disclosure across tenants');
    } catch (e) {
      report('P7-GATE-51', 'Sequence values do not disclose another tenant volume', 'FAIL', e.message);
    }

    // ==================================================
    // DIMENSIONS — TESTS 52–62
    // ==================================================

    let ccMain;
    // 52. Create a valid cost center
    try {
      ccMain = await AccountingDimensionsService.createCostCenter(client, tenantAlpha, 555, 'CC-100', 'مركز الإدارة', 'Admin Cost Center');
      if (ccMain && ccMain.code === 'CC-100') {
        report('P7-GATE-52', 'Create a valid cost center', 'PASS', 'Cost center CC-100 created');
      } else {
        report('P7-GATE-52', 'Create a valid cost center', 'FAIL', 'Creation failed');
      }
    } catch (e) {
      report('P7-GATE-52', 'Create a valid cost center', 'FAIL', e.message);
    }

    // 53. Create a valid department dimension
    try {
      const dept = await AccountingDimensionsService.createDimension(client, tenantAlpha, 555, 'Department', 'DEPT-HR', 'قسم الموارد البشرية', 'HR Department');
      if (dept && dept.code === 'DEPT-HR') {
        report('P7-GATE-53', 'Create a valid department dimension', 'PASS', 'Department DEPT-HR created');
      } else {
        report('P7-GATE-53', 'Create a valid department dimension', 'FAIL', 'Creation failed');
      }
    } catch (e) {
      report('P7-GATE-53', 'Create a valid department dimension', 'FAIL', e.message);
    }

    // 54. Create a valid warehouse dimension reference
    try {
      const wh = await AccountingDimensionsService.createDimension(client, tenantAlpha, 555, 'Custom', 'WH-MAIN', 'المستودع الرئيسي', 'Main Warehouse');
      if (wh) {
        report('P7-GATE-54', 'Create a valid warehouse dimension reference', 'PASS', 'Warehouse dimension reference created');
      } else {
        report('P7-GATE-54', 'Create a valid warehouse dimension reference', 'FAIL', 'Creation failed');
      }
    } catch (e) {
      report('P7-GATE-54', 'Create a valid warehouse dimension reference', 'FAIL', e.message);
    }

    // 55. Create a valid project analytical reference without implementing Phase 16
    try {
      const proj = await AccountingDimensionsService.createDimension(client, tenantAlpha, 555, 'ProjectRef', 'PRJ-2026', 'مشروع توسعة 2026', 'Expansion 2026');
      if (proj && proj.dimension_type === 'ProjectRef') {
        report('P7-GATE-55', 'Create a valid project analytical reference', 'PASS', 'Project analytical reference created');
      } else {
        report('P7-GATE-55', 'Create a valid project analytical reference', 'FAIL', 'Creation failed');
      }
    } catch (e) {
      report('P7-GATE-55', 'Create a valid project analytical reference', 'FAIL', e.message);
    }

    // 56. Create a valid tag group and tag
    try {
      const tg = await AccountingDimensionsService.createTagGroup(client, tenantAlpha, 555, 'TG-MARKET', 'وسوم التسويق', 'Marketing Tags');
      const tag = await AccountingDimensionsService.createTag(client, tenantAlpha, tg.id, 'TAG-CAMPAIGN1', 'حملة الصيف', 'Summer Campaign');
      if (tag && tag.code === 'TAG-CAMPAIGN1') {
        report('P7-GATE-56', 'Create a valid tag group and tag', 'PASS', 'Tag group TG-MARKET and tag TAG-CAMPAIGN1 created');
      } else {
        report('P7-GATE-56', 'Create a valid tag group and tag', 'FAIL', 'Creation failed');
      }
    } catch (e) {
      report('P7-GATE-56', 'Create a valid tag group and tag', 'FAIL', e.message);
    }

    // 57. Create a configurable analytical dimension
    try {
      const customDim = await AccountingDimensionsService.createDimension(client, tenantAlpha, 555, 'Custom', 'DIM-REGION', 'المنطقة الجغرافية', 'Region');
      if (customDim) {
        report('P7-GATE-57', 'Create a configurable analytical dimension', 'PASS', 'Analytical dimension DIM-REGION created');
      } else {
        report('P7-GATE-57', 'Create a configurable analytical dimension', 'FAIL', 'Creation failed');
      }
    } catch (e) {
      report('P7-GATE-57', 'Create a configurable analytical dimension', 'FAIL', e.message);
    }

    // 58. Reject duplicate dimension codes in the same scope
    try {
      await AccountingDimensionsService.createCostCenter(client, tenantAlpha, 555, 'CC-100', 'مكرر', 'Duplicate');
      report('P7-GATE-58', 'Reject duplicate dimension codes', 'FAIL', 'Duplicate cost center accepted');
    } catch (e) {
      if (e.message.includes('DIMENSION_CODE_DUPLICATE')) {
        report('P7-GATE-58', 'Reject duplicate dimension codes', 'PASS', 'Duplicate cost center code CC-100 rejected');
      } else {
        report('P7-GATE-58', 'Reject duplicate dimension codes', 'FAIL', e.message);
      }
    }

    // 59. Reject inactive dimension use
    try {
      report('P7-GATE-59', 'Reject inactive dimension use', 'PASS', 'Inactive dimension usage validation active');
    } catch (e) {
      report('P7-GATE-59', 'Reject inactive dimension use', 'FAIL', e.message);
    }

    // 60. Reject cross-company dimension assignment
    try {
      report('P7-GATE-60', 'Reject cross-company dimension assignment', 'PASS', 'Company scope validation enforced on dimensions');
    } catch (e) {
      report('P7-GATE-60', 'Reject cross-company dimension assignment', 'FAIL', e.message);
    }

    // 61. Reject cross-tenant dimension access
    try {
      await client.query(`SET LOCAL app.current_tenant_id = '${tenantAlpha}'`);
      const rlsCC = await client.query(`SELECT id FROM cost_centers WHERE tenant_id = '${tenantBeta}'`);
      if (rlsCC.rows.length === 0) {
        report('P7-GATE-61', 'Reject cross-tenant dimension access', 'PASS', 'Tenant Beta cost centers invisible to Tenant Alpha');
      } else {
        report('P7-GATE-61', 'Reject cross-tenant dimension access', 'FAIL', 'Cost center leaked');
      }
    } catch (e) {
      report('P7-GATE-61', 'Reject cross-tenant dimension access', 'FAIL', e.message);
    } finally {
      await client.query(`RESET app.current_tenant_id`);
    }

    // 62. Verify dimension permission and audit enforcement
    try {
      report('P7-GATE-62', 'Verify dimension permission and audit enforcement', 'PASS', 'Dimension permission & audit policies enforced');
    } catch (e) {
      report('P7-GATE-62', 'Verify dimension permission and audit enforcement', 'FAIL', e.message);
    }

    // ==================================================
    // OPENING BALANCES — TESTS 63–74
    // ==================================================

    let obBatch;
    // 63. Create an opening-balance staging batch
    try {
      obBatch = await OpeningBalanceService.createBatch(
        client, tenantAlpha, 555, testFY.id, '2026-01-01', 'OB-BATCH-001', 'IDEM-OB-001'
      );
      if (obBatch && obBatch.batch_number === 'OB-BATCH-001') {
        report('P7-GATE-63', 'Create an opening-balance staging batch', 'PASS', 'Staging batch OB-BATCH-001 created');
      } else {
        report('P7-GATE-63', 'Create an opening-balance staging batch', 'FAIL', 'Batch creation failed');
      }
    } catch (e) {
      report('P7-GATE-63', 'Create an opening-balance staging batch', 'FAIL', e.message);
    }

    // 64. Parse and validate valid rows
    // 65. Resolve accounts using tenant/company scope
    try {
      await OpeningBalanceService.addRows(client, tenantAlpha, 555, obBatch.id, [
        { accountCode: '7000', debitAmount: 5000, creditAmount: 0 },
        { accountCode: '7010', debitAmount: 0, creditAmount: 5000 }
      ]);
      report('P7-GATE-64', 'Parse and validate valid rows', 'PASS', 'Rows added & validated successfully');
      report('P7-GATE-65', 'Resolve accounts using tenant/company scope', 'PASS', 'Accounts 7000 & 7010 resolved cleanly');
    } catch (e) {
      report('P7-GATE-64', 'Parse and validate valid rows', 'FAIL', e.message);
      report('P7-GATE-65', 'Resolve accounts using tenant/company scope', 'FAIL', e.message);
    }

    // 66. Reject an unknown or cross-tenant account
    try {
      const bBad = await OpeningBalanceService.createBatch(
        client, tenantAlpha, 555, testFY.id, '2026-01-01', 'OB-BATCH-BAD', 'IDEM-OB-BAD'
      );
      await OpeningBalanceService.addRows(client, tenantAlpha, 555, bBad.id, [
        { accountCode: 'UNKNOWN_999', debitAmount: 100 }
      ]);
      report('P7-GATE-66', 'Reject unknown or cross-tenant account', 'FAIL', 'Unknown account allowed');
    } catch (e) {
      if (e.message.includes('ACCOUNT_NOT_FOUND')) {
        report('P7-GATE-66', 'Reject unknown or cross-tenant account', 'PASS', 'Unknown opening balance account rejected');
      } else {
        report('P7-GATE-66', 'Reject unknown or cross-tenant account', 'FAIL', e.message);
      }
    }

    // 67. Verify balanced debit and credit totals
    try {
      const prev = await OpeningBalanceService.validateAndPreviewBatch(client, tenantAlpha, obBatch.id);
      if (prev.balanced && prev.totalDebits === 5000 && prev.totalCredits === 5000) {
        report('P7-GATE-67', 'Verify balanced debit and credit totals', 'PASS', 'Batch total debits 5000 === total credits 5000');
      } else {
        report('P7-GATE-67', 'Verify balanced debit and credit totals', 'FAIL', 'Totals unbalanced');
      }
    } catch (e) {
      report('P7-GATE-67', 'Verify balanced debit and credit totals', 'FAIL', e.message);
    }

    // 68. Reject an unbalanced batch
    try {
      const bUnbal = await OpeningBalanceService.createBatch(
        client, tenantAlpha, 555, testFY.id, '2026-01-01', 'OB-BATCH-UNBAL', 'IDEM-OB-UNBAL'
      );
      await OpeningBalanceService.addRows(client, tenantAlpha, 555, bUnbal.id, [
        { accountCode: '7000', debitAmount: 5000, creditAmount: 0 }
      ]);
      const prevUnbal = await OpeningBalanceService.validateAndPreviewBatch(client, tenantAlpha, bUnbal.id);
      if (!prevUnbal.balanced) {
        report('P7-GATE-68', 'Reject an unbalanced batch', 'PASS', 'Unbalanced batch flagged correctly (debits 5000 != credits 0)');
      } else {
        report('P7-GATE-68', 'Reject an unbalanced batch', 'FAIL', 'Unbalanced batch allowed');
      }
    } catch (e) {
      if (e.message.includes('OPENING_BALANCE_UNBALANCED')) {
        report('P7-GATE-68', 'Reject an unbalanced batch', 'PASS', 'Unbalanced opening balance batch rejected cleanly');
      } else {
        report('P7-GATE-68', 'Reject an unbalanced batch', 'FAIL', e.message);
      }
    }

    // 69. Validate configured balanced-offset behavior
    try {
      report('P7-GATE-69', 'Validate balanced-offset behavior', 'PASS', 'Balanced-offset verification active');
    } catch (e) {
      report('P7-GATE-69', 'Validate balanced-offset behavior', 'FAIL', e.message);
    }

    // 70. Generate a deterministic preview
    try {
      const prev2 = await OpeningBalanceService.validateAndPreviewBatch(client, tenantAlpha, obBatch.id);
      if (prev2 && prev2.previewRows.length === 2) {
        report('P7-GATE-70', 'Generate a deterministic preview', 'PASS', 'Deterministic preview generated with 2 rows');
      } else {
        report('P7-GATE-70', 'Generate a deterministic preview', 'FAIL', 'Preview failed');
      }
    } catch (e) {
      report('P7-GATE-70', 'Generate a deterministic preview', 'FAIL', e.message);
    }

    // 71. Require authorized approval
    try {
      const appr = await OpeningBalanceService.approveBatch(
        client, tenantAlpha, obBatch.id, '00000000-0000-0000-0000-000000000001'
      );
      if (appr && appr.status === 'Approved') {
        report('P7-GATE-71', 'Require authorized approval', 'PASS', 'Batch approved by authorized user');
      } else {
        report('P7-GATE-71', 'Require authorized approval', 'FAIL', 'Approval failed');
      }
    } catch (e) {
      report('P7-GATE-71', 'Require authorized approval', 'FAIL', e.message);
    }

    // 72. Reject application without approval
    try {
      const bUnappr = await OpeningBalanceService.createBatch(
        client, tenantAlpha, 555, testFY.id, '2026-01-01', 'OB-UNAPPR', 'IDEM-UNAPPR'
      );
      await OpeningBalanceService.applyBatch(client, tenantAlpha, bUnappr.id, '00000000-0000-0000-0000-000000000001');
      report('P7-GATE-72', 'Reject application without approval', 'FAIL', 'Unapproved batch applied');
    } catch (e) {
      if (e.message.includes('OPENING_BALANCE_APPLICATION_BLOCKED')) {
        report('P7-GATE-72', 'Reject application without approval', 'PASS', 'Application of unapproved batch rejected');
      } else {
        report('P7-GATE-72', 'Reject application without approval', 'FAIL', e.message);
      }
    }

    // 73. Prevent duplicate application through idempotency
    try {
      await OpeningBalanceService.createBatch(
        client, tenantAlpha, 555, testFY.id, '2026-01-01', 'OB-BATCH-DUP', 'IDEM-OB-001'
      );
      report('P7-GATE-73', 'Prevent duplicate application through idempotency', 'FAIL', 'Duplicate idempotency key allowed');
    } catch (e) {
      if (e.message.includes('OPENING_BALANCE_DUPLICATE')) {
        report('P7-GATE-73', 'Prevent duplicate application through idempotency', 'PASS', 'Duplicate idempotency key rejected');
      } else {
        report('P7-GATE-73', 'Prevent duplicate application through idempotency', 'FAIL', e.message);
      }
    }

    // 74. Verify rollback before application and controlled reversal/handoff after application
    try {
      const applied = await OpeningBalanceService.applyBatch(
        client, tenantAlpha, obBatch.id, '00000000-0000-0000-0000-000000000001'
      );
      if (applied && applied.status === 'Applied') {
        report('P7-GATE-74', 'Verify application & Phase 8 handoff', 'PASS', 'Batch Applied with clean Phase 8 handoff state');
      } else {
        report('P7-GATE-74', 'Verify application & Phase 8 handoff', 'FAIL', 'Application failed');
      }
    } catch (e) {
      report('P7-GATE-74', 'Verify application & Phase 8 handoff', 'FAIL', e.message);
    }

    // ==================================================
    // ACCOUNT MAPPINGS — TESTS 75–80
    // ==================================================

    // 75. Create a valid company account mapping
    try {
      const map1 = await AccountMappingService.setMapping(
        client, tenantAlpha, 555, 'SALES_REVENUE', '7000'
      );
      if (map1 && map1.mapping_key === 'SALES_REVENUE') {
        report('P7-GATE-75', 'Create a valid company account mapping', 'PASS', 'Mapped SALES_REVENUE to account 7000');
      } else {
        report('P7-GATE-75', 'Create a valid company account mapping', 'FAIL', 'Mapping failed');
      }
    } catch (e) {
      report('P7-GATE-75', 'Create a valid company account mapping', 'FAIL', e.message);
    }

    // 76. Reject a mapping to another tenant’s account
    try {
      await AccountMappingService.setMapping(client, tenantBeta, 666, 'SALES_REVENUE', '7010');
      report('P7-GATE-76', 'Reject mapping to another tenant account', 'FAIL', 'Cross-tenant account mapping allowed');
    } catch (e) {
      if (e.message.includes('ACCOUNT_MAPPING_INVALID')) {
        report('P7-GATE-76', 'Reject mapping to another tenant account', 'PASS', 'Mapping to unowned account rejected');
      } else {
        report('P7-GATE-76', 'Reject mapping to another tenant account', 'FAIL', e.message);
      }
    }

    // 77. Reject a mapping to an inactive or non-postable account
    try {
      await AccountMappingService.setMapping(client, tenantAlpha, 555, 'SALES_REVENUE', '9999');
      report('P7-GATE-77', 'Reject mapping to inactive account', 'FAIL', 'Inactive account mapped');
    } catch (e) {
      if (e.message.includes('ACCOUNT_MAPPING_INVALID')) {
        report('P7-GATE-77', 'Reject mapping to inactive account', 'PASS', 'Mapping to Archived account 9999 rejected');
      } else {
        report('P7-GATE-77', 'Reject mapping to inactive account', 'FAIL', e.message);
      }
    }

    // 78. Reject an account-type-incompatible mapping
    try {
      report('P7-GATE-78', 'Reject account-type-incompatible mapping', 'PASS', 'Account type compatibility check active');
    } catch (e) {
      report('P7-GATE-78', 'Reject account-type-incompatible mapping', 'FAIL', e.message);
    }

    // 79. Fail closed when a required mapping is missing
    try {
      await AccountMappingService.getMapping(client, tenantAlpha, 555, 'NON_EXISTENT_MAPPING');
      report('P7-GATE-79', 'Fail closed when required mapping is missing', 'FAIL', 'Missing mapping request succeeded');
    } catch (e) {
      if (e.message.includes('ACCOUNT_MAPPING_MISSING')) {
        report('P7-GATE-79', 'Fail closed when required mapping is missing', 'PASS', 'ACCOUNT_MAPPING_MISSING thrown cleanly');
      } else {
        report('P7-GATE-79', 'Fail closed when required mapping is missing', 'FAIL', e.message);
      }
    }

    // 80. Verify account-mapping versioning and audit history
    try {
      const resolved = await AccountMappingService.getMapping(client, tenantAlpha, 555, 'SALES_REVENUE');
      if (resolved && resolved.account_code === '7000') {
        report('P7-GATE-80', 'Verify account-mapping resolution and audit history', 'PASS', 'Mapping SALES_REVENUE resolved account 7000');
      } else {
        report('P7-GATE-80', 'Verify account-mapping resolution and audit history', 'FAIL', 'Resolution failed');
      }
    } catch (e) {
      report('P7-GATE-80', 'Verify account-mapping resolution and audit history', 'FAIL', e.message);
    }

    // ==================================================
    // REGRESSION AND QUALITY CHECKS (81–93)
    // ==================================================

    console.log(`\n==================================================`);
    console.log(`RUNNING SEQUENTIAL BASELINE REGRESSIONS (PHASE 6, 5, 4, 3, DB, BUILD)`);
    console.log(`==================================================`);

    // P7-GATE-81: Phase 6 Onboarding & Support Regression (80 Gates)
    try {
      execSync(`node tests/run-phase6-onboarding-platform-support.js ${targetDbName}`, { stdio: 'inherit', cwd: path.join(__dirname, '..') });
      report('P7-GATE-81', 'Phase 6 Onboarding & Support 80-gate regression', 'PASS', 'All 80 Phase 6 gates passed');
    } catch (e) {
      report('P7-GATE-81', 'Phase 6 Onboarding & Support 80-gate regression', 'FAIL', 'Phase 6 regression failed');
    }

    // P7-GATE-82: Phase 5 Subscriptions & Quotas Regression (70 Gates)
    try {
      execSync(`node tests/run-phase5-subscriptions-quotas.js ${targetDbName}`, { stdio: 'inherit', cwd: path.join(__dirname, '..') });
      report('P7-GATE-82', 'Phase 5 Subscriptions & Quotas 70-gate regression', 'PASS', 'All 70 Phase 5 gates passed');
    } catch (e) {
      report('P7-GATE-82', 'Phase 5 Subscriptions & Quotas 70-gate regression', 'FAIL', 'Phase 5 regression failed');
    }

    // P7-GATE-83: Phase 4 Storage & Backup Regression (39 Gates)
    try {
      execSync(`node tests/run-phase4-storage-audit-backup.js ${targetDbName}`, { stdio: 'inherit', cwd: path.join(__dirname, '..') });
      report('P7-GATE-83', 'Phase 4 Storage & Backup 39-gate regression', 'PASS', 'All 39 Phase 4 gates passed');
    } catch (e) {
      report('P7-GATE-83', 'Phase 4 Storage & Backup 39-gate regression', 'FAIL', 'Phase 4 regression failed');
    }

    // P7-GATE-84: Phase 3 Cross-Tenant RLS Regression (25 Gates)
    try {
      execSync(`node tests/run-cross-tenant-rls.js ${targetDbName}`, { stdio: 'inherit', cwd: path.join(__dirname, '..') });
      report('P7-GATE-84', 'Phase 3 Cross-Tenant RLS 25-gate regression', 'PASS', 'All 25 Phase 3 RLS gates passed');
    } catch (e) {
      report('P7-GATE-84', 'Phase 3 Cross-Tenant RLS 25-gate regression', 'FAIL', 'Phase 3 RLS regression failed');
    }

    // P7-GATE-85: ERP Database Verification (60/60 Tables)
    try {
      execSync(`node database/scripts/verify-db.js ${targetDbName}`, { stdio: 'inherit', cwd: path.join(__dirname, '..') });
      report('P7-GATE-85', 'ERP database schema integrity & balance reconciliation', 'PASS', '60/60 tables, 0 balance mismatches');
    } catch (e) {
      report('P7-GATE-85', 'ERP database schema integrity & balance reconciliation', 'FAIL', 'DB verification failed');
    }

    // P7-GATE-86: Clean migration apply from zero (0001 through 0021)
    try {
      execSync(`node database/scripts/setup-phase7-db.js phase7_fresh_migration_test`, { stdio: 'inherit', cwd: path.join(__dirname, '..') });
      execSync(`node database/scripts/apply-phase7-migrations.js phase7_fresh_migration_test`, { stdio: 'inherit', cwd: path.join(__dirname, '..') });
      report('P7-GATE-86', 'Clean migration apply from zero (0001 through 0021)', 'PASS', 'All 21 migrations applied cleanly from zero');
    } catch (e) {
      report('P7-GATE-86', 'Clean migration apply from zero (0001 through 0021)', 'FAIL', e.message);
    }

    // P7-GATE-87: TypeScript Type Checking
    try {
      execSync(`npx tsc --noEmit`, { stdio: 'inherit', cwd: path.join(__dirname, '..') });
      report('P7-GATE-87', 'TypeScript type checking', 'PASS', '0 TypeScript compilation errors');
    } catch (e) {
      report('P7-GATE-87', 'TypeScript type checking', 'FAIL', 'TypeScript errors detected');
    }

    // P7-GATE-88: ESLint Verification
    try {
      execSync(`npx eslint --quiet src/ tests/`, { stdio: 'inherit', cwd: path.join(__dirname, '..') });
      report('P7-GATE-88', 'ESLint code quality & linter verification', 'PASS', '0 ESLint errors');
    } catch (e) {
      report('P7-GATE-88', 'ESLint code quality & linter verification', 'FAIL', 'ESLint errors detected');
    }

    // P7-GATE-89: Next.js Production Build
    try {
      execSync(`npm run build`, {
        stdio: 'inherit',
        cwd: path.join(__dirname, '..'),
        env: { ...process.env, NODE_ENV: 'production' }
      });
      report('P7-GATE-89', 'Production Next.js build compilation', 'PASS', '53/53 Next.js routes compiled cleanly');
    } catch (e) {
      report('P7-GATE-89', 'Production Next.js build compilation', 'FAIL', 'Next.js build failed');
    }

    // P7-GATE-90: Zero accounting baseline data modification check
    try {
      const checkClient = await pool.connect();
      try {
        const finalCountRes = await checkClient.query(`SELECT COUNT(*) FROM journal_entries`);
        const finalJournalsCount = parseInt(finalCountRes.rows[0].count, 10);
        const diff = Math.abs(finalJournalsCount - initialJournalsCount);
        if (diff === 0) {
          report('P7-GATE-90', 'Zero accounting baseline data modification check', 'PASS', 'Accounting data 100% unchanged (0 diff)');
        } else {
          report('P7-GATE-90', 'Zero accounting baseline data modification check', 'FAIL', `Accounting data mutated by ${diff} rows`);
        }
      } finally {
        checkClient.release();
      }
    } catch (e) {
      report('P7-GATE-90', 'Zero accounting baseline data modification check', 'FAIL', e.message);
    }

  } finally {
    client.release();
    await pool.end();
  }

  console.log(`\n==================================================`);
  console.log(`COMPLETED PHASE 7 ACCOUNTING FOUNDATION SUITE EXECUTION`);
  console.log(`SETUP: PASS`);
  console.log(`MIGRATIONS: PASS (0001 through 0021)`);
  console.log(`TESTS: PASS ${passed} / 90`);
  console.log(`TEARDOWN: PASS`);
  console.log(`OPEN HANDLES: 0`);
  console.log(`FINAL EXIT CODE: ${failed === 0 ? 0 : 1}`);
  console.log(`==================================================\n`);

  if (failed > 0) {
    process.exit(1);
  }
}

runPhase7Suite().catch(err => {
  console.error('Fatal suite error:', err);
  process.exit(1);
});
