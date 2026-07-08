'use client';

import React, { useState, useEffect, useRef } from 'react';
import { useTranslation } from './rtl-provider';
import { useLoading } from './loading-provider';
import { 
  Search, Printer, FileSpreadsheet, Play, Download, AlertCircle, 
  ArrowRightLeft, FileDown, X, RefreshCw, Eye, Pin, PinOff,
  FolderOpen, Settings, Info, Sliders, ChevronDown, ChevronRight, ChevronLeft,
  TrendingUp, Layers, HelpCircle, Activity, Sparkles, Database, Plus, Trash,
  BookOpen, Building2, Clock, Calendar, Check, Menu
} from 'lucide-react';

const currencies = ['ILS', 'USD', 'JOD', 'EUR'];
const warehouses = [
  { id: '1', nameAr: 'المستودع الرئيسي', nameEn: 'Main Warehouse' },
  { id: '2', nameAr: 'مستودع الشمال', nameEn: 'North Warehouse' },
  { id: '3', nameAr: 'مستودع الجنوب', nameEn: 'South Warehouse' }
];
const branches = [
  { id: '1', nameAr: 'الفرع الرئيسي', nameEn: 'Main Branch' },
  { id: '2', nameAr: 'فرع غزة', nameEn: 'Gaza Branch' },
  { id: '3', nameAr: 'فرع رام الله', nameEn: 'Ramallah Branch' }
];
const costCenters = [
  { id: '1', nameAr: 'قسم المبيعات', nameEn: 'Sales Dept' },
  { id: '2', nameAr: 'قسم الموارد البشرية', nameEn: 'HR Dept' },
  { id: '3', nameAr: 'قسم تكنولوجيا المعلومات', nameEn: 'IT Dept' }
];
const projects = [
  { id: '1', nameAr: 'مشروع تطوير النظام', nameEn: 'ERP Expansion' },
  { id: '2', nameAr: 'مشروع بوابة الويب', nameEn: 'Web Portal' }
];
import { BIReportRegistry } from '@/services/reports/registry';
import { BIReportEngine } from '@/services/reports/engine';
import { BIExportPrintEngine } from './reports/ExportPrintEngine';
import ReportGrid from './reports/ReportGrid';
import FilterBuilder from './reports/FilterBuilder';
import ColumnManager from './reports/ColumnManager';
import PivotBuilder from './reports/PivotBuilder';
import CustomReportBuilder from './reports/CustomReportBuilder';
import AIInsightsPanel from './reports/AIInsightsPanel';
import BIDashboard from './reports/BI-Dashboard';
import AdminHealth from './reports/AdminHealth';

interface Account {
  account_code: string;
  name_ar: string;
  name_en: string;
}

interface Partner {
  id: number;
  code: string;
  name: string;
}

