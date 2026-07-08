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

  useEffect(() => {
    fetchInvoiceDetails();
    fetchSettings();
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
      <div className="bg-[#161b22] border border-[#30363d] rounded-xl max-w-4xl w-full shadow-2xl animate-scaleIn flex flex-col my-8">

        {/* Header */}
        <div className="p-4 border-b border-[#30363d] flex items-center justify-between bg-[#0d1117]">
          <h3 className="text-md font-bold text-[#f0f6fc] flex items-center gap-2">
            <FileText size={18} className="text-teal-400" />
            <span>{type === 'Sales' ? (locale === 'ar' ? 'تفاصيل فاتورة المبيعات' : 'Sales Invoice Details') : (locale === 'ar' ? 'تفاصيل فاتورة المشتريات' : 'Purchase Invoice Details')}</span>
            <span className="font-mono text-sm text-[#8b949e]">({invoiceNo})</span>
          </h3>
          <button
            onClick={onClose}
            className="text-[#8b949e] hover:text-[#f0f6fc] text-xl cursor-pointer focus:outline-none"
          >
            <X size={20} />
          </button>
        </div>

        {/* Modal Body */}
        <div className="p-6 overflow-y-auto flex-1 max-h-[75vh] space-y-6 text-start">
          {loading ? (
            <div className="py-20 flex flex-col items-center justify-center gap-3 text-[#8b949e]">
              <Loader2 size={32} className="animate-spin text-teal-400" />
              <span>{locale === 'ar' ? 'جاري تحميل التفاصيل...' : 'Loading invoice details...'}</span>
            </div>
          ) : error ? (
            <div className="p-6 text-center text-red-400 space-y-2">
              <ShieldAlert size={48} className="mx-auto text-red-500/80 mb-2" />
              <p className="font-semibold text-lg">{error}</p>
              <button onClick={fetchInvoiceDetails} className="px-4 py-2 bg-[#30363d] hover:bg-[#21262d] rounded-lg text-xs text-[#f0f6fc] transition-all">
                {locale === 'ar' ? 'إعادة المحاولة' : 'Retry'}
              </button>
            </div>
          ) : !invoice ? (
            <div className="p-12 text-center text-[#8b949e]">
              {locale === 'ar' ? 'لم يتم العثور على الفاتورة.' : 'Invoice not found.'}
            </div>
          ) : (
            <>
              {/* Document Overview Header Cards */}
              <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                <div className="p-4 bg-[#0d1117] rounded-xl border border-[#30363d] space-y-1">
                  <span className="text-[10px] font-bold text-[#8b949e] uppercase block">{locale === 'ar' ? 'تاريخ الفاتورة' : 'Invoice Date'}</span>
                  <div className="text-sm font-semibold text-[#f0f6fc] flex items-center gap-1.5">
                    <Calendar size={14} className="text-[#8b949e]" />
                    <span>{invoice.invoice_date.split(' ')[0]}</span>
                  </div>
                </div>

                <div className="p-4 bg-[#0d1117] rounded-xl border border-[#30363d] space-y-1">
                  <span className="text-[10px] font-bold text-[#8b949e] uppercase block">{type === 'Sales' ? (locale === 'ar' ? 'العميل' : 'Customer') : (locale === 'ar' ? 'المورد' : 'Supplier')}</span>
                  <div className="text-sm font-semibold text-[#f0f6fc] flex items-center gap-1.5">
                    <User size={14} className="text-[#8b949e]" />
                    <span className="truncate">{type === 'Sales' ? invoice.customer_name : invoice.supplier_name}</span>
                  </div>
                </div>

                <div className="p-4 bg-[#0d1117] rounded-xl border border-[#30363d] space-y-1">
                  <span className="text-[10px] font-bold text-[#8b949e] uppercase block">{locale === 'ar' ? 'طريقة الدفع' : 'Payment Type'}</span>
                  <div className="text-sm font-semibold text-[#f0f6fc] flex items-center gap-1.5">
                    <Wallet size={14} className="text-[#8b949e]" />
                    <span>{getPaymentTypeLabel(invoice.payment_type)}</span>
                  </div>
                </div>

                <div className="p-4 bg-[#0d1117] rounded-xl border border-[#30363d] space-y-1">
                  <span className="text-[10px] font-bold text-[#8b949e] uppercase block">{locale === 'ar' ? 'حالة السداد' : 'Payment Status'}</span>
                  <div className="pt-0.5">
                    {getStatusBadge(invoice.payment_status || 'Unpaid')}
                  </div>
                </div>
              </div>

              {/* Items Table */}
              <div className="space-y-2">
                <h4 className="text-xs font-bold text-[#8b949e] uppercase">{locale === 'ar' ? 'بنود الفاتورة' : 'Invoice Items'}</h4>
                <div className="border border-[#30363d] rounded-lg overflow-hidden bg-[#0d1117]">
                  <table className="w-full text-xs text-start">
                    <thead className="bg-[#161b22] text-[#8b949e] border-b border-[#30363d]">
                      <tr>
                        <th className="py-2 px-3 text-start w-12">#</th>
                        <th className="py-2 px-3 text-start">{locale === 'ar' ? 'اسم الصنف' : 'Product Name'}</th>
                        <th className="py-2 px-3 text-center w-20">{locale === 'ar' ? 'الكمية' : 'Qty'}</th>
                        <th className="py-2 px-3 text-center w-20">{locale === 'ar' ? 'الوحدة' : 'Unit'}</th>
                        <th className="py-2 px-3 text-end w-28">{locale === 'ar' ? 'سعر الوحدة' : 'Unit Price'}</th>
                        <th className="py-2 px-3 text-end w-32">{locale === 'ar' ? 'الإجمالي' : 'Subtotal'}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#21262d]">
                      {items.map((item, idx) => (
                        <tr key={idx} className="hover:bg-[#161b22]/30 transition-all font-mono">
                          <td className="p-3 text-start text-[#8b949e]">{idx + 1}</td>
                          <td className="p-3 text-start font-sans text-sm text-[#f0f6fc] font-medium">
                            {locale === 'ar' ? item.name_ar : item.name_en}
                          </td>
                          <td className="p-3 text-center text-[#f0f6fc]">{item.quantity}</td>
                          <td className="p-3 text-center text-[#8b949e] font-sans">{item.unit_used}</td>
                          <td className="p-3 text-end text-[#f0f6fc]">{item.unit_price.toFixed(2)} {invoice.currency === 'ILS' ? '₪' : '$'}</td>
                          <td className="p-3 text-end font-bold text-[#f0f6fc]">{(item.quantity * item.unit_price).toFixed(2)} {invoice.currency === 'ILS' ? '₪' : '$'}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Summary and payment details */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6 pt-4 border-t border-[#30363d]">

                {/* Related Voucher Links */}
                <div className="space-y-4">
                  <h4 className="text-xs font-bold text-[#8b949e] uppercase">{locale === 'ar' ? 'المستندات المحاسبية المرتبطة' : 'Linked Records'}</h4>

                  {/* Linked Voucher card */}
                  {(type === 'Sales' ? invoice.linked_receipt_voucher_id : invoice.linked_payment_voucher_id) ? (
                    <div className="p-4 rounded-xl border border-[#30363d] bg-[#0d1117] flex items-center justify-between">
                      <div className="space-y-1">
                        <span className="text-[10px] font-bold text-teal-400 uppercase block">
                          {type === 'Sales' ? (locale === 'ar' ? 'سند القبض التلقائي' : 'Auto Receipt Voucher') : (locale === 'ar' ? 'سند الصرف التلقائي' : 'Auto Payment Voucher')}
                        </span>
                        <span className="font-mono text-sm font-semibold text-[#f0f6fc]">
                          {type === 'Sales' ? invoice.linked_receipt_voucher_id : invoice.linked_payment_voucher_id}
                        </span>
                      </div>
                      <div className="flex gap-2">
                        <button
                          onClick={fetchLinkedVoucher}
                          disabled={loadingVoucher}
                          className="px-3 py-1.5 rounded-lg border border-[#30363d] hover:bg-[#21262d] text-xs text-teal-400 font-semibold cursor-pointer transition-all flex items-center gap-1 disabled:opacity-50"
                        >
                          <Eye size={12} />
                          <span>{locale === 'ar' ? 'فتح السند' : 'Open Voucher'}</span>
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="p-4 rounded-xl border border-dashed border-[#30363d] text-center text-xs text-[#8b949e] italic">
                      {locale === 'ar' ? 'لا يوجد سند قبض أو صرف مرتبط (فاتورة غير مدفوعة)' : 'No payment vouchers linked (Unpaid invoice)'}
                    </div>
                  )}

                  {/* Payment Info Card */}
                  {invoice.paid_amount > 0 && (
                    <div className="p-4 rounded-xl border border-[#30363d] bg-[#0d1117]/50 space-y-2 text-xs">
                      <div className="flex justify-between">
                        <span className="text-[#8b949e]">{locale === 'ar' ? 'حساب الدفع:' : 'Payment Account:'}</span>
                        <span className="font-semibold text-[#f0f6fc]">{invoice.payment_account === '1001' ? (locale === 'ar' ? 'الصندوق / Cashbox' : 'Cashbox') : (invoice.payment_account === '1002' ? (locale === 'ar' ? 'البنك / Bank' : 'Bank') : invoice.payment_account)}</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-[#8b949e]">{locale === 'ar' ? 'تاريخ الدفع:' : 'Payment Date:'}</span>
                        <span className="font-semibold text-[#f0f6fc]">{invoice.payment_date ? invoice.payment_date.split(' ')[0] : '-'}</span>
                      </div>
                      {invoice.payment_notes && (
                        <div className="border-t border-[#30363d] pt-2 mt-2">
                          <span className="text-[#8b949e] block mb-1">{locale === 'ar' ? 'ملاحظات الدفع:' : 'Payment Notes:'}</span>
                          <p className="text-[#f0f6fc] italic font-sans">{invoice.payment_notes}</p>
                        </div>
                      )}
                    </div>
                  )}
                </div>

                {/* Pricing summary */}
                <div className="space-y-2 font-mono text-end max-w-sm ml-auto w-full text-sm">
                  <div className="flex justify-between text-[#8b949e]">
                    <span>{locale === 'ar' ? 'المجموع الفرعي:' : 'Subtotal:'}</span>
                    <span>{invoice.subtotal.toFixed(2)} {invoice.currency === 'ILS' ? '₪' : '$'}</span>
                  </div>
                  {invoice.discount > 0 && (
                    <div className="flex justify-between text-[#8b949e]">
                      <span>{locale === 'ar' ? 'الخصم:' : 'Discount:'}</span>
                      <span>-{invoice.discount.toFixed(2)} {invoice.currency === 'ILS' ? '₪' : '$'}</span>
                    </div>
                  )}
                  <div className="flex justify-between text-[#8b949e]">
                    <span>{locale === 'ar' ? `الضريبة (${(invoice.tax_rate*100).toFixed(0)}%):` : `VAT (${(invoice.tax_rate*100).toFixed(0)}%):`}</span>
                    <span>{invoice.tax.toFixed(2)} {invoice.currency === 'ILS' ? '₪' : '$'}</span>
                  </div>

                  <div className="flex justify-between text-lg font-bold text-[#f0f6fc] border-t border-[#30363d] pt-2">
                    <span>{locale === 'ar' ? 'الإجمالي النهائي:' : 'Grand Total:'}</span>
                    <span>{invoice.grand_total.toFixed(2)} {invoice.currency === 'ILS' ? '₪' : '$'}</span>
                  </div>

                  <div className="flex justify-between text-emerald-400 font-semibold border-t border-dashed border-[#30363d] pt-2">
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
              <div className="border-t border-dashed border-[#30363d] pt-4 mt-6 text-center text-xs space-y-1 font-sans text-[#8b949e]">
                <p className="font-bold text-[#f0f6fc]">{locale === 'ar' ? 'نظام البركة المحاسبي' : 'Al-Barakah Accounting System'}</p>
                <p className="text-[10px]">{locale === 'ar' ? 'تم تطوير النظام بواسطة' : 'System developed by'}</p>
                <p className="text-[10px] font-bold text-[#f0f6fc]">{locale === 'ar' ? 'شركة الرزاق الاستثمارية' : 'Al-Razzaq Investment Company'}</p>
              </div>
            </>
          )}
        </div>

        {/* Footer Actions */}
        <div className="p-4 border-t border-[#30363d] flex justify-between bg-[#0d1117] no-print">
          <div>
            {onEdit && invoice && (
              <button
                onClick={() => onEdit(invoiceNo, type)}
                className="px-4 py-2 rounded-lg bg-teal-400 hover:bg-teal-300 text-[#0d1117] text-sm font-semibold transition-all cursor-pointer"
              >
                {locale === 'ar' ? 'تعديل الفاتورة' : 'Edit Invoice'}
              </button>
            )}
          </div>
          <div className="flex gap-2">
            <button
              onClick={onClose}
              className="px-4 py-2 rounded-lg border border-[#30363d] text-sm text-[#8b949e] hover:bg-[#21262d] transition-all cursor-pointer"
            >
              {locale === 'ar' ? 'إغلاق' : 'Close'}
            </button>
            {invoice && (
              <button
                onClick={() => window.print()}
                className="px-4 py-2 rounded-lg bg-[#21262d] hover:bg-[#30363d] text-sm text-[#f0f6fc] font-semibold transition-all cursor-pointer flex items-center gap-1.5"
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
          <div className="bg-[#161b22] border border-[#30363d] rounded-xl max-w-lg w-full shadow-2xl animate-scaleIn">
            <div className="p-4 border-b border-[#30363d] flex items-center justify-between bg-[#0d1117]">
              <h4 className="font-bold text-[#f0f6fc]">
                {type === 'Sales' ? (locale === 'ar' ? 'سند القبض' : 'Receipt Voucher') : (locale === 'ar' ? 'سند الصرف' : 'Payment Voucher')}
              </h4>
              <button onClick={() => setShowVoucherModal(false)} className="text-[#8b949e] text-xl">&times;</button>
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

            <div className="p-4 border-t border-[#30363d] flex justify-end gap-3 bg-[#0d1117]">
              <button
                onClick={() => setShowVoucherModal(false)}
                className="px-4 py-2 border border-[#30363d] rounded-lg text-sm text-[#8b949e] hover:bg-[#21262d] transition-all cursor-pointer"
              >
                {locale === 'ar' ? 'إغلاق' : 'Close'}
              </button>
              <button
                onClick={handlePrintVoucher}
                className="px-4 py-2 bg-teal-400 hover:bg-teal-300 text-[#0d1117] text-sm font-semibold transition-all cursor-pointer flex items-center gap-1.5"
              >
                <Printer size={14} />
                <span>{locale === 'ar' ? 'طباعة السند' : 'Print'}</span>
              </button>
            </div>
          </div>
        </div>
      )}

    </div>
  );
}
