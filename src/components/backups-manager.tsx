'use client';

import React, { useState, useEffect } from 'react';
import { useTranslation } from './rtl-provider';
import { Database, RotateCcw, ShieldCheck, AlertCircle, CheckCircle, Clock } from 'lucide-react';

interface BackupRecord {
  id: number;
  backupName: string;
  backupDate: string;
  fileName: string;
  status: string;
}

export default function BackupsManager() {
  const { locale, t } = useTranslation();

  const [backups, setBackups] = useState<BackupRecord[]>([]);
  const [backupLabel, setBackupLabel] = useState('');
  const [loading, setLoading] = useState(false);
  const [restoringId, setRestoringId] = useState<number | null>(null);
  
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  // System Reset States
  const [showResetModal, setShowResetModal] = useState(false);
  const [resetConfirmText, setResetConfirmText] = useState('');
  const [resetPassword, setResetPassword] = useState('');
  const [resetStock, setResetStock] = useState(false);
  const [resetLoading, setResetLoading] = useState(false);

  useEffect(() => {
    fetchBackups();
  }, []);

  const fetchBackups = async () => {
    try {
      const res = await fetch('/api/backups');
      const data = await res.json();
      if (res.ok) {
        setBackups(data.backups || []);
      }
    } catch (err) {
      console.error(err);
    }
  };

  const handleCreateBackup = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!backupLabel) return;

    setError('');
    setSuccess('');
    setLoading(true);

    try {
      const res = await fetch('/api/backups', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'backup', backupName: backupLabel }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.message || 'Backup failed');
      }

      setSuccess(locale === 'ar' ? 'تم إنشاء نسخة احتياطية جديدة بنجاح!' : 'Manual snapshot backup created successfully!');
      setBackupLabel('');
      await fetchBackups();
    } catch (err: any) {
      setError(err.message || 'Error occurred during backup');
    } finally {
      setLoading(false);
    }
  };

  const handleRestoreBackup = async (id: number) => {
    const confirmMsg = locale === 'ar'
      ? 'تحذير: هل أنت متأكد من استعادة النسخة الاحتياطية المحددة؟ سيتم استبدال كامل بيانات النظام الحالية بالنسخة الاحتياطية!'
      : 'WARNING: Are you sure you want to restore this backup? This will overwrite all current system data!';
      
    if (!window.confirm(confirmMsg)) return;

    setError('');
    setSuccess('');
    setRestoringId(id);

    try {
      const res = await fetch('/api/backups', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'restore', backupId: id }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.message || 'Restore failed');
      }

      setSuccess(locale === 'ar' ? 'تم استعادة قاعدة البيانات بنجاح! يرجى تحديث الصفحة.' : 'Database successfully restored! Please reload page.');
      // Force reload page to reload seeded data/states
      setTimeout(() => {
        window.location.reload();
      }, 1500);
    } catch (err: any) {
      setError(err.message || 'Error occurred during restore');
    } finally {
      setRestoringId(null);
    }
  };
  const handleSystemReset = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSuccess('');

    if (resetConfirmText !== 'RESET') {
      setError(locale === 'ar' ? 'يرجى كتابة كلمة RESET للتأكيد بشكل صحيح' : 'Please type RESET to confirm correctly');
      return;
    }
    if (!resetPassword) {
      setError(locale === 'ar' ? 'يرجى إدخال كلمة مرور مدير النظام' : 'Please enter admin password');
      return;
    }

    setResetLoading(true);
    try {
      const res = await fetch('/api/settings/reset', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          confirmationText: resetConfirmText,
          password: resetPassword,
          resetStock: resetStock
        })
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.message || 'Reset failed');
      }

      setSuccess(locale === 'ar' ? 'تمت عملية إعادة التصفير بنجاح! سيتم إغلاق الجلسة وتحديث الصفحة.' : 'System reset successful! Closing session and reloading...');
      setShowResetModal(false);
      
      setTimeout(() => {
        window.location.reload();
      }, 2000);
    } catch (err: any) {
      setError(err.message || 'Error during system reset');
    } finally {
      setResetLoading(false);
    }
  };

  return (
    <div className="p-6 rounded-xl border border-[var(--border-base)] bg-[var(--bg-surface)] shadow-lg space-y-6 text-start">
      {/* Header */}
      <div className="border-b border-[var(--border-base)] pb-4">
        <h2 className="text-xl font-bold text-[var(--text-bright)]">
          {locale === 'ar' ? 'إدارة النسخ الاحتياطي وقاعدة البيانات' : 'System Backups & Restore Manager'}
        </h2>
        <p className="text-xs text-[var(--text-muted)] mt-1">
          {locale === 'ar' ? 'إنشاء نسخ احتياطية يدوية واستعادة البيانات في حالة الطوارئ لحماية السجلات المحاسبية' : 'Take database snapshot dumps or restore the system back to any historical point'}
        </p>
      </div>

      {error && (
        <div className="p-3 rounded-lg bg-red-500/10 border border-red-500/20 text-red-400 text-xs flex items-center gap-2">
          <AlertCircle size={14} className="flex-shrink-0" />
          <span>{error}</span>
        </div>
      )}
      
      {success && (
        <div className="p-3 rounded-lg bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 text-xs flex items-center gap-2">
          <CheckCircle size={14} className="flex-shrink-0" />
          <span>{success}</span>
        </div>
      )}

      {/* Trigger Backup Form */}
      <div className="bg-[var(--bg-base)] p-4 rounded-xl border border-[var(--border-base)] space-y-3">
        <h3 className="text-sm font-semibold text-[var(--text-bright)]">
          {locale === 'ar' ? 'إنشاء نسخة احتياطية جديدة الآن' : 'Create New Database Snapshot'}
        </h3>
        <form onSubmit={handleCreateBackup} className="flex gap-3">
          <input
            type="text"
            required
            value={backupLabel}
            onChange={(e) => setBackupLabel(e.target.value)}
            placeholder={locale === 'ar' ? 'تسمية السند (مثال: قبل إغلاق حسابات ديسمبر)...' : 'Label (e.g. before closing December accounts)...'}
            className="flex-1 px-3 py-1.5 border border-[var(--border-base)] bg-[var(--bg-surface)] rounded-lg text-sm text-[var(--text-bright)] focus:outline-none focus:ring-2 focus:ring-teal-500"
          />
          <button
            type="submit"
            disabled={loading}
            className="px-4 py-1.5 rounded-lg bg-teal-400 hover:bg-teal-300 text-[#0d1117] text-sm font-semibold transition-all cursor-pointer disabled:opacity-50 flex items-center gap-1.5"
          >
            <Database size={16} />
            <span>{loading ? t('loading') : (locale === 'ar' ? 'أخذ نسخة احتياطية' : 'Dump Backup')}</span>
          </button>
        </form>
      </div>

      {/* History listing */}
      <div className="space-y-3">
        <h3 className="text-sm font-semibold text-[var(--text-bright)] flex items-center gap-1.5">
          <Clock size={16} className="text-teal-400" />
          <span>{locale === 'ar' ? 'أرشيف النسخ الاحتياطية المتوفرة' : 'Available Historical Backups'}</span>
        </h3>
        <div className="border border-[var(--border-base)] rounded-lg overflow-hidden bg-[var(--bg-base)]">
          {backups.length === 0 ? (
            <p className="text-sm text-[var(--text-muted)] italic text-center p-8">
              {locale === 'ar' ? 'لا يوجد ملفات نسخ احتياطي مسجلة حالياً.' : 'No backup snapshots found in log.'}
            </p>
          ) : (
            <table className="w-full text-sm text-start">
              <thead className="bg-[var(--bg-surface)] text-[var(--text-muted)] border-b border-[var(--border-base)]">
                <tr>
                  <th className="py-2 px-3 text-start">{locale === 'ar' ? 'تسمية النسخة' : 'Label Name'}</th>
                  <th className="py-2 px-3 text-start">{locale === 'ar' ? 'التاريخ والوقت' : 'Date Created'}</th>
                  <th className="py-2 px-3 text-start">{locale === 'ar' ? 'اسم الملف' : 'Backup File'}</th>
                  <th className="py-2 px-3 text-start w-20">{locale === 'ar' ? 'الحالة' : 'Status'}</th>
                  <th className="py-2 px-3 text-center w-24 no-print">&nbsp;</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#21262d]">
                {backups.map((b) => (
                  <tr key={b.id} className="hover:bg-[var(--bg-surface)]/30 transition-all">
                    <td className="p-3 text-start font-medium text-[var(--text-bright)]">{b.backupName}</td>
                    <td className="p-3 text-start text-[var(--text-muted)]">{b.backupDate.replace('T', ' ').substring(0, 19)}</td>
                    <td className="p-3 text-start text-xs font-mono text-[var(--text-muted)]">{b.fileName}</td>
                    <td className="p-3 text-start">
                      <span className="px-1.5 py-0.5 rounded text-[10px] bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 font-bold">
                        {b.status}
                      </span>
                    </td>
                    <td className="p-3 text-center no-print">
                      <button
                        onClick={() => handleRestoreBackup(b.id)}
                        disabled={restoringId !== null}
                        className="flex items-center gap-1 px-2.5 py-1 text-xs rounded border border-[var(--border-base)] bg-[var(--bg-surface)] hover:bg-teal-500/10 hover:text-teal-400 hover:border-teal-500/20 transition-all cursor-pointer disabled:opacity-50"
                      >
                        <RotateCcw size={12} />
                        <span>{restoringId === b.id ? t('loading') : (locale === 'ar' ? 'استعادة' : 'Restore')}</span>
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>

      {/* Danger Zone: System Reset */}
      <div className="border border-red-500/20 bg-red-500/5 p-6 rounded-xl space-y-4">
        <h3 className="text-md font-bold text-red-400">
          {locale === 'ar' ? 'منطقة الخطر: تصفير العمليات' : 'Danger Zone: System Reset'}
        </h3>
        <p className="text-xs text-[var(--text-muted)]">
          {locale === 'ar' 
            ? 'يقوم هذا الخيار بحذف جميع العمليات التشغيلية (الفواتير، السندات، الحركات، المذيبات، الرواتب، القيود اليومية) وإعادة تهيئة الحسابات والأرصدة إلى الصفر. لن يتم حذف قائمة المستخدمين، المنتجات، العملاء، الموردين أو هيكل الحسابات.'
            : 'Purge all operational transactional tables and reset balances to zero. Master records like users, roles, products, customers, suppliers remain untouched.'}
        </p>
        <button
          type="button"
          onClick={() => {
            setResetConfirmText('');
            setResetPassword('');
            setResetStock(false);
            setShowResetModal(true);
          }}
          className="px-4 py-2 bg-red-500 hover:bg-red-600 text-white rounded-lg font-semibold text-xs transition-all cursor-pointer"
        >
          {locale === 'ar' ? 'تصفير العمليات والنظام' : 'Reset System Transactions'}
        </button>
      </div>

      {/* Reset Confirmation Modal */}
      {showResetModal && (
        <div className="fixed inset-0 bg-black/75 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-[var(--bg-surface)] border border-[var(--border-base)] rounded-xl max-w-md w-full overflow-hidden shadow-2xl animate-scaleIn text-start">
            <div className="p-4 border-b border-[var(--border-base)] flex items-center justify-between bg-[var(--bg-base)]">
              <h3 className="text-sm font-bold text-red-400">
                {locale === 'ar' ? 'تأكيد تصفير العمليات الحرج' : 'Confirm Critical System Reset'}
              </h3>
              <button 
                onClick={() => setShowResetModal(false)}
                className="text-[var(--text-muted)] text-xl cursor-pointer"
              >
                &times;
              </button>
            </div>
            
            <form onSubmit={handleSystemReset} className="p-6 space-y-4 text-xs font-sans">
              <div className="p-3 bg-red-500/10 rounded-lg border border-red-500/20 text-red-400 leading-relaxed">
                {locale === 'ar' ? (
                  <>
                    <p className="font-bold mb-1">تنبيه حرج جداً:</p>
                    <p>1. سيتم حذف جميع الفواتير والسندات والقيود والرواتب بشكل نهائي.</p>
                    <p>2. سيتم إنشاء نسخة احتياطية تلقائياً قبل الحذف للرجوع إليها.</p>
                    <p>3. يرجى تأكيد رغبتك بالخطوات أدناه.</p>
                  </>
                ) : (
                  <p>All transactional history will be cleared. An automatic backup will be generated first.</p>
                )}
              </div>

              {/* Reset Product Stock Option */}
              <div className="flex items-center gap-2 p-2 bg-[var(--bg-base)] rounded border border-[var(--border-base)]">
                <input
                  type="checkbox"
                  id="resetStockCheck"
                  checked={resetStock}
                  onChange={(e) => setResetStock(e.target.checked)}
                  className="h-4 w-4 rounded border-[var(--border-base)] bg-[var(--bg-surface)] text-red-500 focus:ring-red-500 cursor-pointer"
                />
                <label htmlFor="resetStockCheck" className="text-[var(--text-base)] cursor-pointer">
                  {locale === 'ar' 
                    ? 'تصفير كميات المنتجات المتوفرة بالمخزن أيضاً إلى الصفر (RESET stock)'
                    : 'Also reset all products stock levels to zero'}
                </label>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[var(--text-muted)] mb-1">
                  {locale === 'ar' ? 'اكتب الكلمة RESET للتأكيد:' : 'Type RESET to confirm:'}
                </label>
                <input
                  type="text"
                  required
                  value={resetConfirmText}
                  onChange={(e) => setResetConfirmText(e.target.value)}
                  placeholder="RESET"
                  className="w-full px-3 py-1.5 border border-[var(--border-base)] bg-[var(--bg-base)] rounded-lg text-sm text-[var(--text-bright)] focus:outline-none focus:ring-2 focus:ring-red-500 font-mono text-center"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[var(--text-muted)] mb-1">
                  {locale === 'ar' ? 'كلمة مرور مدير النظام (Admin Password):' : 'Admin Password:'}
                </label>
                <input
                  type="password"
                  required
                  value={resetPassword}
                  onChange={(e) => setResetPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full px-3 py-1.5 border border-[var(--border-base)] bg-[var(--bg-base)] rounded-lg text-sm text-[var(--text-bright)] focus:outline-none focus:ring-2 focus:ring-red-500 text-center"
                />
              </div>

              <div className="pt-4 border-t border-[var(--border-base)] flex gap-3">
                <button
                  type="submit"
                  disabled={resetLoading}
                  className="flex-1 py-2 bg-red-500 hover:bg-red-600 text-white rounded-lg font-bold text-sm transition-all cursor-pointer disabled:opacity-50"
                >
                  {resetLoading ? t('loading') : (locale === 'ar' ? 'تأكيد التصفير النهائي' : 'Confirm Final Reset')}
                </button>
                <button
                  type="button"
                  onClick={() => setShowResetModal(false)}
                  className="px-4 py-2 border border-[var(--border-base)] rounded-lg text-sm text-[var(--text-muted)] hover:text-[var(--text-bright)] cursor-pointer"
                >
                  {t('cancel')}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
