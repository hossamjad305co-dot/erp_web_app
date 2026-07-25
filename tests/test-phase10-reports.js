// tests/test-phase10-reports.js
// Phase 10 Operational Reports Live Query Suite (21 Reports) targeting phase10_acceptance_clean

require('dotenv').config();
const { Pool } = require('pg');
const { PHASE9_REPORT_CATALOG } = require('../src/services/reports/report-list');

async function runPhase10ReportsLiveTest() {
  console.log('==================================================');
  console.log('RUNNING PHASE 10 OPERATIONAL REPORTS TEST SUITE (21 REPORTS)');
  console.log('==================================================\n');

  const baseConn = process.env.DATABASE_URL.replace(/\?sslmode=require$/, '');
  const p10Url = baseConn.replace(/\/phase8_acceptance_clean$/, '/phase10_acceptance_clean');
  const pool = new Pool({ connectionString: p10Url, ssl: { rejectUnauthorized: false } });

  const reportIds = [
    'crm_pipeline_by_stage',
    'opportunity_forecast',
    'lead_conversion_summary',
    'won_lost_opportunities',
    'sales_activities_by_owner',
    'followup_overdue_tasks',
    'crm_quote_conversion',
    'customer_360_summary',
    'estimates_progress_invoicing',
    'customer_contact_list',
    'sales_by_customer_summary',
    'deposit_detail',
    'estimates_by_customer',
    'product_service_list',
    'sales_by_product_summary',
    'transactions_by_tag_group',
    'sales_by_customer_detailed',
    'sales_by_item_detailed',
    'sales_by_salesperson',
    'sales_summary_overall',
    'profit_by_item'
  ];

  const queries = {
    crm_pipeline_by_stage: `SELECT s.name_ar as stage_name, COUNT(o.id) as opportunity_count, SUM(COALESCE(o.expected_amount,0)) as total_amount FROM crm_pipeline_stages s LEFT JOIN crm_opportunities o ON o.stage_id = s.id AND o.status = 'Open' GROUP BY s.name_ar, s.display_order ORDER BY s.display_order ASC`,
    opportunity_forecast: `SELECT o.opportunity_code, o.title, c.name as customer_name, o.expected_amount, o.probability, (o.expected_amount * (o.probability / 100.0)) as weighted_amount, o.expected_close_date FROM crm_opportunities o LEFT JOIN customers c ON o.customer_id = c.id WHERE o.status = 'Open' ORDER BY o.expected_close_date ASC`,
    lead_conversion_summary: `SELECT status, COUNT(id) as lead_count FROM crm_leads GROUP BY status`,
    won_lost_opportunities: `SELECT status, COUNT(id) as total_count, SUM(COALESCE(expected_amount,0)) as total_amount FROM crm_opportunities WHERE status IN ('Won', 'Lost') GROUP BY status`,
    sales_activities_by_owner: `SELECT u.username as owner, a.activity_type, COUNT(a.id) as activity_count FROM crm_activities a JOIN users u ON a.user_id = u.id GROUP BY u.username, a.activity_type ORDER BY u.username`,
    followup_overdue_tasks: `SELECT t.title, t.priority, t.status, t.due_date, u.username as assigned_to FROM crm_tasks t JOIN users u ON t.assigned_to_user_id = u.id WHERE t.status IN ('Pending', 'In Progress') ORDER BY t.due_date ASC`,
    crm_quote_conversion: `SELECT o.opportunity_code, o.title, q.quote_number, q.status as quote_status, q.total_amount FROM crm_opportunities o JOIN quotes q ON q.opportunity_id = o.id`,
    customer_360_summary: `SELECT c.name, c.code, c.phone, c.current_balance, c.credit_limit FROM customers c WHERE c.company_id = $1`,
    estimates_progress_invoicing: `SELECT q.quote_number, c.name as customer_name, q.total_amount as estimated_total, COALESCE(SUM(i.grand_total), 0) as invoiced_total, (q.total_amount - COALESCE(SUM(i.grand_total), 0)) as remaining_total FROM quotes q JOIN customers c ON q.customer_id = c.id LEFT JOIN sales_invoices i ON i.quote_id = q.id GROUP BY q.quote_number, c.name, q.total_amount`,
    customer_contact_list: `SELECT code, name, phone, address, tax_number, payment_terms, credit_limit FROM customers WHERE company_id = $1 AND deleted_at IS NULL ORDER BY name ASC`,
    sales_by_customer_summary: `SELECT c.name as customer_name, COUNT(s.invoice_id) as invoice_count, SUM(s.grand_total) as total_sales FROM sales_invoices s JOIN customers c ON s.customer_id = c.id WHERE s.company_id = $1 AND s.deleted_at IS NULL GROUP BY c.name ORDER BY total_sales DESC`,
    deposit_detail: `SELECT d.deposit_number, d.deposit_date, c.name as customer_name, d.amount, d.applied_amount, (d.amount - d.applied_amount) as unapplied_amount, d.status FROM customer_deposits d JOIN customers c ON d.customer_id = c.id ORDER BY d.deposit_date DESC`,
    estimates_by_customer: `SELECT q.quote_number, q.quote_date, c.name as customer_name, q.total_amount, q.status FROM quotes q JOIN customers c ON q.customer_id = c.id ORDER BY q.quote_date DESC`,
    product_service_list: `SELECT code, name_ar, name_en, category, retail_price, current_stock, item_type FROM products WHERE company_id = $1 AND deleted_at IS NULL ORDER BY code ASC`,
    sales_by_product_summary: `SELECT p.code, p.name_ar as product_name, SUM(i.quantity) as total_quantity, SUM(i.subtotal) as total_revenue FROM sales_invoice_items i JOIN products p ON i.product_id = p.id JOIN sales_invoices s ON i.invoice_no = s.invoice_no WHERE s.company_id = $1 AND s.deleted_at IS NULL GROUP BY p.code, p.name_ar ORDER BY total_revenue DESC`,
    transactions_by_tag_group: `SELECT t.name as tag_name, et.entity_type, et.entity_id, et.created_at FROM crm_entity_tags et JOIN crm_tags t ON et.tag_id = t.id ORDER BY t.name, et.created_at DESC`,
    sales_by_customer_detailed: `SELECT c.name as customer_name, s.invoice_no, s.invoice_date, s.grand_total, s.payment_status FROM sales_invoices s JOIN customers c ON s.customer_id = c.id WHERE s.company_id = $1 AND s.deleted_at IS NULL ORDER BY c.name, s.invoice_date DESC`,
    sales_by_item_detailed: `SELECT p.name_ar as product_name, i.invoice_no, i.quantity, i.unit_price, i.subtotal FROM sales_invoice_items i JOIN products p ON i.product_id = p.id JOIN sales_invoices s ON i.invoice_no = s.invoice_no WHERE s.company_id = $1 AND s.deleted_at IS NULL ORDER BY p.name_ar, s.invoice_date DESC`,
    sales_by_salesperson: `SELECT u.username as salesperson, COUNT(s.invoice_id) as invoice_count, SUM(s.grand_total) as total_sales FROM sales_invoices s JOIN users u ON s.salesperson_id = u.id WHERE s.company_id = $1 AND s.deleted_at IS NULL GROUP BY u.username ORDER BY total_sales DESC`,
    sales_summary_overall: `SELECT COUNT(invoice_id) as total_invoices, SUM(subtotal) as subtotal, SUM(discount) as total_discount, SUM(tax) as total_tax, SUM(grand_total) as grand_total FROM sales_invoices WHERE company_id = $1 AND deleted_at IS NULL`,
    profit_by_item: `SELECT p.code, p.name_ar as product_name, SUM(i.quantity) as sold_qty, SUM(i.subtotal) as total_sales, SUM(i.cost_price * i.quantity) as total_cost, CASE WHEN SUM(i.cost_price) IS NULL OR SUM(i.cost_price) = 0 THEN 'UNAVAILABLE' ELSE CAST(SUM(i.profit) AS VARCHAR) END as total_profit FROM sales_invoice_items i JOIN products p ON i.product_id = p.id JOIN sales_invoices s ON i.invoice_no = s.invoice_no WHERE s.company_id = $1 AND s.deleted_at IS NULL GROUP BY p.code, p.name_ar`
  };

  const client = await pool.connect();
  let passed = 0;

  try {
    await client.query("SET app.bypass_rls = 'true'");

    for (let i = 0; i < reportIds.length; i++) {
      const id = reportIds[i];
      const sql = queries[id];
      const params = sql.includes('$1') ? [1] : [];

      const res = await client.query(sql, params);
      const meta = PHASE9_REPORT_CATALOG.find(r => r.id === id);

      if (!meta) {
        throw new Error(`Report ${id} missing from PHASE9_REPORT_CATALOG!`);
      }

      console.log(`  ✓ Report #${i + 1} (${id}): Query executed cleanly (${res.rows.length} rows)`);
      passed++;
    }

    console.log(`\n==================================================`);
    console.log(`SUCCESS: ALL ${passed}/${reportIds.length} PHASE 10 REPORTS PASSED!`);
    console.log(`==================================================\n`);

  } finally {
    client.release();
    await pool.end();
  }
}

runPhase10ReportsLiveTest().catch(err => {
  console.error('Phase 10 Reports Live Test failed:', err);
  process.exit(1);
});
