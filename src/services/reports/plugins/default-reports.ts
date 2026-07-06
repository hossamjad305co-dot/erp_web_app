import { ReportPlugin } from '../types';
import { BIReportRegistry } from '../registry';

// 1. Sales Report Plugin v1
export const salesReportPluginV1: ReportPlugin = {
  id: 'sales',
  version: '1.0.0',
  category: 'SALES',
  nameAr: 'تقرير المبيعات التفصيلي',
  nameEn: 'Detailed Sales Report',
  descriptionAr: 'عرض تفصيلي لفواتير المبيعات الصادرة مع خيارات التصفية حسب العميل والتاريخ',
  descriptionEn: 'Detailed overview of issued sales invoices with filters for customer and date range',
  icon: 'TrendingUp',
  requiredPermissions: ['Reports'],
  supportedFilters: ['startDate', 'endDate', 'customerId'],
  columns: [
    { key: 'invoice_no', labelAr: 'رقم الفاتورة', labelEn: 'Invoice No', type: 'text' },
    { key: 'invoice_date', labelAr: 'التاريخ', labelEn: 'Date', type: 'date' },
    { key: 'customer_name', labelAr: 'العميل', labelEn: 'Customer', type: 'text' },
    { key: 'payment_type', labelAr: 'طريقة الدفع', labelEn: 'Payment Type', type: 'text' },
    { key: 'currency', labelAr: 'العملة', labelEn: 'Currency', type: 'text' },
    { key: 'grand_total', labelAr: 'المجموع الأصلي', labelEn: 'Original Total', type: 'number' },
    { key: 'grand_total_ils', labelAr: 'المجموع بالشيكل', labelEn: 'Total (ILS)', type: 'currency', isSummaryField: true, summaryType: 'SUM' },
    { key: 'paid_amount', labelAr: 'المدفوع', labelEn: 'Paid', type: 'number' },
    { key: 'remaining_amount', labelAr: 'المتبقي', labelEn: 'Remaining', type: 'number' },
    { key: 'created_by', labelAr: 'الموظف', labelEn: 'User', type: 'text' }
  ],
  defaultSort: { key: 'invoice_date', direction: 'DESC' },
  buildSql(companyId: number, filters: any) {
    let sql = `
      SELECT s.invoice_no, s.invoice_date, c.name as customer_name, s.payment_type, 
             s.currency, s.exchange_rate, s.grand_total, s.paid_amount, s.remaining_amount, 
             s.created_by, (s.grand_total * s.exchange_rate) as grand_total_ils
      FROM sales_invoices s 
      LEFT JOIN customers c ON s.customer_id = c.id
      WHERE s.company_id = ? AND s.invoice_date BETWEEN ? AND ? AND s.deleted_at IS NULL
    `;
    const params: any[] = [
      companyId,
      filters.startDate ? `${filters.startDate} 00:00:00` : '1970-01-01 00:00:00',
      filters.endDate ? `${filters.endDate} 23:59:59` : '2099-12-31 23:59:59'
    ];

    if (filters.customerId) {
      sql += ` AND s.customer_id = ?`;
      params.push(Number(filters.customerId));
    }
    return { sql, params };
  },
  getDrillDownTarget(row: any, clickedColumn: string) {
    if (clickedColumn === 'invoice_no') {
      return {
        reportId: 'sales_details',
        version: '1.0.0',
        filterParams: { invoiceNo: row.invoice_no }
      };
    }
    return null;
  }
};

