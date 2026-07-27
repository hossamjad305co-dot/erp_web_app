// src/services/reports/report-list.ts
// Phase 9 Authoritative Report Catalog & Metadata Registry

export interface ReportMeta {
  id: string;
  categoryKey: 'FOR_MY_ACCOUNTANT' | 'BUSINESS_OVERVIEW' | 'ACCOUNTANT' | string;
  name: {
    ar: string;
    en: string;
  };
  description: {
    ar: string;
    en: string;
  };
  createdBy?: 'System' | 'Admin';
  isSystem?: boolean;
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
  | 'tax'
  | 'briefcase'
  | 'calculator'
  | 'user-check';

export interface ReportCategoryMeta {
  key: string;
  name: {
    ar: string;
    en: string;
  };
  icon: ReportCategoryIcon;
}

export const PHASE9_CATEGORIES: ReportCategoryMeta[] = [
  { key: 'FOR_MY_ACCOUNTANT', name: { ar: 'لأجل محاسبي', en: 'For My Accountant' }, icon: 'calculator' },
  { key: 'BUSINESS_OVERVIEW', name: { ar: 'نظرة عامة على الأعمال', en: 'Business Overview' }, icon: 'briefcase' },
  { key: 'ACCOUNTANT', name: { ar: 'المحاسب', en: 'Accountant' }, icon: 'user-check' },
  { key: 'CRM', name: { ar: 'إدارة علاقات العملاء', en: 'CRM & Pipeline' }, icon: 'briefcase' },
  { key: 'SALES_CUSTOMERS', name: { ar: 'المبيعات والعملاء', en: 'Sales & Customers' }, icon: 'ar' },
  { key: 'SALES', name: { ar: 'المبيعات والربحية', en: 'Sales & Profitability' }, icon: 'sales' },
  { key: 'WHO_OWES_YOU', name: { ar: 'من يدين لك', en: 'Who Owes You' }, icon: 'ar' },
  { key: 'RECEIVABLES', name: { ar: 'الحسابات المدينة', en: 'Receivables' }, icon: 'ar' },
  { key: 'PAYMENTS_RECEIVED', name: { ar: 'الدفعات المستلمة', en: 'Payments Received' }, icon: 'cash' },
  { key: 'RECURRING_INVOICES', name: { ar: 'الفواتير الدوريّة', en: 'Recurring Invoices' }, icon: 'sales' }
];

export const PHASE9_REPORT_CATALOG: ReportMeta[] = [
  // --------------------------------------------------------------------------
  // FOR MY ACCOUNTANT (14 Reports)
  // --------------------------------------------------------------------------
  {
    id: 'account_list',
    categoryKey: 'FOR_MY_ACCOUNTANT',
    name: { ar: 'قائمة الحسابات', en: 'Account List' },
    description: { ar: 'دليل كامل بجميع الحسابات المالية وطبيعتها وأرصدتها الحالية.', en: 'Complete Chart of Accounts directory with normal balance and current balances.' },
    createdBy: 'System',
    isSystem: true
  },
  {
    id: 'balance_sheet_for_accountant',
    categoryKey: 'FOR_MY_ACCOUNTANT',
    name: { ar: 'الميزانية العمومية', en: 'Balance Sheet' },
    description: { ar: 'قائمة المركز المالي للمحاسب توضح الأصول والالتزامات وحقوق الملكية.', en: 'Financial position statement detailing assets, liabilities, and equity.' },
    createdBy: 'System',
    isSystem: true
  },
  {
    id: 'balance_sheet_comp_for_accountant',
    categoryKey: 'FOR_MY_ACCOUNTANT',
    name: { ar: 'الميزانية العمومية المقارنة', en: 'Balance Sheet Comparison' },
    description: { ar: 'مقارنة الميزانية العمومية بالفترات السابقة لبيان التغيرات الهيكلية.', en: 'Balance sheet comparing current balances against prior fiscal periods.' },
    createdBy: 'System',
    isSystem: true
  },
  {
    id: 'cash_flow_for_accountant',
    categoryKey: 'FOR_MY_ACCOUNTANT',
    name: { ar: 'قائمة التدفقات النقدية', en: 'Statement of Cash Flows' },
    description: { ar: 'التدفقات النقدية من الأنشطة التشغيلية والاستثمارية والتمويلية.', en: 'Cash flows from operating, investing, and financing activities.' },
    createdBy: 'System',
    isSystem: true
  },
  {
    id: 'general_ledger_for_accountant',
    categoryKey: 'FOR_MY_ACCOUNTANT',
    name: { ar: 'دفتر الأستاذ العام', en: 'General Ledger' },
    description: { ar: 'سجل حركات دفتر الأستاذ العام المقيدة على جميع الحسابات.', en: 'Complete ledger transaction record for all system accounts.' },
    createdBy: 'System',
    isSystem: true
  },
  {
    id: 'journal_for_accountant',
    categoryKey: 'FOR_MY_ACCOUNTANT',
    name: { ar: 'دفتر اليومية', en: 'Journal' },
    description: { ar: 'عرض متسلسل لقيود اليومية المقيدة والمرحلة مرتبة بحسب التاريخ.', en: 'Chronological listing of posted and reversed journal entries.' },
    createdBy: 'System',
    isSystem: true
  },
  {
    id: 'recurring_templates_for_accountant',
    categoryKey: 'FOR_MY_ACCOUNTANT',
    name: { ar: 'قائمة القوالب المتكررة', en: 'Recurring Template List' },
    description: { ar: 'قوالب القيود المالية الدورية والمتكررة المعتمدة في النظام.', en: 'Registry of configured recurring journal templates and schedules.' },
    createdBy: 'System',
    isSystem: true
  },
  {
    id: 'profit_loss_for_accountant',
    categoryKey: 'FOR_MY_ACCOUNTANT',
    name: { ar: 'قائمة الأرباح والخسائر', en: 'Profit and Loss' },
    description: { ar: 'نتائج الأعمال من الإيرادات والمصروفات وصافي الربح للفترة.', en: 'Income statement summarizing revenue, expenses, and net income.' },
    createdBy: 'System',
    isSystem: true
  },
  {
    id: 'profit_loss_by_tag',
    categoryKey: 'FOR_MY_ACCOUNTANT',
    name: { ar: 'الأرباح والخسائر حسب المجموعة', en: 'Profit and Loss by Tag Group' },
    description: { ar: 'الأرباح والخسائر مقسمة ومجمعة حسب الوسوم والمجموعات الإدارية.', en: 'Profit and Loss broken down by custom tags and analytical dimensions.' },
    createdBy: 'System',
    isSystem: true
  },
  {
    id: 'profit_loss_comp_for_accountant',
    categoryKey: 'FOR_MY_ACCOUNTANT',
    name: { ar: 'الأرباح والخسائر المقارنة', en: 'Profit and Loss Comparison' },
    description: { ar: 'مقارنة الأرباح والخسائر للفترة الحالية بنفس الفترة للعام السابق.', en: 'Income statement comparing current period against historical comparative period.' },
    createdBy: 'System',
    isSystem: true
  },
  {
    id: 'recent_transactions_for_accountant',
    categoryKey: 'FOR_MY_ACCOUNTANT',
    name: { ar: 'العمليات الأخيرة', en: 'Recent Transactions' },
    description: { ar: 'أحدث الحركات المالية والقيود المنفذة خلال الأيام الأخيرة.', en: 'Log of recently posted financial transactions and source document entries.' },
    createdBy: 'System',
    isSystem: true
  },
  {
    id: 'reconciliation_reports_for_accountant',
    categoryKey: 'FOR_MY_ACCOUNTANT',
    name: { ar: 'تقارير التسوية', en: 'Reconciliation Reports' },
    description: { ar: 'تقارير مطابقة الأرصدة وتسوية ميزان المراجعة والميزانية العمومية.', en: 'Reconciliation verification logs for ledger balances and financial controls.' },
    createdBy: 'System',
    isSystem: true
  },
  {
    id: 'trial_balance_for_accountant',
    categoryKey: 'FOR_MY_ACCOUNTANT',
    name: { ar: 'ميزان المراجعة', en: 'Trial Balance' },
    description: { ar: 'ميزان المراجعة بالأرصدة والحركات لضمان توازن المدين والدائن.', en: 'Trial balance validating debit and credit equality across accounts.' },
    createdBy: 'System',
    isSystem: true
  },
  {
    id: 'transactions_by_date',
    categoryKey: 'FOR_MY_ACCOUNTANT',
    name: { ar: 'قائمة الحركات حسب التاريخ', en: 'Transaction List by Date' },
    description: { ar: 'قائمة شاملة بجميع المعاملات المالية مرتبة تسلسلياً حسب التاريخ.', en: 'Comprehensive chronological audit trail of all posted financial items.' },
    createdBy: 'System',
    isSystem: true
  },

  // --------------------------------------------------------------------------
  // BUSINESS OVERVIEW (5 Reports)
  // --------------------------------------------------------------------------
  {
    id: 'profit_loss_biz',
    categoryKey: 'BUSINESS_OVERVIEW',
    name: { ar: 'قائمة الأرباح والخسائر', en: 'Profit and Loss' },
    description: { ar: 'ملخص الأداء المالي والربحية للإدارة العامة وأصحاب القرار.', en: 'Executive overview of revenue, cost of sales, and operating profitability.' },
    createdBy: 'System',
    isSystem: true
  },
  {
    id: 'cash_flow_biz',
    categoryKey: 'BUSINESS_OVERVIEW',
    name: { ar: 'قائمة التدفقات النقدية', en: 'Cash Flow Statement' },
    description: { ar: 'ملخص حركة النقدية والمقبوضات والمدفوعات التشغيلية للمنشأة.', en: 'Executive summary of net cash movement and liquidity position.' },
    createdBy: 'System',
    isSystem: true
  },
  {
    id: 'balance_sheet_biz',
    categoryKey: 'BUSINESS_OVERVIEW',
    name: { ar: 'الميزانية العمومية', en: 'Balance Sheet' },
    description: { ar: 'ملخص المركز المالي وموجودات والتمويل الخاص بالشركة.', en: 'High-level executive overview of assets, liabilities, and equity.' },
    createdBy: 'System',
    isSystem: true
  },
  {
    id: 'business_performance_ratios',
    categoryKey: 'BUSINESS_OVERVIEW',
    name: { ar: 'نسب الأداء المالي', en: 'Business Performance Ratios' },
    description: { ar: 'مؤشرات الأداء المالي الكلية (السيولة، الربحية، المديونية، كفاءة الأصول).', en: 'Financial ratio analysis covering liquidity, profitability, debt, and asset efficiency.' },
    createdBy: 'System',
    isSystem: true
  },
  {
    id: 'movement_of_equity',
    categoryKey: 'BUSINESS_OVERVIEW',
    name: { ar: 'قائمة التغيرات في حقوق الملكية', en: 'Movement of Equity' },
    description: { ar: 'حركة حقوق الملكية ورأس المال والأرباح المبقاة والتوزيعات خلال الفترة.', en: 'Statement tracking capital movements, retained earnings, and equity changes.' },
    createdBy: 'System',
    isSystem: true
  },

  // --------------------------------------------------------------------------
  // ACCOUNTANT (6 Reports)
  // --------------------------------------------------------------------------
  {
    id: 'account_transactions',
    categoryKey: 'ACCOUNTANT',
    name: { ar: 'حركات الحساب المالية', en: 'Account Transactions' },
    description: { ar: 'كشف تفصيلي بحركات حساب مالي محدد مع الأرصدة التراكمية.', en: 'Detailed movement history and running balance for a specific account.' },
    createdBy: 'System',
    isSystem: true
  },
  {
    id: 'account_type_summary',
    categoryKey: 'ACCOUNTANT',
    name: { ar: 'ملخص أنواع الحسابات', en: 'Account Type Summary' },
    description: { ar: 'ملخص الأرصدة الإجمالية مجمعة بحسب نوع الحساب في شجرة الحسابات.', en: 'Aggregated balance summary categorized by account classification type.' },
    createdBy: 'System',
    isSystem: true
  },
  {
    id: 'general_ledger_acct',
    categoryKey: 'ACCOUNTANT',
    name: { ar: 'دفتر الأستاذ العام', en: 'General Ledger' },
    description: { ar: 'دفتر الأستاذ العام المهني للمحاسب لمراجعة الحركات والأرصدة.', en: 'Standard General Ledger statement for accounting review and verification.' },
    createdBy: 'System',
    isSystem: true
  },
  {
    id: 'detailed_general_ledger',
    categoryKey: 'ACCOUNTANT',
    name: { ar: 'دفتر الأستاذ التفصيلي', en: 'Detailed General Ledger' },
    description: { ar: 'دفتر أستاذ تفصيلي يشمل القيود المرجعية والمستندات ومراكز التكلفة.', en: 'Comprehensive ledger detailing line notes, cost centers, and references.' },
    createdBy: 'System',
    isSystem: true
  },
  {
    id: 'journal_report_acct',
    categoryKey: 'ACCOUNTANT',
    name: { ar: 'تقرير قيود اليومية', en: 'Journal Report' },
    description: { ar: 'تقرير قيود اليومية التفصيلي مجمع برقم القيد والحركات المالية.', en: 'Journal entries report grouped by entry number with line breakdown.' },
    createdBy: 'System',
    isSystem: true
  },
  {
    id: 'trial_balance_acct',
    categoryKey: 'ACCOUNTANT',
    name: { ar: 'ميزان المراجعة', en: 'Trial Balance' },
    description: { ar: 'ميزان المراجعة بالمجاميع والأرصدة لجميع حسابات الشجرة.', en: 'Full Trial Balance report showing totals and net balances.' },
    createdBy: 'System',
    isSystem: true
  },
  // --------------------------------------------------------------------------
  // PHASE 10 CRM & SALES REPORTS (21 Reports)
  // --------------------------------------------------------------------------
  { id: 'crm_pipeline_by_stage', categoryKey: 'CRM', name: { ar: 'خط أنابيب المبيعات حسب المرحلة', en: 'CRM Pipeline by Stage' }, description: { ar: 'تقرير يوضح توزيع فرص المبيعات عبر المراحل المختلفة.', en: 'Opportunity distribution across pipeline stages.' }, isSystem: true },
  { id: 'opportunity_forecast', categoryKey: 'CRM', name: { ar: 'توقعات الفرص التنافسية', en: 'Opportunity Forecast' }, description: { ar: 'توقعات الإيرادات الموزونة بحسب الاحتمال تاريخ الإغلاق المتوقع.', en: 'Weighted revenue forecasts based on stage probabilities.' }, isSystem: true },
  { id: 'lead_conversion_summary', categoryKey: 'CRM', name: { ar: 'ملخص تحويل العملاء المحتملين', en: 'Lead Conversion Summary' }, description: { ar: 'معدلات تحويل العملاء المحتملين لعملاء دائمين وفرص جديدة.', en: 'Lead conversion velocity and success rates.' }, isSystem: true },
  { id: 'won_lost_opportunities', categoryKey: 'CRM', name: { ar: 'الفرص الفائزة والمفقودة', en: 'Won and Lost Opportunities' }, description: { ar: 'تحليل الفرص الرابحة والخاسرة وأسباب الفوز والخسارة.', en: 'Analysis of won vs lost opportunities and reasons.' }, isSystem: true },
  { id: 'sales_activities_by_owner', categoryKey: 'CRM', name: { ar: 'أنشطة المبيعات حسب المسؤول', en: 'Sales Activities by Owner' }, description: { ar: 'مكالمات واجتماعات وملاحظات فريق المبيعات.', en: 'Sales team interaction logs and activity rates.' }, isSystem: true },
  { id: 'followup_overdue_tasks', categoryKey: 'CRM', name: { ar: 'المهام المتابعة والمتأخرة', en: 'Follow-up and Overdue Tasks' }, description: { ar: 'المهام المعلقة والمتأخرة الموكلة لممثلي المبيعات.', en: 'Pending and overdue task tracking by assignee.' }, isSystem: true },
  { id: 'crm_quote_conversion', categoryKey: 'CRM', name: { ar: 'تحويل الفرص إلى عروض وأوامر', en: 'CRM-to-Quote/Invoice Conversion' }, description: { ar: 'تتبع تحويل فرص CRM إلى عروض أسعار وفواتير مبيعات.', en: 'Pipeline to financial quotation conversion rates.' }, isSystem: true },
  { id: 'customer_360_summary', categoryKey: 'CRM', name: { ar: 'ملخص أنشطة العميل 360', en: 'Customer 360 Activity Summary' }, description: { ar: 'عرض شامل لجميع تفاعلات ومعاملات وقيم العميل.', en: 'Unified 360 view of customer interactions and sales.' }, isSystem: true },

  { id: 'estimates_progress_invoicing', categoryKey: 'SALES_CUSTOMERS', name: { ar: 'ملخص عروض الأسعار والفلترة حسب العميل', en: 'Estimates & Progress Invoicing Summary by Customer' }, description: { ar: 'تتبع عروض الأسعار ونسب الفوترة المرحلية المنجزة.', en: 'Estimates and progress billing stage breakdown.' }, isSystem: true },
  { id: 'customer_contact_list', categoryKey: 'SALES_CUSTOMERS', name: { ar: 'قائمة جهات اتصال العملاء', en: 'Customer Contact List' }, description: { ar: 'دليل كامل ببيانات اتصال العملاء والسقوف الائتمانية.', en: 'Complete customer contact directory and credit terms.' }, isSystem: true },
  { id: 'sales_by_customer_summary', categoryKey: 'SALES_CUSTOMERS', name: { ar: 'ملخص المبيعات حسب العميل', en: 'Sales by Customer Summary' }, description: { ar: 'إجمالي قيمة المبيعات وعدد الفواتير لكل عميل.', en: 'Summary sales volume and invoice count per customer.' }, isSystem: true },
  { id: 'deposit_detail', categoryKey: 'SALES_CUSTOMERS', name: { ar: 'تفاصيل الدفعات المقدمة', en: 'Deposit Detail' }, description: { ar: 'الدفعات المقدمة المستلمة والتطبيقات على الفواتير.', en: 'Customer advances and invoice applications.' }, isSystem: true },
  { id: 'estimates_by_customer', categoryKey: 'SALES_CUSTOMERS', name: { ar: 'عروض الأسعار حسب العميل', en: 'Estimates by Customer' }, description: { ar: 'قائمة عروض الأسعار وحالاتها لكل عميل.', en: 'Quotations and acceptance status grouped by customer.' }, isSystem: true },
  { id: 'product_service_list', categoryKey: 'SALES_CUSTOMERS', name: { ar: 'قائمة المنتجات والخدمات', en: 'Product/Service List' }, description: { ar: 'كتالوج المنتجات والخدمات والأسعار والمخزون الحالي.', en: 'Product master directory with prices and stock.' }, isSystem: true },
  { id: 'sales_by_product_summary', categoryKey: 'SALES_CUSTOMERS', name: { ar: 'ملخص المبيعات حسب المنتج/الخدمة', en: 'Sales by Product/Service Summary' }, description: { ar: 'الكميات والمبالغ المباعة من كل منتج أو خدمة.', en: 'Aggregated quantities and revenues by item.' }, isSystem: true },
  { id: 'transactions_by_tag_group', categoryKey: 'SALES_CUSTOMERS', name: { ar: 'قائمة المعاملات حسب الوسوم', en: 'Transaction List by Tag Group' }, description: { ar: 'المعاملات المصنفة بحسب الوسوم ووسوم المبيعات.', en: 'Transactions tagged by campaign or classification tag.' }, isSystem: true },

  { id: 'sales_by_customer_detailed', categoryKey: 'SALES', name: { ar: 'المبيعات حسب العميل تفصيلي', en: 'Sales by Customer' }, description: { ar: 'تفاصيل فواتير المبيعات لكل عميل.', en: 'Detailed sales invoices broken down by customer.' }, isSystem: true },
  { id: 'sales_by_item_detailed', categoryKey: 'SALES', name: { ar: 'المبيعات حسب الصنف تفصيلي', en: 'Sales by Item' }, description: { ar: 'تفاصيل بنود الصنف المباعة في فواتير المبيعات.', en: 'Item level breakdown of invoice sales.' }, isSystem: true },
  { id: 'sales_by_salesperson', categoryKey: 'SALES', name: { ar: 'المبيعات حسب مندوب المبيعات', en: 'Sales by Sales Person' }, description: { ar: 'مبيعات وإنجازات مندوبي المبيعات.', en: 'Sales performance and invoice totals by sales rep.' }, isSystem: true },
  { id: 'sales_summary_overall', categoryKey: 'SALES', name: { ar: 'ملخص المبيعات الإجمالي', en: 'Sales Summary' }, description: { ar: 'ملخص إجمالي المبيعات والخصومات والضرائب والربح.', en: 'Total revenue, discounts, tax, and gross sales.' }, isSystem: true },
  { id: 'profit_by_item', categoryKey: 'SALES', name: { ar: 'الربحية حسب الصنف', en: 'Profit By Item' }, description: { ar: 'هامش الربح لكل صنف (تظهر حالة غير متاح إن غاب التكلفة).', en: 'Profit margin per item (displays explicit unavailable state if cost missing).' }, isSystem: true }
];

export const REPORT_CATEGORIES: ReportCategoryMeta[] = [
  ...PHASE9_CATEGORIES,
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
  FOR_MY_ACCOUNTANT: PHASE9_REPORT_CATALOG.filter(r => r.categoryKey === 'FOR_MY_ACCOUNTANT'),
  BUSINESS_OVERVIEW: PHASE9_REPORT_CATALOG.filter(r => r.categoryKey === 'BUSINESS_OVERVIEW'),
  ACCOUNTANT: PHASE9_REPORT_CATALOG.filter(r => r.categoryKey === 'ACCOUNTANT'),
  FINANCIAL: [
    {
      id: 'profit_loss',
      categoryKey: 'FINANCIAL',
      name: { ar: 'قائمة الأرباح والخسائر', en: 'Income Statement (P&L)' },
      description: { ar: 'ملخص الإيرادات والمصروفات والأرباح التشغيلية خلال فترة زمنية محددة.', en: 'Summary of revenues, expenses, and net profit over a specified period.' }
    },
    {
      id: 'balance_sheet',
      categoryKey: 'FINANCIAL',
      name: { ar: 'الميزانية العمومية الختامية', en: 'Balance Sheet Statement' },
      description: { ar: 'المركز المالي للشركة ويوضح الأصول والالتزامات وحقوق الملكية.', en: 'Company financial position showing assets, liabilities, and equity.' }
    },
    {
      id: 'cash_flow',
      categoryKey: 'FINANCIAL',
      name: { ar: 'قائمة التدفقات النقدية', en: 'Cash Flow Statement' },
      description: { ar: 'تقرير التدفقات النقدية من الأنشطة التشغيلية والاستثمارية والتمويلية.', en: 'Cash Flow Statement from operating, investing, and financing activities.' }
    },
    {
      id: 'comparative_balance_sheet',
      categoryKey: 'FINANCIAL',
      name: { ar: 'الميزانية العمومية المقارنة', en: 'Comparative Balance Sheet' },
      description: { ar: 'مقارنة أرقام الميزانية العمومية للفترة الحالية بنفس الفترة للعام السابق.', en: 'Comparative balance sheet comparing current period with prior year same period.' }
    },
    {
      id: 'comparative_profit_loss',
      categoryKey: 'FINANCIAL',
      name: { ar: 'قائمة الأرباح والخسائر المقارنة', en: 'Comparative Profit & Loss' },
      description: { ar: 'مقارنة الإيرادات والمصروفات للفترة الحالية بنفس الفترة للعام السابق.', en: 'Comparative income statement comparing current period with prior year same period.' }
    }
  ],
  WHO_OWES_YOU: [
    {
      id: 'ar_aging_summary_who_owes_you',
      categoryKey: 'WHO_OWES_YOU',
      name: { ar: 'ملخص أعمار الديون (من يدين لك)', en: 'Accounts Receivable Aging Summary' },
      description: { ar: 'ملخص تحليلي لفترات استحقاق ديون العملاء وأعمار الفواتير غير المسددة.', en: 'Summary of customer debt due dates and unpaid invoice aging buckets.' }
    },
    {
      id: 'collections_report',
      categoryKey: 'WHO_OWES_YOU',
      name: { ar: 'تقرير التحصيلات', en: 'Collections Report' },
      description: { ar: 'تقرير التحصيلات ومتابعة وعود الدفع والإجراءات القادمة للعملاء.', en: 'Collections tracking report detailing customer payment promises and follow-ups.' }
    },
    {
      id: 'customer_balance_summary_who_owes_you',
      categoryKey: 'WHO_OWES_YOU',
      name: { ar: 'ملخص أرصدة العملاء (من يدين لك)', en: 'Customer Balance Summary' },
      description: { ar: 'ملخص شامل لأرصدة العملاء والذمم المدينة المتبقية.', en: 'Comprehensive customer balance summary detailing outstanding receivables.' }
    },
    {
      id: 'invoice_list',
      categoryKey: 'WHO_OWES_YOU',
      name: { ar: 'قائمة الفواتير', en: 'Invoice List' },
      description: { ar: 'قائمة جميع فواتير المبيعات الصادرة وحالات سدادها.', en: 'Listing of all issued sales invoices and payment settlement statuses.' }
    },
    {
      id: 'invoices_and_received_payments',
      categoryKey: 'WHO_OWES_YOU',
      name: { ar: 'الفواتير والدفعات المستلمة', en: 'Invoices and Received Payments' },
      description: { ar: 'مطابقة الفواتير الصادرة بالدفعات والمقبوضات المستلمة.', en: 'Reconciliation of issued sales invoices with payments received.' }
    },
    {
      id: 'open_invoices',
      categoryKey: 'WHO_OWES_YOU',
      name: { ar: 'الفواتير المفتوحة', en: 'Open Invoices' },
      description: { ar: 'تقرير الفواتير غير المسددة والمسددة جزئياً المستحقة للتحصيل.', en: 'Unpaid and partially paid sales invoices eligible for collection.' }
    },
    {
      id: 'statement_list',
      categoryKey: 'WHO_OWES_YOU',
      name: { ar: 'قائمة كشوفات الحسابات', en: 'Statement List' },
      description: { ar: 'سجل وقائمة كشوفات حسابات العملاء المصدرة.', en: 'Registry and list of generated customer statement sheets.' }
    }
  ],
  RECEIVABLES: [
    {
      id: 'ar_aging_summary_receivables',
      categoryKey: 'RECEIVABLES',
      name: { ar: 'ملخص أعمار الديون (مدينة)', en: 'AR Aging Summary' },
      description: { ar: 'ملخص أعمار الحسابات المدينة حسب الشرائح الزمنية.', en: 'AR aging summary categorizing debt balances across aging buckets.' }
    },
    {
      id: 'ar_aging_details',
      categoryKey: 'RECEIVABLES',
      name: { ar: 'تفاصيل أعمار الديون', en: 'AR Aging Details' },
      description: { ar: 'تقرير تفصيلي بالفواتير المستحقة مع أعمار الديون لكل فاتورة.', en: 'Detailed breakdown of open invoices with invoice-level aging.' }
    },
    {
      id: 'invoice_details',
      categoryKey: 'RECEIVABLES',
      name: { ar: 'تفاصيل الفاتورة', en: 'Invoice Details' },
      description: { ar: 'تفاصيل بنود وقيم وفئات فواتير المبيعات.', en: 'Detailed invoice line items, prices, discounts, and taxes.' }
    },
    {
      id: 'quote_details',
      categoryKey: 'RECEIVABLES',
      name: { ar: 'تفاصيل عروض الأسعار', en: 'Quote Details' },
      description: { ar: 'سجل وتفاصيل عروض الأسعار الصادرة للعملاء.', en: 'Detailed view of sales quotes issued to prospective clients.' }
    },
    {
      id: 'customer_balance_summary_receivables',
      categoryKey: 'RECEIVABLES',
      name: { ar: 'ملخص أرصدة العملاء (مدينة)', en: 'Customer Balance Summary' },
      description: { ar: 'كشف ملخص أرصدة الذمم المدينة للعملاء.', en: 'Summary statement of customer accounts receivable balances.' }
    },
    {
      id: 'receivable_summary',
      categoryKey: 'RECEIVABLES',
      name: { ar: 'ملخص الذمم المدينة', en: 'Receivable Summary' },
      description: { ar: 'إجمالي وملخص الذمم المدينة حسب العملاء وفئاتهم.', en: 'Total receivables summary categorized by customer classification.' }
    },
    {
      id: 'receivable_details',
      categoryKey: 'RECEIVABLES',
      name: { ar: 'تفاصيل الذمم المدينة', en: 'Receivable Details' },
      description: { ar: 'تفاصيل حركات الذمم المدينة والقيود المؤثرة عليها.', en: 'Detailed transaction lines affecting accounts receivable subledger.' }
    }
  ],
  PAYMENTS_RECEIVED: [
    {
      id: 'payments_received',
      categoryKey: 'PAYMENTS_RECEIVED',
      name: { ar: 'المقبوضات والدفعات المستلمة', en: 'Payments Received' },
      description: { ar: 'سجل جميع المقبوضات والدفعات النقدية والبنكية المستلمة من العملاء.', en: 'Log of cash, bank, check, and reference payments received from customers.' }
    },
    {
      id: 'time_to_get_paid',
      categoryKey: 'PAYMENTS_RECEIVED',
      name: { ar: 'مؤشر فترة التحصيل وتأخير الدفع', en: 'Time to Get Paid' },
      description: { ar: 'تحليل وتحديد المتوسط الوزني لأيام التحصيل وفترة سداد الفواتير.', en: 'Weighted average collection days and payment latency analytics.' }
    },
    {
      id: 'credit_note_details',
      categoryKey: 'PAYMENTS_RECEIVED',
      name: { ar: 'تفاصيل إشعارات الخصم والإشعارات الدائنة', en: 'Credit Note Details' },
      description: { ar: 'سجل وتفاصيل الإشعارات الدائنة وإشعار التسوية الصادر للعملاء.', en: 'Details of credit notes and adjustments issued to customers.' }
    },
    {
      id: 'refund_history',
      categoryKey: 'PAYMENTS_RECEIVED',
      name: { ar: 'سجل المبالغ المستردة للعملاء', en: 'Refund History' },
      description: { ar: 'سجل المبالغ النقدية والبنكية المستردة والمرفوعة للعملاء.', en: 'Historical log of customer refunds and returned receipt payouts.' }
    }
  ],
  RECURRING_INVOICES: [
    {
      id: 'recurring_invoice_details',
      categoryKey: 'RECURRING_INVOICES',
      name: { ar: 'تفاصيل الفواتير الدوريّة', en: 'Recurring Invoice Details' },
      description: { ar: 'تفاصيل وجداول إصدار الفواتير الدوريّة التلقائية.', en: 'Detailed schedules and templates for recurring sales invoices.' }
    }
  ],
  GL: [
    {
      id: 'general_ledger',
      categoryKey: 'GL',
      name: { ar: 'دفتر الأستاذ العام تفصيلي', en: 'Detailed General Ledger' },
      description: { ar: 'كشف تفصيلي بحركات الحسابات المالية وقيود اليومية المصاحبة لها.', en: 'Detailed transaction logs for ledger accounts and journal entries.' }
    },
    {
      id: 'trial_balance',
      categoryKey: 'GL',
      name: { ar: 'ميزان المراجعة بالأرصدة', en: 'Trial Balance Sheet' },
      description: { ar: 'ميزان مراجعة يلخص الأرصدة الافتتاحية والحركات والأرصدة الختامية لجميع الحسابات.', en: 'Trial balance summarizing opening balances, movements, and closing balances.' }
    },
    {
      id: 'journal_entries_report',
      categoryKey: 'GL',
      name: { ar: 'دفتر اليومية العامة', en: 'General Journal Listing' },
      description: { ar: 'تقرير تفصيلي لقيود اليومية العامة المستحقة والمرحلة والملغاة.', en: 'Detailed report of general journal entries and related account lines.' }
    },
    {
      id: 'comparative_trial_balance',
      categoryKey: 'GL',
      name: { ar: 'ميزان المراجعة المقارن', en: 'Comparative Trial Balance' },
      description: { ar: 'مقارنة حركات وأرصدة ميزان المراجعة للفترة الحالية بالعام السابق.', en: 'Comparative trial balance comparing account balances with prior year same period.' }
    }
  ],
  AP: [
    { id: 'vendor_contact_list', categoryKey: 'AP', name: { ar: 'دليل جهات اتصال الموردين', en: 'Vendor Contact List' }, description: { ar: 'دليل جهات اتصال الموردين.', en: 'Vendor contact directory.' } },
    { id: 'ap_aging_summary', categoryKey: 'AP', name: { ar: 'ملخص أعمار ديون الموردين', en: 'AP Aging Summary' }, description: { ar: 'ملخص أعمار ديون الموردين.', en: 'Accounts Payable Aging Summary.' } },
    { id: 'ap_aging_details', categoryKey: 'AP', name: { ar: 'تفاصيل أعمار ديون الموردين', en: 'AP Aging Details' }, description: { ar: 'تفاصيل أعمار ديون الموردين.', en: 'Accounts Payable Aging Details.' } },
    { id: 'vendor_balance_summary', categoryKey: 'AP', name: { ar: 'ملخص أرصدة الموردين', en: 'Vendor Balance Summary' }, description: { ar: 'ملخص أرصدة الموردين.', en: 'Vendor Balance Summary.' } },
    { id: 'open_bills_list', categoryKey: 'AP', name: { ar: 'قائمة فواتير المشتريات المفتوحة', en: 'Open Bills List' }, description: { ar: 'فواتير المشتريات المفتوحة غير المسددة.', en: 'Open Unpaid Bills.' } },
    { id: 'purchase_order_summary', categoryKey: 'AP', name: { ar: 'ملخص أوامر المشتريات', en: 'Purchase Order Summary' }, description: { ar: 'ملخص أوامر المشتريات.', en: 'Purchase Order Summary.' } },
    { id: 'purchase_order_details', categoryKey: 'AP', name: { ar: 'تفاصيل أوامر المشتريات', en: 'Purchase Order Details' }, description: { ar: 'تفاصيل أوامر المشتريات.', en: 'Purchase Order Details.' } },
    { id: 'bill_details', categoryKey: 'AP', name: { ar: 'تفاصيل فواتير المشتريات', en: 'Bill Details' }, description: { ar: 'تفاصيل فواتير المشتريات.', en: 'Bill Details.' } },
    { id: 'vendor_credit_details', categoryKey: 'AP', name: { ar: 'تفاصيل الإشعارات الدائنة للموردين', en: 'Vendor Credit Details' }, description: { ar: 'تفاصيل الإشعارات الدائنة للموردين.', en: 'Vendor Credit Details.' } },
    { id: 'vendor_payments_log', categoryKey: 'AP', name: { ar: 'سجل مدفوعات الموردين', en: 'Vendor Payments Log' }, description: { ar: 'سجل مدفوعات الموردين.', en: 'Vendor Payments Log.' } },
    { id: 'vendor_statement_sheet', categoryKey: 'AP', name: { ar: 'كشف حساب المورد التجميعي', en: 'Vendor Statement Sheet' }, description: { ar: 'كشف حساب المورد التجميعي.', en: 'Vendor Statement Sheet.' } },
    { id: 'purchase_by_vendor_summary', categoryKey: 'AP', name: { ar: 'ملخص المشتريات حسب المورد', en: 'Purchases by Vendor Summary' }, description: { ar: 'ملخص المشتريات حسب المورد.', en: 'Purchases by Vendor Summary.' } },
    { id: 'purchase_by_product_summary', categoryKey: 'AP', name: { ar: 'ملخص المشتريات حسب المنتج', en: 'Purchases by Product Summary' }, description: { ar: 'ملخص المشتريات حسب المنتج.', en: 'Purchases by Product Summary.' } }
  ]
};

export const VALID_REPORT_IDS = [
  ...PHASE9_REPORT_CATALOG.map(r => r.id),
  ...Object.values(REPORT_METADATA).flatMap(cat => cat.map(r => r.id))
];

export function isValidReportId(id: string): boolean {
  return VALID_REPORT_IDS.includes(id);
}
