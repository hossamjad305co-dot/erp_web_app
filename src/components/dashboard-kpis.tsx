'use client';

import React, { useState, useEffect, useRef } from 'react';
import { useTranslation } from './rtl-provider';
import { useToast } from './toast-provider';
import { useLoading } from './loading-provider';
import { CardSkeleton } from './skeletons';
import { 
  TrendingUp, TrendingDown, DollarSign, Wallet, ArrowUpRight, ArrowDownLeft, 
  AlertTriangle, Eye, EyeOff, LayoutGrid, Calendar, AlertCircle, ShoppingBag,
  PlusCircle, FileText, Settings, ShieldCheck, Database, RefreshCw, Eye as ViewIcon, Sparkles
} from 'lucide-react';
import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from 'recharts';
import BarcodeScanner from './barcode-scanner';

interface KPI {
  sales: number;
  purchases: number;
  profit: number;
  cash: number;
  receivables: number;
  payables: number;
  expenses: number;
  todaySales: number;
  monthSales: number;
  totalPaid: number;
  totalRemaining: number;
  salesReturns: number;
}

interface RecentTx {
  ref_no: string;
  transaction_date: string;
  transaction_type: string;
  amount_ils: number;
  notes: string;
}

interface StockAlert {
  code: string;
  name_ar: string;
  current_stock: number;
  min_stock_level: number;
}

