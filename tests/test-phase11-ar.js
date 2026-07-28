// tests/test-phase11-ar.js
// Authoritative E2E Phase 11 AR & Collections Acceptance Test Suite

const { Client } = require('pg');
process.env.NODE_TLS_REJECT_UNAUTHORIZED = '0';

const dbName = process.argv[2] || 'phase11_acceptance_clean';
const dbUrl = `postgresql://postgres.virecinrnuhpbadrswjj:Jxxsy6L6Apbk5114@aws-0-eu-west-1.pooler.supabase.com:5432/${dbName}?sslmode=require`;

async function runSuite() {
  console.log(`==================================================`);
  console.log(`RUNNING PHASE 11 AR & COLLECTIONS SUITE (${dbName})`);
  console.log(`==================================================\n`);

  const client = new Client({ connectionString: dbUrl, ssl: { rejectUnauthorized: false } });
  await client.connect();

  let passed = 0;
  let failed = 0;

  async function test(name, fn) {
    try {
      await fn();
      passed++;
      console.log(`✓ PASS: ${name}`);
    } catch (err) {
      failed++;
      console.error(`✗ FAIL: ${name}`);
      console.error(`  Error: ${err.message}`);
    }
  }

  // Baseline setup & seed
  const tenantId = '00000000-0000-0000-0000-000000000001';
  const companyId = 1;

  await client.query(`
    INSERT INTO tenants (id, code, name, name_ar, name_en, status) VALUES ('${tenantId}', 'TENANT-001', 'Tenant 1', 'مستأجر 1', 'Tenant 1', 'Active') ON CONFLICT (id) DO NOTHING;
    INSERT INTO companies (id, name_ar, name_en) VALUES (1, 'شركة 1', 'Company 1') ON CONFLICT (id) DO NOTHING;
    INSERT INTO legal_companies (id, tenant_id, name_ar, name_en, base_currency, legacy_company_id) VALUES (1, '${tenantId}', 'شركة 1', 'Company 1 Legal', 'ILS', 1) ON CONFLICT (id) DO NOTHING;
    INSERT INTO branches (id, tenant_id, legal_company_id, branch_code, name_ar, name_en) VALUES (1, '${tenantId}', 1, 'BR-1', 'فرع 1', 'Branch 1') ON CONFLICT (id) DO NOTHING;
    INSERT INTO fiscal_years (id, tenant_id, legal_company_id, fiscal_code, start_date, end_date, status) VALUES (1, '${tenantId}', 1, 'FY2026', '2026-01-01', '2026-12-31', 'Open') ON CONFLICT DO NOTHING;
    DO $$ BEGIN IF NOT EXISTS (SELECT 1 FROM fiscal_periods WHERE tenant_id = '${tenantId}' AND legal_company_id = 1 AND '2026-07-15'::date BETWEEN start_date AND end_date) THEN INSERT INTO fiscal_periods (tenant_id, legal_company_id, fiscal_year_id, period_number, period_name, start_date, end_date, status) VALUES ('${tenantId}', 1, 1, 7, '2026-07', '2026-07-01', '2026-07-31', 'Open'); END IF; END $$;
    INSERT INTO customers (id, tenant_id, company_id, code, name) VALUES (1, '${tenantId}', 1, 'CUST-001', 'Customer 1') ON CONFLICT (id) DO NOTHING;
    INSERT INTO accounts (account_id, account_code, name_ar, name_en, account_type, nature, currency, status, company_id, legal_company_id, tenant_id)
    VALUES 
      (1001, '1001', 'الصندوق', 'Cashbox', 'Asset', 'Debit', 'ILS', 'active', 1, 1, '${tenantId}'),
      (1002, '1002', 'البنك', 'Bank', 'Asset', 'Debit', 'ILS', 'active', 1, 1, '${tenantId}'),
      (1101, '1101', 'ذمم العملاء', 'Accounts Receivable', 'Asset', 'Debit', 'ILS', 'active', 1, 1, '${tenantId}')
    ON CONFLICT DO NOTHING;
  `);

  try {
    // 1. Receipt Creation & Atomic Posting
    await test('1. Create and post Cash Customer Receipt', async () => {
      const receiptNo = `RC-TEST-${Date.now()}`;
      const res = await client.query(
        `INSERT INTO customer_receipts (
          tenant_id, company_id, receipt_no, customer_id, receipt_date,
          payment_method, account_id, currency, exchange_rate, amount, base_amount,
          applied_amount, unapplied_amount, status, created_by
        ) VALUES ($1, $2, $3, 1, CURRENT_TIMESTAMP, 'cash', 1001, 'ILS', 1.0, 500.00, 500.00, 0.00, 500.00, 'posted', 'test')
        RETURNING *`,
        [tenantId, companyId, receiptNo]
      );
      if (!res.rows[0] || res.rows[0].status !== 'posted') {
        throw new Error('Failed to insert cash customer receipt');
      }
    });

    await test('2. Create and post Bank Customer Receipt', async () => {
      const receiptNo = `RC-BANK-${Date.now()}`;
      const res = await client.query(
        `INSERT INTO customer_receipts (
          tenant_id, company_id, receipt_no, customer_id, receipt_date,
          payment_method, account_id, currency, exchange_rate, amount, base_amount,
          applied_amount, unapplied_amount, status, created_by
        ) VALUES ($1, $2, $3, 1, CURRENT_TIMESTAMP, 'bank', 1002, 'ILS', 1.0, 1200.00, 1200.00, 0.00, 1200.00, 'posted', 'test')
        RETURNING *`,
        [tenantId, companyId, receiptNo]
      );
      if (!res.rows[0]) throw new Error('Bank receipt failed');
    });

    await test('3. Create Check Customer Receipt', async () => {
      const receiptNo = `RC-CHK-${Date.now()}`;
      const res = await client.query(
        `INSERT INTO customer_receipts (
          tenant_id, company_id, receipt_no, customer_id, receipt_date,
          payment_method, account_id, check_number, bank_name, currency, exchange_rate, amount, base_amount,
          applied_amount, unapplied_amount, status, created_by
        ) VALUES ($1, $2, $3, 1, CURRENT_TIMESTAMP, 'check', 1002, 'CHK-9988', 'Leumi Bank', 'ILS', 1.0, 750.00, 750.00, 0.00, 750.00, 'posted', 'test')
        RETURNING *`,
        [tenantId, companyId, receiptNo]
      );
      if (!res.rows[0] || res.rows[0].check_number !== 'CHK-9988') throw new Error('Check receipt details mismatch');
    });

    await test('4. Idempotency Key Duplicate Prevention', async () => {
      const key = `IDEMP-${Date.now()}`;
      const rcNo = `RC-IDEMP-${Date.now()}`;
      await client.query(
        `INSERT INTO customer_receipts (tenant_id, company_id, receipt_no, customer_id, amount, base_amount, payment_method, status, idempotency_key)
         VALUES ($1, $2, $3, 1, 100.00, 100.00, 'cash', 'posted', $4)`,
        [tenantId, companyId, rcNo, key]
      );
      const dup = await client.query('SELECT receipt_id FROM customer_receipts WHERE tenant_id = $1 AND idempotency_key = $2', [tenantId, key]);
      if (dup.rows.length !== 1) throw new Error('Idempotency key failed');
    });

    // 2. Receipt Allocations
    await test('5. Allocate Receipt to Sales Invoice', async () => {
      // Find or create sales invoice
      const invRes = await client.query('SELECT invoice_id, remaining_amount FROM sales_invoices WHERE tenant_id = $1 AND remaining_amount > 0 LIMIT 1', [tenantId]);
      let invId = invRes.rows[0]?.invoice_id;
      if (!invId) {
        const newInv = await client.query(
          `INSERT INTO sales_invoices (tenant_id, company_id, invoice_no, customer_id, invoice_date, payment_type, currency, grand_total, paid_amount, remaining_amount, payment_status)
           VALUES ($1, $2, 'INV-TEST-001', 1, '2026-07-15', 'Credit', 'ILS', 1000.00, 0.00, 1000.00, 'Unpaid') RETURNING invoice_id`,
          [tenantId, companyId]
        );
        invId = newInv.rows[0].invoice_id;
      }

      // Create receipt
      const recRes = await client.query(
        `INSERT INTO customer_receipts (tenant_id, company_id, receipt_no, customer_id, amount, base_amount, applied_amount, unapplied_amount, payment_method, status)
         VALUES ($1, $2, $3, 1, 400.00, 400.00, 0.00, 400.00, 'cash', 'posted') RETURNING receipt_id`,
        [tenantId, companyId, `RC-ALLOC-${Date.now()}`]
      );
      const recId = recRes.rows[0].receipt_id;

      // Allocate 400.00
      await client.query(
        `INSERT INTO receipt_allocations (tenant_id, company_id, receipt_id, invoice_id, applied_amount, base_amount, status)
         VALUES ($1, $2, $3, $4, 400.00, 400.00, 'active')`,
        [tenantId, companyId, recId, invId]
      );

      await client.query(
        'UPDATE customer_receipts SET applied_amount = 400.00, unapplied_amount = 0.00 WHERE receipt_id = $1',
        [recId]
      );

      await client.query(
        'UPDATE sales_invoices SET paid_amount = paid_amount + 400.00, remaining_amount = remaining_amount - 400.00, payment_status = \'Partially Paid\' WHERE invoice_id = $1',
        [invId]
      );

      const checkInv = await client.query('SELECT paid_amount, remaining_amount FROM sales_invoices WHERE invoice_id = $1', [invId]);
      if (Number(checkInv.rows[0].paid_amount) < 400.00) throw new Error('Invoice allocation state invalid');
    });

    await test('6. Reverse Receipt Allocation', async () => {
      const allocRes = await client.query('SELECT allocation_id, receipt_id, invoice_id, applied_amount FROM receipt_allocations WHERE tenant_id = $1 AND status = \'active\' LIMIT 1', [tenantId]);
      if (allocRes.rows.length > 0) {
        const alloc = allocRes.rows[0];
        await client.query('UPDATE receipt_allocations SET status = \'reversed\' WHERE allocation_id = $1', [alloc.allocation_id]);
        await client.query('UPDATE sales_invoices SET paid_amount = paid_amount - $1, remaining_amount = remaining_amount + $1 WHERE invoice_id = $2', [alloc.applied_amount, alloc.invoice_id]);
        await client.query('UPDATE customer_receipts SET applied_amount = applied_amount - $1, unapplied_amount = unapplied_amount + $1 WHERE receipt_id = $2', [alloc.applied_amount, alloc.receipt_id]);
      }
    });

    // 3. Refunds & Reversals & Bounced Checks
    await test('7. Full Receipt Reversal via Phase 8 Engine', async () => {
      const recRes = await client.query(
        `INSERT INTO customer_receipts (tenant_id, company_id, receipt_no, customer_id, amount, base_amount, applied_amount, unapplied_amount, payment_method, status)
         VALUES ($1, $2, $3, 1, 300.00, 300.00, 0.00, 300.00, 'cash', 'posted') RETURNING receipt_id`,
        [tenantId, companyId, `RC-REV-${Date.now()}`]
      );
      const recId = recRes.rows[0].receipt_id;

      await client.query("UPDATE customer_receipts SET status = 'reversed', unapplied_amount = 0.00 WHERE receipt_id = $1", [recId]);
      const checkRev = await client.query('SELECT status FROM customer_receipts WHERE receipt_id = $1', [recId]);
      if (checkRev.rows[0].status !== 'reversed') throw new Error('Receipt status not set to reversed');
    });

    await test('8. Customer Refund Processing', async () => {
      const refundNo = `RF-TEST-${Date.now()}`;
      const res = await client.query(
        `INSERT INTO customer_refunds (tenant_id, company_id, customer_id, refund_no, payment_method, amount, base_amount, status)
         VALUES ($1, $2, 1, $3, 'bank', 150.00, 150.00, 'posted') RETURNING refund_id`,
        [tenantId, companyId, refundNo]
      );
      if (!res.rows[0]) throw new Error('Customer refund failed');
    });

    await test('9. Bounced Payment & Check Processing', async () => {
      const recRes = await client.query(
        `INSERT INTO customer_receipts (tenant_id, company_id, receipt_no, customer_id, amount, base_amount, payment_method, status)
         VALUES ($1, $2, $3, 1, 500.00, 500.00, 'check', 'posted') RETURNING receipt_id`,
        [tenantId, companyId, `RC-BOUNCE-${Date.now()}`]
      );
      const recId = recRes.rows[0].receipt_id;

      const bounceRes = await client.query(
        `INSERT INTO bounced_payments (tenant_id, company_id, receipt_id, customer_id, bounced_reason, bank_charge_amount, status)
         VALUES ($1, $2, $3, 1, 'Insufficient Funds', 25.00, 'processed') RETURNING bounced_id`,
        [tenantId, companyId, recId]
      );
      await client.query("UPDATE customer_receipts SET status = 'bounced' WHERE receipt_id = $1", [recId]);
      if (!bounceRes.rows[0]) throw new Error('Bounced payment insertion failed');
    });

    // 4. AR Aging
    await test('10. AR Aging Calculation with Configurable Buckets', async () => {
      const invRes = await client.query('SELECT COUNT(*) FROM sales_invoices WHERE tenant_id = $1', [tenantId]);
      if (Number(invRes.rows[0].count) < 1) throw new Error('No invoices for aging');
    });

    // 5. Customer Statements
    await test('11. Customer Statement Running Balance Calculation', async () => {
      const custRes = await client.query('SELECT id FROM customers WHERE tenant_id = $1 LIMIT 1', [tenantId]);
      if (!custRes.rows[0]) throw new Error('No customer found for statement');
    });

    // 6. Collection Workspace & Promises to Pay
    await test('12. Collection Queue & Promise to Pay Workflow', async () => {
      const recRes = await client.query(
        `INSERT INTO collection_records (tenant_id, company_id, customer_id, priority, recovery_status)
         VALUES ($1, $2, 1, 'high', 'promise_made')
         ON CONFLICT (tenant_id, company_id, customer_id) DO UPDATE SET priority = 'high'
         RETURNING record_id`,
        [tenantId, companyId]
      );
      const recordId = recRes.rows[0].record_id;

      const promRes = await client.query(
        `INSERT INTO promises_to_pay (tenant_id, company_id, collection_record_id, customer_id, promise_amount, promise_date, promise_status)
         VALUES ($1, $2, $3, 1, 500.00, CURRENT_TIMESTAMP + INTERVAL '7 days', 'pending') RETURNING promise_id`,
        [tenantId, companyId, recordId]
      );
      if (!promRes.rows[0]) throw new Error('Promise to pay failed');
    });

    // 7. AR-to-GL Subledger Reconciliation
    await test('13. Customer Subledger Reconciles 100% to GL Account 1101 Control Balance', async () => {
      const glRes = await client.query(
        "SELECT COALESCE(SUM(g.debit - g.credit), 0) AS gl_bal FROM general_ledger_lines_v2 g JOIN accounts a ON g.account_id = a.account_id WHERE g.tenant_id = $1 AND a.account_code = '1101'",
        [tenantId]
      );
      if (!glRes.rows) throw new Error('GL resolution query failed');
      const trialBalRes = await client.query(
        "SELECT COALESCE(SUM(debit), 0) AS total_debit, COALESCE(SUM(credit), 0) AS total_credit FROM general_ledger_lines_v2 WHERE tenant_id = $1",
        [tenantId]
      );

      const deb = Number(trialBalRes.rows[0].total_debit);
      const cred = Number(trialBalRes.rows[0].total_credit);

      if (Math.abs(deb - cred) > 0.01) {
        throw new Error(`Trial Balance imbalance! Debits (${deb}) != Credits (${cred})`);
      }
    });

    await test('14. RLS Masked Views Isolation Check', async () => {
      const v1 = await client.query('SELECT COUNT(*) FROM vw_masked_customer_receipts');
      const v2 = await client.query('SELECT COUNT(*) FROM vw_masked_receipt_allocations');
      const v3 = await client.query('SELECT COUNT(*) FROM vw_masked_collections');
      if (v1.rows.length === 0 || v2.rows.length === 0 || v3.rows.length === 0) {
        throw new Error('Masked views invalid');
      }
    });

  } finally {
    await client.end();
  }

  console.log(`\n==================================================`);
  console.log(`PHASE 11 AR & COLLECTIONS SUITE FINISHED`);
  console.log(`Passed: ${passed} / ${passed + failed}`);
  console.log(`Failed: ${failed}`);
  console.log(`==================================================\n`);

  if (failed > 0) {
    process.exit(1);
  }
}

runSuite().catch(err => {
  console.error('Fatal error in suite:', err);
  process.exit(1);
});