export default function ReportsCenter({ prefilledAccountCode, clearPrefilled }: { prefilledAccountCode?: string; clearPrefilled?: () => void }) {
  const { locale, t } = useTranslation();
  const { registerLoadingTask } = useLoading();

  // Navigation & Sub-modules Tabs
  const [activeTab, setActiveTab] = useState<'dashboard' | 'report' | 'pivot' | 'custom' | 'insights' | 'health'>('dashboard');
  const [selectedReportId, setSelectedReportId] = useState('sales');

  // Discovery, Presets & Density states
  const [density, setDensity] = useState<'comfortable' | 'compact' | 'ultra_compact'>('comfortable');
  const [recentReports, setRecentReports] = useState<string[]>([]);
  const [frequentReports, setFrequentReports] = useState<Record<string, number>>({});
  const [filterPresets, setFilterPresets] = useState<Record<string, any>>({});
  const [newPresetName, setNewPresetName] = useState('');
  const [selectedPresetKey, setSelectedPresetKey] = useState('');

  // Load local storage states on mount
  useEffect(() => {
    try {
      const savedDensity = localStorage.getItem('reports_density') as any;
      if (savedDensity) setDensity(savedDensity);

      const savedRecents = localStorage.getItem('reports_recent_opened');
      if (savedRecents) setRecentReports(JSON.parse(savedRecents));

      const savedFreq = localStorage.getItem('reports_frequent_counts');
      if (savedFreq) setFrequentReports(JSON.parse(savedFreq));

      const savedPresets = localStorage.getItem('reports_filter_presets');
      if (savedPresets) setFilterPresets(JSON.parse(savedPresets));
    } catch (e) {
      console.error('Failed to load local storage configurations:', e);
    }
  }, []);

  const trackReportOpen = (reportId: string) => {
    setRecentReports(prev => {
      const filtered = prev.filter(id => id !== reportId);
      const updated = [reportId, ...filtered].slice(0, 4);
      localStorage.setItem('reports_recent_opened', JSON.stringify(updated));
      return updated;
    });

    setFrequentReports(prev => {
      const updated = { ...prev, [reportId]: (prev[reportId] || 0) + 1 };
      localStorage.setItem('reports_frequent_counts', JSON.stringify(updated));
      return updated;
    });
  };

  const handleSaveFilterPreset = () => {
    if (!newPresetName.trim()) return;
    const preset = {
      startDate,
      endDate,
      accountCode,
      customerId,
      supplierId,
      productId,
      advancedConditions,
      warehouse,
      branch,
      currency,
      costCenter,
      project
    };
    const updated = { ...filterPresets, [newPresetName.trim()]: preset };
    setFilterPresets(updated);
    localStorage.setItem('reports_filter_presets', JSON.stringify(updated));
    setSelectedPresetKey(newPresetName.trim());
    setNewPresetName('');
  };

  const handleApplyFilterPreset = (key: string) => {
    if (!key || !filterPresets[key]) return;
    const preset = filterPresets[key];
    setStartDate(preset.startDate || '');
    setEndDate(preset.endDate || '');
    setAccountCode(preset.accountCode || '');
    setCustomerId(preset.customerId || '');
    setSupplierId(preset.supplierId || '');
    setProductId(preset.productId || '');
    setAdvancedConditions(preset.advancedConditions || []);
    setWarehouse(preset.warehouse || '');
    setBranch(preset.branch || '');
    setCurrency(preset.currency || '');
    setCostCenter(preset.costCenter || '');
    setProject(preset.project || '');
    setSelectedPresetKey(key);
  };

  const handleClearFilters = () => {
    setStartDate(new Date(new Date().getFullYear(), new Date().getMonth(), 1).toISOString().split('T')[0]);
    setEndDate(new Date().toISOString().split('T')[0]);
    setAccountCode('');
    setCustomerId('');
    setSupplierId('');
    setProductId('');
    setAdvancedConditions([]);
    setWarehouse('');
    setBranch('');
    setCurrency('');
    setCostCenter('');
    setProject('');
    setSelectedPresetKey('');
  };

  const isFilterSupported = (filterName: 'startDate' | 'endDate' | 'account' | 'customer' | 'supplier' | 'product' | 'warehouse' | 'branch' | 'currency' | 'costCenter' | 'project') => {
    if (filterName === 'startDate' || filterName === 'endDate') return true;
    
    switch (selectedReportId) {
      case 'general_ledger':
        return filterName === 'account' || filterName === 'currency';
      case 'trial_balance':
        return filterName === 'account';
      case 'customer_statement':
        return filterName === 'customer' || filterName === 'currency';
      case 'customer_debts':
        return filterName === 'customer';
      case 'supplier_statement':
        return filterName === 'supplier' || filterName === 'currency';
      case 'supplier_debts':
        return filterName === 'supplier';
      case 'sales':
      case 'sales_returns':
        return filterName === 'customer' || filterName === 'product' || filterName === 'warehouse' || filterName === 'branch' || filterName === 'currency';
      case 'purchase':
      case 'purchase_returns':
        return filterName === 'supplier' || filterName === 'product' || filterName === 'warehouse' || filterName === 'branch' || filterName === 'currency';
      case 'inventory':
      case 'low_stock':
      case 'best_selling':
      case 'profit_by_product':
      case 'stock_card':
      case 'waste':
        return filterName === 'product' || filterName === 'warehouse';
      case 'cashbox':
        return filterName === 'currency';
      case 'expenses':
        return filterName === 'costCenter' || filterName === 'project' || filterName === 'currency';
      default:
        return false;
    }
  };

  const handleDateShortcut = (preset: 'today' | 'yesterday' | 'this_week' | 'this_month' | 'last_month' | 'this_year') => {
    const today = new Date();
    let start = new Date();
    let end = new Date();

    if (preset === 'today') {
      // today
    } else if (preset === 'yesterday') {
      start.setDate(today.getDate() - 1);
      end.setDate(today.getDate() - 1);
    } else if (preset === 'this_week') {
      const day = today.getDay();
      start.setDate(today.getDate() - day);
    } else if (preset === 'this_month') {
      start = new Date(today.getFullYear(), today.getMonth(), 1);
    } else if (preset === 'last_month') {
      start = new Date(today.getFullYear(), today.getMonth() - 1, 1);
      end = new Date(today.getFullYear(), today.getMonth(), 0);
    } else if (preset === 'this_year') {
      start = new Date(today.getFullYear(), 0, 1);
    }

    setStartDate(start.toISOString().split('T')[0]);
    setEndDate(end.toISOString().split('T')[0]);
  };
  const [selectedVersion, setSelectedVersion] = useState('1.0.0');

  // Sidebar search & collapse
  const [sidebarSearch, setSidebarSearch] = useState('');
  const [collapsedCategories, setCollapsedCategories] = useState<Record<string, boolean>>({
    FINANCIAL: true,
    GL: true,
    AR: true,
    AP: true,
    SALES: true,
    PURCHASES: true,
    INVENTORY: true,
    BANKING: true,
    FIXED_ASSETS: true,
    MANAGEMENT: true
  });

  // Display mode & Print options
  const [displayMode, setDisplayMode] = useState<'summary' | 'normal' | 'detailed_simple' | 'detailed_full'>('normal');
  const [stampStatus, setStampStatus] = useState<'stamped' | 'unstamped'>('unstamped');
  const [showSignatureOption, setShowSignatureOption] = useState(false);
  const [printOrientation, setPrintOrientation] = useState<'auto' | 'portrait' | 'landscape'>('auto');
  const [rowDetails, setRowDetails] = useState<Record<string, any>>({});
  const [loadingRowDetails, setLoadingRowDetails] = useState<Record<string, boolean>>({});

  useEffect(() => {
    const savedMode = localStorage.getItem('reports_display_mode') as 'summary' | 'normal' | 'detailed_simple' | 'detailed_full';
    if (savedMode && ['summary', 'normal', 'detailed_simple', 'detailed_full'].includes(savedMode)) {
      setDisplayMode(savedMode);
    }
  }, []);


  const handleDisplayModeChange = (mode: 'summary' | 'normal' | 'detailed_simple' | 'detailed_full') => {
    setDisplayMode(mode);
    localStorage.setItem('reports_display_mode', mode);
  };

  const handleFetchRowDetails = async (rowKey: string) => {
    if (rowDetails[rowKey]) return;
    setLoadingRowDetails(prev => ({ ...prev, [rowKey]: true }));
    try {
      const res = await fetch('/api/reports/query', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          reportId: selectedReportId,
          version: selectedVersion,
          startDate,
          endDate,
          accountCode: accountCode || undefined,
          customerId: customerId ? Number(customerId) : undefined,
          supplierId: supplierId ? Number(supplierId) : undefined,
          productId: productId ? Number(productId) : undefined,
          currency: currency || undefined,
          warehouse: warehouse || undefined,
          branch: branch || undefined,
          costCenter: costCenter || undefined,
          project: project || undefined,
          fetchDetailsForKeys: [rowKey]
        })
      });
      if (res.ok) {
        const data = await res.json();
        if (data.details) {
          setRowDetails(prev => ({ ...prev, ...data.details }));
        }
      }
    } catch (err) {
      console.error('Failed to load row details:', err);
    } finally {
      setLoadingRowDetails(prev => ({ ...prev, [rowKey]: false }));
    }
  };

  const ensureAllDetailsLoaded = async (): Promise<Record<string, any>> => {
    if (!reportData || !reportData.rows) return {};
    const rowKeys = reportData.rows.map((row: any) => 
      row.invoice_no || row.journal_id || row.ref_no || row.account_code || row.return_no || row.voucher_no
    ).filter(Boolean);

    if (rowKeys.length === 0) return {};
    const missingKeys = rowKeys.filter((k: string) => !rowDetails[k]);
    if (missingKeys.length === 0) return rowDetails;

    setLoading(true);
    try {
      const res = await fetch('/api/reports/query', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          reportId: selectedReportId,
          version: selectedVersion,
          startDate,
          endDate,
          accountCode: accountCode || undefined,
          customerId: customerId ? Number(customerId) : undefined,
          supplierId: supplierId ? Number(supplierId) : undefined,
          productId: productId ? Number(productId) : undefined,
          currency: currency || undefined,
          warehouse: warehouse || undefined,
          branch: branch || undefined,
          costCenter: costCenter || undefined,
          project: project || undefined,
          fetchDetailsForKeys: rowKeys
        })
      });
      if (res.ok) {
        const data = await res.json();
        if (data.details) {
          const updated = { ...rowDetails, ...data.details };
          setRowDetails(updated);
          return updated;
        }
      }
    } catch (err) {
      console.error('Failed to load bulk details:', err);
    } finally {
      setLoading(false);
    }
    return rowDetails;
  };

  const handlePrint = async () => {
    if (!reportData) return;
    let details: Record<string, any> = {};
    if (displayMode === 'detailed_simple' || displayMode === 'detailed_full') {
      details = await ensureAllDetailsLoaded();
    }
    const rangeText = locale === 'ar' 
      ? `الفترة من: ${startDate} إلى: ${endDate}` 
      : `Period From: ${startDate} To: ${endDate}`;

    BIExportPrintEngine.printReport(
      locale === 'ar' ? reportData.titleAr : reportData.titleEn,
      reportData.headers,
      reportData.rows,
      reportData.summary,
      locale,
      settings,
      displayMode,
      details,
      reportData.detailsHeaders || [],
      stampStatus,
      showSignatureOption,
      user ? user.username : '',
      rangeText,
      printOrientation
    );
  };

  const handleExcelExport = async () => {
    if (!reportData) return;
    let details: Record<string, any> = {};
    if (displayMode === 'detailed_simple' || displayMode === 'detailed_full') {
      details = await ensureAllDetailsLoaded();
    }
    BIExportPrintEngine.exportToExcel(
      locale === 'ar' ? reportData.titleAr : reportData.titleEn,
      reportData.headers,
      reportData.rows,
      locale,
      displayMode,
      details,
      reportData.detailsHeaders || []
    );
  };

  // Sidebar state
  const [showSidebar, setShowSidebar] = useState(true);

  // Filter parameters
  const [startDate, setStartDate] = useState(
    new Date(new Date().getFullYear(), new Date().getMonth(), 1).toISOString().split('T')[0]
  );
  const [endDate, setEndDate] = useState(new Date().toISOString().split('T')[0]);
  const [accountCode, setAccountCode] = useState('');
  const [customerId, setCustomerId] = useState('');
  const [supplierId, setSupplierId] = useState('');
  const [productId, setProductId] = useState('');
  const [warehouse, setWarehouse] = useState('');
  const [branch, setBranch] = useState('');
  const [currency, setCurrency] = useState('');
  const [costCenter, setCostCenter] = useState('');
  const [project, setProject] = useState('');
  
  // Advanced Filter Builder conditions
  const [advancedConditions, setAdvancedConditions] = useState<any[]>([]);

  // Column manager settings
  const [columnLayouts, setColumnLayouts] = useState<Record<string, any>>({});
  const [showColumnManager, setShowColumnManager] = useState(false);
  const [showAdvancedFilters, setShowAdvancedFilters] = useState(false);

  // Loaded DB references for filters
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [customers, setCustomers] = useState<Partner[]>([]);
  const [suppliers, setSuppliers] = useState<Partner[]>([]);
  const [productsList, setProductsList] = useState<any[]>([]);

  // Favorites & Layouts
  const [favorites, setFavorites] = useState<any[]>([]);
  const [savedFilters, setSavedFilters] = useState<any[]>([]);
  const [filterName, setFilterName] = useState('');

  // Execution outputs
  const [reportData, setReportData] = useState<any>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (displayMode === 'detailed_full' && reportData && reportData.rows && reportData.rows.length > 0) {
      ensureAllDetailsLoaded();
    }
  }, [displayMode, reportData]);

  // Pagination & Sorting state
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(50);
  const [sortBy, setSortBy] = useState('');
  const [sortDir, setSortDir] = useState<'ASC' | 'DESC'>('DESC');

  // Branding settings
  const [settings, setSettings] = useState<Record<string, string>>({});
  const [user, setUser] = useState<any>(null);

  // Category Configuration
  const CATEGORIES = [
    { key: 'FINANCIAL', labelAr: 'القوائم المالية الختامية', labelEn: 'Financial Statements', icon: 'Scale' },
    { key: 'GL', labelAr: 'دفتر الأستاذ العام', labelEn: 'General Ledger & Trial Balance', icon: 'BookOpen' },
    { key: 'AR', labelAr: 'حسابات ومستحقات العملاء', labelEn: 'Accounts Receivable', icon: 'Users' },
    { key: 'AP', labelAr: 'حسابات ومستحقات الموردين', labelEn: 'Accounts Payable', icon: 'Users' },
    { key: 'SALES', labelAr: 'تقارير المبيعات', labelEn: 'Sales Reports', icon: 'TrendingUp' },
    { key: 'PURCHASES', labelAr: 'تقارير المشتريات', labelEn: 'Purchases Reports', icon: 'ShoppingBag' },
    { key: 'INVENTORY', labelAr: 'المخزون والمنتجات', labelEn: 'Inventory Reports', icon: 'Layers' },
    { key: 'BANKING', labelAr: 'البنوك والنقدية', labelEn: 'Banking & Cashbox', icon: 'DollarSign' },
    { key: 'FIXED_ASSETS', labelAr: 'الأصول الثابتة والإهلاكات', labelEn: 'Fixed Assets', icon: 'Building2' },
    { key: 'MANAGEMENT', labelAr: 'تقارير الإدارة والمصاريف', labelEn: 'Management Reports', icon: 'Info' }
  ];

  // Map of reports in each category
  const REPORT_METADATA: Record<string, { id: string; labelAr: string; labelEn: string; descAr: string; descEn: string; disabled?: boolean }[]> = {
    FINANCIAL: [
      { id: 'profit_loss', labelAr: 'قائمة الأرباح والخسائر', labelEn: 'Income Statement (P&L)', descAr: 'ملخص الإيرادات والمصروفات والأرباح التشغيلية خلال فترة زمنية محددة.', descEn: 'Summary of revenues, expenses, and net profit over a specified period.' },
      { id: 'balance_sheet', labelAr: 'الميزانية العمومية الختامية', labelEn: 'Balance Sheet Statement', descAr: 'المركز المالي للشركة ويوضح الأصول والالتزامات وحقوق الملكية.', descEn: 'Company financial position showing assets, liabilities, and equity.' },
      { id: 'cash_flow', labelAr: 'قائمة التدفقات النقدية', labelEn: 'Cash Flow Statement', descAr: 'تقرير تدفقات النقدية التشغيلية والاستثمارية والتمويلية.', descEn: 'Statement of cash flows from operating, investing, and financing activities.', disabled: true }
    ],
    GL: [
      { id: 'general_ledger', labelAr: 'دفتر الأستاذ العام تفصيلي', labelEn: 'Detailed General Ledger', descAr: 'كشف تفصيلي بحركات الحسابات المالية وقيود اليومية المصاحبة لها.', descEn: 'Detailed transaction logs for ledger accounts and journal entries.' },
      { id: 'trial_balance', labelAr: 'ميزان المراجعة بالأرصدة', labelEn: 'Trial Balance Sheet', descAr: 'ميزان مراجعة يلخص الأرصدة الافتتاحية والحركات والأرصدة الختامية لجميع الحسابات.', descEn: 'Trial balance summarizing opening balances, movements, and closing balances.' },
      { id: 'journal_entries_report', labelAr: 'تقرير قيود اليومية العامة', labelEn: 'General Journal Entries', descAr: 'دفتر اليومية العامة لاستعراض جميع قيود اليومية التفصيلية واليدوية والآلية.', descEn: 'General Journal report displaying all manually and automatically created journal entries.', disabled: true }
    ],
    AR: [
      { id: 'customer_debts', labelAr: 'تقرير مديونية العملاء الإجمالي', labelEn: 'Customer Debts Balances', descAr: 'أرصدة حسابات العملاء المستحقة وإجمالي المديونيات المعلقة.', descEn: 'Outstanding customer account balances and total unpaid debts.' },
      { id: 'customer_statement', labelAr: 'كشف حساب عميل تفصيلي', labelEn: 'Customer Account Statement', descAr: 'كشف حركات تفصيلي لعميل محدد يوضح الفواتير والسندات والمدفوعات والمتبقي.', descEn: 'Detailed statement for a customer showing invoices, receipts, and balance.' },
      { id: 'customer_aging', labelAr: 'تقرير أعمار ديون العملاء', labelEn: 'Customer Debts Aging', descAr: 'تحليل فترات أعمار الديون المستحقة على العملاء وجدولة السداد.', descEn: 'Aging analysis of outstanding customer accounts receivable.', disabled: true }
    ],
    AP: [
      { id: 'supplier_debts', labelAr: 'تقرير مديونية الموردين الإجمالي', labelEn: 'Supplier Debts Balances', descAr: 'أرصدة حسابات الموردين المستحقة والالتزامات المالية القائمة للشركة.', descEn: 'Outstanding supplier balances and company accounts payable obligations.' },
      { id: 'supplier_statement', labelAr: 'كشف حساب مورد تفصيلي', labelEn: 'Supplier Account Statement', descAr: 'كشف حركات تفصيلي لمورد محدد يوضح الفواتير وسندات الصرف والخصومات.', descEn: 'Detailed statement for a supplier showing invoices, payments, and balance.' },
      { id: 'supplier_aging', labelAr: 'تقرير أعمار ديون الموردين', labelEn: 'Supplier Debts Aging', descAr: 'تحليل فترات أعمار الذمم الدائنة وجدولة مستحقات الموردين.', descEn: 'Aging analysis of outstanding supplier accounts payable.', disabled: true }
    ],
    SALES: [
      { id: 'sales', labelAr: 'تقرير المبيعات التفصيلي', labelEn: 'Detailed Sales Invoices', descAr: 'تقرير تفصيلي بمبيعات الفترات يشمل الكميات والخصومات والضرائب وصافي المبيعات.', descEn: 'Detailed invoice sales report including quantities, discounts, and net totals.' },
      { id: 'sales_returns', labelAr: 'تقرير مردودات المبيعات التفصيلي', labelEn: 'Sales Returns Sheet', descAr: 'سجل مرتجعات المبيعات والكميات المرجعة وأثرها المالي.', descEn: 'Log of sales returns, returned quantities, and their financial impact.' },
      { id: 'sales_summary_report', labelAr: 'ملخص فواتير المبيعات الإجمالي', labelEn: 'Sales Summary Report', descAr: 'تقرير إجمالي يلخص مبيعات الفترات لكل عميل ومندوب مبيعات.', descEn: 'Summary sales report aggregated by customer and sales representative.', disabled: true }
    ],
    PURCHASES: [
      { id: 'purchase', labelAr: 'تقرير المشتريات التفصيلي', labelEn: 'Detailed Purchases', descAr: 'تقرير تفصيلي بمشتريات الفترات من فواتير الشراء والخصومات الممنوحة.', descEn: 'Detailed purchases report tracking items bought, tax, and costs.' },
      { id: 'purchase_returns', labelAr: 'تقرير مردودات المشتريات التفصيلي', labelEn: 'Purchase Returns Sheet', descAr: 'سجل مرتجعات المشتريات للكميات المرجعة إلى الموردين وتسوية أرصدتهم.', descEn: 'Log of purchases returned to suppliers and balance adjustments.' },
      { id: 'purchase_summary_report', labelAr: 'ملخص فواتير المشتريات الإجمالي', labelEn: 'Purchases Summary Report', descAr: 'تقرير إجمالي يلخص مشتريات الفترات موزعة حسب الموردين.', descEn: 'Summary purchases report aggregated by supplier.', disabled: true }
    ],
    INVENTORY: [
      { id: 'inventory', labelAr: 'تقرير تقييم المخزون العام', labelEn: 'Inventory Valuation', descAr: 'تقييم قيمة المخزون الحالي بناءً على متوسط سعر التكلفة الفعلي للوحدة.', descEn: 'Valuation of on-hand inventory based on weighted average cost.' },
      { id: 'low_stock', labelAr: 'تقرير نواقص البضاعة', labelEn: 'Low Stock Level Alert', descAr: 'قائمة بالأصناف التي انخفض رصيدها عن الحد الأدنى لإعادة الطلب.', descEn: 'List of items that fell below minimum reorder point.' },
      { id: 'best_selling', labelAr: 'الأصناف الأكثر مبيعاً', labelEn: 'Best Selling Items', descAr: 'تحليل الأصناف الأكثر طلباً بناءً على كميات وقيم المبيعات المحققة.', descEn: 'Analysis of top-performing items based on volume and sales.' },
      { id: 'profit_by_product', labelAr: 'تقرير أرباح الأصناف المباعة', labelEn: 'Profit by Item', descAr: 'حساب ربحية كل صنف مباع بناءً على مقارنة سعر البيع بسعر تكلفته.', descEn: 'Profitability analysis showing revenues vs. cost price per item.' },
      { id: 'stock_card', labelAr: 'كارت حركة الصنف التفصيلي', labelEn: 'Detailed Stock Card', descAr: 'سجل حركات وارد وصادر صنف محدد وكميات التغيير وأثرها على رصيده.', descEn: 'Detailed ledger of inbound/outbound movements for a single item.' },
      { id: 'waste', labelAr: 'تقرير تالف ومفقودات المخزون', labelEn: 'Inventory Waste report', descAr: 'سجل الأصناف التالفة أو المفقودة وتأثيرها المالي على حساب الخسائر.', descEn: 'Log of damaged or lost items and their impact on write-offs.' },
      { id: 'warehouse_audit', labelAr: 'تقرير جرد المستودعات التفصيلي', labelEn: 'Warehouse Audit Report', descAr: 'تقرير مقارنة الكمية الفعلية بالكمية الدفترية أثناء جرد المخازن.', descEn: 'Discrepancy report comparing physical stock counts to system ledger records.', disabled: true }
    ],
    BANKING: [
      { id: 'cashbox', labelAr: 'تقرير حركة الصندوق والنقدية', labelEn: 'Cashbox Ledger Report', descAr: 'حركات المقبوضات والمدفوعات التشغيلية لصندوق النقدية وحسابات البنك.', descEn: 'Cash ledger showing receipts, payments, and running cash balances.' },
      { id: 'bank_reconciliation_report', labelAr: 'تقرير تسوية الحسابات البنكية', labelEn: 'Bank Reconciliation Report', descAr: 'مطابقة حركات البنك الدفترية مع كشف الحساب البنكي الفعلي وتحديد الفروقات.', descEn: 'Reconciled bank ledger matches vs real bank statements and outstanding items.', disabled: true }
    ],
    FIXED_ASSETS: [
      { id: 'fixed_assets', labelAr: 'تقرير الأصول الثابتة والاهلاكات', labelEn: 'Fixed Assets Ledger', descAr: 'الأصول الثابتة وقيمتها الدفترية ونسب الإهلاك الحالية للأصول المادية.', descEn: 'Fixed assets register tracking book value and depreciation schedules.' },
      { id: 'assets_disposal', labelAr: 'تقرير استبعاد والتخلص من الأصول', labelEn: 'Fixed Assets Disposal', descAr: 'سجل استبعاد الأصول الثابتة المباعة أو المستغنى عنها وحساب خسائر/أرباح بيع الأصول.', descEn: 'Fixed assets disposal log tracking retired or sold assets and capital gains.', disabled: true }
    ],
    MANAGEMENT: [
      { id: 'expenses', labelAr: 'تقرير المصاريف التشغيلية', labelEn: 'Operational Expenses Report', descAr: 'كشف بالمصروفات التشغيلية الموزعة حسب مراكز التكلفة والحسابات الرئيسية.', descEn: 'Operating expenses report broken down by account classification.' },
      { id: 'payroll_expenses', labelAr: 'تقرير الرواتب ومسيرات الموظفين', labelEn: 'Payroll & Staff Expenses Report', descAr: 'تفصيل رواتب وأجور ومستحقات الموظفين والبدلات التشغيلية الشهرية.', descEn: 'Summary of employee salaries, wages, allowances, and monthly payroll obligations.', disabled: true }
    ]
  };

  const getReportMetaById = (id: string) => {
    for (const cat of Object.keys(REPORT_METADATA)) {
      const found = REPORT_METADATA[cat].find(r => r.id === id);
      if (found) return found;
    }
    return null;
  };
  const selectedReportMeta = getReportMetaById(selectedReportId);

  useEffect(() => {
    fetchFilterOptions();
    fetchSettingsAndUser();
    loadFavorites();
  }, []);

  useEffect(() => {
    if (prefilledAccountCode) {
      setSelectedReportId('general_ledger');
      setAccountCode(prefilledAccountCode);
      setActiveTab('report');
      handleExecuteReport('general_ledger', prefilledAccountCode);
    }
  }, [prefilledAccountCode]);

  useEffect(() => {
    if (reportData) {
      handleExecuteReport(selectedReportId);
    }
  }, [displayMode]);

  const fetchSettingsAndUser = async () => {
    try {
      const [settingsRes, userRes] = await Promise.all([
        fetch('/api/settings'),
        fetch('/api/auth/me')
      ]);
      if (settingsRes.ok) {
        const settingsData = await settingsRes.json();
        setSettings(settingsData.settings || {});
      }
      if (userRes.ok) {
        const userData = await userRes.json();
        setUser(userData.user);
      }
    } catch (err) {
      console.error(err);
    }
  };

  const fetchFilterOptions = async () => {
    const resolve = registerLoadingTask('reports-filters');
    try {
      const [accRes, custRes, suppRes, prodRes] = await Promise.all([
        fetch('/api/accounts'),
        fetch('/api/partners/customers'),
        fetch('/api/partners/suppliers'),
        fetch('/api/products')
      ]);

      const accData = await accRes.json();
      const custData = await custRes.json();
      const suppData = await suppRes.json();
      const prodData = await prodRes.json();

      if (accRes.ok) setAccounts(accData.accounts || []);
      if (custRes.ok) setCustomers(custData.customers || []);
      if (suppRes.ok) setSuppliers(suppData.suppliers || []);
      if (prodRes.ok) setProductsList(prodData.products || []);
    } catch (err) {
      console.error(err);
    } finally {
      resolve();
    }
  };

  const loadFavorites = async () => {
    try {
      const res = await fetch('/api/reports/favorites');
      if (res.ok) {
        const data = await res.json();
        setFavorites(data.favorites || []);
      }
    } catch (err) {
      console.error(err);
    }
  };

  const toggleFavorite = async (reportId: string) => {
    const isFav = favorites.some(f => f.target_id === reportId);
    try {
      if (isFav) {
        await fetch(`/api/reports/favorites?targetId=${reportId}`, { method: 'DELETE' });
      } else {
        await fetch('/api/reports/favorites', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ type: 'Report', targetId: reportId, version: '1.0.0' })
        });
      }
      loadFavorites();
    } catch (err) {
      console.error(err);
    }
  };

  const handleExecuteReport = async (rId = selectedReportId, overrideAccCode?: string) => {
    setError('');
    setLoading(true);
    setReportData(null);
    setRowDetails({});
    setLoadingRowDetails({});
    const resolve = registerLoadingTask('report-generate');

    try {
      const res = await fetch('/api/reports/query', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          reportId: rId,
          version: selectedVersion,
          startDate,
          endDate,
          accountCode: overrideAccCode || accountCode || undefined,
          customerId: customerId ? Number(customerId) : undefined,
          supplierId: supplierId ? Number(supplierId) : undefined,
          productId: productId ? Number(productId) : undefined,
          currency: currency || undefined,
          warehouse: warehouse || undefined,
          branch: branch || undefined,
          costCenter: costCenter || undefined,
          project: project || undefined,
          page,
          pageSize,
          sortBy: sortBy || undefined,
          sortDir: sortDir || undefined,
          advancedFilters: advancedConditions.length > 0 ? advancedConditions : undefined,
          displayMode
        })
      });

      const data = await res.json();
      if (res.ok) {
        setReportData(data);
        if (displayMode === 'detailed_full' && data.rows && data.rows.length > 0) {
          const rowKeys = data.rows.map((row: any) => 
            row.invoice_no || row.journal_id || row.ref_no || row.account_code || row.return_no || row.voucher_no
          ).filter(Boolean);
          if (rowKeys.length > 0) {
            try {
              const detailsRes = await fetch('/api/reports/query', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                  reportId: rId,
                  version: selectedVersion,
                  startDate,
                  endDate,
                  accountCode: overrideAccCode || accountCode || undefined,
                  customerId: customerId ? Number(customerId) : undefined,
                  supplierId: supplierId ? Number(supplierId) : undefined,
                  productId: productId ? Number(productId) : undefined,
                  fetchDetailsForKeys: rowKeys
                })
              });
              if (detailsRes.ok) {
                const detailsData = await detailsRes.json();
                if (detailsData.details) {
                  setRowDetails(detailsData.details);
                }
              }
            } catch (err) {
              console.error('Failed to load bulk details on execute:', err);
            }
          }
        }
      } else {
        throw new Error(data.message || 'Failed to query report');
      }
    } catch (err: any) {
      if (err.message && err.message.toLowerCase().includes('not found')) {
        console.error(`Missing report plugin: ${rId} (v${selectedVersion})`);
        setError('هذا التقرير غير متاح حالياً أو لم يتم تفعيله.');
      } else {
        setError(err.message || 'Error compiling report');
      }
    } finally {
      setLoading(false);
      resolve();
    }
  };

  // Saved Filters CRUD
  const saveCurrentFilter = async () => {
    if (!filterName.trim()) return;
    try {
      const res = await fetch('/api/reports/filters', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          reportId: selectedReportId,
          version: selectedVersion,
          name: filterName,
          filterJson: JSON.stringify({
            startDate,
            endDate,
            accountCode,
            customerId,
            supplierId,
            productId,
            advancedConditions
          })
        })
      });
      if (res.ok) {
        setFilterName('');
        // Reload saved filters
      }
    } catch (err) {
      console.error(err);
    }
  };

  const handleDrillDown = (row: any, key: string) => {
    // Implement drill-down transition workflow inline
    if (key === 'invoice_no' && row.invoice_no) {
      setSelectedReportId('sales');
      setStartDate('1970-01-01');
      // Set filter condition
      setAdvancedConditions([
        { field: 'invoice_no', operator: 'Equals', value: row.invoice_no }
      ]);
      setActiveTab('report');
      setTimeout(() => handleExecuteReport('sales'), 100);
    }
  };

  const toggleCategory = (catKey: string) => {
    setCollapsedCategories(prev => ({
      ...prev,
      [catKey]: !prev[catKey]
    }));
  };

  const getFilteredReports = (catKey: string) => {
    const list = REPORT_METADATA[catKey] || [];
    if (!sidebarSearch.trim()) return list;
    
    return list.filter(r => 
      r.labelAr.toLowerCase().includes(sidebarSearch.toLowerCase()) || 
      r.labelEn.toLowerCase().includes(sidebarSearch.toLowerCase()) ||
      r.id.toLowerCase().includes(sidebarSearch.toLowerCase()) ||
      (r.descAr && r.descAr.toLowerCase().includes(sidebarSearch.toLowerCase())) ||
      (r.descEn && r.descEn.toLowerCase().includes(sidebarSearch.toLowerCase()))
    );
  };

  return (
    <div 
      dir={locale === 'ar' ? 'rtl' : 'ltr'} 
      className="flex h-screen bg-[var(--bg-base)] text-[var(--text-base)] overflow-hidden font-sans"
    >
      {/* Category Sidebar Navigation */}
      <div className={`${showSidebar ? 'w-80 border-e' : 'w-0 border-e-0'} border-[var(--border-base)] bg-[var(--bg-surface)] flex flex-col no-print shrink-0 select-none transition-all duration-300 overflow-hidden`}>
        <div className="p-4 border-b border-[var(--border-base)] space-y-3">
          <div className="flex items-center gap-2 text-primary">
            <Database size={20} className="animate-logo-rebrand" />
            <span className="font-bold text-sm tracking-wider uppercase">BI Reporting Suite</span>
          </div>

          <div className="relative">
            <Search size={14} className="absolute start-2.5 top-2.5 text-muted" />
            <input
              type="text"
              placeholder={locale === 'ar' ? 'ابحث عن تقرير...' : 'Filter reports...'}
              value={sidebarSearch}
              onChange={(e) => setSidebarSearch(e.target.value)}
              className="w-full bg-[var(--bg-base)] border border-[var(--border-base)] text-bright text-xs ps-8 pe-3 py-2 rounded-lg focus:outline-none focus:border-primary"
            />
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-3 space-y-2 text-start">
          {/* Dashboard Item */}
          <button
            onClick={() => setActiveTab('dashboard')}
            className={`w-full flex items-center justify-between p-2.5 rounded-lg text-xs font-semibold transition-all hover:bg-[var(--bg-hover)] cursor-pointer ${
              activeTab === 'dashboard' ? 'bg-[var(--bg-hover)] text-primary border-s-2 border-primary' : 'text-muted'
            }`}
          >
            <span>{locale === 'ar' ? 'لوحة القيادة وذكاء الأعمال' : 'Analytics Dashboard'}</span>
            <Activity size={14} />
          </button>

          {/* 1. Pinned & Favorites accordion folder */}
          {favorites.length > 0 && (
            <div className="space-y-0.5 border border-dashed border-primary/30 p-2 rounded-lg bg-primary/5">
              <div className="flex items-center justify-between text-xs font-bold text-primary mb-1 px-1">
                <div className="flex items-center gap-1.5">
                  <Pin size={12} className="fill-current text-primary" />
                  <span>{locale === 'ar' ? 'التقارير المثبتة' : 'Pinned & Favorites'}</span>
                </div>
                <span className="text-[10px] bg-primary/10 border border-primary/20 text-primary px-1.5 py-0.5 rounded">{favorites.length}</span>
              </div>
              {favorites.map(fav => {
                const meta = getReportMetaById(fav.target_id);
                if (!meta) return null;
                const isActive = selectedReportId === fav.target_id && activeTab === 'report';
                return (
                  <div key={fav.id} className="flex justify-between items-center group">
                    <button
                      onClick={() => {
                        setSelectedReportId(fav.target_id);
                        setActiveTab('report');
                        setReportData(null);
                        trackReportOpen(fav.target_id);
                      }}
                      className={`flex-1 text-start text-xs p-1.5 rounded transition-all hover:bg-[var(--bg-hover)] cursor-pointer truncate ${
                        isActive ? 'text-primary font-bold' : 'text-muted hover:text-bright'
                      }`}
                    >
                      {locale === 'ar' ? meta.labelAr : meta.labelEn}
                    </button>
                    <button
                      onClick={() => toggleFavorite(fav.target_id)}
                      className="opacity-0 group-hover:opacity-100 text-muted hover:text-rose-400 transition-opacity cursor-pointer px-1"
                    >
                      <X size={12} />
                    </button>
                  </div>
                );
              })}
            </div>
          )}

          {/* 2. Recently Opened Reports */}
          {recentReports.length > 0 && (
            <div className="space-y-0.5 border border-dashed border-secondary/20 p-2 rounded-lg bg-secondary/5">
              <div className="flex items-center justify-between text-xs font-bold text-secondary mb-1 px-1">
                <div className="flex items-center gap-1.5">
                  <Clock size={12} />
                  <span>{locale === 'ar' ? 'المفتوحة مؤخراً' : 'Recently Opened'}</span>
                </div>
              </div>
              {recentReports.map(id => {
                const meta = getReportMetaById(id);
                if (!meta) return null;
                const isActive = selectedReportId === id && activeTab === 'report';
                return (
                  <button
                    key={id}
                    onClick={() => {
                      setSelectedReportId(id);
                      setActiveTab('report');
                      setReportData(null);
                      trackReportOpen(id);
                    }}
                    className={`w-full text-start text-xs p-1.5 rounded transition-all hover:bg-[var(--bg-hover)] cursor-pointer truncate ${
                      isActive ? 'text-secondary font-bold' : 'text-muted hover:text-bright'
                    }`}
                  >
                    {locale === 'ar' ? meta.labelAr : meta.labelEn}
                  </button>
                );
              })}
            </div>
          )}

          {/* 3. Frequently Used Reports */}
          {(() => {
            const sortedFreq = Object.entries(frequentReports)
              .sort((a, b) => b[1] - a[1])
              .slice(0, 3)
              .map(entry => entry[0]);

            if (sortedFreq.length === 0) return null;

            return (
              <div className="space-y-0.5 border border-dashed border-accent/20 p-2 rounded-lg bg-accent/5">
                <div className="flex items-center justify-between text-xs font-bold text-accent mb-1 px-1">
                  <div className="flex items-center gap-1.5">
                    <TrendingUp size={12} />
                    <span>{locale === 'ar' ? 'الأكثر استخداماً' : 'Frequently Used'}</span>
                  </div>
                </div>
                {sortedFreq.map(id => {
                  const meta = getReportMetaById(id);
                  if (!meta) return null;
                  const isActive = selectedReportId === id && activeTab === 'report';
                  return (
                    <button
                      key={id}
                      onClick={() => {
                        setSelectedReportId(id);
                        setActiveTab('report');
                        setReportData(null);
                        trackReportOpen(id);
                      }}
                      className={`w-full text-start text-xs p-1.5 rounded transition-all hover:bg-[var(--bg-hover)] cursor-pointer truncate ${
                        isActive ? 'text-accent font-bold' : 'text-muted hover:text-bright'
                      }`}
                    >
                      {locale === 'ar' ? meta.labelAr : meta.labelEn}
                    </button>
                  );
                })}
              </div>
            );
          })()}

          {/* 4. Categorized accordion folders */}
          {CATEGORIES.map(cat => {
            const filtered = getFilteredReports(cat.key);
            if (sidebarSearch.trim() && filtered.length === 0) return null;
            // Expand automatically if searching, otherwise use state
            const isCollapsed = sidebarSearch.trim() ? false : collapsedCategories[cat.key];

            return (
              <div key={cat.key} className="space-y-1">
                <button
                  onClick={() => toggleCategory(cat.key)}
                  className="w-full flex items-center justify-between p-2 rounded-lg text-xs font-bold text-muted hover:bg-[var(--bg-hover)] hover:text-bright transition-colors cursor-pointer"
                >
                  <div className="flex items-center gap-2">
                    <FolderOpen size={14} className="text-primary" />
                    <span>
                      {locale === 'ar' 
                        ? `${cat.labelAr} (${filtered.length})` 
                        : `${cat.labelEn} (${filtered.length})`}
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    {isCollapsed ? (locale === 'ar' ? <ChevronLeft size={14} /> : <ChevronRight size={14} />) : <ChevronDown size={14} />}
                  </div>
                </button>

                {!isCollapsed && (
                  <div className="ps-4 pe-2 space-y-0.5 border-s border-[var(--border-base)] ms-3">
                    {filtered.map(rep => {
                      const isActive = selectedReportId === rep.id && activeTab === 'report';
                      const isFavorited = favorites.some(f => f.target_id === rep.id);
                      const isDisabled = rep.disabled;

                      if (isDisabled) {
                        return (
                          <div key={rep.id} className="flex justify-between items-center text-xs p-1.5 text-muted opacity-45 cursor-not-allowed select-none ps-2">
                            <span className="truncate">{locale === 'ar' ? rep.labelAr : rep.labelEn}</span>
                            <span className="text-[9px] bg-[var(--bg-base)] border border-[var(--border-base)] px-1.5 py-0.5 rounded text-amber-500 font-bold shrink-0">
                              {locale === 'ar' ? 'غير متوفر حالياً' : 'Not Available'}
                            </span>
                          </div>
                        );
                      }

                      return (
                        <div key={rep.id} className="flex justify-between items-center group">
                          <button
                            onClick={() => {
                              setSelectedReportId(rep.id);
                              setActiveTab('report');
                              setReportData(null);
                              trackReportOpen(rep.id);
                            }}
                            className={`flex-1 text-start text-xs p-1.5 rounded transition-all hover:bg-[var(--bg-hover)] cursor-pointer truncate ${
                              isActive ? 'text-primary font-bold' : 'text-muted hover:text-bright'
                            }`}
                          >
                            {locale === 'ar' ? rep.labelAr : rep.labelEn}
                          </button>
                          
                          <button
                            onClick={() => toggleFavorite(rep.id)}
                            className="opacity-0 group-hover:opacity-100 text-muted hover:text-primary transition-opacity cursor-pointer px-1"
                          >
                            <Pin size={12} className={isFavorited ? 'text-primary fill-current' : ''} />
                          </button>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}

          <div className="border-t border-[var(--border-base)] my-3"></div>

          {/* Builder Custom Reports & Admin */}
          <button
            onClick={() => setActiveTab('custom')}
            className={`w-full flex items-center justify-between p-2.5 rounded-lg text-xs font-semibold transition-all hover:bg-hover cursor-pointer ${
              activeTab === 'custom' ? 'bg-[var(--bg-hover)] text-primary' : 'text-muted'
            }`}
          >
            <span>{locale === 'ar' ? 'منشئ التقارير المخصصة' : 'Custom Report Builder'}</span>
            <Plus size={14} />
          </button>
          
          <button
            onClick={() => setActiveTab('insights')}
            className={`w-full flex items-center justify-between p-2.5 rounded-lg text-xs font-semibold transition-all hover:bg-hover cursor-pointer ${
              activeTab === 'insights' ? 'bg-[var(--bg-hover)] text-primary' : 'text-muted'
            }`}
          >
            <span>{locale === 'ar' ? 'ذكاء وتحليلات الأعمال' : 'BI Insights Panel'}</span>
            <Sparkles size={14} />
          </button>

          {user?.role === 'Administrator' && (
            <button
              onClick={() => setActiveTab('health')}
              className={`w-full flex items-center justify-between p-2.5 rounded-lg text-xs font-semibold transition-all hover:bg-hover cursor-pointer ${
                activeTab === 'health' ? 'bg-[var(--bg-hover)] text-primary' : 'text-muted'
              }`}
            >
              <span>{locale === 'ar' ? 'مراقبة صحة النظام' : 'Report Health Monitor'}</span>
              <Activity size={14} />
            </button>
          )}
        </div>
      </div>

      {/* Main Workspace Area */}
      <div className="flex-1 flex flex-col overflow-hidden bg-[var(--bg-base)]">
        {/* Top Navbar */}
        <div className="h-14 border-b border-[var(--border-base)] bg-[var(--bg-surface)] px-6 flex items-center justify-between no-print select-none">
          <div className="flex items-center gap-3">
            <button
              onClick={() => setShowSidebar(!showSidebar)}
              className="p-1.5 hover:bg-[var(--bg-hover)] rounded-lg text-muted hover:text-bright focus:outline-none transition-all cursor-pointer flex items-center justify-center"
              title={locale === 'ar' ? 'عرض/إخفاء القائمة' : 'Toggle Sidebar'}
            >
              <Menu size={18} />
            </button>
            {activeTab === 'report' && selectedReportMeta ? (
              <span className="text-sm font-extrabold text-primary">
                {locale === 'ar' ? `تقرير: ${selectedReportMeta.labelAr}` : `Report: ${selectedReportMeta.labelEn}`}
              </span>
            ) : (
              <span className="text-sm font-bold text-bright capitalize">{activeTab} Workstation</span>
            )}
          </div>

          <div className="flex items-center gap-4 text-xs">
            {/* Quick module selection */}
            {activeTab === 'report' && (
              <div className="flex gap-2">
                <button
                  onClick={() => setShowColumnManager(!showColumnManager)}
                  className="flex items-center gap-1 px-3 py-1.5 border border-[var(--border-base)] rounded-lg bg-[var(--bg-base)] text-muted hover:text-bright cursor-pointer"
                >
                  <Sliders size={12} />
                  <span>{locale === 'ar' ? 'الأعمدة' : 'Columns'}</span>
                </button>
                <button
                  onClick={() => setShowAdvancedFilters(!showAdvancedFilters)}
                  className="flex items-center gap-1 px-3 py-1.5 border border-[var(--border-base)] rounded-lg bg-[var(--bg-base)] text-muted hover:text-bright cursor-pointer"
                >
                  <Sliders size={12} />
                  <span>{locale === 'ar' ? 'التصفية المتقدمة' : 'Filters'}</span>
                </button>
              </div>
            )}

            {/* Language Switcher */}
            <div className="text-muted font-bold">
              {user ? `${user.username} (${user.role})` : 'Guest'}
            </div>
          </div>
        </div>

        {/* Content canvas */}
        <div className="flex-1 overflow-y-auto p-6 space-y-6">
          {activeTab === 'dashboard' && (
            <BIDashboard
              locale={locale}
              onOpenReport={(id: string) => {
                setSelectedReportId(id);
                setActiveTab('report');
              }}
              favorites={favorites}
              toggleFavorite={toggleFavorite}
            />
          )}

          {activeTab === 'report' && (
            <div className="space-y-6">
              {/* Dynamic Query Controls (Sticky Filter Panel) */}
              <div className="bg-surface p-4 rounded-xl border border-base space-y-4 text-start sticky top-0 z-20 shadow-md">
                {/* Live validation warning */}
                {startDate && endDate && startDate > endDate && (
                  <div className="p-2.5 bg-rose-500/10 border border-rose-500/20 text-rose-400 rounded-lg text-xs flex items-center gap-2">
                    <AlertCircle size={14} />
                    <span>{locale === 'ar' ? 'تنبيه: تاريخ البداية لا يمكن أن يكون بعد تاريخ النهاية!' : 'Warning: Start Date cannot be after End Date!'}</span>
                  </div>
                )}

                {/* Date Shortcuts & Presets Row */}
                <div className="flex flex-wrap items-center justify-between gap-4 border-b border-base pb-3">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-xs text-muted font-bold mr-1">{locale === 'ar' ? 'فترات سريعة:' : 'Quick Dates:'}</span>
                    {(['today', 'yesterday', 'this_week', 'this_month', 'last_month', 'this_year'] as const).map(preset => (
                      <button
                        key={preset}
                        onClick={() => handleDateShortcut(preset)}
                        className="px-2.5 py-1 text-[11px] border border-base bg-[var(--bg-base)] rounded hover:text-primary hover:border-primary transition-all cursor-pointer font-semibold"
                      >
                        {preset === 'today' ? (locale === 'ar' ? 'اليوم' : 'Today') :
                         preset === 'yesterday' ? (locale === 'ar' ? 'أمس' : 'Yesterday') :
                         preset === 'this_week' ? (locale === 'ar' ? 'هذا الأسبوع' : 'This Week') :
                         preset === 'this_month' ? (locale === 'ar' ? 'هذا الشهر' : 'This Month') :
                         preset === 'last_month' ? (locale === 'ar' ? 'الشهر الماضي' : 'Last Month') :
                         (locale === 'ar' ? 'هذا العام' : 'This Year')}
                      </button>
                    ))}
                  </div>

                  {/* Filter Presets Management */}
                  <div className="flex items-center gap-2">
                    <span className="text-xs text-muted font-bold">{locale === 'ar' ? 'النماذج المحفوظة:' : 'Presets:'}</span>
                    <select
                      value={selectedPresetKey}
                      onChange={(e) => handleApplyFilterPreset(e.target.value)}
                      className="text-xs bg-[var(--bg-base)] text-bright border border-base rounded-lg px-2 py-1 outline-none"
                    >
                      <option value="">{locale === 'ar' ? '-- اختر نموذج --' : '-- Select Preset --'}</option>
                      {Object.keys(filterPresets).map(k => (
                        <option key={k} value={k}>{k}</option>
                      ))}
                    </select>

                    <div className="flex items-center gap-1.5 border-l border-base pl-2.5">
                      <input
                        type="text"
                        placeholder={locale === 'ar' ? 'اسم النموذج الجديد...' : 'New preset name...'}
                        value={newPresetName}
                        onChange={(e) => setNewPresetName(e.target.value)}
                        className="bg-[var(--bg-base)] border border-base text-bright text-[11px] px-2 py-1 rounded focus:outline-none"
                      />
                      <button
                        onClick={handleSaveFilterPreset}
                        className="px-2 py-1 bg-primary/20 hover:bg-primary/30 text-primary border border-primary/30 rounded text-[11px] font-bold cursor-pointer"
                      >
                        {locale === 'ar' ? 'حفظ' : 'Save'}
                      </button>
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
                  {/* Parameter Fields */}
                  <div>
                    <label className="block text-xs font-semibold text-muted mb-1">{locale === 'ar' ? 'تاريخ البداية' : 'Start Date'}</label>
                    <input
                      type="date"
                      value={startDate}
                      onChange={(e) => setStartDate(e.target.value)}
                      className="w-full bg-[var(--bg-base)] border border-base text-bright text-xs px-3 py-1.5 rounded-lg focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-muted mb-1">{locale === 'ar' ? 'تاريخ النهاية' : 'End Date'}</label>
                    <input
                      type="date"
                      value={endDate}
                      onChange={(e) => setEndDate(e.target.value)}
                      className="w-full bg-[var(--bg-base)] border border-base text-bright text-xs px-3 py-1.5 rounded-lg focus:outline-none"
                    />
                  </div>

                  {/* Account Filter */}
                  {isFilterSupported('account') && (
                    <div>
                      <label className="block text-xs font-semibold text-muted mb-1">{locale === 'ar' ? 'الحساب المحاسبي' : 'Account'}</label>
                      <select
                        value={accountCode}
                        onChange={(e) => setAccountCode(e.target.value)}
                        className="w-full bg-[var(--bg-base)] border border-base text-bright text-xs px-2.5 py-1.5 rounded-lg"
                      >
                        <option value="">{locale === 'ar' ? '-- الكل --' : '-- All --'}</option>
                        {accounts.map(a => <option key={a.account_code} value={a.account_code}>{a.account_code} - {a.name_ar}</option>)}
                      </select>
                    </div>
                  )}

                  {/* Customer Filter */}
                  {isFilterSupported('customer') && (
                    <div>
                      <label className="block text-xs font-semibold text-muted mb-1">{locale === 'ar' ? 'العميل' : 'Customer'}</label>
                      <select
                        value={customerId}
                        onChange={(e) => setCustomerId(e.target.value)}
                        className="w-full bg-[var(--bg-base)] border border-base text-bright text-xs px-2.5 py-1.5 rounded-lg"
                      >
                        <option value="">{locale === 'ar' ? '-- الكل --' : '-- All --'}</option>
                        {customers.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
                      </select>
                    </div>
                  )}

                  {/* Supplier Filter */}
                  {isFilterSupported('supplier') && (
                    <div>
                      <label className="block text-xs font-semibold text-muted mb-1">{locale === 'ar' ? 'المورد' : 'Supplier'}</label>
                      <select
                        value={supplierId}
                        onChange={(e) => setSupplierId(e.target.value)}
                        className="w-full bg-[var(--bg-base)] border border-base text-bright text-xs px-2.5 py-1.5 rounded-lg"
                      >
                        <option value="">{locale === 'ar' ? '-- الكل --' : '-- All --'}</option>
                        {suppliers.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
                      </select>
                    </div>
                  )}

                  {/* Product Filter */}
                  {isFilterSupported('product') && (
                    <div>
                      <label className="block text-xs font-semibold text-muted mb-1">{locale === 'ar' ? 'المنتج' : 'Product'}</label>
                      <select
                        value={productId}
                        onChange={(e) => setProductId(e.target.value)}
                        className="w-full bg-[var(--bg-base)] border border-base text-bright text-xs px-2.5 py-1.5 rounded-lg"
                      >
                        <option value="">{locale === 'ar' ? '-- الكل --' : '-- All --'}</option>
                        {productsList.map(p => <option key={p.id} value={p.id}>{locale === 'ar' ? p.name_ar : p.name_en}</option>)}
                      </select>
                    </div>
                  )}

                  {/* Warehouse Filter */}
                  {isFilterSupported('warehouse') && (
                    <div>
                      <label className="block text-xs font-semibold text-muted mb-1">{locale === 'ar' ? 'المستودع' : 'Warehouse'}</label>
                      <select
                        value={warehouse}
                        onChange={(e) => setWarehouse(e.target.value)}
                        className="w-full bg-[var(--bg-base)] border border-base text-bright text-xs px-2.5 py-1.5 rounded-lg"
                      >
                        <option value="">{locale === 'ar' ? '-- الكل --' : '-- All --'}</option>
                        {warehouses.map(w => <option key={w.id} value={w.id}>{locale === 'ar' ? w.nameAr : w.nameEn}</option>)}
                      </select>
                    </div>
                  )}

                  {/* Branch Filter */}
                  {isFilterSupported('branch') && (
                    <div>
                      <label className="block text-xs font-semibold text-muted mb-1">{locale === 'ar' ? 'الفرع' : 'Branch'}</label>
                      <select
                        value={branch}
                        onChange={(e) => setBranch(e.target.value)}
                        className="w-full bg-[var(--bg-base)] border border-base text-bright text-xs px-2.5 py-1.5 rounded-lg"
                      >
                        <option value="">{locale === 'ar' ? '-- الكل --' : '-- All --'}</option>
                        {branches.map(b => <option key={b.id} value={b.id}>{locale === 'ar' ? b.nameAr : b.nameEn}</option>)}
                      </select>
                    </div>
                  )}

                  {/* Currency Filter */}
                  {isFilterSupported('currency') && (
                    <div>
                      <label className="block text-xs font-semibold text-muted mb-1">{locale === 'ar' ? 'العملة' : 'Currency'}</label>
                      <select
                        value={currency}
                        onChange={(e) => setCurrency(e.target.value)}
                        className="w-full bg-[var(--bg-base)] border border-base text-bright text-xs px-2.5 py-1.5 rounded-lg"
                      >
                        <option value="">{locale === 'ar' ? '-- الكل --' : '-- All --'}</option>
                        {currencies.map(c => <option key={c} value={c}>{c}</option>)}
                      </select>
                    </div>
                  )}

                  {/* Cost Center Filter */}
                  {isFilterSupported('costCenter') && (
                    <div>
                      <label className="block text-xs font-semibold text-muted mb-1">{locale === 'ar' ? 'مركز التكلفة' : 'Cost Center'}</label>
                      <select
                        value={costCenter}
                        onChange={(e) => setCostCenter(e.target.value)}
                        className="w-full bg-[var(--bg-base)] border border-base text-bright text-xs px-2.5 py-1.5 rounded-lg"
                      >
                        <option value="">{locale === 'ar' ? '-- الكل --' : '-- All --'}</option>
                        {costCenters.map(cc => <option key={cc.id} value={cc.id}>{locale === 'ar' ? cc.nameAr : cc.nameEn}</option>)}
                      </select>
                    </div>
                  )}

                  {/* Project Filter */}
                  {isFilterSupported('project') && (
                    <div>
                      <label className="block text-xs font-semibold text-muted mb-1">{locale === 'ar' ? 'المشروع' : 'Project'}</label>
                      <select
                        value={project}
                        onChange={(e) => setProject(e.target.value)}
                        className="w-full bg-[var(--bg-base)] border border-base text-bright text-xs px-2.5 py-1.5 rounded-lg"
                      >
                        <option value="">{locale === 'ar' ? '-- الكل --' : '-- All --'}</option>
                        {projects.map(p => <option key={p.id} value={p.id}>{locale === 'ar' ? p.nameAr : p.nameEn}</option>)}
                      </select>
                    </div>
                  )}
                </div>

                {/* Show/Hide Layout options */}
                {showAdvancedFilters && (
                  <FilterBuilder
                    columns={reportData?.headers || []}
                    conditions={advancedConditions}
                    onChange={setAdvancedConditions}
                    locale={locale}
                  />
                )}

                {showColumnManager && (
                  <ColumnManager
                    columns={reportData?.headers || []}
                    layout={columnLayouts}
                    onChange={setColumnLayouts}
                    locale={locale}
                  />
                )}

                {/* Density Selector & Print options */}
                <div className="flex flex-wrap gap-6 items-center border-t border-base pt-3 mt-1">
                  <div className="flex items-center gap-3">
                    <span className="text-xs font-semibold text-muted">{locale === 'ar' ? 'حجم الجدول:' : 'Density Mode:'}</span>
                    <div className="flex bg-[var(--bg-base)] border border-base rounded-lg p-0.5">
                      {(['comfortable', 'compact', 'ultra_compact'] as const).map((mode) => (
                        <button
                          key={mode}
                          onClick={() => {
                            setDensity(mode);
                            localStorage.setItem('reports_density', mode);
                          }}
                          className={`px-2.5 py-1 rounded-md text-xs font-bold transition-all cursor-pointer ${
                            density === mode 
                              ? 'bg-primary text-[var(--bg-base)]' 
                              : 'text-muted hover:text-bright'
                          }`}
                        >
                          {mode === 'comfortable' ? (locale === 'ar' ? 'مريح' : 'Cozy') :
                           mode === 'compact' ? (locale === 'ar' ? 'مدمج' : 'Compact') :
                           (locale === 'ar' ? 'دقيق جداً' : 'Ultra Compact')}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="flex items-center gap-3">
                    <span className="text-xs font-semibold text-muted">{locale === 'ar' ? 'عرض التقرير:' : 'Report View:'}</span>
                    <div className="flex bg-[var(--bg-base)] border border-base rounded-lg p-0.5">
                      {(['summary', 'normal', 'detailed_simple', 'detailed_full'] as const).map((mode) => (
                        <button
                          key={mode}
                          onClick={() => handleDisplayModeChange(mode)}
                          className={`px-2.5 py-1 rounded-md text-xs font-bold transition-all cursor-pointer ${
                            displayMode === mode 
                              ? 'bg-primary text-[var(--bg-base)]' 
                              : 'text-muted hover:text-bright'
                          }`}
                        >
                          {mode === 'summary' ? (locale === 'ar' ? 'ملخص' : 'Summary') :
                           mode === 'normal' ? (locale === 'ar' ? 'عادي' : 'Normal') :
                           mode === 'detailed_simple' ? (locale === 'ar' ? 'مفصل مبسط' : 'Simplified Detailed') :
                           (locale === 'ar' ? 'مفصل كامل' : 'Full Detailed')}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-4">
                    <div className="flex items-center gap-2">
                      <span className="text-xs text-bright font-semibold">{locale === 'ar' ? 'حالة الختم:' : 'Stamp Status:'}</span>
                      <select
                        value={stampStatus}
                        onChange={(e) => setStampStatus(e.target.value as 'stamped' | 'unstamped')}
                        className="text-xs bg-[var(--bg-base)] text-bright border border-base rounded-lg px-2.5 py-1 focus:ring-0 focus:border-primary cursor-pointer outline-none font-bold"
                      >
                        <option value="unstamped">{locale === 'ar' ? 'غير مختوم' : 'Not Stamped'}</option>
                        <option value="stamped">{locale === 'ar' ? 'مختوم' : 'Stamped'}</option>
                      </select>
                    </div>
                    <label className="flex items-center gap-2 text-xs text-bright cursor-pointer select-none">
                      <input
                        type="checkbox"
                        checked={showSignatureOption}
                        onChange={(e) => setShowSignatureOption(e.target.checked)}
                        className="rounded border-[var(--border-base)] bg-[var(--bg-base)] text-primary focus:ring-0 focus:ring-offset-0 w-4 h-4 cursor-pointer"
                      />
                      <span>{locale === 'ar' ? 'إظهار مكان التوقيع' : 'Show Signature Area'}</span>
                    </label>

                    <div className="flex items-center gap-2 border-l border-[var(--border-base)] pl-4 ml-2">
                      <span className="text-xs font-semibold text-muted">{locale === 'ar' ? 'اتجاه الصفحة:' : 'Orientation:'}</span>
                      <select
                        value={printOrientation}
                        onChange={(e) => setPrintOrientation(e.target.value as any)}
                        className="text-xs bg-[var(--bg-base)] text-bright border border-base rounded-lg px-2.5 py-1 focus:ring-0 focus:border-primary cursor-pointer outline-none"
                      >
                        <option value="auto">{locale === 'ar' ? 'تلقائي' : 'Auto'}</option>
                        <option value="portrait">{locale === 'ar' ? 'طولي' : 'Portrait'}</option>
                        <option value="landscape">{locale === 'ar' ? 'عرضي' : 'Landscape'}</option>
                      </select>
                    </div>
                  </div>
                </div>

                {/* Run / Exports controls */}
                <div className="flex flex-wrap justify-between items-center pt-3 border-t border-base gap-2">
                  <div className="flex gap-2">
                    <button
                      onClick={() => handleExecuteReport()}
                      disabled={loading}
                      className="flex items-center gap-1.5 bg-primary hover:bg-[var(--color-primary-hover)] text-[var(--bg-base)] text-xs font-bold px-4 py-2 rounded-lg cursor-pointer"
                    >
                      <Play size={14} />
                      <span>{locale === 'ar' ? 'تشغيل التقرير' : 'Run Report'}</span>
                    </button>

                    <button
                      onClick={handleClearFilters}
                      className="flex items-center gap-1.5 border border-base bg-surface text-bright text-xs px-3 py-2 rounded-lg cursor-pointer hover:bg-hover"
                    >
                      <span>{locale === 'ar' ? 'إعادة تعيين الفلاتر' : 'Clear Filters'}</span>
                    </button>

                    <button
                      onClick={() => setActiveTab('pivot')}
                      disabled={!reportData}
                      className="flex items-center gap-1.5 border border-base bg-surface text-bright text-xs px-3 py-2 rounded-lg cursor-pointer hover:bg-hover"
                    >
                      <span>{locale === 'ar' ? 'تحليل محوري' : 'Pivot Table'}</span>
                    </button>
                  </div>

                  {reportData && (
                    <div className="flex gap-1.5">
                      <button
                        onClick={handleExcelExport}
                        className="p-2 border border-base bg-[var(--bg-base)] rounded-lg hover:bg-hover text-muted hover:text-bright cursor-pointer"
                        title="Excel"
                      >
                        <FileSpreadsheet size={16} />
                      </button>
                      <button
                        onClick={handlePrint}
                        className="p-2 border border-base bg-[var(--bg-base)] rounded-lg hover:bg-hover text-muted hover:text-bright cursor-pointer"
                        title="Print"
                      >
                        <Printer size={16} />
                      </button>
                    </div>
                  )}
                </div>
              </div>

              {/* Data Grid Display or Report Preview Summary Card */}
              {error && (
                <div className="p-4 bg-red-500/10 border border-red-500/20 text-red-400 rounded-xl text-xs flex items-center gap-2">
                  <AlertCircle size={16} />
                  <span>{error}</span>
                </div>
              )}
              {reportData ? (
                <div className="w-full bg-[var(--bg-surface)] border border-[var(--border-base)] rounded-xl overflow-hidden shadow-sm">
                  <ReportGrid
                    density={density}
                    columns={reportData?.headers || []}
                    rows={reportData?.rows || []}
                    totalRows={reportData?.totalRows || 0}
                    loading={loading}
                    page={page}
                    pageSize={pageSize}
                    sortBy={sortBy}
                    sortDir={sortDir}
                    locale={locale}
                    onPageChange={(p) => { setPage(p); setTimeout(() => handleExecuteReport(), 50); }}
                    onSort={(col) => {
                      const dir = sortBy === col && sortDir === 'DESC' ? 'ASC' : 'DESC';
                      setSortBy(col);
                      setSortDir(dir);
                      setTimeout(() => handleExecuteReport(), 50);
                    }}
                    onDrillDown={handleDrillDown}
                    columnLayouts={columnLayouts}
                    reportId={selectedReportId}
                    displayMode={displayMode}
                    detailsHeaders={reportData?.detailsHeaders || []}
                    rowDetails={rowDetails}
                    loadingRowDetails={loadingRowDetails}
                    onFetchRowDetails={handleFetchRowDetails}
                  />
                </div>
              ) : (
                /* Report Preview Card before running */
                <div className="bg-surface border border-base rounded-xl p-8 max-w-2xl mx-auto text-start space-y-6 shadow-sm">
                  <div className="flex items-start gap-4">
                    <div className="p-3 bg-primary/10 rounded-xl text-primary">
                      <FolderOpen size={28} />
                    </div>
                    <div className="space-y-1">
                      <h3 className="text-base font-extrabold text-bright">
                        {locale === 'ar' ? selectedReportMeta?.labelAr : selectedReportMeta?.labelEn}
                      </h3>
                      <p className="text-xs text-muted leading-relaxed">
                        {locale === 'ar' ? selectedReportMeta?.descAr : selectedReportMeta?.descEn}
                      </p>
                    </div>
                  </div>

                  <div className="border-t border-base pt-4 space-y-3">
                    <div className="text-xs font-bold text-bright">{locale === 'ar' ? 'مواصفات الاستعلام الحالية:' : 'Current Query Specifications:'}</div>
                    
                    <div className="grid grid-cols-2 gap-4 text-xs">
                      <div className="p-3 bg-[var(--bg-base)] border border-base rounded-lg space-y-1">
                        <span className="text-muted text-[10px] uppercase font-bold">{locale === 'ar' ? 'فترة التقرير' : 'Report Period'}</span>
                        <div className="font-mono text-bright font-semibold">{startDate} ➔ {endDate}</div>
                      </div>

                      <div className="p-3 bg-[var(--bg-base)] border border-base rounded-lg space-y-1">
                        <span className="text-muted text-[10px] uppercase font-bold">{locale === 'ar' ? 'سرعة التوليد المتوقعة' : 'Estimated Gen Time'}</span>
                        <div className="font-mono text-emerald-400 font-semibold">&lt; 0.5s ({locale === 'ar' ? 'فوري' : 'Instant'})</div>
                      </div>
                    </div>
                  </div>

                  <div className="flex justify-between items-center pt-4 border-t border-base">
                    <div className="text-xs text-muted">
                      {locale === 'ar' ? '* انقر على زر تشغيل لعرض نتائج التقرير.' : '* Click Run Report to execute the database query.'}
                    </div>

                    <button
                      onClick={() => handleExecuteReport()}
                      disabled={loading}
                      className="flex items-center gap-2 bg-primary hover:bg-[var(--color-primary-hover)] text-[var(--bg-base)] text-xs font-extrabold px-6 py-2.5 rounded-lg cursor-pointer transition-all shadow-sm"
                    >
                      <Play size={14} />
                      <span>{locale === 'ar' ? 'عرض التقرير الآن' : 'Run & Generate'}</span>
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}
          {activeTab === 'pivot' && reportData && (
            <PivotBuilder
              columns={reportData.headers}
              rows={reportData.rows}
              locale={locale}
            />
          )}

          {activeTab === 'custom' && (
            <CustomReportBuilder
              locale={locale}
              onRun={async (config) => {
                // Compile dynamic visual queries
                setError('');
                setLoading(true);
                setActiveTab('report');
                try {
                  const res = await fetch('/api/reports/query', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                      reportId: 'custom_query',
                      version: '1.0.0',
                      baseTable: config.baseTable,
                      fields: config.fields,
                      joins: config.joins,
                      where: config.where
                    })
                  });
                  const json = await res.json();
                  if (res.ok) {
                    setReportData(json);
                  } else {
                    throw new Error(json.message);
                  }
                } catch (err: any) {
                  setError(err.message || 'Validation/execution failure');
                } finally {
                  setLoading(false);
                }
              }}
              onSave={(name, config) => {
                // CRUD save config
              }}
            />
          )}

          {activeTab === 'insights' && (
            <AIInsightsPanel locale={locale} />
          )}

          {activeTab === 'health' && (
            <AdminHealth locale={locale} />
          )}
        </div>
      </div>
    </div>
  );
}
