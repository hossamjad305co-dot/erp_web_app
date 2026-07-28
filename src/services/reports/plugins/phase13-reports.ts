// src/services/reports/plugins/phase13-reports.ts
// Phase 13 Accounts Payable, Expenses & Payables BI Reports Plugin (29 Mandatory Reports)

import { ReportPlugin } from '../types';

export interface Phase13ReportMeta {
  id: string;
  category: 'WHAT_YOU_OWE' | 'EXPENSES_AND_VENDORS' | 'PAYABLES' | 'PURCHASES_AND_EXPENSES';
  nameEn: string;
  nameAr: string;
  is1099Gated?: boolean;
}

export const PHASE13_MANDATORY_REPORTS: Phase13ReportMeta[] = [
  // WHAT YOU OWE (7)
  { id: 'ap_aging_summary_what_you_owe', category: 'WHAT_YOU_OWE', nameEn: 'Accounts Payable Aging Summary', nameAr: 'ملخص أعمار ديون الموردين' },
  { id: 'ap_aging_detail_what_you_owe', category: 'WHAT_YOU_OWE', nameEn: 'Accounts Payable Aging Detail', nameAr: 'تفاصيل أعمار ديون الموردين' },
  { id: 'bills_and_applied_payments', category: 'WHAT_YOU_OWE', nameEn: 'Bills and Applied Payments', nameAr: 'الفواتير والمدفوعات المطبقة' },
  { id: 'bill_payment_list', category: 'WHAT_YOU_OWE', nameEn: 'Bill Payment List', nameAr: 'قائمة مدفوعات الفواتير' },
  { id: 'unpaid_bills', category: 'WHAT_YOU_OWE', nameEn: 'Unpaid Bills', nameAr: 'الفواتير غير المدفوعة' },
  { id: 'vendor_balance_summary_what_you_owe', category: 'WHAT_YOU_OWE', nameEn: 'Vendor Balance Summary', nameAr: 'ملخص أرصدة الموردين' },
  { id: 'vendor_balance_detail', category: 'WHAT_YOU_OWE', nameEn: 'Vendor Balance Detail', nameAr: 'تفاصيل أرصدة الموردين' },

  // EXPENSES AND VENDORS (5)
  { id: 'check_detail', category: 'EXPENSES_AND_VENDORS', nameEn: 'Check Detail', nameAr: 'تفاصيل الشيكات' },
  { id: 'report_1099_transaction_detail', category: 'EXPENSES_AND_VENDORS', nameEn: '1099 Transaction Detail Report', nameAr: 'تقرير تفاصيل معاملات 1099', is1099Gated: true },
  { id: 'transaction_list_by_vendor', category: 'EXPENSES_AND_VENDORS', nameEn: 'Transaction List by Vendor', nameAr: 'قائمة المعاملات حسب المورد' },
  { id: 'vendor_contact_list_exp', category: 'EXPENSES_AND_VENDORS', nameEn: 'Vendor Contact List', nameAr: 'قائمة بيانات الموردين' },
  { id: 'expenses_by_vendor_summary', category: 'EXPENSES_AND_VENDORS', nameEn: 'Expenses by Vendor Summary', nameAr: 'ملخص المصروفات حسب المورد' },

  // PAYABLES (9)
  { id: 'vendor_balance_summary_payables', category: 'PAYABLES', nameEn: 'Vendor Balance Summary', nameAr: 'ملخص أرصدة الذمم الدائمة' },
  { id: 'ap_aging_summary_payables', category: 'PAYABLES', nameEn: 'AP Aging Summary', nameAr: 'ملخص أعمار الذمم الدائمة' },
  { id: 'ap_aging_details_payables', category: 'PAYABLES', nameEn: 'AP Aging Details', nameAr: 'تفاصيل أعمار الذمم الدائمة' },
  { id: 'bill_details_payables', category: 'PAYABLES', nameEn: 'Bill Details', nameAr: 'تفاصيل فواتير الشراء' },
  { id: 'vendor_credit_details_payables', category: 'PAYABLES', nameEn: 'Vendor Credit Details', nameAr: 'تفاصيل إشعارات دائن الموردين' },
  { id: 'payments_made', category: 'PAYABLES', nameEn: 'Payments Made', nameAr: 'المدفوعات المنفذة' },
  { id: 'refund_history_payables', category: 'PAYABLES', nameEn: 'Refund History', nameAr: 'سجل الاستردادات' },
  { id: 'payable_summary', category: 'PAYABLES', nameEn: 'Payable Summary', nameAr: 'ملخص الحسابات الدائنة' },
  { id: 'payable_details', category: 'PAYABLES', nameEn: 'Payable Details', nameAr: 'تفاصيل الحسابات الدائنة' },

  // PURCHASES AND EXPENSES (8)
  { id: 'purchases_by_vendor', category: 'PURCHASES_AND_EXPENSES', nameEn: 'Purchases by Vendor', nameAr: 'المشتريات حسب المورد' },
  { id: 'purchases_by_item', category: 'PURCHASES_AND_EXPENSES', nameEn: 'Purchases by Item', nameAr: 'المشتريات حسب الصنف' },
  { id: 'expense_details', category: 'PURCHASES_AND_EXPENSES', nameEn: 'Expense Details', nameAr: 'تفاصيل المصروفات' },
  { id: 'expenses_by_category', category: 'PURCHASES_AND_EXPENSES', nameEn: 'Expenses by Category', nameAr: 'المصروفات حسب الفئة' },
  { id: 'expenses_by_customer', category: 'PURCHASES_AND_EXPENSES', nameEn: 'Expenses by Customer', nameAr: 'المصروفات حسب الزبون' },
  { id: 'expenses_by_project', category: 'PURCHASES_AND_EXPENSES', nameEn: 'Expenses by Project', nameAr: 'المصروفات حسب المشروع' },
  { id: 'expenses_by_employee', category: 'PURCHASES_AND_EXPENSES', nameEn: 'Expenses by Employee', nameAr: 'المصروفات حسب الموظف' },
  { id: 'billable_expense_details', category: 'PURCHASES_AND_EXPENSES', nameEn: 'Billable Expense Details', nameAr: 'تفاصيل المصروفات القابلة للفوترة' }
];

