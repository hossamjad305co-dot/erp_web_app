export interface ReportMeta {
  id: string;
  name: {
    ar: string;
    en: string;
  };
  description: {
    ar: string;
    en: string;
  };
  disabled?: boolean;
}

export type ReportCategoryIcon =
  | 'scale'
  | 'gl'
  | 'ar'
  | 'ap'
  | 'sales'
  | 'purchases'
  | 'inventory'
  | 'cash'
  | 'assets'
  | 'expenses'
  | 'tax';

export interface ReportCategoryMeta {
  key: string;
  name: {
    ar: string;
    en: string;
  };
  icon: ReportCategoryIcon;
}

export const REPORT_CATEGORIES: ReportCategoryMeta[] = [
  { key: 'FINANCIAL', name: { ar: 'القوائم المالية الختامية', en: 'Financial Statements' }, icon: 'scale' },
  { key: 'GL', name: { ar: 'دفتر الأستاذ العام', en: 'General Ledger & Trial Balance' }, icon: 'gl' },
  { key: 'AR', name: { ar: 'حسابات ومستحقات العملاء', en: 'Accounts Receivable' }, icon: 'ar' },
  { key: 'AP', name: { ar: 'حسابات ومستحقات الموردين', en: 'Accounts Payable' }, icon: 'ap' },
  { key: 'SALES', name: { ar: 'تقارير المبيعات', en: 'Sales Reports' }, icon: 'sales' },
  { key: 'PURCHASES', name: { ar: 'تقارير المشتريات', en: 'Purchases Reports' }, icon: 'purchases' },
  { key: 'INVENTORY', name: { ar: 'المخزون والمنتجات', en: 'Inventory Reports' }, icon: 'inventory' },
  { key: 'CASH', name: { ar: 'البنوك والنقدية', en: 'Banking & Cashbox' }, icon: 'cash' },
  { key: 'ASSETS', name: { ar: 'الأصول الثابتة والإهلاكات', en: 'Fixed Assets' }, icon: 'assets' },
  { key: 'EXPENSES', name: { ar: 'تقارير الإدارة والمصاريف', en: 'Management & Expenses Reports' }, icon: 'expenses' },
  { key: 'TAX', name: { ar: 'الضرائب والضريبة المضافة', en: 'Tax & VAT Reports' }, icon: 'tax' }
];

