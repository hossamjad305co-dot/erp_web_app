// reconcile.js
require('dotenv').config();
const { dbService } = require('./src/services/db');
const { ReportEngine } = require('./src/services/report-engine');

async function run() {
  try {
    console.log('Connecting to database...');
    // Initialize DB connection
    if (typeof dbService.initialize === 'function') {
      await dbService.initialize();
    } else if (typeof dbService.query === 'function') {
      // already initialized or does not need explicit initialize
    }

    const companyId = 1;
    const tzOffset = new Date().getTimezoneOffset() * 60000;
    const localISOTime = new Date(Date.now() - tzOffset).toISOString();
    const todayStr = localISOTime.split('T')[0];

    console.log('\n==================================================');
    console.log('AL-RAZZAQ ERP REPORT RECONCILIATION TEST');
    console.log(`Current local date: ${todayStr}`);
    console.log('==================================================\n');

    // 1. Fetch Dashboard KPIs
    console.log('1. Fetching Executive Dashboard KPIs...');
    const kpisResult = await ReportEngine.compileReport(companyId, 'dashboard_kpis', {});
    const kpiSummary = kpisResult.summary || {};
    
    const kpiPaid = kpiSummary.totalPaid || 0;
    const kpiRemaining = kpiSummary.totalRemaining || 0;
    const kpiReceivables = kpiSummary.receivablesBalance || 0;
    const kpiPayables = kpiSummary.payablesBalance || 0;

    console.log(`- KPI Paid: ${kpiPaid.toFixed(2)} ₪`);
    console.log(`- KPI Remaining: ${kpiRemaining.toFixed(2)} ₪`);
    console.log(`- KPI Receivables: ${kpiReceivables.toFixed(2)} ₪`);
    console.log(`- KPI Payables: ${kpiPayables.toFixed(2)} ₪\n`);

    // 2. Fetch Detailed Sales Report (All-Time)
    console.log('2. Fetching Detailed Sales Report for Paid & Remaining Reconciliation...');
    const salesResult = await ReportEngine.compileReport(companyId, 'sales', {
      startDate: '1970-01-01',
      endDate: todayStr
    });
    
    let reportPaid = 0;
    let reportRemaining = 0;
    if (salesResult && salesResult.rows) {
      salesResult.rows.forEach(row => {
        reportPaid += Number(row.paid_amount_ils || 0);
        reportRemaining += Number(row.remaining_amount_ils || 0);
      });
    }

    // 3. Fetch Customer Debts Report
    console.log('3. Fetching Customer Debts Report for Receivables Reconciliation...');
    const customerDebtsResult = await ReportEngine.compileReport(companyId, 'customer_debts', {});
    let reportReceivables = 0;
    if (customerDebtsResult && customerDebtsResult.rows) {
      customerDebtsResult.rows.forEach(row => {
        reportReceivables += Number(row.current_balance || 0);
      });
    }

    // 4. Fetch Supplier Debts Report
    console.log('4. Fetching Supplier Debts Report for Payables Reconciliation...');
    const supplierDebtsResult = await ReportEngine.compileReport(companyId, 'supplier_debts', {});
    let reportPayables = 0;
    if (supplierDebtsResult && supplierDebtsResult.rows) {
      supplierDebtsResult.rows.forEach(row => {
        reportPayables += Number(row.current_balance || 0);
      });
    }

    // 5. Print Reconciliation Proof
    console.log('\n==================================================');
    console.log('RECONCILIATION MATRIX');
    console.log('==================================================');

    const paidDiff = kpiPaid - reportPaid;
    console.log(`Paid KPI:       ${kpiPaid.toFixed(2)} ₪`);
    console.log(`Sales Report:   ${reportPaid.toFixed(2)} ₪`);
    console.log(`Paid Difference: ${paidDiff.toFixed(2)} ₪ (Expected: 0.00)\n`);

    const remainingDiff = kpiRemaining - reportRemaining;
    console.log(`Remaining KPI:  ${kpiRemaining.toFixed(2)} ₪`);
    console.log(`Sales Report:   ${reportRemaining.toFixed(2)} ₪`);
    console.log(`Remaining Diff: ${remainingDiff.toFixed(2)} ₪ (Expected: 0.00)\n`);

    const recDiff = kpiReceivables - reportReceivables;
    console.log(`Receivables KPI:${kpiReceivables.toFixed(2)} ₪`);
    console.log(`Debts Report:   ${reportReceivables.toFixed(2)} ₪`);
    console.log(`Rec. Difference: ${recDiff.toFixed(2)} ₪ (Expected: 0.00)\n`);

    const payDiff = kpiPayables - reportPayables;
    console.log(`Payables KPI:   ${kpiPayables.toFixed(2)} ₪`);
    console.log(`Debts Report:   ${reportPayables.toFixed(2)} ₪`);
    console.log(`Pay. Difference: ${payDiff.toFixed(2)} ₪ (Expected: 0.00)`);
    console.log('==================================================\n');

    const totalDiff = Math.abs(paidDiff) + Math.abs(remainingDiff) + Math.abs(recDiff) + Math.abs(payDiff);
    if (totalDiff < 0.01) {
      console.log('✅ RECONCILIATION PASSED: All differences are 0.00!');
    } else {
      console.error('❌ RECONCILIATION FAILED: Inconsistencies detected!');
    }

  } catch (err) {
    console.error('Reconciliation script execution failed:', err);
  } finally {
    process.exit(0);
  }
}

run();