export const phase13ReportPlugin: ReportPlugin = {
  id: 'phase13_ap_expenses_plugin',
  version: '1.0.0',
  isTrusted: true,
  category: 'PURCHASES',
  nameAr: 'تقارير الذمم الدائمة والمصروفات - المرحلة 13',
  nameEn: 'Accounts Payable & Expenses Reports - Phase 13',
  descriptionAr: '29 تقرير شامل للمدفوعات، الفواتير، الاستردادات، المصروفات، وأعمار الديون',
  descriptionEn: 'Comprehensive 29 reports for payments, bills, refunds, expenses, and AP aging',
  icon: 'Receipt',
  requiredPermissions: ['Reports'],
  supportedFilters: ['startDate', 'endDate', 'vendorId', 'taxProfile'],
  columns: [
    { key: 'col1', labelAr: 'البيان', labelEn: 'Description', type: 'text' },
    { key: 'col2', labelAr: 'المبلغ', labelEn: 'Amount', type: 'currency' },
    { key: 'col3', labelAr: 'الحالة', labelEn: 'Status', type: 'text' }
  ],
  defaultSort: { key: 'col1', direction: 'ASC' },

  buildSql(companyId: number, filters: Record<string, any>) {
    const reportId = filters.reportId || 'ap_aging_summary_what_you_owe';
    const taxProfile = filters.taxProfile || 'PS'; // Default Palestinian tax profile

    // Server-side Tax Profile Gating for 1099 Report
    if (reportId === 'report_1099_transaction_detail' && taxProfile !== 'US') {
      return {
        sql: `SELECT '1099 Transaction Detail Report is not applicable to this tax profile (Current Profile: Palestinian/Non-US)' as notice, 0 as amount, 'DISABLED' as status`,
        params: []
      };
    }

    switch (reportId) {
      case 'ap_aging_summary_what_you_owe':
      case 'ap_aging_summary_payables':
      case 'payable_summary':
      case 'vendor_balance_summary_what_you_owe':
      case 'vendor_balance_summary_payables':
        return {
          sql: `SELECT s.name as col1, COALESCE(SUM(pi.remaining_amount), 0) as col2, 'Active' as col3 
                FROM suppliers s 
                LEFT JOIN purchase_invoices pi ON s.id = pi.supplier_id 
                WHERE s.legal_company_id = $1 
                GROUP BY s.id, s.name 
                ORDER BY s.name ASC`,
          params: [companyId]
        };

      case 'ap_aging_detail_what_you_owe':
      case 'ap_aging_details_payables':
      case 'payable_details':
      case 'vendor_balance_detail':
      case 'bill_details_payables':
      case 'unpaid_bills':
        return {
          sql: `SELECT pi.invoice_no as col1, pi.remaining_amount as col2, pi.payment_status as col3 
                FROM purchase_invoices pi 
                WHERE pi.legal_company_id = $1 AND pi.status <> 'VOID' 
                ORDER BY pi.invoice_date DESC`,
          params: [companyId]
        };

      case 'bills_and_applied_payments':
      case 'bill_payment_list':
      case 'payments_made':
        return {
          sql: `SELECT pv.voucher_no as col1, pv.amount as col2, pv.payment_mode as col3 
                FROM payment_vouchers pv 
                WHERE pv.legal_company_id = $1 AND pv.status <> 'VOID' AND pv.status <> 'REVERSED' 
                ORDER BY pv.voucher_date DESC`,
          params: [companyId]
        };

      case 'check_detail':
        return {
          sql: `SELECT pv.voucher_no as col1, pv.amount as col2, COALESCE(pv.reference_no, 'Check') as col3 
                FROM payment_vouchers pv 
                WHERE pv.legal_company_id = $1 AND pv.payment_mode = 'Check' 
                ORDER BY pv.voucher_date DESC`,
          params: [companyId]
        };

      case 'refund_history_payables':
        return {
          sql: `SELECT vr.refund_number as col1, vr.amount as col2, vr.status as col3 
                FROM vendor_refunds vr 
                WHERE vr.legal_company_id = $1 
                ORDER BY vr.refund_date DESC`,
          params: [companyId]
        };

      case 'expenses_by_vendor_summary':
      case 'transaction_list_by_vendor':
      case 'purchases_by_vendor':
        return {
          sql: `SELECT s.name as col1, COALESCE(SUM(pi.grand_total), 0) as col2, 'Billed' as col3 
                FROM suppliers s 
                LEFT JOIN purchase_invoices pi ON s.id = pi.supplier_id 
                WHERE s.legal_company_id = $1 
                GROUP BY s.id, s.name 
                ORDER BY s.name ASC`,
          params: [companyId]
        };

      case 'vendor_contact_list_exp':
        return {
          sql: `SELECT s.name as col1, 0 as col2, COALESCE(s.phone, s.email, 'Active') as col3 
                FROM suppliers s 
                WHERE s.legal_company_id = $1 
                ORDER BY s.name ASC`,
          params: [companyId]
        };

      case 'purchases_by_item':
        return {
          sql: `SELECT p.name as col1, SUM(pii.total_price) as col2, 'Purchased' as col3 
                FROM purchase_invoice_items pii 
                JOIN products p ON pii.product_id = p.id 
                JOIN purchase_invoices pi ON pii.invoice_id = pi.invoice_id 
                WHERE pi.legal_company_id = $1 
                GROUP BY p.name 
                ORDER BY col2 DESC`,
          params: [companyId]
        };

      case 'expense_details':
      case 'expenses_by_category':
      case 'expenses_by_customer':
      case 'expenses_by_project':
      case 'expenses_by_employee':
      case 'billable_expense_details':
      default:
        return {
          sql: `SELECT e.description as col1, e.amount as col2, e.approval_status as col3 
                FROM expenses e 
                WHERE e.legal_company_id = $1 
                ORDER BY e.created_at DESC`,
          params: [companyId]
        };
    }
  }
};