export const REPORT_METADATA: Record<string, ReportMeta[]> = {
  FINANCIAL: [
    {
      id: 'profit_loss',
      name: { ar: 'قائمة الأرباح والخسائر', en: 'Income Statement (P&L)' },
      description: { ar: 'ملخص الإيرادات والمصروفات والأرباح التشغيلية خلال فترة زمنية محددة.', en: 'Summary of revenues, expenses, and net profit over a specified period.' }
    },
    {
      id: 'balance_sheet',
      name: { ar: 'الميزانية العمومية الختامية', en: 'Balance Sheet Statement' },
      description: { ar: 'المركز المالي للشركة ويوضح الأصول والالتزامات وحقوق الملكية.', en: 'Company financial position showing assets, liabilities, and equity.' }
    },
    {
      id: 'cash_flow',
      name: { ar: 'قائمة التدفقات النقدية', en: 'Cash Flow Statement' },
      description: { ar: 'تقرير التدفقات النقدية من الأنشطة التشغيلية والاستثمارية والتمويلية.', en: 'Cash Flow Statement from operating, investing, and financing activities.' }
    },
    {
      id: 'comparative_balance_sheet',
      name: { ar: 'الميزانية العمومية المقارنة', en: 'Comparative Balance Sheet' },
      description: { ar: 'مقارنة أرقام الميزانية العمومية للفترة الحالية بنفس الفترة للعام السابق.', en: 'Comparative balance sheet comparing current period with prior year same period.' }
    },
    {
      id: 'comparative_profit_loss',
      name: { ar: 'قائمة الأرباح والخسائر المقارنة', en: 'Comparative Profit & Loss' },
      description: { ar: 'مقارنة الإيرادات والمصروفات للفترة الحالية بنفس الفترة للعام السابق.', en: 'Comparative income statement comparing current period with prior year same period.' }
    }
  ],
  GL: [
    {
      id: 'general_ledger',
      name: { ar: 'دفتر الأستاذ العام تفصيلي', en: 'Detailed General Ledger' },
      description: { ar: 'كشف تفصيلي بحركات الحسابات المالية وقيود اليومية المصاحبة لها.', en: 'Detailed transaction logs for ledger accounts and journal entries.' }
    },
    {
      id: 'trial_balance',
      name: { ar: 'ميزان المراجعة بالأرصدة', en: 'Trial Balance Sheet' },
      description: { ar: 'ميزان مراجعة يلخص الأرصدة الافتتاحية والحركات والأرصدة الختامية لجميع الحسابات.', en: 'Trial balance summarizing opening balances, movements, and closing balances.' }
    },
    {
      id: 'journal_entries_report',
      name: { ar: 'دفتر اليومية العامة', en: 'General Journal Listing' },
      description: { ar: 'تقرير تفصيلي لقيود اليومية العامة المستحقة والمرحلة والملغاة.', en: 'Detailed report of general journal entries and related account lines.' }
    },
    {
      id: 'comparative_trial_balance',
      name: { ar: 'ميزان المراجعة المقارن', en: 'Comparative Trial Balance' },
      description: { ar: 'مقارنة حركات وأرصدة ميزان المراجعة للفترة الحالية بالعام السابق.', en: 'Comparative trial balance comparing account balances with prior year same period.' }
    }
  ],
  AR: [
    {
      id: 'customer_debts',
      name: { ar: 'تقرير مديونية العملاء الإجمالي', en: 'Customer Debts Balances' },
      description: { ar: 'أرصدة حسابات العملاء المستحقة وإجمالي المديونيات المعلقة.', en: 'Outstanding customer account balances and total unpaid debts.' }
    },
    {
      id: 'customer_statement',
      name: { ar: 'كشف حساب عميل تفصيلي', en: 'Customer Account Statement' },
      description: { ar: 'كشف حركات تفصيلي لعميل محدد يوضح الفواتير والسندات والمدفوعات والمتبقي.', en: 'Detailed statement for a customer showing invoices, receipts, and balance.' }
    }
  ],
  AP: [
    {
      id: 'supplier_debts',
      name: { ar: 'تقرير مديونية الموردين الإجمالي', en: 'Supplier Debts Balances' },
      description: { ar: 'أرصدة حسابات الموردين المستحقة والالتزامات المالية القائمة للشركة.', en: 'Outstanding supplier balances and company accounts payable obligations.' }
    },
    {
      id: 'supplier_statement',
      name: { ar: 'كشف حساب مورد تفصيلي', en: 'Supplier Account Statement' },
      description: { ar: 'كشف حركات تفصيلي لمورد محدد يوضح الفواتير وسندات الصرف والخصومات.', en: 'Detailed statement for a supplier showing invoices, payments, and balance.' }
    }
  ],
  SALES: [
    {
      id: 'sales',
      name: { ar: 'تقرير المبيعات التفصيلي', en: 'Detailed Sales Invoices' },
      description: { ar: 'تقرير تفصيلي بمبيعات الفترات يشمل الكميات والخصومات والضرائب وصافي المبيعات.', en: 'Detailed invoice sales report including quantities, discounts, and net totals.' }
    },
    {
      id: 'sales_returns',
      name: { ar: 'تقرير مردودات المبيعات التفصيلي', en: 'Sales Returns Sheet' },
      description: { ar: 'سجل مرتجعات المبيعات والكميات المرجعة وأثرها المالي.', en: 'Log of sales returns, returned quantities, and their financial impact.' }
    }
  ],
  PURCHASES: [
    {
      id: 'purchase',
      name: { ar: 'تقرير المشتريات التفصيلي', en: 'Detailed Purchases' },
      description: { ar: 'تقرير تفصيلي بمشتريات الفترات من فواتير الشراء والخصومات الممنوحة.', en: 'Detailed purchases report tracking items bought, tax, and costs.' }
    },
    {
      id: 'purchase_returns',
      name: { ar: 'تقرير مردودات المشتريات التفصيلي', en: 'Purchase Returns Sheet' },
      description: { ar: 'سجل مرتجعات المشتريات للكميات المرجعة إلى الموردين وتسوية أرصدتهم.', en: 'Log of purchases returned to suppliers and balance adjustments.' }
    }
  ],
  INVENTORY: [
    {
      id: 'inventory',
      name: { ar: 'تقرير تقييم المخزون العام', en: 'Inventory Valuation' },
      description: { ar: 'تقييم قيمة المخزون الحالي بناءً على متوسط سعر التكلفة الفعلي للوحدة.', en: 'Valuation of on-hand inventory based on weighted average cost.' }
    },
    {
      id: 'low_stock',
      name: { ar: 'تقرير نواقص البضاعة', en: 'Low Stock Level Alert' },
      description: { ar: 'قائمة بالأصناف التي انخفض رصيدها عن الحد الأدنى لإعادة الطلب.', en: 'List of items that fell below minimum reorder point.' }
    },
    {
      id: 'best_selling',
      name: { ar: 'الأصناف الأكثر مبيعاً', en: 'Best Selling Items' },
      description: { ar: 'تحليل الأصناف الأكثر طلباً بناءً على كميات وقيم المبيعات المحققة.', en: 'Analysis of top-performing items based on volume and sales.' }
    },
    {
      id: 'profit_by_product',
      name: { ar: 'تقرير أرباح الأصناف المباعة', en: 'Profit by Item' },
      description: { ar: 'حساب ربحية كل صنف مباع بناءً على مقارنة سعر البيع بسعر تكلفته.', en: 'Profitability analysis showing revenues vs. cost price per item.' }
    },
    {
      id: 'stock_card',
      name: { ar: 'كارت حركة الصنف التفصيلي', en: 'Detailed Stock Card' },
      description: { ar: 'سجل حركات وارد وصادر صنف محدد وكميات التغيير وأثرها على رصيده.', en: 'Detailed ledger of inbound/outbound movements for a single item.' }
    },
    {
      id: 'waste',
      name: { ar: 'تقرير تالف ومفقودات المخزون', en: 'Inventory Waste report' },
      description: { ar: 'سجل الأصناف التالفة أو المفقودة وتأثيرها المالي على حساب الخسائر.', en: 'Log of damaged or lost items and their impact on write-offs.' }
    },
    {
      id: 'warehouse_stock',
      name: { ar: 'تقرير أرصدة المستودعات التفصيلي', en: 'Detailed Warehouse Stocks' },
      description: { ar: 'تقرير يوضح توزيع الأصناف وكمياتها المتاحة عبر المستودعات المختلفة.', en: 'Report showing stock quantities distributed across multiple warehouses.' }
    },
    {
      id: 'warehouse_movements',
      name: { ar: 'تقرير حركات التحويل المخزني', en: 'Warehouse Transfer Log' },
      description: { ar: 'سجل التحويلات المخزنية الصادرة والواردة بين الفروع والمخازن.', en: 'Log of stock transfers between company branches and warehouses.' }
    },
    {
      id: 'inventory_valuation_warehouse',
      name: { ar: 'تقرير تقييم المخزون للمستودع', en: 'Warehouse Valuation report' },
      description: { ar: 'تقييم قيمة البضاعة المتاحة في مستودع محدد بسعر التكلفة.', en: 'Valuation of inventory housed in a specific warehouse at cost.' }
    }
  ],
  CASH: [
    {
      id: 'cashbox',
      name: { ar: 'تقرير حركة الصندوق والنقدية', en: 'Cashbox Ledger Report' },
      description: { ar: 'حركات المقبوضات والمدفوعات التشغيلية لصندوق النقدية وحسابات البنك.', en: 'Cash ledger showing receipts, payments, and running cash balances.' }
    }
  ],
  ASSETS: [
    {
      id: 'fixed_assets',
      name: { ar: 'تقرير الأصول الثابتة والاهلاكات', en: 'Fixed Assets Ledger' },
      description: { ar: 'الأصول الثابتة وقيمتها الدفترية ونسب الإهلاك الحالية للأصول المادية.', en: 'Fixed assets register tracking book value and depreciation schedules.' }
    }
  ],
  EXPENSES: [
    {
      id: 'expenses',
      name: { ar: 'تقرير المصاريف التشغيلية', en: 'Operational Expenses Report' },
      description: { ar: 'كشف بالمصروفات التشغيلية الموزعة حسب مراكز التكلفة والحسابات الرئيسية.', en: 'Operating expenses report broken down by account classification.' }
    }
  ],
  TAX: [
    {
      id: 'vat_summary',
      name: { ar: 'خلاصة ضريبة القيمة المضافة', en: 'VAT Summary Report' },
      description: { ar: 'ملخص إجمالي لضريبة القيمة المضافة المدفوعة والمحصلة وصافي الضريبة.', en: 'VAT summary report showing input, output, and net tax payable.' }
    },
    {
      id: 'vat_detail',
      name: { ar: 'كشف تفاصيل ضريبة القيمة المضافة', en: 'VAT Detail Report' },
      description: { ar: 'سجل تفصيلي للفواتير والمستندات الخاضعة للضريبة وقيمة الضريبة المسجلة.', en: 'Detailed log of tax-bearing sales and purchase invoices.' }
    }
  ]
};

export const VALID_REPORT_IDS = Object.values(REPORT_METADATA).flatMap(cat => cat.map(r => r.id));

export function isValidReportId(id: string): boolean {
  return VALID_REPORT_IDS.includes(id);
}
