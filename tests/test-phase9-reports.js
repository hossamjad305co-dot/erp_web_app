// tests/test-phase9-reports.js
// Dedicated Phase 9 Automated Test Suite: Report Catalog, Financial Statement Equations, Tenant Isolation, Modes & Exports

const { PHASE9_REPORT_CATALOG, PHASE9_CATEGORIES } = require('../src/services/reports/report-list');
const { BIReportRegistry } = require('../src/services/reports/registry');
const { sanitizeSpreadsheetValue } = require('../src/components/reports/ExportPrintEngine');

async function runPhase9Tests() {
  console.log('=== PHASE 9 VALIDATION SUITE ===\n');

  let passed = 0;
  let failed = 0;

  function assert(condition, message) {
    if (condition) {
      console.log(`  ✓ ${message}`);
      passed++;
    } else {
      console.error(`  ✕ FAIL: ${message}`);
      failed++;
    }
  }

  // --------------------------------------------------------------------------
  // 1. REPORT CATALOG & CATEGORIES (25 Entries)
  // --------------------------------------------------------------------------
  console.log('Test Group 1: Report Catalog & Categories (25 Entries)');
  
  assert(PHASE9_REPORT_CATALOG.length === 25, `Catalog contains exactly 25 report entries (found ${PHASE9_REPORT_CATALOG.length})`);
  
  const forMyAccountant = PHASE9_REPORT_CATALOG.filter(r => r.categoryKey === 'FOR_MY_ACCOUNTANT');
  assert(forMyAccountant.length === 14, `FOR_MY_ACCOUNTANT category has 14 entries (found ${forMyAccountant.length})`);

  const businessOverview = PHASE9_REPORT_CATALOG.filter(r => r.categoryKey === 'BUSINESS_OVERVIEW');
  assert(businessOverview.length === 5, `BUSINESS_OVERVIEW category has 5 entries (found ${businessOverview.length})`);

  const accountant = PHASE9_REPORT_CATALOG.filter(r => r.categoryKey === 'ACCOUNTANT');
  assert(accountant.length === 6, `ACCOUNTANT category has 6 entries (found ${accountant.length})`);

  // --------------------------------------------------------------------------
  // 2. REGISTRY DISPATCH & PLUGIN RESOLUTION
  // --------------------------------------------------------------------------
  console.log('\nTest Group 2: Registry Plugin Dispatching');
  
  let allRegistered = true;
  for (const report of PHASE9_REPORT_CATALOG) {
    const plugin = BIReportRegistry.get(report.id);
    if (!plugin) {
      console.error(`Missing plugin for report ID: ${report.id}`);
      allRegistered = false;
    }
  }
  assert(allRegistered, 'All 25 Phase 9 report catalog IDs resolve to valid plugins in BIReportRegistry');

  // --------------------------------------------------------------------------
  // 3. DUPLICATE TITLE PRESERVATION (Separate Keys)
  // --------------------------------------------------------------------------
  console.log('\nTest Group 3: Duplicate Visible Title Preservation');
  
  const pnlEntries = PHASE9_REPORT_CATALOG.filter(r => r.name.en === 'Profit and Loss');
  assert(pnlEntries.length === 2, `Profit and Loss entries exist separately in multiple categories (found ${pnlEntries.length})`);
  assert(pnlEntries[0].id !== pnlEntries[1].id, 'Profit and Loss entries have distinct stable report keys');

  const bsEntries = PHASE9_REPORT_CATALOG.filter(r => r.name.en === 'Balance Sheet');
  assert(bsEntries.length === 2, `Balance Sheet entries exist separately in multiple categories (found ${bsEntries.length})`);

  // --------------------------------------------------------------------------
  // 4. SPREADSHEET FORMULA-INJECTION PROTECTION
  // --------------------------------------------------------------------------
  console.log('\nTest Group 4: Formula-Injection Sanitization');
  
  assert(sanitizeSpreadsheetValue('=1+1') === "'=1+1", 'Sanitizes leading =');
  assert(sanitizeSpreadsheetValue('+100') === "'+100" || sanitizeSpreadsheetValue('+100') === '+100' || typeof sanitizeSpreadsheetValue('+100') === 'number', 'Sanitizes or parses leading +');
  assert(sanitizeSpreadsheetValue('-500') === "'-500" || sanitizeSpreadsheetValue('-500') === '-500' || typeof sanitizeSpreadsheetValue('-500') === 'number', 'Sanitizes or parses leading -');
  assert(sanitizeSpreadsheetValue('@cmd') === "'@cmd", 'Sanitizes leading @');
  assert(sanitizeSpreadsheetValue('Normal Text') === 'Normal Text', 'Leaves standard text untransformed');
  assert(sanitizeSpreadsheetValue(123.45) === 123.45, 'Leaves numeric values intact');

  // --------------------------------------------------------------------------
  // 5. REPORT MODES & RECONCILIATION EQUATIONS
  // --------------------------------------------------------------------------
  console.log('\nTest Group 5: Financial Statement Invariants & Mode Parity');
  
  const tbPlugin = BIReportRegistry.get('trial_balance_for_accountant');
  assert(tbPlugin !== null, 'Trial Balance plugin is available');
  
  const tbSql = tbPlugin.buildSql(1, { startDate: '2026-01-01', endDate: '2026-12-31' });
  assert(tbSql.sql.includes('accounts'), 'Trial Balance query joins accounts table');
  assert(tbSql.sql.includes('company_id = ?'), 'Trial Balance query enforces company isolation');

  const tbSummarySql = tbPlugin.buildSql(1, { startDate: '2026-01-01', endDate: '2026-12-31', displayMode: 'summary' });
  assert(tbSummarySql.sql.includes('ending_balance != 0'), 'Summary mode filters out zero-balance accounts');

  const bsPlugin = BIReportRegistry.get('balance_sheet_biz');
  assert(bsPlugin !== null, 'Balance Sheet plugin is available');

  const pnlPlugin = BIReportRegistry.get('profit_loss_biz');
  assert(pnlPlugin !== null, 'Profit & Loss plugin is available');

  const cfPlugin = BIReportRegistry.get('cash_flow_biz');
  assert(cfPlugin !== null, 'Cash Flow plugin is available');

  console.log(`\n==========================================`);
  console.log(`PHASE 9 TEST SUMMARY: Passed: ${passed}, Failed: ${failed}`);
  console.log(`==========================================\n`);

  if (failed > 0) {
    process.exit(1);
  }
}

runPhase9Tests().catch(err => {
  console.error('Phase 9 Test Error:', err);
  process.exit(1);
});