// 2. Purchase Report Plugin v1
export const purchaseReportPluginV1: ReportPlugin = {
  id: 'purchase',
  version: '1.0.0',
  category: 'PURCHASES',
  nameAr: 'تقرير المشتريات التفصيلي',
  nameEn: 'Detailed Purchase Report',
  descriptionAr: 'عرض تفصيلي لفواتير المشتريات الواردة مع خيارات التصفية حسب المورد والتاريخ',
  descriptionEn: 'Detailed overview of incoming purchase invoices with filters for supplier and date range',
  icon: 'ShoppingBag',
  requiredPermissions: ['Reports'],
  supportedFilters: ['startDate', 'endDate', 'supplierId'],
  columns: [
    { key: 'invoice_no', labelAr: 'رقم الفاتورة', labelEn: 'Invoice No', type: 'text' },
    { key: 'invoice_date', labelAr: 'التاريخ', labelEn: 'Date', type: 'date' },
    { key: 'supplier_name', labelAr: 'المورد', labelEn: 'Supplier', type: 'text' },
    { key: 'payment_type', labelAr: 'طريقة الدفع', labelEn: 'Payment Type', type: 'text' },
    { key: 'currency', labelAr: 'العملة', labelEn: 'Currency', type: 'text' },
    { key: 'grand_total', labelAr: 'المجموع الأصلي', labelEn: 'Original Total', type: 'number' },
    { key: 'grand_total_ils', labelAr: 'المجموع بالشيكل', labelEn: 'Total (ILS)', type: 'currency', isSummaryField: true, summaryType: 'SUM' },
    { key: 'paid_amount', labelAr: 'المدفوع', labelEn: 'Paid', type: 'number' },
    { key: 'remaining_amount', labelAr: 'المتبقي', labelEn: 'Remaining', type: 'number' },
    { key: 'created_by', labelAr: 'الموظف', labelEn: 'User', type: 'text' }
  ],
  defaultSort: { key: 'invoice_date', direction: 'DESC' },
  buildSql(companyId: number, filters: any) {
    let sql = `
      SELECT p.invoice_no, p.invoice_date, s.name as supplier_name, p.payment_type, 
             p.currency, p.exchange_rate, p.grand_total, p.paid_amount, p.remaining_amount, 
             p.created_by, (p.grand_total * p.exchange_rate) as grand_total_ils
      FROM purchase_invoices p 
      LEFT JOIN suppliers s ON p.supplier_id = s.id
      WHERE p.company_id = ? AND p.invoice_date BETWEEN ? AND ? AND p.deleted_at IS NULL
    `;
    const params: any[] = [
      companyId,
      filters.startDate ? `${filters.startDate} 00:00:00` : '1970-01-01 00:00:00',
      filters.endDate ? `${filters.endDate} 23:59:59` : '2099-12-31 23:59:59'
    ];

    if (filters.supplierId) {
      sql += ` AND p.supplier_id = ?`;
      params.push(Number(filters.supplierId));
    }
    return { sql, params };
  }
};

// 3. Inventory Valuation Plugin v1
export const inventoryReportPluginV1: ReportPlugin = {
  id: 'inventory',
  version: '1.0.0',
  category: 'WAREHOUSE',
  nameAr: 'تقرير تقييم المخزون العام',
  nameEn: 'General Inventory Valuation Report',
  descriptionAr: 'تقييم قيمة المخزون الحالي بالاعتماد على أسعار التكلفة وأسعار البيع بالتجزئة',
  descriptionEn: 'Valuation of current stock value based on purchase and retail pricing metrics',
  icon: 'Layers',
  requiredPermissions: ['Products'],
  supportedFilters: [],
  columns: [
    { key: 'code', labelAr: 'رمز المنتج', labelEn: 'Product Code', type: 'text' },
    { key: 'barcode', labelAr: 'الباركود', labelEn: 'Barcode', type: 'text' },
    { key: 'name_ar', labelAr: 'الاسم (عربي)', labelEn: 'Name (AR)', type: 'text' },
    { key: 'name_en', labelAr: 'الاسم (إنجليزي)', labelEn: 'Name (EN)', type: 'text' },
    { key: 'category', labelAr: 'الفئة', labelEn: 'Category', type: 'text' },
    { key: 'base_unit', labelAr: 'الوحدة الأساسية', labelEn: 'UoM', type: 'text' },
    { key: 'purchase_price', labelAr: 'تكلفة الشراء', labelEn: 'Cost Price', type: 'number' },
    { key: 'retail_price', labelAr: 'سعر البيع', labelEn: 'Retail Price', type: 'number' },
    { key: 'current_stock', labelAr: 'الكمية المتوفرة', labelEn: 'Stock Level', type: 'number', isSummaryField: true, summaryType: 'SUM' },
    { key: 'valuation_cost_ils', labelAr: 'قيمة المخزون (بالتكلفة)', labelEn: 'Valuation (Cost ILS)', type: 'currency', isSummaryField: true, summaryType: 'SUM' }
  ],
  defaultSort: { key: 'code', direction: 'ASC' },
  buildSql(companyId: number) {
    const sql = `
      SELECT code, barcode, name_ar, name_en, category, base_unit, 
             purchase_price, retail_price, current_stock,
             (purchase_price * current_stock) as valuation_cost_ils,
             (retail_price * current_stock) as valuation_retail_ils
      FROM products
      WHERE company_id = ? AND deleted_at IS NULL
    `;
    return { sql, params: [companyId] };
  }
};

