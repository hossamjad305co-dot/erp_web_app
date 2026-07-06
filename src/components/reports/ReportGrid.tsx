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
  columnLayouts = {}
}: ReportGridProps) {
  const totalPages = Math.ceil(totalRows / pageSize) || 1;

  // Filter columns based on layouts visibility
  const visibleColumns = columns.filter(c => columnLayouts[c.key]?.visible !== false);

  // Apply conditional styling for cell values
  const getCellClassName = (val: any, type: string, key: string) => {
    let base = "py-2.5 px-3 max-w-[220px] truncate text-start font-sans ";
    
    // Check key or status for conditional highlights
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

  return (
    <div className="bg-surface border border-base rounded-xl overflow-hidden shadow-sm flex flex-col h-full">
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
                        zIndex: isFrozen ? 10 : undefined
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
              {rows.map((row, idx) => (
                <tr 
                  key={idx} 
                  className={`hover:bg-[#161b22]/50 transition-all ${
                    row.is_opening_balance ? 'bg-teal-500/5 text-teal-300 font-semibold font-mono' : ''
                  }`}
                >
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
              ))}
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
