'use client';

import React, { useState, useEffect } from 'react';
import { useTranslation } from './rtl-provider';
import { ERPFormatter } from '@/services/formatter';
import { useLoading } from './loading-provider';
import { TableSkeleton } from './skeletons';
import { Search, Calendar, User, Eye, Printer, FileSpreadsheet, Filter, CheckCircle2, AlertCircle, HelpCircle } from 'lucide-react';

interface Invoice {
  invoice_no: string;
  invoice_date: string;
  customer_name?: string;
  supplier_name?: string;
  payment_type: string;
  payment_status: string;
  currency: string;
  exchange_rate: number;
  subtotal: number;
  discount: number;
  tax: number;
  grand_total: number;
  paid_amount: number;
  remaining_amount: number;
  created_by: string;
  created_at: string;
}

interface SalesRegisterProps {
  initialType?: 'Sales' | 'Purchase';
}

export default function SalesRegister({ initialType = 'Sales' }: SalesRegisterProps) {
  const { locale, t } = useTranslation();
  const { registerLoadingTask } = useLoading();
  const [registerType, setRegisterType] = useState<'Sales' | 'Purchase'>(initialType);
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [loading, setLoading] = useState(false);

  // Pagination states
  const [page, setPage] = useState(1);
  const [totalCount, setTotalCount] = useState(0);
  const pageSize = 25;

  useEffect(() => {
    setRegisterType(initialType);
    setPage(1);
  }, [initialType]);

  // Filters
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');

  useEffect(() => {
    if (typeof window !== 'undefined') {
      const savedFilter = localStorage.getItem('sales-register-status-filter');
      if (savedFilter) {
        setStatusFilter(savedFilter);
        localStorage.removeItem('sales-register-status-filter');
      }
    }
  }, []);
  const [typeFilter, setTypeFilter] = useState('');
  const [userFilter, setUserFilter] = useState('');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');

  useEffect(() => {
    fetchInvoices();
  }, [registerType, page, search, statusFilter, typeFilter, userFilter, startDate, endDate]);

  // Reset page to 1 when filters change to prevent out of bounds paging
  useEffect(() => {
    setPage(1);
  }, [registerType, search, statusFilter, typeFilter, userFilter, startDate, endDate]);

  const fetchInvoices = async () => {
    const resolve = registerLoadingTask('invoices-register');
    setLoading(true);
    try {
      const offset = (page - 1) * pageSize;
      const queryParams = new URLSearchParams({
        limit: String(pageSize),
        offset: String(offset),
        search,
        paymentStatus: statusFilter,
        paymentType: typeFilter,
        createdBy: userFilter,
        startDate,
        endDate
      });
      const endpoint = registerType === 'Sales' 
        ? `/api/invoices/sales?${queryParams.toString()}` 
        : `/api/invoices/purchase?${queryParams.toString()}`;
      const res = await fetch(endpoint);
      if (res.ok) {
        const data = await res.json();
        setInvoices(data.invoices || []);
        setTotalCount(data.totalCount || data.invoices?.length || 0);
      }
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
      resolve();
    }
  };

  const getStatusBadge = (status: string) => {
    let bg = 'bg-[var(--bg-hover)] text-[var(--text-muted)] border border-[var(--border-base)]';
    let text = status;
    const norm = status ? status.toLowerCase() : '';
    if (norm === 'paid') {
      bg = 'bg-[var(--color-success-light)] text-[var(--color-success)] border border-[var(--color-success)]/20';
      text = locale === 'ar' ? 'مدفوعة' : 'Paid';
    } else if (norm === 'partial' || norm === 'partially paid') {
      bg = 'bg-[var(--color-warning-light)] text-[var(--color-warning)] border border-[var(--color-warning)]/20';
      text = locale === 'ar' ? 'مدفوعة جزئياً' : 'Partially Paid';
    } else if (norm === 'unpaid') {
      bg = 'bg-[var(--color-danger)]/10 text-[var(--color-danger)] border border-[var(--color-danger)]/20';
      text = locale === 'ar' ? 'غير مدفوعة' : 'Unpaid';
    } else if (norm === 'draft') {
      bg = 'bg-[var(--bg-hover)] text-[var(--text-muted)] border border-[var(--border-base)]';
      text = locale === 'ar' ? 'مسودة' : 'Draft';
    } else if (norm === 'cancelled' || norm === 'void') {
      bg = 'bg-[var(--color-danger)]/10 text-[var(--color-danger)] border border-[var(--color-danger)]/20';
      text = locale === 'ar' ? 'ملغاة' : 'Cancelled';
    } else if (norm === 'returned' || norm === 'refunded') {
      bg = 'bg-[var(--color-accent)]/10 text-[var(--color-accent)] border border-[var(--color-accent)]/20';
      text = locale === 'ar' ? 'مرتجعة' : 'Returned';
    }
    return <span className={`px-2 py-0.5 rounded text-[10px] font-bold font-sans ${bg}`}>{text}</span>;
  };

  const getPaymentTypeLabel = (type: string) => {
    if (locale === 'ar') {
      switch (type) {
        case 'Cash': return 'نقداً';
        case 'Credit': return 'آجل';
        case 'Bank': return 'بنك';
        case 'Mixed': return 'مختلط';
        default: return type;
      }
    }
    return type;
  };

  // Filter logic is now server-side
  const filtered = invoices;

  const handleOpenDetails = (invoiceNo: string) => {
    window.dispatchEvent(
      new CustomEvent('open-invoice', {
        detail: { invoiceNo, type: registerType }
      })
    );
  };

  return (
    <div className="p-6 rounded-xl border border-[var(--border-base)] bg-[var(--bg-surface)] shadow-lg space-y-6 text-start">
      {/* Header */}
      <div className="flex flex-col md:flex-row items-start md:items-center justify-between border-b border-[var(--border-base)] pb-4 gap-4">
        <div>
          <h2 className="text-xl font-bold text-[var(--text-bright)]">
            {locale === 'ar' ? 'دفتر استعراض الفواتير والسجلات' : 'Invoices Register'}
          </h2>
          <p className="text-xs text-[var(--text-muted)] mt-1">
            {locale === 'ar'
              ? 'متابعة تفاصيل فواتير المبيعات والمشتريات، وحالات السداد، والوصول الفوري لسندات الصرف والقبض المرتبطة'
              : 'Browse all Sales and Purchase Invoices, verify payment records, and open details'}
          </p>
        </div>

        {/* Tab Selector */}
        <div className="flex rounded-lg border border-[var(--border-base)] p-0.5 bg-[var(--bg-base)]">
          <button
            onClick={() => setRegisterType('Sales')}
            className={`px-3 py-1 text-xs rounded-md transition-all cursor-pointer font-semibold ${
              registerType === 'Sales' ? 'bg-[var(--color-primary)] text-[var(--bg-base)]' : 'text-[var(--text-muted)]'
            }`}
          >
            {locale === 'ar' ? 'فواتير المبيعات' : 'Sales Invoices'}
          </button>
          <button
            onClick={() => setRegisterType('Purchase')}
            className={`px-3 py-1 text-xs rounded-md transition-all cursor-pointer font-semibold ${
              registerType === 'Purchase' ? 'bg-[var(--color-primary)] text-[var(--bg-base)]' : 'text-[var(--text-muted)]'
            }`}
          >
            {locale === 'ar' ? 'فواتير المشتريات' : 'Purchase Invoices'}
          </button>
        </div>
      </div>

      {/* Filters Grid */}
      <div className="grid grid-cols-1 md:grid-cols-6 gap-3 text-xs">
        {/* Search */}
        <div className="relative md:col-span-2">
          <span className="absolute inset-y-0 left-0 pl-3 flex items-center text-[var(--text-muted)] pointer-events-none">
            <Search size={14} />
          </span>
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={
              locale === 'ar'
                ? 'البحث برقم الفاتورة أو اسم الشريك...'
                : 'Search by Invoice No or Partner...'
            }
            className="w-full pl-9 pr-3 py-2 border border-[var(--border-base)] bg-[var(--bg-base)] rounded-lg text-xs text-[var(--text-bright)] focus:outline-none"
          />
        </div>

        {/* Status Filter */}
        <div>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="w-full px-3 py-2 border border-[var(--border-base)] bg-[var(--bg-base)] rounded-lg text-xs text-[var(--text-bright)] focus:outline-none cursor-pointer"
          >
            <option value="">{locale === 'ar' ? 'كل حالات الدفع' : 'All Payment Status'}</option>
            <option value="Paid">{locale === 'ar' ? 'مدفوعة' : 'Paid'}</option>
            <option value="Partial">{locale === 'ar' ? 'مدفوعة جزئياً' : 'Partial'}</option>
            <option value="Unpaid">{locale === 'ar' ? 'غير مدفوعة' : 'Unpaid'}</option>
          </select>
        </div>

        {/* Payment Type */}
        <div>
          <select
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value)}
            className="w-full px-3 py-2 border border-[var(--border-base)] bg-[var(--bg-base)] rounded-lg text-xs text-[var(--text-bright)] focus:outline-none cursor-pointer"
          >
            <option value="">{locale === 'ar' ? 'كل طرق الدفع' : 'All Payment Types'}</option>
            <option value="Cash">{locale === 'ar' ? 'نقداً' : 'Cash'}</option>
            <option value="Credit">{locale === 'ar' ? 'آجل' : 'Credit'}</option>
            <option value="Bank">{locale === 'ar' ? 'بنك' : 'Bank'}</option>
            <option value="Mixed">{locale === 'ar' ? 'مختلط' : 'Mixed'}</option>
          </select>
        </div>

        {/* Date Start */}
        <div className="relative">
          <input
            type="date"
            value={startDate}
            onChange={(e) => setStartDate(e.target.value)}
            className="w-full px-3 py-2 border border-[var(--border-base)] bg-[var(--bg-base)] rounded-lg text-xs text-[var(--text-bright)] focus:outline-none"
          />
        </div>

        {/* Date End */}
        <div className="relative">
          <input
            type="date"
            value={endDate}
            onChange={(e) => setEndDate(e.target.value)}
            className="w-full px-3 py-2 border border-[var(--border-base)] bg-[var(--bg-base)] rounded-lg text-xs text-[var(--text-bright)] focus:outline-none"
          />
        </div>
      </div>

      {/* Invoices List Table */}
      <div className="border border-[var(--border-base)] rounded-lg overflow-x-auto bg-[var(--bg-base)]">
        <table className="w-full text-xs text-start">
          <thead className="bg-[var(--bg-surface)] text-[var(--text-muted)]">
            <tr>
              <th className="py-2.5 px-3 text-start w-28">{locale === 'ar' ? 'رقم الفاتورة' : 'Invoice No'}</th>
              <th className="py-2.5 px-3 text-start w-24">{locale === 'ar' ? 'التاريخ' : 'Date'}</th>
              <th className="py-2.5 px-3 text-start">{locale === 'ar' ? (registerType === 'Sales' ? 'العميل' : 'المورد') : 'Partner'}</th>
              <th className="py-2.5 px-3 text-start w-20">{locale === 'ar' ? 'طريقة الدفع' : 'Pay Type'}</th>
              <th className="py-2.5 px-3 text-start w-24">{locale === 'ar' ? 'حالة السداد' : 'Status'}</th>
              <th className="py-2.5 px-3 text-end w-24">{locale === 'ar' ? 'إجمالي الفاتورة' : 'Total Amount'}</th>
              <th className="py-2.5 px-3 text-end w-24">{locale === 'ar' ? 'المدفوع' : 'Paid'}</th>
              <th className="py-2.5 px-3 text-end w-24">{locale === 'ar' ? 'المتبقي' : 'Remaining'}</th>
              <th className="py-2.5 px-3 text-start w-20">{locale === 'ar' ? 'الموظف' : 'User'}</th>
              <th className="py-2.5 px-3 text-center w-16">{locale === 'ar' ? 'عرض' : 'Action'}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[var(--border-base)]">
            {loading ? (
              <TableSkeleton cols={10} rows={5} />
            ) : filtered.length === 0 ? (
              <tr>
                <td colSpan={10} className="p-8 text-center text-[var(--text-muted)] italic font-sans">
                  {locale === 'ar' ? 'لا يوجد فواتير مطابقة لخيارات البحث' : 'No invoices matched.'}
                </td>
              </tr>
            ) : (
              filtered.map((inv) => (
                <tr key={inv.invoice_no} className="hover:bg-[var(--bg-surface)]/30 transition-all font-mono text-xs">
                  <td className="p-3 text-start font-bold text-[var(--color-primary)]">
                    <button
                      onClick={() => handleOpenDetails(inv.invoice_no)}
                      className="hover:underline text-[var(--color-primary)] font-bold focus:outline-none cursor-pointer"
                    >
                      {inv.invoice_no}
                    </button>
                  </td>
                  <td className="p-3 text-start text-[var(--text-muted)] whitespace-nowrap">
                    {inv.invoice_date.split('T')[0].split(' ')[0]}
                  </td>
                  <td className="p-3 text-start text-[var(--text-bright)] font-sans font-medium">
                    {registerType === 'Sales' ? inv.customer_name : inv.supplier_name}
                  </td>
                  <td className="p-3 text-start text-[var(--text-muted)] font-sans">
                    {getPaymentTypeLabel(inv.payment_type)}
                  </td>
                  <td className="p-3 text-start">
                    <div className="space-y-1">
                      <div>{getStatusBadge(inv.payment_status || 'Unpaid')}</div>
                      <div className="w-16 bg-[var(--border-base)] h-1 rounded-full overflow-hidden" title={`${inv.grand_total > 0 ? ((inv.paid_amount / inv.grand_total) * 100).toFixed(0) : 0}%`}>
                        <div 
                          className="bg-[var(--color-primary)] h-full rounded-full" 
                          style={{ width: `${inv.grand_total > 0 ? Math.min(100, (inv.paid_amount / inv.grand_total) * 100) : 0}%` }}
                        />
                      </div>
                    </div>
                  </td>
                  <td className="p-3 text-end font-bold text-[var(--text-bright)]">
                    {ERPFormatter.formatNumber(((inv.grand_total || 0) * (inv.exchange_rate || 1)), locale, 2)} ₪
                  </td>
                  <td className="p-3 text-end text-emerald-400 font-semibold">
                    {ERPFormatter.formatNumber(((inv.paid_amount || 0) * (inv.exchange_rate || 1)), locale, 2)} ₪
                  </td>
                  <td className="p-3 text-end text-rose-400 font-semibold">
                    {ERPFormatter.formatNumber(((inv.remaining_amount || 0) * (inv.exchange_rate || 1)), locale, 2)} ₪
                  </td>
                  <td className="p-3 text-start text-[var(--text-muted)] font-sans">
                    {inv.created_by}
                  </td>
                  <td className="p-3 text-center">
                    <button
                      onClick={() => handleOpenDetails(inv.invoice_no)}
                      className="p-1 rounded bg-[var(--color-primary)]/10 hover:bg-[var(--color-primary)]/20 text-[var(--color-primary)] transition-all cursor-pointer"
                    >
                      <Eye size={14} />
                    </button>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {/* Pagination Controls */}
      <div className="flex items-center justify-between pt-4 border-t border-[var(--border-base)] text-xs text-[var(--text-muted)]">
        <div>
          {locale === 'ar' ? (
            <span>عرض {invoices.length} من {totalCount} فواتير</span>
          ) : (
            <span>Showing {invoices.length} of {totalCount} invoices</span>
          )}
        </div>
        <div className="flex gap-2">
          <button
            disabled={page === 1 || loading}
            onClick={() => setPage(p => Math.max(1, p - 1))}
            className="px-3 py-1.5 rounded border border-[var(--border-base)] hover:bg-[var(--bg-hover)] disabled:opacity-30 disabled:pointer-events-none transition-all cursor-pointer font-semibold text-[var(--text-base)]"
          >
            {locale === 'ar' ? 'السابق' : 'Previous'}
          </button>
          <span className="flex items-center px-3 font-mono">
            {page} / {Math.ceil(totalCount / pageSize) || 1}
          </span>
          <button
            disabled={page >= Math.ceil(totalCount / pageSize) || loading}
            onClick={() => setPage(p => p + 1)}
            className="px-3 py-1.5 rounded border border-[var(--border-base)] hover:bg-[var(--bg-hover)] disabled:opacity-30 disabled:pointer-events-none transition-all cursor-pointer font-semibold text-[var(--text-base)]"
          >
            {locale === 'ar' ? 'التالي' : 'Next'}
          </button>
        </div>
      </div>
    </div>
  );
}
