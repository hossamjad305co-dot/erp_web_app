'use client';

import React, { useState } from 'react';
import { useTranslation } from './rtl-provider';
import { useToast } from './toast-provider';
import { X, FileText, Calendar, User, Wallet, Eye, Printer, ShieldAlert, ArrowRight } from 'lucide-react';

interface RecycleBinPreviewProps {
  record: any; // DeletedRecord
  onClose: () => void;
  onRestore?: (id: number) => void;
}

export function RecycleBinPreviewModal({ record, onClose, onRestore }: RecycleBinPreviewProps) {
  const { locale, t } = useTranslation();
  
  React.useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onClose]);
  
  let snapshot: any = null;
  try {
    if (record.json_snapshot) {
      snapshot = JSON.parse(record.json_snapshot);
    }
  } catch (err) {
    console.error('Error parsing snapshot JSON:', err);
  }

  const renderInvoicePreview = (data: any, isSales: boolean) => {
    if (!data) return null;
    const items = data.items || [];
    return (
      <div className="space-y-6">
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          <div className="p-3 bg-[var(--bg-base)] rounded-xl border border-[var(--border-base)]">
            <span className="text-[10px] font-bold text-[var(--text-muted)] uppercase block">{locale === 'ar' ? 'تاريخ الفاتورة' : 'Invoice Date'}</span>
            <span className="text-sm font-semibold text-[var(--text-bright)]">{data.invoice_date?.split(' ')[0] || data.created_at?.split('T')[0]}</span>
          </div>
          <div className="p-3 bg-[var(--bg-base)] rounded-xl border border-[var(--border-base)]">
            <span className="text-[10px] font-bold text-[var(--text-muted)] uppercase block">{isSales ? (locale === 'ar' ? 'العميل' : 'Customer') : (locale === 'ar' ? 'المورد' : 'Supplier')}</span>
            <span className="text-sm font-semibold text-[var(--text-bright)]">{isSales ? (data.customer_name || `ID: ${data.customer_id}`) : (data.supplier_name || `ID: ${data.supplier_id}`)}</span>
          </div>
          <div className="p-3 bg-[var(--bg-base)] rounded-xl border border-[var(--border-base)]">
            <span className="text-[10px] font-bold text-[var(--text-muted)] uppercase block">{locale === 'ar' ? 'طريقة الدفع' : 'Payment Type'}</span>
            <span className="text-sm font-semibold text-[var(--text-bright)]">{data.payment_type || 'Credit'}</span>
          </div>
          <div className="p-3 bg-[var(--bg-base)] rounded-xl border border-[var(--border-base)]">
            <span className="text-[10px] font-bold text-[var(--text-muted)] uppercase block">{locale === 'ar' ? 'الإجمالي النهائي' : 'Grand Total'}</span>
            <span className="text-sm font-semibold text-teal-400 font-mono">{(data.grand_total || 0).toFixed(2)} {data.currency === 'USD' ? '$' : '₪'}</span>
          </div>
        </div>

        <div className="space-y-2">
          <h4 className="text-xs font-bold text-[var(--text-muted)] uppercase">{locale === 'ar' ? 'الأصناف المحذوفة' : 'Items In Snapshot'}</h4>
          <div className="border border-[var(--border-base)] rounded-lg overflow-hidden bg-[var(--bg-base)]">
            <table className="w-full text-xs text-start">
              <thead className="bg-[var(--bg-surface)] text-[var(--text-muted)] border-b border-[var(--border-base)]">
                <tr>
                  <th className="py-2 px-3 text-start w-12">#</th>
                  <th className="py-2 px-3 text-start">{locale === 'ar' ? 'اسم الصنف' : 'Product'}</th>
                  <th className="py-2 px-3 text-center w-20">{locale === 'ar' ? 'الكمية' : 'Qty'}</th>
                  <th className="py-2 px-3 text-center w-24">{locale === 'ar' ? 'الوحدة' : 'Unit'}</th>
                  <th className="py-2 px-3 text-end w-28">{locale === 'ar' ? 'سعر الوحدة' : 'Price'}</th>
                  <th className="py-2 px-3 text-end w-32">{locale === 'ar' ? 'الإجمالي' : 'Subtotal'}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#21262d]">
                {items.map((item: any, idx: number) => (
                  <tr key={idx} className="hover:bg-[var(--bg-surface)]/30 transition-all font-mono">
                    <td className="p-3 text-start text-[var(--text-muted)]">{idx + 1}</td>
                    <td className="p-3 text-start font-sans text-sm text-[var(--text-bright)] font-medium">
                      {locale === 'ar' ? (item.name_ar || item.product_name) : (item.name_en || item.product_name || `ID: ${item.product_id}`)}
                    </td>
                    <td className="p-3 text-center text-[var(--text-bright)]">{item.quantity}</td>
                    <td className="p-3 text-center text-[var(--text-muted)] font-sans">{item.unit_used}</td>
                    <td className="p-3 text-end text-[var(--text-bright)]">{(item.unit_price || item.price || 0).toFixed(2)}</td>
                    <td className="p-3 text-end font-bold text-[var(--text-bright)]">{((item.quantity || 0) * (item.unit_price || item.price || 0)).toFixed(2)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div className="space-y-1 font-mono text-end max-w-sm ml-auto w-full text-xs border-t border-[var(--border-base)] pt-3">
          <div className="flex justify-between text-[var(--text-muted)]">
            <span>{locale === 'ar' ? 'المجموع الفرعي:' : 'Subtotal:'}</span>
            <span>{(data.subtotal || 0).toFixed(2)}</span>
          </div>
          {data.discount > 0 && (
            <div className="flex justify-between text-rose-400">
              <span>{locale === 'ar' ? 'الخصم:' : 'Discount:'}</span>
              <span>-{(data.discount || 0).toFixed(2)}</span>
            </div>
          )}
          <div className="flex justify-between text-[var(--text-muted)]">
            <span>{locale === 'ar' ? 'الضريبة:' : 'VAT:'}</span>
            <span>{(data.tax || 0).toFixed(2)}</span>
          </div>
          <div className="flex justify-between text-sm font-bold text-[var(--text-bright)] border-t border-[var(--border-base)] pt-1.5">
            <span>{locale === 'ar' ? 'الإجمالي الكلي:' : 'Grand Total:'}</span>
            <span>{(data.grand_total || 0).toFixed(2)} {data.currency === 'USD' ? '$' : '₪'}</span>
          </div>
        </div>
      </div>
    );
  };

  const renderJournalPreview = (data: any) => {
    if (!data) return null;
    const lines = data.lines || [];
    return (
      <div className="space-y-4">
        <div className="grid grid-cols-2 gap-4 text-xs">
          <div className="p-3 bg-[var(--bg-base)] rounded-xl border border-[var(--border-base)]">
            <span className="block text-[var(--text-muted)]">{locale === 'ar' ? 'تاريخ السند' : 'Entry Date'}</span>
            <span className="font-bold text-[var(--text-bright)]">{data.entry_date?.split(' ')[0]}</span>
          </div>
          <div className="p-3 bg-[var(--bg-base)] rounded-xl border border-[var(--border-base)]">
            <span className="block text-[var(--text-muted)]">{locale === 'ar' ? 'القيمة الإجمالية' : 'Total Amount'}</span>
            <span className="font-bold text-teal-400 font-mono">{(data.total_amount || 0).toFixed(2)} ₪</span>
          </div>
        </div>

        <div className="border border-[var(--border-base)] rounded-lg overflow-hidden bg-[var(--bg-base)]">
          <table className="w-full text-xs text-start">
            <thead className="bg-[var(--bg-surface)] text-[var(--text-muted)] border-b border-[var(--border-base)]">
              <tr>
                <th className="py-2 px-3 text-start w-28">{locale === 'ar' ? 'رمز الحساب' : 'Account'}</th>
                <th className="py-2 px-3 text-start">{locale === 'ar' ? 'اسم الحساب' : 'Account Name'}</th>
                <th className="py-2 px-3 text-end w-24">{locale === 'ar' ? 'مدين' : 'Debit'}</th>
                <th className="py-2 px-3 text-end w-24">{locale === 'ar' ? 'دائن' : 'Credit'}</th>
                <th className="py-2 px-3 text-start">{locale === 'ar' ? 'البيان' : 'Notes'}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#21262d] font-mono">
              {lines.map((line: any, idx: number) => (
                <tr key={idx} className="hover:bg-[var(--bg-surface)]/30">
                  <td className="p-2.5 text-start font-semibold text-teal-400">{line.account_code}</td>
                  <td className="p-2.5 text-start font-sans text-xs text-[var(--text-bright)]">
                    {locale === 'ar' ? (line.name_ar || line.account_name) : (line.name_en || line.account_name)}
                  </td>
                  <td className="p-2.5 text-end text-emerald-400 font-bold">{line.debit > 0 ? line.debit.toFixed(2) : '-'}</td>
                  <td className="p-2.5 text-end text-amber-500 font-bold">{line.credit > 0 ? line.credit.toFixed(2) : '-'}</td>
                  <td className="p-2.5 text-start text-[var(--text-muted)] font-sans text-[11px] truncate max-w-xs">{line.notes}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    );
  };

  return (
    <div 
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="fixed inset-0 bg-black/80 backdrop-blur-sm z-50 flex items-center justify-center p-4 overflow-y-auto"
    >
      <div className="bg-[var(--bg-surface)] border border-[var(--border-base)] rounded-xl max-w-3xl w-full shadow-2xl animate-scaleIn flex flex-col my-8">
        
        {/* Header */}
        <div className="p-4 border-b border-[var(--border-base)] flex items-center justify-between bg-[var(--bg-base)]">
          <h3 className="text-sm font-bold text-[var(--text-bright)] flex items-center gap-2">
            <FileText size={16} className="text-teal-400" />
            <span>{locale === 'ar' ? 'معاينة المستند المحذوف' : 'Deleted Document Visual Preview'}</span>
            <span className="font-mono text-xs text-[var(--text-muted)]">({record.record_number})</span>
          </h3>
          <button onClick={onClose} className="text-[var(--text-muted)] hover:text-[var(--text-bright)] text-xl cursor-pointer focus:outline-none">
            <X size={18} />
          </button>
        </div>

        {/* Info panel */}
        <div className="px-6 py-4 bg-[#8b949e]/5 border-b border-[var(--border-base)] flex flex-col md:flex-row justify-between gap-3 text-xs">
          <div>
            <span className="text-[var(--text-muted)]">{locale === 'ar' ? 'حذف بواسطة: ' : 'Deleted By: '}</span>
            <span className="font-semibold text-[var(--text-bright)]">{record.deleted_by}</span>
          </div>
          <div>
            <span className="text-[var(--text-muted)]">{locale === 'ar' ? 'تاريخ الحذف: ' : 'Deleted At: '}</span>
            <span className="font-semibold text-[var(--text-bright)]">{record.deleted_at?.split('T')[0]}</span>
          </div>
          <div>
            <span className="text-[var(--text-muted)]">{locale === 'ar' ? 'سبب الحذف: ' : 'Reason: '}</span>
            <span className="font-semibold text-rose-400 italic">{record.delete_reason || (locale === 'ar' ? 'لم يذكر' : 'None')}</span>
          </div>
        </div>

        {/* Body */}
        <div className="p-6 overflow-y-auto max-h-[60vh] text-start">
          {snapshot ? (
            <>
              {record.original_module === 'Sales Invoice' && renderInvoicePreview(snapshot, true)}
              {record.original_module === 'Purchase Invoice' && renderInvoicePreview(snapshot, false)}
              {record.original_module === 'Journal Entries' && renderJournalPreview(snapshot)}
              {!['Sales Invoice', 'Purchase Invoice', 'Journal Entries'].includes(record.original_module) && (
                <div className="space-y-4">
                  <p className="text-xs text-[var(--text-muted)]">{locale === 'ar' ? 'البيانات كجدول JSON:' : 'Raw Snapshot Data:'}</p>
                  <pre className="p-3 bg-[var(--bg-base)] rounded text-[var(--text-muted)] overflow-x-auto text-[10px] font-mono whitespace-pre-wrap border border-[var(--border-base)]">
                    {JSON.stringify(snapshot, null, 2)}
                  </pre>
                </div>
              )}
            </>
          ) : (
            <div className="py-12 text-center text-[var(--text-muted)] italic">
              {locale === 'ar' ? 'لا توجد لقطة بيانات صالحة لمعاينتها' : 'No snapshot data available.'}
            </div>
          )}
        </div>

        {/* Actions */}
        <div className="p-4 border-t border-[var(--border-base)] bg-[var(--bg-base)] flex justify-between">
          {onRestore && (
            <button
              onClick={() => onRestore(record.id)}
              className="px-4 py-2 bg-teal-400 hover:bg-teal-300 text-[#0d1117] text-xs font-semibold rounded-lg cursor-pointer transition-all"
            >
              {locale === 'ar' ? 'استعادة المستند المحذوف' : 'Restore Document'}
            </button>
          )}
          <button onClick={onClose} className="px-4 py-2 border border-[var(--border-base)] rounded-lg text-xs text-[var(--text-muted)] hover:text-[var(--text-bright)] cursor-pointer">
            {locale === 'ar' ? 'إغلاق' : 'Close'}
          </button>
        </div>
      </div>
    </div>
  );
}

interface AuditLogPreviewProps {
  log: any;
  onClose: () => void;
}

export function AuditLogPreviewModal({ log, onClose }: AuditLogPreviewProps) {
  const { locale, t } = useTranslation();
  const { showToast } = useToast();

  React.useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onClose]);

  // Parse changes if the details contain a "changed from X to Y" format
  const parseDiffs = (details: string) => {
    if (!details) return [];
    
    // Look for edits like "Grand total changed from X to Y"
    const diffs: { field: string; before: string; after: string }[] = [];
    const changeRegex = /(\w+(?:\s+\w+)*)\s+changed\s+from\s+([^\s,]+|[^\s\.]+)\s+to\s+([^\s,\.]+)/gi;
    let match;
    while ((match = changeRegex.exec(details)) !== null) {
      diffs.push({
        field: match[1],
        before: match[2],
        after: match[3]
      });
    }
    return diffs;
  };

  const diffList = parseDiffs(log.details);

  const handleOpenActiveRecord = () => {
    // Attempt to extract invoice number or JV ID from details
    const refNoMatch = log.details?.match(/(INV-\d+|PINV-\d+|JV-\d+|RET-\d+|PRET-\d+|REC-\d+|PAY-\d+)/i);
    if (refNoMatch) {
      const refNo = refNoMatch[0].toUpperCase();
      if (refNo.startsWith('INV-')) {
        window.dispatchEvent(new CustomEvent('open-invoice', { detail: { invoiceNo: refNo, type: 'Sales' } }));
      } else if (refNo.startsWith('PINV-')) {
        window.dispatchEvent(new CustomEvent('open-invoice', { detail: { invoiceNo: refNo, type: 'Purchase' } }));
      } else if (refNo.startsWith('JV-')) {
        window.dispatchEvent(new CustomEvent('open-journal', { detail: { journalId: refNo } }));
      }
      onClose();
    } else {
      showToast(locale === 'ar' ? 'لم يتم التعرف على مستند نشط في التفاصيل.' : 'Could not identify active document reference.', 'warning');
    }
  };

  const hasActiveRef = !!log.details?.match(/(INV-\d+|PINV-\d+|JV-\d+|RET-\d+|PRET-\d+|REC-\d+|PAY-\d+)/i);

  return (
    <div 
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="fixed inset-0 bg-black/75 backdrop-blur-sm z-50 flex items-center justify-center p-4"
    >
      <div className="bg-[var(--bg-surface)] border border-[var(--border-base)] rounded-xl max-w-md w-full shadow-2xl animate-scaleIn flex flex-col">
        <div className="p-4 border-b border-[var(--border-base)] flex items-center justify-between bg-[var(--bg-base)]">
          <h3 className="font-bold text-[var(--text-bright)] text-sm">
            {locale === 'ar' ? 'تفاصيل سجل العمليات والمقارنة' : 'Audit Action Diffs'}
          </h3>
          <button onClick={onClose} className="text-[var(--text-muted)] hover:text-[var(--text-bright)] text-xl">&times;</button>
        </div>

        <div className="p-6 text-start space-y-4 text-xs overflow-y-auto max-h-[60vh]">
          <div className="grid grid-cols-2 gap-3 pb-3 border-b border-[var(--border-base)]">
            <div>
              <span className="block text-[var(--text-muted)]">{locale === 'ar' ? 'المستخدم المنفذ' : 'Operator'}</span>
              <span className="font-semibold text-teal-400">{log.operator}</span>
            </div>
            <div>
              <span className="block text-[var(--text-muted)]">{locale === 'ar' ? 'نوع الحركة' : 'Action Type'}</span>
              <span className="font-semibold text-[var(--text-bright)]">{log.action_type}</span>
            </div>
            <div className="col-span-2">
              <span className="block text-[var(--text-muted)]">{locale === 'ar' ? 'التوقيت الكامل' : 'Timestamp'}</span>
              <span className="font-mono text-[var(--text-bright)]">{new Date(log.created_at).toLocaleString(undefined, { numberingSystem: 'latn' })}</span>
            </div>
          </div>

          <div className="space-y-1">
            <span className="block text-[var(--text-muted)] font-semibold">{locale === 'ar' ? 'سجل التفاصيل النصي' : 'Details Statement'}</span>
            <p className="p-3 bg-[var(--bg-base)] rounded text-gray-300 font-sans border border-[var(--border-base)] leading-relaxed">
              {log.details}
            </p>
          </div>

          {/* Visual Diff Tables */}
          {diffList.length > 0 && (
            <div className="space-y-2">
              <span className="block text-[var(--text-muted)] font-semibold">{locale === 'ar' ? 'مقارنة القيم قبل وبعد التعديل' : 'Value Diffs View'}</span>
              <div className="border border-[var(--border-base)] rounded-lg overflow-hidden bg-[var(--bg-base)]">
                <table className="w-full text-[11px] text-start">
                  <thead className="bg-[var(--bg-surface)] text-[var(--text-muted)] border-b border-[var(--border-base)]">
                    <tr>
                      <th className="py-1.5 px-2 text-start">{locale === 'ar' ? 'الحقل' : 'Field'}</th>
                      <th className="py-1.5 px-2 text-end text-rose-400">{locale === 'ar' ? 'قبل' : 'Before'}</th>
                      <th className="py-1.5 px-2 text-end text-emerald-400">{locale === 'ar' ? 'بعد' : 'After'}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#21262d] font-mono">
                    {diffList.map((d, i) => (
                      <tr key={i}>
                        <td className="p-2 text-start text-[var(--text-muted)] font-sans font-medium">{d.field}</td>
                        <td className="p-2 text-end text-rose-400/90 line-through">{d.before}</td>
                        <td className="p-2 text-end text-emerald-400 font-semibold">{d.after}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>

        <div className="p-4 border-t border-[var(--border-base)] bg-[var(--bg-base)] flex justify-between">
          {hasActiveRef && (
            <button
              onClick={handleOpenActiveRecord}
              className="px-3.5 py-1.5 bg-teal-400 hover:bg-teal-300 text-[#0d1117] text-xs font-semibold rounded-lg transition-all flex items-center gap-1.5 cursor-pointer"
            >
              <Eye size={12} />
              <span>{locale === 'ar' ? 'فتح المستند المرتبط' : 'Open Active Record'}</span>
            </button>
          )}
          <button onClick={onClose} className="px-4 py-1.5 border border-[var(--border-base)] rounded-lg text-xs text-[var(--text-muted)] hover:text-[var(--text-bright)] cursor-pointer">
            {locale === 'ar' ? 'إغلاق' : 'Close'}
          </button>
        </div>
      </div>
    </div>
  );
}

interface PrintLogPreviewProps {
  log: any;
  onClose: () => void;
}

export function PrintLogPreviewModal({ log, onClose }: PrintLogPreviewProps) {
  const { locale } = useTranslation();

  React.useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onClose]);

  const handleOpenDocument = () => {
    const refNo = log.document_number;
    if (log.document_type.includes('Invoice') || log.document_type.includes('فاتورة')) {
      const type = log.document_type.toLowerCase().includes('purchase') ? 'Purchase' : 'Sales';
      window.dispatchEvent(new CustomEvent('open-invoice', { detail: { invoiceNo: refNo, type } }));
    } else if (log.document_type.includes('Journal') || log.document_type.includes('قيد')) {
      window.dispatchEvent(new CustomEvent('open-journal', { detail: { journalId: refNo } }));
    }
    onClose();
  };

  return (
    <div 
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="fixed inset-0 bg-black/75 backdrop-blur-sm z-50 flex items-center justify-center p-4"
    >
      <div className="bg-[var(--bg-surface)] border border-[var(--border-base)] rounded-xl max-w-md w-full shadow-2xl animate-scaleIn flex flex-col">
        <div className="p-4 border-b border-[var(--border-base)] flex items-center justify-between bg-[var(--bg-base)]">
          <h3 className="font-bold text-[var(--text-bright)] text-sm">
            {locale === 'ar' ? 'تفاصيل سجل الطباعة والتصدير' : 'Print Action Details'}
          </h3>
          <button onClick={onClose} className="text-[var(--text-muted)] hover:text-[var(--text-bright)] text-xl">&times;</button>
        </div>

        <div className="p-6 text-start space-y-4 text-xs">
          <div className="p-4 bg-[var(--bg-base)] rounded-xl border border-[var(--border-base)] space-y-3 font-sans">
            <div className="flex justify-between">
              <span className="text-[var(--text-muted)]">{locale === 'ar' ? 'المستخدم:' : 'User:'}</span>
              <span className="font-semibold text-teal-400">{log.operator}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-[var(--text-muted)]">{locale === 'ar' ? 'نوع المستند:' : 'Doc Type:'}</span>
              <span className="font-semibold text-[var(--text-bright)]">{log.document_type}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-[var(--text-muted)]">{locale === 'ar' ? 'رقم المستند:' : 'Doc Number:'}</span>
              <span className="font-mono font-bold text-teal-400">{log.document_number}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-[var(--text-muted)]">{locale === 'ar' ? 'العملية:' : 'Action:'}</span>
              <span className="font-semibold text-[var(--text-bright)]">{log.action_type}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-[var(--text-muted)]">{locale === 'ar' ? 'تاريخ العملية:' : 'Date:'}</span>
              <span className="font-mono text-[var(--text-bright)]">{new Date(log.created_at).toLocaleString(undefined, { numberingSystem: 'latn' })}</span>
            </div>
          </div>
        </div>

        <div className="p-4 border-t border-[var(--border-base)] bg-[var(--bg-base)] flex justify-between">
          <button
            onClick={handleOpenDocument}
            className="px-3.5 py-1.5 bg-teal-400 hover:bg-teal-300 text-[#0d1117] text-xs font-semibold rounded-lg transition-all flex items-center gap-1.5 cursor-pointer"
          >
            <Eye size={12} />
            <span>{locale === 'ar' ? 'فتح المستند الحالي' : 'Open Current Document'}</span>
          </button>
          <button onClick={onClose} className="px-4 py-1.5 border border-[var(--border-base)] rounded-lg text-xs text-[var(--text-muted)] hover:text-[var(--text-bright)] cursor-pointer">
            {locale === 'ar' ? 'إغلاق' : 'Close'}
          </button>
        </div>
      </div>
    </div>
  );
}
