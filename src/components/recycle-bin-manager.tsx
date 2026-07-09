'use client';

import React, { useState, useEffect } from 'react';
import { useTranslation } from './rtl-provider';
import { useToast } from './toast-provider';
import { Trash2, RotateCcw, Eye, Search, AlertTriangle, Calendar, User } from 'lucide-react';
import { RecycleBinPreviewModal } from './detail-preview-modals';

interface DeletedRecord {
  id: number;
  record_type: string;
  source_table: string;
  source_id: string;
  record_number: string;
  description: string;
  deleted_by: string;
  deleted_at: string;
  delete_reason: string;
  restore_deadline: string;
  original_module: string;
  json_snapshot: string;
  days_remaining: number;
}

export default function RecycleBinManager() {
  const { locale, t } = useTranslation();
  const { showToast } = useToast();
  const [records, setRecords] = useState<DeletedRecord[]>([]);
  const [loading, setLoading] = useState(false);
  const [search, setSearch] = useState('');
  const [moduleFilter, setModuleFilter] = useState('');
  const [selectedRecord, setSelectedRecord] = useState<DeletedRecord | null>(null);
  
  // Dialog confirmation states
  const [confirmRestore, setConfirmRestore] = useState<DeletedRecord | null>(null);
  const [confirmPurge, setConfirmPurge] = useState<DeletedRecord | null>(null);
  const [forceReason, setForceReason] = useState(false);

  useEffect(() => {
    fetchRecords();
  }, []);

  const fetchRecords = async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/deleted-records');
      if (res.ok) {
        const data = await res.json();
        setRecords(data.deletedRecords || []);
      }
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  const handleRestore = async (id: number) => {
    try {
      const res = await fetch('/api/deleted-records', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'restore', id })
      });
      if (res.ok) {
        showToast(locale === 'ar' ? 'تمت استعادة السجل بنجاح' : 'Record restored successfully', 'success');
        setConfirmRestore(null);
        fetchRecords();
      } else {
        const data = await res.json();
        showToast(data.message || (locale === 'ar' ? 'حدث خطأ أثناء استعادة السجل' : 'Error restoring record'), 'error');
      }
    } catch (err) {
      console.error(err);
    }
  };

  const handlePurge = async (id: number, force: boolean) => {
    try {
      const res = await fetch('/api/deleted-records', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'purge', id, forceOverride: force })
      });
      if (res.ok) {
        showToast(locale === 'ar' ? 'تم حذف السجل نهائياً' : 'Record permanently deleted', 'success');
        setConfirmPurge(null);
        fetchRecords();
      } else {
        const data = await res.json();
        showToast(data.message || (locale === 'ar' ? 'حدث خطأ أثناء حذف السجل' : 'Error purging record'), 'error');
      }
    } catch (err) {
      console.error(err);
    }
  };

  const filteredRecords = records.filter(r => {
    const term = search.toLowerCase();
    const matchSearch = 
      r.record_number.toLowerCase().includes(term) ||
      (r.description && r.description.toLowerCase().includes(term)) ||
      r.deleted_by.toLowerCase().includes(term) ||
      (r.delete_reason && r.delete_reason.toLowerCase().includes(term));
    const matchModule = moduleFilter ? r.original_module === moduleFilter : true;
    return matchSearch && matchModule;
  });

  const getModuleLabel = (module: string) => {
    if (locale === 'ar') {
      switch (module) {
        case 'Journal Entries': return 'القيود اليومية';
        case 'Sales Invoice': return 'فاتورة المبيعات';
        case 'Purchase Invoice': return 'فاتورة المشتريات';
        case 'Expense': return 'سند صرف مصروف';
        case 'Receipt': return 'سند قبض';
        case 'Payment': return 'سند صرف';
        case 'Waste': return 'التوالف والفواقد';
        case 'Payroll': return 'مسيرات الرواتب';
        case 'Employee Advance': return 'سلف الموظفين';
        case 'Fixed Asset': return 'الأصول الثابتة';
        default: return module;
      }
    }
    return module;
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h3 className="text-lg font-bold text-[var(--text-bright)]">
            {locale === 'ar' ? 'سجل المحذوفات / سلة المهملات' : 'Recycle Bin / Deleted Records'}
          </h3>
          <p className="text-xs text-[var(--text-muted)] mt-1">
            {locale === 'ar' 
              ? 'تخضع جميع الحسابات والفواتير والقيود المحذوفة هنا لفترة استبقاء آمنة مدتها 45 يوماً قبل الحذف النهائي.' 
              : 'All deleted transactions are kept here for a 45-day retention period. Recovering them restores all ledger balances.'}
          </p>
        </div>
      </div>

      {/* Filters & Search */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="relative">
          <span className="absolute inset-y-0 left-0 pl-3 flex items-center text-[var(--text-muted)]">
            <Search size={16} />
          </span>
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={locale === 'ar' ? 'البحث برقم الحركة، البيان، أو المستخدم...' : 'Search by Ref, description, user...'}
            className="w-full pl-10 pr-4 py-2 border border-[var(--border-base)] bg-[var(--bg-base)] rounded-lg text-sm text-[var(--text-bright)] focus:outline-none"
          />
        </div>

        <div>
          <select
            value={moduleFilter}
            onChange={(e) => setModuleFilter(e.target.value)}
            className="w-full px-3 py-2 border border-[var(--border-base)] bg-[var(--bg-base)] rounded-lg text-sm text-[var(--text-bright)] focus:outline-none"
          >
            <option value="">{locale === 'ar' ? 'كل الأقسام / الموديلات' : 'All Modules'}</option>
            <option value="Journal Entries">{locale === 'ar' ? 'القيود اليومية' : 'Journal Entries'}</option>
            <option value="Sales Invoice">{locale === 'ar' ? 'فواتير المبيعات' : 'Sales Invoices'}</option>
            <option value="Purchase Invoice">{locale === 'ar' ? 'فواتير المشتريات' : 'Purchase Invoices'}</option>
            <option value="Expense">{locale === 'ar' ? 'المصاريف' : 'Expenses'}</option>
            <option value="Receipt">{locale === 'ar' ? 'سندات القبض' : 'Receipt Vouchers'}</option>
            <option value="Payment">{locale === 'ar' ? 'سندات الصرف' : 'Payment Vouchers'}</option>
            <option value="Waste">{locale === 'ar' ? 'التوالف والفواقد' : 'Waste Vouchers'}</option>
            <option value="Payroll">{locale === 'ar' ? 'مسيرات الرواتب' : 'Payroll Runs'}</option>
          </select>
        </div>

        <div className="flex items-center justify-end">
          <button
            onClick={fetchRecords}
            className="px-4 py-2 border border-[var(--border-base)] bg-[var(--bg-surface)] hover:bg-[var(--bg-hover)] text-sm rounded-lg text-[var(--text-bright)] flex items-center gap-2 cursor-pointer"
          >
            {locale === 'ar' ? 'تحديث السجل' : 'Refresh Bin'}
          </button>
        </div>
      </div>

      {/* Recycle Bin Grid */}
      <div className="border border-[var(--border-base)] rounded-lg overflow-x-auto bg-[var(--bg-base)]">
        <table className="w-full text-sm">
          <thead className="bg-[var(--bg-surface)] text-[var(--text-muted)] border-b border-[var(--border-base)]">
            <tr>
              <th className="py-2 px-3 text-start">{locale === 'ar' ? 'الموديل الأصلي' : 'Module'}</th>
              <th className="py-2 px-3 text-start">{locale === 'ar' ? 'رقم السجل' : 'Ref Number'}</th>
              <th className="py-2 px-3 text-start">{locale === 'ar' ? 'البيان والتفاصيل' : 'Description'}</th>
              <th className="py-2 px-3 text-start">{locale === 'ar' ? 'حذف بواسطة' : 'Deleted By'}</th>
              <th className="py-2 px-3 text-start">{locale === 'ar' ? 'تاريخ الحذف' : 'Deleted At'}</th>
              <th className="py-2 px-3 text-center">{locale === 'ar' ? 'الأيام المتبقية' : 'Days Left'}</th>
              <th className="py-2 px-3 text-center w-36">{locale === 'ar' ? 'العمليات' : 'Actions'}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#21262d] font-mono text-xs">
            {loading ? (
              <tr>
                <td colSpan={7} className="p-8 text-center text-[var(--text-muted)] italic">
                  {locale === 'ar' ? 'جاري تحميل السجلات المحذوفة...' : 'Loading deleted records...'}
                </td>
              </tr>
            ) : filteredRecords.length === 0 ? (
              <tr>
                <td colSpan={7} className="p-8 text-center text-[var(--text-muted)] italic">
                  {locale === 'ar' ? 'سلة المحذوفات فارغة حالياً' : 'Recycle bin is empty.'}
                </td>
              </tr>
            ) : (
              filteredRecords.map((item) => (
                <tr key={item.id} className="hover:bg-[var(--bg-surface)]/30 transition-all">
                  <td className="p-3 text-start text-[var(--text-muted)] font-sans">
                    {getModuleLabel(item.original_module)}
                  </td>
                  <td className="p-3 text-start font-bold text-teal-400">
                    {item.record_number}
                  </td>
                  <td className="p-3 text-start text-[var(--text-bright)] max-w-xs truncate font-sans" title={item.description}>
                    {item.description || '-'}
                  </td>
                  <td className="p-3 text-start text-[var(--text-muted)]">
                    {item.deleted_by}
                  </td>
                  <td className="p-3 text-start text-[var(--text-muted)] whitespace-nowrap">
                    {item.deleted_at.split('T')[0]}
                  </td>
                  <td className="p-3 text-center">
                    <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                      item.days_remaining <= 5 
                        ? 'bg-red-500/10 text-red-400 border border-red-500/20' 
                        : 'bg-teal-500/10 text-teal-400 border border-teal-500/20'
                    }`}>
                      {item.days_remaining} {locale === 'ar' ? 'يوم' : 'Days'}
                    </span>
                  </td>
                  <td className="p-3 text-center flex items-center justify-center gap-2">
                    <button
                      onClick={() => setSelectedRecord(item)}
                      title={locale === 'ar' ? 'عرض التفاصيل واللقطة' : 'View Details'}
                      className="p-1.5 rounded bg-teal-500/10 text-teal-400 hover:bg-teal-500/20 cursor-pointer"
                    >
                      <Eye size={14} />
                    </button>
                    <button
                      onClick={() => setConfirmRestore(item)}
                      title={locale === 'ar' ? 'استعادة السجل والحسابات' : 'Restore'}
                      className="p-1.5 rounded bg-amber-500/10 text-amber-400 hover:bg-amber-500/20 cursor-pointer"
                    >
                      <RotateCcw size={14} />
                    </button>
                    <button
                      onClick={() => {
                        setConfirmPurge(item);
                        setForceReason(item.days_remaining > 0);
                      }}
                      title={locale === 'ar' ? 'حذف نهائي' : 'Permanent Delete'}
                      className="p-1.5 rounded bg-red-500/10 text-red-400 hover:bg-red-500/20 cursor-pointer"
                    >
                      <Trash2 size={14} />
                    </button>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {/* Record details snapshot viewer modal */}
      {selectedRecord && (
        <RecycleBinPreviewModal
          record={selectedRecord}
          onClose={() => setSelectedRecord(null)}
          onRestore={(id) => handleRestore(id)}
        />
      )}

      {/* Confirmation dialog: Restore */}
      {confirmRestore && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-[var(--bg-surface)] border border-[var(--border-base)] rounded-xl max-w-sm w-full p-6 text-center space-y-4">
            <RotateCcw className="mx-auto text-amber-400 w-12 h-12" />
            <h4 className="text-md font-bold text-[var(--text-bright)]">
              {locale === 'ar' ? 'هل تريد استعادة هذا السجل؟' : 'Restore deleted record?'}
            </h4>
            <p className="text-xs text-[var(--text-muted)] font-sans">
              {locale === 'ar' 
                ? `سيتم إعادة قيد السجل (${confirmRestore.record_number}) وإعادة احتساب الأرصدة المتأثرة تلقائياً.`
                : `This will restore transaction (${confirmRestore.record_number}) and re-calculate all affected account balances.`}
            </p>
            <div className="flex justify-center gap-3">
              <button
                onClick={() => setConfirmRestore(null)}
                className="px-4 py-2 border border-[var(--border-base)] rounded-lg text-xs text-[var(--text-muted)] cursor-pointer"
              >
                {t('cancel')}
              </button>
              <button
                onClick={() => handleRestore(confirmRestore.id)}
                className="px-4 py-2 rounded-lg bg-teal-400 hover:bg-teal-300 text-[#0d1117] text-xs font-semibold cursor-pointer"
              >
                {locale === 'ar' ? 'نعم، استعادة' : 'Yes, Restore'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Confirmation dialog: Permanent Delete / Purge */}
      {confirmPurge && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-[var(--bg-surface)] border border-[var(--border-base)] rounded-xl max-w-sm w-full p-6 text-center space-y-4">
            <AlertTriangle className="mx-auto text-red-500 w-12 h-12" />
            <h4 className="text-md font-bold text-red-400">
              {locale === 'ar' ? 'تأكيد الحذف النهائي والدائم!' : 'Confirm Permanent Deletion!'}
            </h4>
            <p className="text-xs text-[var(--text-muted)] font-sans">
              {forceReason 
                ? (locale === 'ar' 
                    ? 'تحذير: لم تنتهي فترة استبقاء الـ 45 يوماً لهذا السجل بعد. الحذف النهائي سيزيل هذا السجل بالكامل ولا يمكن استعادته أبداً.'
                    : 'Warning: This record has not completed the 45-day retention. Purging it now requires administrative override and is irreversible.')
                : (locale === 'ar'
                    ? 'سيتم حذف هذا السجل نهائياً وتاماً من أرشيف النظام بالكامل. هذا الإجراء لا يمكن التراجع عنه.'
                    : 'This will permanently erase the record from the database archives. This action is irreversible.')}
            </p>
            <div className="flex justify-center gap-3">
              <button
                onClick={() => setConfirmPurge(null)}
                className="px-4 py-2 border border-[var(--border-base)] rounded-lg text-xs text-[var(--text-muted)] cursor-pointer"
              >
                {t('cancel')}
              </button>
              <button
                onClick={() => handlePurge(confirmPurge.id, forceReason)}
                className="px-4 py-2 rounded-lg bg-red-500 hover:bg-red-400 text-white text-xs font-semibold cursor-pointer"
              >
                {locale === 'ar' ? 'حذف نهائي دائم' : 'Delete Permanently'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
