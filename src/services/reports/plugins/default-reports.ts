import { ReportPlugin, ReportColumn } from '../types';

const transactionDetailsColumns: ReportColumn[] = [
  { key: 'item_code', labelAr: 'كود الصنف', labelEn: 'Item Code', type: 'text' },
  { key: 'item_name', labelAr: 'اسم الصنف', labelEn: 'Item Name', type: 'text' },
  { key: 'quantity', labelAr: 'الكمية', labelEn: 'Qty', type: 'number' },
  { key: 'unit', labelAr: 'الوحدة', labelEn: 'Unit', type: 'text' },
  { key: 'unit_price', labelAr: 'سعر الوحدة', labelEn: 'Unit Price', type: 'number' },
  { key: 'discount', labelAr: 'الخصم', labelEn: 'Discount', type: 'number' },
  { key: 'tax', labelAr: 'الضريبة', labelEn: 'Tax', type: 'number' },
  { key: 'total', labelAr: 'الإجمالي', labelEn: 'Total', type: 'currency' }
];

const accountingDetailsColumns: ReportColumn[] = [
  { key: 'journal_entry_number', labelAr: 'رقم القيد', labelEn: 'JV ID', type: 'text' },
  { key: 'posting_date', labelAr: 'تاريخ الترحيل', labelEn: 'Posting Date', type: 'date' },
  { key: 'account_code', labelAr: 'كود الحساب', labelEn: 'Acc Code', type: 'text' },
  { key: 'account_name', labelAr: 'اسم الحساب', labelEn: 'Account Name', type: 'text' },
  { key: 'description', labelAr: 'البيان / الوصف', labelEn: 'Description', type: 'text' },
  { key: 'debit', labelAr: 'مدين', labelEn: 'Debit', type: 'number' },
  { key: 'credit', labelAr: 'دائن', labelEn: 'Credit', type: 'number' },
  { key: 'running_balance', labelAr: 'الرصيد الجاري', labelEn: 'Running Balance', type: 'currency' }
];

// 1. Sales Report Plugin v1
export const salesReportPluginV1: ReportPlugin = {
  id: 'sales',
  version: '1.0.0',
  isTrusted: true,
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
    const start = filters.startDate ? `${filters.startDate} 00:00:00` : '1970-01-01 00:00:00';
    const end = filters.endDate ? `${filters.endDate} 23:59:59` : '2099-12-31 23:59:59';

    if (filters.displayMode === 'summary') {
      let sql = `
        SELECT 
          '' as invoice_no,
          '' as invoice_date,
          c.name as customer_name,
          'Summary / إجمالي المبيعات' as payment_type,
          s.currency,
          1.0 as exchange_rate,
          SUM(s.grand_total) as grand_total,
          SUM(s.paid_amount) as paid_amount,
          SUM(s.remaining_amount) as remaining_amount,
          'Multiple' as created_by,
          SUM(s.grand_total * s.exchange_rate) as grand_total_ils
        FROM sales_invoices s 
        LEFT JOIN customers c ON s.customer_id = c.id
        WHERE s.company_id = ? AND s.invoice_date BETWEEN ? AND ? AND s.deleted_at IS NULL
      `;
      const params: any[] = [companyId, start, end];
      if (filters.customerId) {
        sql += ` AND s.customer_id = ?`;
        params.push(Number(filters.customerId));
      }
      sql += ` GROUP BY c.id, c.name, s.currency`;
      return { sql, params };
    }

    let sql = `
      SELECT s.invoice_no, s.invoice_date, c.name as customer_name, s.payment_type, 
             s.currency, s.exchange_rate, s.grand_total, s.paid_amount, s.remaining_amount, 
             s.created_by, (s.grand_total * s.exchange_rate) as grand_total_ils
      FROM sales_invoices s 
      LEFT JOIN customers c ON s.customer_id = c.id
      WHERE s.company_id = ? AND s.invoice_date BETWEEN ? AND ? AND s.deleted_at IS NULL
    `;
    const params: any[] = [companyId, start, end];
    if (filters.customerId) {
      sql += ` AND s.customer_id = ?`;
      params.push(Number(filters.customerId));
    }
    return { sql, params };
  },
  detailsColumns: transactionDetailsColumns,
  buildDetailsSql(companyId: number, parentKeys: any[]) {
    const placeholders = parentKeys.map(() => '?').join(',');
    const sql = `
      SELECT 
        i.invoice_no as parent_key,
        p.code as item_code,
        p.name_ar as item_name,
        i.quantity,
        i.unit_used as unit,
        i.unit_price,
        0.0 as discount,
        0.0 as tax,
        i.subtotal as total
      FROM sales_invoice_items i
      INNER JOIN products p ON i.product_id = p.id
      WHERE i.invoice_no IN (${placeholders})
    `;
    return { sql, params: parentKeys };
  }
};

// 2. Purchase Report Plugin v1
export const purchaseReportPluginV1: ReportPlugin = {
  id: 'purchase',
  version: '1.0.0',
  isTrusted: true,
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
    const start = filters.startDate ? `${filters.startDate} 00:00:00` : '1970-01-01 00:00:00';
    const end = filters.endDate ? `${filters.endDate} 23:59:59` : '2099-12-31 23:59:59';

    if (filters.displayMode === 'summary') {
      let sql = `
        SELECT 
          '' as invoice_no,
          '' as invoice_date,
          s.name as supplier_name,
          'Summary / إجمالي المشتريات' as payment_type,
          p.currency,
          1.0 as exchange_rate,
          SUM(p.grand_total) as grand_total,
          SUM(p.paid_amount) as paid_amount,
          SUM(p.remaining_amount) as remaining_amount,
          'Multiple' as created_by,
          SUM(p.grand_total * p.exchange_rate) as grand_total_ils
        FROM purchase_invoices p 
        LEFT JOIN suppliers s ON p.supplier_id = s.id
        WHERE p.company_id = ? AND p.invoice_date BETWEEN ? AND ? AND p.deleted_at IS NULL
      `;
      const params: any[] = [companyId, start, end];
      if (filters.supplierId) {
        sql += ` AND p.supplier_id = ?`;
        params.push(Number(filters.supplierId));
      }
      sql += ` GROUP BY s.id, s.name, p.currency`;
      return { sql, params };
    }

    let sql = `
      SELECT p.invoice_no, p.invoice_date, s.name as supplier_name, p.payment_type, 
             p.currency, p.exchange_rate, p.grand_total, p.paid_amount, p.remaining_amount, 
             p.created_by, (p.grand_total * p.exchange_rate) as grand_total_ils
      FROM purchase_invoices p 
      LEFT JOIN suppliers s ON p.supplier_id = s.id
      WHERE p.company_id = ? AND p.invoice_date BETWEEN ? AND ? AND p.deleted_at IS NULL
    `;
    const params: any[] = [companyId, start, end];
    if (filters.supplierId) {
      sql += ` AND p.supplier_id = ?`;
      params.push(Number(filters.supplierId));
    }
    return { sql, params };
  },
  detailsColumns: transactionDetailsColumns,
  buildDetailsSql(companyId: number, parentKeys: any[]) {
    const placeholders = parentKeys.map(() => '?').join(',');
    const sql = `
      SELECT 
        i.invoice_no as parent_key,
        p.code as item_code,
        p.name_ar as item_name,
        i.quantity,
        i.unit_used as unit,
        i.unit_price,
        0.0 as discount,
        0.0 as tax,
        i.subtotal as total
      FROM purchase_invoice_items i
      INNER JOIN products p ON i.product_id = p.id
      WHERE i.invoice_no IN (${placeholders})
    `;
    return { sql, params: parentKeys };
  }
};