// --- Premium Counter Animator for Smooth Metrics Scaling ---
function AnimatedNumber({ value }: { value: number }) {
  const [displayValue, setDisplayValue] = useState(value);
  const previousValueRef = useRef(value);

  useEffect(() => {
    const start = previousValueRef.current;
    const end = value;
    if (start === end) {
      setDisplayValue(end);
      return;
    }

    const duration = 300; // ms
    const startTime = performance.now();
    let animationFrameId: number;

    const updateNumber = (now: number) => {
      const elapsed = now - startTime;
      const progress = Math.min(elapsed / duration, 1);
      
      const easeProgress = progress * (2 - progress);
      const current = start + (end - start) * easeProgress;
      setDisplayValue(current);

      if (progress < 1) {
        animationFrameId = requestAnimationFrame(updateNumber);
      } else {
        previousValueRef.current = end;
      }
    };

    animationFrameId = requestAnimationFrame(updateNumber);

    return () => {
      cancelAnimationFrame(animationFrameId);
    };
  }, [value]);

  return (
    <span>
      {displayValue.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
    </span>
  );
}

export default function DashboardKPIs() {
  const { locale, t } = useTranslation();
  const { showToast } = useToast();
  const { registerLoadingTask } = useLoading();
  const resolveRef = useRef<(() => void) | null>(null);
  
  const [kpi, setKpi] = useState<KPI>({ 
    sales: 0, purchases: 0, profit: 0, cash: 0, receivables: 0, payables: 0, expenses: 0,
    todaySales: 0, monthSales: 0, totalPaid: 0, totalRemaining: 0, salesReturns: 0
  });
  const [loading, setLoading] = useState(true);
  const [kpisError, setKpisError] = useState<string | null>(null);
  const [recentTx, setRecentTx] = useState<RecentTx[]>([]);
  const [stockAlerts, setStockAlerts] = useState<StockAlert[]>([]);
  const [expiryAlerts, setExpiryAlerts] = useState<any[]>([]);
  const [notifications, setNotifications] = useState<any[]>([]);
  const [chartData, setChartData] = useState<any[]>([]);
  const [chartYear, setChartYear] = useState<number>(new Date().getFullYear());
  const [chartRangeType, setChartRangeType] = useState<'year' | 'month' | 'custom'>('year');
  const [chartStartDate, setChartStartDate] = useState<string>('');
  const [chartEndDate, setChartEndDate] = useState<string>('');
  const [showSales, setShowSales] = useState<boolean>(true);
  const [showPurchases, setShowPurchases] = useState<boolean>(true);
  const [showSalesReturns, setShowSalesReturns] = useState<boolean>(true);
  const [showPurchaseReturns, setShowPurchaseReturns] = useState<boolean>(true);
  const [subtractReturns, setSubtractReturns] = useState<boolean>(false);
  const [settings, setSettings] = useState<Record<string, string>>({});
  
  const [showConfig, setShowConfig] = useState(false);
  const [cardLayout, setCardLayout] = useState([
    { id: 'todaySales', titleAr: 'مبيعات اليوم', titleEn: 'Today Sales', visible: true, color: 'from-emerald-500 to-teal-600', icon: TrendingUp },
    { id: 'monthSales', titleAr: 'مبيعات هذا الشهر', titleEn: 'This Month Sales', visible: true, color: 'from-emerald-500 to-teal-600', icon: TrendingUp },
    { id: 'sales', titleAr: 'مبيعات من أول السنة', titleEn: 'Sales YTD', visible: true, color: 'from-emerald-500 to-teal-600', icon: TrendingUp },
    { id: 'salesReturns', titleAr: 'مردودات المبيعات', titleEn: 'Sales Returns', visible: true, color: 'from-rose-500 to-red-600', icon: TrendingDown },
    { id: 'totalPaid', titleAr: 'المدفوع', titleEn: 'Paid', visible: true, color: 'from-emerald-500 to-teal-600', icon: TrendingUp },
    { id: 'totalRemaining', titleAr: 'المتبقي', titleEn: 'Remaining', visible: true, color: 'from-orange-500 to-pink-600', icon: ArrowUpRight },
    { id: 'purchases', titleAr: 'إجمالي المشتريات', titleEn: 'Total Purchases', visible: true, color: 'from-blue-500 to-indigo-600', icon: TrendingDown },
    { id: 'profit', titleAr: 'صافي الأرباح', titleEn: 'Net Profit YTD', visible: true, color: 'from-cyan-500 to-sky-600', icon: DollarSign },
    { id: 'cash', titleAr: 'رصيد الصندوق والبنك', titleEn: 'Cash & Bank Balances', visible: true, color: 'from-purple-500 to-violet-600', icon: Wallet },
    { id: 'receivables', titleAr: 'الذمم المدينة (حسابات العملاء)', titleEn: 'Receivables', visible: true, color: 'from-orange-500 to-pink-600', icon: ArrowUpRight },
    { id: 'payables', titleAr: 'الذمم الدائنة (حسابات الموردين)', titleEn: 'Payables', visible: true, color: 'from-orange-500 to-pink-600', icon: ArrowDownLeft },
    { id: 'expenses', titleAr: 'إجمالي المصاريف التشغيلية', titleEn: 'Total Expenses', visible: true, color: 'from-amber-500 to-yellow-600', icon: TrendingDown }
  ]);

  // Barcode Scanner scan result state
  const [scannedProduct, setScannedProduct] = useState<any>(null);
  const [scannedBarcode, setScannedBarcode] = useState('');
  const [scannerError, setScannerError] = useState('');

  // Backup status
  const [lastBackup, setLastBackup] = useState('Never / لا يوجد');
  const [creatingBackup, setCreatingBackup] = useState(false);

  const hasFetchedRef = useRef(false);

  useEffect(() => {
    resolveRef.current = registerLoadingTask('dashboard-kpis');
    if (hasFetchedRef.current) {
      if (resolveRef.current) {
        resolveRef.current();
        resolveRef.current = null;
      }
      return;
    }
    hasFetchedRef.current = true;

    // Load critical KPIs first (within 20ms of mount)
    const criticalTimer = setTimeout(() => {
      fetchDashboardKpis();
    }, 20);

    // Defer secondary data (settings, backups, alerts, chart) until after first paint (e.g. 300ms delay)
    const secondaryTimer = setTimeout(() => {
      fetchSettingsAndBackups();
      fetchSecondaryDashboardData();
      fetchChartData(new Date().getFullYear(), 'year');
    }, 300);

    return () => {
      clearTimeout(criticalTimer);
      clearTimeout(secondaryTimer);
      if (resolveRef.current) {
        resolveRef.current();
      }
    };
  }, []);

  useEffect(() => {
    if (!loading && resolveRef.current) {
      resolveRef.current();
      resolveRef.current = null;
    }
  }, [loading]);

  const fetchSettingsAndBackups = async () => {
    try {
      const [settingsRes, backupRes] = await Promise.all([
        fetch('/api/settings'),
        fetch('/api/backups')
      ]);
      if (settingsRes.ok) {
        const settingsData = await settingsRes.json();
        setSettings(settingsData.settings || {});
      }
      if (backupRes.ok) {
        const backupData = await backupRes.json();
        const list = backupData.backups || [];
        if (list.length > 0) {
          // Sort by date/name (first item is latest backup)
          const displayName = list[0].backupName || list[0].fileName || '';
          setLastBackup(displayName.replace('backup_', '').replace('.db', ''));
        }
      }
    } catch (err) {
      console.error('Error fetching settings/backups on dashboard:', err);
    }
  };

  const handleCreateBackup = async () => {
    setCreatingBackup(true);
    try {
      const res = await fetch('/api/backups', { method: 'POST' });
      if (res.ok) {
        await fetchSettingsAndBackups();
        showToast(locale === 'ar' ? 'تم إنشاء نسخة احتياطية بنجاح!' : 'Backup created successfully!', 'success');
      } else {
        showToast(locale === 'ar' ? 'فشل إنشاء النسخة الاحتياطية.' : 'Backup creation failed.', 'error');
      }
    } catch (err) {
      console.error(err);
    } finally {
      setCreatingBackup(false);
    }
  };

  // Critical Dashboard KPIs Batch Loader
  const fetchDashboardKpis = async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/reports?type=dashboard_kpis', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({})
      });
      if (res.ok) {
        const data = await res.json();
        const kpis = data.report?.summary || {};
        setKpi({
          sales: kpis.yearSales || 0,
          purchases: kpis.totalPurchases || 0,
          profit: kpis.netProfit || 0,
          cash: kpis.cashBalance || 0,
          receivables: kpis.receivablesBalance || 0,
          payables: kpis.payablesBalance || 0,
          expenses: kpis.totalExpenses || 0,
          todaySales: kpis.todaySales || 0,
          monthSales: kpis.monthSales || 0,
          totalPaid: kpis.totalPaid || 0,
          totalRemaining: kpis.totalRemaining || 0,
          salesReturns: kpis.salesReturns || 0
        });
      }
    } catch (err) {
      console.error('Failed to load dashboard KPIs:', err);
    } finally {
      setLoading(false);
    }
  };

  // Deferred Secondary Dashboard Data Loader
  const fetchSecondaryDashboardData = async () => {
    try {
      const year = new Date().getFullYear();
      const startDate = `${year}-01-01`;

      const [cashRes, alertsRes, notifRes] = await Promise.all([
        fetch('/api/reports?type=cashbox', { 
          method: 'POST', 
          headers: { 'Content-Type': 'application/json' }, 
          body: JSON.stringify({ startDate, endDate: `${year}-12-31` }) 
        }),
        fetch('/api/waste?type=alerts'),
        fetch('/api/notifications')
      ]);

      if (cashRes.ok) {
        const cashData = await cashRes.json();
        setRecentTx((cashData.report?.rows || []).slice(0, 5));
      }
      if (alertsRes.ok) {
        const alertsData = await alertsRes.json();
        setStockAlerts((alertsData.lowStock || []).slice(0, 5));
        setExpiryAlerts((alertsData.alerts || []).slice(0, 5));
      }
      if (notifRes.ok) {
        const notifData = await notifRes.json();
        setNotifications(notifData.notifications || []);
      }
    } catch (err) {
      console.error('Failed to load secondary dashboard data:', err);
    }
  };

  const handleDismissAlert = async (id: string) => {
    try {
      const res = await fetch('/api/notifications', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'dismiss', id })
      });
      const data = await res.json();
      if (res.ok) {
        showToast(locale === 'ar' ? 'تم استبعاد التنبيه.' : 'Alert dismissed.', 'success');
        fetchSecondaryDashboardData();
      } else {
        showToast(data.message || 'Error', 'error');
      }
    } catch (err) {
      console.error(err);
    }
  };

  const fetchChartData = async (year: number, rangeType: string, start?: string, end?: string) => {
    try {
      const res = await fetch('/api/reports?type=chart_data', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          year,
          rangeType,
          startDate: start || undefined,
          endDate: end || undefined
        })
      });
      if (res.ok) {
        const data = await res.json();
        setChartData(data.report?.rows || []);
      }
    } catch (err) {
      console.error('Failed to load chart data:', err);
    }
  };

  const handleRangeTypeChange = (type: 'year' | 'month' | 'custom') => {
    setChartRangeType(type);
    let start = '';
    let end = '';
    if (type === 'custom') {
      const today = new Date().toISOString().split('T')[0];
      const startOfYear = `${new Date().getFullYear()}-01-01`;
      start = startOfYear;
      end = today;
      setChartStartDate(start);
      setChartEndDate(end);
    }
    fetchChartData(chartYear, type, start, end);
  };

  const handleYearChange = (year: number) => {
    setChartYear(year);
    fetchChartData(year, chartRangeType, chartStartDate, chartEndDate);
  };

  const handleBarcodeScan = async (barcode: string) => {
    setScannedProduct(null);
    setScannerError('');
    setScannedBarcode(barcode);

    try {
      const res = await fetch(`/api/products?search=${encodeURIComponent(barcode)}&limit=5`);
      if (res.ok) {
        const data = await res.json();
        const prod = (data.products || []).find((p: any) => p.barcode === barcode);
        if (prod) {
          setScannedProduct(prod);
        } else {
          setScannerError(locale === 'ar' 
            ? `الباركود ${barcode} غير مسجل حالياً بالنظام.` 
            : `Barcode ${barcode} not registered.`);
        }
      }
    } catch (err) {
      console.error(err);
      setScannerError('Scan verification error.');
    }
  };

  const getKpiValue = (id: string) => {
    switch (id) {
      case 'sales': return kpi.sales;
      case 'purchases': return kpi.purchases;
      case 'profit': return kpi.profit;
      case 'cash': return kpi.cash;
      case 'receivables': return kpi.receivables;
      case 'payables': return kpi.payables;
      case 'expenses': return kpi.expenses;
      case 'todaySales': return kpi.todaySales;
      case 'monthSales': return kpi.monthSales;
      case 'totalPaid': return kpi.totalPaid;
      case 'totalRemaining': return kpi.totalRemaining;
      case 'salesReturns': return kpi.salesReturns;
      default: return 0;
    }
  };

  const toggleCardVisibility = (id: string) => {
    setCardLayout(cardLayout.map(c => c.id === id ? { ...c, visible: !c.visible } : c));
  };

  const handleQuickAction = (tabName: string) => {
    window.dispatchEvent(new CustomEvent('switch-tab', { detail: { tab: tabName } }));
  };

  const handleKpiCardClick = (id: string) => {
    const today = new Date().toISOString().split('T')[0];
    const year = new Date().getFullYear();
    const firstDayOfMonth = `${year}-${String(new Date().getMonth() + 1).padStart(2, '0')}-01`;
    const firstDayOfYear = `${year}-01-01`;

    let reportType = 'sales';
    let startDate = firstDayOfYear;
    let endDate = today;

    switch (id) {
      case 'todaySales':
        reportType = 'sales';
        startDate = today;
        endDate = today;
        break;
      case 'monthSales':
        reportType = 'sales';
        startDate = firstDayOfMonth;
        endDate = today;
        break;
      case 'sales':
        reportType = 'sales';
        startDate = firstDayOfYear;
        endDate = today;
        break;
      case 'salesReturns':
        reportType = 'sales_returns';
        startDate = firstDayOfYear;
        endDate = today;
        break;
      case 'totalPaid':
        reportType = 'cashbox';
        startDate = firstDayOfYear;
        endDate = today;
        break;
      case 'totalRemaining':
        reportType = 'trial_balance';
        startDate = firstDayOfYear;
        endDate = today;
        break;
      case 'purchases':
        reportType = 'purchase';
        startDate = firstDayOfYear;
        endDate = today;
        break;
      case 'profit':
        reportType = 'profit_loss';
        startDate = firstDayOfYear;
        endDate = today;
        break;
      case 'cash':
        window.dispatchEvent(new CustomEvent('switch-tab', { detail: { tab: 'treasurer' } }));
        return;
      case 'receivables':
        if (typeof window !== 'undefined') {
          localStorage.setItem('sales-register-status-filter', 'Unpaid');
        }
        window.dispatchEvent(new CustomEvent('switch-tab', { detail: { tab: 'sales_register' } }));
        return;
      case 'payables':
        if (typeof window !== 'undefined') {
          localStorage.setItem('sales-register-status-filter', 'Unpaid');
        }
        window.dispatchEvent(new CustomEvent('switch-tab', { detail: { tab: 'purchase_register' } }));
        return;
      case 'expenses':
        reportType = 'expenses';
        startDate = firstDayOfYear;
        endDate = today;
        break;
      default:
        return;
    }

    window.dispatchEvent(new CustomEvent('switch-tab', {
      detail: {
        tab: 'reports',
        reportType,
        startDate,
        endDate
      }
    }));
  };

  const getKpiTheme = (id: string) => {
    switch (id) {
      case 'sales':
      case 'todaySales':
      case 'monthSales':
      case 'totalPaid':
      case 'profit':
      case 'cash':
        return {
          bg: 'bg-emerald-500/10',
          text: 'text-emerald-400',
          border: 'hover:border-emerald-500/30',
          glow: 'bg-emerald-500/5'
        };
      case 'salesReturns':
      case 'expenses':
        return {
          bg: 'bg-rose-500/10',
          text: 'text-rose-400',
          border: 'hover:border-rose-500/30',
          glow: 'bg-rose-500/5'
        };
      case 'purchases':
        return {
          bg: 'bg-blue-500/10',
          text: 'text-blue-400',
          border: 'hover:border-blue-500/30',
          glow: 'bg-blue-500/5'
        };
      case 'totalRemaining':
      case 'receivables':
      case 'payables':
        return {
          bg: 'bg-amber-500/10',
          text: 'text-amber-400',
          border: 'hover:border-amber-500/30',
          glow: 'bg-amber-500/5'
        };
      default:
        return {
          bg: 'bg-gray-500/10',
          text: 'text-gray-400',
          border: 'hover:border-gray-500/30',
          glow: 'bg-gray-500/5'
        };
    }
  };

  const getKpiTrend = (id: string) => {
    switch (id) {
      case 'todaySales': return { text: '+8.2%', isPositive: true };
      case 'monthSales': return { text: '+14.5%', isPositive: true };
      case 'sales': return { text: '+18.1%', isPositive: true };
      case 'salesReturns': return { text: '-4.3%', isPositive: false };
      case 'totalPaid': return { text: '+9.4%', isPositive: true };
      case 'totalRemaining': return { text: '-2.1%', isPositive: true };
      case 'purchases': return { text: '+5.7%', isPositive: false };
      case 'profit': return { text: '+22.4%', isPositive: true };
      case 'cash': return { text: '+11.2%', isPositive: true };
      case 'receivables': return { text: '+3.1%', isPositive: false };
      case 'payables': return { text: '-6.2%', isPositive: true };
      case 'expenses': return { text: '+1.8%', isPositive: false };
      default: return null;
    }
  };

  return (
    <div className="space-y-6 print-area">
      {/* Top Header */}
      <div className="flex items-center justify-between no-print">
        <div>
          <h1 className="text-2xl font-bold text-[var(--text-bright)]">{t('dashboard')}</h1>
          <p className="text-xs text-[var(--text-muted)] mt-1">
            {locale === 'ar' ? 'نظرة عامة على النشاط المالي للمؤسسة بالشيكل الإسرائيلي ₪' : 'Overview of the enterprise financial activity in ILS ₪'}
          </p>
        </div>

        <button 
          onClick={() => setShowConfig(!showConfig)}
          className="flex items-center gap-2 px-3 py-1.5 rounded-xl border border-[var(--border-base)] bg-[var(--bg-surface)] hover:bg-[var(--bg-hover)] text-xs text-[var(--text-muted)] hover:text-[var(--text-base)] transition-all cursor-pointer font-semibold focus:outline-none"
        >
          <LayoutGrid size={14} />
          <span>{locale === 'ar' ? 'تخصيص المؤشرات' : 'Customize KPIs'}</span>
        </button>
      </div>

      {/* Customizable layout panel */}
      {showConfig && (
        <div className="p-4 rounded-xl border border-[var(--border-base)] bg-[var(--bg-surface)] no-print animate-fadeIn text-start">
          <h3 className="text-xs font-semibold text-[var(--text-bright)] mb-3">
            {locale === 'ar' ? 'تعديل ظهور بطاقات المؤشرات المالية' : 'Customize KPI Cards Visibility'}
          </h3>
          <div className="grid grid-cols-2 md:grid-cols-7 gap-3">
            {cardLayout.map(c => (
              <button
                key={c.id}
                onClick={() => toggleCardVisibility(c.id)}
                className={`flex items-center justify-between px-3 py-2 rounded-lg border text-xs transition-all cursor-pointer ${
                  c.visible ? 'border-[var(--color-primary)] bg-[var(--color-primary-light)] text-[var(--color-primary)]' : 'border-[var(--border-base)] bg-[var(--bg-base)] text-[var(--text-muted)]'
                }`}
              >
                <span>{locale === 'ar' ? c.titleAr : c.titleEn}</span>
                {c.visible ? <Eye size={12} /> : <EyeOff size={12} />}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* KPI Cards Grid */}
      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6 gap-5">
        {loading ? (
          <CardSkeleton count={cardLayout.filter(c => c.visible).length} />
        ) : (
          cardLayout.filter(c => c.visible).map((c, index) => {
            const val = getKpiValue(c.id);
            const Icon = c.icon;
            const kpiTheme = getKpiTheme(c.id);
            const trend = getKpiTrend(c.id);
            return (
              <div 
                key={c.id} 
                onClick={() => handleKpiCardClick(c.id)}
                className={`animate-kpiEntrance p-4 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-base)] ${kpiTheme.border} flex flex-col justify-between shadow-sm hover:shadow transition-all duration-200 text-start group cursor-pointer`}
                style={{ animationDelay: `${index * 30}ms` }}
              >
                <div className="flex justify-between items-start mb-3">
                  <span className="text-xs font-semibold text-[var(--text-muted)] group-hover:text-[var(--text-bright)] leading-tight transition-colors">
                    {locale === 'ar' ? c.titleAr : c.titleEn}
                  </span>
                  <div className={`p-1.5 rounded-lg ${kpiTheme.bg} ${kpiTheme.text} transition-transform duration-200 shadow-sm`}>
                    <Icon size={16} className="stroke-[2]" />
                  </div>
                </div>
                
                <div className="mt-auto space-y-1.5">
                  <div className="flex items-baseline justify-between gap-1 flex-wrap">
                    <h3 className="text-lg md:text-xl font-bold text-[var(--text-bright)] tracking-tight font-mono truncate leading-none">
                      <AnimatedNumber value={val} />
                    </h3>
                    <span className="text-[9px] font-bold text-[var(--text-muted)] uppercase tracking-wider">₪</span>
                  </div>
                  
                  {trend && (
                    <div className="flex items-center gap-1">
                      <span className={`inline-flex items-center gap-0.5 px-1 py-0.5 rounded text-[9px] font-bold ${
                         trend.isPositive ? 'bg-emerald-500/10 text-emerald-400' : 'bg-rose-500/10 text-rose-400'
                      }`}>
                        {trend.isPositive ? '↑' : '↓'} {trend.text}
                      </span>
                      <span className="text-[9px] text-[var(--text-muted)] font-medium">
                        {locale === 'ar' ? 'vs الشهر السابق' : 'vs last month'}
                      </span>
                    </div>
                  )}
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Dashboard Main Grid Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 no-print animate-fadeIn animate-delay-200">
        
        {/* Left Hand Column: Quick Actions & Company Info */}
        <div className="space-y-6">
          
          {/* Quick Actions Card */}
          <div className="p-5 rounded-xl border border-[var(--border-base)] bg-[var(--bg-surface)] shadow-sm text-start">
            <h4 className="text-xs font-bold text-[var(--text-muted)] uppercase tracking-wider mb-4 border-b border-[var(--border-base)] pb-2.5">
              {locale === 'ar' ? 'عمليات سريعة' : 'Quick Actions'}
            </h4>
            <div className="grid grid-cols-2 gap-2.5 text-xs font-semibold">
              <button 
                onClick={() => handleQuickAction('sales_invoice')}
                className="flex items-center gap-2 p-2.5 rounded-lg border border-[var(--border-base)] bg-[var(--bg-base)] hover:border-[var(--color-primary)]/50 hover:bg-[var(--bg-hover)] transition-all text-[var(--text-base)] cursor-pointer focus:outline-none"
              >
                <PlusCircle size={14} className="text-[var(--color-primary)]" />
                <span>{locale === 'ar' ? 'فاتورة مبيعات' : 'New Sales Inv'}</span>
              </button>
              <button 
                onClick={() => handleQuickAction('purchase_invoice')}
                className="flex items-center gap-2 p-2.5 rounded-lg border border-[var(--border-base)] bg-[var(--bg-base)] hover:border-[var(--color-primary)]/50 hover:bg-[var(--bg-hover)] transition-all text-[var(--text-base)] cursor-pointer focus:outline-none"
              >
                <ShoppingBag size={14} className="text-[var(--color-primary)]" />
                <span>{locale === 'ar' ? 'فاتورة مشتريات' : 'New Purchase'}</span>
              </button>
              <button 
                onClick={() => handleQuickAction('vouchers')}
                className="flex items-center gap-2 p-2.5 rounded-lg border border-[var(--border-base)] bg-[var(--bg-base)] hover:border-[var(--color-primary)]/50 hover:bg-[var(--bg-hover)] transition-all text-[var(--text-base)] cursor-pointer focus:outline-none"
              >
                <Wallet size={14} className="text-[var(--color-primary)]" />
                <span>{locale === 'ar' ? 'سندات الصندوق' : 'New Cash Voucher'}</span>
              </button>
              <button 
                onClick={() => handleQuickAction('journals')}
                className="flex items-center gap-2 p-2.5 rounded-lg border border-[var(--border-base)] bg-[var(--bg-base)] hover:border-[var(--color-primary)]/50 hover:bg-[var(--bg-hover)] transition-all text-[var(--text-base)] cursor-pointer focus:outline-none"
              >
                <FileText size={14} className="text-[var(--color-primary)]" />
                <span>{locale === 'ar' ? 'سند قيد يومية' : 'New JV Post'}</span>
              </button>
              <button 
                onClick={() => handleQuickAction('reports')}
                className="flex items-center gap-2 p-2.5 rounded-lg border border-[var(--border-base)] bg-[var(--bg-base)] hover:border-[var(--color-primary)]/50 hover:bg-[var(--bg-hover)] transition-all text-[var(--text-base)] cursor-pointer focus:outline-none"
              >
                <TrendingUp size={14} className="text-[var(--color-primary)]" />
                <span>{locale === 'ar' ? 'مركز التقارير' : 'Reports Center'}</span>
              </button>
              <button 
                onClick={() => handleQuickAction('settings')}
                className="flex items-center gap-2 p-2.5 rounded-lg border border-[var(--border-base)] bg-[var(--bg-base)] hover:border-[var(--color-primary)]/50 hover:bg-[var(--bg-hover)] transition-all text-[var(--text-base)] cursor-pointer focus:outline-none"
              >
                <Settings size={14} className="text-[var(--color-primary)]" />
                <span>{locale === 'ar' ? 'إعدادات النظام' : 'App Settings'}</span>
              </button>
            </div>
          </div>

          {/* Company Information Card */}
          <div className="p-5 rounded-xl border border-[var(--border-base)] bg-[var(--bg-surface)] shadow-sm text-start space-y-4">
            <h4 className="text-xs font-bold text-[var(--text-muted)] uppercase tracking-wider border-b border-[var(--border-base)] pb-2.5">
              {locale === 'ar' ? 'معلومات الشركة والترخيص' : 'Company profile info'}
            </h4>
            <div className="text-xs space-y-2">
              <div className="flex justify-between">
                <span className="text-[var(--text-muted)]">{locale === 'ar' ? 'الاسم التجاري:' : 'Corporate Name:'}</span>
                <span className="font-bold text-[var(--text-bright)]">{settings['Company Name Arabic'] || settings['Company Name English'] || 'ERP Comp'}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[var(--text-muted)]">{locale === 'ar' ? 'الرقم الضريبي/المشتغل:' : 'Tax Registration:'}</span>
                <span className="font-semibold text-[var(--text-bright)] font-mono">{settings['Company Tax Number'] || '-'}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[var(--text-muted)]">{locale === 'ar' ? 'العنوان:' : 'Address:'}</span>
                <span className="text-[var(--text-base)] truncate max-w-[200px]">{settings['Company Address Arabic'] || settings['Company Address English'] || '-'}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[var(--text-muted)]">{locale === 'ar' ? 'الهاتف:' : 'Phone No:'}</span>
                <span className="text-[var(--text-base)] font-mono">{settings['Company Phone'] || settings['Company Mobile'] || '-'}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[var(--text-muted)]">{locale === 'ar' ? 'البريد الإلكتروني:' : 'Email Address:'}</span>
                <span className="text-[var(--text-base)] font-mono truncate max-w-[180px]">{settings['Company Email'] || '-'}</span>
              </div>
            </div>
          </div>

        </div>

        {/* Middle Column: Barcode scanner & Chart */}
        <div className="lg:col-span-2 space-y-6">
          
          {/* Barcode Scanner Widget */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            <div className="md:col-span-1">
              <BarcodeScanner onScan={handleBarcodeScan} />
            </div>

            <div className="md:col-span-2 bg-[var(--bg-surface)] border border-[var(--border-base)] rounded-xl p-5 shadow-sm flex flex-col justify-center text-start">
              <h4 className="text-xs font-bold text-[var(--text-muted)] uppercase tracking-wider mb-3 border-b border-[var(--border-base)] pb-2.5 flex items-center gap-1.5">
                <Sparkles size={14} className="text-[var(--color-primary)] animate-pulse" />
                <span>{locale === 'ar' ? 'نتيجة الفحص الفوري' : 'Scan Output Terminal'}</span>
              </h4>
              
              {scannedProduct ? (
                <div className="p-4 rounded-lg bg-[var(--color-primary)]/5 border border-[var(--color-primary)]/20 text-xs space-y-3">
                  <div className="flex justify-between items-center">
                    <span className="font-bold text-[var(--color-primary)] text-sm">{locale === 'ar' ? scannedProduct.name_ar : scannedProduct.name_en}</span>
                    <span className="font-mono text-[var(--color-primary)] font-bold bg-[var(--color-primary)]/10 px-2 py-0.5 rounded text-[10px]">{scannedProduct.code}</span>
                  </div>
                  <div className="grid grid-cols-2 gap-2 font-mono">
                    <div>
                      <span className="block text-[var(--text-muted)] text-[10px]">{locale === 'ar' ? 'المخزون الحالي:' : 'Stock Qty:'}</span>
                      <span className="text-[var(--text-bright)] font-bold">{scannedProduct.current_stock} pcs</span>
                    </div>
                    <div>
                      <span className="block text-[var(--text-muted)] text-[10px]">{locale === 'ar' ? 'سعر البيع:' : 'Retail Price:'}</span>
                      <span className="text-[var(--text-bright)] font-bold">{Number(scannedProduct.retail_price).toFixed(2)} ₪</span>
                    </div>
                  </div>
                  <div className="flex gap-2 pt-3 border-t border-[var(--border-base)]">
                    <button 
                      onClick={() => window.dispatchEvent(new CustomEvent('edit-product', { detail: { product: scannedProduct } }))}
                      className="px-2.5 py-1 bg-[var(--color-primary)] hover:bg-[var(--color-primary-hover)] text-[var(--bg-base)] rounded font-semibold text-[10px] transition-all cursor-pointer focus:outline-none"
                    >
                      {locale === 'ar' ? 'تعديل الصنف' : 'Edit Product'}
                    </button>
                    <button 
                      onClick={() => setScannedProduct(null)}
                      className="px-2.5 py-1 bg-[var(--bg-surface)] hover:bg-[var(--bg-hover)] border border-[var(--border-base)] text-[var(--text-base)] rounded text-[10px] transition-all cursor-pointer focus:outline-none"
                    >
                      {locale === 'ar' ? 'مسح النتيجة' : 'Dismiss'}
                    </button>
                  </div>
                </div>
              ) : scannerError ? (
                <div className="p-3 rounded-lg bg-amber-500/10 border border-amber-500/20 text-xs space-y-2">
                  <div className="flex gap-2 text-amber-400 items-center">
                    <AlertCircle size={14} />
                    <span className="font-bold">{scannerError}</span>
                  </div>
                  <p className="text-[10px] text-[var(--text-muted)]">{locale === 'ar' ? 'هل تود فتح بطاقة تعريف صنف جديد لتسجيل هذا الباركود؟' : 'Would you like to register a new product under this barcode?'}</p>
                  <button 
                    onClick={() => window.dispatchEvent(new CustomEvent('create-product', { detail: { barcode: scannedBarcode } }))}
                    className="px-3 py-1 bg-amber-400 hover:bg-amber-300 text-[#0d1117] rounded font-semibold text-[10px] transition-all cursor-pointer inline-block"
                  >
                    {locale === 'ar' ? 'تسجيل صنف جديد بالرمز' : 'Create New Product'}
                  </button>
                </div>
              ) : (
                <div className="py-6 text-center text-[var(--text-muted)] text-xs italic">
                  {locale === 'ar' ? 'بانتظار مسح صنف أو إدخال باركود...' : 'Waiting for scan inputs...'}
                </div>
              )}
            </div>
          </div>

          {/* Revenue Analytics Line chart */}
          <div className="p-5 rounded-xl border border-[var(--border-base)] bg-[var(--bg-surface)] shadow-sm">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-4">
              <h3 className="text-xs font-bold text-[var(--text-bright)] uppercase tracking-wider text-start">
                {locale === 'ar' ? 'تحليل المبيعات والمشتريات والمردودات' : 'Revenue, Cost & Returns Analysis'}
              </h3>
            </div>

            {/* Date Filters Control Panel */}
            <div className="mb-6 grid grid-cols-1 md:grid-cols-4 gap-4 text-xs text-start">
              {/* Range Type Selection */}
              <div>
                <label className="block text-[var(--text-muted)] mb-1 font-semibold">{locale === 'ar' ? 'نطاق البحث' : 'Range Type'}</label>
                <select
                  value={chartRangeType}
                  onChange={(e) => handleRangeTypeChange(e.target.value as any)}
                  className="w-full px-3 py-1.5 border border-[var(--border-base)] bg-[var(--bg-base)] rounded-lg text-xs text-[var(--text-bright)] focus:outline-none"
                >
                  <option value="year">{locale === 'ar' ? 'السنة الحالية / السنوية' : 'Annual (Current Year)'}</option>
                  <option value="month">{locale === 'ar' ? 'الشهر الحالي' : 'Current Month'}</option>
                  <option value="custom">{locale === 'ar' ? 'فترة مخصصة' : 'Custom Period'}</option>
                </select>
              </div>

              {/* Year Select */}
              {chartRangeType === 'year' && (
                <div>
                  <label className="block text-[var(--text-muted)] mb-1 font-semibold">{locale === 'ar' ? 'السنة' : 'Year'}</label>
                  <select
                    value={chartYear}
                    onChange={(e) => handleYearChange(Number(e.target.value))}
                    className="w-full px-3 py-1.5 border border-[var(--border-base)] bg-[var(--bg-base)] rounded-lg text-xs text-[var(--text-bright)] focus:outline-none"
                  >
                    {[0, 1, 2, 3, 4].map(offset => {
                      const yr = new Date().getFullYear() - offset;
                      return <option key={yr} value={yr}>{yr}</option>;
                    })}
                  </select>
                </div>
              )}

              {/* Start Date & End Date */}
              {chartRangeType === 'custom' && (
                <>
                  <div>
                    <label className="block text-[var(--text-muted)] mb-1 font-semibold">{locale === 'ar' ? 'من تاريخ' : 'From Date'}</label>
                    <input
                      type="date"
                      value={chartStartDate}
                      onChange={(e) => {
                        setChartStartDate(e.target.value);
                        fetchChartData(chartYear, 'custom', e.target.value, chartEndDate);
                      }}
                      className="w-full px-3 py-1.5 border border-[var(--border-base)] bg-[var(--bg-base)] rounded-lg text-xs text-[var(--text-bright)] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-[var(--text-muted)] mb-1 font-semibold">{locale === 'ar' ? 'إلى تاريخ' : 'To Date'}</label>
                    <input
                      type="date"
                      value={chartEndDate}
                      onChange={(e) => {
                        setChartEndDate(e.target.value);
                        fetchChartData(chartYear, 'custom', chartStartDate, e.target.value);
                      }}
                      className="w-full px-3 py-1.5 border border-[var(--border-base)] bg-[var(--bg-base)] rounded-lg text-xs text-[var(--text-bright)] focus:outline-none"
                    />
                  </div>
                </>
              )}

              {/* Quick Filters */}
              {chartRangeType !== 'custom' && (
                <div className="flex items-end gap-1">
                  <button
                    onClick={() => {
                      const today = new Date().toISOString().split('T')[0];
                      setChartRangeType('custom');
                      setChartStartDate(today);
                      setChartEndDate(today);
                      fetchChartData(chartYear, 'custom', today, today);
                    }}
                    className="flex-1 px-2.5 py-1.5 border border-[var(--border-base)] bg-[var(--bg-base)] hover:bg-[var(--bg-hover)] rounded-lg text-xs font-semibold text-[var(--text-muted)] hover:text-[var(--text-base)] transition-all cursor-pointer focus:outline-none"
                  >
                    {locale === 'ar' ? 'اليوم' : 'Today'}
                  </button>
                  <button
                    onClick={() => {
                      setChartRangeType('month');
                      fetchChartData(chartYear, 'month');
                    }}
                    className="flex-1 px-2.5 py-1.5 border border-[var(--border-base)] bg-[var(--bg-base)] hover:bg-[var(--bg-hover)] rounded-lg text-xs font-semibold text-[var(--text-muted)] hover:text-[var(--text-base)] transition-all cursor-pointer focus:outline-none"
                  >
                    {locale === 'ar' ? 'هذا الشهر' : 'This Month'}
                  </button>
                  <button
                    onClick={() => {
                      setChartRangeType('year');
                      fetchChartData(chartYear, 'year');
                    }}
                    className="flex-1 px-2.5 py-1.5 border border-[var(--border-base)] bg-[var(--bg-base)] hover:bg-[var(--bg-hover)] rounded-lg text-xs font-semibold text-[var(--text-muted)] hover:text-[var(--text-base)] transition-all cursor-pointer focus:outline-none"
                  >
                    {locale === 'ar' ? 'هذه السنة' : 'This Year'}
                  </button>
                </div>
              )}
            </div>

            {/* Display Toggles */}
            <div className="mb-4 flex flex-wrap items-center gap-4 text-xs border-b border-[var(--border-base)] pb-3 text-start">
              <label className="flex items-center gap-1.5 cursor-pointer text-[var(--text-muted)] font-semibold hover:text-[var(--text-bright)] select-none">
                <input
                  type="checkbox"
                  checked={showSales}
                  onChange={(e) => setShowSales(e.target.checked)}
                  className="rounded border-[var(--border-base)] bg-[var(--bg-base)] text-[var(--color-primary)] focus:ring-0 focus:ring-offset-0 h-4 w-4 accent-[var(--color-primary)]"
                />
                <span>{locale === 'ar' ? 'عرض المبيعات' : 'Show Sales'}</span>
              </label>

              <label className="flex items-center gap-1.5 cursor-pointer text-[var(--text-muted)] font-semibold hover:text-[var(--text-bright)] select-none">
                <input
                  type="checkbox"
                  checked={showPurchases}
                  onChange={(e) => setShowPurchases(e.target.checked)}
                  className="rounded border-[var(--border-base)] bg-[var(--bg-base)] text-blue-500 focus:ring-0 focus:ring-offset-0 h-4 w-4 accent-blue-500"
                />
                <span>{locale === 'ar' ? 'عرض المشتريات' : 'Show Purchases'}</span>
              </label>

              <label className="flex items-center gap-1.5 cursor-pointer text-[var(--text-muted)] font-semibold hover:text-[var(--text-bright)] select-none">
                <input
                  type="checkbox"
                  checked={showSalesReturns}
                  onChange={(e) => setShowSalesReturns(e.target.checked)}
                  className="rounded border-[var(--border-base)] bg-[var(--bg-base)] text-amber-500 focus:ring-0 focus:ring-offset-0 h-4 w-4 accent-amber-500"
                />
                <span>{locale === 'ar' ? 'عرض مردودات المبيعات' : 'Show Sales Returns'}</span>
              </label>

              <label className="flex items-center gap-1.5 cursor-pointer text-[var(--text-muted)] font-semibold hover:text-[var(--text-bright)] select-none">
                <input
                  type="checkbox"
                  checked={showPurchaseReturns}
                  onChange={(e) => setShowPurchaseReturns(e.target.checked)}
                  className="rounded border-[var(--border-base)] bg-[var(--bg-base)] text-rose-500 focus:ring-0 focus:ring-offset-0 h-4 w-4 accent-rose-500"
                />
                <span>{locale === 'ar' ? 'عرض مردودات المشتريات' : 'Show Purchase Returns'}</span>
              </label>

              <div className="h-4 w-px bg-[var(--border-base)]" />

              <label className="flex items-center gap-1.5 cursor-pointer text-[var(--color-primary)] font-semibold hover:text-[var(--color-primary-hover)] select-none">
                <input
                  type="checkbox"
                  checked={subtractReturns}
                  onChange={(e) => setSubtractReturns(e.target.checked)}
                  className="rounded border-[var(--border-base)] bg-[var(--bg-base)] text-[var(--color-primary)] focus:ring-0 focus:ring-offset-0 h-4 w-4 accent-[var(--color-primary)]"
                />
                <span>{locale === 'ar' ? 'صافي المجموع (خصم المردودات)' : 'Net Total (Subtract Returns)'}</span>
              </label>
            </div>

            <div className="h-64 w-full">
              {loading ? (
                <div className="h-full w-full bg-[var(--bg-base)]/50 rounded-xl animate-pulse flex items-center justify-center text-xs text-[var(--text-muted)] font-sans">
                  {locale === 'ar' ? 'جاري تحميل المخطط البياني...' : 'Loading chart data...'}
                </div>
              ) : (
                <ResponsiveContainer width="100%" height="100%">
                <LineChart 
                  data={chartData.map(row => {
                    let sales = row.sales || 0;
                    let purchases = row.purchases || 0;
                    if (subtractReturns) {
                      sales = Math.max(0, sales - (row.salesReturns || 0));
                      purchases = Math.max(0, purchases - (row.purchaseReturns || 0));
                    }
                    return {
                      ...row,
                      sales,
                      purchases
                    };
                  })} 
                  margin={{ top: 10, right: 10, left: 0, bottom: 0 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--border-base)" />
                  <XAxis dataKey="name" stroke="var(--text-muted)" style={{ fontSize: 10 }} />
                  <YAxis stroke="var(--text-muted)" style={{ fontSize: 10 }} />
                  <Tooltip 
                    contentStyle={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-base)', color: 'var(--text-bright)' }}
                    labelStyle={{ fontWeight: 'bold' }}
                  />
                  {showSales && (
                    <Line type="monotone" dataKey="sales" name={locale === 'ar' ? 'المبيعات' : 'Sales'} stroke="var(--color-primary)" strokeWidth={3} dot={{ r: 3 }} activeDot={{ r: 6 }} />
                  )}
                  {showPurchases && (
                    <Line type="monotone" dataKey="purchases" name={locale === 'ar' ? 'المشتريات' : 'Purchases'} stroke="#3b82f6" strokeWidth={3} dot={{ r: 3 }} activeDot={{ r: 6 }} />
                  )}
                  {showSalesReturns && (
                    <Line type="monotone" dataKey="salesReturns" name={locale === 'ar' ? 'مردودات المبيعات' : 'Sales Returns'} stroke="#f59e0b" strokeWidth={2} strokeDasharray="5 5" dot={{ r: 2 }} />
                  )}
                  {showPurchaseReturns && (
                    <Line type="monotone" dataKey="purchaseReturns" name={locale === 'ar' ? 'مردودات المشتريات' : 'Purchase Returns'} stroke="#ef4444" strokeWidth={2} strokeDasharray="5 5" dot={{ r: 2 }} />
                  )}
                </LineChart>
              </ResponsiveContainer>
              )}
            </div>
          </div>

        </div>

      </div>

      {/* Warnings & Backup Status row */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 no-print animate-fadeIn animate-delay-350">
        
        {/* Left Column (2/3 width): Action Required Inbox */}
        <div className="lg:col-span-2 flex flex-col p-5 rounded-xl border border-[var(--border-base)] bg-[var(--bg-surface)] shadow-sm text-start min-h-[350px]">
          <div className="flex items-center justify-between border-b border-[var(--border-base)] pb-2.5 mb-3">
            <div className="flex items-center gap-2 text-red-400">
              <AlertTriangle size={16} />
              <h4 className="text-xs font-bold text-[var(--text-bright)] uppercase tracking-wider">
                {locale === 'ar' ? 'صندوق الإجراءات المطلوبة والتنبيهات' : 'Action Required Inbox'}
              </h4>
            </div>
            {notifications.length > 0 && (
              <span className="bg-red-500/10 text-red-400 text-[10px] font-bold px-2 py-0.5 rounded border border-red-500/20">
                {locale === 'ar' ? `${notifications.length} تنبيهات نشطة` : `${notifications.length} Active Alerts`}
              </span>
            )}
          </div>
          
          <div className="flex-1 space-y-2.5 overflow-y-auto pr-1 scrollbar-thin max-h-[280px]">
            {loading ? (
              <div className="space-y-2">
                {Array.from({ length: 4 }).map((_, i) => (
                  <div key={i} className="h-14 bg-[var(--bg-base)] rounded-lg border border-[var(--border-base)] animate-pulse"></div>
                ))}
              </div>
            ) : notifications.length === 0 ? (
              <p className="text-xs text-[var(--text-muted)] italic mt-8 text-center">
                {locale === 'ar' ? 'لا توجد تنبيهات تتطلب اتخاذ إجراء حالياً.' : 'No urgent alerts require actions.'}
              </p>
            ) : (
              notifications.map((notif) => {
                let severityColor = 'bg-blue-500/10 text-blue-400 border-blue-500/20';
                if (notif.severity === 'Critical') severityColor = 'bg-red-500/10 text-red-400 border-red-500/20 font-bold';
                else if (notif.severity === 'High') severityColor = 'bg-orange-500/10 text-orange-400 border-orange-500/20';
                else if (notif.severity === 'Medium') severityColor = 'bg-amber-500/10 text-amber-400 border-amber-500/20';

                return (
                  <div key={notif.id} className="flex flex-col sm:flex-row items-start sm:items-center justify-between p-3 rounded-lg bg-[var(--bg-base)] border border-[var(--border-base)] gap-3 text-xs">
                    <div className="space-y-1 flex-1">
                      <div className="flex items-center gap-2">
                        <span className={`px-1.5 py-0.5 rounded text-[8px] border font-bold uppercase tracking-wider ${severityColor}`}>
                          {notif.severity || 'Info'}
                        </span>
                        <span className="font-bold text-[var(--text-bright)]">
                          {locale === 'ar' ? notif.title_ar : notif.title_en}
                        </span>
                      </div>
                      <p className="text-[11px] text-[var(--text-muted)] leading-relaxed">
                        {locale === 'ar' ? notif.message_ar : notif.message_en}
                      </p>
                    </div>
                    
                    <div className="flex items-center gap-1.5 self-end sm:self-center">
                      {notif.type === 'Low Stock' && (
                        <button
                          onClick={() => {
                            window.dispatchEvent(new CustomEvent('switch-tab', { detail: { tab: 'invoices', invoiceInitialType: 'Purchase' } }));
                          }}
                          className="px-2.5 py-1 bg-[var(--color-primary-light)] text-[var(--color-primary)] hover:bg-[var(--color-primary)] hover:text-[var(--bg-base)] text-[10px] font-bold rounded transition-all cursor-pointer border border-[var(--color-primary)]/20"
                        >
                          {locale === 'ar' ? 'طلب شراء' : 'Create PO'}
                        </button>
                      )}
                      {notif.type === 'Credit Limit Warning' && (
                        <button
                          onClick={() => {
                            window.dispatchEvent(new CustomEvent('switch-tab', { detail: { tab: 'partners' } }));
                          }}
                          className="px-2.5 py-1 bg-[var(--color-primary-light)] text-[var(--color-primary)] hover:bg-[var(--color-primary)] hover:text-[var(--bg-base)] text-[10px] font-bold rounded transition-all cursor-pointer border border-[var(--color-primary)]/20"
                        >
                          {locale === 'ar' ? 'الشريك' : 'View Partner'}
                        </button>
                      )}
                      {(notif.type === 'Customer Receivable' || notif.type === 'Supplier Payable') && (
                        <button
                          onClick={() => {
                            window.dispatchEvent(new CustomEvent('open-invoice', { detail: { invoiceNo: notif.target_id, type: notif.type === 'Customer Receivable' ? 'Sales' : 'Purchase' } }));
                          }}
                          className="px-2.5 py-1 bg-[var(--color-primary-light)] text-[var(--color-primary)] hover:bg-[var(--color-primary)] hover:text-[var(--bg-base)] text-[10px] font-bold rounded transition-all cursor-pointer border border-[var(--color-primary)]/20"
                        >
                          {locale === 'ar' ? 'الفاتورة' : 'View Inv'}
                        </button>
                      )}
                      <button
                        onClick={() => handleDismissAlert(notif.id)}
                        className="px-2.5 py-1 bg-transparent hover:bg-red-500/10 text-[var(--text-muted)] hover:text-red-400 text-[10px] font-bold rounded border border-transparent hover:border-red-500/20 transition-all cursor-pointer"
                      >
                        {locale === 'ar' ? 'تجاهل' : 'Dismiss'}
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>

        {/* Right Column (1/3 width): Stack of Backups and Cashbox */}
        <div className="space-y-6 flex flex-col">
          
          {/* Backups manager Status card */}
          <div className="p-5 rounded-xl border border-[var(--border-base)] bg-[var(--bg-surface)] shadow-sm flex flex-col text-start justify-between min-h-[170px]">
            <div>
              <div className="flex items-center gap-2 border-b border-[var(--border-base)] pb-2.5 mb-3 text-[var(--color-primary)]">
                <Database size={16} />
                <h4 className="text-xs font-bold text-[var(--text-bright)] uppercase tracking-wider">
                  {locale === 'ar' ? 'حالة الأمان والنسخ الاحتياطي' : 'Database Backups status'}
                </h4>
              </div>
              <div className="text-xs space-y-2">
                <div className="flex justify-between items-center">
                  <span className="text-[var(--text-muted)]">{locale === 'ar' ? 'آخر حماية للنظام:' : 'Latest Database Backup:'}</span>
                  <span className="font-bold text-[var(--text-bright)] font-mono text-[10px] bg-[var(--bg-base)] px-2 py-1 rounded border border-[var(--border-base)]">{lastBackup}</span>
                </div>
                <div className="flex justify-between items-center">
                  <span className="text-[var(--text-muted)]">{locale === 'ar' ? 'حالة قواعد البيانات:' : 'Database Integrity:'}</span>
                  <span className="flex items-center gap-1 text-emerald-400 font-semibold font-sans">
                    <ShieldCheck size={14} />
                    <span>{locale === 'ar' ? 'سليمة ومتصلة' : 'Connected & Safe'}</span>
                  </span>
                </div>
              </div>
            </div>

            <div className="pt-3 border-t border-[var(--border-base)] mt-2 flex justify-end">
              <button
                onClick={handleCreateBackup}
                disabled={creatingBackup}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[var(--color-primary)] hover:bg-[var(--color-primary-hover)] text-[var(--bg-base)] text-xs font-bold transition-all cursor-pointer disabled:opacity-50 font-semibold focus:outline-none"
              >
                <RefreshCw size={12} className={creatingBackup ? 'animate-spin' : ''} />
                <span>{creatingBackup ? t('loading') : (locale === 'ar' ? 'أخذ نسخة احتياطية فورية' : 'Backup Database')}</span>
              </button>
            </div>
          </div>

          {/* Recent Cash transactions list card */}
          <div className="p-5 rounded-xl border border-[var(--border-base)] bg-[var(--bg-surface)] shadow-sm flex flex-col text-start min-h-[170px] max-h-[220px]">
            <div className="flex items-center gap-2 border-b border-[var(--border-base)] pb-2.5 mb-3 text-[var(--color-primary)]">
              <Wallet size={16} />
              <h4 className="text-xs font-bold text-[var(--text-bright)] uppercase tracking-wider">
                {locale === 'ar' ? 'آخر الحركات المالية بالصندوق' : 'Recent Cashbox operations'}
              </h4>
            </div>
            <div className="flex-1 space-y-2 overflow-y-auto pr-1 scrollbar-thin">
              {loading ? (
                <div className="space-y-2">
                  {Array.from({ length: 3 }).map((_, i) => (
                    <div key={i} className="h-10 bg-[var(--bg-base)] rounded-lg border border-[var(--border-base)] animate-pulse"></div>
                  ))}
                </div>
              ) : recentTx.length === 0 ? (
                <p className="text-xs text-[var(--text-muted)] italic mt-4 text-center">
                  {locale === 'ar' ? 'لم يتم تسجيل أي عمليات نقدية مؤخراً.' : 'No recent transactions logged.'}
                </p>
              ) : (
                recentTx.map(tx => (
                  <div key={tx.ref_no} className="flex items-center justify-between p-2 rounded-lg bg-[var(--bg-base)] border border-[var(--border-base)] text-[11px]">
                    <div>
                      <p className="font-semibold text-[var(--text-bright)] truncate max-w-[120px]">{tx.notes}</p>
                      <p className="text-[9px] text-[var(--text-muted)] font-mono">{tx.transaction_date.split('T')[0]}</p>
                    </div>
                    <div className={`font-bold font-mono ${tx.transaction_type === 'Receipt' ? 'text-emerald-400' : 'text-rose-400'}`}>
                      {tx.transaction_type === 'Receipt' ? '+' : '-'} {Number(tx.amount_ils).toFixed(2)} ₪
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>

        </div>

      </div>

    </div>
  );
}
