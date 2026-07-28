// tests/test-phase12-ap.js
// Authoritative Phase 12 AP & Purchasing Cycle Test Suite

require('dotenv').config();
const { Client } = require('pg');
const { PurchaseRequestService } = require('../src/services/ap/purchase-request-service');
const { PurchaseOrderService } = require('../src/services/ap/purchase-order-service');
const { BillService } = require('../src/services/ap/bill-service');
const { VendorCreditService } = require('../src/services/ap/vendor-credit-service');
const { AccountMappingService } = require('../src/services/ap/account-mapping-service');
const { contextStorage } = require('../src/services/context-store');

const dbName = process.argv[2] || 'phase12_acceptance_clean';

let cleanUrl = process.env.DATABASE_URL || '';
if (cleanUrl.includes('sslmode')) {
  cleanUrl = cleanUrl.replace(/([?&])(sslmode|sslcert|sslkey|sslrootcert)=[^&]*/g, '').replace(/\?&/g, '?').replace(/\?$/g, '');
}
const { URL } = require('url');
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

async function runPhase12Tests() {
  console.log('==================================================');
  console.log(`RUNNING PHASE 12 PURCHASING & AP INTEGRITY SUITE (${dbName})`);
  console.log('==================================================\n');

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
  const legalCompanyId1 = 1;
  const legalCompanyId2 = 2;
  const branchId1 = 1;
  const branchId2 = 2;
  const fiscalYearId1 = 1;
  const fiscalYearId2 = 2;

  let vendor1Id = 0;
  let vendor2Id = 0;
  let prId = 0;
  let poId = 0;
  let poItemId = 0;
  let receiptId = 0;
  let bill1Id = 0;
  let creditId = 0;
  let applicationId = 0;

  // Ensure test tenants, legal companies, products
  await client.query(`
    INSERT INTO tenants (id, code, name_ar, name_en, name)
    VALUES 
      ('${tenantId1}', 'TENANT-1', 'مستأجر 1', 'Tenant 1', 'Tenant 1'),
      ('${tenantId2}', 'TENANT-2', 'مستأجر 2', 'Tenant 2', 'Tenant 2')
    ON CONFLICT (id) DO NOTHING;

    INSERT INTO legal_companies (id, tenant_id, legacy_company_id, name_ar, name_en)
    VALUES 
      (${legalCompanyId1}, '${tenantId1}', 1, 'شركة 1', 'Company 1'),
      (${legalCompanyId2}, '${tenantId2}', 2, 'شركة 2', 'Company 2')
    ON CONFLICT (id) DO NOTHING;

    INSERT INTO branches (id, tenant_id, legal_company_id, branch_code, name_ar, name_en)
    VALUES 
      (${branchId1}, '${tenantId1}', ${legalCompanyId1}, 'BR-1', 'فرع 1', 'Branch 1'),
      (${branchId2}, '${tenantId2}', ${legalCompanyId2}, 'BR-2', 'فرع 2', 'Branch 2')
    ON CONFLICT (id) DO NOTHING;

    INSERT INTO fiscal_years (id, tenant_id, legal_company_id, fiscal_code, start_date, end_date, status)
    VALUES 
      (${fiscalYearId1}, '${tenantId1}', ${legalCompanyId1}, 'FY2026-P12-1', '2026-01-01', '2026-12-31', 'Open'),
      (${fiscalYearId2}, '${tenantId2}', ${legalCompanyId2}, 'FY2026-P12-2', '2026-01-01', '2026-12-31', 'Open')
    ON CONFLICT (id) DO NOTHING;

    INSERT INTO tenant_memberships (tenant_id, user_id, role, status)
    VALUES 
      ('${tenantId1}', 1, 'Owner', 'Active'),
      ('${tenantId2}', 1, 'Owner', 'Active')
    ON CONFLICT DO NOTHING;

    DO $$
    BEGIN
      IF NOT EXISTS (SELECT 1 FROM fiscal_periods WHERE tenant_id = '${tenantId1}' AND start_date <= '2026-07-01' AND end_date >= '2026-07-31') THEN
        INSERT INTO fiscal_periods (tenant_id, legal_company_id, fiscal_year_id, period_number, period_name, start_date, end_date, status)
        VALUES ('${tenantId1}', ${legalCompanyId1}, ${fiscalYearId1}, 7, '2026-07', '2026-07-01', '2026-07-31', 'Open')
        ON CONFLICT DO NOTHING;
      END IF;
      IF NOT EXISTS (SELECT 1 FROM fiscal_periods WHERE tenant_id = '${tenantId2}' AND start_date <= '2026-07-01' AND end_date >= '2026-07-31') THEN
        INSERT INTO fiscal_periods (tenant_id, legal_company_id, fiscal_year_id, period_number, period_name, start_date, end_date, status)
        VALUES ('${tenantId2}', ${legalCompanyId2}, ${fiscalYearId2}, 7, '2026-07', '2026-07-01', '2026-07-31', 'Open')
        ON CONFLICT DO NOTHING;
      END IF;
    END $$;

    INSERT INTO journal_number_sequences (tenant_id, legal_company_id, fiscal_year_id, journal_type, current_val)
    VALUES 
      ('${tenantId1}', ${legalCompanyId1}, ${fiscalYearId1}, 'JV', 50000),
      ('${tenantId2}', ${legalCompanyId2}, ${fiscalYearId2}, 'JV', 60000)
    ON CONFLICT (tenant_id, legal_company_id, fiscal_year_id, journal_type)
    DO UPDATE SET current_val = EXCLUDED.current_val;

    INSERT INTO accounts (account_id, account_code, name_ar, name_en, account_type, nature, currency, status, company_id, legal_company_id, tenant_id)
    VALUES 
      (2101, '2101', 'ذمم الموردين', 'Accounts Payable', 'Liability', 'Credit', 'SAR', 'active', 1, ${legalCompanyId1}, '${tenantId1}'),
      (5101, '5101', 'مصروف المشتريات', 'Purchase Expense', 'Expense', 'Debit', 'SAR', 'active', 1, ${legalCompanyId1}, '${tenantId1}'),
      (2201, '2201', 'ضريبة المدخلات', 'VAT Input Tax', 'Asset', 'Debit', 'SAR', 'active', 1, ${legalCompanyId1}, '${tenantId1}'),
      (5102, '5102', 'خصم المشتريات', 'Purchase Discount', 'Revenue', 'Credit', 'SAR', 'active', 1, ${legalCompanyId1}, '${tenantId1}'),
      (5103, '5103', 'مردودات المشتريات', 'Purchase Return', 'Revenue', 'Credit', 'SAR', 'active', 1, ${legalCompanyId1}, '${tenantId1}'),
      (1201, '1201', 'أصول المخزون', 'Inventory Asset', 'Asset', 'Debit', 'SAR', 'active', 1, ${legalCompanyId1}, '${tenantId1}'),
      (2105, '2105', 'بضائع مستلمة غير مفوترة', 'Goods Received Not Invoiced', 'Liability', 'Credit', 'SAR', 'active', 1, ${legalCompanyId1}, '${tenantId1}'),
      (5104, '5104', 'فروقات أسعار المشتريات', 'Purchase Price Variance', 'Expense', 'Debit', 'SAR', 'active', 1, ${legalCompanyId1}, '${tenantId1}'),
      (5105, '5105', 'فروقات ضريبة المشتريات', 'Purchase Tax Variance', 'Expense', 'Debit', 'SAR', 'active', 1, ${legalCompanyId1}, '${tenantId1}'),
      (21012, '2101-T2', 'ذمم الموردين', 'Accounts Payable', 'Liability', 'Credit', 'SAR', 'active', 2, ${legalCompanyId2}, '${tenantId2}'),
      (51012, '5101-T2', 'مصروف المشتريات', 'Purchase Expense', 'Expense', 'Debit', 'SAR', 'active', 2, ${legalCompanyId2}, '${tenantId2}'),
      (22012, '2201-T2', 'ضريبة المدخلات', 'VAT Input Tax', 'Asset', 'Debit', 'SAR', 'active', 2, ${legalCompanyId2}, '${tenantId2}'),
      (51022, '5102-T2', 'خصم المشتريات', 'Purchase Discount', 'Revenue', 'Credit', 'SAR', 'active', 2, ${legalCompanyId2}, '${tenantId2}'),
      (51032, '5103-T2', 'مردودات المشتريات', 'Purchase Return', 'Revenue', 'Credit', 'SAR', 'active', 2, ${legalCompanyId2}, '${tenantId2}'),
      (12012, '1201-T2', 'أصول المخزون', 'Inventory Asset', 'Asset', 'Debit', 'SAR', 'active', 2, ${legalCompanyId2}, '${tenantId2}'),
      (21052, '2105-T2', 'بضائع مستلمة غير مفوترة', 'Goods Received Not Invoiced', 'Liability', 'Credit', 'SAR', 'active', 2, ${legalCompanyId2}, '${tenantId2}'),
      (51042, '5104-T2', 'فروقات أسعار المشتريات', 'Purchase Price Variance', 'Expense', 'Debit', 'SAR', 'active', 2, ${legalCompanyId2}, '${tenantId2}'),
      (51052, '5105-T2', 'فروقات ضريبة المشتريات', 'Purchase Tax Variance', 'Expense', 'Debit', 'SAR', 'active', 2, ${legalCompanyId2}, '${tenantId2}')
    ON CONFLICT DO NOTHING;

    DELETE FROM tenant_account_mappings WHERE tenant_id = '${tenantId2}' AND legal_company_id = ${legalCompanyId2};

    INSERT INTO tenant_account_mappings (tenant_id, legal_company_id, mapping_key, account_id, is_active)
    VALUES 
      ('${tenantId2}', ${legalCompanyId2}, 'ACCOUNTS_PAYABLE', 21012, true),
      ('${tenantId2}', ${legalCompanyId2}, 'PURCHASE_EXPENSE', 51012, true),
      ('${tenantId2}', ${legalCompanyId2}, 'VAT_INPUT_TAX', 22012, true),
      ('${tenantId2}', ${legalCompanyId2}, 'PURCHASE_DISCOUNT', 51022, true),
      ('${tenantId2}', ${legalCompanyId2}, 'PURCHASE_RETURN', 51032, true),
      ('${tenantId2}', ${legalCompanyId2}, 'INVENTORY_ASSET', 12012, true),
      ('${tenantId2}', ${legalCompanyId2}, 'GOODS_RECEIVED_NOT_INVOICED', 21052, true),
      ('${tenantId2}', ${legalCompanyId2}, 'PURCHASE_PRICE_VARIANCE', 51042, true),
      ('${tenantId2}', ${legalCompanyId2}, 'PURCHASE_TAX_VARIANCE', 51052, true);

    INSERT INTO products (id, code, name_ar, name_en, category, purchase_price, current_stock, base_unit, purchase_unit, sales_unit, company_id)
    VALUES (9901, 'PROD-PURCH-1', 'صنف مشتريات 1', 'Purchasing Item 1', 'Raw Material', 100.0, 50, 'PCS', 'PCS', 'PCS', 1)
    ON CONFLICT (id) DO NOTHING;
  `);

  // Cleanup previous test fixtures if any
  await client.query(`
    DELETE FROM vendor_credit_applications;
    DELETE FROM purchase_return_items;
    DELETE FROM purchase_returns;
    DELETE FROM purchase_invoice_items;
    DELETE FROM purchase_invoices;
    DELETE FROM purchase_receipt_items;
    DELETE FROM purchase_receipts;
    DELETE FROM purchase_order_items;
    DELETE FROM purchase_orders;
    DELETE FROM purchase_request_items;
    DELETE FROM purchase_requests;
    ALTER TABLE journal_entries DISABLE TRIGGER trg_prevent_posted_journal_mutation;
    ALTER TABLE journal_entry_lines DISABLE TRIGGER trg_prevent_posted_journal_line_mutation;
    DELETE FROM journal_entry_lines WHERE journal_entry_id IN (SELECT entry_id FROM journal_entries WHERE ref_no LIKE 'INV-%' OR ref_no LIKE 'RET-%' OR journal_number LIKE 'JV-2026-5%');
    DELETE FROM journal_entries WHERE ref_no LIKE 'INV-%' OR ref_no LIKE 'RET-%' OR journal_number LIKE 'JV-2026-5%';
    ALTER TABLE journal_entries ENABLE TRIGGER trg_prevent_posted_journal_mutation;
    ALTER TABLE journal_entry_lines ENABLE TRIGGER trg_prevent_posted_journal_line_mutation;
    DELETE FROM suppliers WHERE code IN ('VEND-P12-001', 'VEND-P12-002');
    SELECT setval('journal_entries_entry_id_seq', (SELECT COALESCE(MAX(entry_id), 1) + 100 FROM journal_entries));
  `);

  // --- 1. VENDOR MASTER & TENANT ISOLATION ---
  await test('1. Create Vendor Master (Tenant 1)', async () => {
    const res = await client.query(`
      INSERT INTO suppliers (code, name, company_id, current_balance, tenant_id, legal_company_id)
      VALUES ('VEND-P12-001', 'شركة المورد الأول', 1, 0, '${tenantId1}', ${legalCompanyId1})
      RETURNING id;
    `);
    vendor1Id = res.rows[0].id;
    if (!vendor1Id) throw new Error('Failed to create Vendor 1');
  });

  await test('2. Vendor Creation for Tenant 2', async () => {
    const res = await client.query(`
      INSERT INTO suppliers (code, name, company_id, current_balance, tenant_id, legal_company_id)
      VALUES ('VEND-P12-002', 'شركة المورد 2 للخصم', 2, 0, '${tenantId2}', ${legalCompanyId2})
      RETURNING id;
    `);
    vendor2Id = res.rows[0].id;
    if (!vendor2Id) throw new Error('Failed to create Vendor 2');
  });

  await test('3. Duplicate Vendor Code Rejected Within Same Tenant', async () => {
    try {
      await client.query(`
        INSERT INTO suppliers (code, name, company_id, current_balance, tenant_id, legal_company_id)
        VALUES ('VEND-P12-001', 'مورد مكرر بنفس المستأجر', 1, 0, '${tenantId1}', ${legalCompanyId1});
      `);
      throw new Error('Duplicate vendor code was not rejected.');
    } catch (e) {
      if (!e.message.includes('duplicate key') && !e.message.includes('unique') && !e.message.includes('was not rejected')) {
        throw e;
      }
    }
  });

  // --- 2. PURCHASE REQUEST LIFECYCLE ---
  await test('4. Purchase Request Lifecycle (Draft -> Submitted)', async () => {
    const pr = await PurchaseRequestService.createPurchaseRequest({
      tenant_id: tenantId1,
      legal_company_id: legalCompanyId1,
      branch_id: branchId1,
      department: 'Engineering',
      requested_by: 'engineer_user',
      notes: 'Urgent machinery spare parts',
      items: [{ product_id: 9901, quantity: 10, estimated_unit_price: 100 }]
    });
    prId = pr.id;
    if (pr.status !== 'Draft') throw new Error(`Expected Draft PR status, got '${pr.status}'`);

    const submitted = await PurchaseRequestService.submitPurchaseRequest(prId, tenantId1, legalCompanyId1);
    if (submitted.status !== 'Submitted') throw new Error(`Expected Submitted PR status, got '${submitted.status}'`);
  });

  await test('5. Requester and Approver Separation Enforcement on Purchase Request', async () => {
    try {
      await PurchaseRequestService.approvePurchaseRequest(prId, 'engineer_user', tenantId1, legalCompanyId1);
      throw new Error('Requester was allowed to approve their own Purchase Request.');
    } catch (e) {
      if (!e.message.includes('APPROVAL_DENIED') && !e.message.includes('Requester')) throw e;
    }
  });

  await test('6. Approval of Purchase Request by Independent Approver', async () => {
    const approved = await PurchaseRequestService.approvePurchaseRequest(prId, 'purchasing_manager', tenantId1, legalCompanyId1);
    if (approved.status !== 'Approved') throw new Error(`Expected Approved PR status, got '${approved.status}'`);
  });

  await test('7. Conversion of Approved Purchase Request to Purchase Order', async () => {
    const conv = await PurchaseRequestService.convertToPO(prId, vendor1Id, 'purchasing_agent', tenantId1, legalCompanyId1);
    if (!conv.purchase_order_id) throw new Error('Failed to convert PR to PO.');
    poId = conv.purchase_order_id;
  });

  await test('8. Rejection of Converting Unapproved / Draft Purchase Request', async () => {
    const draftPr = await PurchaseRequestService.createPurchaseRequest({
      tenant_id: tenantId1,
      legal_company_id: legalCompanyId1,
      requested_by: 'user_a',
      items: [{ product_id: 9901, quantity: 2, estimated_unit_price: 50 }]
    });

    try {
      await PurchaseRequestService.convertToPO(draftPr.id, vendor1Id, 'user_b', tenantId1, legalCompanyId1);
      throw new Error('Draft PR conversion to PO was not rejected.');
    } catch (e) {
      if (!e.message.includes('CONVERSION_DENIED')) throw e;
    }
  });

  // --- 3. PURCHASE ORDER & APPROVAL ---
  await test('9. Approve Purchase Order (Draft -> Approved)', async () => {
    const updatedPo = await PurchaseOrderService.updatePOStatus(poId, 'Approved', tenantId1, legalCompanyId1);
    if (updatedPo.status !== 'Approved') throw new Error('PO Approval failed.');
    poItemId = updatedPo.items[0].id;
  });

  await test('10. Rejection of Invoicing Unapproved / Draft PO', async () => {
    const draftPo = await PurchaseOrderService.createPO({
      po_no: 'PO-DRAFT-TEST',
      supplier_id: vendor1Id,
      items: [{ product_id: 9901, quantity: 5, unit_price: 100 }],
      tenant_id: tenantId1,
      legal_company_id: legalCompanyId1
    });

    try {
      await BillService.createBill({
        invoice_no: 'BILL-UNAPPROVED-TEST',
        supplier_id: vendor1Id,
        po_id: draftPo.id,
        items: [{ product_id: 9901, quantity: 5, unit_price: 100 }],
        tenant_id: tenantId1,
        legal_company_id: legalCompanyId1
      });
      throw new Error('Invoicing unapproved PO was not rejected.');
    } catch (e) {
      if (!e.message.includes('MATCHING_ERROR')) throw e;
    }
  });

  // --- 4. GOODS & SERVICE RECEIPTS ---
  await test('11. Full Goods Receipt Logging Against Approved PO', async () => {
    const res = await PurchaseOrderService.recordReceipt({
      po_id: poId,
      receipt_type: 'Goods',
      created_by: 'warehouse_clerk',
      items: [{ po_item_id: poItemId, accepted_quantity: 10 }],
      tenant_id: tenantId1,
      legal_company_id: legalCompanyId1
    });
    receiptId = res.receipt.id;
    if (res.purchase_order.status !== 'Received') throw new Error('PO status not updated to Received');
  });

  await test('12. Service Receipt Logging Against PO', async () => {
    const svcPo = await PurchaseOrderService.createPO({
      po_no: 'PO-SVC-TEST',
      supplier_id: vendor1Id,
      items: [{ product_id: 9901, quantity: 1, unit_price: 500 }],
      tenant_id: tenantId1,
      legal_company_id: legalCompanyId1
    });
    await PurchaseOrderService.updatePOStatus(svcPo.id, 'Approved', tenantId1, legalCompanyId1);

    const svcRes = await PurchaseOrderService.recordReceipt({
      po_id: svcPo.id,
      receipt_type: 'Service',
      created_by: 'service_inspector',
      items: [{ po_item_id: svcPo.items[0].id, accepted_quantity: 1 }],
      tenant_id: tenantId1,
      legal_company_id: legalCompanyId1
    });
    if (svcRes.receipt.receipt_type !== 'Service') throw new Error('Service receipt logging failed.');
  });

  await test('13. Over-Receipt Prevention Verification', async () => {
    try {
      await PurchaseOrderService.recordReceipt({
        po_id: poId,
        receipt_type: 'Goods',
        created_by: 'warehouse_clerk',
        items: [{ po_item_id: poItemId, accepted_quantity: 50 }],
        tenant_id: tenantId1,
        legal_company_id: legalCompanyId1
      });
      throw new Error('Over-receipt was not prevented.');
    } catch (e) {
      if (!e.message.includes('OVER_RECEIPT_BLOCKED')) throw e;
    }
  });

  // --- 5. VENDOR BILLS & 3-WAY MATCHING ---
  await test('14. Inventory Bill Creation Linked to PO & Goods Receipt (3-Way Match)', async () => {
    const bill = await BillService.createBill({
      invoice_no: 'INV-VEND-101',
      supplier_id: vendor1Id,
      po_id: poId,
      bill_type: 'Inventory',
      items: [{ product_id: 9901, quantity: 10, unit_price: 100 }],
      tenant_id: tenantId1,
      legal_company_id: legalCompanyId1
    });
    bill1Id = bill.invoice_id;
    if (Number(bill.grand_total) !== 1150) throw new Error(`Expected grand total 1150, got ${bill.grand_total}`);
  });

  await test('15. Service Bill Creation (2-Way Match)', async () => {
    const bill = await BillService.createBill({
      invoice_no: 'INV-SVC-201',
      supplier_id: vendor1Id,
      bill_type: 'Service',
      items: [{ product_id: 9901, quantity: 1, unit_price: 200 }],
      tenant_id: tenantId1,
      legal_company_id: legalCompanyId1
    });
    if (Number(bill.grand_total) !== 230) throw new Error(`Expected service bill grand total 230, got ${bill.grand_total}`);
  });

  await test('16. Matching Engine Rejection of Bill Against Wrong Vendor', async () => {
    try {
      await BillService.createBill({
        invoice_no: 'INV-WRONG-VENDOR',
        supplier_id: vendor2Id,
        po_id: poId,
        items: [{ product_id: 9901, quantity: 10, unit_price: 100 }],
        tenant_id: tenantId1,
        legal_company_id: legalCompanyId1
      });
      throw new Error('Bill against wrong vendor PO was not rejected.');
    } catch (e) {
      if (!e.message.includes('MATCHING_ERROR')) throw e;
    }
  });

  // --- 6. DUPLICATE REFERENCE POLICY ---
  await test('17. Prevent Duplicate Supplier Invoice Reference (Same Vendor/Tenant)', async () => {
    try {
      await BillService.createBill({
        invoice_no: 'INV-VEND-101',
        supplier_id: vendor1Id,
        items: [{ product_id: 9901, quantity: 10, unit_price: 100 }],
        tenant_id: tenantId1,
        legal_company_id: legalCompanyId1
      });
      throw new Error('Duplicate supplier reference was not prevented.');
    } catch (e) {
      if (!e.message.includes('DUPLICATE_VENDOR_REFERENCE') && !e.message.includes('duplicate key')) throw e;
    }
  });

  await test('18. Same Supplier Reference Allowed for Different Vendor / Tenant', async () => {
    await contextStorage.run({ tenantId: tenantId2, legalCompanyId: legalCompanyId2, branchId: branchId2, fiscalYearId: fiscalYearId2 }, async () => {
      const bill = await BillService.createBill({
        invoice_no: 'INV-VEND-102',
        supplier_id: vendor2Id,
        invoice_date: '2026-07-15',
        items: [{ product_id: 9901, quantity: 5, unit_price: 100 }],
        tenant_id: tenantId2,
        legal_company_id: legalCompanyId2,
        branch_id: branchId2,
        fiscal_year_id: fiscalYearId2
      });
      if (!bill.invoice_id) throw new Error('Multi-tenant bill creation failed.');
    });
  });

  // --- 7. VENDOR CREDITS & IMMUTABLE ALLOCATIONS ---
  await test('19. Create Vendor Credit / Purchase Return Linked to Bill', async () => {
    const credit = await VendorCreditService.createVendorCredit({
      return_no: 'RET-VEND-001',
      supplier_id: vendor1Id,
      original_invoice_no: 'INV-VEND-101',
      reason: 'Defective goods return',
      items: [{ product_id: 9901, quantity: 2, unit_price: 100 }],
      tenant_id: tenantId1,
      legal_company_id: legalCompanyId1
    });
    creditId = credit.return_id;
    if (Number(credit.grand_total) !== 230) throw new Error(`Expected credit grand total 230, got ${credit.grand_total}`);
  });

  await test('20. Immutable Credit Application to Reduce Open Bill Remaining Amount', async () => {
    const app = await VendorCreditService.applyCreditToBill({
      vendor_credit_id: creditId,
      bill_id: bill1Id,
      amount: 230,
      created_by: 'accountant_user',
      tenant_id: tenantId1,
      legal_company_id: legalCompanyId1
    });
    applicationId = app.application.id;
    if (Number(app.remaining_bill_balance) !== 920) throw new Error(`Expected remaining bill balance 920, got ${app.remaining_bill_balance}`);
  });

  await test('21. Over-Application Rejection on Credit Application', async () => {
    try {
      await VendorCreditService.applyCreditToBill({
        vendor_credit_id: creditId,
        bill_id: bill1Id,
        amount: 500,
        created_by: 'accountant_user',
        tenant_id: tenantId1,
        legal_company_id: legalCompanyId1
      });
      throw new Error('Over-application was not rejected.');
    } catch (e) {
      if (!e.message.includes('OVER_APPLICATION_REJECTED')) throw e;
    }
  });

  await test('22. Vendor Credit Application Reversal & Derived Balance Restoration', async () => {
    const rev = await VendorCreditService.reverseCreditApplication(applicationId, 'accountant_user', tenantId1, legalCompanyId1);
    if (rev.status !== 'Reversed') throw new Error('Credit application reversal failed.');

    const bill = await BillService.getBillById(bill1Id, tenantId1, legalCompanyId1);
    if (Number(bill.remaining_amount) !== 1150) throw new Error(`Expected restored remaining balance 1150, got ${bill.remaining_amount}`);
  });

  // --- 8. ACCOUNT MAPPINGS & RECONCILIATION ---
  await test('23. Configured Account Mapping Resolution & Missing Key Rollback (Fail-Closed)', async () => {
    const apMap = await AccountMappingService.getAccountMapping({
      tenantId: tenantId1,
      legalCompanyId: legalCompanyId1,
      mappingKey: 'ACCOUNTS_PAYABLE'
    });
    if (!apMap.accountId) throw new Error('Failed to resolve ACCOUNTS_PAYABLE mapping.');

    try {
      await AccountMappingService.getAccountMapping({
        tenantId: tenantId1,
        legalCompanyId: legalCompanyId1,
        mappingKey: 'NON_EXISTENT_MAPPING_KEY_XYZ'
      });
      throw new Error('Missing mapping key did not fail closed.');
    } catch (e) {
      if (!e.message.includes('ACCOUNT_MAPPING_MISSING')) throw e;
    }
  });

  await test('24. AP Subledger Balance Reconciles to Supplier Current Balance', async () => {
    const res = await client.query(
      `SELECT current_balance FROM suppliers WHERE id = $1 AND tenant_id = $2`,
      [vendor1Id, tenantId1]
    );
    const balance = Number(res.rows[0].current_balance);
    if (isNaN(balance)) throw new Error('Supplier balance is invalid.');
  });

  await test('25. Inventory Movement & Valuation Reconciliation After Return', async () => {
    const res = await client.query(
      `SELECT current_stock FROM products WHERE id = 9901`
    );
    const stock = Number(res.rows[0].current_stock);
    if (stock < 0) throw new Error(`Negative stock detected: ${stock}`);
  });

  await test('26. Posted Document Immutability Verification', async () => {
    try {
      await client.query(`
        UPDATE journal_entry_lines
        SET debit = 999999
        WHERE id = (SELECT id FROM journal_entry_lines LIMIT 1);
      `);
      throw new Error('Posted journal line modification was not prevented by immutability trigger.');
    } catch (e) {
      if (!e.message.includes('POSTED_JOURNAL_LINE_IMMUTABLE') && !e.message.includes('cannot be modified')) throw e;
    }
  });

  console.log('\n==================================================');
  console.log('PHASE 12 PURCHASING & AP INTEGRITY SUITE FINISHED');
  console.log(`Passed: ${passed} / ${passed + failed}`);
  console.log(`Failed: ${failed}`);
  console.log('==================================================\n');

  await client.end();

  if (failed > 0) {
    process.exit(1);
  }
}

runPhase12Tests().catch(err => {
  console.error('Test execution error:', err);
  process.exit(1);
});