// 3. Inventory Valuation Plugin v1
export const inventoryReportPluginV1: ReportPlugin = {
  id: 'inventory',
  version: '1.0.0',
  isTrusted: true,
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

// 4. Trial Balance Plugin v1 (Corrected to show opening, debit/credit movements, and ending balances)
export const trialBalancePluginV1: ReportPlugin = {
  id: 'trial_balance',
  version: '1.0.0',
  isTrusted: true,
  category: 'ACCOUNTING',
  nameAr: 'ميزان المراجعة بالأرصدة والحركات',
  nameEn: 'Trial Balance Report with Movements',
  descriptionAr: 'ميزان المراجعة للحسابات المالية يوضح الرصيد الافتتاحي والحركات المدينة والدائنة والرصيد الختامي',
  descriptionEn: 'Accounting trial balance showing opening balance, debit/credit movements, and ending balance',
  icon: 'Scale',
  requiredPermissions: ['Reports'],
  supportedFilters: ['startDate', 'endDate'],
  columns: [
    { key: 'account_code', labelAr: 'رقم الحساب', labelEn: 'Account Code', type: 'text' },
    { key: 'name_ar', labelAr: 'اسم الحساب (عربي)', labelEn: 'Account Name (AR)', type: 'text' },
    { key: 'name_en', labelAr: 'اسم الحساب (إنجليزي)', labelEn: 'Account Name (EN)', type: 'text' },
    { key: 'account_type', labelAr: 'نوع الحساب', labelEn: 'Account Type', type: 'text' },
    { key: 'nature', labelAr: 'طبيعة الحساب', labelEn: 'Nature', type: 'text' },
    { key: 'opening_balance', labelAr: 'الرصيد الافتتاحي (شيكل)', labelEn: 'Opening Balance (ILS)', type: 'currency', isSummaryField: true, summaryType: 'SUM' },
    { key: 'debit_movement', labelAr: 'حركة مدين (شيكل)', labelEn: 'Debit Movement (ILS)', type: 'currency', isSummaryField: true, summaryType: 'SUM' },
    { key: 'credit_movement', labelAr: 'حركة دائن (شيكل)', labelEn: 'Credit Movement (ILS)', type: 'currency', isSummaryField: true, summaryType: 'SUM' },
    { key: 'ending_balance', labelAr: 'الرصيد الختامي (شيكل)', labelEn: 'Ending Balance (ILS)', type: 'currency', isSummaryField: true, summaryType: 'SUM' }
  ],
  defaultSort: { key: 'account_code', direction: 'ASC' },
  buildSql(companyId: number, filters: any) {
    const start = filters.startDate ? `${filters.startDate} 00:00:00` : '1970-01-01 00:00:00';
    const end = filters.endDate ? `${filters.endDate} 23:59:59` : '2099-12-31 23:59:59';
    let sql = `
      WITH tb AS (
        SELECT 
          a.account_code,
          a.name_ar,
          a.name_en,
          a.account_type,
          a.nature,
          CASE 
            WHEN a.nature = 'Debit' THEN (a.opening_balance + COALESCE(prev.debit, 0) - COALESCE(prev.credit, 0))
            ELSE (a.opening_balance + COALESCE(prev.credit, 0) - COALESCE(prev.debit, 0))
          END as opening_balance,
          COALESCE(curr.debit, 0) as debit_movement,
          COALESCE(curr.credit, 0) as credit_movement,
          CASE 
            WHEN a.nature = 'Debit' THEN (a.opening_balance + COALESCE(prev.debit, 0) - COALESCE(prev.credit, 0) + COALESCE(curr.debit, 0) - COALESCE(curr.credit, 0))
            ELSE (a.opening_balance + COALESCE(prev.credit, 0) - COALESCE(prev.debit, 0) + COALESCE(curr.credit, 0) - COALESCE(curr.debit, 0))
          END as ending_balance
        FROM accounts a
        LEFT JOIN (
          SELECT l.account_code, SUM(l.debit) as debit, SUM(l.credit) as credit
          FROM journal_entry_lines l
          INNER JOIN journal_entries e ON l.journal_id = e.journal_id
          WHERE e.company_id = ? AND e.entry_date < ? AND e.deleted_at IS NULL AND l.deleted_at IS NULL
          GROUP BY l.account_code
        ) prev ON a.account_code = prev.account_code
        LEFT JOIN (
          SELECT l.account_code, SUM(l.debit) as debit, SUM(l.credit) as credit
          FROM journal_entry_lines l
          INNER JOIN journal_entries e ON l.journal_id = e.journal_id
          WHERE e.company_id = ? AND e.entry_date BETWEEN ? AND ? AND e.deleted_at IS NULL AND l.deleted_at IS NULL
          GROUP BY l.account_code
        ) curr ON a.account_code = curr.account_code
        WHERE a.company_id = ? AND a.deleted_at IS NULL
      )
      SELECT * FROM tb
      WHERE 1=1
    `;
    const params = [
      companyId, start,
      companyId, start, end,
      companyId
    ];

    if (filters.displayMode === 'summary') {
      sql += ` AND (ending_balance != 0 OR debit_movement != 0 OR credit_movement != 0)`;
    }

    return { sql, params };
  },
  detailsColumns: accountingDetailsColumns,
  buildDetailsSql(companyId: number, parentKeys: any[], filters: any) {
    const start = filters.startDate ? `${filters.startDate} 00:00:00` : '1970-01-01 00:00:00';
    const end = filters.endDate ? `${filters.endDate} 23:59:59` : '2099-12-31 23:59:59';
    const placeholders = parentKeys.map(() => '?').join(',');
    const sql = `
      SELECT 
        l.account_code as parent_key,
        l.journal_id as journal_entry_number,
        e.entry_date as posting_date,
        l.account_code,
        a.name_ar as account_name,
        l.notes as description,
        l.debit,
        l.credit,
        0.0 as running_balance
      FROM journal_entry_lines l
      INNER JOIN journal_entries e ON l.journal_id = e.journal_id
      INNER JOIN accounts a ON l.account_code = a.account_code
      WHERE l.account_code IN (${placeholders}) AND e.company_id = ? AND e.entry_date BETWEEN ? AND ? AND e.deleted_at IS NULL AND l.deleted_at IS NULL
      ORDER BY e.entry_date ASC, l.journal_id ASC, l.id ASC
    `;
    return { sql, params: [...parentKeys, companyId, start, end] };
  }
};

// 5. Customer Statement Plugin v1
export const customerStatementPluginV1: ReportPlugin = {
  id: 'customer_statement',
  version: '1.0.0',
  isTrusted: true,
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
    const customerId = Number(filters.customerId || 0);
    const start = filters.startDate ? `${filters.startDate} 00:00:00` : '1970-01-01 00:00:00';
    const end = filters.endDate ? `${filters.endDate} 23:59:59` : '2099-12-31 23:59:59';
    
    if (filters.displayMode === 'summary') {
      const sql = `
        WITH ops AS (
          SELECT invoice_date as op_date, 'Credit Sale / فاتورة بيع آجل' as op_type, invoice_no as ref_no, 
                 (grand_total * exchange_rate) as debit, (paid_amount * exchange_rate) as credit, notes
          FROM sales_invoices 
          WHERE company_id = ? AND customer_id = ? AND invoice_date BETWEEN ? AND ? AND deleted_at IS NULL
          
          UNION ALL
          
          SELECT transaction_date as op_date, 'Receipt Voucher / سند قبض' as op_type, ref_no, 
                 0.0 as debit, (amount * exchange_rate) as credit, notes
          FROM cashbox_transactions 
          WHERE company_id = ? AND party_type = 'Customer' AND party_id = ? AND transaction_type = 'Receipt'
          AND transaction_date BETWEEN ? AND ? AND deleted_at IS NULL
        )
        SELECT 
          ? as op_date,
          'Total Movements / إجمالي الحركة' as op_type,
          'SUMMARY' as ref_no,
          SUM(debit) as debit,
          SUM(credit) as credit,
          'Summary of movements in date range' as notes,
          ((SELECT COALESCE(opening_balance, 0) FROM customers WHERE id = ?) + SUM(debit - credit)) as balance
        FROM ops
      `;
      const params = [
        companyId, customerId, start, end,
        companyId, customerId, start, end,
        start, customerId
      ];
      return { sql, params };
    }

    const sql = `
      WITH ops AS (
        SELECT invoice_date as op_date, 'Credit Sale / فاتورة بيع آجل' as op_type, invoice_no as ref_no, 
               (grand_total * exchange_rate) as debit, (paid_amount * exchange_rate) as credit, notes
        FROM sales_invoices 
        WHERE company_id = ? AND customer_id = ? AND invoice_date BETWEEN ? AND ? AND deleted_at IS NULL
        
        UNION ALL
        
        SELECT transaction_date as op_date, 'Receipt Voucher / سند قبض' as op_type, ref_no, 
               0.0 as debit, (amount * exchange_rate) as credit, notes
        FROM cashbox_transactions 
        WHERE company_id = ? AND party_type = 'Customer' AND party_id = ? AND transaction_type = 'Receipt'
        AND transaction_date BETWEEN ? AND ? AND deleted_at IS NULL
      )
      SELECT op_date, op_type, ref_no, debit, credit, notes,
             ((SELECT COALESCE(opening_balance, 0) FROM customers WHERE id = ?) + 
              SUM(debit - credit) OVER (ORDER BY op_date, ref_no)) as balance
      FROM ops
    `;
    const params = [
      companyId, customerId, start, end,
      companyId, customerId, start, end,
      customerId
    ];
    return { sql, params };
  },
  detailsColumns: transactionDetailsColumns,
  buildDetailsSql(companyId: number, parentKeys: any[]) {
    const placeholders = parentKeys.map(() => '?').join(',');
    const sql = `
      SELECT 
        i.invoice_no as parent_key,
        p.code as item_code,
        p.name_ar as item_name,
        i.quantity,
        i.unit_used as unit,
        i.unit_price,
        0.0 as discount,
        0.0 as tax,
        i.subtotal as total
      FROM sales_invoice_items i
      INNER JOIN products p ON i.product_id = p.id
      WHERE i.invoice_no IN (${placeholders})
    `;
    return { sql, params: parentKeys };
  }
};

