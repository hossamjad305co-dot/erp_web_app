// src/services/reports/plugins/phase11-reports.ts
// Authoritative Phase 11 Report Plugins Implementation

import { ReportPlugin } from '../types';

export const phase11ReportPlugin: ReportPlugin = {
  id: 'phase11_report_plugin',
  version: '1.0.0',
  isTrusted: true,
  category: 'CUSTOMERS',
  nameAr: 'تقارير الذمم والتحصيلات',
  nameEn: 'AR & Collections Reports',
  descriptionAr: 'تقارير الذمم المدينة، الأعمار، الكشوفات، المقبوضات والتحصيلات',
  descriptionEn: 'Accounts Receivable, Aging, Statements, Receipts, and Collections Reports',
  icon: 'Receipt',
  requiredPermissions: ['Reports'],
  supportedFilters: ['startDate', 'endDate', 'customerId'],
  columns: [
    { key: 'customer_code', labelAr: 'كود العميل', labelEn: 'Customer Code', type: 'text' },
    { key: 'customer_name', labelAr: 'اسم العميل', labelEn: 'Customer Name', type: 'text' },
    { key: 'amount', labelAr: 'المبلغ', labelEn: 'Amount', type: 'currency' }
  ],
  defaultSort: { key: 'customer_code', direction: 'ASC' },

  buildSql(companyId: number, filters: Record<string, any>) {
    const reportId = filters.reportId || 'ar_aging_summary_who_owes_you';
    const asOf = filters.asOfDate || filters.endDate || new Date().toISOString().split('T')[0];

    switch (reportId) {
      case 'ar_aging_summary_who_owes_you':
      case 'ar_aging_summary_receivables':
        return {
          sql: `SELECT c.code as customer_code, c.name as customer_name, (COALESCE(c.opening_balance, 0) + COALESCE(inv.total_inv, 0) - COALESCE(rec.total_rec, 0)) as total_debt FROM customers c LEFT JOIN (SELECT customer_id, SUM(grand_total) as total_inv FROM sales_invoices WHERE company_id = $1 AND invoice_date <= $2 AND deleted_at IS NULL GROUP BY customer_id) inv ON c.id = inv.customer_id LEFT JOIN (SELECT customer_id, SUM(amount) as total_rec FROM customer_receipts WHERE company_id = $1 AND receipt_date <= $2 AND status = 'posted' GROUP BY customer_id) rec ON c.id = rec.customer_id WHERE c.company_id = $1 ORDER BY c.name ASC`,
          params: [companyId, asOf]
        };
      case 'collections_report':
        return {
          sql: `SELECT c.name as customer_name, cr.priority, cr.recovery_status, cr.assigned_collector_id FROM collection_records cr JOIN customers c ON cr.customer_id = c.id WHERE cr.company_id = $1`,
          params: [companyId]
        };
      case 'customer_balance_summary_who_owes_you':
      case 'customer_balance_summary_receivables':
      case 'statement_list':
        return {
          sql: `SELECT c.code as customer_code, c.name as customer_name, c.opening_balance, (COALESCE(c.opening_balance, 0) + COALESCE(inv.total_inv, 0) - COALESCE(rec.total_rec, 0)) as current_balance FROM customers c LEFT JOIN (SELECT customer_id, SUM(grand_total) as total_inv FROM sales_invoices WHERE company_id = $1 AND deleted_at IS NULL GROUP BY customer_id) inv ON c.id = inv.customer_id LEFT JOIN (SELECT customer_id, SUM(amount) as total_rec FROM customer_receipts WHERE company_id = $1 AND status = 'posted' GROUP BY customer_id) rec ON c.id = rec.customer_id WHERE c.company_id = $1`,
          params: [companyId]
        };
      case 'invoice_list':
        return {
          sql: `SELECT s.invoice_no, c.name as customer_name, s.invoice_date, s.grand_total, s.remaining_amount, s.payment_status FROM sales_invoices s JOIN customers c ON s.customer_id = c.id WHERE s.company_id = $1 AND s.deleted_at IS NULL ORDER BY s.invoice_date DESC`,
          params: [companyId]
        };
      case 'invoices_and_received_payments':
        return {
          sql: `SELECT s.invoice_no, c.name as customer_name, s.grand_total, COALESCE(r.receipt_no, 'UNALLOCATED') as receipt_no, r.receipt_date, COALESCE(ra.applied_amount, s.paid_amount) as paid_amount, s.remaining_amount FROM sales_invoices s JOIN customers c ON s.customer_id = c.id LEFT JOIN receipt_allocations ra ON ra.invoice_id = s.invoice_id AND ra.status = 'active' LEFT JOIN customer_receipts r ON ra.receipt_id = r.receipt_id WHERE s.company_id = $1 AND s.deleted_at IS NULL`,
          params: [companyId]
        };
      case 'open_invoices':
        return {
          sql: `SELECT s.invoice_no, c.name as customer_name, s.grand_total, s.remaining_amount FROM sales_invoices s JOIN customers c ON s.customer_id = c.id WHERE s.company_id = $1 AND s.remaining_amount > 0 AND s.deleted_at IS NULL`,
          params: [companyId]
        };
      case 'ar_aging_details':
        return {
          sql: `SELECT s.invoice_no, c.name as customer_name, s.invoice_date, s.remaining_amount FROM sales_invoices s JOIN customers c ON s.customer_id = c.id WHERE s.company_id = $1 AND s.invoice_date <= $2 AND s.remaining_amount > 0 AND s.deleted_at IS NULL`,
          params: [companyId, asOf]
        };
      case 'invoice_details':
        return {
          sql: `SELECT s.invoice_no, p.name_ar as item_name, i.quantity, i.unit_price, i.subtotal FROM sales_invoice_items i JOIN sales_invoices s ON i.invoice_no = s.invoice_no JOIN products p ON i.product_id = p.id WHERE s.company_id = $1 AND s.deleted_at IS NULL`,
          params: [companyId]
        };
      case 'quote_details':
        return {
          sql: `SELECT q.quote_number, c.name as customer_name, q.total_amount, q.status FROM quotes q JOIN customers c ON q.customer_id = c.id`,
          params: []
        };
      case 'receivable_summary':
        return {
          sql: `SELECT c.name as customer_name, SUM(s.remaining_amount) as total_receivable FROM sales_invoices s JOIN customers c ON s.customer_id = c.id WHERE s.company_id = $1 AND s.deleted_at IS NULL GROUP BY c.name`,
          params: [companyId]
        };
      case 'receivable_details':
        return {
          sql: `SELECT s.invoice_no, c.name as customer_name, s.invoice_date, s.grand_total, s.paid_amount, s.remaining_amount FROM sales_invoices s JOIN customers c ON s.customer_id = c.id WHERE s.company_id = $1 AND s.deleted_at IS NULL`,
          params: [companyId]
        };
      case 'payments_received':
        return {
          sql: `SELECT r.receipt_no, c.name as customer_name, r.receipt_date, r.payment_method, r.amount, r.status FROM customer_receipts r JOIN customers c ON r.customer_id = c.id WHERE r.company_id = $1`,
          params: [companyId]
        };
      case 'time_to_get_paid':
        return {
          sql: `SELECT s.invoice_no, c.name as customer_name, s.invoice_date, s.due_date, s.grand_total as invoice_amount, s.paid_amount, s.payment_status, GREATEST(0, EXTRACT(DAY FROM (COALESCE(MIN(ra.allocation_date), CURRENT_TIMESTAMP) - s.invoice_date)))::integer as days_to_first_payment, GREATEST(0, EXTRACT(DAY FROM (COALESCE(MAX(ra.allocation_date), CURRENT_TIMESTAMP) - s.invoice_date)))::integer as days_to_full_payment FROM sales_invoices s JOIN customers c ON s.customer_id = c.id LEFT JOIN receipt_allocations ra ON ra.invoice_id = s.invoice_id AND ra.status = 'active' WHERE s.company_id = $1 AND s.deleted_at IS NULL GROUP BY s.invoice_id, s.invoice_no, c.name, s.invoice_date, s.due_date, s.grand_total, s.paid_amount, s.payment_status`,
          params: [companyId]
        };
      case 'credit_note_details':
        return {
          sql: `SELECT sr.return_no as credit_note_no, c.name as customer_name, sr.return_date, sr.original_invoice_no, sr.currency, sr.grand_total as gross_amount, COALESCE(sr.grand_total, 0.00) as remaining_amount, 'posted' as status, sr.reason FROM sales_returns sr JOIN customers c ON sr.customer_id = c.id WHERE sr.company_id = $1 AND sr.deleted_at IS NULL`,
          params: [companyId]
        };
      case 'refund_history':
        return {
          sql: `SELECT rf.refund_no, c.name as customer_name, rf.refund_date, rf.amount, rf.payment_method, rf.reason FROM customer_refunds rf JOIN customers c ON rf.customer_id = c.id WHERE rf.company_id = $1`,
          params: [companyId]
        };
      case 'recurring_invoice_details':
        return {
          sql: `SELECT r.id, c.name as customer_name, r.frequency, r.next_issue_date, (CASE WHEN r.is_active THEN 'Active' ELSE 'Inactive' END) as status FROM recurring_invoices r JOIN customers c ON r.customer_id = c.id WHERE r.legal_company_id = $1`,
          params: [companyId]
        };
      default:
        return {
          sql: `SELECT c.code as customer_code, c.name as customer_name, c.current_balance as amount FROM customers c WHERE c.company_id = $1`,
          params: [companyId]
        };
    }
  }
};
