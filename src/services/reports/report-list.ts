export interface ReportMeta {
  id: string;
  labelAr: string;
  labelEn: string;
  descAr: string;
  descEn: string;
  disabled?: boolean;
}

export const REPORT_METADATA: Record<string, ReportMeta[]> = {
  FINANCIAL: [
    { id: 'profit_loss', labelAr: 'قائمة الأرباح والخسائر', labelEn: 'Income Statement (P&L)', descAr: 'ملخص الإيرادات والمصروفات والأرباح التشغيلية خلال فترة زمنية محددة.', descEn: 'Summary of revenues, expenses, and net profit over a specified period.' },
    { id: 'balance_sheet', labelAr: 'الميزانية العمومية الختامية', labelEn: 'Balance Sheet Statement', descAr: 'المركز المالي للشركة ويوضح الأصول والالتزامات وحقوق الملكية.', descEn: 'Company financial position showing assets, liabilities, and equity.' },
    { id: 'cash_flow', labelAr: 'قائمة التدفقات النقدية', labelEn: 'Cash Flow Statement', descAr: 'تقرير التدفقات النقدية من الأنشطة التشغيلية والاستثمارية والتمويلية.', descEn: 'Cash Flow Statement from operating, investing, and financing activities.' },
    { id: 'comparative_balance_sheet', labelAr: 'الميزانية العمومية المقارنة', labelEn: 'Comparative Balance Sheet', descAr: 'مقارنة أرقام الميزانية العمومية للفترة الحالية بنفس الفترة للعام السابق.', descEn: 'Comparative balance sheet comparing current period with prior year same period.' },
    { id: 'comparative_profit_loss', labelAr: 'قائمة الأرباح والخسائر المقارنة', labelEn: 'Comparative Profit & Loss', descAr: 'مقارنة الإيرادات والمصروفات للفترة الحالية بنفس الفترة للعام السابق.', descEn: 'Comparative income statement comparing current period with prior year same period.' }
  ],
  GL: [
    { id: 'general_ledger', labelAr: 'دفتر الأستاذ العام تفصيلي', labelEn: 'Detailed General Ledger', descAr: 'كشف تفصيلي بحركات الحسابات المالية وقيود اليومية المصاحبة لها.', descEn: 'Detailed transaction logs for ledger accounts and journal entries.' },
    { id: 'trial_balance', labelAr: 'ميزان المراجعة بالأرصدة', labelEn: 'Trial Balance Sheet', descAr: 'ميزان مراجعة يلخص الأرصدة الافتتاحية والحركات والأرصدة الختامية لجميع الحسابات.', descEn: 'Trial balance summarizing opening balances, movements, and closing balances.' },
    { id: 'journal_entries_report', labelAr: 'دفتر اليومية العامة', labelEn: 'General Journal Listing', descAr: 'تقرير تفصيلي لقيود اليومية العامة المستحقة والمرحلة والملغاة.', descEn: 'Detailed report of general journal entries and related account lines.' },
    { id: 'comparative_trial_balance', labelAr: 'ميزان المراجعة المقارن', labelEn: 'Comparative Trial Balance', descAr: 'مقارنة حركات وأرصدة ميزان المراجعة للفترة الحالية بالعام السابق.', descEn: 'Comparative trial balance comparing account balances with prior year same period.' }
  ],
  AR: [
    { id: 'customer_debts', labelAr: 'تقرير مديونية العملاء الإجمالي', labelEn: 'Customer Debts Balances', descAr: 'أرصدة حسابات العملاء المستحقة وإجمالي المديونيات المعلقة.', descEn: 'Outstanding customer account balances and total unpaid debts.' },
    { id: 'customer_statement', labelAr: 'كشف حساب عميل تفصيلي', labelEn: 'Customer Account Statement', descAr: 'كشف حركات تفصيلي لعميل محدد يوضح الفواتير والسندات والمدفوعات والمتبقي.', descEn: 'Detailed statement for a customer showing invoices, receipts, and balance.' }
  ],
  AP: [
    { id: 'supplier_debts', labelAr: 'تقرير مديونية الموردين الإجمالي', labelEn: 'Supplier Debts Balances', descAr: 'أرصدة حسابات الموردين المستحقة والالتزامات المالية القائمة للشركة.', descEn: 'Outstanding supplier balances and company accounts payable obligations.' },
    { id: 'supplier_statement', labelAr: 'كشف حساب مورد تفصيلي', labelEn: 'Supplier Account Statement', descAr: 'كشف حركات تفصيلي لمورد محدد يوضح الفواتير وسندات الصرف والخصومات.', descEn: 'Detailed statement for a supplier showing invoices, payments, and balance.' }
  ],
  SALES: [
    { id: 'sales', labelAr: 'تقرير المبيعات التفصيلي', labelEn: 'Detailed Sales Invoices', descAr: 'تقرير تفصيلي بمبيعات الفترات يشمل الكميات والخصومات والضرائب وصافي المبيعات.', descEn: 'Detailed invoice sales report including quantities, discounts, and net totals.' },
    { id: 'sales_returns', labelAr: 'تقرير مردودات المبيعات التفصيلي', labelEn: 'Sales Returns Sheet', descAr: 'سجل مرتجعات المبيعات والكميات المرجعة وأثرها المالي.', descEn: 'Log of sales returns, returned quantities, and their financial impact.' }
  ],
  PURCHASES: [
    { id: 'purchase', labelAr: 'تقرير المشتريات التفصيلي', labelEn: 'Detailed Purchases', descAr: 'تقرير تفصيلي بمشتريات الفترات من فواتير الشراء والخصومات الممنوحة.', descEn: 'Detailed purchases report tracking items bought, tax, and costs.' },
    { id: 'purchase_returns', labelAr: 'تقرير مردودات المشتريات التفصيلي', labelEn: 'Purchase Returns Sheet', descAr: 'سجل مرتجعات المشتريات للكميات المرجعة إلى الموردين وتسوية أرصدتهم.', descEn: 'Log of purchases returned to suppliers and balance adjustments.' }
  ],
  INVENTORY: [
    { id: 'inventory', labelAr: 'تقرير تقييم المخزون العام', labelEn: 'Inventory Valuation', descAr: 'تقييم قيمة المخزون الحالي بناءً على متوسط سعر التكلفة الفعلي للوحدة.', descEn: 'Valuation of on-hand inventory based on weighted average cost.' },
    { id: 'low_stock', labelAr: 'تقرير نواقص البضاعة', labelEn: 'Low Stock Level Alert', descAr: 'قائمة بالأصناف التي انخفض رصيدها عن الحد الأدنى لإعادة الطلب.', descEn: 'List of items that fell below minimum reorder point.' },
    { id: 'best_selling', labelAr: 'الأصناف الأكثر مبيعاً', labelEn: 'Best Selling Items', descAr: 'تحليل الأصناف الأكثر طلباً بناءً على كميات وقيم المبيعات المحققة.', descEn: 'Analysis of top-performing items based on volume and sales.' },
    { id: 'profit_by_product', labelAr: 'تقرير أرباح الأصناف المباعة', labelEn: 'Profit by Item', descAr: 'حساب ربحية كل صنف مباع بناءً على مقارنة سعر البيع بسعر تكلفته.', descEn: 'Profitability analysis showing revenues vs. cost price per item.' },
    { id: 'stock_card', labelAr: 'كارت حركة الصنف التفصيلي', labelEn: 'Detailed Stock Card', descAr: 'سجل حركات وارد وصادر صنف محدد وكميات التغيير وأثرها على رصيده.', descEn: 'Detailed ledger of inbound/outbound movements for a single item.' },
    { id: 'waste', labelAr: 'تقرير تالف ومفقودات المخزون', labelEn: 'Inventory Waste report', descAr: 'سجل الأصناف التالفة أو المفقودة وتأثيرها المالي على حساب الخسائر.', descEn: 'Log of damaged or lost items and their impact on write-offs.' },
    { id: 'warehouse_stock', labelAr: 'تقرير أرصدة المستودعات التفصيلي', labelEn: 'Detailed Warehouse Stocks', descAr: 'تقرير يوضح توزيع الأصناف وكمياتها المتاحة عبر المستودعات المختلفة.', descEn: 'Report showing stock quantities distributed across multiple warehouses.' },
    { id: 'warehouse_movements', labelAr: 'تقرير حركات التحويل المخزني', labelEn: 'Warehouse Transfer Log', descAr: 'سجل التحويلات المخزنية الصادرة والواردة بين الفروع والمخازن.', descEn: 'Log of stock transfers between company branches and warehouses.' },
    { id: 'inventory_valuation_warehouse', labelAr: 'تقرير تقييم المخزون للمستودع', labelEn: 'Warehouse Valuation report', descAr: 'تقييم قيمة البضاعة المتاحة في مستودع محدد بسعر التكلفة.', descEn: 'Valuation of inventory housed in a specific warehouse at cost.' }
  ],
  CASH: [
    { id: 'cashbox', labelAr: 'تقرير حركة الصندوق والنقدية', labelEn: 'Cashbox Ledger Report', descAr: 'حركات المقبوضات والمدفوعات التشغيلية لصندوق النقدية وحسابات البنك.', descEn: 'Cash ledger showing receipts, payments, and running cash balances.' }
  ],
  ASSETS: [
    { id: 'fixed_assets', labelAr: 'تقرير الأصول الثابتة والاهلاكات', labelEn: 'Fixed Assets Ledger', descAr: 'الأصول الثابتة وقيمتها الدفترية ونسب الإهلاك الحالية للأصول المادية.', descEn: 'Fixed assets register tracking book value and depreciation schedules.' }
  ],
  EXPENSES: [
    { id: 'expenses', labelAr: 'تقرير المصاريف التشغيلية', labelEn: 'Operational Expenses Report', descAr: 'كشف بالمصروفات التشغيلية الموزعة حسب مراكز التكلفة والحسابات الرئيسية.', descEn: 'Operating expenses report broken down by account classification.' }
  ],
  TAX: [
    { id: 'vat_summary', labelAr: 'خلاصة ضريبة القيمة المضافة', labelEn: 'VAT Summary Report', descAr: 'ملخص إجمالي لضريبة القيمة المضافة المدفوعة والمحصلة وصافي الضريبة.', descEn: 'VAT summary report showing input, output, and net tax payable.' },
    { id: 'vat_detail', labelAr: 'كشف تفاصيل ضريبة القيمة المضافة', labelEn: 'VAT Detail Report', descAr: 'سجل تفصيلي للفواتير والمستندات الخاضعة للضريبة وقيمة الضريبة المسجلة.', descEn: 'Detailed log of tax-bearing sales and purchase invoices.' }
  ]
};

export const VALID_REPORT_IDS = Object.values(REPORT_METADATA).flatMap(cat => cat.map(r => r.id));

export function isValidReportId(id: string): boolean {
  return VALID_REPORT_IDS.includes(id);
}