// 6. Supplier Statement Plugin v1
export const supplierStatementPluginV1: ReportPlugin = {
  id: 'supplier_statement',
  version: '1.0.0',
  isTrusted: true,
  category: 'SUPPLIERS',
  nameAr: 'كشف حساب مورد تفصيلي',
  nameEn: 'Supplier Account Statement',
  descriptionAr: 'سجل عمليات المورد دائن ومدين وحركات الحساب والمدفوعات',
  descriptionEn: 'Record of supplier debit and credit transactions, payments, and invoices',
  icon: 'FileText',
  requiredPermissions: ['Suppliers'],
  supportedFilters: ['startDate', 'endDate', 'supplierId'],
  columns: [
    { key: 'op_date', labelAr: 'التاريخ', labelEn: 'Date', type: 'date' },
    { key: 'op_type', labelAr: 'نوع العملية', labelEn: 'Operation Type', type: 'text' },
    { key: 'ref_no', labelAr: 'المرجع', labelEn: 'Reference', type: 'text' },
    { key: 'debit', labelAr: 'مدين (-)', labelEn: 'Debit (-)', type: 'number', isSummaryField: true, summaryType: 'SUM' },
    { key: 'credit', labelAr: 'دائن (+)', labelEn: 'Credit (+)', type: 'number', isSummaryField: true, summaryType: 'SUM' },
    { key: 'balance', labelAr: 'الرصيد التراكمي', labelEn: 'Cumulative Balance', type: 'currency' },
    { key: 'notes', labelAr: 'البيان', labelEn: 'Notes', type: 'text' }
  ],
  defaultSort: { key: 'op_date', direction: 'ASC' },
  buildSql(companyId: number, filters: any) {
    const supplierId = Number(filters.supplierId || 0);
    const start = filters.startDate ? `${filters.startDate} 00:00:00` : '1970-01-01 00:00:00';
    const end = filters.endDate ? `${filters.endDate} 23:59:59` : '2099-12-31 23:59:59';
    
    if (filters.displayMode === 'summary') {
      const sql = `
        WITH ops AS (
          SELECT invoice_date as op_date, 'Purchase / فاتورة مشتريات' as op_type, invoice_no as ref_no, 
                 (paid_amount * exchange_rate) as debit, (grand_total * exchange_rate) as credit, notes
          FROM purchase_invoices 
          WHERE company_id = ? AND supplier_id = ? AND invoice_date BETWEEN ? AND ? AND deleted_at IS NULL
          
          UNION ALL
          
          SELECT transaction_date as op_date, 'Payment Voucher / سند صرف' as op_type, ref_no, 
                 (amount * exchange_rate) as debit, 0.0 as credit, notes
          FROM cashbox_transactions 
          WHERE company_id = ? AND party_type = 'Supplier' AND party_id = ? AND transaction_type = 'Payment'
          AND transaction_date BETWEEN ? AND ? AND deleted_at IS NULL
        )
        SELECT 
          ? as op_date,
          'Total Movements / إجمالي الحركة' as op_type,
          'SUMMARY' as ref_no,
          SUM(debit) as debit,
          SUM(credit) as credit,
          'Summary of movements in date range' as notes,
          ((SELECT COALESCE(opening_balance, 0) FROM suppliers WHERE id = ?) + SUM(credit - debit)) as balance
        FROM ops
      `;
      const params = [
        companyId, supplierId, start, end,
        companyId, supplierId, start, end,
        start, supplierId
      ];
      return { sql, params };
    }

    const sql = `
      WITH ops AS (
        SELECT invoice_date as op_date, 'Purchase / فاتورة مشتريات' as op_type, invoice_no as ref_no, 
               (paid_amount * exchange_rate) as debit, (grand_total * exchange_rate) as credit, notes
        FROM purchase_invoices 
        WHERE company_id = ? AND supplier_id = ? AND invoice_date BETWEEN ? AND ? AND deleted_at IS NULL
        
        UNION ALL
        
        SELECT transaction_date as op_date, 'Payment Voucher / سند صرف' as op_type, ref_no, 
               (amount * exchange_rate) as debit, 0.0 as credit, notes
        FROM cashbox_transactions 
        WHERE company_id = ? AND party_type = 'Supplier' AND party_id = ? AND transaction_type = 'Payment'
        AND transaction_date BETWEEN ? AND ? AND deleted_at IS NULL
      )
      SELECT op_date, op_type, ref_no, debit, credit, notes,
             ((SELECT COALESCE(opening_balance, 0) FROM suppliers WHERE id = ?) + 
              SUM(credit - debit) OVER (ORDER BY op_date, ref_no)) as balance
      FROM ops
    `;
    const params = [
      companyId, supplierId, start, end,
      companyId, supplierId, start, end,
      supplierId
    ];
    return { sql, params };
  },
  detailsColumns: transactionDetailsColumns,
  buildDetailsSql(companyId: number, parentKeys: any[]) {
    const placeholders = parentKeys.map(() => '?').join(',');
    const sql = `
      SELECT 
        i.invoice_no as parent_key,
        p.code as item_code,
        p.name_ar as item_name,
        i.quantity,
        i.unit_used as unit,
        i.unit_price,
        0.0 as discount,
        0.0 as tax,
        i.subtotal as total
      FROM purchase_invoice_items i
      INNER JOIN products p ON i.product_id = p.id
      WHERE i.invoice_no IN (${placeholders})
    `;
    return { sql, params: parentKeys };
  }
};

// 7. General Ledger Plugin v1
export const generalLedgerPluginV1: ReportPlugin = {
  id: 'general_ledger',
  version: '1.0.0',
  isTrusted: true,
  category: 'ACCOUNTING',
  nameAr: 'دفتر الأستاذ العام',
  nameEn: 'General Ledger Report',
  descriptionAr: 'سجل حركات الحساب المحاسبية التاريخية والتفصيلية ورصيدها الجاري',
  descriptionEn: 'Detailed historical ledger transactions and running balances for GL accounts',
  icon: 'BookOpen',
  requiredPermissions: ['Reports'],
  supportedFilters: ['startDate', 'endDate', 'accountCode'],
  columns: [
    { key: 'entry_date', labelAr: 'التاريخ', labelEn: 'Date', type: 'date' },
    { key: 'journal_id', labelAr: 'رقم القيد', labelEn: 'JV ID', type: 'text' },
    { key: 'ref_type', labelAr: 'نوع الحركة', labelEn: 'Ref Type', type: 'text' },
    { key: 'ref_no', labelAr: 'رقم المرجع', labelEn: 'Ref No', type: 'text' },
    { key: 'account_code', labelAr: 'حساب', labelEn: 'Acc Code', type: 'text' },
    { key: 'account_name', labelAr: 'اسم الحساب', labelEn: 'Account Name', type: 'text' },
    { key: 'debit', labelAr: 'مدين (ILS)', labelEn: 'Debit (ILS)', type: 'number', isSummaryField: true, summaryType: 'SUM' },
    { key: 'credit', labelAr: 'دائن (ILS)', labelEn: 'Credit (ILS)', type: 'number', isSummaryField: true, summaryType: 'SUM' },
    { key: 'running_balance', labelAr: 'الرصيد الجاري', labelEn: 'Running Balance', type: 'currency' },
    { key: 'notes', labelAr: 'البيان التفصيلي', labelEn: 'Description', type: 'text' },
    { key: 'authorized_operator', labelAr: 'المحاسب', labelEn: 'Operator', type: 'text' }
  ],
  defaultSort: { key: 'entry_date', direction: 'ASC' },
  buildSql(companyId: number, filters: any) {
    const start = filters.startDate ? `${filters.startDate} 00:00:00` : '1970-01-01 00:00:00';
    const end = filters.endDate ? `${filters.endDate} 23:59:59` : '2099-12-31 23:59:59';
    
    if (filters.displayMode === 'summary') {
      const sql = `
        SELECT 
          l.account_code, 
          a.name_ar as account_name, 
          '' as entry_date, 
          '' as journal_id, 
          '' as ref_type, 
          '' as ref_no,
          SUM(l.debit) as debit, 
          SUM(l.credit) as credit,
          (COALESCE(a.opening_balance, 0) + SUM(CASE WHEN a.nature = 'Debit' THEN l.debit - l.credit ELSE l.credit - l.debit END)) as running_balance,
          'Summary / ملخص الحساب' as notes, 
          '' as authorized_operator
        FROM journal_entry_lines l
        INNER JOIN journal_entries e ON l.journal_id = e.journal_id
        INNER JOIN accounts a ON l.account_code = a.account_code
        WHERE e.company_id = ? AND e.entry_date BETWEEN ? AND ? AND e.deleted_at IS NULL AND l.deleted_at IS NULL
        ${filters.accountCode ? ' AND l.account_code = ?' : ''}
        GROUP BY l.account_code, a.name_ar, a.opening_balance, a.nature
      `;
      const params = filters.accountCode ? [companyId, start, end, filters.accountCode] : [companyId, start, end];
      return { sql, params };
    }

    let sql = `
      WITH ops AS (
        SELECT l.id, e.entry_date, l.journal_id, e.ref_type, e.ref_no, l.account_code, 
               a.name_ar as account_name, l.debit, l.credit, l.notes, e.authorized_operator
        FROM journal_entry_lines l
        INNER JOIN journal_entries e ON l.journal_id = e.journal_id
        INNER JOIN accounts a ON l.account_code = a.account_code
        WHERE e.company_id = ? AND e.deleted_at IS NULL AND l.deleted_at IS NULL
    `;
    const params: any[] = [companyId];
    
    if (filters.accountCode) {
      sql += ` AND l.account_code = ?`;
      params.push(filters.accountCode);
    }
    
    sql += `
      ),
      running AS (
        SELECT id, entry_date, journal_id, ref_type, ref_no, account_code, account_name, debit, credit, notes, authorized_operator,
               (COALESCE((SELECT opening_balance FROM accounts WHERE account_code = ops.account_code AND company_id = ?), 0) + 
                SUM(CASE WHEN (SELECT nature FROM accounts WHERE account_code = ops.account_code AND company_id = ?) = 'Debit' THEN debit - credit ELSE credit - debit END) 
                OVER (PARTITION BY account_code ORDER BY entry_date, journal_id, id)) as running_balance
        FROM ops
      )
      SELECT * FROM running
      WHERE entry_date BETWEEN ? AND ?
    `;
    params.push(companyId, companyId, start, end);
    
    return { sql, params };
  },
  detailsColumns: accountingDetailsColumns.slice(0, -1), // Hide running balance for JVs
  buildDetailsSql(companyId: number, parentKeys: any[]) {
    const placeholders = parentKeys.map(() => '?').join(',');
    const sql = `
      SELECT 
        l.journal_id as parent_key,
        l.journal_id as journal_entry_number,
        e.entry_date as posting_date,
        l.account_code,
        a.name_ar as account_name,
        l.notes as description,
        l.debit,
        l.credit
      FROM journal_entry_lines l
      INNER JOIN journal_entries e ON l.journal_id = e.journal_id
      INNER JOIN accounts a ON l.account_code = a.account_code
      WHERE l.journal_id IN (${placeholders}) AND e.company_id = ? AND e.deleted_at IS NULL AND l.deleted_at IS NULL
      ORDER BY l.id ASC
    `;
    return { sql, params: [...parentKeys, companyId] };
  }
};

