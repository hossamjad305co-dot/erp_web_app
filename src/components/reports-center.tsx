'use client';

import React, { useState, useEffect, useRef } from 'react';
import { useTranslation } from './rtl-provider';
import { useLoading } from './loading-provider';
import { 
  Search, Printer, FileSpreadsheet, Play, Download, AlertCircle, 
  ArrowRightLeft, FileDown, X, RefreshCw, Eye, Pin, PinOff,
  FolderOpen, Settings, Info, Sliders, ChevronDown, ChevronRight,
  TrendingUp, Layers, HelpCircle, Activity, Sparkles, Database, Plus, Trash
} from 'lucide-react';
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
  const [selectedVersion, setSelectedVersion] = useState('1.0.0');

  // Sidebar search & collapse
  const [sidebarSearch, setSidebarSearch] = useState('');
  const [collapsedCategories, setCollapsedCategories] = useState<Record<string, boolean>>({});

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

  // Filter parameters
  const [startDate, setStartDate] = useState(
    new Date(new Date().getFullYear(), new Date().getMonth(), 1).toISOString().split('T')[0]
  );
  const [endDate, setEndDate] = useState(new Date().toISOString().split('T')[0]);
  const [accountCode, setAccountCode] = useState('');
  const [customerId, setCustomerId] = useState('');
  const [supplierId, setSupplierId] = useState('');
  const [productId, setProductId] = useState('');
  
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
    if ((displayMode === 'detailed_simple' || displayMode === 'detailed_full') && reportData && reportData.rows && reportData.rows.length > 0) {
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
    { key: 'ACCOUNTING', labelAr: 'المحاسبة والمالية', labelEn: 'Accounting & GL', icon: 'Scale' },
    { key: 'WAREHOUSE', labelAr: 'المستودعات والمخازن', labelEn: 'Warehouse & Items', icon: 'Layers' },
    { key: 'CUSTOMERS', labelAr: 'حسابات العملاء', labelEn: 'Customers Ledger', icon: 'Users' },
    { key: 'SUPPLIERS', labelAr: 'حسابات الموردين', labelEn: 'Suppliers Ledger', icon: 'ShoppingBag' },
    { key: 'SALES', labelAr: 'المبيعات الفورية', labelEn: 'Sales Ledger', icon: 'TrendingUp' },
    { key: 'PURCHASES', labelAr: 'المشتريات والواردات', labelEn: 'Purchases Ledger', icon: 'ShoppingBag' },
    { key: 'BANKS', labelAr: 'الصندوق والبنوك', labelEn: 'Banks & Cashbox', icon: 'DollarSign' }
  ];

  // Map of reports in each category
  const REPORT_METADATA: Record<string, { id: string; labelAr: string; labelEn: string }[]> = {
    ACCOUNTING: [
      { id: 'trial_balance', labelAr: 'ميزان المراجعة بالأرصدة', labelEn: 'Trial Balance Sheet' },
      { id: 'general_ledger', labelAr: 'دفتر الأستاذ العام', labelEn: 'General Ledger Sheet' },
      { id: 'profit_loss', labelAr: 'قائمة الأرباح والخسائر', labelEn: 'Income Statement (P&L)' },
      { id: 'balance_sheet', labelAr: 'الميزانية العمومية الختامية', labelEn: 'Balance Sheet Statement' },
      { id: 'fixed_assets', labelAr: 'تقرير الأصول الثابتة والاهلاكات', labelEn: 'Fixed Assets Ledger' }
    ],
    WAREHOUSE: [
      { id: 'inventory', labelAr: 'تقرير تقييم المخزون العام', labelEn: 'Inventory Valuation' },
      { id: 'low_stock', labelAr: 'تقرير نواقص البضاعة', labelEn: 'Low Stock Level Alert' },
      { id: 'best_selling', labelAr: 'الأصناف الأكثر مبيعاً', labelEn: 'Best Selling Items' },
      { id: 'profit_by_product', labelAr: 'تقرير أرباح الأصناف المباعة', labelEn: 'Profit by Item' },
      { id: 'stock_card', labelAr: 'كارت حركة الصنف التفصيلي', labelEn: 'Detailed Stock Card' },
      { id: 'waste', labelAr: 'تقرير تالف ومفقودات المخزون', labelEn: 'Inventory Waste report' }
    ],
    CUSTOMERS: [
      { id: 'customer_statement', labelAr: 'كشف حساب عميل تفصيلي', labelEn: 'Customer Account Statement' },
      { id: 'customer_debts', labelAr: 'تقرير مديونية العملاء الإجمالي', labelEn: 'Customer Debts Balances' }
    ],
    SUPPLIERS: [
      { id: 'supplier_statement', labelAr: 'كشف حساب مورد تفصيلي', labelEn: 'Supplier Account Statement' },
      { id: 'supplier_debts', labelAr: 'تقرير مديونية الموردين الإجمالي', labelEn: 'Supplier Debts Balances' }
    ],
    SALES: [
      { id: 'sales', labelAr: 'تقرير المبيعات التفصيلي', labelEn: 'Detailed Sales Invoices' },
      { id: 'sales_returns', labelAr: 'تقرير مردودات المبيعات التفصيلي', labelEn: 'Sales Returns Sheet' }
    ],
    PURCHASES: [
      { id: 'purchase', labelAr: 'تقرير المشتريات التفصيلي', labelEn: 'Detailed Purchases' },
      { id: 'purchase_returns', labelAr: 'تقرير مردودات المشتريات التفصيلي', labelEn: 'Purchase Returns Sheet' }
    ],
    BANKS: [
      { id: 'cashbox', labelAr: 'تقرير حركة الصندوق والنقدية', labelEn: 'Cashbox Ledger Report' },
      { id: 'expenses', labelAr: 'تقرير المصاريف التشغيلية', labelEn: 'Operational Expenses Report' }
    ]
  };

  const getSelectedReportMeta = () => {
    for (const cat of Object.keys(REPORT_METADATA)) {
      const found = REPORT_METADATA[cat].find(r => r.id === selectedReportId);
      if (found) return found;
    }
    return null;
  };
  const selectedReportMeta = getSelectedReportMeta();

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
        if ((displayMode === 'detailed_simple' || displayMode === 'detailed_full') && data.rows && data.rows.length > 0) {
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
      r.id.toLowerCase().includes(sidebarSearch.toLowerCase())
    );
  };

  return (
    <div className="flex h-screen bg-[#0d1117] text-[#c9d1d9] overflow-hidden font-sans">
      {/* Category Sidebar Navigation */}
      <div className="w-80 border-r border-[#30363d] bg-[#161b22] flex flex-col no-print shrink-0 select-none">
        <div className="p-4 border-b border-[#30363d] space-y-3">
          <div className="flex items-center gap-2 text-primary">
            <Database size={20} className="animate-logo-rebrand" />
            <span className="font-bold text-sm tracking-wider uppercase">BI Reporting Suite</span>
          </div>

          <div className="relative">
            <Search size={14} className="absolute left-2.5 top-2.5 text-muted" />
            <input
              type="text"
              placeholder={locale === 'ar' ? 'ابحث عن تقرير...' : 'Filter reports...'}
              value={sidebarSearch}
              onChange={(e) => setSidebarSearch(e.target.value)}
              className="w-full bg-[#0d1117] border border-[#30363d] text-bright text-xs px-8 py-2 rounded-lg focus:outline-none focus:border-primary"
            />
          </div>
        </div>

        {/* Sidebar Accordion List */}
        <div className="flex-1 overflow-y-auto p-3 space-y-2 text-start">
          {/* Dashboard Item */}
          <button
            onClick={() => setActiveTab('dashboard')}
            className={`w-full flex items-center justify-between p-2.5 rounded-lg text-xs font-semibold transition-all hover:bg-hover cursor-pointer ${
              activeTab === 'dashboard' ? 'bg-[#21262d] text-primary border-l-2 border-primary' : 'text-muted'
            }`}
          >
            <span>{locale === 'ar' ? 'لوحة القيادة وذكاء الأعمال' : 'Analytics Dashboard'}</span>
            <Activity size={14} />
          </button>

          {CATEGORIES.map(cat => {
            const filtered = getFilteredReports(cat.key);
            if (sidebarSearch.trim() && filtered.length === 0) return null;
            const isCollapsed = collapsedCategories[cat.key];

            return (
              <div key={cat.key} className="space-y-1">
                <button
                  onClick={() => toggleCategory(cat.key)}
                  className="w-full flex items-center justify-between p-2 rounded-lg text-xs font-bold text-muted hover:bg-hover hover:text-bright transition-colors cursor-pointer"
                >
                  <div className="flex items-center gap-2">
                    <FolderOpen size={14} className="text-primary" />
                    <span>{locale === 'ar' ? cat.labelAr : cat.labelEn}</span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <span className="text-[10px] bg-[#0d1117] px-1.5 py-0.5 rounded border border-[#30363d] text-muted">{filtered.length}</span>
                    {isCollapsed ? <ChevronRight size={14} /> : <ChevronDown size={14} />}
                  </div>
                </button>

                {!isCollapsed && (
                  <div className="pl-4 pr-2 space-y-0.5 border-l border-[#30363d] ml-3">
                    {filtered.map(rep => {
                      const isActive = selectedReportId === rep.id && activeTab === 'report';
                      const isFavorited = favorites.some(f => f.target_id === rep.id);

                      return (
                        <div key={rep.id} className="flex justify-between items-center group">
                          <button
                            onClick={() => {
                              setSelectedReportId(rep.id);
                              setActiveTab('report');
                              setReportData(null);
                            }}
                            className={`flex-1 text-start text-xs p-1.5 rounded transition-all hover:bg-[#21262d] cursor-pointer truncate ${
                              isActive ? 'text-primary font-semibold' : 'text-muted hover:text-bright'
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

          <div className="border-t border-[#30363d] my-3"></div>

          {/* Builder Custom Reports & Admin */}
          <button
            onClick={() => setActiveTab('custom')}
            className={`w-full flex items-center justify-between p-2.5 rounded-lg text-xs font-semibold transition-all hover:bg-hover cursor-pointer ${
              activeTab === 'custom' ? 'bg-[#21262d] text-primary' : 'text-muted'
            }`}
          >
            <span>{locale === 'ar' ? 'منشئ التقارير المخصصة' : 'Custom Report Builder'}</span>
            <Plus size={14} />
          </button>
          
          <button
            onClick={() => setActiveTab('insights')}
            className={`w-full flex items-center justify-between p-2.5 rounded-lg text-xs font-semibold transition-all hover:bg-hover cursor-pointer ${
              activeTab === 'insights' ? 'bg-[#21262d] text-primary' : 'text-muted'
            }`}
          >
            <span>{locale === 'ar' ? 'ذكاء وتحليلات الأعمال' : 'BI Insights Panel'}</span>
            <Sparkles size={14} />
          </button>

          {user?.role === 'Administrator' && (
            <button
              onClick={() => setActiveTab('health')}
              className={`w-full flex items-center justify-between p-2.5 rounded-lg text-xs font-semibold transition-all hover:bg-hover cursor-pointer ${
                activeTab === 'health' ? 'bg-[#21262d] text-primary' : 'text-muted'
              }`}
            >
              <span>{locale === 'ar' ? 'مراقبة صحة النظام' : 'Report Health Monitor'}</span>
              <Activity size={14} />
            </button>
          )}
        </div>
      </div>

      {/* Main Workspace Area */}
      <div className="flex-1 flex flex-col overflow-hidden bg-[#0d1117]">
        {/* Top Navbar */}
        <div className="h-14 border-b border-[#30363d] bg-[#161b22] px-6 flex items-center justify-between no-print select-none">
          <div className="flex items-center gap-3">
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
                  className="flex items-center gap-1 px-3 py-1.5 border border-[#30363d] rounded-lg bg-[#0d1117] text-muted hover:text-bright cursor-pointer"
                >
                  <Sliders size={12} />
                  <span>{locale === 'ar' ? 'الأعمدة' : 'Columns'}</span>
                </button>
                <button
                  onClick={() => setShowAdvancedFilters(!showAdvancedFilters)}
                  className="flex items-center gap-1 px-3 py-1.5 border border-[#30363d] rounded-lg bg-[#0d1117] text-muted hover:text-bright cursor-pointer"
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
              {/* Dynamic Query Controls */}
              <div className="bg-surface p-4 rounded-xl border border-base space-y-4 text-start">
                <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
                  {/* Parameter Fields */}
                  <div>
                    <label className="block text-xs font-semibold text-muted mb-1">{locale === 'ar' ? 'تاريخ البداية' : 'Start Date'}</label>
                    <input
                      type="date"
                      value={startDate}
                      onChange={(e) => setStartDate(e.target.value)}
                      className="w-full bg-[#0d1117] border border-base text-bright text-xs px-3 py-1.5 rounded-lg focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-muted mb-1">{locale === 'ar' ? 'تاريخ النهاية' : 'End Date'}</label>
                    <input
                      type="date"
                      value={endDate}
                      onChange={(e) => setEndDate(e.target.value)}
                      className="w-full bg-[#0d1117] border border-base text-bright text-xs px-3 py-1.5 rounded-lg focus:outline-none"
                    />
                  </div>

                  {/* Dynamic selection filters */}
                  {selectedReportId === 'general_ledger' && (
                    <div>
                      <label className="block text-xs font-semibold text-muted mb-1">{locale === 'ar' ? 'الحساب المالي' : 'Account'}</label>
                      <select
                        value={accountCode}
                        onChange={(e) => setAccountCode(e.target.value)}
                        className="w-full bg-[#0d1117] border border-base text-bright text-xs px-2.5 py-1.5 rounded-lg"
                      >
                        <option value="">{locale === 'ar' ? '-- الكل --' : '-- All --'}</option>
                        {accounts.map(a => <option key={a.account_code} value={a.account_code}>{a.account_code} - {a.name_ar}</option>)}
                      </select>
                    </div>
                  )}

                  {selectedReportId === 'customer_statement' && (
                    <div>
                      <label className="block text-xs font-semibold text-muted mb-1">{locale === 'ar' ? 'العميل' : 'Customer'}</label>
                      <select
                        value={customerId}
                        onChange={(e) => setCustomerId(e.target.value)}
                        className="w-full bg-[#0d1117] border border-base text-bright text-xs px-2.5 py-1.5 rounded-lg"
                      >
                        <option value="">Choose Customer</option>
                        {customers.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
                      </select>
                    </div>
                  )}

                  {selectedReportId === 'supplier_statement' && (
                    <div>
                      <label className="block text-xs font-semibold text-muted mb-1">{locale === 'ar' ? 'المورد' : 'Supplier'}</label>
                      <select
                        value={supplierId}
                        onChange={(e) => setSupplierId(e.target.value)}
                        className="w-full bg-[#0d1117] border border-base text-bright text-xs px-2.5 py-1.5 rounded-lg"
                      >
                        <option value="">Choose Supplier</option>
                        {suppliers.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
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

                {/* Display selector & Print options */}
                <div className="flex flex-wrap gap-6 items-center border-t border-base pt-3 mt-1">
                  <div className="flex items-center gap-3">
                    <span className="text-xs font-semibold text-muted">{locale === 'ar' ? 'عرض التقرير:' : 'Report View:'}</span>
                    <div className="flex bg-[#0d1117] border border-base rounded-lg p-0.5">
                      {(['summary', 'normal', 'detailed_simple', 'detailed_full'] as const).map((mode) => (
                        <button
                          key={mode}
                          onClick={() => handleDisplayModeChange(mode)}
                          className={`px-3 py-1 rounded-md text-xs font-bold transition-all cursor-pointer ${
                            displayMode === mode 
                              ? 'bg-primary text-[#0d1117]' 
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

                  <div className="flex items-center gap-4">
                    <span className="text-xs font-semibold text-muted">{locale === 'ar' ? 'خيارات الطباعة:' : 'Print Options:'}</span>
                    <div className="flex items-center gap-2">
                      <span className="text-xs text-bright font-semibold">{locale === 'ar' ? 'حالة الختم:' : 'Stamp Status:'}</span>
                      <select
                        value={stampStatus}
                        onChange={(e) => setStampStatus(e.target.value as 'stamped' | 'unstamped')}
                        className="text-xs bg-[#0d1117] text-bright border border-base rounded-lg px-2.5 py-1 focus:ring-0 focus:border-primary cursor-pointer outline-none font-bold"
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
                        className="rounded border-[#30363d] bg-[#0d1117] text-primary focus:ring-0 focus:ring-offset-0 w-4 h-4 cursor-pointer"
                      />
                      <span>{locale === 'ar' ? 'إظهار مكان التوقيع' : 'Show Signature Area'}</span>
                    </label>

                    <div className="flex items-center gap-2 border-l border-[#30363d] pl-4 ml-2">
                      <span className="text-xs font-semibold text-muted">{locale === 'ar' ? 'اتجاه الصفحة:' : 'Orientation:'}</span>
                      <select
                        value={printOrientation}
                        onChange={(e) => setPrintOrientation(e.target.value as any)}
                        className="text-xs bg-[#0d1117] text-bright border border-base rounded-lg px-2.5 py-1 focus:ring-0 focus:border-primary cursor-pointer outline-none"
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
                      className="flex items-center gap-1.5 bg-primary hover:bg-[#0d9488] text-[#0d1117] text-xs font-bold px-4 py-2 rounded-lg cursor-pointer"
                    >
                      <Play size={14} />
                      <span>{locale === 'ar' ? 'تشغيل' : 'Run Report'}</span>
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
                        className="p-2 border border-base bg-[#0d1117] rounded-lg hover:bg-hover text-muted hover:text-bright cursor-pointer"
                        title="Excel"
                      >
                        <FileSpreadsheet size={16} />
                      </button>
                      <button
                        onClick={handlePrint}
                        className="p-2 border border-base bg-[#0d1117] rounded-lg hover:bg-hover text-muted hover:text-bright cursor-pointer"
                        title="Print"
                      >
                        <Printer size={16} />
                      </button>
                    </div>
                  )}
                </div>
              </div>

              {/* Data Grid Display */}
              {error && (
                <div className="p-4 bg-red-500/10 border border-red-500/20 text-red-400 rounded-xl text-xs flex items-center gap-2">
                  <AlertCircle size={16} />
                  <span>{error}</span>
                </div>
              )}

              <div className="h-[450px]">
                <ReportGrid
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
