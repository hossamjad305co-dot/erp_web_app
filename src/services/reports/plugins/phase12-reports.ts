// src/services/reports/plugins/phase12-reports.ts
// Phase 12 Accounts Payable & Purchases BI Report Plugin

import { ReportPlugin } from '../types';

export const phase12ReportPlugin: ReportPlugin = {
  id: 'phase12_ap_reports_plugin',
  version: '1.0.0',
  isTrusted: true,
  category: 'PURCHASES',
  nameAr: 'تقارير الموردين والمشتريات',
  nameEn: 'Accounts Payable & Purchases Reports',
  descriptionAr: 'تقارير فواتير المشتريات، الموردين، الأعمار، والمدفوعات',
  descriptionEn: 'Accounts Payable, Vendor Aging, Bills, POs, and Vendor Payments Reports',
  icon: 'Truck',
  requiredPermissions: ['Reports'],
  supportedFilters: ['startDate', 'endDate', 'vendorId'],
  columns: [
    { key: 'vendor_code', labelAr: 'كود المورد', labelEn: 'Vendor Code', type: 'text' },
    { key: 'vendor_name', labelAr: 'اسم المورد', labelEn: 'Vendor Name', type: 'text' },
    { key: 'amount', labelAr: 'المبلغ', labelEn: 'Amount', type: 'currency' }
  ],
  defaultSort: { key: 'vendor_code', direction: 'ASC' },

  buildSql(companyId: number, filters: Record<string, any>) {
    const reportId = filters.reportId || 'vendor_contact_list';

    switch (reportId) {
      case 'vendor_contact_list':
        return {
          sql: `SELECT v.vendor_code, v.name as vendor_name, v.email, v.phone, v.tax_number FROM vendors v WHERE v.legal_company_id = $1 ORDER BY v.name ASC`,
          params: [companyId]
        };
      case 'ap_aging_summary':
      case 'vendor_balance_summary':
      case 'purchase_by_vendor_summary':
        return {
          sql: `SELECT v.vendor_code, v.name as vendor_name, COALESCE(SUM(b.balance_due), 0) as amount FROM vendors v LEFT JOIN purchase_bills b ON v.id = b.vendor_id AND b.legal_company_id = $1 WHERE v.legal_company_id = $1 GROUP BY v.id, v.vendor_code, v.name ORDER BY v.name ASC`,
          params: [companyId]
        };
      case 'ap_aging_details':
      case 'open_bills_list':
      case 'bill_details':
        return {
          sql: `SELECT b.bill_number, v.name as vendor_name, b.bill_date, b.due_date, b.total_amount, b.balance_due, b.status FROM purchase_bills b JOIN vendors v ON b.vendor_id = v.id WHERE b.legal_company_id = $1 ORDER BY b.bill_date DESC`,
          params: [companyId]
        };
      case 'purchase_order_summary':
      case 'purchase_order_details':
        return {
          sql: `SELECT p.po_number, v.name as vendor_name, p.po_date, p.total_amount, p.status FROM purchase_orders p JOIN vendors v ON p.vendor_id = v.id WHERE p.legal_company_id = $1 ORDER BY p.po_date DESC`,
          params: [companyId]
        };
      case 'vendor_credit_details':
        return {
          sql: `SELECT c.credit_number, v.name as vendor_name, c.credit_date, c.total_amount, c.status FROM vendor_credits c JOIN vendors v ON c.vendor_id = v.id WHERE c.legal_company_id = $1 ORDER BY c.credit_date DESC`,
          params: [companyId]
        };
      case 'vendor_payments_log':
        return {
          sql: `SELECT p.voucher_number, v.name as vendor_name, p.payment_date, p.amount, p.payment_method FROM payment_vouchers p JOIN vendors v ON p.vendor_id = v.id WHERE p.legal_company_id = $1 ORDER BY p.payment_date DESC`,
          params: [companyId]
        };
      case 'vendor_statement_sheet':
        return {
          sql: `SELECT v.name as vendor_name, b.bill_date as txn_date, 'Bill' as txn_type, b.bill_number as doc_no, b.total_amount as debit, 0 as credit FROM purchase_bills b JOIN vendors v ON b.vendor_id = v.id WHERE b.legal_company_id = $1 ORDER BY b.bill_date ASC`,
          params: [companyId]
        };
      case 'purchase_by_product_summary':
      default:
        return {
          sql: `SELECT i.item_name, SUM(i.quantity) as total_qty, SUM(i.total_price) as total_spent FROM purchase_bill_items i JOIN purchase_bills b ON i.bill_id = b.id WHERE b.legal_company_id = $1 GROUP BY i.item_name ORDER BY total_spent DESC`,
          params: [companyId]
        };
    }
  }
};