// 8. Profit & Loss Plugin v1
export const profitLossPluginV1: ReportPlugin = {
  id: 'profit_loss',
  version: '1.0.0',
  isTrusted: true,
  category: 'ACCOUNTING',
  nameAr: 'قائمة الأرباح والخسائر (الدخل)',
  nameEn: 'Profit & Loss Statement (Income)',
  descriptionAr: 'قائمة توضح مجمل وصافي الربح أو الخسارة مقارنة بالإيرادات والمصاريف',
  descriptionEn: 'Operating revenues, cost of sales (COGS), expenses, and final net profit',
  icon: 'TrendingUp',
  requiredPermissions: ['Reports'],
  supportedFilters: [],
  columns: [
    { key: 'item', labelAr: 'البند المالي', labelEn: 'Financial Item', type: 'text' },
    { key: 'amount', labelAr: 'المبلغ بالشيكل', labelEn: 'Amount (ILS)', type: 'currency', isSummaryField: true, summaryType: 'SUM' }
  ],
  defaultSort: { key: 'sort_order', direction: 'ASC' },
  buildSql(companyId: number) {
    const sql = `
      SELECT 'Operating Revenues / المبيعات والإيرادات التشغيلية' as item, NULL as account_code, NULL as account_type, 
             (SELECT COALESCE(SUM(current_balance), 0) FROM accounts WHERE company_id = ? AND account_type = 'Revenue' AND deleted_at IS NULL) as amount, 
             1 as sort_order, 1 as is_header
             
      UNION ALL
      
      SELECT '  ' || name_ar as item, account_code, account_type, current_balance as amount, 
             2 as sort_order, 0 as is_header
      FROM accounts
      WHERE company_id = ? AND account_type = 'Revenue' AND deleted_at IS NULL
      
      UNION ALL
      
      SELECT 'Cost of Goods Sold (COGS) / تكلفة البضاعة المباعة' as item, account_code, account_type, -current_balance as amount, 
             3 as sort_order, 0 as is_header
      FROM accounts
      WHERE company_id = ? AND account_code = '5003' AND deleted_at IS NULL
      
      UNION ALL
      
      SELECT 'Gross Profit / مجمل الربح' as item, NULL as account_code, NULL as account_type,
             ((SELECT COALESCE(SUM(current_balance), 0) FROM accounts WHERE company_id = ? AND account_type = 'Revenue' AND deleted_at IS NULL) -
              (SELECT COALESCE(SUM(current_balance), 0) FROM accounts WHERE company_id = ? AND account_code = '5003' AND deleted_at IS NULL)) as amount,
             4 as sort_order, 1 as is_header
             
      UNION ALL
      
      SELECT 'Operating Expenses / المصاريف الإدارية والتشغيلية' as item, NULL as account_code, NULL as account_type,
             (SELECT COALESCE(SUM(current_balance), 0) FROM accounts WHERE company_id = ? AND account_type = 'Expense' AND account_code != '5003' AND deleted_at IS NULL) as amount,
             5 as sort_order, 1 as is_header
             
      UNION ALL
      
      SELECT '  ' || name_ar as item, account_code, account_type, current_balance as amount, 
             6 as sort_order, 0 as is_header
      FROM accounts
      WHERE company_id = ? AND account_type = 'Expense' AND account_code != '5003' AND deleted_at IS NULL
      
      UNION ALL
      
      SELECT 'Net Profit / (Loss) / صافي الربح (الخسارة)' as item, NULL as account_code, NULL as account_type,
             ((SELECT COALESCE(SUM(current_balance), 0) FROM accounts WHERE company_id = ? AND account_type = 'Revenue' AND deleted_at IS NULL) -
              (SELECT COALESCE(SUM(current_balance), 0) FROM accounts WHERE company_id = ? AND account_type = 'Expense' AND deleted_at IS NULL)) as amount,
             7 as sort_order, 1 as is_header
      ORDER BY sort_order, account_code
    `;
    const params = [
      companyId, companyId, companyId,
      companyId, companyId, companyId,
      companyId, companyId, companyId
    ];
    return { sql, params };
  },
  detailsColumns: accountingDetailsColumns,
  buildDetailsSql(companyId: number, parentKeys: any[], filters: any) {
    const start = filters.startDate ? `${filters.startDate} 00:00:00` : '1970-01-01 00:00:00';
    const end = filters.endDate ? `${filters.endDate} 23:59:59` : '2099-12-31 23:59:59';
    const placeholders = parentKeys.map(() => '?').join(',');
    const sql = `
      SELECT 
        l.account_code as parent_key,
        l.journal_id as journal_entry_number,
        e.entry_date as posting_date,
        l.account_code,
        a.name_ar as account_name,
        l.notes as description,
        l.debit,
        l.credit,
        0.0 as running_balance
      FROM journal_entry_lines l
      INNER JOIN journal_entries e ON l.journal_id = e.journal_id
      INNER JOIN accounts a ON l.account_code = a.account_code
      WHERE l.account_code IN (${placeholders}) AND e.company_id = ? AND e.entry_date BETWEEN ? AND ? AND e.deleted_at IS NULL AND l.deleted_at IS NULL
      ORDER BY e.entry_date ASC, l.journal_id ASC, l.id ASC
    `;
    return { sql, params: [...parentKeys, companyId, start, end] };
  }
};

// 9. Balance Sheet Plugin v1
export const balanceSheetPluginV1: ReportPlugin = {
  id: 'balance_sheet',
  version: '1.0.0',
  isTrusted: true,
  category: 'ACCOUNTING',
  nameAr: 'الميزانية العمومية الختامية',
  nameEn: 'Balance Sheet Statement',
  descriptionAr: 'تقرير المركز المالي للشركة يوضح قيمة الأصول والالتزامات وحقوق الملكية',
  descriptionEn: 'Company financial status showing Assets, Liabilities, and Equity balances',
  icon: 'Scale',
  requiredPermissions: ['Reports'],
  supportedFilters: [],
  columns: [
    { key: 'section', labelAr: 'القسم', labelEn: 'Section', type: 'text' },
    { key: 'name', labelAr: 'اسم الحساب', labelEn: 'Account Name', type: 'text' },
    { key: 'amount', labelAr: 'المبلغ (شيكل)', labelEn: 'Amount (ILS)', type: 'currency', isSummaryField: true, summaryType: 'SUM' }
  ],
  defaultSort: { key: 'sort_order', direction: 'ASC' },
  buildSql(companyId: number) {
    const sql = `
      SELECT 'ASSETS / الأصول' as section, '' as name, 0.0 as amount, 1 as sort_order, 1 as is_header
      
      UNION ALL
      
      SELECT 'Assets' as section, name_ar as name, current_balance as amount, 2 as sort_order, 0 as is_header
      FROM accounts
      WHERE company_id = ? AND account_type = 'Asset' AND current_balance != 0 AND deleted_at IS NULL
      
      UNION ALL
      
      SELECT 'Total Assets / إجمالي الأصول' as section, '' as name, 
             (SELECT COALESCE(SUM(current_balance), 0) FROM accounts WHERE company_id = ? AND account_type = 'Asset' AND deleted_at IS NULL) as amount, 
             3 as sort_order, 1 as is_header
             
      UNION ALL
      
      SELECT 'LIABILITIES / الالتزامات' as section, '' as name, 0.0 as amount, 4 as sort_order, 1 as is_header
      
      UNION ALL
      
      SELECT 'Liabilities' as section, name_ar as name, current_balance as amount, 5 as sort_order, 0 as is_header
      FROM accounts
      WHERE company_id = ? AND account_type = 'Liability' AND current_balance != 0 AND deleted_at IS NULL
      
      UNION ALL
      
      SELECT 'Total Liabilities / إجمالي الالتزامات' as section, '' as name,
             (SELECT COALESCE(SUM(current_balance), 0) FROM accounts WHERE company_id = ? AND account_type = 'Liability' AND deleted_at IS NULL) as amount,
             6 as sort_order, 1 as is_header
             
      UNION ALL
      
      SELECT 'EQUITY / حقوق الملكية' as section, '' as name, 0.0 as amount, 7 as sort_order, 1 as is_header
      
      UNION ALL
      
      SELECT 'Equity' as section, name_ar as name, current_balance as amount, 8 as sort_order, 0 as is_header
      FROM accounts
      WHERE company_id = ? AND account_type = 'Equity' AND current_balance != 0 AND deleted_at IS NULL
      
      UNION ALL
      
      SELECT 'Equity' as section, 'صافي أرباح العام الحالي YTD' as name,
             ((SELECT COALESCE(SUM(current_balance), 0) FROM accounts WHERE company_id = ? AND account_type = 'Revenue' AND deleted_at IS NULL) -
              (SELECT COALESCE(SUM(current_balance), 0) FROM accounts WHERE company_id = ? AND account_type = 'Expense' AND deleted_at IS NULL)) as amount,
             9 as sort_order, 0 as is_header
             
      UNION ALL
      
      SELECT 'Total Equity / إجمالي حقوق الملكية' as section, '' as name,
             ((SELECT COALESCE(SUM(current_balance), 0) FROM accounts WHERE company_id = ? AND account_type = 'Equity' AND deleted_at IS NULL) +
              (SELECT COALESCE(SUM(current_balance), 0) FROM accounts WHERE company_id = ? AND account_type = 'Revenue' AND deleted_at IS NULL) -
              (SELECT COALESCE(SUM(current_balance), 0) FROM accounts WHERE company_id = ? AND account_type = 'Expense' AND deleted_at IS NULL)) as amount,
             10 as sort_order, 1 as is_header
             
      UNION ALL
      
      SELECT 'Total Liab & Equity / إجمالي الالتزامات وحقوق الملكية' as section, '' as name,
             ((SELECT COALESCE(SUM(current_balance), 0) FROM accounts WHERE company_id = ? AND account_type = 'Liability' AND deleted_at IS NULL) +
              (SELECT COALESCE(SUM(current_balance), 0) FROM accounts WHERE company_id = ? AND account_type = 'Equity' AND deleted_at IS NULL) +
              (SELECT COALESCE(SUM(current_balance), 0) FROM accounts WHERE company_id = ? AND account_type = 'Revenue' AND deleted_at IS NULL) -
              (SELECT COALESCE(SUM(current_balance), 0) FROM accounts WHERE company_id = ? AND account_type = 'Expense' AND deleted_at IS NULL)) as amount,
             11 as sort_order, 1 as is_header
      ORDER BY sort_order
    `;
    const params = Array(14).fill(companyId);
    return { sql, params };
  },
  detailsColumns: accountingDetailsColumns,
  buildDetailsSql(companyId: number, parentKeys: any[], filters: any) {
    const start = filters.startDate ? `${filters.startDate} 00:00:00` : '1970-01-01 00:00:00';
    const end = filters.endDate ? `${filters.endDate} 23:59:59` : '2099-12-31 23:59:59';
    const placeholders = parentKeys.map(() => '?').join(',');
    const sql = `
      SELECT 
        l.account_code as parent_key,
        l.journal_id as journal_entry_number,
        e.entry_date as posting_date,
        l.account_code,
        a.name_ar as account_name,
        l.notes as description,
        l.debit,
        l.credit,
        0.0 as running_balance
      FROM journal_entry_lines l
      INNER JOIN journal_entries e ON l.journal_id = e.journal_id
      INNER JOIN accounts a ON l.account_code = a.account_code
      WHERE l.account_code IN (${placeholders}) AND e.company_id = ? AND e.entry_date BETWEEN ? AND ? AND e.deleted_at IS NULL AND l.deleted_at IS NULL
      ORDER BY e.entry_date ASC, l.journal_id ASC, l.id ASC
    `;
    return { sql, params: [...parentKeys, companyId, start, end] };
  }
};

