'use client';

import React, { useState, useEffect } from 'react';
import { useTranslation } from './rtl-provider';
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
    let bg = 'bg-gray-500/10 text-gray-400 border border-gray-500/20';
    let text = status;
    if (status === 'Paid') {
      bg = 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/20';
      text = locale === 'ar' ? 'مدفوعة' : 'Paid';
    } else if (status === 'Partial') {
      bg = 'bg-amber-500/10 text-amber-400 border border-amber-500/20';
      text = locale === 'ar' ? 'مدفوعة جزئياً' : 'Partial';
    } else if (status === 'Unpaid') {
      bg = 'bg-rose-500/10 text-rose-400 border border-rose-500/20';
      text = locale === 'ar' ? 'غير مدفوعة' : 'Unpaid';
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
    <div className="p-6 rounded-xl border border-[#30363d] bg-[#161b22] shadow-lg space-y-6 text-start">
      {/* Header */}
      <div className="flex flex-col md:flex-row items-start md:items-center justify-between border-b border-[#30363d] pb-4 gap-4">
        <div>
          <h2 className="text-xl font-bold text-[#f0f6fc]">
            {locale === 'ar' ? 'دفتر استعراض الفواتير والسجلات' : 'Invoices Register'}
          </h2>
          <p className="text-xs text-[#8b949e] mt-1">
            {locale === 'ar'
              ? 'متابعة تفاصيل فواتير المبيعات والمشتريات، وحالات السداد، والوصول الفوري لسندات الصرف والقبض المرتبطة'
              : 'Browse all Sales and Purchase Invoices, verify payment records, and open details'}
          </p>
        </div>

        {/* Tab Selector */}
        <div className="flex rounded-lg border border-[#30363d] p-0.5 bg-[#0d1117]">
          <button
            onClick={() => setRegisterType('Sales')}
            className={`px-3 py-1 text-xs rounded-md transition-all cursor-pointer font-semibold ${
              registerType === 'Sales' ? 'bg-teal-400 text-[#0d1117]' : 'text-[#8b949e]'
            }`}
          >
            {locale === 'ar' ? 'فواتير المبيعات' : 'Sales Invoices'}
          </button>
          <button
            onClick={() => setRegisterType('Purchase')}
            className={`px-3 py-1 text-xs rounded-md transition-all cursor-pointer font-semibold ${
              registerType === 'Purchase' ? 'bg-teal-400 text-[#0d1117]' : 'text-[#8b949e]'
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
          <span className="absolute inset-y-0 left-0 pl-3 flex items-center text-[#8b949e] pointer-events-none">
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
            className="w-full pl-9 pr-3 py-2 border border-[#30363d] bg-[#0d1117] rounded-lg text-xs text-[#f0f6fc] focus:outline-none"
          />
        </div>

        {/* Status Filter */}
        <div>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="w-full px-3 py-2 border border-[#30363d] bg-[#0d1117] rounded-lg text-xs text-[#f0f6fc] focus:outline-none cursor-pointer"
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
            className="w-full px-3 py-2 border border-[#30363d] bg-[#0d1117] rounded-lg text-xs text-[#f0f6fc] focus:outline-none cursor-pointer"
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
            className="w-full px-3 py-2 border border-[#30363d] bg-[#0d1117] rounded-lg text-xs text-[#f0f6fc] focus:outline-none"
          />
        </div>

        {/* Date End */}
        <div className="relative">
          <input
            type="date"
            value={endDate}
            onChange={(e) => setEndDate(e.target.value)}
            className="w-full px-3 py-2 border border-[#30363d] bg-[#0d1117] rounded-lg text-xs text-[#f0f6fc] focus:outline-none"
          />
        </div>
      </div>

      {/* Invoices List Table */}
      <div className="border border-[#30363d] rounded-lg overflow-x-auto bg-[#0d1117]">
        <table className="w-full text-xs text-start">
          <thead className="bg-[#161b22] text-[#8b949e]">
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
          <tbody className="divide-y divide-[#21262d]">
            {loading ? (
              <TableSkeleton cols={10} rows={5} />
            ) : filtered.length === 0 ? (
              <tr>
                <td colSpan={10} className="p-8 text-center text-[#8b949e] italic font-sans">
                  {locale === 'ar' ? 'لا يوجد فواتير مطابقة لخيارات البحث' : 'No invoices matched.'}
                </td>
              </tr>
            ) : (
              filtered.map((inv) => (
                <tr key={inv.invoice_no} className="hover:bg-[#161b22]/30 transition-all font-mono text-xs">
                  <td className="p-3 text-start font-bold text-teal-400">
                    <button
                      onClick={() => handleOpenDetails(inv.invoice_no)}
                      className="hover:underline text-teal-400 font-bold focus:outline-none cursor-pointer"
                    >
                      {inv.invoice_no}
                    </button>
                  </td>
                  <td className="p-3 text-start text-[#8b949e] whitespace-nowrap">
                    {inv.invoice_date.split('T')[0].split(' ')[0]}
                  </td>
                  <td className="p-3 text-start text-[#f0f6fc] font-sans font-medium">
                    {registerType === 'Sales' ? inv.customer_name : inv.supplier_name}
                  </td>
                  <td className="p-3 text-start text-[#8b949e] font-sans">
                    {getPaymentTypeLabel(inv.payment_type)}
                  </td>
                  <td className="p-3 text-start">
                    {getStatusBadge(inv.payment_status || 'Unpaid')}
                  </td>
                  <td className="p-3 text-end font-bold text-[#f0f6fc]">
                    {((inv.grand_total || 0) * (inv.exchange_rate || 1)).toLocaleString('en-US', { minimumFractionDigits: 2 })} ₪
                  </td>
                  <td className="p-3 text-end text-emerald-400 font-semibold">
                    {((inv.paid_amount || 0) * (inv.exchange_rate || 1)).toLocaleString('en-US', { minimumFractionDigits: 2 })} ₪
                  </td>
                  <td className="p-3 text-end text-rose-400 font-semibold">
                    {((inv.remaining_amount || 0) * (inv.exchange_rate || 1)).toLocaleString('en-US', { minimumFractionDigits: 2 })} ₪
                  </td>
                  <td className="p-3 text-start text-[#8b949e] font-sans">
                    {inv.created_by}
                  </td>
                  <td className="p-3 text-center">
                    <button
                      onClick={() => handleOpenDetails(inv.invoice_no)}
                      className="p-1 rounded bg-teal-400/10 hover:bg-teal-400/20 text-teal-400 transition-all cursor-pointer"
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
      <div className="flex items-center justify-between pt-4 border-t border-[#30363d] text-xs text-[#8b949e]">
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
            className="px-3 py-1.5 rounded border border-[#30363d] hover:bg-[#21262d] disabled:opacity-30 disabled:pointer-events-none transition-all cursor-pointer font-semibold text-[#c9d1d9]"
          >
            {locale === 'ar' ? 'السابق' : 'Previous'}
          </button>
          <span className="flex items-center px-3 font-mono">
            {page} / {Math.ceil(totalCount / pageSize) || 1}
          </span>
          <button
            disabled={page >= Math.ceil(totalCount / pageSize) || loading}
            onClick={() => setPage(p => p + 1)}
            className="px-3 py-1.5 rounded border border-[#30363d] hover:bg-[#21262d] disabled:opacity-30 disabled:pointer-events-none transition-all cursor-pointer font-semibold text-[#c9d1d9]"
          >
            {locale === 'ar' ? 'التالي' : 'Next'}
          </button>
        </div>
      </div>
    </div>
  );
}
