'use client';

import React, { useState, useEffect } from 'react';
import { useTranslation } from './rtl-provider';
import {
  X, FileText, Eye, Printer, Loader2, ArrowUpRight, ArrowDownLeft,
  ExternalLink, Calendar, User, Info, DollarSign, Wallet, ShieldAlert
} from 'lucide-react';

interface InvoiceDetailsModalProps {
  invoiceNo: string;
  type: 'Sales' | 'Purchase';
  onClose: () => void;
  onEdit?: (invoiceNo: string, type: 'Sales' | 'Purchase') => void;
}

export default function InvoiceDetailsModal({ invoiceNo, type, onClose, onEdit }: InvoiceDetailsModalProps) {
  const { locale, t } = useTranslation();
  const [invoice, setInvoice] = useState<any>(null);
  const [items, setItems] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [settings, setSettings] = useState<Record<string, string>>({});

  // Linked voucher details state (for sub-view)
  const [linkedVoucher, setLinkedVoucher] = useState<any>(null);
  const [loadingVoucher, setLoadingVoucher] = useState(false);
  const [showVoucherModal, setShowVoucherModal] = useState(false);
  const [relatedReturns, setRelatedReturns] = useState<any[]>([]);
  const [relatedJvs, setRelatedJvs] = useState<any[]>([]);
  const [relatedMovements, setRelatedMovements] = useState<any[]>([]);
  const [relatedPrints, setRelatedPrints] = useState<any[]>([]);

  const [selectedReturn, setSelectedReturn] = useState<any>(null);
  const [showReturnModal, setShowReturnModal] = useState(false);
  const [selectedJv, setSelectedJv] = useState<any>(null);
  const [showJvModal, setShowJvModal] = useState(false);

  useEffect(() => {
    fetchInvoiceDetails();
    fetchSettings();
    fetchRelations();
  }, [invoiceNo, type]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [onClose]);

  const fetchSettings = async () => {
    try {
      const res = await fetch('/api/settings');
      if (res.ok) {
        const data = await res.json();
        setSettings(data.settings || {});
      }
    } catch (err) {
      console.error(err);
    }
  };

  const fetchRelations = async () => {
    try {
      // 1. Fetch Returns
      const returnsRes = await fetch(`/api/invoices/returns?type=${type}`);
      if (returnsRes.ok) {
        const returnsData = await returnsRes.json();
        const matches = (returnsData.returns || []).filter((r: any) => r.original_invoice_no === invoiceNo);
        setRelatedReturns(matches);
      }

      // 2. Fetch Journal Entries
      const jvsRes = await fetch(`/api/vouchers/jv?search=${invoiceNo}`);
      if (jvsRes.ok) {
        const jvsData = await jvsRes.json();
        const matches = (jvsData.journalEntries || []).filter((j: any) => j.ref_no === invoiceNo);
        setRelatedJvs(matches);
      }

      // 3. Fetch Inventory Movements
      const movsRes = await fetch(`/api/products/movements?refNo=${invoiceNo}`);
      if (movsRes.ok) {
        const movsData = await movsRes.json();
        setRelatedMovements(movsData.movements || []);
      }

      // 4. Fetch Print Logs
      const printsRes = await fetch(`/api/print-log?docNo=${invoiceNo}`);
      if (printsRes.ok) {
        const printsData = await printsRes.json();
        setRelatedPrints(printsData.printLogs || []);
      }
    } catch (err) {
      console.error('Error fetching invoice relationship records:', err);
    }
  };

  const viewReturnDetails = async (returnNo: string) => {
    try {
      const res = await fetch(`/api/invoices/returns?returnNo=${returnNo}&type=${type}`);
      if (res.ok) {
        const data = await res.json();
        setSelectedReturn(data);
        setShowReturnModal(true);
      }
    } catch (err) {
      console.error(err);
    }
  };

  const viewJvDetails = async (jvId: number) => {
    try {
      const res = await fetch(`/api/vouchers/jv?id=${jvId}`);
      if (res.ok) {
        const data = await res.json();
        setSelectedJv(data.journalEntry);
        setShowJvModal(true);
      }
    } catch (err) {
      console.error(err);
    }
  };

  const fetchInvoiceDetails = async () => {
    setLoading(true);
    setError('');
    try {
      const endpoint = type === 'Sales'
        ? `/api/invoices/sales?invoiceNo=${invoiceNo}`
        : `/api/invoices/purchase?invoiceNo=${invoiceNo}`;
      const res = await fetch(endpoint);
      if (!res.ok) {
        throw new Error(locale === 'ar' ? 'فشل تحميل تفاصيل الفاتورة.' : 'Failed to load invoice details.');
      }
      const data = await res.json();
      setInvoice(data.invoice);
      setItems(data.items || []);
    } catch (err: any) {
      setError(err.message || 'Error loading details');
    } finally {
      setLoading(false);
    }
  };

  const fetchLinkedVoucher = async () => {
    const voucherId = type === 'Sales' ? invoice?.linked_receipt_voucher_id : invoice?.linked_payment_voucher_id;
    if (!voucherId) return;

    setLoadingVoucher(true);
    try {
      // Query the cashbox_transactions table for this voucher
      const res = await fetch(`/api/reports?type=cash_book`);
      if (res.ok) {
        const data = await res.json();
        // Filter by voucherId
        const txs = data.transactions || [];
        const found = txs.find((t: any) => t.ref_no === voucherId);
        if (found) {
          setLinkedVoucher(found);
          setShowVoucherModal(true);
        } else {
          setLinkedVoucher({
            missing: true,
            ref_no: voucherId,
            notes: locale === 'ar'
              ? 'لم يتم العثور على السند المرتبط في دفتر النقد.'
              : 'Linked voucher was not found in the cash book.'
          });
          setShowVoucherModal(true);
        }
      }
    } catch (err) {
      console.error('Error fetching voucher:', err);
    } finally {
      setLoadingVoucher(false);
    }
  };

  const getStatusBadge = (status: string) => {
    let bg = 'bg-gray-500/10 text-gray-400 border border-gray-500/20';
    let label = status;
    if (status === 'Paid') {
      bg = 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/20';
      label = locale === 'ar' ? 'مدفوعة' : 'Paid';
    } else if (status === 'Partial') {
      bg = 'bg-amber-500/10 text-amber-400 border border-amber-500/20';
      label = locale === 'ar' ? 'مدفوعة جزئياً' : 'Partial';
    } else if (status === 'Unpaid') {
      bg = 'bg-rose-500/10 text-rose-400 border border-rose-500/20';
      label = locale === 'ar' ? 'غير مدفوعة' : 'Unpaid';
    }
    return <span className={`px-3 py-1 rounded-full text-xs font-bold ${bg}`}>{label}</span>;
  };

  const getPaymentTypeLabel = (paymentType: string) => {
    if (locale === 'ar') {
      switch (paymentType) {
        case 'Cash': return 'نقداً';
        case 'Credit': return 'آجل';
        case 'Bank': return 'بنك';
        case 'Mixed': return 'مختلط';
        default: return paymentType;
      }
    }
    return paymentType;
  };

  const handlePrintVoucher = () => {
    window.print();
  };

  return (
    <div
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          onClose();
        }
      }}
      className="fixed inset-0 bg-black/80 backdrop-blur-sm z-50 flex items-center justify-center p-4 overflow-y-auto no-print"
    >
      <div className="bg-[var(--bg-surface)] border border-[var(--border-base)] rounded-xl max-w-4xl w-full shadow-2xl animate-scaleIn flex flex-col my-8">

        {/* Header */}
        <div className="p-4 border-b border-[var(--border-base)] flex items-center justify-between bg-[var(--bg-base)]">
          <h3 className="text-md font-bold text-[var(--text-bright)] flex items-center gap-2">
            <FileText size={18} className="text-[var(--color-primary)]" />
            <span>{type === 'Sales' ? (locale === 'ar' ? 'تفاصيل فاتورة المبيعات' : 'Sales Invoice Details') : (locale === 'ar' ? 'تفاصيل فاتورة المشتريات' : 'Purchase Invoice Details')}</span>
            <span className="font-mono text-sm text-[var(--text-muted)]">({invoiceNo})</span>
          </h3>
          <button
            onClick={onClose}
            className="text-[var(--text-muted)] hover:text-[var(--text-bright)] text-xl cursor-pointer focus:outline-none"
          >
            <X size={20} />
          </button>
        </div>

        {/* Modal Body */}
        <div className="p-6 overflow-y-auto flex-1 max-h-[75vh] space-y-6 text-start">
          {loading ? (
            <div className="py-20 flex flex-col items-center justify-center gap-3 text-[var(--text-muted)]">
              <Loader2 size={32} className="animate-spin text-[var(--color-primary)]" />
              <span>{locale === 'ar' ? 'جاري تحميل التفاصيل...' : 'Loading invoice details...'}</span>
            </div>
          ) : error ? (
            <div className="p-6 text-center text-red-400 space-y-2">
              <ShieldAlert size={48} className="mx-auto text-red-500/80 mb-2" />
              <p className="font-semibold text-lg">{error}</p>
              <button onClick={fetchInvoiceDetails} className="px-4 py-2 bg-[#30363d] hover:bg-[var(--bg-hover)] rounded-lg text-xs text-[var(--text-bright)] transition-all">
                {locale === 'ar' ? 'إعادة المحاولة' : 'Retry'}
              </button>
            </div>
          ) : !invoice ? (
            <div className="p-12 text-center text-[var(--text-muted)]">
              {locale === 'ar' ? 'لم يتم العثور على الفاتورة.' : 'Invoice not found.'}
            </div>
          ) : (
            <>
              {/* Document Overview Header Cards */}
              <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                <div className="p-4 bg-[var(--bg-base)] rounded-xl border border-[var(--border-base)] space-y-1">
                  <span className="text-[10px] font-bold text-[var(--text-muted)] uppercase block">{locale === 'ar' ? 'تاريخ الفاتورة' : 'Invoice Date'}</span>
                  <div className="text-sm font-semibold text-[var(--text-bright)] flex items-center gap-1.5">
                    <Calendar size={14} className="text-[var(--text-muted)]" />
                    <span>{invoice.invoice_date.split(' ')[0]}</span>
                  </div>
                </div>

                <div className="p-4 bg-[var(--bg-base)] rounded-xl border border-[var(--border-base)] space-y-1">
                  <span className="text-[10px] font-bold text-[var(--text-muted)] uppercase block">{type === 'Sales' ? (locale === 'ar' ? 'العميل' : 'Customer') : (locale === 'ar' ? 'المورد' : 'Supplier')}</span>
                  <div className="text-sm font-semibold text-[var(--text-bright)] flex items-center gap-1.5">
                    <User size={14} className="text-[var(--text-muted)]" />
                    <span className="truncate">{type === 'Sales' ? invoice.customer_name : invoice.supplier_name}</span>
                  </div>
                </div>

                <div className="p-4 bg-[var(--bg-base)] rounded-xl border border-[var(--border-base)] space-y-1">
                  <span className="text-[10px] font-bold text-[var(--text-muted)] uppercase block">{locale === 'ar' ? 'طريقة الدفع' : 'Payment Type'}</span>
                  <div className="text-sm font-semibold text-[var(--text-bright)] flex items-center gap-1.5">
                    <Wallet size={14} className="text-[var(--text-muted)]" />
                    <span>{getPaymentTypeLabel(invoice.payment_type)}</span>
                  </div>
                </div>

                <div className="p-4 bg-[var(--bg-base)] rounded-xl border border-[var(--border-base)] space-y-1">
                  <span className="text-[10px] font-bold text-[var(--text-muted)] uppercase block">{locale === 'ar' ? 'حالة السداد' : 'Payment Status'}</span>
                  <div className="pt-0.5">
                    {getStatusBadge(invoice.payment_status || 'Unpaid')}
                  </div>
                </div>
              </div>

              {/* Payment Progress Bar */}
              <div className="p-4 rounded-xl border border-[var(--border-base)] bg-[var(--bg-base)] space-y-2">
                <div className="flex justify-between items-center text-xs">
                  <span className="font-semibold text-[var(--text-muted)]">{locale === 'ar' ? 'نسبة سداد الفاتورة' : 'Invoice Payment Progress'}</span>
                  <span className="font-bold text-[var(--color-primary)]">
                    {invoice.grand_total > 0 ? ((invoice.paid_amount / invoice.grand_total) * 100).toFixed(0) : 0}%
                  </span>
                </div>
                <div className="w-full bg-[var(--bg-surface)] h-2 rounded-full overflow-hidden border border-[var(--border-base)]">
                  <div 
                    className="bg-[var(--color-primary)] h-full rounded-full transition-all duration-500" 
                    style={{ width: `${invoice.grand_total > 0 ? Math.min(100, (invoice.paid_amount / invoice.grand_total) * 100) : 0}%` }}
                  />
                </div>
                <div className="flex justify-between text-[10px] text-[var(--text-muted)] font-mono">
                  <span>{locale === 'ar' ? 'المدفوع:' : 'Paid:'} {invoice.paid_amount.toFixed(2)}</span>
                  <span>{locale === 'ar' ? 'المتبقي:' : 'Remaining:'} {invoice.remaining_amount.toFixed(2)}</span>
                </div>
              </div>

              {/* Enterprise Relationships & Timeline section */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6 pt-4 border-t border-[var(--border-base)]">
                {/* Relationships Column */}
                <div className="space-y-4">
                  <h4 className="text-xs font-bold text-[var(--text-muted)] uppercase tracking-wider border-b border-[var(--border-base)] pb-1">
                    {locale === 'ar' ? 'مستندات المحاسبة والمخزون المرتبطة' : 'Linked Vouchers, JVs & Stock'}
                  </h4>

                  <div className="space-y-2">
                    {/* Payments */}
                    <div className="p-3 bg-[var(--bg-base)] rounded-xl border border-[var(--border-base)] flex items-center justify-between text-xs">
                      <div>
                        <span className="text-[10px] text-[var(--text-muted)] block">{locale === 'ar' ? 'سند القبض / الصرف المرتبط' : 'Payment Voucher'}</span>
                        <span className="font-mono font-semibold text-[var(--text-bright)]">
                          {type === 'Sales' ? (invoice.linked_receipt_voucher_id || (locale === 'ar' ? 'غير متوفر' : 'Not linked')) : (invoice.linked_payment_voucher_id || (locale === 'ar' ? 'غير متوفر' : 'Not linked'))}
                        </span>
                      </div>
                      {(type === 'Sales' ? invoice.linked_receipt_voucher_id : invoice.linked_payment_voucher_id) && (
                        <button
                          onClick={fetchLinkedVoucher}
                          className="px-2 py-1 bg-[var(--color-primary-light)] text-[var(--color-primary)] hover:bg-[var(--color-primary)]/20 border border-[var(--border-base)] rounded text-[11px] font-semibold cursor-pointer"
                        >
                          {locale === 'ar' ? 'عرض السند' : 'Open'}
                        </button>
                      )}
                    </div>

                    {/* Returns */}
                    <div className="p-3 bg-[var(--bg-base)] rounded-xl border border-[var(--border-base)] flex items-center justify-between text-xs">
                      <div>
                        <span className="text-[10px] text-[var(--text-muted)] block">{locale === 'ar' ? 'مستندات المرتجعات المرتبطة' : 'Linked Return Vouchers'}</span>
                        <span className="font-mono font-semibold text-[var(--text-bright)]">
                          {relatedReturns.length > 0 ? relatedReturns.map(r => r.return_no).join(', ') : (locale === 'ar' ? 'لا يوجد مرتجعات' : 'No returns')}
                        </span>
                      </div>
                      {relatedReturns.length > 0 && (
                        <div className="flex gap-1.5">
                          {relatedReturns.map(r => (
                            <button
                              key={r.return_no}
                              onClick={() => viewReturnDetails(r.return_no)}
                              className="px-2 py-1 bg-[var(--color-primary-light)] text-[var(--color-primary)] hover:bg-[var(--color-primary)]/20 border border-[var(--border-base)] rounded text-[11px] font-semibold cursor-pointer"
                            >
                              {r.return_no}
                            </button>
                          ))}
                        </div>
                      )}
                    </div>

                    {/* Journal Entries */}
                    <div className="p-3 bg-[var(--bg-base)] rounded-xl border border-[var(--border-base)] flex items-center justify-between text-xs">
                      <div>
                        <span className="text-[10px] text-[var(--text-muted)] block">{locale === 'ar' ? 'القيود اليومية المحاسبية' : 'Journal Entries (JVs)'}</span>
                        <span className="font-mono font-semibold text-[var(--text-bright)]">
                          {relatedJvs.length > 0 ? relatedJvs.map(j => `JV-${j.journal_id}`).join(', ') : (locale === 'ar' ? 'لا يوجد قيود يومية' : 'No JVs')}
                        </span>
                      </div>
                      {relatedJvs.length > 0 && (
                        <div className="flex gap-1.5">
                          {relatedJvs.map(j => (
                            <button
                              key={j.journal_id}
                              onClick={() => viewJvDetails(j.journal_id)}
                              className="px-2 py-1 bg-[var(--color-primary-light)] text-[var(--color-primary)] hover:bg-[var(--color-primary)]/20 border border-[var(--border-base)] rounded text-[11px] font-semibold cursor-pointer"
                            >
                              JV-{j.journal_id}
                            </button>
                          ))}
                        </div>
                      )}
                    </div>

                    {/* Inventory Movements */}
                    <div className="p-3 bg-[var(--bg-base)] rounded-xl border border-[var(--border-base)] space-y-2 text-xs">
                      <span className="text-[10px] text-[var(--text-muted)] block">{locale === 'ar' ? 'حركات المخزون والمستودع' : 'Inventory Movements'}</span>
                      {relatedMovements.length > 0 ? (
                        <div className="max-h-[120px] overflow-y-auto space-y-1 font-mono text-[10px] border-t border-[var(--border-base)] pt-1.5">
                          {relatedMovements.map(m => (
                            <div key={m.id} className="flex justify-between py-0.5 border-b border-[var(--border-base)]/50">
                              <span className="text-[var(--text-bright)] font-semibold truncate max-w-[150px]">{m.name_ar}</span>
                              <span className={m.quantity > 0 ? 'text-emerald-400' : 'text-rose-400'}>
                                {m.quantity > 0 ? '+' : ''}{m.quantity}
                              </span>
                            </div>
                          ))}
                        </div>
                      ) : (
                        <span className="font-semibold text-[var(--text-muted)] italic text-[11px]">
                          {locale === 'ar' ? 'لا يوجد حركات مخزون مسجلة' : 'No inventory movements logged'}
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                {/* Timeline Column */}
                <div className="space-y-4">
                  <h4 className="text-xs font-bold text-[var(--text-muted)] uppercase tracking-wider border-b border-[var(--border-base)] pb-1">
                    {locale === 'ar' ? 'سلسلة العمليات والخط الزمني' : 'Document Timeline History'}
                  </h4>

                  <div className="relative border-l border-[var(--border-base)] pl-4 ml-2 space-y-4 py-2 text-xs text-start">
                    {/* Invoice Created */}
                    <div className="relative">
                      <div className="absolute -left-[21px] mt-1 w-2.5 h-2.5 rounded-full bg-[var(--color-primary)] border-2 border-[var(--bg-base)]" />
                      <div className="font-semibold text-[var(--text-bright)]">{locale === 'ar' ? 'إنشاء الفاتورة وتثبيتها' : 'Invoice Created'}</div>
                      <div className="text-[10px] text-[var(--text-muted)] font-mono">{invoice.created_at || invoice.invoice_date}</div>
                    </div>

                    {/* Payment Received */}
                    {invoice.paid_amount > 0 && (
                      <div className="relative">
                        <div className="absolute -left-[21px] mt-1 w-2.5 h-2.5 rounded-full bg-emerald-400 border-2 border-[var(--bg-base)]" />
                        <div className="font-semibold text-[var(--text-bright)]">{locale === 'ar' ? 'سداد وقبض دفعة مالية' : 'Payment Logged'}</div>
                        <div className="text-[10px] text-[var(--text-muted)] font-mono">{invoice.payment_date || (locale === 'ar' ? 'تاريخ السداد المرفق' : 'Attached payment date')}</div>
                      </div>
                    )}

                    {/* Returns */}
                    {relatedReturns.map(r => (
                      <div key={r.return_no} className="relative">
                        <div className="absolute -left-[21px] mt-1 w-2.5 h-2.5 rounded-full bg-amber-400 border-2 border-[var(--bg-base)]" />
                        <div className="font-semibold text-[var(--text-bright)]">
                          {locale === 'ar' ? `معالجة مرتجع ${r.return_no}` : `Return Processed ${r.return_no}`}
                        </div>
                        <div className="text-[10px] text-[var(--text-muted)] font-mono">{r.return_date}</div>
                      </div>
                    ))}

                    {/* Cancelled */}
                    {invoice.payment_status === 'Cancelled' && (
                      <div className="relative">
                        <div className="absolute -left-[21px] mt-1 w-2.5 h-2.5 rounded-full bg-rose-500 border-2 border-[var(--bg-base)]" />
                        <div className="font-semibold text-rose-400">{locale === 'ar' ? 'إلغاء الفاتورة بالكامل' : 'Document Cancelled'}</div>
                      </div>
                    )}

                    {/* Prints logs */}
                    {relatedPrints.map(p => (
                      <div key={p.id} className="relative">
                        <div className="absolute -left-[21px] mt-1 w-2.5 h-2.5 rounded-full bg-blue-400 border-2 border-[var(--bg-base)]" />
                        <div className="font-semibold text-[var(--text-bright)]">
                          {locale === 'ar' ? `تمت الطباعة بواسطة ${p.operator}` : `Printed by ${p.operator}`}
                        </div>
                        <div className="text-[10px] text-[var(--text-muted)] font-mono">{p.created_at}</div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              {/* Items Table */}
              <div className="space-y-2">
                <h4 className="text-xs font-bold text-[var(--text-muted)] uppercase">{locale === 'ar' ? 'بنود الفاتورة' : 'Invoice Items'}</h4>
                <div className="border border-[var(--border-base)] rounded-lg overflow-hidden bg-[var(--bg-base)]">
                  <table className="w-full text-xs text-start">
                    <thead className="bg-[var(--bg-surface)] text-[var(--text-muted)] border-b border-[var(--border-base)]">
                      <tr>
                        <th className="py-2 px-3 text-start w-12">#</th>
                        <th className="py-2 px-3 text-start">{locale === 'ar' ? 'اسم الصنف' : 'Product Name'}</th>
                        <th className="py-2 px-3 text-center w-20">{locale === 'ar' ? 'الكمية' : 'Qty'}</th>
                        <th className="py-2 px-3 text-center w-20">{locale === 'ar' ? 'الوحدة' : 'Unit'}</th>
                        <th className="py-2 px-3 text-end w-28">{locale === 'ar' ? 'سعر الوحدة' : 'Unit Price'}</th>
                        <th className="py-2 px-3 text-end w-32">{locale === 'ar' ? 'الإجمالي' : 'Subtotal'}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[var(--border-base)]">
                      {items.map((item, idx) => (
                        <tr key={idx} className="hover:bg-[var(--bg-surface)]/30 transition-all font-mono">
                          <td className="p-3 text-start text-[var(--text-muted)]">{idx + 1}</td>
                          <td className="p-3 text-start font-sans text-sm text-[var(--text-bright)] font-medium">
                            {locale === 'ar' ? item.name_ar : item.name_en}
                          </td>
                          <td className="p-3 text-center text-[var(--text-bright)]">{item.quantity}</td>
                          <td className="p-3 text-center text-[var(--text-muted)] font-sans">{item.unit_used}</td>
                          <td className="p-3 text-end text-[var(--text-bright)]">{item.unit_price.toFixed(2)} {invoice.currency === 'ILS' ? '₪' : '$'}</td>
                          <td className="p-3 text-end font-bold text-[var(--text-bright)]">{(item.quantity * item.unit_price).toFixed(2)} {invoice.currency === 'ILS' ? '₪' : '$'}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Summary and payment details */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6 pt-4 border-t border-[var(--border-base)]">

                {/* Related Voucher Links */}
                <div className="space-y-4">
                  <h4 className="text-xs font-bold text-[var(--text-muted)] uppercase">{locale === 'ar' ? 'المستندات المحاسبية المرتبطة' : 'Linked Records'}</h4>

                  {/* Linked Voucher card */}
                  {(type === 'Sales' ? invoice.linked_receipt_voucher_id : invoice.linked_payment_voucher_id) ? (
                    <div className="p-4 rounded-xl border border-[var(--border-base)] bg-[var(--bg-base)] flex items-center justify-between">
                      <div className="space-y-1">
                        <span className="text-[10px] font-bold text-[var(--color-primary)] uppercase block">
                          {type === 'Sales' ? (locale === 'ar' ? 'سند القبض التلقائي' : 'Auto Receipt Voucher') : (locale === 'ar' ? 'سند الصرف التلقائي' : 'Auto Payment Voucher')}
                        </span>
                        <span className="font-mono text-sm font-semibold text-[var(--text-bright)]">
                          {type === 'Sales' ? invoice.linked_receipt_voucher_id : invoice.linked_payment_voucher_id}
                        </span>
                      </div>
                      <div className="flex gap-2">
                        <button
                          onClick={fetchLinkedVoucher}
                          disabled={loadingVoucher}
                          className="px-3 py-1.5 rounded-lg border border-[var(--border-base)] hover:bg-[var(--bg-hover)] text-xs text-[var(--color-primary)] font-semibold cursor-pointer transition-all flex items-center gap-1 disabled:opacity-50"
                        >
                          <Eye size={12} />
                          <span>{locale === 'ar' ? 'فتح السند' : 'Open Voucher'}</span>
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="p-4 rounded-xl border border-dashed border-[var(--border-base)] text-center text-xs text-[var(--text-muted)] italic">
                      {locale === 'ar' ? 'لا يوجد سند قبض أو صرف مرتبط (فاتورة غير مدفوعة)' : 'No payment vouchers linked (Unpaid invoice)'}
                    </div>
                  )}

                  {/* Payment Info Card */}
                  {invoice.paid_amount > 0 && (
                    <div className="p-4 rounded-xl border border-[var(--border-base)] bg-[var(--bg-base)]/50 space-y-2 text-xs">
                      <div className="flex justify-between">
                        <span className="text-[var(--text-muted)]">{locale === 'ar' ? 'حساب الدفع:' : 'Payment Account:'}</span>
                        <span className="font-semibold text-[var(--text-bright)]">{invoice.payment_account === '1001' ? (locale === 'ar' ? 'الصندوق / Cashbox' : 'Cashbox') : (invoice.payment_account === '1002' ? (locale === 'ar' ? 'البنك / Bank' : 'Bank') : invoice.payment_account)}</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-[var(--text-muted)]">{locale === 'ar' ? 'تاريخ الدفع:' : 'Payment Date:'}</span>
                        <span className="font-semibold text-[var(--text-bright)]">{invoice.payment_date ? invoice.payment_date.split(' ')[0] : '-'}</span>
                      </div>
                      {invoice.payment_notes && (
                        <div className="border-t border-[var(--border-base)] pt-2 mt-2">
                          <span className="text-[var(--text-muted)] block mb-1">{locale === 'ar' ? 'ملاحظات الدفع:' : 'Payment Notes:'}</span>
                          <p className="text-[var(--text-bright)] italic font-sans">{invoice.payment_notes}</p>
                        </div>
                      )}
                    </div>
                  )}
                </div>

                {/* Pricing summary */}
                <div className="space-y-2 font-mono text-end max-w-sm ml-auto w-full text-sm">
                  <div className="flex justify-between text-[var(--text-muted)]">
                    <span>{locale === 'ar' ? 'المجموع الفرعي:' : 'Subtotal:'}</span>
                    <span>{invoice.subtotal.toFixed(2)} {invoice.currency === 'ILS' ? '₪' : '$'}</span>
                  </div>
                  {invoice.discount > 0 && (
                    <div className="flex justify-between text-[var(--text-muted)]">
                      <span>{locale === 'ar' ? 'الخصم:' : 'Discount:'}</span>
                      <span>-{invoice.discount.toFixed(2)} {invoice.currency === 'ILS' ? '₪' : '$'}</span>
                    </div>
                  )}
                  <div className="flex justify-between text-[var(--text-muted)]">
                    <span>{locale === 'ar' ? `الضريبة (${(invoice.tax_rate*100).toFixed(0)}%):` : `VAT (${(invoice.tax_rate*100).toFixed(0)}%):`}</span>
                    <span>{invoice.tax.toFixed(2)} {invoice.currency === 'ILS' ? '₪' : '$'}</span>
                  </div>

                  <div className="flex justify-between text-lg font-bold text-[var(--text-bright)] border-t border-[var(--border-base)] pt-2">
                    <span>{locale === 'ar' ? 'الإجمالي النهائي:' : 'Grand Total:'}</span>
                    <span>{invoice.grand_total.toFixed(2)} {invoice.currency === 'ILS' ? '₪' : '$'}</span>
                  </div>

                  <div className="flex justify-between text-emerald-400 font-semibold border-t border-dashed border-[var(--border-base)] pt-2">
                    <span>{locale === 'ar' ? 'المبلغ المدفوع:' : 'Paid Amount:'}</span>
                    <span>{invoice.paid_amount.toFixed(2)} {invoice.currency === 'ILS' ? '₪' : '$'}</span>
                  </div>

                  <div className="flex justify-between text-rose-400 font-semibold">
                    <span>{locale === 'ar' ? 'المبلغ المتبقي:' : 'Remaining Balance:'}</span>
                    <span>{invoice.remaining_amount.toFixed(2)} {invoice.currency === 'ILS' ? '₪' : '$'}</span>
                  </div>
                </div>
              </div>

              {/* Rebrand Ownership & Development Print Footer */}
              <div className="border-t border-dashed border-[var(--border-base)] pt-4 mt-6 text-center text-xs space-y-1 font-sans text-[var(--text-muted)]">
                <p className="font-bold text-[var(--text-bright)]">{locale === 'ar' ? 'نظام البركة المحاسبي' : 'Al-Barakah Accounting System'}</p>
                <p className="text-[10px]">{locale === 'ar' ? 'تم تطوير النظام بواسطة' : 'System developed by'}</p>
                <p className="text-[10px] font-bold text-[var(--text-bright)]">{locale === 'ar' ? 'شركة الرزاق الاستثمارية' : 'Al-Razzaq Investment Company'}</p>
              </div>
            </>
          )}
        </div>

        {/* Footer Actions */}
        <div className="p-4 border-t border-[var(--border-base)] flex justify-between bg-[var(--bg-base)] no-print">
          <div>
            {onEdit && invoice && (
              <button
                onClick={() => onEdit(invoiceNo, type)}
                className="px-4 py-2 rounded-lg bg-[var(--color-primary)] hover:bg-[var(--color-primary-hover)] text-[var(--bg-base)] text-sm font-semibold transition-all cursor-pointer"
              >
                {locale === 'ar' ? 'تعديل الفاتورة' : 'Edit Invoice'}
              </button>
            )}
          </div>
          <div className="flex gap-2">
            <button
              onClick={onClose}
              className="px-4 py-2 rounded-lg border border-[var(--border-base)] text-sm text-[var(--text-muted)] hover:bg-[var(--bg-hover)] transition-all cursor-pointer"
            >
              {locale === 'ar' ? 'إغلاق' : 'Close'}
            </button>
            {invoice && (
              <button
                onClick={() => window.print()}
                className="px-4 py-2 rounded-lg bg-[var(--bg-hover)] hover:bg-[var(--bg-hover)] text-sm text-[var(--text-bright)] font-semibold transition-all cursor-pointer flex items-center gap-1.5"
              >
                <Printer size={16} />
                <span>{locale === 'ar' ? 'طباعة الفاتورة' : 'Print Invoice'}</span>
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Sub-modal for Linked Voucher details display */}
      {showVoucherModal && linkedVoucher && (
        <div className="fixed inset-0 bg-black/90 backdrop-blur-md z-50 flex items-center justify-center p-4 overflow-y-auto no-print">
          <div className="bg-[var(--bg-surface)] border border-[var(--border-base)] rounded-xl max-w-lg w-full shadow-2xl animate-scaleIn">
            <div className="p-4 border-b border-[var(--border-base)] flex items-center justify-between bg-[var(--bg-base)]">
              <h4 className="font-bold text-[var(--text-bright)]">
                {type === 'Sales' ? (locale === 'ar' ? 'سند القبض' : 'Receipt Voucher') : (locale === 'ar' ? 'سند الصرف' : 'Payment Voucher')}
              </h4>
              <button onClick={() => setShowVoucherModal(false)} className="text-[var(--text-muted)] text-xl">&times;</button>
            </div>

            {/* Voucher Print Layout */}
            <div className="p-8 bg-white text-black font-sans text-start text-xs space-y-6">
              {linkedVoucher.missing ? (
                <div className="space-y-4">
                  <div className="flex justify-between border-b pb-4">
                    <div>
                      <h2 className="text-lg font-bold">{settings['Company Name Arabic'] || 'سند مالي'}</h2>
                      <p>{settings['Company Address Arabic'] || 'شركة المقر'}</p>
                    </div>
                    <div className="text-end">
                      <h3 className="text-sm font-bold text-gray-800 font-mono">{linkedVoucher.ref_no}</h3>
                    </div>
                  </div>
                  <div className="p-4 border border-amber-300 bg-amber-50 text-amber-900 rounded">
                    {linkedVoucher.notes}
                  </div>
                </div>
              ) : (
                <>
                  <div className="flex justify-between border-b pb-4">
                    <div>
                      <h2 className="text-lg font-bold">{settings['Company Name Arabic'] || 'سند مالي'}</h2>
                      <p>{settings['Company Address Arabic'] || 'شركة المقر'}</p>
                    </div>
                    <div className="text-end">
                      <h3 className="text-sm font-bold text-gray-800 font-mono">{linkedVoucher.ref_no}</h3>
                      <p>{String(linkedVoucher.transaction_date || '').split(' ')[0]}</p>
                    </div>
                  </div>

                  <div className="space-y-4">
                    <div className="text-center font-bold text-base py-1 border-y uppercase bg-gray-50">
                      {type === 'Sales' ? (locale === 'ar' ? 'سند قبض مالي' : 'Receipt Voucher') : (locale === 'ar' ? 'سند صرف مالي' : 'Payment Voucher')}
                    </div>

                    <div className="grid grid-cols-2 gap-4">
                      <p><span className="font-semibold">{locale === 'ar' ? 'استلمنا من السيد/ة:' : 'Received From:'}</span> {linkedVoucher.party_name}</p>
                      <p><span className="font-semibold">{locale === 'ar' ? 'الحساب المالي:' : 'Account Code:'}</span> {linkedVoucher.account_code}</p>
                      <p><span className="font-semibold">{locale === 'ar' ? 'المبلغ الرقمي:' : 'Amount:'}</span> <span className="font-bold font-mono text-sm">{Number(linkedVoucher.amount || 0).toFixed(2)} {linkedVoucher.currency === 'ILS' ? '₪' : '$'}</span></p>
                      <p><span className="font-semibold">{locale === 'ar' ? 'معادل العملة:' : 'Rate:'}</span> {linkedVoucher.exchange_rate} ₪</p>
                    </div>

                    <div className="p-3 bg-gray-50 border rounded italic font-serif">
                      {linkedVoucher.notes}
                    </div>
                  </div>

                  <div className="flex justify-between pt-12 text-[10px] border-t border-dashed">
                    <div className="text-center w-[40%] border-t pt-1 border-dashed">
                      {locale === 'ar' ? 'توقيع المستلم' : 'Receiver Signature'}
                    </div>
                    <div className="text-center w-[40%] border-t pt-1 border-dashed">
                      {locale === 'ar' ? 'أمين الصندوق' : 'Cashbox Keeper'}
                    </div>
                  </div>
                </>
              )}
            </div>

            <div className="p-4 border-t border-[var(--border-base)] flex justify-end gap-3 bg-[var(--bg-base)]">
              <button
                onClick={() => setShowVoucherModal(false)}
                className="px-4 py-2 border border-[var(--border-base)] rounded-lg text-sm text-[var(--text-muted)] hover:bg-[var(--bg-hover)] transition-all cursor-pointer"
              >
                {locale === 'ar' ? 'إغلاق' : 'Close'}
              </button>
              <button
                onClick={handlePrintVoucher}
                className="px-4 py-2 bg-[var(--color-primary)] hover:bg-[var(--color-primary-hover)] text-[var(--bg-base)] text-sm font-semibold transition-all cursor-pointer flex items-center gap-1.5"
              >
                <Printer size={14} />
                <span>{locale === 'ar' ? 'طباعة السند' : 'Print'}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Sub-modal for Linked Return display */}
      {showReturnModal && selectedReturn && (
        <div className="fixed inset-0 bg-black/90 backdrop-blur-md z-50 flex items-center justify-center p-4 overflow-y-auto no-print">
          <div className="bg-[var(--bg-surface)] border border-[var(--border-base)] rounded-xl max-w-2xl w-full shadow-2xl animate-scaleIn">
            <div className="p-4 border-b border-[var(--border-base)] flex items-center justify-between bg-[var(--bg-base)]">
              <h4 className="font-bold text-[var(--text-bright)]">
                {locale === 'ar' ? 'سند مرتجع مبيعات/مشتريات' : 'Return Voucher Details'}
              </h4>
              <button onClick={() => setShowReturnModal(false)} className="text-[var(--text-muted)] text-xl">&times;</button>
            </div>

            <div className="p-6 bg-white text-black font-sans text-start text-xs space-y-6 max-h-[70vh] overflow-y-auto">
              <div className="flex justify-between border-b pb-4">
                <div>
                  <h2 className="text-lg font-bold">{settings['Company Name Arabic'] || 'مرتجع مالي'}</h2>
                  <p>{settings['Company Address Arabic'] || ''}</p>
                </div>
                <div className="text-end">
                  <h3 className="text-sm font-bold text-gray-800 font-mono">{selectedReturn.returnInvoice.return_no}</h3>
                  <p>{selectedReturn.returnInvoice.return_date}</p>
                </div>
              </div>

              <div className="space-y-4">
                <div className="text-center font-bold text-sm py-1 border-y uppercase bg-gray-50">
                  {locale === 'ar' ? 'تفاصيل بنود المرتجع' : 'Return Line Items'}
                </div>

                <table className="w-full text-xs text-left border-collapse">
                  <thead>
                    <tr className="bg-gray-100 border-b">
                      <th className="p-2">#</th>
                      <th className="p-2">{locale === 'ar' ? 'الصنف' : 'Product'}</th>
                      <th className="p-2 text-center">{locale === 'ar' ? 'الكمية المرجعة' : 'Return Qty'}</th>
                      <th className="p-2 text-end">{locale === 'ar' ? 'السعر' : 'Price'}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {(selectedReturn.items || []).map((item: any, idx: number) => (
                      <tr key={idx} className="border-b">
                        <td className="p-2">{idx + 1}</td>
                        <td className="p-2">{locale === 'ar' ? item.name_ar : item.name_en}</td>
                        <td className="p-2 text-center font-mono">{item.quantity}</td>
                        <td className="p-2 text-end font-mono">{(item.unit_price || 0).toFixed(2)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>

                <div className="text-end font-bold text-sm">
                  {locale === 'ar' ? 'قيمة التعويض الكلي:' : 'Total Refund:'} {selectedReturn.returnInvoice.grand_total.toFixed(2)} {invoice.currency === 'ILS' ? '₪' : '$'}
                </div>
              </div>
            </div>

            <div className="p-4 border-t border-[var(--border-base)] flex justify-end bg-[var(--bg-base)]">
              <button
                onClick={() => setShowReturnModal(false)}
                className="px-4 py-2 border border-[var(--border-base)] rounded-lg text-sm text-[var(--text-muted)] hover:bg-[var(--bg-hover)] transition-all cursor-pointer"
              >
                {locale === 'ar' ? 'إغلاق' : 'Close'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Sub-modal for JV Details display */}
      {showJvModal && selectedJv && (
        <div className="fixed inset-0 bg-black/90 backdrop-blur-md z-50 flex items-center justify-center p-4 overflow-y-auto no-print">
          <div className="bg-[var(--bg-surface)] border border-[var(--border-base)] rounded-xl max-w-2xl w-full shadow-2xl animate-scaleIn">
            <div className="p-4 border-b border-[var(--border-base)] flex items-center justify-between bg-[var(--bg-base)]">
              <h4 className="font-bold text-[var(--text-bright)]">
                {locale === 'ar' ? 'القيد المحاسبي المولد' : 'Accounting Journal Entry'}
              </h4>
              <button onClick={() => setShowJvModal(false)} className="text-[var(--text-muted)] text-xl">&times;</button>
            </div>

            <div className="p-6 bg-white text-black font-sans text-start text-xs space-y-6 max-h-[70vh] overflow-y-auto">
              <div className="flex justify-between border-b pb-4">
                <div>
                  <h2 className="text-lg font-bold">{locale === 'ar' ? 'قيد محاسبي آلي' : 'Auto Journal Entry'}</h2>
                  <p>{selectedJv.description}</p>
                </div>
                <div className="text-end font-mono">
                  <h3 className="text-sm font-bold text-gray-800">JV-{selectedJv.journal_id}</h3>
                  <p>{selectedJv.entry_date.split(/[T ]/)[0]}</p>
                </div>
              </div>

              <div className="space-y-4">
                <table className="w-full text-xs text-left border-collapse">
                  <thead>
                    <tr className="bg-gray-100 border-b">
                      <th className="p-2">{locale === 'ar' ? 'كود الحساب' : 'Account'}</th>
                      <th className="p-2">{locale === 'ar' ? 'اسم الحساب' : 'Account Name'}</th>
                      <th className="p-2 text-end">{locale === 'ar' ? 'مدين' : 'Debit'}</th>
                      <th className="p-2 text-end">{locale === 'ar' ? 'دائن' : 'Credit'}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {(selectedJv.lines || []).map((line: any, idx: number) => (
                      <tr key={idx} className="border-b font-mono">
                        <td className="p-2">{line.account_code}</td>
                        <td className="p-2 font-sans">{locale === 'ar' ? line.name_ar : line.name_en}</td>
                        <td className="p-2 text-end text-emerald-600">{line.debit > 0 ? line.debit.toFixed(2) : '-'}</td>
                        <td className="p-2 text-end text-rose-600">{line.credit > 0 ? line.credit.toFixed(2) : '-'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="p-4 border-t border-[var(--border-base)] flex justify-end bg-[var(--bg-base)]">
              <button
                onClick={() => setShowJvModal(false)}
                className="px-4 py-2 border border-[var(--border-base)] rounded-lg text-sm text-[var(--text-muted)] hover:bg-[var(--bg-hover)] transition-all cursor-pointer"
              >
                {locale === 'ar' ? 'إغلاق' : 'Close'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