// 10. Fixed Assets Plugin v1
export const fixedAssetsPluginV1: ReportPlugin = {
  id: 'fixed_assets',
  version: '1.0.0',
  isTrusted: true,
  category: 'ACCOUNTING',
  nameAr: 'تقرير الأصول الثابتة والاهلاكات',
  nameEn: 'Fixed Assets Ledger',
  descriptionAr: 'قائمة الأصول الثابتة وتكلفة شرائها ومجمع إهلاكاتها وقيمتها الدفترية',
  descriptionEn: 'Fixed assets register with purchase cost, accumulated depreciation, and net book values',
  icon: 'Layers',
  requiredPermissions: ['Reports'],
  supportedFilters: [],
  columns: [
    { key: 'code', labelAr: 'رمز الأصل', labelEn: 'Asset Code', type: 'text' },
    { key: 'name_ar', labelAr: 'الاسم (عربي)', labelEn: 'Name (AR)', type: 'text' },
    { key: 'name_en', labelAr: 'الاسم (إنجليزي)', labelEn: 'Name (EN)', type: 'text' },
    { key: 'category', labelAr: 'التصنيف', labelEn: 'Category', type: 'text' },
    { key: 'purchase_date', labelAr: 'تاريخ الشراء', labelEn: 'Purchase Date', type: 'date' },
    { key: 'purchase_cost', labelAr: 'تكلفة الشراء', labelEn: 'Purchase Cost', type: 'number', isSummaryField: true, summaryType: 'SUM' },
    { key: 'useful_life_months', labelAr: 'العمر الإنتاجي (أشهر)', labelEn: 'Useful Life (Months)', type: 'number' },
    { key: 'accumulated_depreciation', labelAr: 'مجمع الاستهلاك', labelEn: 'Acc. Depreciation', type: 'number', isSummaryField: true, summaryType: 'SUM' },
    { key: 'net_book_value', labelAr: 'القيمة الدفترية', labelEn: 'Net Book Value', type: 'currency', isSummaryField: true, summaryType: 'SUM' },
    { key: 'status', labelAr: 'الحالة', labelEn: 'Status', type: 'text' }
  ],
  defaultSort: { key: 'code', direction: 'ASC' },
  buildSql(companyId: number) {
    const sql = `
      SELECT code, name_ar, name_en, category, purchase_date, purchase_cost, currency,
             useful_life_months, accumulated_depreciation, net_book_value, status
      FROM fixed_assets
      WHERE company_id = ? AND deleted_at IS NULL
    `;
    return { sql, params: [companyId] };
  }
};

// 11. Low Stock Plugin v1
export const lowStockPluginV1: ReportPlugin = {
  id: 'low_stock',
  version: '1.0.0',
  isTrusted: true,
  category: 'WAREHOUSE',
  nameAr: 'تقرير نواقص البضاعة',
  nameEn: 'Low Stock Level Alert',
  descriptionAr: 'قائمة المواد التي انخفض رصيدها عن الحد الأدنى المحدد للطلب إعادة التزود بها',
  descriptionEn: 'Stock items that have dropped below their minimum stock levels',
  icon: 'Layers',
  requiredPermissions: ['Products'],
  supportedFilters: [],
  columns: [
    { key: 'code', labelAr: 'رمز المنتج', labelEn: 'Product Code', type: 'text' },
    { key: 'barcode', labelAr: 'الباركود', labelEn: 'Barcode', type: 'text' },
    { key: 'name_ar', labelAr: 'الاسم العربي', labelEn: 'Name (AR)', type: 'text' },
    { key: 'name_en', labelAr: 'الاسم الإنجليزي', labelEn: 'Name (EN)', type: 'text' },
    { key: 'category', labelAr: 'الفئة', labelEn: 'Category', type: 'text' },
    { key: 'base_unit', labelAr: 'الوحدة', labelEn: 'UoM', type: 'text' },
    { key: 'purchase_price', labelAr: 'سعر التكلفة', labelEn: 'Cost Price', type: 'number' },
    { key: 'current_stock', labelAr: 'الكمية المتوفرة', labelEn: 'Current Stock', type: 'number', isSummaryField: true, summaryType: 'SUM' },
    { key: 'min_stock_level', labelAr: 'الحد الأدنى', labelEn: 'Min Level', type: 'number' },
    { key: 'preferred_supplier', labelAr: 'المورد المفضل', labelEn: 'Supplier', type: 'text' }
  ],
  defaultSort: { key: 'current_stock', direction: 'ASC' },
  buildSql(companyId: number) {
    const sql = `
      SELECT code, barcode, name_ar, name_en, category, base_unit, 
             purchase_price, current_stock, min_stock_level, preferred_supplier
      FROM products
      WHERE company_id = ? AND current_stock <= min_stock_level AND deleted_at IS NULL
    `;
    return { sql, params: [companyId] };
  }
};

// 12. Best Selling Plugin v1
export const bestSellingPluginV1: ReportPlugin = {
  id: 'best_selling',
  version: '1.0.0',
  isTrusted: true,
  category: 'WAREHOUSE',
  nameAr: 'الأصناف الأكثر مبيعاً ونشاطاً',
  nameEn: 'Best Selling Items Report',
  descriptionAr: 'قائمة المواد والمنتجات الأكثر طلباً ومبيعاً حسب الكميات وقيمة الإيرادات وصافي الأرباح',
  descriptionEn: 'Stock items with the highest quantity sold, total revenue, and net profit contribution',
  icon: 'Layers',
  requiredPermissions: ['Reports'],
  supportedFilters: ['startDate', 'endDate'],
  columns: [
    { key: 'code', labelAr: 'رمز المنتج', labelEn: 'Product Code', type: 'text' },
    { key: 'name_ar', labelAr: 'اسم المنتج (AR)', labelEn: 'Name (AR)', type: 'text' },
    { key: 'name_en', labelAr: 'اسم المنتج (EN)', labelEn: 'Name (EN)', type: 'text' },
    { key: 'category', labelAr: 'الفئة', labelEn: 'Category', type: 'text' },
    { key: 'total_qty_sold', labelAr: 'الكمية المباعة', labelEn: 'Qty Sold', type: 'number', isSummaryField: true, summaryType: 'SUM' },
    { key: 'total_sales_revenue_ils', labelAr: 'إجمالي المبيعات (ILS)', labelEn: 'Total Revenue (ILS)', type: 'currency', isSummaryField: true, summaryType: 'SUM' },
    { key: 'total_profit_ils', labelAr: 'صافي الربح الإجمالي', labelEn: 'Total Profit (ILS)', type: 'currency', isSummaryField: true, summaryType: 'SUM' }
  ],
  defaultSort: { key: 'total_qty_sold', direction: 'DESC' },
  buildSql(companyId: number, filters: any) {
    const sql = `
      SELECT p.code, p.name_ar, p.name_en, p.category, 
             SUM(i.quantity) as total_qty_sold, 
             SUM(i.subtotal) as total_sales_revenue_ils,
             SUM(i.profit) as total_profit_ils
      FROM sales_invoice_items i
      INNER JOIN sales_invoices s ON i.invoice_no = s.invoice_no
      INNER JOIN products p ON i.product_id = p.id
      WHERE s.company_id = ? AND s.invoice_date BETWEEN ? AND ? AND s.deleted_at IS NULL AND p.deleted_at IS NULL
      GROUP BY p.id, p.code, p.name_ar, p.name_en, p.category
    `;
    const params = [
      companyId,
      filters.startDate ? `${filters.startDate} 00:00:00` : '1970-01-01 00:00:00',
      filters.endDate ? `${filters.endDate} 23:59:59` : '2099-12-31 23:59:59'
    ];
    return { sql, params };
  }
};

