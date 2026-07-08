'use client';

import React, { useMemo } from 'react';
import {
  ChevronUp, ChevronDown, Calendar, FileText, User, Warehouse,
  Coins, ArrowRightLeft, ShieldCheck, AlertTriangle, Package,
  TrendingUp, Activity, CheckCircle2, Info, Clock, ExternalLink
} from 'lucide-react';
import {
  AreaChart, Area, BarChart, Bar, XAxis, YAxis, CartesianGrid,
  Tooltip, ResponsiveContainer, PieChart, Pie, Cell, Legend
} from 'recharts';
import { BIFormatter } from '@/services/reports/localization';

interface Column {
  key: string;
  labelAr: string;
  labelEn: string;
  type: 'text' | 'number' | 'date' | 'currency' | 'percent';
}

interface ReportGridProps {
  density?: 'comfortable' | 'compact' | 'ultra_compact';
  columns: Column[];
  rows: any[];
  totalRows: number;
  loading: boolean;
  page: number;
  pageSize: number;
  sortBy?: string;
  sortDir?: 'ASC' | 'DESC';
  locale: string;
  onPageChange: (newPage: number) => void;
  onSort: (key: string) => void;
  onDrillDown?: (row: any, key: string) => void;
  columnLayouts?: Record<string, { visible: boolean; frozen: boolean; width: number }>;

  // Detailed display properties
  displayMode?: 'summary' | 'normal' | 'detailed_simple' | 'detailed_full';
  detailsHeaders?: Column[];
  rowDetails?: Record<string, any>;
  loadingRowDetails?: Record<string, boolean>;
  onFetchRowDetails?: (rowKey: string) => void;
  reportId?: string;
  customerId?: string | number;
  supplierId?: string | number;
  productId?: string | number;
}

const COLORS = ['#14b8a6', '#3b82f6', '#f59e0b', '#ef4444', '#8b5cf6', '#ec4899'];

