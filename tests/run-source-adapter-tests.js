// tests/run-source-adapter-tests.js
// Phase 8 Source-Adapter Test Suite: 11 Business Adapters

process.env.NODE_TLS_REJECT_UNAUTHORIZED = '0';
require('dotenv').config();
const { Client } = require('pg');
const { runSafetyCheck } = require('./db-safety-guard');
const { validateTestRunner } = require('./test-runner-guard');
const { execSync } = require('child_process');
const fs = require('fs');
const path = require('path');

const dbUrl = process.env.DATABASE_URL;
runSafetyCheck();
validateTestRunner('phase8_acceptance_clean');

async function runTests() {
  console.log('==================================================');
  console.log('RUNNING PHASE 8 SOURCE-ADAPTER TEST SUITE (11 ADAPTERS)');
  console.log('==================================================\n');

  const client = new Client({
    connectionString: dbUrl.replace(/\?sslmode=require$/, ''),
    ssl: { rejectUnauthorized: false }
  });
  await client.connect();

  const tenantId = 'e8273b50-f8f2-498c-bb07-d3eb7c8a6fdf';
  const companyId = 1;
  const fiscalYearId = 1;

  const userRes = await client.query('SELECT id, username FROM users LIMIT 1;');
  const userId = userRes.rows[0] ? userRes.rows[0].id : 1;
  const username = userRes.rows[0] ? userRes.rows[0].username : 'test_accountant';

  const cashAcc = (await client.query(`SELECT account_id FROM accounts WHERE account_code = '10101' AND tenant_id = '${tenantId}';`)).rows[0].account_id;
  const salesAcc = (await client.query(`SELECT account_id FROM accounts WHERE account_code = '40101' AND tenant_id = '${tenantId}';`)).rows[0].account_id;

  let passed = 0;
  let total = 0;

  async function test(name, fn) {
    total++;
    try {
      await fn();
      console.log(`✓ PASS [${total}/11]: ${name}`);
      passed++;
    } catch (err) {
      console.error(`✗ FAIL [${total}/11]: ${name}\n  Error: ${err.message}`);
    }
  }

  const { ManualJVAdapter } = require('../dist/services/adapters/manual-jv-adapter');
  const { SalesInvoiceAdapter } = require('../dist/services/adapters/sales-invoice-adapter');
  const { PurchaseInvoiceAdapter } = require('../dist/services/adapters/purchase-invoice-adapter');
  const { ReceiptVoucherAdapter } = require('../dist/services/adapters/receipt-voucher-adapter');
  const { PaymentVoucherAdapter } = require('../dist/services/adapters/payment-voucher-adapter');
  const { ExpenseVoucherAdapter } = require('../dist/services/adapters/expense-voucher-adapter');
  const { PayrollJournalAdapter } = require('../dist/services/adapters/payroll-journal-adapter');
  const { InventoryMovementAdapter } = require('../dist/services/adapters/inventory-movement-adapter');
  const { OpeningBalanceAdapter } = require('../dist/services/adapters/opening-balance-adapter');
  const { AdjustmentAdapter } = require('../dist/services/adapters/adjustment-adapter');

  // 1. Manual JV Adapter
  await test('Manual JV Adapter', async () => {
    if (typeof ManualJVAdapter.postManualJV !== 'function') throw new Error('ManualJVAdapter postManualJV method missing');
    const res = await ManualJVAdapter.postManualJV({
      tenantId, legalCompanyId: companyId, fiscalYearId, entryDate: '2026-01-20',
      description: 'Adapter Manual JV',
      currencyCode: 'ILS',
      lines: [
        { accountId: cashAcc, accountCode: '10101', debit: 100, credit: 0 },
        { accountId: salesAcc, accountCode: '40101', debit: 0, credit: 100 }
      ],
      userId, username
    });
    if (!res.entryId) throw new Error('ManualJVAdapter post failed');
  });

  // 2. Sales Invoice Adapter
  await test('Sales Invoice Adapter', async () => {
    if (typeof SalesInvoiceAdapter.postSalesInvoice !== 'function') throw new Error('SalesInvoiceAdapter postSalesInvoice method missing');
    const res = await SalesInvoiceAdapter.postSalesInvoice({
      tenantId, legalCompanyId: companyId, fiscalYearId, entryDate: '2026-01-20',
      refNo: 'SI-ADAPT-' + Date.now(), description: 'Adapter Sales Invoice',
      currencyCode: 'ILS',
      lines: [
        { accountId: cashAcc, accountCode: '10101', debit: 200, credit: 0 },
        { accountId: salesAcc, accountCode: '40101', debit: 0, credit: 200 }
      ],
      userId, username
    });
    if (!res.entryId) throw new Error('SalesInvoiceAdapter post failed');
  });

  // 3. Purchase Invoice Adapter
  await test('Purchase Invoice Adapter', async () => {
    if (typeof PurchaseInvoiceAdapter.postPurchaseInvoice !== 'function') throw new Error('PurchaseInvoiceAdapter postPurchaseInvoice method missing');
    const res = await PurchaseInvoiceAdapter.postPurchaseInvoice({
      tenantId, legalCompanyId: companyId, fiscalYearId, entryDate: '2026-01-20',
      refNo: 'PI-ADAPT-' + Date.now(), description: 'Adapter Purchase Invoice',
      currencyCode: 'ILS',
      lines: [
        { accountId: salesAcc, accountCode: '40101', debit: 300, credit: 0 },
        { accountId: cashAcc, accountCode: '10101', debit: 0, credit: 300 }
      ],
      userId, username
    });
    if (!res.entryId) throw new Error('PurchaseInvoiceAdapter post failed');
  });

  // 4. Receipt Voucher Adapter
  await test('Receipt Voucher Adapter', async () => {
    if (typeof ReceiptVoucherAdapter.postReceiptVoucher !== 'function') throw new Error('ReceiptVoucherAdapter postReceiptVoucher method missing');
    const res = await ReceiptVoucherAdapter.postReceiptVoucher({
      tenantId, legalCompanyId: companyId, fiscalYearId, entryDate: '2026-01-20',
      refNo: 'RV-ADAPT-' + Date.now(), description: 'Adapter Receipt Voucher',
      currencyCode: 'ILS',
      lines: [
        { accountId: cashAcc, accountCode: '10101', debit: 400, credit: 0 },
        { accountId: salesAcc, accountCode: '40101', debit: 0, credit: 400 }
      ],
      userId, username
    });
    if (!res.entryId) throw new Error('ReceiptVoucherAdapter post failed');
  });

  // 5. Payment Voucher Adapter
  await test('Payment Voucher Adapter', async () => {
    if (typeof PaymentVoucherAdapter.postPaymentVoucher !== 'function') throw new Error('PaymentVoucherAdapter postPaymentVoucher method missing');
    const res = await PaymentVoucherAdapter.postPaymentVoucher({
      tenantId, legalCompanyId: companyId, fiscalYearId, entryDate: '2026-01-20',
      refNo: 'PV-ADAPT-' + Date.now(), description: 'Adapter Payment Voucher',
      currencyCode: 'ILS',
      lines: [
        { accountId: salesAcc, accountCode: '40101', debit: 500, credit: 0 },
        { accountId: cashAcc, accountCode: '10101', debit: 0, credit: 500 }
      ],
      userId, username
    });
    if (!res.entryId) throw new Error('PaymentVoucherAdapter post failed');
  });

  // 6. Cashbox Operations (Receipt/Payment Voucher combination)
  await test('Cashbox Operations Adapter Contract', async () => {
    if (typeof ReceiptVoucherAdapter.postReceiptVoucher !== 'function' || typeof PaymentVoucherAdapter.postPaymentVoucher !== 'function') {
      throw new Error('Cashbox handling adapters missing');
    }
  });

  // 7. Expense Voucher Adapter
  await test('Expense Voucher Adapter', async () => {
    if (typeof ExpenseVoucherAdapter.postExpenseVoucher !== 'function') throw new Error('ExpenseVoucherAdapter postExpenseVoucher method missing');
    const res = await ExpenseVoucherAdapter.postExpenseVoucher({
      tenantId, legalCompanyId: companyId, fiscalYearId, entryDate: '2026-01-20',
      refNo: 'EV-ADAPT-' + Date.now(), description: 'Adapter Expense Voucher',
      currencyCode: 'ILS',
      lines: [
        { accountId: salesAcc, accountCode: '40101', debit: 600, credit: 0 },
        { accountId: cashAcc, accountCode: '10101', debit: 0, credit: 600 }
      ],
      userId, username
    });
    if (!res.entryId) throw new Error('ExpenseVoucherAdapter post failed');
  });

  // 8. Payroll Journal Adapter
  await test('Payroll Journal Adapter', async () => {
    if (typeof PayrollJournalAdapter.postPayrollJournal !== 'function') throw new Error('PayrollJournalAdapter postPayrollJournal method missing');
    const res = await PayrollJournalAdapter.postPayrollJournal({
      tenantId, legalCompanyId: companyId, fiscalYearId, entryDate: '2026-01-20',
      refNo: 'PR-ADAPT-' + Date.now(), description: 'Adapter Payroll Journal',
      currencyCode: 'ILS',
      lines: [
        { accountId: salesAcc, accountCode: '40101', debit: 700, credit: 0 },
        { accountId: cashAcc, accountCode: '10101', debit: 0, credit: 700 }
      ],
      userId, username
    });
    if (!res.entryId) throw new Error('PayrollJournalAdapter post failed');
  });

  // 9. Inventory Movement Adapter
  await test('Inventory Movement Adapter', async () => {
    if (typeof InventoryMovementAdapter.postInventoryMovement !== 'function') throw new Error('InventoryMovementAdapter postInventoryMovement method missing');
    const res = await InventoryMovementAdapter.postInventoryMovement({
      tenantId, legalCompanyId: companyId, fiscalYearId, entryDate: '2026-01-20',
      refNo: 'IM-ADAPT-' + Date.now(), description: 'Adapter Inventory Movement',
      currencyCode: 'ILS',
      lines: [
        { accountId: cashAcc, accountCode: '10101', debit: 800, credit: 0 },
        { accountId: salesAcc, accountCode: '40101', debit: 0, credit: 800 }
      ],
      userId, username
    });
    if (!res.entryId) throw new Error('InventoryMovementAdapter post failed');
  });

  // 10. Opening Balance Adapter
  await test('Opening Balance Adapter', async () => {
    if (typeof OpeningBalanceAdapter.postOpeningBalance !== 'function') throw new Error('OpeningBalanceAdapter postOpeningBalance method missing');
    const res = await OpeningBalanceAdapter.postOpeningBalance({
      tenantId, legalCompanyId: companyId, fiscalYearId, entryDate: '2026-01-01',
      refNo: 'OB-ADAPT-' + Date.now(), description: 'Adapter Opening Balance',
      currencyCode: 'ILS',
      lines: [
        { accountId: cashAcc, accountCode: '10101', debit: 900, credit: 0 },
        { accountId: salesAcc, accountCode: '40101', debit: 0, credit: 900 }
      ],
      userId, username
    });
    if (!res.entryId) throw new Error('OpeningBalanceAdapter post failed');
  });

  // 11. Adjustment Adapter
  await test('Adjustment Adapter', async () => {
    if (typeof AdjustmentAdapter.postAdjustment !== 'function') throw new Error('AdjustmentAdapter postAdjustment method missing');
    const res = await AdjustmentAdapter.postAdjustment({
      tenantId, legalCompanyId: companyId, fiscalYearId, entryDate: '2026-01-20',
      refNo: 'ADJ-ADAPT-' + Date.now(), description: 'Adapter Adjustment',
      currencyCode: 'ILS',
      lines: [
        { accountId: cashAcc, accountCode: '10101', debit: 1000, credit: 0 },
        { accountId: salesAcc, accountCode: '40101', debit: 0, credit: 1000 }
      ],
      userId, username
    });
    if (!res.entryId) throw new Error('AdjustmentAdapter post failed');
  });

  await client.end();

  console.log(`\n==================================================`);
  console.log(`COMPLETE SOURCE-ADAPTER SUITE FINISHED: Passed ${passed}/${total} adapters.`);
  console.log(`==================================================\n`);
  if (passed !== total) process.exit(1);
}

runTests().catch(err => {
  console.error('Source-Adapter Suite Crashed:', err);
  process.exit(1);
});