// 13. Profit by Product Plugin v1
export const profitByProductPluginV1: ReportPlugin = {
  id: 'profit_by_product',
  version: '1.0.0',
  isTrusted: true,
  category: 'WAREHOUSE',
  nameAr: 'تقرير أرباح الأصناف المباعة',
  nameEn: 'Profit by Item',
  descriptionAr: 'تحليل مبيعات وتكلفة وصافي أرباح كل صنف مباع على حدة بالتفصيل',
  descriptionEn: 'Detailed product sales revenue, cost of goods sold, and net profit margins',
  icon: 'Layers',
  requiredPermissions: ['Reports'],
  supportedFilters: ['startDate', 'endDate'],
  columns: [
    { key: 'code', labelAr: 'رمز المنتج', labelEn: 'Product Code', type: 'text' },
    { key: 'name_ar', labelAr: 'اسم المنتج', labelEn: 'Product Name', type: 'text' },
    { key: 'qty_sold', labelAr: 'الكمية المباعة', labelEn: 'Qty Sold', type: 'number', isSummaryField: true, summaryType: 'SUM' },
    { key: 'sales_revenue_ils', labelAr: 'المبيعات بالشيكل', labelEn: 'Sales (ILS)', type: 'number', isSummaryField: true, summaryType: 'SUM' },
    { key: 'cost_valuation_ils', labelAr: 'تكلفة البضاعة المباعة', labelEn: 'COGS Cost (ILS)', type: 'number', isSummaryField: true, summaryType: 'SUM' },
    { key: 'net_profit_ils', labelAr: 'صافي الربح المحقق', labelEn: 'Net Profit (ILS)', type: 'currency', isSummaryField: true, summaryType: 'SUM' }
  ],
  defaultSort: { key: 'net_profit_ils', direction: 'DESC' },
  buildSql(companyId: number, filters: any) {
    const sql = `
      SELECT p.code, p.name_ar, p.name_en, 
             SUM(i.quantity) as qty_sold, 
             SUM(i.subtotal) as sales_revenue_ils,
             SUM(i.cost_price * i.quantity) as cost_valuation_ils,
             SUM(i.profit) as net_profit_ils
      FROM sales_invoice_items i
      INNER JOIN sales_invoices s ON i.invoice_no = s.invoice_no
      INNER JOIN products p ON i.product_id = p.id
      WHERE s.company_id = ? AND s.invoice_date BETWEEN ? AND ? AND s.deleted_at IS NULL AND p.deleted_at IS NULL
      GROUP BY p.id, p.code, p.name_ar, p.name_en
    `;
    const params = [
      companyId,
      filters.startDate ? `${filters.startDate} 00:00:00` : '1970-01-01 00:00:00',
      filters.endDate ? `${filters.endDate} 23:59:59` : '2099-12-31 23:59:59'
    ];
    return { sql, params };
  }
};

// 14. Stock Card Plugin v1
export const stockCardPluginV1: ReportPlugin = {
  id: 'stock_card',
  version: '1.0.0',
  isTrusted: true,
  category: 'WAREHOUSE',
  nameAr: 'كارت حركة الصنف التفصيلي',
  nameEn: 'Detailed Stock Card',
  descriptionAr: 'سجل تفصيلي لحركات الوارد والصادر والرصيد التراكمي لصنف محدد في المستودعات',
  descriptionEn: 'Detailed ledger of warehouse in, out, and cumulative balance movements for a single product',
  icon: 'Layers',
  requiredPermissions: ['Products'],
  supportedFilters: ['startDate', 'endDate', 'productId'],
  columns: [
    { key: 'movement_date', labelAr: 'التاريخ', labelEn: 'Date', type: 'date' },
    { key: 'movement_type', labelAr: 'نوع الحركة', labelEn: 'Movement Type', type: 'text' },
    { key: 'ref_no', labelAr: 'رقم السند', labelEn: 'Ref No', type: 'text' },
    { key: 'partner_name', labelAr: 'الطرف الآخر', labelEn: 'Partner', type: 'text' },
    { key: 'qty_in', labelAr: 'وارد (+)', labelEn: 'Qty In (+)', type: 'number', isSummaryField: true, summaryType: 'SUM' },
    { key: 'qty_out', labelAr: 'صادر (-)', labelEn: 'Qty Out (-)', type: 'number', isSummaryField: true, summaryType: 'SUM' },
    { key: 'balance', labelAr: 'الرصيد التراكمي', labelEn: 'Stock Balance', type: 'number' },
    { key: 'price', labelAr: 'السعر', labelEn: 'Price', type: 'number' },
    { key: 'notes', labelAr: 'البيان / ملاحظات', labelEn: 'Notes', type: 'text' },
    { key: 'created_by', labelAr: 'بواسطة', labelEn: 'Created By', type: 'text' }
  ],
  defaultSort: { key: 'movement_date', direction: 'ASC' },
  buildSql(companyId: number, filters: any) {
    const productId = Number(filters.productId || 0);
    const start = filters.startDate ? `${filters.startDate} 00:00:00` : '1970-01-01 00:00:00';
    const end = filters.endDate ? `${filters.endDate} 23:59:59` : '2099-12-31 23:59:59';
    
    const sql = `
      WITH movements_raw AS (
        SELECT 
          im.id,
          im.movement_type,
          im.ref_no,
          im.movement_date,
          im.quantity,
          im.cost_price,
          im.sales_price,
          im.notes,
          im.created_by,
          CASE 
            WHEN im.movement_type IN ('Sale', 'Sale Return') THEN c.name
            WHEN im.movement_type IN ('Purchase', 'Purchase Return') THEN s.name
            ELSE NULL
          END as partner_name,
          CASE 
            WHEN im.movement_type IN ('Purchase', 'Sale Return', 'Adjustment In', 'Opening Stock') THEN im.quantity
            ELSE 0.0
          END as qty_in,
          CASE 
            WHEN im.movement_type IN ('Sale', 'Purchase Return', 'Adjustment Out') THEN im.quantity
            ELSE 0.0
          END as qty_out
        FROM inventory_movements im
        LEFT JOIN sales_invoices si ON si.invoice_no = im.ref_no AND si.company_id = im.company_id AND si.deleted_at IS NULL
        LEFT JOIN customers c ON si.customer_id = c.id
        LEFT JOIN purchase_invoices pi ON pi.invoice_no = im.ref_no AND pi.company_id = im.company_id AND pi.deleted_at IS NULL
        LEFT JOIN suppliers s ON pi.supplier_id = s.id
        WHERE im.product_id = ? AND im.company_id = ? AND im.deleted_at IS NULL
      )
      SELECT 
        id,
        movement_date,
        movement_type,
        ref_no,
        partner_name,
        qty_in,
        qty_out,
        SUM(qty_in - qty_out) OVER (ORDER BY movement_date ASC, id ASC) as balance,
        CASE 
          WHEN qty_in > 0 THEN cost_price
          ELSE sales_price
        END as price,
        notes,
        created_by
      FROM movements_raw
      WHERE movement_date BETWEEN ? AND ?
    `;
    const params = [productId, companyId, start, end];
    return { sql, params };
  }
};

// 15. Inventory Waste Plugin v1
export const wastePluginV1: ReportPlugin = {
  id: 'waste',
  version: '1.0.0',
  isTrusted: true,
  category: 'WAREHOUSE',
  nameAr: 'تقرير تالف ومفقودات المخزون',
  nameEn: 'Inventory Waste report',
  descriptionAr: 'الحركات المسجلة للمواد التالفة والمفقودة مع أسباب التلف وقيمة الخسارة',
  descriptionEn: 'Recorded inventory waste, damaged items, reasons, and calculated loss amounts',
  icon: 'Layers',
  requiredPermissions: ['Products'],
  supportedFilters: ['startDate', 'endDate'],
  columns: [
    { key: 'id', labelAr: 'رقم الحركة', labelEn: 'ID', type: 'text' },
    { key: 'transaction_date', labelAr: 'التاريخ', labelEn: 'Date', type: 'date' },
    { key: 'product_code', labelAr: 'رمز المنتج', labelEn: 'Product Code', type: 'text' },
    { key: 'product_name_ar', labelAr: 'اسم المنتج', labelEn: 'Product Name', type: 'text' },
    { key: 'quantity', labelAr: 'الكمية التالفة', labelEn: 'Qty Wasted', type: 'number', isSummaryField: true, summaryType: 'SUM' },
    { key: 'unit', labelAr: 'الوحدة', labelEn: 'Unit', type: 'text' },
    { key: 'unit_cost', labelAr: 'تكلفة الوحدة', labelEn: 'Unit Cost', type: 'number' },
    { key: 'total_loss', labelAr: 'إجمالي الخسارة', labelEn: 'Total Loss (ILS)', type: 'currency', isSummaryField: true, summaryType: 'SUM' },
    { key: 'reason', labelAr: 'السبب', labelEn: 'Reason', type: 'text' },
    { key: 'approved_by', labelAr: 'بواسطة', labelEn: 'Approved By', type: 'text' }
  ],
  defaultSort: { key: 'transaction_date', direction: 'DESC' },
  buildSql(companyId: number, filters: any) {
    const sql = `
      SELECT w.id, w.transaction_date, p.code as product_code, p.name_ar as product_name_ar, p.name_en as product_name_en,
             w.quantity, w.unit, p.purchase_price as unit_cost, (w.quantity * p.purchase_price) as total_loss, w.reason, w.notes, w.approved_by
      FROM waste_transactions w
      LEFT JOIN products p ON w.product_id = p.id
      WHERE w.company_id = ? AND w.transaction_date BETWEEN ? AND ? AND w.deleted_at IS NULL
    `;
    const params = [
      companyId,
      filters.startDate ? `${filters.startDate} 00:00:00` : '1970-01-01 00:00:00',
      filters.endDate ? `${filters.endDate} 23:59:59` : '2099-12-31 23:59:59'
    ];
    return { sql, params };
  }
};

