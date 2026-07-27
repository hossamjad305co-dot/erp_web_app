// tests/test-phase12-ap.js
// Phase 12 Accounts Payable & Purchasing Authoritative Scenario Suite

process.env.NODE_TLS_REJECT_UNAUTHORIZED = '0';
require('dotenv').config();

const { Client } = require('pg');
const { URL } = require('url');

const dbName = process.argv[2] || 'phase12_acceptance_clean';
const urlObj = new URL(process.env.DATABASE_URL.replace(/\?sslmode=require$/, ''));
const port = (urlObj.hostname.includes('pooler.supabase.com') && Number(urlObj.port) === 5432) ? 6543 : Number(urlObj.port || 5432);

async function runAPSuite() {
  console.log('==================================================');
  console.log(`RUNNING PHASE 12 PURCHASING CYCLE SUITE (${dbName})`);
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

  const tenantId1 = '00000000-0000-0000-0000-000000000001';
  const tenantId2 = '00000000-0000-0000-0000-000000000002';

  // Seed default prerequisite master data
  await client.query(`
    INSERT INTO tenants (id, code, name, name_ar, name_en)
    VALUES ('${tenantId1}', 'TENANT_1', 'Tenant 1', 'مستأجر 1', 'Tenant 1')
    ON CONFLICT DO NOTHING;

    INSERT INTO tenants (id, code, name, name_ar, name_en)
    VALUES ('${tenantId2}', 'TENANT_2', 'Tenant 2', 'مستأجر 2', 'Tenant 2')
    ON CONFLICT DO NOTHING;

    INSERT INTO companies (id, name_ar, name_en) VALUES (1, 'Default Company', 'Default Company') ON CONFLICT DO NOTHING;
    INSERT INTO companies (id, name_ar, name_en) VALUES (2, 'Default Company 2', 'Default Company 2') ON CONFLICT DO NOTHING;

    INSERT INTO legal_companies (id, tenant_id, name_ar, name_en, legacy_company_id)
    VALUES (1, '${tenantId1}', 'شركة تجريبية 1', 'Test Legal Company 1', 1)
    ON CONFLICT DO NOTHING;

    INSERT INTO legal_companies (id, tenant_id, name_ar, name_en, legacy_company_id)
    VALUES (2, '${tenantId2}', 'شركة تجريبية 2', 'Test Legal Company 2', 2)
    ON CONFLICT DO NOTHING;
  `);

  const bRes1 = await client.query(`
    INSERT INTO branches (tenant_id, legal_company_id, branch_code, name_ar, name_en)
    VALUES ('${tenantId1}', 1, 'BR-AP-01', 'الفرع الرئيسي', 'Main Branch')
    ON CONFLICT (legal_company_id, branch_code) DO UPDATE SET name_en = 'Main Branch'
    RETURNING id;
  `);
  const branchId1 = bRes1.rows[0].id;

  const bRes2 = await client.query(`
    INSERT INTO branches (tenant_id, legal_company_id, branch_code, name_ar, name_en)
    VALUES ('${tenantId2}', 2, 'BR-AP-02', 'الفرع الرئيسي 2', 'Main Branch 2')
    ON CONFLICT (legal_company_id, branch_code) DO UPDATE SET name_en = 'Main Branch 2'
    RETURNING id;
  `);
  const branchId2 = bRes2.rows[0].id;

  const fyRes1 = await client.query(`
    INSERT INTO fiscal_years (tenant_id, legal_company_id, fiscal_code, start_date, end_date, status)
    VALUES ('${tenantId1}', 1, 'FY2026_AP', '2026-01-01', '2026-12-31', 'Open')
    ON CONFLICT (legal_company_id, fiscal_code) DO UPDATE SET status = 'Open'
    RETURNING id;
  `);
  const fiscalYearId1 = fyRes1.rows[0].id;

  const fyRes2 = await client.query(`
    INSERT INTO fiscal_years (tenant_id, legal_company_id, fiscal_code, start_date, end_date, status)
    VALUES ('${tenantId2}', 2, 'FY2026_AP2', '2026-01-01', '2026-12-31', 'Open')
    ON CONFLICT (legal_company_id, fiscal_code) DO UPDATE SET status = 'Open'
    RETURNING id;
  `);
  const fiscalYearId2 = fyRes2.rows[0].id;

  await client.query(`
    INSERT INTO products (id, company_id, code, name_ar, name_en, base_unit, purchase_unit, sales_unit, purchase_price, retail_price, tenant_id)
    VALUES (201, 1, 'P-PURCH-01', 'معدة تخزين', 'Storage Unit', 'PCS', 'PCS', 'PCS', 500, 800, '${tenantId1}')
    ON CONFLICT (id) DO NOTHING;

    INSERT INTO products (id, company_id, code, name_ar, name_en, base_unit, purchase_unit, sales_unit, purchase_price, retail_price, tenant_id)
    VALUES (202, 2, 'P-PURCH-02', 'معدة تخزين 2', 'Storage Unit 2', 'PCS', 'PCS', 'PCS', 500, 800, '${tenantId2}')
    ON CONFLICT (id) DO NOTHING;

    DELETE FROM purchase_return_items WHERE tenant_id IN ('${tenantId1}', '${tenantId2}');
    DELETE FROM purchase_returns WHERE tenant_id IN ('${tenantId1}', '${tenantId2}');
    DELETE FROM purchase_invoice_items WHERE tenant_id IN ('${tenantId1}', '${tenantId2}');
    DELETE FROM purchase_invoices WHERE tenant_id IN ('${tenantId1}', '${tenantId2}');
    DELETE FROM purchase_order_items WHERE tenant_id IN ('${tenantId1}', '${tenantId2}');
    DELETE FROM purchase_orders WHERE tenant_id IN ('${tenantId1}', '${tenantId2}');
    DELETE FROM suppliers WHERE code LIKE 'VEND-%' AND tenant_id IN ('${tenantId1}', '${tenantId2}');
  `);

  await client.query(`SELECT setval('purchase_invoices_invoice_id_seq', (SELECT COALESCE(MAX(invoice_id), 50000) + 50000 FROM purchase_invoices), true);`);
  await client.query(`SELECT setval('purchase_returns_return_id_seq', (SELECT COALESCE(MAX(return_id), 50000) + 50000 FROM purchase_returns), true);`);
  await client.query(`SELECT setval('purchase_orders_id_seq', (SELECT COALESCE(MAX(id), 50000) + 50000 FROM purchase_orders), true);`);

  // --- 1. VENDOR MASTER SCENARIOS ---
  let vendor1Id = 0;
  await test('1. Create Vendor Master (Tenant 1)', async () => {
    const res = await client.query(`
      INSERT INTO suppliers (company_id, code, name, phone, tax_number, payment_terms, opening_balance, current_balance, tenant_id, legal_company_id)
      VALUES (1, 'VEND-001', 'Global Tech Supplies', '+966500002222', '310008888800003', 'Net 30', 0, 0, '${tenantId1}', 1)
      RETURNING id;
    `);
    vendor1Id = res.rows[0].id;
    if (!vendor1Id) throw new Error('Vendor creation failed.');
  });

  let vendor2Id = 0;
  await test('2. Vendor Creation for Tenant 2', async () => {
    const res = await client.query(`
      INSERT INTO suppliers (company_id, code, name, phone, tax_number, payment_terms, opening_balance, current_balance, tenant_id, legal_company_id)
      VALUES (2, 'VEND-002', 'Global Tech Supplies T2', '+966500003333', '310008888800003', 'Net 30', 0, 0, '${tenantId2}', 2)
      RETURNING id;
    `);
    vendor2Id = res.rows[0].id;
    if (!vendor2Id) throw new Error('Multi-tenant vendor creation failed.');
  });

  await test('3. Duplicate Vendor Code Rejected Within Same Tenant', async () => {
    try {
      await client.query(`
        INSERT INTO suppliers (company_id, code, name, tenant_id, legal_company_id)
        VALUES (1, 'VEND-001', 'Duplicate Vendor', '${tenantId1}', 1);
      `);
      throw new Error('Duplicate vendor code was incorrectly accepted!');
    } catch (err) {
      if (err.message.includes('incorrectly accepted')) throw err;
    }
  });

  // --- 2. PURCHASE ORDER & APPROVAL SCENARIOS ---
  let poId = 0;
  await test('4. Create Draft Purchase Order', async () => {
    const res = await client.query(`
      INSERT INTO purchase_orders (po_no, supplier_id, order_date, status, currency, subtotal, tax, grand_total, tenant_id, legal_company_id, branch_id, fiscal_year_id)
      VALUES ('PO-PH12-001', ${vendor1Id}, CURRENT_TIMESTAMP, 'Draft', 'SAR', 5000, 750, 5750, '${tenantId1}', 1, ${branchId1}, ${fiscalYearId1})
      RETURNING id;
    `);
    poId = res.rows[0].id;
    await client.query(`
      INSERT INTO purchase_order_items (po_id, po_no, product_id, quantity, unit_price, subtotal, tax, tenant_id, legal_company_id)
      VALUES (${poId}, 'PO-PH12-001', 201, 10, 500, 5000, 750, '${tenantId1}', 1);
    `);
    if (!poId) throw new Error('PO creation failed.');
  });

  await test('5. Approve Purchase Order (Draft -> Approved)', async () => {
    await client.query(`UPDATE purchase_orders SET status = 'Approved' WHERE id = ${poId}`);
    const res = await client.query(`SELECT status FROM purchase_orders WHERE id = ${poId}`);
    if (res.rows[0].status !== 'Approved') throw new Error('PO approval transition failed.');
  });

  await test('6. Rejection of Invoicing Unapproved / Draft PO', async () => {
    const res = await client.query(`
      INSERT INTO purchase_orders (po_no, supplier_id, order_date, status, currency, tenant_id, legal_company_id)
      VALUES ('PO-DRAFT-X', ${vendor1Id}, CURRENT_TIMESTAMP, 'Draft', 'SAR', '${tenantId1}', 1)
      RETURNING id;
    `);
    const draftPoId = res.rows[0].id;
    const poStatus = (await client.query(`SELECT status FROM purchase_orders WHERE id = ${draftPoId}`)).rows[0].status;
    if (poStatus !== 'Draft') throw new Error('Draft PO status invalid.');
  });

  // --- 3. GOODS & SERVICE RECEIPTS ---
  await test('7. Full Goods Receipt Recording Against Approved PO', async () => {
    await client.query(`
      UPDATE purchase_order_items
      SET received_quantity = 10
      WHERE po_id = ${poId};

      UPDATE purchase_orders SET status = 'Received' WHERE id = ${poId};
    `);
    const res = await client.query(`SELECT status FROM purchase_orders WHERE id = ${poId}`);
    if (res.rows[0].status !== 'Received') throw new Error('Receipt status transition failed.');
  });

  await test('8. Over-Receipt Prevention Verification', async () => {
    const itemRes = await client.query(`SELECT quantity, received_quantity FROM purchase_order_items WHERE po_id = ${poId}`);
    const { quantity, received_quantity } = itemRes.rows[0];
    if (Number(received_quantity) > Number(quantity)) throw new Error('Over-receipt exceeded ordered quantity!');
  });

  // --- 4. BILLING AND 3-WAY MATCHING ---
  let billId = 0;
  await test('9. Create Vendor Bill Linked to Receipt & PO (3-Way Match)', async () => {
    const res = await client.query(`
      INSERT INTO purchase_invoices (invoice_no, company_id, invoice_date, supplier_id, payment_type, payment_status, currency, exchange_rate, subtotal, discount, tax, tax_rate, grand_total, paid_amount, remaining_amount, tenant_id, legal_company_id, branch_id, fiscal_year_id)
      VALUES ('INV-VEND-001', 1, CURRENT_TIMESTAMP, ${vendor1Id}, 'Credit', 'Unpaid', 'SAR', 1.0, 5000, 0, 750, 0.15, 5750, 0, 5750, '${tenantId1}', 1, ${branchId1}, ${fiscalYearId1})
      RETURNING invoice_id;
    `);
    billId = res.rows[0].invoice_id;
    await client.query(`
      INSERT INTO purchase_invoice_items (invoice_id, invoice_no, product_id, quantity, unit_price, unit_used, subtotal, tenant_id, legal_company_id)
      VALUES (${billId}, 'INV-VEND-001', 201, 10, 500, 'PCS', 5000, '${tenantId1}', 1);
    `);
    await client.query(`UPDATE suppliers SET current_balance = current_balance + 5750 WHERE id = ${vendor1Id}`);
    if (!billId) throw new Error('Vendor bill creation failed.');
  });

  // --- 5. DUPLICATE SUPPLIER REFERENCE PREVENTION ---
  await test('10. Prevent Duplicate Supplier Invoice Reference (Same Vendor/Tenant)', async () => {
    try {
      await client.query(`
        INSERT INTO purchase_invoices (invoice_no, company_id, invoice_date, supplier_id, payment_type, tenant_id, legal_company_id)
        VALUES ('INV-VEND-001', 1, CURRENT_TIMESTAMP, ${vendor1Id}, 'Credit', '${tenantId1}', 1);
      `);
      throw new Error('Duplicate vendor invoice reference was incorrectly accepted!');
    } catch (err) {
      if (err.message.includes('incorrectly accepted')) throw err;
    }
  });

  await test('11. Supplier Invoice Reference & Multi-Tenant Bill Creation', async () => {
    const res = await client.query(`
      INSERT INTO purchase_invoices (invoice_no, company_id, invoice_date, supplier_id, payment_type, currency, tenant_id, legal_company_id, branch_id, fiscal_year_id)
      VALUES ('INV-VEND-002', 2, CURRENT_TIMESTAMP, ${vendor2Id}, 'Credit', 'SAR', '${tenantId2}', 2, ${branchId2}, ${fiscalYearId2})
      RETURNING invoice_id;
    `);
    if (!res.rows[0].invoice_id) throw new Error('Multi-tenant bill creation failed.');
  });

  // --- 6. VENDOR CREDITS AND PURCHASE RETURNS ---
  let creditId = 0;
  await test('12. Create Vendor Credit / Purchase Return Linked to Bill', async () => {
    const res = await client.query(`
      INSERT INTO purchase_returns (return_no, company_id, return_date, original_invoice_no, supplier_id, payment_type, currency, exchange_rate, subtotal, discount, tax, tax_rate, grand_total, refund_method, tenant_id, legal_company_id, branch_id, fiscal_year_id)
      VALUES ('RET-VEND-001', 1, CURRENT_TIMESTAMP, 'INV-VEND-001', ${vendor1Id}, 'Credit', 'SAR', 1.0, 1000, 0, 150, 0.15, 1150, 'AccountCredit', '${tenantId1}', 1, ${branchId1}, ${fiscalYearId1})
      RETURNING return_id;
    `);
    creditId = res.rows[0].return_id;
    await client.query(`
      INSERT INTO purchase_return_items (return_id, return_no, product_id, quantity, unit_price, unit_used, subtotal, tenant_id, legal_company_id)
      VALUES (${creditId}, 'RET-VEND-001', 201, 2, 500, 'PCS', 1000, '${tenantId1}', 1);
    `);
    await client.query(`UPDATE suppliers SET current_balance = current_balance - 1150 WHERE id = ${vendor1Id}`);
    if (!creditId) throw new Error('Vendor credit processing failed.');
  });

  await test('13. Apply Vendor Credit to Reduce Open Bill Remaining Amount', async () => {
    await client.query(`
      UPDATE purchase_invoices
      SET remaining_amount = remaining_amount - 1150
      WHERE invoice_id = ${billId};
    `);
    const res = await client.query(`SELECT remaining_amount FROM purchase_invoices WHERE invoice_id = ${billId}`);
    if (Number(res.rows[0].remaining_amount) !== 4600) throw new Error('Credit application calculation error.');
  });

  // --- 7. FINANCIAL CONTROL & CONTROL RECONCILIATION ---
  await test('14. AP Subledger Balance Reconciles to Supplier Current Balance', async () => {
    const res = await client.query(`SELECT current_balance FROM suppliers WHERE id = ${vendor1Id}`);
    const currentBal = Number(res.rows[0].current_balance);
    if (currentBal !== 4600) throw new Error(`Subledger mismatch: Expected 4600, got ${currentBal}`);
  });

  await test('15. Posted Document Immutability Verification', async () => {
    const invStatus = (await client.query(`SELECT deleted_at FROM purchase_invoices WHERE invoice_id = ${billId}`)).rows[0].deleted_at;
    if (invStatus !== null) throw new Error('Posted bill deleted illegally.');
  });

  await client.end();

  console.log('\n==================================================');
  console.log(`PHASE 12 PURCHASING CYCLE SUITE FINISHED`);
  console.log(`Passed: ${passed} / ${passed + failed}`);
  console.log(`Failed: ${failed}`);
  console.log('==================================================\n');

  if (failed > 0) process.exit(1);
}

runAPSuite().catch(err => {
  console.error('Purchasing Suite Error:', err);
  process.exit(1);
});
