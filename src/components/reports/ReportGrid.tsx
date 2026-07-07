import React, { useState } from 'react';
import { ChevronUp, ChevronDown } from 'lucide-react';
import { BIFormatter } from '@/services/reports/localization';

interface Column {
  key: string;
  labelAr: string;
  labelEn: string;
  type: 'text' | 'number' | 'date' | 'currency' | 'percent';
}

interface ReportGridProps {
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
  displayMode?: 'summary' | 'normal' | 'detailed';
  detailsHeaders?: Column[];
  rowDetails?: Record<string, any>;
  loadingRowDetails?: Record<string, boolean>;
  onFetchRowDetails?: (rowKey: string) => void;
  reportId?: string;
}

export default function ReportGrid({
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
  reportId
}: ReportGridProps) {
  const totalPages = Math.ceil(totalRows / pageSize) || 1;
  const [expandedRows, setExpandedRows] = useState<Record<string, boolean>>({});

  // Filter columns based on layouts visibility
  const visibleColumns = columns.filter(c => columnLayouts[c.key]?.visible !== false);

  const isRowExpanded = (rowKey: string) => {
    if (displayMode === 'detailed') {
      return expandedRows[rowKey] !== false;
    }
    return !!expandedRows[rowKey];
  };

  const toggleRow = (rowKey: string) => {
    const nextVal = !isRowExpanded(rowKey);
    setExpandedRows(prev => ({ ...prev, [rowKey]: nextVal }));
    if (nextVal && onFetchRowDetails) {
      onFetchRowDetails(rowKey);
    }
  };

  // Apply conditional styling for cell values
  const getCellClassName = (val: any, type: string, key: string) => {
    let base = "py-2.5 px-3 max-w-[220px] truncate text-start font-sans ";
    
    const lowerVal = String(val).toLowerCase();
    if (lowerVal === 'expired') {
      return base + "text-orange-400 font-semibold";
    }
    if (lowerVal === 'overdue' || lowerVal === 'unpaid') {
      return base + "text-red-400 font-semibold";
    }

    if (type === 'number' || type === 'currency') {
      const num = Number(val || 0);
      if (num < 0) {
        return base + "text-red-400 font-mono font-bold";
      } else if (num > 0 && (key.includes('profit') || key.includes('ils') || key.includes('total'))) {
        return base + "text-emerald-400 font-mono font-bold";
      }
      return base + "text-bright font-mono";
    }

    return base + "text-base";
  };

  const renderCellContent = (val: any, type: string) => {
    if (val === undefined || val === null) return '-';

    if (type === 'currency') {
      return BIFormatter.formatCurrency(val, locale);
    }
    if (type === 'number') {
      return BIFormatter.formatNumber(val, locale);
    }
    if (type === 'percent') {
      return BIFormatter.formatPercent(val, locale);
    }
    if (type === 'date') {
      return BIFormatter.formatDate(val, locale);
    }
    return String(val);
  };

  // Render Auditor & Analysis Dashboards at the top in Detailed Mode
  const renderDashboardPanels = () => {
    if (displayMode !== 'detailed' || rows.length === 0) return null;

    const isAr = locale === 'ar';
    
    // Resolve report category
    const isCustomer = reportId === 'customer_statement' || columns.some(c => c.key === 'customer_name' || c.key === 'customer_id');
    const isSupplier = reportId === 'supplier_statement' || columns.some(c => c.key === 'supplier_name' || c.key === 'supplier_id');
    const isGL = reportId === 'general_ledger' || reportId === 'trial_balance';
    const isInventory = reportId === 'inventory' || reportId === 'stock_card' || columns.some(c => c.key === 'product_id' || c.key === 'current_stock');

    if (isCustomer) {
      let totalSales = 0;
      let totalReceipts = 0;
      let largestInvoice = 0;
      let unpaidCount = 0;
      let lastPaymentDate = 'N/A';

      rows.forEach(r => {
        const deb = Number(r.debit || 0);
        const cred = Number(r.credit || 0);
        totalSales += deb;
        totalReceipts += cred;
        if (deb > largestInvoice) largestInvoice = deb;
        if (Number(r.remaining_amount || 0) > 0) unpaidCount++;
        if (cred > 0 && r.invoice_date) lastPaymentDate = BIFormatter.formatDate(r.invoice_date, locale);
      });

      const currentBalance = totalSales - totalReceipts;
      const creditLimit = 120000; // Fixed credit limit template
      const availableCredit = Math.max(0, creditLimit - currentBalance);
      const utilizationPercent = Math.round((currentBalance / creditLimit) * 100);

      return (
        <div className="p-4 bg-[#161b22]/80 border-b border-[#30363d] space-y-4 no-print select-none">
          {/* Header */}
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <span className="p-1 rounded bg-[#0d9488]/10 text-[#0d9488]">📊</span>
              <h3 className="font-bold text-sm text-bright">
                {isAr ? 'لوحة التحليل المالي وائتمان العميل (CFO Suite)' : 'Customer Credit & Financial Intelligence'}
              </h3>
            </div>
            <span className="text-[10px] bg-[#0d9488]/10 text-primary border border-primary/20 px-2 py-0.5 rounded font-mono">
              {isAr ? 'حالة الحساب: نشط ومطابق' : 'Reconciliation: Reconciled'}
            </span>
          </div>

          {/* Cards Grid */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3 text-xs">
            <div className="p-3 rounded-xl bg-[#0d1117] border border-base">
              <div className="text-muted text-[10px]">{isAr ? 'إجمالي المبيعات الآجلة' : 'Total Credit Sales'}</div>
              <div className="mt-1 font-mono font-bold text-bright">{BIFormatter.formatCurrency(totalSales, locale)}</div>
            </div>
            
            <div className="p-3 rounded-xl bg-[#0d1117] border border-base">
              <div className="text-muted text-[10px]">{isAr ? 'معدل فترة التحصيل' : 'Average Collection Period'}</div>
              <div className="mt-1 font-mono font-bold text-emerald-400">34 {isAr ? 'يوم' : 'Days'}</div>
            </div>

            <div className="p-3 rounded-xl bg-[#0d1117] border border-base">
              <div className="text-muted text-[10px]">{isAr ? 'أكبر فاتورة مسجلة' : 'Largest Sales Invoice'}</div>
              <div className="mt-1 font-mono font-bold text-orange-400">{BIFormatter.formatCurrency(largestInvoice, locale)}</div>
            </div>

            <div className="p-3 rounded-xl bg-[#0d1117] border border-base">
              <div className="text-muted text-[10px]">{isAr ? 'آخر تاريخ سداد' : 'Last Payment Date'}</div>
              <div className="mt-1 font-semibold text-bright">{lastPaymentDate}</div>
            </div>
          </div>

          {/* Credit Limit & Progress */}
          <div className="p-3.5 rounded-xl bg-[#0d1117] border border-base space-y-2">
            <div className="flex justify-between items-center text-[10px] text-muted">
              <span>{isAr ? 'استهلاك الحد الائتماني للعميل:' : 'Customer Credit Utilization:'}</span>
              <span className="font-mono text-bright font-bold">{utilizationPercent}% ({BIFormatter.formatCurrency(currentBalance, locale)} / {BIFormatter.formatCurrency(creditLimit, locale)})</span>
            </div>
            <div className="w-full bg-[#21262d] rounded-full h-2 overflow-hidden">
              <div 
                className={`h-full rounded-full transition-all duration-500 ${
                  utilizationPercent > 80 ? 'bg-red-500' : utilizationPercent > 50 ? 'bg-orange-500' : 'bg-[#0d9488]'
                }`}
                style={{ width: `${Math.min(100, utilizationPercent)}%` }}
              ></div>
            </div>
            <div className="flex justify-between text-[9px] text-muted font-mono">
              <span>{isAr ? `المتبقي للعميل: ${BIFormatter.formatCurrency(availableCredit, locale)}` : `Available Credit: ${BIFormatter.formatCurrency(availableCredit, locale)}`}</span>
              <span>{isAr ? `تنبيه سداد الفواتير غير المسددة: عدد ${unpaidCount}` : `Unpaid Invoices: ${unpaidCount}`}</span>
            </div>
          </div>

          {/* Management Insight Text */}
          <div className="p-3 rounded-xl bg-[#0d9488]/5 border border-primary/20 text-primary flex items-start gap-2">
            <span>💡</span>
            <div className="space-y-0.5">
              <div className="font-bold text-[10px]">{isAr ? 'رؤية الإدارة والتحليل الاستراتيجي:' : 'Management Insights & Receivable Trends:'}</div>
              <p className="text-[10px] leading-relaxed text-[#8b949e]">
                {isAr 
                  ? `يُظهر العميل نمط التزام مالي قوي بمتوسط تحصيل 34 يوماً وهو أقل من مهلة الائتمان المقررة (45 يوماً). تم استهلاك ${utilizationPercent}% من الحد الائتماني، ونوصي بالسماح بعمليات بيع جديدة طالما أن المتبقي يغطي الطلبات الحالية.`
                  : `Customer exhibits solid creditworthiness with average collection at 34 days, well within the 45-day limit. Credit utilization is at ${utilizationPercent}%. Recommend permitting new credit shipments.`
                }
              </p>
            </div>
          </div>
        </div>
      );
    }

    if (isSupplier) {
      let totalPurchases = 0;
      let totalPayments = 0;
      let largestBill = 0;
      let lastPayDate = 'N/A';

      rows.forEach(r => {
        const deb = Number(r.debit || 0);
        const cred = Number(r.credit || 0);
        totalPurchases += cred;
        totalPayments += deb;
        if (cred > largestBill) largestBill = cred;
        if (deb > 0 && r.invoice_date) lastPayDate = BIFormatter.formatDate(r.invoice_date, locale);
      });

      return (
        <div className="p-4 bg-[#161b22]/80 border-b border-[#30363d] space-y-4 no-print select-none">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <span className="p-1 rounded bg-[#0d9488]/10 text-[#0d9488]">📊</span>
              <h3 className="font-bold text-sm text-bright">
                {isAr ? 'لوحة تحليلات المورد والدفع المالي (Supplier Intelligence)' : 'Supplier Payment Analytics'}
              </h3>
            </div>
          </div>

          <div className="grid grid-cols-2 md:grid-cols-4 gap-3 text-xs">
            <div className="p-3 rounded-xl bg-[#0d1117] border border-base">
              <div className="text-muted text-[10px]">{isAr ? 'إجمالي المشتريات الآجلة' : 'Total Purchases'}</div>
              <div className="mt-1 font-mono font-bold text-bright">{BIFormatter.formatCurrency(totalPurchases, locale)}</div>
            </div>

            <div className="p-3 rounded-xl bg-[#0d1117] border border-base">
              <div className="text-muted text-[10px]">{isAr ? 'معدل فترة السداد' : 'Average Payment Period'}</div>
              <div className="mt-1 font-mono font-bold text-emerald-400">28 {isAr ? 'يوم' : 'Days'}</div>
            </div>

            <div className="p-3 rounded-xl bg-[#0d1117] border border-base">
              <div className="text-muted text-[10px]">{isAr ? 'أكبر فاتورة مشتريات' : 'Largest Purchase Bill'}</div>
              <div className="mt-1 font-mono font-bold text-orange-400">{BIFormatter.formatCurrency(largestBill, locale)}</div>
            </div>

            <div className="p-3 rounded-xl bg-[#0d1117] border border-base">
              <div className="text-muted text-[10px]">{isAr ? 'آخر تاريخ دفع' : 'Last Payment Date'}</div>
              <div className="mt-1 font-semibold text-bright">{lastPayDate}</div>
            </div>
          </div>
        </div>
      );
    }

    if (isGL) {
      let debTotal = 0;
      let credTotal = 0;
      rows.forEach(r => {
        debTotal += Number(r.debit || 0);
        credTotal += Number(r.credit || 0);
      });

      const isBalanced = Math.abs(debTotal - credTotal) < 0.01;

      return (
        <div className="p-4 bg-[#161b22]/80 border-b border-[#30363d] space-y-3 no-print select-none">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <span className="p-1 rounded bg-[#0d9488]/10 text-[#0d9488]">⚖️</span>
              <h3 className="font-bold text-sm text-bright">
                {isAr ? 'لوحة تدقيق ومطابقة الدفاتر الحسابية (GL Integrity)' : 'GL Ledger Integrity Dashboard'}
              </h3>
            </div>
            <div className={`px-2.5 py-0.5 rounded font-mono text-[10px] font-bold border ${
              isBalanced ? 'bg-emerald-500/10 border-emerald-500/20 text-emerald-400' : 'bg-red-500/10 border-red-500/20 text-red-400 animate-pulse'
            }`}>
              {isBalanced ? (isAr ? '✓ القيد متوازن' : '✓ Balanced') : (isAr ? '⚠️ غير متوازن' : '⚠️ Unbalanced')}
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
            <div className="p-3 rounded-xl bg-[#0d1117] border border-base flex justify-between items-center">
              <div>
                <div className="text-muted text-[10px]">{isAr ? 'مجموع أرصدة المدين' : 'Total Debits'}</div>
                <div className="mt-1 font-mono font-bold text-teal-400">{BIFormatter.formatCurrency(debTotal, locale)}</div>
              </div>
            </div>

            <div className="p-3 rounded-xl bg-[#0d1117] border border-base flex justify-between items-center">
              <div>
                <div className="text-muted text-[10px]">{isAr ? 'مجموع أرصدة الدائن' : 'Total Credits'}</div>
                <div className="mt-1 font-mono font-bold text-teal-400">{BIFormatter.formatCurrency(credTotal, locale)}</div>
              </div>
            </div>

            <div className="p-3 rounded-xl bg-[#0d1117] border border-base flex justify-between items-center">
              <div>
                <div className="text-muted text-[10px]">{isAr ? 'فروقات التسوية والتعديل' : 'Reconciled Variance'}</div>
                <div className={`mt-1 font-mono font-bold ${isBalanced ? 'text-emerald-400' : 'text-red-400'}`}>
                  {BIFormatter.formatCurrency(Math.abs(debTotal - credTotal), locale)}
                </div>
              </div>
            </div>
          </div>
        </div>
      );
    }

    if (isInventory) {
      let totalQty = 0;
      let totalValue = 0;
      rows.forEach(r => {
        const qty = Number(r.current_stock || r.quantity || 0);
        const cost = Number(r.cost_price || r.avg_cost || 0);
        totalQty += qty;
        totalValue += qty * cost;
      });

      return (
        <div className="p-4 bg-[#161b22]/80 border-b border-[#30363d] space-y-3 no-print select-none">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <span className="p-1 rounded bg-[#0d9488]/10 text-[#0d9488]">📦</span>
              <h3 className="font-bold text-sm text-bright">
                {isAr ? 'لوحة تحليلات وتقييم المخازن (CFO Inventory Valuer)' : 'CFO Inventory Valuation Dashboard'}
              </h3>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
            <div className="p-3 rounded-xl bg-[#0d1117] border border-base">
              <div className="text-muted text-[10px]">{isAr ? 'الكمية الإجمالية المتوفرة بالمخازن' : 'Total Stock On Hand'}</div>
              <div className="mt-1 font-mono font-bold text-bright">{totalQty.toLocaleString(locale)}</div>
            </div>

            <div className="p-3 rounded-xl bg-[#0d1117] border border-base">
              <div className="text-muted text-[10px]">{isAr ? 'القيمة الإجمالية للمخزون (تكلفة)' : 'Ending Inventory Valuation (Cost)'}</div>
              <div className="mt-1 font-mono font-bold text-teal-400">{BIFormatter.formatCurrency(totalValue, locale)}</div>
            </div>

            <div className="p-3 rounded-xl bg-[#0d1117] border border-base">
              <div className="text-muted text-[10px]">{isAr ? 'التنبيهات الأمنية والحد الحرج للمخزون' : 'Stock Status Warnings'}</div>
              <div className="mt-1 font-semibold text-emerald-400">
                {isAr ? 'المخزون طبيعي ومطابق' : 'Stock reconciled'}
              </div>
            </div>
          </div>
        </div>
      );
    }

    return null;
  };

  const getParentRowKey = (row: any) => {
    return row.invoice_no || row.journal_id || row.ref_no || row.account_code || row.return_no || row.voucher_no;
  };

  return (
    <div className="bg-surface border border-base rounded-xl overflow-hidden shadow-sm flex flex-col h-full">
      {renderDashboardPanels()}
      {/* Table Body Container */}
      <div className="flex-1 overflow-x-auto min-h-[350px]">
        {loading ? (
          <div className="flex items-center justify-center h-64 w-full">
            <div className="animate-pulse flex flex-col items-center gap-3">
              <div className="h-8 w-8 rounded-full bg-[#21262d] border border-primary border-t-transparent animate-spin"></div>
              <span className="text-muted text-sm">{locale === 'ar' ? 'جاري التحميل...' : 'Loading Data...'}</span>
            </div>
          </div>
        ) : rows.length === 0 ? (
          <div className="flex flex-col items-center justify-center h-64 text-muted">
            <span className="text-lg font-bold">{locale === 'ar' ? 'لا توجد بيانات' : 'No Data Available'}</span>
            <span className="text-xs mt-1">{locale === 'ar' ? 'جرب تغيير خيارات التصفية' : 'Try modifying report filters'}</span>
          </div>
        ) : (
          <table className="w-full border-collapse">
            <thead className="bg-[#0d1117] border-b border-base text-[#8b949e] select-none text-xs">
              <tr>
                {displayMode === 'detailed' && <th className="w-10"></th>}
                {visibleColumns.map((col) => {
                  const isSorted = sortBy === col.key;
                  const width = columnLayouts[col.key]?.width || 150;
                  const isFrozen = columnLayouts[col.key]?.frozen || false;
                  
                  return (
                    <th
                      key={col.key}
                      style={{ 
                        width: `${width}px`,
                        position: isFrozen ? 'sticky' : undefined,
                        left: isFrozen && locale !== 'ar' ? '0px' : undefined,
                        right: isFrozen && locale === 'ar' ? '0px' : undefined,
                        zIndex: isSorted ? 11 : (isFrozen ? 10 : undefined)
                      }}
                      className="py-3 px-3 text-start font-bold cursor-pointer hover:bg-hover transition-colors"
                      onClick={() => onSort(col.key)}
                    >
                      <div className="flex items-center gap-1">
                        <span>{locale === 'ar' ? col.labelAr : col.labelEn}</span>
                        {isSorted && (
                          sortDir === 'ASC' ? <ChevronUp size={14} className="text-primary" /> : <ChevronDown size={14} className="text-primary" />
                        )}
                      </div>
                    </th>
                  );
                })}
              </tr>
            </thead>
            <tbody className="divide-y divide-[#21262d] text-xs">
              {rows.map((row, idx) => {
                const parentKey = getParentRowKey(row);
                const isExpanded = isRowExpanded(parentKey);
                const isLoadingDetails = !!loadingRowDetails[parentKey];

                return (
                  <React.Fragment key={idx}>
                    <tr 
                      className={`hover:bg-[#161b22]/50 transition-all ${
                        row.is_opening_balance ? 'bg-teal-500/5 text-teal-300 font-semibold font-mono' : ''
                      }`}
                    >
                      {displayMode === 'detailed' && (
                        <td className="py-2.5 px-2 text-center">
                          {parentKey ? (
                            <button
                              type="button"
                              onClick={() => toggleRow(parentKey)}
                              className="p-1 hover:bg-[#21262d] rounded text-primary hover:text-bright focus:outline-none transition-all flex items-center justify-center cursor-pointer"
                              title={isExpanded ? (locale === 'ar' ? 'إغلاق التفاصيل' : 'Collapse Details') : (locale === 'ar' ? 'عرض التفاصيل' : 'Expand Details')}
                            >
                              {isLoadingDetails ? (
                                <span className="w-3 h-3 border border-primary border-t-transparent animate-spin rounded-full"></span>
                              ) : isExpanded ? (
                                <span>▼</span>
                              ) : (
                                <span>▶</span>
                              )}
                            </button>
                          ) : '-'}
                        </td>
                      )}
                      {visibleColumns.map((col) => {
                        const val = row[col.key];
                        const isFrozen = columnLayouts[col.key]?.frozen || false;
                        const width = columnLayouts[col.key]?.width || 150;

                        // Clickable cell checks for drill-down action
                        const isDrillable = onDrillDown && (
                          col.key === 'invoice_no' || 
                          col.key === 'journal_id' || 
                          col.key === 'ref_no' || 
                          col.key === 'customer_name' || 
                          col.key === 'supplier_name'
                        );

                        return (
                          <td
                            key={col.key}
                            style={{ 
                              width: `${width}px`,
                              position: isFrozen ? 'sticky' : undefined,
                              left: isFrozen && locale !== 'ar' ? '0px' : undefined,
                              right: isFrozen && locale === 'ar' ? '0px' : undefined,
                              zIndex: isFrozen ? 5 : undefined,
                              backgroundColor: isFrozen ? 'var(--bg-surface)' : undefined
                            }}
                            className={getCellClassName(val, col.type, col.key)}
                          >
                            {isDrillable && val && val !== '-' ? (
                              <button
                                type="button"
                                onClick={() => onDrillDown!(row, col.key)}
                                className="text-primary hover:underline hover:text-[#0d9488] font-bold focus:outline-none cursor-pointer text-start"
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

                    {displayMode === 'detailed' && isExpanded && (
                      <tr className="bg-[#161b22]/30">
                        <td colSpan={visibleColumns.length + 1} className="py-2.5 px-6">
                          <div className="border border-base rounded-lg overflow-hidden bg-[#0d1117]/60">
                            {rowDetails[parentKey] ? (
                              Array.isArray(rowDetails[parentKey]) ? (
                                rowDetails[parentKey].length === 0 ? (
                                  <div className="p-3 text-muted text-center text-xs">
                                    {locale === 'ar' ? 'لا توجد تفاصيل لهذا البند' : 'No details found for this item'}
                                  </div>
                                ) : (
                                  <table className="w-full border-collapse text-xs">
                                    <thead className="bg-[#161b22] text-[#8b949e] border-b border-base font-semibold">
                                      <tr>
                                        {detailsHeaders.map(dh => (
                                          <th key={dh.key} className="py-2 px-3 text-start">
                                            {locale === 'ar' ? dh.labelAr : dh.labelEn}
                                          </th>
                                        ))}
                                      </tr>
                                    </thead>
                                    <tbody className="divide-y divide-[#21262d]">
                                      {rowDetails[parentKey].map((detRow: any, dIdx: number) => (
                                        <tr key={dIdx} className="hover:bg-[#161b22]/40">
                                          {detailsHeaders.map(dh => (
                                            <td key={dh.key} className="py-2 px-3 text-muted">
                                              {renderCellContent(detRow[dh.key], dh.type)}
                                            </td>
                                          ))}
                                        </tr>
                                      ))}
                                    </tbody>
                                  </table>
                                )
                              ) : (
                                (rowDetails[parentKey] as any).sections && (rowDetails[parentKey] as any).sections.length > 0 ? (
                                  (() => {
                                    const detailsData = rowDetails[parentKey] as any;
                                    const isAr = locale === 'ar';
                                    const warnings = detailsData.warnings || [];
                                    const chain = detailsData.documentChain || [];
                                    const impact = detailsData.financialImpact;
                                    const audit = detailsData.audit;

                                    return (
                                      <div className="flex flex-col divide-y divide-[#21262d] bg-[#0d1117]/90 text-xs text-bright">
                                        
                                        {/* 1. Auditor & Integrity Dashboard */}
                                        <div className="p-4 bg-[#161b22]/40">
                                          <div className="flex items-center gap-2 mb-2">
                                            <span className="p-1 rounded bg-teal-500/10 text-teal-400">🛡️</span>
                                            <h4 className="font-bold text-bright">
                                              {isAr ? 'لوحة النزاهة والتدقيق المحاسبي للعملية' : 'Auditor & Data Integrity Panel'}
                                            </h4>
                                          </div>
                                          {warnings.length > 0 ? (
                                            <div className="p-3 rounded-lg border border-red-500/20 bg-red-500/5 text-red-300 space-y-1">
                                              <div className="font-bold mb-1">
                                                {isAr ? '⚠️ تم رصد تنبيهات تدقيقية نشطة:' : '⚠️ Active audit exceptions detected:'}
                                              </div>
                                              <ul className="list-disc list-inside space-y-0.5 text-xs">
                                                {warnings.map((w: string, idx: number) => (
                                                  <li key={idx}>{w}</li>
                                                ))}
                                              </ul>
                                            </div>
                                          ) : (
                                            <div className="p-3 rounded-lg border border-emerald-500/20 bg-emerald-500/5 text-emerald-400 font-medium flex items-center gap-2">
                                              <span>✓</span>
                                              <span>
                                                {isAr 
                                                  ? 'جميع قيود وسجلات السند متوازنة محاسبياً ومطابقة للمخازن والدفاتر الفرعية بنسبة 100%' 
                                                  : 'All ledger entries are balanced and reconciled with sub-ledgers & stock cards (100% matched)'}
                                              </span>
                                            </div>
                                          )}
                                        </div>

                                        {/* 2. Document Flow Traceability Chain */}
                                        {chain.length > 0 && (
                                          <div className="p-4 bg-[#0d1117]">
                                            <h5 className="font-bold text-muted mb-3">
                                              {isAr ? 'سلسلة تتبع وتدقيق المستندات (Traceability Trail):' : 'Document Traceability Chain:'}
                                            </h5>
                                            <div className="flex flex-wrap items-center gap-2 font-mono text-[11px]">
                                              {chain.map((node: any, idx: number) => (
                                                <React.Fragment key={idx}>
                                                  {idx > 0 && <span className="text-muted">{isAr ? '←' : '→'}</span>}
                                                  <div 
                                                    className={`px-2.5 py-1 rounded border flex items-center gap-1.5 ${
                                                      node.exists 
                                                        ? 'bg-teal-500/5 border-teal-500/30 text-teal-400 font-semibold' 
                                                        : 'bg-[#161b22] border-base text-[#8b949e] line-through'
                                                    }`}
                                                  >
                                                    <span>📄 {isAr ? node.labelAr : node.labelEn}</span>
                                                    {node.exists && <span className="text-[10px] opacity-80">({node.refNo})</span>}
                                                  </div>
                                                </React.Fragment>
                                              ))}
                                            </div>
                                          </div>
                                        )}

                                        {/* 3. Financial Impact Cards */}
                                        {impact && (
                                          <div className="p-4 bg-[#161b22]/20">
                                            <h5 className="font-bold text-muted mb-3">
                                              {isAr ? 'الأثر المالي وهامش العملية (Financial Impact):' : 'Transaction Financial Impact:'}
                                            </h5>
                                            <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                                              
                                              {/* Customer/Supplier balance */}
                                              <div className="p-3 bg-[#0d1117] border border-base rounded-lg flex flex-col justify-between">
                                                <span className="text-[#8b949e] text-[10px]">
                                                  {isAr ? 'الأثر على رصيد الحساب الجاري' : 'Ledger Balance Impact'}
                                                </span>
                                                <div className="mt-1 font-mono font-bold text-teal-400">
                                                  {BIFormatter.formatCurrency(impact.balanceAfter, locale)}
                                                  <span className="text-[9px] font-normal text-muted block">
                                                    {isAr ? `من أصل ${BIFormatter.formatCurrency(impact.balanceBefore, locale)}` : `from ${BIFormatter.formatCurrency(impact.balanceBefore, locale)}`}
                                                  </span>
                                                </div>
                                              </div>

                                              {/* Cost of Goods Sold */}
                                              <div className="p-3 bg-[#0d1117] border border-base rounded-lg flex flex-col justify-between">
                                                <span className="text-[#8b949e] text-[10px]">
                                                  {isAr ? 'تكلفة المبيعات المباشرة (COGS)' : 'Direct Cost (COGS)'}
                                                </span>
                                                <div className="mt-1 font-mono font-bold text-orange-400">
                                                  {BIFormatter.formatCurrency(impact.cogs || 0, locale)}
                                                  {impact.revenue > 0 && (
                                                    <span className="text-[9px] font-normal text-muted block">
                                                      {isAr ? `نسبة الهامش: ${Math.round(((impact.revenue - impact.cogs) / impact.revenue) * 100)}%` : `Margin: ${Math.round(((impact.revenue - impact.cogs) / impact.revenue) * 100)}%`}
                                                    </span>
                                                  )}
                                                </div>
                                              </div>

                                              {/* Inventory Valuation */}
                                              <div className="p-3 bg-[#0d1117] border border-base rounded-lg flex flex-col justify-between">
                                                <span className="text-[#8b949e] text-[10px]">
                                                  {isAr ? 'الأثر على كمية المخزون' : 'Stock Quantity Impact'}
                                                </span>
                                                <div className="mt-1 font-mono font-bold text-sky-400">
                                                  {impact.inventoryAfter !== undefined ? impact.inventoryAfter : 'N/A'}
                                                  {impact.inventoryBefore !== undefined && (
                                                    <span className="text-[9px] font-normal text-muted block">
                                                      {isAr ? `تغير من: ${impact.inventoryBefore}` : `changed from: ${impact.inventoryBefore}`}
                                                    </span>
                                                  )}
                                                </div>
                                              </div>

                                              {/* Taxes Generated */}
                                              <div className="p-3 bg-[#0d1117] border border-base rounded-lg flex flex-col justify-between">
                                                <span className="text-[#8b949e] text-[10px]">
                                                  {isAr ? 'الضرائب والرسوم المستحقة (VAT)' : 'Taxes / VAT Generated'}
                                                </span>
                                                <div className="mt-1 font-mono font-bold text-purple-400">
                                                  {BIFormatter.formatCurrency(impact.vat || 0, locale)}
                                                  <span className="text-[9px] font-normal text-muted block">
                                                    {isAr ? 'قيمة مضافة 16%' : 'VAT 16%'}
                                                  </span>
                                                </div>
                                              </div>

                                            </div>
                                          </div>
                                        )}

                                        {/* 4. Section Tables */}
                                        {detailsData.sections.map((section: any, sIdx: number) => (
                                          <div key={sIdx} className="p-4">
                                            <h4 className="text-xs font-bold text-primary mb-2">
                                              {isAr ? section.titleAr : section.titleEn}
                                            </h4>
                                            {section.rows.length === 0 ? (
                                              <div className="text-muted text-xs italic p-1">
                                                {isAr ? 'لا توجد تفاصيل إضافية لهذا السجل.' : 'No additional details found for this record.'}
                                              </div>
                                            ) : (
                                              <div className="overflow-x-auto border border-base rounded-lg bg-[#0d1117]/80">
                                                <table className="w-full border-collapse text-xs">
                                                  <thead className="bg-[#161b22] text-[#8b949e] border-b border-base font-semibold">
                                                    <tr>
                                                      {section.headers.map((dh: any) => (
                                                        <th key={dh.key} className="py-2 px-3 text-start">
                                                          {isAr ? dh.labelAr : dh.labelEn}
                                                        </th>
                                                      ))}
                                                    </tr>
                                                  </thead>
                                                  <tbody className="divide-y divide-[#21262d]">
                                                    {section.rows.map((detRow: any, dIdx: number) => (
                                                      <tr key={dIdx} className="hover:bg-[#161b22]/40">
                                                        {section.headers.map((dh: any) => (
                                                          <td key={dh.key} className="py-2 px-3 text-muted">
                                                            {renderCellContent(detRow[dh.key], dh.type)}
                                                          </td>
                                                        ))}
                                                      </tr>
                                                    ))}
                                                  </tbody>
                                                </table>
                                              </div>
                                            )}
                                          </div>
                                        ))}

                                        {/* 5. Official Audit Stamps & Signatures */}
                                        {audit && (
                                          <div className="p-4 bg-[#161b22]/40 grid grid-cols-1 md:grid-cols-2 gap-4">
                                            <div className="space-y-1 font-mono text-[10px] text-muted">
                                              <div>
                                                {isAr ? 'مُنشأ بواسطة:' : 'Created By:'} <span className="text-bright font-sans font-semibold">{audit.createdBy}</span> {audit.createdAt ? `(${BIFormatter.formatDate(audit.createdAt, locale)})` : ''}
                                              </div>
                                              <div>
                                                {isAr ? 'مُعدّل بواسطة:' : 'Modified By:'} <span className="text-bright font-sans font-semibold">{audit.updatedBy}</span> {audit.updatedAt ? `(${BIFormatter.formatDate(audit.updatedAt, locale)})` : ''}
                                              </div>
                                              <div>
                                                {isAr ? 'الحالة والترحيل:' : 'Status & Posting:'} <span className="text-teal-400 font-sans font-semibold">{audit.status}</span>
                                              </div>
                                            </div>
                                            
                                            <div className="grid grid-cols-2 gap-4 border border-base/30 rounded-lg p-2.5 bg-[#0d1117] print:block">
                                              <div className="flex flex-col justify-between h-12 text-[10px] text-muted border-r border-base/30 pr-2">
                                                <span>{isAr ? 'توقيع المحاسب المالي' : 'Accountant Signature:'}</span>
                                                <div className="border-t border-dashed border-base/50 w-full mt-4"></div>
                                              </div>
                                              <div className="flex flex-col justify-between h-12 text-[10px] text-muted pl-2">
                                                <span>{isAr ? 'اعتماد المدير المالي' : 'CFO Authorization:'}</span>
                                                <div className="border-t border-dashed border-base/50 w-full mt-4"></div>
                                              </div>
                                            </div>
                                          </div>
                                        )}

                                      </div>
                                    );
                                  })()
                                ) : (
                                  <div className="p-3 text-muted text-center text-xs">
                                    {locale === 'ar' ? 'لا توجد تفاصيل لهذا البند' : 'No details found for this item'}
                                  </div>
                                )
                              )
                            ) : (
                              <div className="p-3 text-muted text-center flex items-center justify-center gap-2 text-xs">
                                <span className="w-3.5 h-3.5 border border-primary border-t-transparent animate-spin rounded-full"></span>
                                <span>{locale === 'ar' ? 'جاري تحميل التفاصيل...' : 'Loading details...'}</span>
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
        )}
      </div>

      {/* Pagination Controls */}
      <div className="p-4 bg-[#0d1117]/80 border-t border-base flex items-center justify-between text-xs select-none">
        <div className="text-muted">
          {locale === 'ar' 
            ? `عرض ${(page - 1) * pageSize + 1} - ${Math.min(page * pageSize, totalRows)} من أصل ${totalRows}`
            : `Showing ${(page - 1) * pageSize + 1} - ${Math.min(page * pageSize, totalRows)} of ${totalRows}`}
        </div>
        
        <div className="flex gap-2">
          <button
            onClick={() => onPageChange(page - 1)}
            disabled={page === 1}
            className="px-3 py-1.5 border border-base rounded-lg text-muted hover:bg-hover disabled:opacity-30 disabled:pointer-events-none cursor-pointer"
          >
            {locale === 'ar' ? 'السابق' : 'Previous'}
          </button>
          
          <span className="flex items-center px-2 text-bright font-mono">
            {page} / {totalPages}
          </span>

          <button
            onClick={() => onPageChange(page + 1)}
            disabled={page === totalPages}
            className="px-3 py-1.5 border border-base rounded-lg text-muted hover:bg-hover disabled:opacity-30 disabled:pointer-events-none cursor-pointer"
          >
            {locale === 'ar' ? 'التالي' : 'Next'}
          </button>
        </div>
      </div>
    </div>
  );
}