// 16. Customer Debts Plugin v1
export const customerDebtsPluginV1: ReportPlugin = {
  id: 'customer_debts',
  version: '1.0.0',
  isTrusted: true,
  category: 'CUSTOMERS',
  nameAr: 'تقرير مديونية العملاء الإجمالي',
  nameEn: 'Customer Debts Balances',
  descriptionAr: 'قائمة بأرصدة ديون العملاء الحالية المستحقة وسقوفهم الائتمانية',
  descriptionEn: 'Current outstanding customer balances, contact numbers, and credit limits',
  icon: 'FileText',
  requiredPermissions: ['Reports'],
  supportedFilters: [],
  columns: [
    { key: 'code', labelAr: 'كود العميل', labelEn: 'Customer Code', type: 'text' },
    { key: 'name', labelAr: 'اسم العميل', labelEn: 'Customer Name', type: 'text' },
    { key: 'phone', labelAr: 'رقم الهاتف', labelEn: 'Phone Number', type: 'text' },
    { key: 'opening_balance', labelAr: 'الرصيد الافتتاحي', labelEn: 'Opening Balance', type: 'number', isSummaryField: true, summaryType: 'SUM' },
    { key: 'current_balance', labelAr: 'الدين المستحق (شيكل)', labelEn: 'Total Debt (ILS)', type: 'currency', isSummaryField: true, summaryType: 'SUM' },
    { key: 'credit_limit', labelAr: 'سقف الائتمان', labelEn: 'Credit Limit', type: 'number' }
  ],
  defaultSort: { key: 'current_balance', direction: 'DESC' },
  buildSql(companyId: number) {
    const sql = `
      SELECT id, code, name, phone, opening_balance, current_balance, credit_limit
      FROM customers
      WHERE company_id = ? AND current_balance > 0 AND deleted_at IS NULL
    `;
    return { sql, params: [companyId] };
  }
};

// 17. Supplier Debts Plugin v1
export const supplierDebtsPluginV1: ReportPlugin = {
  id: 'supplier_debts',
  version: '1.0.0',
  isTrusted: true,
  category: 'SUPPLIERS',
  nameAr: 'تقرير مديونية الموردين الإجمالي',
  nameEn: 'Supplier Debts Balances',
  descriptionAr: 'المبالغ والديون المستحقة للموردين على الشركة للتحصيل والدفع',
  descriptionEn: 'Outstanding company liabilities and owed amounts to suppliers',
  icon: 'FileText',
  requiredPermissions: ['Reports'],
  supportedFilters: [],
  columns: [
    { key: 'code', labelAr: 'كود المورد', labelEn: 'Supplier Code', type: 'text' },
    { key: 'name', labelAr: 'اسم المورد', labelEn: 'Supplier Name', type: 'text' },
    { key: 'phone', labelAr: 'رقم الهاتف', labelEn: 'Phone Number', type: 'text' },
    { key: 'opening_balance', labelAr: 'الرصيد الافتتاحي', labelEn: 'Opening Balance', type: 'number', isSummaryField: true, summaryType: 'SUM' },
    { key: 'current_balance', labelAr: 'الدين المستحق له (شيكل)', labelEn: 'Owed Amount (ILS)', type: 'currency', isSummaryField: true, summaryType: 'SUM' }
  ],
  defaultSort: { key: 'current_balance', direction: 'DESC' },
  buildSql(companyId: number) {
    const sql = `
      SELECT id, code, name, phone, opening_balance, current_balance
      FROM suppliers
      WHERE company_id = ? AND current_balance > 0 AND deleted_at IS NULL
    `;
    return { sql, params: [companyId] };
  }
};

// 18. Sales Returns Plugin v1
export const salesReturnsPluginV1: ReportPlugin = {
  id: 'sales_returns',
  version: '1.0.0',
  isTrusted: true,
  category: 'SALES',
  nameAr: 'تقرير مردودات المبيعات التفصيلي',
  nameEn: 'Sales Returns Sheet',
  descriptionAr: 'عرض تفصيلي لفواتير مردودات المبيعات والمرتجعة من العملاء',
  descriptionEn: 'Detailed log of client sales return invoices, dates, and returned totals',
  icon: 'TrendingUp',
  requiredPermissions: ['Reports'],
  supportedFilters: ['startDate', 'endDate'],
  columns: [
    { key: 'return_no', labelAr: 'رقم المردود', labelEn: 'Return No', type: 'text' },
    { key: 'return_date', labelAr: 'التاريخ', labelEn: 'Date', type: 'date' },
    { key: 'customer_name', labelAr: 'العميل', labelEn: 'Customer', type: 'text' },
    { key: 'payment_type', labelAr: 'طريقة الدفع', labelEn: 'Payment Type', type: 'text' },
    { key: 'currency', labelAr: 'العملة', labelEn: 'Currency', type: 'text' },
    { key: 'grand_total', labelAr: 'المجموع الأصلي', labelEn: 'Original Total', type: 'number' },
    { key: 'grand_total_ils', labelAr: 'المجموع بالشيكل', labelEn: 'Total (ILS)', type: 'currency', isSummaryField: true, summaryType: 'SUM' },
    { key: 'created_by', labelAr: 'الموظف', labelEn: 'User', type: 'text' }
  ],
  defaultSort: { key: 'return_date', direction: 'DESC' },
  buildSql(companyId: number, filters: any) {
    const start = filters.startDate ? `${filters.startDate} 00:00:00` : '1970-01-01 00:00:00';
    const end = filters.endDate ? `${filters.endDate} 23:59:59` : '2099-12-31 23:59:59';
    
    if (filters.displayMode === 'summary') {
      let sql = `
        SELECT 
          '' as return_no,
          '' as return_date,
          c.name as customer_name,
          'Summary / إجمالي المردودات' as payment_type,
          r.currency,
          1.0 as exchange_rate,
          SUM(r.grand_total) as grand_total,
          'Multiple' as created_by,
          SUM(r.grand_total * r.exchange_rate) as grand_total_ils
        FROM sales_returns r
        LEFT JOIN customers c ON r.customer_id = c.id
        WHERE r.company_id = ? AND r.return_date BETWEEN ? AND ? AND r.deleted_at IS NULL
      `;
      const params = [companyId, start, end];
      sql += ` GROUP BY c.id, c.name, r.currency`;
      return { sql, params };
    }

    const sql = `
      SELECT r.return_no, r.return_date, c.name as customer_name, r.payment_type, 
             r.currency, r.exchange_rate, r.grand_total, r.created_by,
             (r.grand_total * r.exchange_rate) as grand_total_ils
      FROM sales_returns r
      LEFT JOIN customers c ON r.customer_id = c.id
      WHERE r.company_id = ? AND r.return_date BETWEEN ? AND ? AND r.deleted_at IS NULL
    `;
    const params = [companyId, start, end];
    return { sql, params };
  },
  detailsColumns: transactionDetailsColumns,
  buildDetailsSql(companyId: number, parentKeys: any[]) {
    const placeholders = parentKeys.map(() => '?').join(',');
    const sql = `
      SELECT 
        i.return_no as parent_key,
        p.code as item_code,
        p.name_ar as item_name,
        i.quantity,
        i.unit_used as unit,
        i.unit_price,
        0.0 as discount,
        0.0 as tax,
        i.subtotal as total
      FROM sales_return_items i
      INNER JOIN products p ON i.product_id = p.id
      WHERE i.return_no IN (${placeholders})
    `;
    return { sql, params: parentKeys };
  }
};

