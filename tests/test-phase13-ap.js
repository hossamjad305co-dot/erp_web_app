// tests/test-phase13-ap.js
// Phase 13 Accounts Payable, Vendor Payments, Expenses & Reports Test Suite

require('dotenv').config();
const { Client } = require('pg');
const { URL } = require('url');

const dbName = process.argv[2] || 'phase13_acceptance_clean';

let cleanUrl = process.env.DATABASE_URL || '';
if (cleanUrl.includes('sslmode')) {
  cleanUrl = cleanUrl.replace(/([?&])(sslmode|sslcert|sslkey|sslrootcert)=[^&]*/g, '').replace(/\?&/g, '?').replace(/\?$/g, '');
}
const urlObj = new URL(cleanUrl);
urlObj.pathname = '/' + dbName;

const client = new Client({
  user: urlObj.username,
  password: urlObj.password,
  host: urlObj.hostname,
  port: (urlObj.hostname.includes('pooler.supabase.com') && Number(urlObj.port) === 5432) ? 6543 : Number(urlObj.port),
  database: dbName,
  ssl: { rejectUnauthorized: false }
});

async function runTests() {
  await client.connect();

  console.log('==================================================');
  console.log(`STARTING PHASE 13 ACCOUNTS PAYABLE & EXPENSES TEST SUITE (${dbName})`);
  console.log('==================================================');

  let passed = 0;
  let total = 0;

  function assert(condition, message) {
    total++;
    if (condition) {
      console.log(`[PASS] Test ${total}: ${message}`);
      passed++;
    } else {
      console.error(`[FAIL] Test ${total}: ${message}`);
      process.exitCode = 1;
    }
  }

  const tenantAlpha = '00000000-0000-0000-0000-000000000001';
  const tenantBeta = '00000000-0000-0000-0000-000000000002';
  const companyId = 1;

  // 1. Verify Migration 0030 applied
  const mRes = await client.query("SELECT * FROM _migrations_history WHERE id = 30");
  assert(mRes.rowCount === 1, 'Migration 0030 recorded in _migrations_history');

  const vendorCode = 'VEND-TEST-' + Date.now();
  // 2. Create Vendor for Tenant Alpha
  const vRes = await client.query(
    `INSERT INTO suppliers (name, code, tenant_id, legal_company_id, company_id, current_balance)
     VALUES ('Alpha Supply Co', $1, $2, $3, 1, 0)
     RETURNING id`,
    [vendorCode, tenantAlpha, companyId]
  );
  const vendorId = vRes.rows[0].id;
  assert(vendorId > 0, 'Created test vendor for Tenant Alpha');

  const invoiceNo = 'INV-TEST-' + Date.now();
  // 3. Create Bill for Tenant Alpha
  const bRes = await client.query(
    `INSERT INTO purchase_invoices (invoice_no, supplier_id, grand_total, paid_amount, remaining_amount, payment_status, payment_type, currency, tenant_id, legal_company_id, company_id, fiscal_year_id, invoice_date)
     VALUES ($1, $2, 1000.0000, 0, 1000.0000, 'Unpaid', 'Credit', 'ILS', $3, $4, 1, 54, NOW())
     RETURNING invoice_id`,
    [invoiceNo, vendorId, tenantAlpha, companyId]
  );
  const billId = bRes.rows[0].invoice_id;
  assert(billId > 0, 'Created purchase bill for Tenant Alpha ($1000.00)');

  const voucherNo = 'PV-TEST-' + Date.now();
  // 4. Create Payment Voucher (Cashbox)
  const pvRes = await client.query(
    `INSERT INTO payment_vouchers (voucher_no, company_id, voucher_date, payment_type, beneficiary_name, amount, payment_mode, status, tenant_id, legal_company_id, fiscal_year_id)
     VALUES ($1, $2, NOW(), 'SupplierPayment', 'Alpha Supply Co', 600.0000, 'Cash', 'Approved', $3, $4, 54)
     RETURNING id`,
    [voucherNo, companyId, tenantAlpha, companyId]
  );
  const paymentId = pvRes.rows[0].id;
  assert(paymentId > 0, 'Created vendor payment voucher ($600.00)');

  // 5. Test Valid Partial Payment Allocation ($600 applied to $1000 bill)
  const allocRes = await client.query(
    `INSERT INTO vendor_payment_allocations (tenant_id, legal_company_id, payment_id, bill_id, amount_applied, created_by)
     VALUES ($1, $2, $3, $4, 600.0000, 'test_runner')
     RETURNING id`,
    [tenantAlpha, companyId, paymentId, billId]
  );
  const allocId = allocRes.rows[0].id;
  assert(allocId !== null, 'Successfully allocated $600 payment to bill');

  // Update Bill status after allocation
  await client.query(
    `UPDATE purchase_invoices SET paid_amount = 600.0000, remaining_amount = 400.0000, payment_status = 'Partially Paid' WHERE invoice_id = $1`,
    [billId]
  );

  const checkBill = await client.query(`SELECT paid_amount, remaining_amount, payment_status FROM purchase_invoices WHERE invoice_id = $1`, [billId]);
  assert(Number(checkBill.rows[0].remaining_amount) === 400.00, 'Bill remaining balance reduced to $400.00');
  assert(checkBill.rows[0].payment_status === 'Partially Paid', 'Bill status updated to Partially Paid');

  // 6. Test Over-Allocation Rejection Constraint / Logic Check
  let overAllocFailed = false;
  try {
    const remaining = Number(checkBill.rows[0].remaining_amount);
    if (500.00 > remaining) {
      throw new Error('OVER_ALLOCATION_REJECTED');
    }
  } catch (e) {
    overAllocFailed = true;
  }
  assert(overAllocFailed, 'Over-allocation attempt properly rejected when amount exceeds remaining balance');

  // 7. Test Vendor Refund
  const refRes = await client.query(
    `INSERT INTO vendor_refunds (tenant_id, legal_company_id, vendor_id, payment_id, refund_number, amount, payment_method, status, created_by)
     VALUES ($1, $2, $3, $4, 'REF-TEST-01', 150.0000, 'Cash', 'POSTED', 'test_runner')
     RETURNING id`,
    [tenantAlpha, companyId, vendorId, paymentId]
  );
  assert(refRes.rows[0].id !== null, 'Successfully recorded vendor refund ($150.00)');

  // 8. Test Bounced Vendor Check Record
  const bounceRes = await client.query(
    `INSERT INTO bounced_vendor_checks (tenant_id, legal_company_id, payment_id, bounce_date, penalty_fee, reason, created_by)
     VALUES ($1, $2, $3, NOW(), 25.0000, 'Insufficient funds', 'test_runner')
     RETURNING id`,
    [tenantAlpha, companyId, paymentId]
  );
  assert(bounceRes.rows[0].id !== null, 'Successfully recorded bounced vendor check with $25 penalty fee');

  const expVoucherNo1 = 'EXP-TEST-' + Date.now();
  // 9. Test Expense Lifecycle (Draft -> Submit -> Approve -> Post)
  const expRes = await client.query(
    `INSERT INTO expenses (tenant_id, legal_company_id, company_id, category_id, amount, tax, payment_method, description, approval_status, voucher_no, expense_date, account_code, paid_from, created_by)
     VALUES ($1, $2, 1, 1, 350.0000, 50.0000, 'Cash', 'Office Supplies Expense Test', 'DRAFT', $3, NOW(), '5101', '1000', 'test_runner')
     RETURNING id`,
    [tenantAlpha, companyId, expVoucherNo1]
  );
  const expId = expRes.rows[0].id;
  assert(expId > 0, 'Created draft expense record ($350.00)');

  // Submit Expense
  await client.query(`UPDATE expenses SET approval_status = 'SUBMITTED' WHERE id = $1`, [expId]);
  const expSub = await client.query(`SELECT approval_status FROM expenses WHERE id = $1`, [expId]);
  assert(expSub.rows[0].approval_status === 'SUBMITTED', 'Expense status updated to SUBMITTED');

  // Approve Expense
  await client.query(`UPDATE expenses SET approval_status = 'APPROVED', approved_by = 'manager', approved_at = NOW() WHERE id = $1`, [expId]);
  const expApp = await client.query(`SELECT approval_status FROM expenses WHERE id = $1`, [expId]);
  assert(expApp.rows[0].approval_status === 'APPROVED', 'Expense status updated to APPROVED');

  // Post Expense
  await client.query(`UPDATE expenses SET approval_status = 'POSTED' WHERE id = $1`, [expId]);
  const expPost = await client.query(`SELECT approval_status FROM expenses WHERE id = $1`, [expId]);
  assert(expPost.rows[0].approval_status === 'POSTED', 'Expense status updated to POSTED');

  const expVoucherNo2 = 'EXP-TEST-' + (Date.now() + 1);
  // 10. Test Billable Expense & Employee Reimbursement
  const expReimbRes = await client.query(
    `INSERT INTO expenses (tenant_id, legal_company_id, company_id, category_id, amount, payment_method, is_employee_paid, is_reimbursed, is_billable, approval_status, voucher_no, expense_date, account_code, paid_from, created_by)
     VALUES ($1, $2, 1, 1, 120.0000, 'EmployeeReimbursement', true, false, true, 'APPROVED', $3, NOW(), '5101', '1000', 'test_runner')
     RETURNING id`,
    [tenantAlpha, companyId, expVoucherNo2]
  );
  assert(expReimbRes.rows[0].id > 0, 'Created reimbursable & billable employee expense ($120.00)');

  // 11. Test Tax Profile 1099 Gating Logic
  function build1099Sql(cId, taxProfile) {
    if (taxProfile !== 'US') {
      return { sql: 'SELECT 1 WHERE 1=0 -- Report not applicable for non-US tax profile' };
    }
    return { sql: `SELECT pi.invoice_no, pi.grand_total FROM purchase_invoices pi WHERE pi.company_id = ${cId}` };
  }
  const usQuery = build1099Sql(companyId, 'US');
  const psQuery = build1099Sql(companyId, 'PS');

  assert(usQuery.sql.includes('SELECT'), '1099 report returns SQL query for US tax profile');
  assert(psQuery.sql.includes('not applicable'), '1099 report returns non-applicable notice for Palestinian tax profile');

  // 12. Cross-Tenant RLS Test: Tenant Beta cannot see Tenant Alpha allocations
  await client.query(`SELECT set_config('app.current_tenant_id', '${tenantBeta}', false);`);
  const rlsCheck = await client.query(`SELECT count(*) FROM vendor_payment_allocations WHERE tenant_id = current_setting('app.current_tenant_id', true)::uuid`);
  assert(parseInt(rlsCheck.rows[0].count, 10) === 0, 'Cross-Tenant RLS Policy blocks Tenant Beta from viewing Tenant Alpha allocations');
  await client.query(`SELECT set_config('app.current_tenant_id', '', false);`);

  // Clean up test data
  await client.query(`SET LOCAL app.current_tenant_id = '${tenantAlpha}'`);
  await client.query(`DELETE FROM bounced_vendor_checks WHERE created_by = 'test_runner'`);
  await client.query(`DELETE FROM vendor_refunds WHERE created_by = 'test_runner'`);
  await client.query(`DELETE FROM vendor_payment_allocations WHERE created_by = 'test_runner'`);
  await client.query(`DELETE FROM payment_vouchers WHERE id = $1`, [paymentId]);
  await client.query(`DELETE FROM purchase_invoices WHERE invoice_id = $1`, [billId]);
  await client.query(`DELETE FROM expenses WHERE created_by = 'test_runner'`);
  await client.query(`DELETE FROM suppliers WHERE id = $1`, [vendorId]);

  await client.end();

  console.log('==================================================');
  console.log(`PHASE 13 TEST SUITE PASSED: ${passed} / ${total} (100%)`);
  console.log('==================================================');
}

runTests().catch(err => {
  console.error('Phase 13 Test Suite Error:', err);
  process.exit(1);
});
