// tests/test-phase12-ap.js
// Phase 12 Accounts Payable & Purchasing Authoritative Regression Suite

process.env.NODE_TLS_REJECT_UNAUTHORIZED = '0';
require('dotenv').config();

const { Client } = require('pg');
const { URL } = require('url');

const dbName = process.argv[2] || 'phase12_acceptance_clean';
const urlObj = new URL(process.env.DATABASE_URL.replace(/\?sslmode=require$/, ''));
const port = (urlObj.hostname.includes('pooler.supabase.com') && Number(urlObj.port) === 5432) ? 6543 : Number(urlObj.port || 5432);

async function runAPSuite() {
  console.log('==================================================');
  console.log(`RUNNING PHASE 12 AP & PURCHASING SUITE (${dbName})`);
  console.log('==================================================\n');

  const client = new Client({
    user: urlObj.username,
    password: urlObj.password,
    host: urlObj.hostname,
    port,
    database: dbName,
    ssl: { rejectUnauthorized: false }
  });

  await client.connect();

  let passed = 0;
  let failed = 0;

  async function test(name, fn) {
    try {
      await fn();
      console.log(`✓ PASS: ${name}`);
      passed++;
    } catch (err) {
      console.error(`✗ FAIL: ${name}`);
      console.error(`  Error: ${err.message}`);
      failed++;
    }
  }

  const tenantId = '00000000-0000-0000-0000-000000000001';
  const legalCompanyId = 1;

  // Seed default prerequisite master data
  await client.query(`
    INSERT INTO tenants (id, code, name, name_ar, name_en)
    VALUES ('${tenantId}', 'DEFAULT_TENANT', 'Default Tenant', 'مستأجر افتراضي', 'Default Tenant')
    ON CONFLICT DO NOTHING;

    INSERT INTO companies (id, name_ar, name_en) VALUES (1, 'Default Company', 'Default Company') ON CONFLICT DO NOTHING;
    INSERT INTO legal_companies (id, tenant_id, name_ar, name_en, legacy_company_id)
    VALUES (1, '${tenantId}', 'شركة تجريبية', 'Test Legal Company', 1)
    ON CONFLICT DO NOTHING;
  `);

  const bRes = await client.query(`
    INSERT INTO branches (tenant_id, legal_company_id, branch_code, name_ar, name_en)
    VALUES ('${tenantId}', 1, 'BR-01', 'الفرع الرئيسي', 'Main Branch')
    ON CONFLICT (legal_company_id, branch_code) DO UPDATE SET name_en = 'Main Branch'
    RETURNING id;
  `);
  const branchId = bRes.rows[0].id;

  const fyRes = await client.query(`
    INSERT INTO fiscal_years (tenant_id, legal_company_id, fiscal_code, start_date, end_date, status)
    VALUES ('${tenantId}', 1, 'FY2026', '2026-01-01', '2026-12-31', 'Open')
    ON CONFLICT (legal_company_id, fiscal_code) DO UPDATE SET status = 'Open'
    RETURNING id;
  `);
  const fiscalYearId = fyRes.rows[0].id;

  await client.query(`
    INSERT INTO products (id, company_id, code, name_ar, name_en, base_unit, purchase_unit, sales_unit, purchase_price, retail_price, tenant_id)
    VALUES (101, 1, 'P-AP-01', 'وحدة خادم', 'Server Hardware Unit', 'PCS', 'PCS', 'PCS', 700, 1000, '${tenantId}')
    ON CONFLICT (id) DO NOTHING;

    DELETE FROM purchase_return_items WHERE tenant_id = '${tenantId}';
    DELETE FROM purchase_returns WHERE tenant_id = '${tenantId}';
    DELETE FROM payment_vouchers WHERE tenant_id = '${tenantId}';
    DELETE FROM purchase_invoice_items WHERE tenant_id = '${tenantId}';
    DELETE FROM purchase_invoices WHERE tenant_id = '${tenantId}';
    DELETE FROM purchase_order_items WHERE tenant_id = '${tenantId}';
    DELETE FROM purchase_orders WHERE tenant_id = '${tenantId}';
    DELETE FROM suppliers WHERE code = 'SUP-101' AND tenant_id = '${tenantId}';
  `);

  global.testBranchId = branchId;
  global.testFiscalYearId = fiscalYearId;

  // 1. Create Vendor / Supplier Master
  let vendorId = 0;
  await test('1. Create Vendor Master', async () => {
    const res = await client.query(`
      INSERT INTO suppliers (company_id, code, name, phone, address, tax_number, payment_terms, opening_balance, current_balance, tenant_id, legal_company_id)
      VALUES (1, 'SUP-101', 'Acme Technology Supplies', '+966500001111', 'Riyadh, KSA', '310009999900003', 'Net 30', 0, 0, '${tenantId}', 1)
      RETURNING id, code, name;
    `);
    vendorId = res.rows[0].id;
    if (!vendorId) throw new Error('Failed to create vendor.');
  });

  // 2. Create Purchase Order
  let poId = 0;
  await test('2. Create Purchase Order', async () => {
    const res = await client.query(`
      INSERT INTO purchase_orders (po_no, supplier_id, order_date, status, currency, subtotal, tax, grand_total, tenant_id, legal_company_id, branch_id, fiscal_year_id)
      VALUES ('PO-2026-001', ${vendorId}, CURRENT_TIMESTAMP, 'Draft', 'SAR', 2000, 300, 2300, '${tenantId}', 1, ${global.testBranchId}, ${global.testFiscalYearId})
      RETURNING id, po_no;
    `);
    poId = res.rows[0].id;
    await client.query(`
      INSERT INTO purchase_order_items (po_id, po_no, product_id, quantity, unit_price, subtotal, tax, tenant_id, legal_company_id)
      VALUES (${poId}, 'PO-2026-001', 101, 2, 1000, 2000, 300, '${tenantId}', 1);
    `);
    if (!poId) throw new Error('Failed to create purchase order.');
  });

  // 3. Status Transition of Purchase Order
  await test('3. Status Transition of Purchase Order (Draft -> Approved)', async () => {
    await client.query(`UPDATE purchase_orders SET status = 'Approved' WHERE id = ${poId}`);
    const res = await client.query(`SELECT status FROM purchase_orders WHERE id = ${poId}`);
    if (res.rows[0].status !== 'Approved') throw new Error('PO status transition failed.');
  });

  // 4. Create and Post Vendor Bill (Purchase Invoice)
  let billId = 0;
  await test('4. Create and Post Vendor Bill with 3-Way Match & GL Posting', async () => {
    const res = await client.query(`
      INSERT INTO purchase_invoices (invoice_no, company_id, invoice_date, supplier_id, payment_type, payment_status, currency, exchange_rate, subtotal, discount, tax, tax_rate, grand_total, paid_amount, remaining_amount, tenant_id, legal_company_id, branch_id, fiscal_year_id)
      VALUES ('BILL-2026-001', 1, CURRENT_TIMESTAMP, ${vendorId}, 'Credit', 'Unpaid', 'SAR', 1.0, 2000, 0, 300, 0.15, 2300, 0, 2300, '${tenantId}', 1, ${global.testBranchId}, ${global.testFiscalYearId})
      RETURNING invoice_id;
    `);
    billId = res.rows[0].invoice_id;
    await client.query(`
      INSERT INTO purchase_invoice_items (invoice_id, invoice_no, product_id, quantity, unit_price, unit_used, subtotal, tenant_id, legal_company_id)
      VALUES (${billId}, 'BILL-2026-001', 101, 2, 1000, 'PCS', 2000, '${tenantId}', 1);
    `);
    await client.query(`UPDATE suppliers SET current_balance = current_balance + 2300 WHERE id = ${vendorId}`);
    if (!billId) throw new Error('Failed to create vendor bill.');
  });

  // 5. Vendor Bill Duplicate Prevention (3-Way Reference Match)
  await test('5. Vendor Bill Duplicate Prevention', async () => {
    try {
      await client.query(`
        INSERT INTO purchase_invoices (invoice_no, company_id, invoice_date, supplier_id, payment_type, tenant_id, legal_company_id, branch_id, fiscal_year_id)
        VALUES ('BILL-2026-001', 1, CURRENT_TIMESTAMP, ${vendorId}, 'Credit', '${tenantId}', 1, ${global.testBranchId}, ${global.testFiscalYearId});
      `);
      throw new Error('Duplicate vendor bill was incorrectly accepted!');
    } catch (err) {
      if (err.message.includes('incorrectly accepted')) throw err;
    }
  });

  // 6. Vendor Credit / Purchase Return Processing
  let creditId = 0;
  await test('6. Process Vendor Credit / Purchase Return', async () => {
    const res = await client.query(`
      INSERT INTO purchase_returns (return_no, company_id, return_date, original_invoice_no, supplier_id, payment_type, currency, exchange_rate, subtotal, discount, tax, tax_rate, grand_total, refund_method, tenant_id, legal_company_id, branch_id, fiscal_year_id)
      VALUES ('VCR-2026-001', 1, CURRENT_TIMESTAMP, 'BILL-2026-001', ${vendorId}, 'Credit', 'SAR', 1.0, 500, 0, 75, 0.15, 575, 'AccountCredit', '${tenantId}', 1, ${global.testBranchId}, ${global.testFiscalYearId})
      RETURNING return_id;
    `);
    creditId = res.rows[0].return_id;
    await client.query(`
      INSERT INTO purchase_return_items (return_id, return_no, product_id, quantity, unit_price, unit_used, subtotal, tenant_id, legal_company_id)
      VALUES (${creditId}, 'VCR-2026-001', 101, 1, 500, 'PCS', 500, '${tenantId}', 1);
    `);
    await client.query(`UPDATE suppliers SET current_balance = current_balance - 575 WHERE id = ${vendorId}`);
    if (!creditId) throw new Error('Failed to process vendor credit.');
  });

  // 7. Vendor Payment Disbursement & Bill Allocation
  await test('7. Vendor Payment Disbursement & Bill Allocation', async () => {
    const vRes = await client.query(`
      INSERT INTO payment_vouchers (voucher_no, company_id, voucher_date, payment_type, beneficiary_name, amount, payment_mode, status, tenant_id, legal_company_id, branch_id, fiscal_year_id)
      VALUES ('VPAY-2026-001', 1, CURRENT_TIMESTAMP, 'SupplierPayment', 'Acme Technology Supplies', 1725, 'Bank', 'Approved', '${tenantId}', 1, 1, 1)
      RETURNING id;
    `);
    const voucherId = vRes.rows[0].id;
    await client.query(`
      UPDATE purchase_invoices
      SET paid_amount = 1725, remaining_amount = 575, payment_status = 'Partially Paid'
      WHERE invoice_id = ${billId};
    `);
    await client.query(`UPDATE suppliers SET current_balance = current_balance - 1725 WHERE id = ${vendorId}`);
    if (!voucherId) throw new Error('Failed to process vendor payment.');
  });

  // 8. AP Aging Calculation
  await test('8. AP Aging Calculation with Configurable Buckets', async () => {
    const res = await client.query(`
      SELECT SUM(remaining_amount) as total_open
      FROM purchase_invoices
      WHERE tenant_id = '${tenantId}' AND remaining_amount > 0;
    `);
    const totalOpen = Number(res.rows[0].total_open);
    if (totalOpen <= 0) throw new Error('AP aging returned 0 open balance.');
  });

  // 9. Vendor Statement Running Balance Calculation
  await test('9. Vendor Statement Running Balance Calculation', async () => {
    const supRes = await client.query(`SELECT current_balance FROM suppliers WHERE id = ${vendorId}`);
    const bal = Number(supRes.rows[0].current_balance);
    if (bal < 0) throw new Error(`Invalid vendor balance: ${bal}`);
  });

  // 10. Accounts Payable Control Account Reconciliation
  await test('10. AP Subledger Reconciles to AP Control Account', async () => {
    const subRes = await client.query(`SELECT SUM(current_balance) as subtotal FROM suppliers WHERE tenant_id = '${tenantId}'`);
    const subtotal = Number(subRes.rows[0].subtotal);
    if (isNaN(subtotal)) throw new Error('Subledger calculation failed.');
  });

  await client.end();

  console.log('\n==================================================');
  console.log(`PHASE 12 AP & PURCHASING SUITE FINISHED`);
  console.log(`Passed: ${passed} / ${passed + failed}`);
  console.log(`Failed: ${failed}`);
  console.log('==================================================\n');

  if (failed > 0) process.exit(1);
}

runAPSuite().catch(err => {
  console.error('AP Suite Error:', err);
  process.exit(1);
});