// 19. Purchase Returns Plugin v1
export const purchaseReturnsPluginV1: ReportPlugin = {
  id: 'purchase_returns',
  version: '1.0.0',
  isTrusted: true,
  category: 'PURCHASES',
  nameAr: 'تقرير مردودات المشتريات التفصيلي',
  nameEn: 'Purchase Returns Sheet',
  descriptionAr: 'تفاصيل فواتير مرتجعات المشتريات المعادة للموردين',
  descriptionEn: 'Detailed log of supplier purchase return invoices, dates, and returned totals',
  icon: 'ShoppingBag',
  requiredPermissions: ['Reports'],
  supportedFilters: ['startDate', 'endDate'],
  columns: [
    { key: 'return_no', labelAr: 'رقم المردود', labelEn: 'Return No', type: 'text' },
    { key: 'return_date', labelAr: 'التاريخ', labelEn: 'Date', type: 'date' },
    { key: 'supplier_name', labelAr: 'المورد', labelEn: 'Supplier', type: 'text' },
    { key: 'payment_type', labelAr: 'طريقة الدفع', labelEn: 'Payment Type', type: 'text' },
    { key: 'currency', labelAr: 'العملة', labelEn: 'Currency', type: 'text' },
    { key: 'grand_total', labelAr: 'المجموع الأصلي', labelEn: 'Original Total', type: 'number' },
    { key: 'grand_total_ils', labelAr: 'المجموع بالشيكل', labelEn: 'Total (ILS)', type: 'currency', isSummaryField: true, summaryType: 'SUM' },
    { key: 'created_by', labelAr: 'الموظف', labelEn: 'User', type: 'text' }
  ],
  defaultSort: { key: 'return_date', direction: 'DESC' },
  buildSql(companyId: number, filters: any) {
    const start = filters.startDate ? `${filters.startDate} 00:00:00` : '1970-01-01 00:00:00';
    const end = filters.endDate ? `${filters.endDate} 23:59:59` : '2099-12-31 23:59:59';

    if (filters.displayMode === 'summary') {
      let sql = `
        SELECT 
          '' as return_no,
          '' as return_date,
          s.name as supplier_name,
          'Summary / إجمالي المردودات' as payment_type,
          r.currency,
          1.0 as exchange_rate,
          SUM(r.grand_total) as grand_total,
          'Multiple' as created_by,
          SUM(r.grand_total * r.exchange_rate) as grand_total_ils
        FROM purchase_returns r
        LEFT JOIN suppliers s ON r.supplier_id = s.id
        WHERE r.company_id = ? AND r.return_date BETWEEN ? AND ? AND r.deleted_at IS NULL
      `;
      const params = [companyId, start, end];
      sql += ` GROUP BY s.id, s.name, r.currency`;
      return { sql, params };
    }

    const sql = `
      SELECT r.return_no, r.return_date, s.name as supplier_name, r.payment_type, 
             r.currency, r.exchange_rate, r.grand_total, r.created_by,
             (r.grand_total * r.exchange_rate) as grand_total_ils
      FROM purchase_returns r
      LEFT JOIN suppliers s ON r.supplier_id = s.id
      WHERE r.company_id = ? AND r.return_date BETWEEN ? AND ? AND r.deleted_at IS NULL
    `;
    const params = [companyId, start, end];
    return { sql, params };
  },
  detailsColumns: transactionDetailsColumns,
  buildDetailsSql(companyId: number, parentKeys: any[]) {
    const placeholders = parentKeys.map(() => '?').join(',');
    const sql = `
      SELECT 
        i.return_no as parent_key,
        p.code as item_code,
        p.name_ar as item_name,
        i.quantity,
        i.unit_used as unit,
        i.unit_price,
        0.0 as discount,
        0.0 as tax,
        i.subtotal as total
      FROM purchase_return_items i
      INNER JOIN products p ON i.product_id = p.id
      WHERE i.return_no IN (${placeholders})
    `;
    return { sql, params: parentKeys };
  }
};

// 20. Cashbox Plugin v1
export const cashboxPluginV1: ReportPlugin = {
  id: 'cashbox',
  version: '1.0.0',
  isTrusted: true,
  category: 'BANKS',
  nameAr: 'تقرير حركة الصندوق والنقدية',
  nameEn: 'Cashbox Ledger Report',
  descriptionAr: 'حركات المقبوضات والمدفوعات النقدية وسندات الصرف والقبض التفصيلية للشركة',
  descriptionEn: 'Cash ledger transactions, receipt/payment vouchers, and exchange-rate adjusted totals',
  icon: 'DollarSign',
  requiredPermissions: ['Cashbox'],
  supportedFilters: ['startDate', 'endDate'],
  columns: [
    { key: 'ref_no', labelAr: 'رقم السند', labelEn: 'Voucher No', type: 'text' },
    { key: 'transaction_date', labelAr: 'التاريخ', labelEn: 'Date', type: 'date' },
    { key: 'transaction_type', labelAr: 'نوع الحركة', labelEn: 'Type', type: 'text' },
    { key: 'currency', labelAr: 'العملة', labelEn: 'Currency', type: 'text' },
    { key: 'amount', labelAr: 'المبلغ الأصلي', labelEn: 'Original Amount', type: 'number' },
    { key: 'amount_ils', labelAr: 'المبلغ بالشيكل', labelEn: 'Amount (ILS)', type: 'currency', isSummaryField: true, summaryType: 'SUM' },
    { key: 'notes', labelAr: 'البيان', labelEn: 'Notes', type: 'text' },
    { key: 'created_by', labelAr: 'بواسطة', labelEn: 'User', type: 'text' }
  ],
  defaultSort: { key: 'transaction_date', direction: 'DESC' },
  buildSql(companyId: number, filters: any) {
    const start = filters.startDate ? `${filters.startDate} 00:00:00` : '1970-01-01 00:00:00';
    const end = filters.endDate ? `${filters.endDate} 23:59:59` : '2099-12-31 23:59:59';

    if (filters.displayMode === 'summary') {
      const sql = `
        SELECT 
          'SUMMARY' as ref_no,
          '' as transaction_date,
          transaction_type,
          currency,
          SUM(amount) as amount,
          SUM(amount * exchange_rate) as amount_ils,
          'Summary of transactions' as notes,
          'Multiple' as created_by
        FROM cashbox_transactions
        WHERE company_id = ? AND transaction_date BETWEEN ? AND ? AND deleted_at IS NULL
        GROUP BY transaction_type, currency
      `;
      const params = [companyId, start, end];
      return { sql, params };
    }

    const sql = `
      SELECT ref_no, transaction_date, transaction_type, notes, currency, amount, exchange_rate,
             (amount * exchange_rate) as amount_ils, created_by
      FROM cashbox_transactions
      WHERE company_id = ? AND transaction_date BETWEEN ? AND ? AND deleted_at IS NULL
    `;
    const params = [companyId, start, end];
    return { sql, params };
  },
  detailsColumns: transactionDetailsColumns,
  buildDetailsSql(companyId: number, parentKeys: any[]) {
    const placeholders = parentKeys.map(() => '?').join(',');
    const sql = `
      SELECT 
        ref_no as parent_key,
        '-' as item_code,
        notes as item_name,
        1 as quantity,
        'سند' as unit,
        amount as unit_price,
        0.0 as discount,
        0.0 as tax,
        (amount * exchange_rate) as total
      FROM cashbox_transactions
      WHERE ref_no IN (${placeholders}) AND company_id = ? AND deleted_at IS NULL
    `;
    return { sql, params: [...parentKeys, companyId] };
  }
};

// 21. Expenses Plugin v1
export const expensesPluginV1: ReportPlugin = {
  id: 'expenses',
  version: '1.0.0',
  isTrusted: true,
  category: 'BANKS',
  nameAr: 'تقرير المصاريف التشغيلية',
  nameEn: 'Operational Expenses Report',
  descriptionAr: 'قائمة المصاريف الإدارية والتشغيلية المدفوعة مصنفة حسب الحساب والتاريخ',
  descriptionEn: 'Operational expenses, utilities, administrative payouts grouped by expense category',
  icon: 'DollarSign',
  requiredPermissions: ['Expenses'],
  supportedFilters: ['startDate', 'endDate', 'accountCode'],
  columns: [
    { key: 'voucher_no', labelAr: 'رقم السند', labelEn: 'Voucher No', type: 'text' },
    { key: 'expense_date', labelAr: 'التاريخ', labelEn: 'Date', type: 'date' },
    { key: 'account_code', labelAr: 'رقم الحساب', labelEn: 'Account Code', type: 'text' },
    { key: 'account_name', labelAr: 'اسم المصروف', labelEn: 'Expense Item', type: 'text' },
    { key: 'amount', labelAr: 'المبلغ (شيكل)', labelEn: 'Amount (ILS)', type: 'currency', isSummaryField: true, summaryType: 'SUM' },
    { key: 'notes', labelAr: 'البيان والتفاصيل', labelEn: 'Details', type: 'text' },
    { key: 'created_by', labelAr: 'بواسطة', labelEn: 'User', type: 'text' }
  ],
  defaultSort: { key: 'expense_date', direction: 'DESC' },
  buildSql(companyId: number, filters: any) {
    const start = filters.startDate ? `${filters.startDate} 00:00:00` : '1970-01-01 00:00:00';
    const end = filters.endDate ? `${filters.endDate} 23:59:59` : '2099-12-31 23:59:59';

    if (filters.displayMode === 'summary') {
      let sql = `
        SELECT 
          'SUMMARY' as voucher_no,
          '' as expense_date,
          e.account_code,
          a.name_ar as account_name,
          SUM(e.amount) as amount,
          'Summary of expenses' as notes,
          'Multiple' as created_by
        FROM expenses e
        INNER JOIN accounts a ON e.account_code = a.account_code
        WHERE e.company_id = ? AND e.expense_date BETWEEN ? AND ? AND e.deleted_at IS NULL
      `;
      const params: any[] = [companyId, start, end];
      if (filters.accountCode) {
        sql += ` AND e.account_code = ?`;
        params.push(filters.accountCode);
      }
      sql += ` GROUP BY e.account_code, a.name_ar`;
      return { sql, params };
    }

    let sql = `
      SELECT e.voucher_no, e.expense_date, e.account_code, a.name_ar as account_name, e.amount, e.notes, e.created_by
      FROM expenses e
      INNER JOIN accounts a ON e.account_code = a.account_code
      WHERE e.company_id = ? AND e.expense_date BETWEEN ? AND ? AND e.deleted_at IS NULL
    `;
    const params: any[] = [
      companyId,
      start,
      end
    ];
    if (filters.accountCode) {
      sql += ` AND e.account_code = ?`;
      params.push(filters.accountCode);
    }
    return { sql, params };
  },
  detailsColumns: transactionDetailsColumns,
  buildDetailsSql(companyId: number, parentKeys: any[]) {
    const placeholders = parentKeys.map(() => '?').join(',');
    const sql = `
      SELECT 
        voucher_no as parent_key,
        account_code as item_code,
        notes as item_name,
        1 as quantity,
        'سند' as unit,
        amount as unit_price,
        0.0 as discount,
        0.0 as tax,
        amount as total
      FROM expenses
      WHERE voucher_no IN (${placeholders}) AND company_id = ? AND deleted_at IS NULL
    `;
    return { sql, params: [...parentKeys, companyId] };
  }
};

// No-op to avoid breaking Next.js instrumentation hooks
export function registerDefaultPlugins() {}