// 4. Trial Balance Plugin v1
export const trialBalancePluginV1: ReportPlugin = {
  id: 'trial_balance',
  version: '1.0.0',
  category: 'ACCOUNTING',
  nameAr: 'ميزان المراجعة الإجمالي',
  nameEn: 'General Trial Balance Report',
  descriptionAr: 'ميزان المراجعة للحسابات المالية يوضح أرصدة الجانب المدين والدائن ونهاية المدة',
  descriptionEn: 'Accounting trial balance showing debit and credit balances for GL accounts',
  icon: 'Scale',
  requiredPermissions: ['Reports'],
  supportedFilters: [],
  columns: [
    { key: 'account_code', labelAr: 'رقم الحساب', labelEn: 'Account Code', type: 'text' },
    { key: 'name_ar', labelAr: 'اسم الحساب (عربي)', labelEn: 'Account Name (AR)', type: 'text' },
    { key: 'name_en', labelAr: 'اسم الحساب (إنجليزي)', labelEn: 'Account Name (EN)', type: 'text' },
    { key: 'account_type', labelAr: 'نوع الحساب', labelEn: 'Account Type', type: 'text' },
    { key: 'nature', labelAr: 'طبيعة الحساب', labelEn: 'Nature', type: 'text' },
    { key: 'debit_balance', labelAr: 'أرصدة مدينة (شيكل)', labelEn: 'Debit Balance (ILS)', type: 'currency', isSummaryField: true, summaryType: 'SUM' },
    { key: 'credit_balance', labelAr: 'أرصدة دائنة (شيكل)', labelEn: 'Credit Balance (ILS)', type: 'currency', isSummaryField: true, summaryType: 'SUM' }
  ],
  defaultSort: { key: 'account_code', direction: 'ASC' },
  buildSql(companyId: number) {
    const sql = `
      SELECT account_code, name_ar, name_en, account_type, nature,
             CASE WHEN nature = 'Debit' THEN current_balance ELSE 0 END as debit_balance,
             CASE WHEN nature = 'Credit' THEN current_balance ELSE 0 END as credit_balance
      FROM accounts
      WHERE company_id = ? AND deleted_at IS NULL
    `;
    return { sql, params: [companyId] };
  }
};

// 5. Customer Statement Plugin v1
export const customerStatementPluginV1: ReportPlugin = {
  id: 'customer_statement',
  version: '1.0.0',
  category: 'CUSTOMERS',
  nameAr: 'كشف حساب عميل تفصيلي',
  nameEn: 'Customer Account Statement',
  descriptionAr: 'سجل عمليات العميل مدين ودائن وحركات الحساب والمدفوعات آجل ونقدي',
  descriptionEn: 'Record of customer debit and credit transactions, receipts, and invoices',
  icon: 'FileText',
  requiredPermissions: ['Customers'],
  supportedFilters: ['startDate', 'endDate', 'customerId'],
  columns: [
    { key: 'op_date', labelAr: 'التاريخ', labelEn: 'Date', type: 'date' },
    { key: 'op_type', labelAr: 'نوع العملية', labelEn: 'Operation Type', type: 'text' },
    { key: 'ref_no', labelAr: 'المرجع', labelEn: 'Reference', type: 'text' },
    { key: 'debit', labelAr: 'مدين (+)', labelEn: 'Debit (+)', type: 'number', isSummaryField: true, summaryType: 'SUM' },
    { key: 'credit', labelAr: 'دائن (-)', labelEn: 'Credit (-)', type: 'number', isSummaryField: true, summaryType: 'SUM' },
    { key: 'balance', labelAr: 'الرصيد التراكمي', labelEn: 'Cumulative Balance', type: 'currency' },
    { key: 'notes', labelAr: 'البيان', labelEn: 'Notes', type: 'text' }
  ],
  defaultSort: { key: 'op_date', direction: 'ASC' },
  buildSql(companyId: number, filters: any) {
    // In universal engine, we execute statement merging custom queries
    const customerId = Number(filters.customerId || 0);
    const start = filters.startDate ? `${filters.startDate} 00:00:00` : '1970-01-01 00:00:00';
    const end = filters.endDate ? `${filters.endDate} 23:59:59` : '2099-12-31 23:59:59';
    
    // We construct a query union
    const sql = `
      SELECT invoice_date as op_date, 'Credit Sale / فاتورة بيع آجل' as op_type, invoice_no as ref_no, 
             (grand_total * exchange_rate) as debit, (paid_amount * exchange_rate) as credit, notes,
             (grand_total * exchange_rate) - (paid_amount * exchange_rate) as balance
      FROM sales_invoices 
      WHERE company_id = ? AND customer_id = ? AND invoice_date BETWEEN ? AND ? AND deleted_at IS NULL
      
      UNION ALL
      
      SELECT transaction_date as op_date, 'Receipt Voucher / سند قبض' as op_type, ref_no, 
             0.0 as debit, (amount * exchange_rate) as credit, notes,
             -(amount * exchange_rate) as balance
      FROM cashbox_transactions 
      WHERE company_id = ? AND party_type = 'Customer' AND party_id = ? AND transaction_type = 'Receipt'
      AND transaction_date BETWEEN ? AND ? AND deleted_at IS NULL
    `;
    const params = [
      companyId, customerId, start, end,
      companyId, customerId, start, end
    ];
    return { sql, params };
  }
};

// Auto register default plugins
export function registerDefaultPlugins() {
  BIReportRegistry.register(salesReportPluginV1);
  BIReportRegistry.register(purchaseReportPluginV1);
  BIReportRegistry.register(inventoryReportPluginV1);
  BIReportRegistry.register(trialBalancePluginV1);
  BIReportRegistry.register(customerStatementPluginV1);
}