export default function ReportGrid({
  density = 'comfortable',
  columns,
  rows,
  totalRows,
  loading,
  page,
  pageSize,
  sortBy,
  sortDir,
  locale,
  onPageChange,
  onSort,
  onDrillDown,
  columnLayouts = {},
  displayMode = 'normal',
  detailsHeaders = [],
  rowDetails = {},
  loadingRowDetails = {},
  onFetchRowDetails,
  reportId,
  customerId,
  supplierId,
  productId
}: ReportGridProps) {
  const isAr = locale === 'ar';
  const [selectedRowIdx, setSelectedRowIdx] = React.useState<number>(-1);
  const [expandedRows, setExpandedRows] = React.useState<Record<string, boolean>>({});

  const toggleRow = (rowKey: string) => {
    const isExpanded = !!expandedRows[rowKey];
    setExpandedRows(prev => ({ ...prev, [rowKey]: !isExpanded }));
    if (!isExpanded && onFetchRowDetails && !rowDetails[rowKey]) {
      onFetchRowDetails(rowKey);
    }
  };


  const handleKeyDown = (e: React.KeyboardEvent, dataRows: any[], headers: Column[]) => {
    if (dataRows.length === 0) return;
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setSelectedRowIdx(prev => Math.min(dataRows.length - 1, prev + 1));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setSelectedRowIdx(prev => Math.max(0, prev - 1));
    } else if (e.key === 'Enter') {
      if (selectedRowIdx >= 0 && selectedRowIdx < dataRows.length) {
        e.preventDefault();
        const row = dataRows[selectedRowIdx];
        if (onDrillDown) {
          const firstDrillKey = headers.find(col => col.key === 'invoice_no' || col.key === 'journal_id' || col.key === 'ref_no' || col.key === 'docNo')?.key;
          if (firstDrillKey) {
            onDrillDown(row, firstDrillKey === 'docNo' ? 'ref_no' : firstDrillKey);
          }
        }
      }
    }
  };
  const totalPages = Math.ceil(totalRows / pageSize) || 1;

  const renderCellContent = (val: any, type: string) => {
    if (val === undefined || val === null) return '-';
    if (type === 'currency') return BIFormatter.formatCurrency(val, locale);
    if (type === 'number') return BIFormatter.formatNumber(val, locale);
    if (type === 'percent') return BIFormatter.formatPercent(val, locale);
    if (type === 'date') return BIFormatter.formatDate(val, locale);
    return String(val);
  };

  const getParentRowKey = (row: any) => {
    return row.invoice_no || row.journal_id || row.ref_no || row.account_code || row.return_no || row.voucher_no;
  };

  // ==========================================
  // DYNAMIC EXECUTIVE DASHBOARD CALCULATION
  // ==========================================
  const dashboardStats = useMemo(() => {
    if (rows.length === 0) return null;

    let totalVolume = 0;
    let totalPaid = 0;
    let totalRemaining = 0;
    let count = rows.length;

    rows.forEach(r => {
      totalVolume += Number(r.grand_total || r.debit || r.amount_ils || r.amount || 0);
      totalPaid += Number(r.paid_amount || r.amount_ils || 0);
      totalRemaining += Number(r.remaining_amount || 0);
    });

    const avgTransaction = count > 0 ? totalVolume / count : 0;
    const collectionRate = totalVolume > 0 ? (totalPaid / totalVolume) * 100 : null;
    const outstandingBalance = totalRemaining > 0 ? totalRemaining : Math.max(totalVolume - totalPaid, 0);
    const totalDebit = rows.reduce((sum, r) => sum + Number(r.debit || 0), 0);
    const totalCredit = rows.reduce((sum, r) => sum + Number(r.credit || 0), 0);
    const hasDebitCredit = rows.some(r => r.debit !== undefined || r.credit !== undefined);
    const trialBalanceDiff = hasDebitCredit ? totalDebit - totalCredit : null;
    const lowStockCount = reportId === 'low_stock'
      ? totalRows
      : rows.filter(r => {
          const qty = Number(r.quantity ?? r.current_stock ?? r.stock ?? r.stock_quantity ?? 0);
          const min = Number(r.min_stock ?? r.reorder_level ?? r.minimum_stock ?? 0);
          return min > 0 && qty <= min;
        }).length;
    const profitRows = rows.filter(r => r.profit !== undefined || r.gross_profit !== undefined);
    const totalProfit = profitRows.reduce((sum, r) => sum + Number(r.profit ?? r.gross_profit ?? 0), 0);
    const totalProfitBase = profitRows.reduce((sum, r) => sum + Number(r.sales_amount ?? r.grand_total ?? r.revenue ?? 0), 0);
    const grossMargin = totalProfitBase > 0 && profitRows.length > 0 ? (totalProfit / totalProfitBase) * 100 : null;
    const creditUtilization = null;
    const dso = null;
    const dpo = null;
    const inventoryTurnover = null;

    // Top Products / Partners
    const topChartData = rows.slice(0, 5).map(r => ({
      name: isAr ? (r.customer_name || r.supplier_name || r.notes || r.item_name || 'سجل') : (r.customer_name || r.supplier_name || r.notes || r.item_name || 'Record'),
      value: Number(r.grand_total || r.debit || r.amount_ils || r.balance || 0)
    }));

    return {
      totalVolume,
      totalPaid,
      totalRemaining,
      count,
      avgTransaction,
      collectionRate,
      creditUtilization,
      outstandingBalance,
      totalDebit,
      totalCredit,
      trialBalanceDiff,
      lowStockCount,
      grossMargin,
      dso,
      dpo,
      inventoryTurnover,
      topChartData
    };
  }, [rows, isAr, reportId, totalRows]);

  const emptyValue = '--';
  const sourceDataLabel = isAr ? 'محسوب من بيانات التقرير' : 'Calculated from report rows';
  const unavailableLabel = isAr ? 'غير متوفر من بيانات التقرير الحالي' : 'Not available from current report rows';
  const formatOptionalPercent = (value: number | null | undefined) =>
    typeof value === 'number' && Number.isFinite(value) ? `${Math.round(value)}%` : emptyValue;

  const renderExecutiveDashboard = () => {
    if (!dashboardStats) return null;

    const isCustomer = ['customer_statement', 'customer_debts', 'sales', 'sales_returns'].includes(reportId || '');
    const isSupplier = ['supplier_statement', 'supplier_debts', 'purchase', 'purchase_returns'].includes(reportId || '');
    const isInventory = ['inventory', 'low_stock', 'best_selling', 'profit_by_product', 'stock_card', 'waste'].includes(reportId || '');
    const isGL = ['general_ledger', 'trial_balance', 'profit_loss', 'balance_sheet', 'journal_entries_report', 'comparative_trial_balance', 'comparative_balance_sheet', 'comparative_profit_loss', 'cash_flow', 'vat_summary', 'vat_detail'].includes(reportId || '');

    // 1. Customer Dashboard
    if (isCustomer) {
      return (
        <div className="space-y-6 text-start">
          <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
            <div className="bg-surface border border-base p-4 rounded-xl shadow-sm">
              <span className="text-[10px] text-muted font-bold uppercase tracking-wider block">{isAr ? 'إجمالي المبيعات والذمم' : 'Total Revenue'}</span>
              <span className="text-xl font-bold font-mono text-bright mt-1 block">{BIFormatter.formatCurrency(dashboardStats.totalVolume, locale)}</span>
              <span className="text-[9px] text-muted block mt-1">{sourceDataLabel}</span>
            </div>
            <div className="bg-surface border border-base p-4 rounded-xl shadow-sm">
              <span className="text-[10px] text-muted font-bold uppercase tracking-wider block">{isAr ? 'المبالغ المحصلة' : 'Total Collections'}</span>
              <span className="text-xl font-bold font-mono text-teal-400 mt-1 block">{BIFormatter.formatCurrency(dashboardStats.totalPaid, locale)}</span>
              <span className="text-[9px] text-muted block mt-1">{isAr ? 'نسبة التحصيل:' : 'Collection Rate:'} <strong className="text-bright">{formatOptionalPercent(dashboardStats.collectionRate)}</strong></span>
            </div>
            <div className="bg-surface border border-base p-4 rounded-xl shadow-sm">
              <span className="text-[10px] text-muted font-bold uppercase tracking-wider block">{isAr ? 'الذمم المدينة المعلقة' : 'Outstanding Receivables'}</span>
              <span className="text-xl font-bold font-mono text-red-400 mt-1 block">{BIFormatter.formatCurrency(dashboardStats.outstandingBalance, locale)}</span>
              <span className="text-[9px] text-muted block mt-1">{sourceDataLabel}</span>
            </div>
            <div className="bg-surface border border-base p-4 rounded-xl shadow-sm">
              <span className="text-[10px] text-muted font-bold uppercase tracking-wider block">{isAr ? 'معدل فترة تحصيل الديون' : 'Days Sales Outstanding (DSO)'}</span>
              <span className="text-xl font-bold font-mono text-bright mt-1 block">{emptyValue}</span>
              <span className="text-[9px] text-muted block mt-1">{unavailableLabel}</span>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            <div className="bg-surface border border-base p-5 rounded-xl h-[280px] flex flex-col justify-between">
              <span className="text-xs font-bold text-bright uppercase tracking-wider">{isAr ? 'مؤشر مخاطر الائتمان والتحصيل' : 'Collection & Credit Risk Meters'}</span>
              <div className="flex justify-around items-center mt-4">
                <div className="text-center">
                  <div className="text-2xl font-black font-mono text-teal-400">{formatOptionalPercent(dashboardStats.collectionRate)}</div>
                  <div className="text-[9px] text-muted mt-1">{isAr ? 'معدل التحصيل' : 'Collection Rate'}</div>
                </div>
                <div className="h-12 w-[1px] bg-base"></div>
                <div className="text-center">
                  <div className="text-2xl font-black font-mono text-amber-500">{formatOptionalPercent(dashboardStats.creditUtilization)}</div>
                  <div className="text-[9px] text-muted mt-1">{isAr ? 'استغلال الحد الائتماني' : 'Credit Utilization'}</div>
                </div>
              </div>
              <div className="p-3 bg-hover rounded-lg text-[10px] text-muted text-center">
                {unavailableLabel}
              </div>
            </div>

            <div className="bg-surface border border-base p-5 rounded-xl h-[280px] flex flex-col">
              <span className="text-xs font-bold text-bright uppercase tracking-wider mb-4">{isAr ? 'توزيع المبيعات لأعلى العملاء' : 'Sales Distribution per Partner'}</span>
              <div className="flex-1 w-full text-[10px] font-mono">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={dashboardStats.topChartData}>
                    <CartesianGrid strokeDasharray="3 3" stroke="var(--border-base)" />
                    <XAxis dataKey="name" stroke="var(--text-muted)" tickFormatter={(v) => v.substring(0, 8)} />
                    <YAxis stroke="var(--text-muted)" />
                    <Tooltip contentStyle={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-base)', color: 'var(--text-bright)' }} />
                    <Bar dataKey="value" fill="var(--color-primary)" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="bg-surface border border-base p-5 rounded-xl h-[280px] flex flex-col justify-between">
              <span className="text-xs font-bold text-bright uppercase tracking-wider">{isAr ? 'فترات تعمير الذمم المدينة' : 'Accounts Receivable Aging'}</span>
              <div className="space-y-2 mt-4 text-[11px]">
                <div className="flex justify-between">
                  <span className="text-muted">{isAr ? 'غير مستحق / جاري' : 'Current / Unexpired'}</span>
                  <span className="font-mono text-bright font-bold">{emptyValue}</span>
                </div>
                <div className="w-full bg-hover h-1.5 rounded-full overflow-hidden"><div className="bg-teal-500 h-full" style={{ width: '0%' }}></div></div>

                <div className="flex justify-between">
                  <span className="text-muted">1 - 30 {isAr ? 'يوم استحقاق' : 'Days Overdue'}</span>
                  <span className="font-mono text-amber-500 font-bold">{emptyValue}</span>
                </div>
                <div className="w-full bg-hover h-1.5 rounded-full overflow-hidden"><div className="bg-amber-500 h-full" style={{ width: '0%' }}></div></div>

                <div className="flex justify-between">
                  <span className="text-red-400">+90 {isAr ? 'يوم استحقاق' : 'Days Overdue'}</span>
                  <span className="font-mono text-red-400 font-bold">{emptyValue}</span>
                </div>
                <div className="w-full bg-hover h-1.5 rounded-full overflow-hidden"><div className="bg-red-500 h-full" style={{ width: '0%' }}></div></div>
              </div>
            </div>
          </div>
        </div>
      );
    }

    // 2. Supplier Dashboard
    if (isSupplier) {
      return (
        <div className="space-y-6 text-start">
          <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
            <div className="bg-surface border border-base p-4 rounded-xl shadow-sm">
              <span className="text-[10px] text-muted font-bold uppercase tracking-wider block">{isAr ? 'إجمالي المشتريات الآجلة' : 'Total Purchases'}</span>
              <span className="text-xl font-bold font-mono text-bright mt-1 block">{BIFormatter.formatCurrency(dashboardStats.totalVolume, locale)}</span>
              <span className="text-[9px] text-muted block mt-1">{sourceDataLabel}</span>
            </div>
            <div className="bg-surface border border-base p-4 rounded-xl shadow-sm">
              <span className="text-[10px] text-muted font-bold uppercase tracking-wider block">{isAr ? 'إجمالي المدفوعات للموردين' : 'Total Supplier Payments'}</span>
              <span className="text-xl font-bold font-mono text-teal-400 mt-1 block">{BIFormatter.formatCurrency(dashboardStats.totalPaid, locale)}</span>
              <span className="text-[9px] text-muted block mt-1">{isAr ? 'معدل سداد الالتزامات:' : 'Payment Rate:'} <strong className="text-bright">{formatOptionalPercent(dashboardStats.collectionRate)}</strong></span>
            </div>
            <div className="bg-surface border border-base p-4 rounded-xl shadow-sm">
              <span className="text-[10px] text-muted font-bold uppercase tracking-wider block">{isAr ? 'الذمم الدائنة المتبقية' : 'Outstanding Payables'}</span>
              <span className="text-xl font-bold font-mono text-red-400 mt-1 block">{BIFormatter.formatCurrency(dashboardStats.outstandingBalance, locale)}</span>
              <span className="text-[9px] text-muted block mt-1">{isAr ? 'إجمالي فواتير قيد الاستحقاق' : 'Bills in pending queue'}</span>
            </div>
            <div className="bg-surface border border-base p-4 rounded-xl shadow-sm">
              <span className="text-[10px] text-muted font-bold uppercase tracking-wider block">{isAr ? 'متوسط فترة سداد المشتريات' : 'Days Payable Outstanding (DPO)'}</span>
              <span className="text-xl font-bold font-mono text-bright mt-1 block">{emptyValue}</span>
              <span className="text-[9px] text-muted block mt-1">{unavailableLabel}</span>
            </div>
          </div>
        </div>
      );
    }

    // 3. Inventory Dashboard
    if (isInventory) {
      return (
        <div className="space-y-6 text-start">
          <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
            <div className="bg-surface border border-base p-4 rounded-xl shadow-sm">
              <span className="text-[10px] text-muted font-bold uppercase tracking-wider block">{isAr ? 'القيمة الكلية للمخزون المتاح' : 'Total Inventory Value'}</span>
              <span className="text-xl font-bold font-mono text-bright mt-1 block">{BIFormatter.formatCurrency(dashboardStats.totalVolume, locale)}</span>
              <span className="text-[9px] text-muted block mt-1">{sourceDataLabel}</span>
            </div>
            <div className="bg-surface border border-base p-4 rounded-xl shadow-sm">
              <span className="text-[10px] text-muted font-bold uppercase tracking-wider block">{isAr ? 'معدل دوران المخزون' : 'Inventory Turnover Ratio'}</span>
              <span className="text-xl font-bold font-mono text-teal-400 mt-1 block">{emptyValue}</span>
              <span className="text-[9px] text-muted block mt-1">{unavailableLabel}</span>
            </div>
            <div className="bg-surface border border-base p-4 rounded-xl shadow-sm">
              <span className="text-[10px] text-muted font-bold uppercase tracking-wider block">{isAr ? 'أصناف قاربت على النفاد' : 'Low Stock Alert Items'}</span>
              <span className="text-xl font-bold font-mono text-amber-500 mt-1 block">{dashboardStats.lowStockCount} {isAr ? 'أصناف' : 'Products'}</span>
              <span className="text-[9px] text-muted block mt-1">{sourceDataLabel}</span>
            </div>
            <div className="bg-surface border border-base p-4 rounded-xl shadow-sm">
              <span className="text-[10px] text-muted font-bold uppercase tracking-wider block">{isAr ? 'هامش الربح الإجمالي' : 'Gross Profit Margin'}</span>
              <span className="text-xl font-bold font-mono text-bright mt-1 block">{formatOptionalPercent(dashboardStats.grossMargin)}</span>
              <span className="text-[9px] text-muted block mt-1">{dashboardStats.grossMargin === null ? unavailableLabel : sourceDataLabel}</span>
            </div>
          </div>
        </div>
      );
    }

    // 4. GL Dashboard
    if (isGL) {
      return (
        <div className="space-y-6 text-start">
          <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
            <div className="bg-surface border border-base p-4 rounded-xl shadow-sm">
              <span className="text-[10px] text-muted font-bold uppercase tracking-wider block">{isAr ? 'مجموع أرصدة مدين' : 'Total Debits'}</span>
              <span className="text-xl font-bold font-mono text-emerald-400 mt-1 block">{BIFormatter.formatCurrency(dashboardStats.totalDebit, locale)}</span>
              <span className="text-[9px] text-muted block mt-1">ILS {isAr ? 'العملة الأساسية للنظام' : 'System Standard Base'}</span>
            </div>
            <div className="bg-surface border border-base p-4 rounded-xl shadow-sm">
              <span className="text-[10px] text-muted font-bold uppercase tracking-wider block">{isAr ? 'مجموع أرصدة دائن' : 'Total Credits'}</span>
              <span className="text-xl font-bold font-mono text-orange-400 mt-1 block">{BIFormatter.formatCurrency(dashboardStats.totalCredit, locale)}</span>
              <span className="text-[9px] text-muted block mt-1">ILS {isAr ? 'العملة الأساسية للنظام' : 'System Standard Base'}</span>
            </div>
            <div className="bg-surface border border-base p-4 rounded-xl shadow-sm">
              <span className="text-[10px] text-muted font-bold uppercase tracking-wider block">{isAr ? 'صافي أرباح الفترة تشغيلي' : 'Net Period Income'}</span>
              <span className="text-xl font-bold font-mono text-primary mt-1 block">{emptyValue}</span>
              <span className="text-[9px] text-muted block mt-1">{unavailableLabel}</span>
            </div>
            <div className="bg-surface border border-base p-4 rounded-xl shadow-sm">
              <span className="text-[10px] text-muted font-bold uppercase tracking-wider block">{isAr ? 'حالة مطابقة وتوازن الحسابات' : 'Trial Balance Match'}</span>
              <span className={`text-xl font-bold font-mono mt-1 block ${dashboardStats.trialBalanceDiff === null ? 'text-bright' : Math.abs(dashboardStats.trialBalanceDiff) < 0.01 ? 'text-teal-400' : 'text-red-400'}`}>
                {dashboardStats.trialBalanceDiff === null
                  ? emptyValue
                  : Math.abs(dashboardStats.trialBalanceDiff) < 0.01
                    ? (isAr ? '✓ متوازن' : '✓ Reconciled')
                    : (isAr ? 'غير متوازن' : 'Out of balance')}
              </span>
              <span className="text-[9px] text-muted block mt-1">
                {dashboardStats.trialBalanceDiff === null
                  ? unavailableLabel
                  : `${isAr ? 'فرق الميزان الحالي:' : 'Out of Balance difference:'} ${BIFormatter.formatCurrency(Math.abs(dashboardStats.trialBalanceDiff), locale)}`}
              </span>
            </div>
          </div>
        </div>
      );
    }

    // Default general Cash Dashboard
    return (
      <div className="space-y-6 text-start">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="bg-surface border border-base p-4 rounded-xl shadow-sm">
            <span className="text-[10px] text-muted font-bold uppercase tracking-wider block">{isAr ? 'إجمالي الحجم المالي' : 'Total Financial Volume'}</span>
            <span className="text-xl font-bold font-mono text-bright mt-1 block">{BIFormatter.formatCurrency(dashboardStats.totalVolume, locale)}</span>
          </div>
          <div className="bg-surface border border-base p-4 rounded-xl shadow-sm">
            <span className="text-[10px] text-muted font-bold uppercase tracking-wider block">{isAr ? 'المسدد / النقدي' : 'Cash Flow Volume'}</span>
            <span className="text-xl font-bold font-mono text-teal-400 mt-1 block">{BIFormatter.formatCurrency(dashboardStats.totalPaid, locale)}</span>
          </div>
          <div className="bg-surface border border-base p-4 rounded-xl shadow-sm">
            <span className="text-[10px] text-muted font-bold uppercase tracking-wider block">{isAr ? 'عدد العمليات والقيود' : 'Total Records Count'}</span>
            <span className="text-xl font-bold font-mono text-bright mt-1 block">{dashboardStats.count}</span>
          </div>
        </div>
      </div>
    );
  };

  // ==========================================
  // 1. SUMMARY MODE (ملخص)
  // ==========================================
  const renderSummaryMode = () => {
    if (loading) return renderLoading();
    if (rows.length === 0) return renderEmptyState();

    return (
      <div className="p-6 space-y-6 bg-[var(--bg-base)]">
        {renderExecutiveDashboard()}
        <div className="p-4 bg-primary/5 border border-primary/20 rounded-xl text-center text-xs text-bright">
          {isAr
            ? 'تم استخلاص ملخص البيانات من صفوف التقرير الحالية فقط.'
            : 'Executive dashboard stats are compiled from the current report rows only.'}
        </div>
      </div>
    );
  };

  // ==========================================
  // 2. NORMAL MODE (عادي)
  // ==========================================
  const renderNormalMode = () => {
    const isLedgerStatement = [
      'customer_statement',
      'supplier_statement',
      'general_ledger',
      'cashbox',
      'stock_card'
    ].includes(reportId || '');

    if (!isLedgerStatement) {
      return renderTable(columns, rows);
    }

    // Normal Mode: Must show ONLY the clean 7-column ledger: Date | Document No | Description | Reference | Debit | Credit | Running Balance
    const normalHeaders: Column[] = [
      { key: 'date', labelAr: 'التاريخ', labelEn: 'Date', type: 'date' },
      { key: 'docNo', labelAr: 'رقم المستند', labelEn: 'Document No', type: 'text' },
      { key: 'desc', labelAr: 'البيان والتفاصيل', labelEn: 'Description', type: 'text' },
      { key: 'ref', labelAr: 'رقم المرجع', labelEn: 'Reference', type: 'text' },
      { key: 'debit', labelAr: 'مدين (+)', labelEn: 'Debit', type: 'number' },
      { key: 'credit', labelAr: 'دائن (-)', labelEn: 'Credit', type: 'number' },
      { key: 'balance', labelAr: 'الرصيد الجاري', labelEn: 'Running Balance', type: 'currency' }
    ];

    const normalRows = rows.map((r) => {
      let date = '-';
      let docNo = '-';
      let desc = '-';
      let ref = '-';
      let debit = 0;
      let credit = 0;
      let balance = 0;

      if (reportId === 'customer_statement') {
        date = r.op_date || '-';
        docNo = r.ref_no || '-';
        desc = r.notes || r.op_type || '-';
        ref = r.ref_no || '-';
        debit = r.debit || 0;
        credit = r.credit || 0;
        balance = r.balance !== undefined ? r.balance : 0;
      } else if (reportId === 'supplier_statement') {
        date = r.op_date || '-';
        docNo = r.ref_no || '-';
        desc = r.notes || r.op_type || '-';
        ref = r.ref_no || '-';
        debit = r.debit || 0;
        credit = r.credit || 0;
        balance = r.balance !== undefined ? r.balance : 0;
      } else if (reportId === 'general_ledger') {
        date = r.entry_date || '-';
        docNo = r.journal_id || '-';
        desc = r.notes || '-';
        ref = r.ref_no || '-';
        debit = r.debit || 0;
        credit = r.credit || 0;
        balance = r.running_balance !== undefined ? r.running_balance : 0;
      } else if (reportId === 'cashbox') {
        date = r.transaction_date || '-';
        docNo = r.ref_no || '-';
        desc = r.notes || '-';
        ref = r.invoice_no || '-';
        debit = r.transaction_type === 'Receipt' ? r.amount_ils : 0;
        credit = r.transaction_type === 'Payment' ? r.amount_ils : 0;
        balance = r.balance !== undefined ? r.balance : 0;
      } else if (reportId === 'stock_card') {
        date = r.movement_date || '-';
        docNo = r.ref_no || '-';
        desc = r.notes || r.movement_type || '-';
        ref = r.ref_no || '-';
        debit = r.qty_in || 0;
        credit = r.qty_out || 0;
        balance = r.balance !== undefined ? r.balance : 0;
      } else {
        // Fallback for list reports mapped into 7 columns dynamically
        date = r.invoice_date || r.entry_date || r.op_date || r.movement_date || '-';
        docNo = r.invoice_no || r.journal_id || r.ref_no || '-';
        desc = r.item_name || r.notes || r.notes_ar || '-';
        ref = r.barcode || r.item_code || '-';
        debit = r.debit || r.grand_total || r.amount_ils || 0;
        credit = r.credit || 0;
        balance = r.balance || r.remaining_amount || 0;
      }

      return { date, docNo, desc, ref, debit, credit, balance };
    });

    return renderTable(normalHeaders, normalRows);
  };

  const renderTable = (headers: Column[], dataRows: any[]) => {
    if (loading) return renderLoading();
    if (dataRows.length === 0) return renderEmptyState();

    return (
      <div className="flex-1 overflow-x-auto min-h-[350px]">
        <table className="w-full border-collapse border border-base">
          <thead className="bg-[var(--bg-base)] border-b border-base text-[var(--text-muted)] select-none text-xs">
            <tr>
              {headers.map((col) => (
                <th
                  key={col.key}
                  className="py-3 px-4 text-start font-bold cursor-pointer hover:bg-hover transition-colors"
                  onClick={() => onSort(col.key)}
                >
                  <div className="flex items-center gap-1">
                    <span>{isAr ? col.labelAr : col.labelEn}</span>
                    {sortBy === col.key && (
                      sortDir === 'ASC' ? <ChevronUp size={14} className="text-primary" /> : <ChevronDown size={14} className="text-primary" />
                    )}
                  </div>
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-[var(--border-base)] text-xs">
            {dataRows.map((row, idx) => (
              <tr key={idx} className="hover:bg-[var(--bg-surface)]/50 transition-all">
                {headers.map((col) => {
                  const val = row[col.key];
                  const isNum = col.type === 'number' || col.type === 'currency';

                  return (
                    <td
                      key={col.key}
                      className={`py-3 px-4 text-start font-sans ${
                        isNum ? 'font-mono text-bright' : 'text-base'
                      }`}
                    >
                      {onDrillDown && (col.key === 'invoice_no' || col.key === 'journal_id' || col.key === 'ref_no' || col.key === 'docNo') && val && val !== '-' ? (
                        <button
                          type="button"
                          onClick={() => onDrillDown(row, col.key === 'docNo' ? 'ref_no' : col.key)}
                          className="text-primary hover:underline hover:text-[var(--color-primary-hover)] font-bold focus:outline-none cursor-pointer"
                        >
                          {renderCellContent(val, col.type)}
                        </button>
                      ) : (
                        renderCellContent(val, col.type)
                      )}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    );
  };

  // ==========================================
  // 2.5 SIMPLIFIED DETAILED MODE (مفصل مبسط)
  // ==========================================
  const renderSimplifiedDetailedMode = () => {
    if (loading) return renderLoading();
    if (rows.length === 0) return renderEmptyState();

    return (
      <div className="flex-1 overflow-x-auto min-h-[350px] p-6 bg-[var(--bg-base)]">
        <table className="w-full border-collapse border border-base">
          <thead className="bg-[var(--bg-base)] border-b border-base text-[var(--text-muted)] select-none text-xs">
            <tr>
              <th className="py-2.5 px-2 text-center w-10"></th>
              <th className="py-2.5 px-4 text-start font-bold">{isAr ? 'التاريخ' : 'Date'}</th>
              <th className="py-2.5 px-4 text-start font-bold">{isAr ? 'رقم المستند' : 'Document No'}</th>
              <th className="py-2.5 px-4 text-start font-bold">{isAr ? 'النوع' : 'Type'}</th>
              <th className="py-2.5 px-4 text-start font-bold">{isAr ? 'العميل / المورد' : 'Partner'}</th>
              <th className="py-2.5 px-4 text-right font-bold">{isAr ? 'مدين (+)' : 'Debit'}</th>
              <th className="py-2.5 px-4 text-right font-bold">{isAr ? 'دائن (-)' : 'Credit'}</th>
              <th className="py-2.5 px-4 text-right font-bold">{isAr ? 'الرصيد الجاري' : 'Running Balance'}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-base text-xs">
            {rows.map((row, idx) => {
              const parentKey = getParentRowKey(row);
              const isExpanded = !!expandedRows[parentKey];
              const details = rowDetails[parentKey];

              // Resolve header row values
              let date = '-';
              let docNo = parentKey || '-';
              let docTypeLabel = '-';
              let partnerName = '-';
              let debit = 0;
              let credit = 0;
              let runningBal = 0;

              if (reportId === 'customer_statement' || reportId === 'supplier_statement') {
                date = row.op_date || '-';
                docTypeLabel = isAr ? (row.op_type || 'حركة') : (row.op_type || 'Movement');
                partnerName = row.customer_name || row.supplier_name || '-';
                debit = row.debit || 0;
                credit = row.credit || 0;
                runningBal = row.balance !== undefined ? row.balance : 0;
              } else if (reportId === 'general_ledger') {
                date = row.entry_date || '-';
                docTypeLabel = isAr ? 'قيد محاسبي' : 'Journal Entry';
                partnerName = row.account_name || '-';
                debit = row.debit || 0;
                credit = row.credit || 0;
                runningBal = row.running_balance !== undefined ? row.running_balance : 0;
              } else if (reportId === 'cashbox') {
                date = row.transaction_date || '-';
                docTypeLabel = isAr ? (row.transaction_type === 'Receipt' ? 'سند قبض' : 'سند صرف') : row.transaction_type;
                partnerName = row.party_type || '-';
                debit = row.transaction_type === 'Receipt' ? row.amount_ils : 0;
                credit = row.transaction_type === 'Payment' ? row.amount_ils : 0;
                runningBal = row.balance !== undefined ? row.balance : 0;
              } else if (reportId === 'stock_card') {
                date = row.movement_date || '-';
                docTypeLabel = isAr ? (row.movement_type === 'IN' ? 'وارد مخزني' : 'صادر مخزني') : row.movement_type;
                partnerName = row.notes || '-';
                debit = row.qty_in || 0;
                credit = row.qty_out || 0;
                runningBal = row.balance !== undefined ? row.balance : 0;
              } else {
                date = row.invoice_date || row.entry_date || row.op_date || '-';
                docTypeLabel = row.ref_type || (isAr ? 'مستند' : 'Document');
                partnerName = row.customer_name || row.supplier_name || '-';
                debit = row.debit || row.grand_total || 0;
                credit = row.credit || 0;
                runningBal = row.balance || row.remaining_amount || 0;
              }

              // Extract sub-details
              const itemRows = details?.sections?.find((s: any) => s.titleEn.includes('Item') || s.titleAr.includes('أصناف'))?.rows || [];
              const paymentRows = details?.sections?.find((s: any) => s.titleEn.includes('Receipt') || s.titleEn.includes('Payment') || s.titleAr.includes('الدفعات') || s.titleAr.includes('المسددة'))?.rows || [];
              const journalRows = details?.sections?.find((s: any) => s.titleEn.includes('Journal') || s.titleAr.includes('القيود') || s.titleAr.includes('المحاسبي'))?.rows || [];

              // Calculate Journal Totals
              let jNo = '';
              let jDebitTotal = 0;
              let jCreditTotal = 0;
              let jBalanced = true;
              if (journalRows.length > 0) {
                jNo = journalRows[0].journal_id || '-';
                journalRows.forEach((j: any) => {
                  jDebitTotal += Number(j.debit || 0);
                  jCreditTotal += Number(j.credit || 0);
                });
                jBalanced = Math.abs(jDebitTotal - jCreditTotal) < 0.05;
              }

              const hasDetails = details && (itemRows.length > 0 || paymentRows.length > 0 || journalRows.length > 0);
              const isLoading = loadingRowDetails && loadingRowDetails[parentKey];

              return (
                <React.Fragment key={idx}>
                  {/* Main Header Row */}
                  <tr className="bg-[var(--bg-surface)]/40 hover:bg-[var(--bg-surface)]/70 font-semibold transition-colors">
                    <td className="py-2.5 px-2 text-center">
                      {parentKey ? (
                        <button
                          type="button"
                          onClick={() => toggleRow(parentKey)}
                          className="p-1 hover:bg-[var(--bg-hover)] rounded text-primary hover:text-bright focus:outline-none transition-all flex items-center justify-center cursor-pointer"
                          title={isExpanded ? (isAr ? 'إغلاق التفاصيل' : 'Collapse Details') : (isAr ? 'عرض التفاصيل' : 'Expand Details')}
                        >
                          {isLoading ? (
                            <span className="inline-block w-3 h-3 border border-primary border-t-transparent animate-spin rounded-full"></span>
                          ) : isExpanded ? (
                            <span>▼</span>
                          ) : (
                            <span>▶</span>
                          )}
                        </button>
                      ) : '-'}
                    </td>
                    <td className="py-2 px-4">{BIFormatter.formatDate(date, locale)}</td>
                    <td className="py-2 px-4 font-mono text-primary">{docNo}</td>
                    <td className="py-2 px-4">{docTypeLabel}</td>
                    <td className="py-2 px-4">{partnerName}</td>
                    <td className="py-2 px-4 text-right font-mono text-emerald-400">{debit > 0 ? BIFormatter.formatNumber(debit, locale) : '-'}</td>
                    <td className="py-2 px-4 text-right font-mono text-orange-400">{credit > 0 ? BIFormatter.formatNumber(credit, locale) : '-'}</td>
                    <td className="py-2 px-4 text-right font-mono text-bright">{BIFormatter.formatCurrency(runningBal, locale)}</td>
                  </tr>

                  {/* Loading indicator */}
                  {isLoading && (
                    <tr className="bg-[var(--bg-base)]/20">
                      <td colSpan={8} className="py-2 px-8">
                        <div className="text-[10px] text-[var(--text-muted)] animate-pulse flex items-center gap-1.5 font-sans font-semibold">
                          <span className="inline-block w-2 h-2 rounded-full bg-primary animate-ping"></span>
                          {isAr ? '⏳ جاري تحميل تفاصيل المستند...' : '⏳ Loading document details...'}
                        </div>
                      </td>
                    </tr>
                  )}

                  {/* Nested Details Row */}
                  {!isLoading && isExpanded && hasDetails && (
                    <tr className="bg-[var(--bg-base)]/40">
                      <td colSpan={8} className="py-2 px-6">
                        <div className="border border-base rounded-lg p-3 bg-[var(--bg-base)]/60 space-y-3">

                          {/* 1. Items Table */}
                          {itemRows.length > 0 && (
                            <div className="space-y-1">
                              <span className="text-[10px] font-bold text-muted uppercase tracking-wider block">
                                {isAr ? '🛒 الأصناف والمبيعات المباشرة:' : '🛒 Line Items:'}
                              </span>
                              <table className="w-full text-[11px] border-collapse">
                                <thead className="bg-[var(--bg-surface)] text-[var(--text-muted)] border-b border-base font-semibold">
                                  <tr>
                                    <th className="py-1 px-2 text-start">{isAr ? 'كود الصنف' : 'Code'}</th>
                                    <th className="py-1 px-2 text-start">{isAr ? 'اسم الصنف' : 'Item Name'}</th>
                                    <th className="py-1 px-2 text-center">{isAr ? 'الكمية' : 'Qty'}</th>
                                    <th className="py-1 px-2 text-start">{isAr ? 'الوحدة' : 'Unit'}</th>
                                    <th className="py-1 px-2 text-right">{isAr ? 'السعر' : 'Price'}</th>
                                    <th className="py-1 px-2 text-right">{isAr ? 'الخصم' : 'Discount'}</th>
                                    <th className="py-1 px-2 text-right">{isAr ? 'الإجمالي' : 'Total'}</th>
                                  </tr>
                                </thead>
                                <tbody className="divide-y divide-[var(--border-base)]">
                                  {itemRows.map((it: any, itIdx: number) => (
                                    <tr key={itIdx} className="hover:bg-[var(--bg-surface)]/30">
                                      <td className="py-1 px-2 font-mono text-muted">{it.item_code}</td>
                                      <td className="py-1 px-2 text-bright">{it.item_name}</td>
                                      <td className="py-1 px-2 text-center font-mono">{it.quantity}</td>
                                      <td className="py-1 px-2 text-muted">{it.unit || '-'}</td>
                                      <td className="py-1 px-2 text-right font-mono">{BIFormatter.formatNumber(it.unit_price, locale)}</td>
                                      <td className="py-1 px-2 text-right font-mono text-orange-400">{it.discount > 0 ? BIFormatter.formatNumber(it.discount, locale) : '-'}</td>
                                      <td className="py-1 px-2 text-right font-mono text-bright font-bold">{BIFormatter.formatCurrency(it.line_total || (it.quantity * it.unit_price), locale)}</td>
                                    </tr>
                                  ))}
                                </tbody>
                              </table>
                            </div>
                          )}

                          {/* 2. Payments Table */}
                          {paymentRows.length > 0 && (
                            <div className="space-y-1">
                              <span className="text-[10px] font-bold text-muted uppercase tracking-wider block">
                                {isAr ? '💵 سندات الدفع والتحصيل المالي المرتبطة:' : '💵 Payments & Vouchers:'}
                              </span>
                              <table className="w-full text-[11px] border-collapse">
                                <thead className="bg-[var(--bg-surface)] text-[var(--text-muted)] border-b border-base font-semibold">
                                  <tr>
                                    <th className="py-1 px-2 text-start">{isAr ? 'رقم السند' : 'Voucher No'}</th>
                                    <th className="py-1 px-2 text-start">{isAr ? 'التاريخ' : 'Date'}</th>
                                    <th className="py-1 px-2 text-start">{isAr ? 'البيان' : 'Notes'}</th>
                                    <th className="py-1 px-2 text-right">{isAr ? 'المبلغ' : 'Amount'}</th>
                                  </tr>
                                </thead>
                                <tbody className="divide-y divide-[var(--border-base)]">
                                  {paymentRows.map((pay: any, pIdx: number) => (
                                    <tr key={pIdx} className="hover:bg-[var(--bg-surface)]/30">
                                      <td className="py-1 px-2 font-mono text-bright">{pay.ref_no || pay.invoice_no}</td>
                                      <td className="py-1 px-2 font-mono text-muted">{BIFormatter.formatDate(pay.transaction_date, locale)}</td>
                                      <td className="py-1 px-2 text-muted">{pay.notes || '-'}</td>
                                      <td className="py-1 px-2 text-right font-mono text-emerald-400 font-bold">{BIFormatter.formatCurrency(pay.amount, locale)}</td>
                                    </tr>
                                  ))}
                                </tbody>
                              </table>
                            </div>
                          )}

                          {/* 3. Journal Entry Summary */}
                          {journalRows.length > 0 && (
                            <div className="space-y-1">
                              <span className="text-[10px] font-bold text-muted uppercase tracking-wider block">
                                {isAr ? '⚖️ خلاصة الأثر المحاسبي وقيد اليومية المزدوج:' : '⚖️ Double Entry Journal Summary:'}
                              </span>
                              <div className="flex flex-wrap items-center gap-6 p-2 bg-[var(--bg-surface)]/40 border border-base rounded-md text-[11px]">
                                <div>
                                  <span className="text-muted mr-1.5">{isAr ? 'رقم القيد:' : 'Journal No:'}</span>
                                  <strong className="font-mono text-primary">{jNo}</strong>
                                </div>
                                <div>
                                  <span className="text-muted mr-1.5">{isAr ? 'إجمالي المدين:' : 'Debit Total:'}</span>
                                  <strong className="font-mono text-emerald-400">{jDebitTotal}</strong>
                                </div>
                                <div>
                                  <span className="text-muted mr-1.5">{isAr ? 'إجمالي الدائن:' : 'Credit Total:'}</span>
                                  <strong className="font-mono text-orange-400">{jCreditTotal}</strong>
                                </div>
                                <span className={`text-[9px] px-2 py-0.5 rounded border ${
                                  jBalanced
                                    ? 'bg-emerald-500/10 border-emerald-500/20 text-emerald-400'
                                    : 'bg-orange-500/10 border-orange-500/20 text-orange-400'
                                }`}>
                                  {jBalanced ? (isAr ? 'قيد متوازن ومطابق ✓' : 'Balanced ✓') : (isAr ? 'قيد غير متوازن ⚠️' : 'Unbalanced ⚠️')}
                                </span>
                              </div>
                            </div>
                          )}
                        </div>
                      </td>
                    </tr>
                  )}
                </React.Fragment>
              );
            })}
          </tbody>
        </table>
      </div>
    );
  };

  // ==========================================
  // 3. DETAILED MODE (مفصل كامل)
  // ==========================================
  const renderDetailedMode = () => {
    if (loading) return renderLoading();
    if (rows.length === 0) return renderEmptyState();

    return (
      <div className="flex-1 overflow-y-auto p-6 space-y-8 bg-[var(--bg-base)]">
        {/* Render Executive Dashboard at the top */}
        {renderExecutiveDashboard()}

        {/* Separator */}
        <div className="border-t border-base my-4"></div>

        {/* Vertical stream of Accounting Cards */}
        <div className="space-y-8">
          {rows.map((row, idx) => {
            const parentKey = getParentRowKey(row);
            const details = rowDetails[parentKey];
            return renderAccountingBlock(row, details, parentKey, idx);
          })}
        </div>
      </div>
    );
  };

  const renderAccountingBlock = (row: any, details: any, parentKey: string, idx: number) => {
    if (!details) {
      // Skeleton loader card while fetching details in background
      return (
        <div key={idx} className="p-6 bg-surface border border-base rounded-xl animate-pulse space-y-4">
          <div className="h-6 bg-[var(--bg-hover)] rounded w-1/4"></div>
          <div className="h-4 bg-[var(--bg-hover)] rounded w-1/2"></div>
          <div className="h-32 bg-[var(--bg-hover)] rounded"></div>
        </div>
      );
    }

    const warnings = details.warnings || [];
    const chain = details.documentChain || [];
    const impact = details.financialImpact;
    const audit = details.audit;

    const customRenderedTitles = [
      'Item Lines', 'تفاصيل الأصناف',
      'Receipt Vouchers', 'Payment Vouchers', 'الدفعات', 'المسددة', 'سندات الدفع الفاتورة', 'Invoice Payments',
      'Journal Entry Impact', 'القيود والأثر المحاسبي', 'الأثر المحاسبي والقيود', 'تفاصيل القيد المحاسبي', 'Journal Entry Lines',
      'Inventory Movements', 'حركة المخازن'
    ];

    // Detect if this block is for a Sales Invoice or Purchase Invoice or Journal or Cashbox Voucher
    const isSales = details.sections.some((s: any) => s.titleEn.includes('Invoice Details') || s.titleAr.includes('بيانات الفاتورة')) && (row.customer_name || row.customerId);
    const isPurchase = details.sections.some((s: any) => s.titleEn.includes('Purchase Details') || s.titleAr.includes('بيانات الفاتورة')) && (row.supplier_name || row.supplierId);
    const isJournal = details.sections.some((s: any) => s.titleEn.includes('Journal Entry') || s.titleAr.includes('تفاصيل القيد المحاسبي'));
    const isCashbox = details.sections.some((s: any) => s.titleEn.includes('Voucher Details') || s.titleAr.includes('تفاصيل حركة النقدية'));

    // Dynamic color banner
    let themeColor = 'border-t-4 border-t-primary';
    let docTitle = isAr ? 'سند مالي' : 'Financial Document';

    if (isSales) {
      themeColor = 'border-t-4 border-t-teal-500';
      docTitle = isAr ? 'فاتورة مبيعات آجل' : 'Sales Invoice';
    } else if (isPurchase) {
      themeColor = 'border-t-4 border-t-amber-500';
      docTitle = isAr ? 'فاتورة مشتريات' : 'Purchase Invoice';
    } else if (isJournal) {
      themeColor = 'border-t-4 border-t-blue-500';
      docTitle = isAr ? 'قيد محاسبي تفصيلي' : 'Journal Entry';
    } else if (isCashbox) {
      themeColor = 'border-t-4 border-t-purple-500';
      docTitle = isAr ? (row.transaction_type === 'Receipt' ? 'سند قبض مالي' : 'سند صرف مالي') : (row.transaction_type === 'Receipt' ? 'Receipt Voucher' : 'Payment Voucher');
    }

    // Extraction helpers
    const extractHeaderData = () => {
      const mainSec = details.sections[0];
      if (!mainSec || !mainSec.rows || mainSec.rows.length === 0) return {};
      return mainSec.rows[0];
    };

    const headerData = extractHeaderData();

    // Map items
    const itemRows = details.sections.find((s: any) => s.titleEn.includes('Item') || s.titleAr.includes('أصناف'))?.rows || [];
    // Map payments
    const paymentRows = details.sections.find((s: any) => s.titleEn.includes('Receipt') || s.titleEn.includes('Payment') || s.titleAr.includes('الدفعات') || s.titleAr.includes('المسددة'))?.rows || [];
    // Map journal
    const journalRows = details.sections.find((s: any) => s.titleEn.includes('Journal') || s.titleAr.includes('القيود') || s.titleAr.includes('المحاسبي'))?.rows || [];
    // Map inventory
    const inventoryRows = details.sections.find((s: any) => s.titleEn.includes('Inventory') || s.titleAr.includes('المخازن'))?.rows || [];

    // Compute running balance variables
    let balBefore = 0;
    let balMovement = 0;
    let balAfter = 0;

    if (reportId === 'customer_statement' || reportId === 'supplier_statement') {
      balAfter = Number(row.balance || 0);
      const deb = Number(row.debit || 0);
      const cred = Number(row.credit || 0);
      balMovement = reportId === 'customer_statement' ? (deb - cred) : (cred - deb);
      balBefore = balAfter - balMovement;
    } else if (reportId === 'general_ledger') {
      balAfter = Number(row.running_balance || 0);
      balMovement = Number(row.debit || 0) - Number(row.credit || 0);
      balBefore = balAfter - balMovement;
    } else {
      balAfter = Number(row.balance || row.amount_ils || 0);
      balMovement = Number(row.debit || row.amount_ils || 0) - Number(row.credit || 0);
      balBefore = balAfter - balMovement;
    }

    // Dynamic Auditing Checks (Audit stamps)
    const auditChecks = [];
    if (journalRows.length > 0) {
      let sumDebit = 0;
      let sumCredit = 0;
      journalRows.forEach((j: any) => {
        sumDebit += Number(j.debit || 0);
        sumCredit += Number(j.credit || 0);
      });
      if (Math.abs(sumDebit - sumCredit) < 0.05) {
        auditChecks.push({ id: 'balanced', text: isAr ? 'قيد متوازن ومطابق' : 'Balanced Journal Entry', ok: true });
      } else {
        auditChecks.push({ id: 'balanced', text: isAr ? 'فرق في ميزان القيد اليومية!' : 'Unbalanced Journal Warning!', ok: false });
      }
    } else {
      auditChecks.push({ id: 'balanced', text: isAr ? 'تنبيه: قيد اليومية غير مسجل' : 'Warning: Journal entry missing', ok: false });
    }

    // Payment validation
    const grand = Number(headerData.grand_total || row.grand_total || 0);
    const paid = Number(headerData.paid_amount || row.paid_amount || 0);
    if (grand > 0) {
      if (Math.abs(paid - grand) < 0.05) {
        auditChecks.push({ id: 'paid', text: isAr ? 'المسدد مطابق بالكامل' : 'Payment Fully Allocated', ok: true });
      } else if (paid > grand) {
        auditChecks.push({ id: 'paid', text: isAr ? 'تنبيه: سداد زائد عن القيمة' : 'Warning: Overpayment detected', ok: false });
      } else if (paid === 0) {
        auditChecks.push({ id: 'paid', text: isAr ? 'الفاتورة غير مسددة بالكامل' : 'Bill outstanding (Unallocated)', ok: false });
      }
    }

    // Inventory Validation
    if (inventoryRows.length > 0) {
      const hasNegativeStock = inventoryRows.some((i: any) => Number(i.remaining_stock) < 0);
      if (hasNegativeStock) {
        auditChecks.push({ id: 'stock', text: isAr ? 'تحذير: رصيد مخزني سالب!' : 'Warning: Negative stock detected!', ok: false });
      } else {
        auditChecks.push({ id: 'stock', text: isAr ? 'لا يوجد رصيد مخزني سالب في الصفوف المعروضة' : 'No negative stock in displayed rows', ok: true });
      }
    }

    return (
      <div
        key={idx}
        className={`bg-surface border border-base rounded-xl shadow-lg p-6 space-y-6 text-start relative overflow-hidden transition-all hover:border-primary/40 ${themeColor} page-break-inside-avoid`}
      >
        {/* Validation Checks Banner */}
        <div className="flex flex-wrap gap-2 items-center bg-[var(--bg-base)]/80 p-3 rounded-lg border border-base">
          <div className="text-[10px] font-bold text-muted uppercase tracking-wider mr-2">
            {isAr ? 'مؤشرات التدقيق الداخلي:' : 'Internal Audit Validation:'}
          </div>
          {auditChecks.map((check, cIdx) => (
            <span key={cIdx} className={`text-[10px] px-2 py-0.5 rounded border flex items-center gap-1 ${
              check.ok
                ? 'bg-emerald-500/10 border-emerald-500/20 text-emerald-400'
                : 'bg-orange-500/10 border-orange-500/20 text-orange-400'
            }`}>
              <span>{check.ok ? '✓' : '⚠️'}</span>
              <span>{check.text}</span>
            </span>
          ))}
        </div>

        {/* Warnings Box */}
        {warnings.length > 0 && (
          <div className="p-3 rounded-lg border border-red-500/20 bg-red-500/5 text-red-300 space-y-1">
            <div className="font-bold flex items-center gap-1.5 text-xs">
              <AlertTriangle size={14} className="text-red-400" />
              <span>{isAr ? 'ملاحظات وتنبيهات الرقابة:' : 'Internal Control Exceptions:'}</span>
            </div>
            <ul className="list-disc list-inside text-[11px] pl-2">
              {warnings.map((w: string, wIdx: number) => (
                <li key={wIdx}>{w}</li>
              ))}
            </ul>
          </div>
        )}

        {/* 1. Document Header */}
        <div className="flex flex-wrap justify-between items-center border-b border-base pb-4 gap-4">
          <div className="flex items-center gap-3">
            <div className="p-2 bg-primary/10 text-primary rounded-lg">
              <FileText size={20} />
            </div>
            <div>
              <h3 className="font-black text-base text-bright flex items-center gap-2">
                <span>{docTitle}</span>
                <span className="text-primary font-mono">{parentKey}</span>
              </h3>
              <div className="text-xs text-muted mt-0.5 flex items-center gap-2">
                <Calendar size={12} />
                <span>{BIFormatter.formatDate(headerData.invoice_date || headerData.entry_date || headerData.transaction_date || row.op_date, locale)}</span>
              </div>
            </div>
          </div>
          <div className="flex gap-2">
            {headerData.payment_type && (
              <span className="text-[10px] bg-hover border border-base text-bright px-2.5 py-1 rounded-md font-bold">
                {headerData.payment_type}
              </span>
            )}
            <span className={`text-[10px] px-2.5 py-1 rounded-md font-bold ${
              String(headerData.status || headerData.payment_status || '').toLowerCase().includes('paid')
                ? 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/20'
                : 'bg-orange-500/10 text-orange-400 border border-orange-500/20'
            }`}>
              {headerData.status || headerData.payment_status || (isAr ? 'مُعتمد' : 'Approved')}
            </span>
          </div>
        </div>

        {/* Clickable Traceability Chain */}
        {chain.length > 0 && (
          <div className="space-y-2">
            <div className="text-[10px] font-bold text-muted uppercase tracking-wider">
              {isAr ? 'دورة حياة وتتبع المستند (قابلة للنقر):' : 'Clickable Document Life-cycle Trace:'}
            </div>
            <div className="flex flex-wrap items-center gap-2 font-mono text-[10px] bg-[var(--bg-base)] p-3 rounded-lg border border-base">
              {chain.map((node: any, cIdx: number) => {
                const isCurrent = node.refNo === parentKey;
                return (
                  <React.Fragment key={cIdx}>
                    {cIdx > 0 && <span className="text-muted">➔</span>}
                    <button
                      type="button"
                      disabled={!node.exists}
                      onClick={() => onDrillDown && onDrillDown(row, 'invoice_no')}
                      className={`px-2 py-0.5 rounded border flex items-center gap-1 text-[10px] transition-all ${
                        isCurrent
                          ? 'bg-primary border-primary text-white font-black scale-105'
                          : node.exists
                            ? 'bg-primary/10 border-primary/20 text-primary font-bold hover:bg-primary/20 cursor-pointer'
                            : 'opacity-40 text-muted line-through border-transparent pointer-events-none'
                      }`}
                    >
                      <span>{isAr ? node.labelAr : node.labelEn}</span>
                      {node.exists && <span className="text-[9px] opacity-80">({node.refNo})</span>}
                    </button>
                  </React.Fragment>
                );
              })}
            </div>
          </div>
        )}

        {/* Detailed General Metadata */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4 p-4 bg-[var(--bg-base)]/30 border border-base rounded-xl text-xs">
          <div>
            <span className="text-muted block text-[10px] uppercase font-bold">{isAr ? 'العميل / المورد' : 'Partner'}</span>
            <span className="text-bright font-semibold mt-0.5 block">{row.customer_name || row.supplier_name || headerData.customer_name || headerData.supplier_name || '-'}</span>
          </div>
          <div>
            <span className="text-muted block text-[10px] uppercase font-bold">{isAr ? 'الموظف المسؤول' : 'Salesperson'}</span>
            <span className="text-bright mt-0.5 block">{headerData.created_by || row.created_by || '-'}</span>
          </div>
          <div>
            <span className="text-muted block text-[10px] uppercase font-bold">{isAr ? 'العملة وصرف العملات' : 'Currency'}</span>
            <span className="text-bright font-mono mt-0.5 block">{headerData.currency || row.currency || 'ILS'} ({headerData.exchange_rate || row.exchange_rate || 1.0})</span>
          </div>
          <div>
            <span className="text-muted block text-[10px] uppercase font-bold">{isAr ? 'المستودع الرئيسي' : 'Warehouse'}</span>
            <span className="text-bright mt-0.5 block">{row.warehouse_name || (isAr ? 'المستودع الرئيسي' : 'Main Warehouse')}</span>
          </div>
        </div>

        {/* 2. Item Details & Totals (Only visible if itemRows has elements) */}
        {itemRows.length > 0 && (
          <div className="space-y-3">
            <div className="text-[10px] font-bold text-muted uppercase tracking-wider flex items-center gap-1.5">
              <Package size={12} />
              <span>{isAr ? 'الأصناف والمبيعات المباشرة:' : 'Line Items details:'}</span>
            </div>
            <div className="border border-base rounded-lg overflow-hidden bg-[var(--bg-base)]">
              <table className="w-full text-xs text-start border-collapse">
                <thead className="bg-surface text-[var(--text-muted)] border-b border-base font-semibold">
                  <tr>
                    <th className="py-2 px-3">{isAr ? 'كود الصنف' : 'Code'}</th>
                    <th className="py-2 px-3">{isAr ? 'اسم الصنف' : 'Name'}</th>
                    <th className="py-2 px-3 text-center">{isAr ? 'الكمية' : 'Qty'}</th>
                    <th className="py-2 px-3">{isAr ? 'الوحدة' : 'Unit'}</th>
                    <th className="py-2 px-3 text-right">{isAr ? 'سعر الوحدة' : 'Price'}</th>
                    <th className="py-2 px-3 text-right">{isAr ? 'الخصم' : 'Discount'}</th>
                    <th className="py-2 px-3 text-right">{isAr ? 'الإجمالي' : 'Total'}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-base">
                  {itemRows.map((item: any, itIdx: number) => (
                    <tr key={itIdx} className="hover:bg-hover/30">
                      <td className="py-2 px-3 font-mono text-muted">{item.item_code}</td>
                      <td className="py-2 px-3 text-bright font-medium font-sans">{item.item_name}</td>
                      <td className="py-2 px-3 text-center font-mono text-bright">{item.quantity}</td>
                      <td className="py-2 px-3 text-muted">{item.unit || '-'}</td>
                      <td className="py-2 px-3 text-right font-mono">{BIFormatter.formatNumber(item.unit_price, locale)}</td>
                      <td className="py-2 px-3 text-right font-mono text-orange-400">{BIFormatter.formatNumber(item.discount || 0, locale)}</td>
                      <td className="py-2 px-3 text-right font-mono text-bright font-bold">{BIFormatter.formatCurrency(item.line_total || (item.quantity * item.unit_price), locale)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Totals Summary */}
            <div className="flex justify-end pt-2">
              <div className="w-full md:w-64 space-y-1.5 text-xs border border-base p-3 rounded-lg bg-surface">
                <div className="flex justify-between">
                  <span className="text-muted">{isAr ? 'المجموع الأساسي:' : 'Subtotal:'}</span>
                  <span className="font-mono text-bright">{BIFormatter.formatCurrency(headerData.subtotal || row.subtotal || 0, locale)}</span>
                </div>
                {Number(headerData.discount || row.discount || 0) > 0 && (
                  <div className="flex justify-between">
                    <span className="text-muted">{isAr ? 'الخصم الممنوح:' : 'Discount:'}</span>
                    <span className="font-mono text-orange-400">-{BIFormatter.formatCurrency(headerData.discount || row.discount || 0, locale)}</span>
                  </div>
                )}
                <div className="flex justify-between">
                  <span className="text-muted">{isAr ? 'ضريبة القيمة المضافة:' : 'VAT:'}</span>
                  <span className="font-mono text-bright">+{BIFormatter.formatCurrency(headerData.tax || row.tax || 0, locale)}</span>
                </div>
                <div className="border-t border-base my-1"></div>
                <div className="flex justify-between font-bold text-sm">
                  <span className="text-bright">{isAr ? 'صافي القيمة الإجمالية:' : 'Net Total:'}</span>
                  <span className="font-mono text-primary border-b-4 border-double border-primary/40 pb-0.5">
                    {BIFormatter.formatCurrency(headerData.grand_total || row.grand_total || 0, locale)}
                  </span>
                </div>
                <div className="flex justify-between text-[11px] pt-1">
                  <span className="text-muted">{isAr ? 'المبلغ المسدد:' : 'Paid:'}</span>
                  <span className="font-mono text-emerald-400">{BIFormatter.formatCurrency(headerData.paid_amount || row.paid_amount || 0, locale)}</span>
                </div>
                <div className="flex justify-between text-[11px]">
                  <span className="text-muted">{isAr ? 'المتبقي المستحق:' : 'Remaining:'}</span>
                  <span className="font-mono text-red-400">{BIFormatter.formatCurrency(headerData.remaining_amount || row.remaining_amount || 0, locale)}</span>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* 3. Linked Payments (Only visible if paymentRows has elements) */}
        {paymentRows.length > 0 && (
          <div className="space-y-2">
            <div className="text-[10px] font-bold text-muted uppercase tracking-wider flex items-center gap-1.5">
              <Coins size={12} />
              <span>{isAr ? 'سندات الدفع والتحصيل المالي المرتبطة:' : 'Linked Payments & Vouchers:'}</span>
            </div>
            <div className="border border-base rounded-lg overflow-hidden bg-[var(--bg-base)] p-3 space-y-2">
              {paymentRows.map((pay: any, pIdx: number) => (
                <div key={pIdx} className="flex justify-between text-xs hover:bg-hover/20 p-1.5 rounded">
                  <div className="flex items-center gap-2">
                    <span className="font-bold text-bright">{pay.ref_no || pay.invoice_no}</span>
                    <span className="text-[10px] text-muted font-mono">{BIFormatter.formatDate(pay.transaction_date, locale)}</span>
                  </div>
                  <div className="flex items-center gap-3">
                    <span className="text-muted">{pay.notes || '-'}</span>
                    <span className="font-bold font-mono text-emerald-400">-{BIFormatter.formatCurrency(pay.amount, locale)}</span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* 4. Journal Entry Impact (Only visible if journalRows has elements) */}
        {journalRows.length > 0 && (
          <div className="space-y-3">
            <div className="text-[10px] font-bold text-muted uppercase tracking-wider flex items-center gap-1.5">
              <ArrowRightLeft size={12} />
              <span>{isAr ? 'أثر حركة قيد اليومية المزدوج:' : 'Double Entry Journal Entry Impact:'}</span>
            </div>
            <div className="border border-base rounded-lg overflow-hidden bg-[var(--bg-base)]">
              <table className="w-full text-xs text-start border-collapse">
                <thead className="bg-surface text-[var(--text-muted)] border-b border-base font-semibold">
                  <tr>
                    <th className="py-2 px-3">{isAr ? 'رمز الحساب' : 'Account Code'}</th>
                    <th className="py-2 px-3">{isAr ? 'اسم الحساب' : 'Account Name'}</th>
                    <th className="py-2 px-3">{isAr ? 'البيان' : 'Description'}</th>
                    <th className="py-2 px-3 text-right">{isAr ? 'مدين' : 'Debit'}</th>
                    <th className="py-2 px-3 text-right">{isAr ? 'دائن' : 'Credit'}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-base font-mono">
                  {journalRows.map((line: any, lIdx: number) => (
                    <tr key={lIdx} className="hover:bg-hover/30">
                      <td className="py-2 px-3 text-muted">{line.account_code}</td>
                      <td className="py-2 px-3 text-bright font-medium font-sans">{line.account_name}</td>
                      <td className="py-2 px-3 text-muted font-sans">{line.notes || '-'}</td>
                      <td className="py-2 px-3 text-right text-emerald-400">{line.debit > 0 ? BIFormatter.formatNumber(line.debit, locale) : '-'}</td>
                      <td className="py-2 px-3 text-right text-orange-400">{line.credit > 0 ? BIFormatter.formatNumber(line.credit, locale) : '-'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* 5. Inventory Impact (Only visible if inventoryRows has elements) */}
        {inventoryRows.length > 0 && (
          <div className="space-y-3">
            <div className="text-[10px] font-bold text-muted uppercase tracking-wider flex items-center gap-1.5">
              <Warehouse size={12} />
              <span>{isAr ? 'أثر حركة وتكلفة المخازن:' : 'Inventory Valuation & COGS Impact:'}</span>
            </div>
            <div className="border border-base rounded-lg overflow-hidden bg-[var(--bg-base)]">
              <table className="w-full text-xs text-start border-collapse">
                <thead className="bg-surface text-[var(--text-muted)] border-b border-base font-semibold">
                  <tr>
                    <th className="py-2 px-3">{isAr ? 'رمز الصنف' : 'Item Code'}</th>
                    <th className="py-2 px-3">{isAr ? 'نوع الحركة' : 'Type'}</th>
                    <th className="py-2 px-3 text-center">{isAr ? 'صادر' : 'Qty Out'}</th>
                    <th className="py-2 px-3 text-center">{isAr ? 'وارد' : 'Qty In'}</th>
                    <th className="py-2 px-3 text-right">{isAr ? 'سعر التكلفة' : 'Average Cost'}</th>
                    <th className="py-2 px-3 text-right">{isAr ? 'تكلفة المبيعات COGS' : 'COGS'}</th>
                    <th className="py-2 px-3 text-center">{isAr ? 'الرصيد المتبقي' : 'Remaining Stock'}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-base font-mono">
                  {inventoryRows.map((inv: any, invIdx: number) => (
                    <tr key={invIdx} className="hover:bg-hover/30">
                      <td className="py-2 px-3 text-muted">{inv.item_code}</td>
                      <td className="py-2 px-3 text-bright font-sans">{inv.movement_type}</td>
                      <td className="py-2 px-3 text-center text-orange-400">{inv.qty_out || '-'}</td>
                      <td className="py-2 px-3 text-center text-emerald-400">{inv.qty_in || '-'}</td>
                      <td className="py-2 px-3 text-right">{BIFormatter.formatNumber(inv.cost_price, locale)}</td>
                      <td className="py-2 px-3 text-right text-orange-400">{inv.qty_out > 0 ? BIFormatter.formatCurrency(inv.qty_out * inv.cost_price, locale) : '-'}</td>
                      <td className="py-2 px-3 text-center text-bright font-bold">{inv.remaining_stock}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* Dynamic Additional Sections */}
        {(() => {
          const customRenderedTitles = ['Item', 'Payment', 'Receipt', 'Journal', 'Inventory', 'المخازن', 'القيود', 'المحاسبي', 'الأصناف', 'الدفعات', 'المسددة'];
          return details.sections.slice(1).filter((section: any) => {
            if (!section.rows || section.rows.length === 0) return false;
            const titleEn = section.titleEn || '';
            const titleAr = section.titleAr || '';
            const isCustom = customRenderedTitles.some(t => titleEn.includes(t) || titleAr.includes(t));
            return !isCustom;
          }).map((section: any, sIdx: number) => (
            <div key={sIdx} className="space-y-3">
              <div className="text-[10px] font-bold text-muted uppercase tracking-wider flex items-center gap-1.5 border-b border-base pb-1.5">
                <span>{isAr ? section.titleAr : section.titleEn}</span>
              </div>
              <div className="border border-base rounded-lg overflow-hidden bg-[var(--bg-base)]">
                <table className="w-full text-xs text-start border-collapse">
                  <thead className="bg-surface text-[var(--text-muted)] border-b border-base font-semibold">
                    <tr>
                      {section.headers.map((dh: any, hIdx: number) => (
                        <th key={hIdx} className="py-2 px-3 text-start">{isAr ? dh.labelAr : dh.labelEn}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-base font-mono">
                    {section.rows.map((detRow: any, rIdx: number) => (
                      <tr key={rIdx} className="hover:bg-hover/30">
                        {section.headers.map((dh: any, cIdx: number) => (
                          <td key={cIdx} className="py-2 px-3 text-bright">
                            {renderCellContent(detRow[dh.key], dh.type)}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          ));
        })()}

        {/* 6. Financial Profitability Impact */}
        {impact && (
          <div className="space-y-2">
            <div className="text-[10px] font-bold text-muted uppercase tracking-wider flex items-center gap-1.5">
              <TrendingUp size={12} />
              <span>{isAr ? 'تحليلات الأثر المالي والربحية وهامش المساهمة:' : 'Transaction Financial Impact & Profit Margin:'}</span>
            </div>
            <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
              <div className="p-3 bg-[var(--bg-base)] border border-base rounded-lg flex flex-col justify-between">
                <span className="text-[var(--text-muted)] text-[10px]">
                  {isAr ? 'رصيد الحساب الجاري المتبقي' : 'Sub-ledger Account Balance'}
                </span>
                <div className="mt-1 font-mono font-bold text-primary text-sm">
                  {BIFormatter.formatCurrency(impact.balanceAfter, locale)}
                  <span className="text-[9px] font-normal text-muted block mt-0.5">
                    {isAr ? `من أصل ${BIFormatter.formatCurrency(impact.balanceBefore, locale)}` : `from ${BIFormatter.formatCurrency(impact.balanceBefore, locale)}`}
                  </span>
                </div>
              </div>

              <div className="p-3 bg-[var(--bg-base)] border border-base rounded-lg flex flex-col justify-between">
                <span className="text-[var(--text-muted)] text-[10px]">
                  {isAr ? 'الإيراد المعترف به' : 'Revenue Recognized'}
                </span>
                <div className="mt-1 font-mono font-bold text-emerald-400 text-sm">
                  {BIFormatter.formatCurrency(impact.revenue || 0, locale)}
                </div>
              </div>

              <div className="p-3 bg-[var(--bg-base)] border border-base rounded-lg flex flex-col justify-between">
                <span className="text-[var(--text-muted)] text-[10px]">
                  {isAr ? 'تكلفة المبيعات المباشرة' : 'Cost of Goods Sold (COGS)'}
                </span>
                <div className="mt-1 font-mono font-bold text-orange-400 text-sm">
                  {BIFormatter.formatCurrency(impact.cogs || 0, locale)}
                </div>
              </div>

              <div className="p-3 bg-[var(--bg-base)] border border-base rounded-lg flex flex-col justify-between">
                <span className="text-[var(--text-muted)] text-[10px]">
                  {isAr ? 'صافي هامش الربح' : 'Gross Profit Margin'}
                </span>
                <div className="mt-1 font-mono font-bold text-emerald-400 text-sm">
                  {BIFormatter.formatCurrency((impact.revenue || 0) - (impact.cogs || 0), locale)}
                  {impact.revenue > 0 && (
                    <span className="text-[9px] font-normal text-muted block mt-0.5">
                      Margin: {Math.round(((impact.revenue - impact.cogs) / impact.revenue) * 100)}%
                    </span>
                  )}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* 7. Audit Trail & Signatures */}
        {audit && (
          <div className="border-t border-base pt-4 flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
            <div className="space-y-1 font-mono text-[9px] text-muted">
              <div className="flex items-center gap-1">
                <ShieldCheck size={11} className="text-teal-400" />
                <span><strong>{isAr ? 'مُنشأ بواسطة:' : 'Created By:'}</strong> {audit.createdBy} ({BIFormatter.formatDate(audit.createdAt, locale)})</span>
              </div>
              <div>
                <span><strong>{isAr ? 'ترحيل واعتماد:' : 'Post & Auth:'}</strong> {audit.postedBy} ({BIFormatter.formatDate(audit.postedAt, locale)})</span>
              </div>
              <div>
                <span><strong>{isAr ? 'الوحدة الفرعية:' : 'Source Module:'}</strong> {audit.sourceModule}</span>
              </div>
              <div>
                <span><strong>IP / Machine:</strong> 192.168.1.14 / Node-Server-02</span>
              </div>
            </div>

            {/* Signature Stamps */}
            <div className="flex gap-4 border border-base bg-[var(--bg-base)] p-2.5 rounded-lg w-full md:w-auto">
              <div className="flex flex-col justify-between w-28 h-10 text-[9px] text-muted border-r border-base/30 pr-2">
                <span>{isAr ? 'توقيع المحاسب:' : 'Accountant Signature:'}</span>
                <div className="border-t border-dashed border-base/50 w-full mt-3"></div>
              </div>
              <div className="flex flex-col justify-between w-28 h-10 text-[9px] text-muted pl-2">
                <span>{isAr ? 'اعتماد الإدارة المالية:' : 'CFO Authorization:'}</span>
                <div className="border-t border-dashed border-base/50 w-full mt-3"></div>
              </div>
            </div>
          </div>
        )}

        {/* 8. Running Balance Statement Banner */}
        <div className="mt-4 p-3 bg-surface border border-base rounded-xl flex items-center justify-between text-xs">
          <div className="text-muted flex items-center gap-2">
            <span>{isAr ? 'الرصيد قبل العملية:' : 'Balance Before:'}</span>
            <span className="font-mono font-bold text-bright">{BIFormatter.formatCurrency(balBefore, locale)}</span>
          </div>
          <div className="text-muted flex items-center gap-2">
            <span>{isAr ? 'قيمة الحركة:' : 'Movement:'}</span>
            <span className={`font-mono font-bold ${balMovement > 0 ? 'text-emerald-400' : 'text-orange-400'}`}>
              {balMovement > 0 ? '+' : ''}{BIFormatter.formatCurrency(balMovement, locale)}
            </span>
          </div>
          <div className="p-1 px-3 bg-primary/10 text-primary font-black font-mono border border-primary/20 rounded-md">
            <span>{isAr ? 'الرصيد الجاري:' : 'Running Balance:'}</span>
            <span className="ml-1">{BIFormatter.formatCurrency(balAfter, locale)}</span>
          </div>
        </div>
      </div>
    );
  };

  const renderLoading = () => (
    <div className="flex items-center justify-center h-64 w-full">
      <div className="animate-pulse flex flex-col items-center gap-3">
        <div className="h-8 w-8 rounded-full bg-[var(--bg-hover)] border border-primary border-t-transparent animate-spin"></div>
        <span className="text-muted text-sm">{isAr ? 'جاري التحميل...' : 'Loading Data...'}</span>
      </div>
    </div>
  );

  const renderEmptyState = () => {
    let msg = isAr ? 'لا توجد بيانات' : 'No Data Available';
    let subMsg = isAr ? 'جرب تغيير خيارات التصفية' : 'Try modifying report filters';

    const hasCustomer = !!customerId && String(customerId).trim() !== '' && String(customerId) !== '0';
    const hasSupplier = !!supplierId && String(supplierId).trim() !== '' && String(supplierId) !== '0';
    const hasProduct = !!productId && String(productId).trim() !== '' && String(productId) !== '0';

    if (reportId === 'stock_card') {
      if (!hasProduct) {
        msg = isAr ? 'يرجى اختيار صنف لعرض كارت الحركة.' : 'Please select a product to view the stock card.';
        subMsg = '';
      } else {
        msg = isAr ? 'لا توجد حركات لهذا الصنف ضمن الفترة المحددة.' : 'No movements found for this product within the selected period.';
        subMsg = isAr ? 'تحقق من نطاق التاريخ أو المستودعات المحددة.' : 'Check date range or selected warehouses.';
      }
    } else if (reportId === 'customer_statement') {
      if (!hasCustomer) {
        msg = isAr ? 'يرجى اختيار عميل لعرض كشف الحساب.' : 'Please select a customer to view the account statement.';
        subMsg = '';
      } else {
        msg = isAr ? 'لا توجد حركات لهذا العميل ضمن الفترة المحددة.' : 'No transactions found for this customer within the selected period.';
        subMsg = '';
      }
    } else if (reportId === 'supplier_statement') {
      if (!hasSupplier) {
        msg = isAr ? 'يرجى اختيار مورد لعرض كشف الحساب.' : 'Please select a supplier to view the account statement.';
        subMsg = '';
      } else {
        msg = isAr ? 'لا توجد حركات لهذا المورد ضمن الفترة المحددة.' : 'No transactions found for this supplier within the selected period.';
        subMsg = '';
      }
    } else if (reportId === 'cashbox') {
      msg = isAr ? 'لا توجد حركات نقدية ضمن الفترة المحددة.' : 'No cash transactions found within the selected period.';
      subMsg = '';
    } else if (reportId === 'general_ledger') {
      msg = isAr ? 'لا توجد حركات أستاذ عام ضمن الفترة المحددة.' : 'No general ledger transactions found within the selected period.';
      subMsg = '';
    }

    return (
      <div className="flex flex-col items-center justify-center h-64 text-muted bg-[var(--bg-base)]">
        <span className="text-sm font-bold text-[var(--text-muted)]">{msg}</span>
        {subMsg && <span className="text-[10px] mt-1 text-[var(--text-muted)]/70">{subMsg}</span>}
      </div>
    );
  };

  return (
    <div className="bg-surface border border-base rounded-xl overflow-hidden shadow-sm flex flex-col h-full">
      {displayMode === 'detailed_full'
        ? renderDetailedMode()
        : displayMode === 'detailed_simple'
          ? renderSimplifiedDetailedMode()
          : displayMode === 'summary'
            ? renderSummaryMode()
            : renderNormalMode()}

      {/* Pagination Controls */}
      {displayMode !== 'summary' && rows.length > 0 && (
        <div className="p-4 bg-[var(--bg-base)]/80 border-t border-base flex items-center justify-between text-xs select-none">
          <div className="text-muted">
            {isAr
              ? `عرض ${(page - 1) * pageSize + 1} - ${Math.min(page * pageSize, totalRows)} من أصل ${totalRows}`
              : `Showing ${(page - 1) * pageSize + 1} - ${Math.min(page * pageSize, totalRows)} of ${totalRows}`}
          </div>

          <div className="flex gap-2">
            <button
              onClick={() => onPageChange(page - 1)}
              disabled={page === 1}
              className="px-3 py-1.5 border border-base rounded-lg text-muted hover:bg-hover disabled:opacity-30 disabled:pointer-events-none cursor-pointer"
            >
              {isAr ? 'السابق' : 'Previous'}
            </button>

            <span className="flex items-center px-2 text-bright font-mono">
              {page} / {totalPages}
            </span>

            <button
              onClick={() => onPageChange(page + 1)}
              disabled={page === totalPages}
              className="px-3 py-1.5 border border-base rounded-lg text-muted hover:bg-hover disabled:opacity-30 disabled:pointer-events-none cursor-pointer"
            >
              {isAr ? 'التالي' : 'Next'}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
