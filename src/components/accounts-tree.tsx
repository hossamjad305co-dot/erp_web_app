'use client';

import React, { useState, useEffect } from 'react';
import { useTranslation } from './rtl-provider';
import { ERPFormatter } from '@/services/formatter';
import { useToast } from './toast-provider';
import { useLoading } from './loading-provider';
import { Plus, Search, Folder, FolderOpen, ChevronRight, ChevronDown, CheckCircle, AlertCircle, Trash2, Edit, ArrowRightLeft } from 'lucide-react';

interface Account {
  account_code: string;
  name_ar: string;
  name_en: string;
  parent_code: string | null;
  account_type: string;
  nature: string;
  currency: string;
  opening_balance: number;
  current_balance: number;
  status: string;
  notes: string;
}

export default function AccountsTree({ onViewLedger }: { onViewLedger?: (code: string) => void }) {
  const { locale, t } = useTranslation();
  const { showToast } = useToast();
  const { registerLoadingTask } = useLoading();
  
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [search, setSearch] = useState('');
  const [selectedCode, setSelectedCode] = useState<string | null>(null);
  
  const [expandedNodes, setExpandedNodes] = useState<Record<string, boolean>>({
    '1000': true,
    '2000': true,
    '3000': true,
    '4000': true,
    '5000': true,
    '5100': true
  });
  
  // Modal State
  const [showModal, setShowModal] = useState(false);
  const [editMode, setEditMode] = useState(false);
  
  // Form Fields State
  const [accountCode, setAccountCode] = useState('');
  const [nameAr, setNameAr] = useState('');
  const [nameEn, setNameEn] = useState('');
  const [parentCode, setParentCode] = useState('');
  const [accountType, setAccountType] = useState('Asset');
  const [nature, setNature] = useState('Debit');
  const [currency, setCurrency] = useState('ILS');
  const [openingBalance, setOpeningBalance] = useState('0');
  const [currentBalance, setCurrentBalance] = useState('0');
  const [status, setStatus] = useState('Active');
  const [notes, setNotes] = useState('');
  
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  // Balance Adjustment & History States
  const [showAdjDialog, setShowAdjDialog] = useState(false);
  const [pendingPayload, setPendingPayload] = useState<any>(null);
  const [adjDetails, setAdjDetails] = useState<{
    accountCode: string;
    nameAr: string;
    nameEn: string;
    openingChanged: boolean;
    currentChanged: boolean;
    origOpening: number;
    newOpening: number;
    origCurrent: number;
    newCurrent: number;
    reason: string;
    date: string;
  } | null>(null);

  const [historyData, setHistoryData] = useState<{ jvs: any[]; audits: any[] }>({ jvs: [], audits: [] });
  const [historyLoading, setHistoryLoading] = useState(false);

  const accountTypes = [
    { value: 'Balance Sheet', labelAr: 'ميزانية عمومية', labelEn: 'Balance Sheet' },
    { value: 'Profit & Loss', labelAr: 'أرباح وخسائر', labelEn: 'Profit & Loss' },
    { value: 'Trading', labelAr: 'متاجرة', labelEn: 'Trading' },
    { value: 'Revenue & Expenses', labelAr: 'إيرادات ومصروفات', labelEn: 'Revenue & Expenses' },
    { value: 'Receivables & Payables', labelAr: 'ذمم مدينة ودائنة', labelEn: 'Receivables & Payables' },
    { value: 'Agents & Distributors', labelAr: 'وكلاء وموزعون', labelEn: 'Agents & Distributors' },
    { value: 'Project', labelAr: 'مشروع', labelEn: 'Project' },
    { value: 'Cashbox', labelAr: 'صندوق', labelEn: 'Cashbox' },
    { value: 'Bank', labelAr: 'بنك', labelEn: 'Bank' },
    { value: 'Customer', labelAr: 'عميل', labelEn: 'Customer' },
    { value: 'Supplier', labelAr: 'مورد', labelEn: 'Supplier' },
    { value: 'Expense', labelAr: 'مصروف', labelEn: 'Expense' },
    { value: 'Revenue', labelAr: 'إيراد', labelEn: 'Revenue' },
    { value: 'Inventory', labelAr: 'مخزون', labelEn: 'Inventory' },
    { value: 'Capital', labelAr: 'رأس المال', labelEn: 'Capital' }
  ];

  const natures = [
    { value: 'Debit', labelAr: 'مدين', labelEn: 'Debit' },
    { value: 'Credit', labelAr: 'دائن', labelEn: 'Credit' },
    { value: 'Debit & Credit', labelAr: 'مدين ودائن', labelEn: 'Debit & Credit' }
  ];

  useEffect(() => {
    fetchAccounts();
  }, []);

  const fetchAccountHistory = async (code: string) => {
    setHistoryLoading(true);
    try {
      const res = await fetch(`/api/accounts?code=${code}&history=true`);
      if (res.ok) {
        const data = await res.json();
        setHistoryData(data);
      }
    } catch (err) {
      console.error('Failed to fetch account history', err);
    } finally {
      setHistoryLoading(false);
    }
  };

  useEffect(() => {
    if (selectedCode) {
      fetchAccountHistory(selectedCode);
    } else {
      setHistoryData({ jvs: [], audits: [] });
    }
  }, [selectedCode]);

  // Code Auto-Suggestion logic
  useEffect(() => {
    if (!editMode && showModal) {
      setAccountCode(suggestNextCode(parentCode));
    }
  }, [parentCode, editMode, showModal]);

  const fetchAccounts = async () => {
    const resolve = registerLoadingTask('accounts');
    try {
      const res = await fetch('/api/accounts');
      const data = await res.json();
      if (res.ok) {
        setAccounts(data.accounts || []);
      }
    } catch (err) {
      console.error(err);
    } finally {
      resolve();
    }
  };

  const suggestNextCode = (parentCodeVal: string): string => {
    if (!parentCodeVal) {
      const rootAccs = accounts.filter(a => !a.parent_code && /^\d000$/.test(a.account_code));
      if (rootAccs.length === 0) return '1000';
      const codes = rootAccs.map(a => parseInt(a.account_code));
      const nextCode = Math.max(...codes) + 1000;
      return String(nextCode);
    } else {
      const children = accounts.filter(a => a.parent_code === parentCodeVal);
      if (children.length === 0) {
        return parentCodeVal + '01';
      }
      const codes = children.map(a => {
        const clean = a.account_code.replace(parentCodeVal, '');
        return parseInt(clean) || 0;
      });
      const nextSuffix = Math.max(...codes) + 1;
      const suffixStr = nextSuffix < 10 ? '0' + nextSuffix : String(nextSuffix);
      return parentCodeVal + suffixStr;
    }
  };

  const handleStartAdd = () => {
    setEditMode(false);
    setAccountCode('');
    setNameAr('');
    setNameEn('');
    setParentCode(selectedCode || '');
    setAccountType('Asset');
    setNature('Debit');
    setCurrency('ILS');
    setOpeningBalance('0');
    setNotes('');
    setError('');
    setSuccess('');
    setShowModal(true);
  };

  const handleStartEdit = (acc: Account) => {
    setEditMode(true);
    setAccountCode(acc.account_code);
    setNameAr(acc.name_ar);
    setNameEn(acc.name_en);
    setParentCode(acc.parent_code || '');
    setAccountType(acc.account_type);
    setNature(acc.nature);
    setCurrency(acc.currency);
    setOpeningBalance(String(acc.opening_balance));
    setCurrentBalance(String(acc.current_balance));
    setStatus(acc.status);
    setNotes(acc.notes || '');
    setError('');
    setSuccess('');
    setShowModal(true);
  };

  const handleSubmitForm = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSuccess('');
    setLoading(true);

    const payload = {
      accountCode,
      nameAr,
      nameEn,
      parentCode: parentCode || null,
      accountType,
      nature,
      currency,
      openingBalance: Number(openingBalance),
      currentBalance: editMode ? Number(currentBalance) : Number(openingBalance),
      status,
      notes,
    };

    const originalAccount = accounts.find(a => a.account_code === accountCode);
    if (editMode && originalAccount) {
      const origOpening = originalAccount.opening_balance;
      const origCurrent = originalAccount.current_balance;
      const newOpening = Number(openingBalance);
      const newCurrent = Number(currentBalance);

      const openingChanged = Math.abs(newOpening - origOpening) >= 0.001;
      const currentChanged = Math.abs(newCurrent - origCurrent) >= 0.001;

      if (openingChanged || currentChanged) {
        setPendingPayload(payload);
        setAdjDetails({
          accountCode,
          nameAr: originalAccount.name_ar,
          nameEn: originalAccount.name_en,
          openingChanged,
          currentChanged,
          origOpening,
          newOpening,
          origCurrent,
          newCurrent,
          reason: '',
          date: new Date().toISOString().split('T')[0]
        });
        setShowAdjDialog(true);
        setLoading(false);
        return;
      }
    }

    await saveAccountDetails(payload);
  };

  const saveAccountDetails = async (payload: any) => {
    try {
      const res = await fetch('/api/accounts', {
        method: editMode ? 'PUT' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      const data = await res.json();

      if (!res.ok) {
        throw new Error(data.message || 'Operation failed');
      }

      setSuccess(t('success'));
      await fetchAccounts();
      
      setTimeout(() => {
        setShowModal(false);
        setSuccess('');
      }, 1000);

    } catch (err: any) {
      setError(err.message || 'Error occurred');
    } finally {
      setLoading(false);
    }
  };

  const handleSaveAdjustment = async () => {
    if (!adjDetails || !adjDetails.reason.trim()) return;
    setLoading(true);
    setError('');
    
    try {
      // 1. Process opening balance change if any
      if (adjDetails.openingChanged) {
        const res = await fetch('/api/accounts/adjust-balance', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            accountCode: adjDetails.accountCode,
            newBalance: adjDetails.newOpening,
            type: 'opening',
            reason: adjDetails.reason,
            date: adjDetails.date
          })
        });
        if (!res.ok) {
          const d = await res.json();
          throw new Error(d.message || 'Opening balance adjustment failed');
        }
      }

      // 2. Process current balance change if any
      if (adjDetails.currentChanged) {
        const res = await fetch('/api/accounts/adjust-balance', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            accountCode: adjDetails.accountCode,
            newBalance: adjDetails.newCurrent,
            type: 'current',
            reason: adjDetails.reason,
            date: adjDetails.date
          })
        });
        if (!res.ok) {
          const d = await res.json();
          throw new Error(d.message || 'Current balance adjustment failed');
        }
      }

      // 3. Save other account metadata modifications
      const updatedPayload = {
        ...pendingPayload,
        openingBalance: adjDetails.newOpening,
        currentBalance: adjDetails.newCurrent
      };
      
      await saveAccountDetails(updatedPayload);
      setShowAdjDialog(false);
      setAdjDetails(null);
      if (selectedCode === adjDetails.accountCode) {
        await fetchAccountHistory(adjDetails.accountCode);
      }
    } catch (err: any) {
      setError(err.message || 'Failed to adjust account balances');
      setLoading(false);
    }
  };

  const handleDeleteAccount = async (code: string) => {
    const confirmMsg = locale === 'ar' 
      ? `هل أنت متأكد من حذف الحساب رقم ${code} نهائياً؟` 
      : `Are you sure you want to delete account ${code}?`;
    if (!confirm(confirmMsg)) return;

    setError('');
    setSuccess('');

    try {
      const res = await fetch(`/api/accounts?code=${code}`, {
        method: 'DELETE',
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.message || 'Delete failed');
      }
      setSelectedCode(null);
      await fetchAccounts();
      showToast(locale === 'ar' ? 'تم حذف الحساب بنجاح' : 'Account deleted successfully', 'success');
    } catch (err: any) {
      showToast(err.message || 'Error deleting account', 'error');
    }
  };

  const handleToggleStatus = async (acc: Account) => {
    const nextStatus = acc.status === 'Active' ? 'Disabled' : 'Active';
    try {
      const res = await fetch('/api/accounts', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          accountCode: acc.account_code,
          nameAr: acc.name_ar,
          nameEn: acc.name_en,
          parentCode: acc.parent_code,
          accountType: acc.account_type,
          nature: acc.nature,
          currency: acc.currency,
          openingBalance: acc.opening_balance,
          currentBalance: acc.current_balance,
          status: nextStatus,
          notes: acc.notes
        }),
      });
      if (res.ok) {
        showToast(locale === 'ar' ? 'تم تعديل حالة الحساب بنجاح' : 'Account status updated successfully', 'success');
        await fetchAccounts();
      } else {
        const d = await res.json();
        showToast(d.message || 'Status toggle failed', 'error');
      }
    } catch (err: any) {
      showToast(err.message || 'Error toggling status', 'error');
    }
  };

  const handleViewLedger = (code: string) => {
    if (onViewLedger) {
      onViewLedger(code);
    } else {
      window.dispatchEvent(new CustomEvent('switch-tab', { detail: { tab: 'reports', accountCode: code } }));
    }
  };

  const toggleNode = (code: string) => {
    setExpandedNodes((prev) => ({ ...prev, [code]: !prev[code] }));
  };

  const selectedAccount = accounts.find(a => a.account_code === selectedCode);

  // Render accounts tree
  const renderTreeNodes = (parentCodeVal: string | null, depth: number = 0) => {
    const children = accounts.filter((a) => a.parent_code === parentCodeVal);
    if (children.length === 0) return null;

    return (
      <div className={`${depth > 0 ? (locale === 'ar' ? 'mr-4 pr-2 border-r' : 'ml-4 pl-2 border-l') + ' border-[#21262d]' : ''} space-y-1`}>
        {children.map((acc) => {
          const hasChildren = accounts.some((a) => a.parent_code === acc.account_code);
          const isExpanded = expandedNodes[acc.account_code];
          
          if (search) {
            const matchesSearch = 
              acc.account_code.includes(search) || 
              acc.name_ar.toLowerCase().includes(search.toLowerCase()) || 
              acc.name_en.toLowerCase().includes(search.toLowerCase());
            
            if (!matchesSearch && !hasChildren) return null;
          }

          const isSelected = selectedCode === acc.account_code;

          return (
            <div key={acc.account_code} className="text-start">
              <div 
                onClick={() => {
                  setSelectedCode(acc.account_code);
                  if (hasChildren) toggleNode(acc.account_code);
                }}
                className={`flex items-center justify-between p-2 rounded-lg transition-all cursor-pointer group ${
                  isSelected 
                    ? 'bg-teal-500/10 text-teal-400 border border-teal-500/25' 
                    : 'hover:bg-[var(--bg-hover)] text-[var(--text-muted)]'
                }`}
              >
                <div className="flex items-center gap-2">
                  {hasChildren ? (
                    isExpanded ? <ChevronDown size={14} className="text-teal-400" /> : <ChevronRight size={14} />
                  ) : (
                    <div className="w-3.5" />
                  )}
                  <Folder size={14} className={hasChildren ? 'text-teal-400' : 'text-teal-500/30'} />
                  <span className="font-mono text-xs bg-[var(--bg-hover)] px-1.5 py-0.5 rounded border border-[var(--border-base)] text-teal-400 font-bold">
                    {acc.account_code}
                  </span>
                  <span className={`text-sm font-medium ${acc.status === 'Disabled' ? 'line-through text-red-500/60' : 'text-[var(--text-bright)]'}`}>
                    {locale === 'ar' ? acc.name_ar : acc.name_en}
                  </span>
                </div>
                
                <div className="text-right font-mono text-xs tabular-nums text-[var(--text-muted)]">
                  {ERPFormatter.formatNumber(acc.current_balance, locale, 2)} {acc.currency === 'ILS' ? '₪' : '$'}
                </div>
              </div>

              {hasChildren && isExpanded && renderTreeNodes(acc.account_code, depth + 1)}
            </div>
          );
        })}
      </div>
    );
  };

  return (
    <div className="p-6 rounded-xl border border-[var(--border-base)] bg-[var(--bg-surface)] shadow-lg space-y-6">
      {/* Header bar */}
      <div className="flex items-center justify-between border-b border-[var(--border-base)] pb-4">
        <div className="text-start">
          <h2 className="text-xl font-bold text-[var(--text-bright)]">{t('chartOfAccounts')}</h2>
          <p className="text-xs text-[var(--text-muted)] mt-1">
            {locale === 'ar' ? 'تهيئة وتفصيل دليل الحسابات ودليل الأستاذ العام وتصميم الشجرة المالي' : 'Financial tree structure and accounting directories workspace'}
          </p>
        </div>

        <button
          onClick={handleStartAdd}
          className="flex items-center gap-1.5 px-3 py-2 rounded-lg bg-teal-400 hover:bg-teal-300 text-[#0d1117] text-sm font-semibold transition-all cursor-pointer"
        >
          <Plus size={16} />
          <span>{locale === 'ar' ? 'إضافة حساب جديد' : 'Add New Account'}</span>
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-5 gap-6">
        {/* Left column: Search and Tree view */}
        <div className="lg:col-span-3 space-y-4">
          <div className="relative">
            <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-[var(--text-muted)]">
              <Search size={18} />
            </div>
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={locale === 'ar' ? 'ابحث برقم الحساب أو الاسم المالي...' : 'Search by account code or title...'}
              className="w-full pl-10 pr-4 py-2 border border-[var(--border-base)] bg-[var(--bg-base)] rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-teal-500 text-[var(--text-bright)] transition-all"
            />
          </div>

          <div className="border border-[var(--border-base)] rounded-lg p-4 bg-[var(--bg-base)] max-h-[550px] overflow-y-auto space-y-2 scrollbar">
            {accounts.length === 0 ? (
              <p className="text-sm text-[var(--text-muted)] italic text-center p-8">{t('loading')}</p>
            ) : (
              renderTreeNodes(null, 0)
            )}
          </div>
        </div>

        {/* Right column: Selected account details workspace */}
        <div className="lg:col-span-2">
          {selectedAccount ? (
            <div className="p-6 rounded-xl border border-[var(--border-base)] bg-[var(--bg-base)] space-y-6 text-start shadow-inner">
              <div className="border-b border-[var(--border-base)] pb-4 flex items-center justify-between">
                <div>
                  <h3 className="text-lg font-bold text-teal-400 font-mono">{selectedAccount.account_code}</h3>
                  <h4 className="text-sm font-semibold text-[var(--text-bright)]">
                    {locale === 'ar' ? selectedAccount.name_ar : selectedAccount.name_en}
                  </h4>
                </div>
                <span className={`px-2 py-0.5 rounded text-xs font-semibold ${
                  selectedAccount.status === 'Active' ? 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/20' : 'bg-red-500/10 text-red-400 border border-red-500/20'
                }`}>
                  {selectedAccount.status === 'Active' ? (locale === 'ar' ? 'نشط' : 'Active') : (locale === 'ar' ? 'معطل' : 'Disabled')}
                </span>
              </div>

              <div className="space-y-3 text-sm">
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <span className="text-xs text-[var(--text-muted)] block">{locale === 'ar' ? 'نوع الحساب' : 'Account Type'}</span>
                    <span className="font-medium text-[var(--text-bright)]">
                      {locale === 'ar' 
                        ? (accountTypes.find(t => t.value === selectedAccount.account_type)?.labelAr || selectedAccount.account_type) 
                        : selectedAccount.account_type}
                    </span>
                  </div>
                  <div>
                    <span className="text-xs text-[var(--text-muted)] block">{locale === 'ar' ? 'طبيعة الحساب' : 'Account Nature'}</span>
                    <span className="font-medium text-[var(--text-bright)]">
                      {locale === 'ar' 
                        ? (natures.find(n => n.value === selectedAccount.nature)?.labelAr || selectedAccount.nature) 
                        : selectedAccount.nature}
                    </span>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <span className="text-xs text-[var(--text-muted)] block">{locale === 'ar' ? 'العملة' : 'Currency'}</span>
                    <span className="font-medium text-teal-400 font-mono font-bold uppercase">{selectedAccount.currency}</span>
                  </div>
                  <div>
                    <span className="text-xs text-[var(--text-muted)] block">{locale === 'ar' ? 'الاسم البديل' : 'English Name'}</span>
                    <span className="font-medium text-[var(--text-bright)]">{selectedAccount.name_en}</span>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-4 pt-2 border-t border-[#21262d]">
                  <div>
                    <span className="text-xs text-[var(--text-muted)] block">{locale === 'ar' ? 'الرصيد الافتتاحي' : 'Opening Balance'}</span>
                    <span className="font-mono text-[var(--text-bright)]">
                      {ERPFormatter.formatNumber(selectedAccount.opening_balance, locale, 2)} {selectedAccount.currency === 'ILS' ? '₪' : '$'}
                    </span>
                  </div>
                  <div>
                    <span className="text-xs text-[var(--text-muted)] block">{locale === 'ar' ? 'الرصيد الحالي' : 'Current Balance'}</span>
                    <span className="font-mono text-teal-400 font-bold">
                      {ERPFormatter.formatNumber(selectedAccount.current_balance, locale, 2)} {selectedAccount.currency === 'ILS' ? '₪' : '$'}
                    </span>
                  </div>
                </div>

                {selectedAccount.notes && (
                  <div className="pt-2 border-t border-[#21262d]">
                    <span className="text-xs text-[var(--text-muted)] block">{locale === 'ar' ? 'البيان والتفاصيل' : 'Notes'}</span>
                    <p className="text-xs text-[var(--text-muted)] italic mt-0.5">{selectedAccount.notes}</p>
                  </div>
                )}

                {/* Account History / سجل الحساب */}
                <div className="pt-4 border-t border-[var(--border-base)] space-y-3">
                  <h4 className="text-sm font-semibold text-[var(--text-bright)]">
                    {locale === 'ar' ? 'سجل الحساب والتسويات' : 'Account History & Adjustments'}
                  </h4>
                  {historyLoading ? (
                    <p className="text-xs text-[var(--text-muted)] italic">{t('loading')}</p>
                  ) : historyData.jvs.length === 0 && historyData.audits.length === 0 ? (
                    <p className="text-xs text-[var(--text-muted)] italic text-center py-4 border border-dashed border-[#21262d] rounded-lg">
                      {locale === 'ar' ? 'لا يوجد سجل حركات أو تسويات مسجلة' : 'No movements or adjustments logged yet'}
                    </p>
                  ) : (
                    <div className="max-h-[250px] overflow-y-auto space-y-2 pr-1 scrollbar text-xs">
                      {(() => {
                        const items: any[] = [];
                        historyData.jvs.forEach(jv => {
                          items.push({
                            id: jv.journal_id,
                            type: 'Journal',
                            refNo: jv.ref_no,
                            date: jv.date,
                            description: jv.description,
                            user: jv.user,
                            debit: jv.debit,
                            credit: jv.credit
                          });
                        });
                        historyData.audits.forEach(audit => {
                          items.push({
                            id: audit.id,
                            type: 'Audit',
                            refNo: 'AuditLog',
                            date: audit.date,
                            description: audit.description,
                            user: audit.user,
                            debit: 0,
                            credit: 0
                          });
                        });
                        items.sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());

                        return items.map((item, idx) => (
                          <div 
                            key={idx}
                            onClick={() => {
                              if (item.type === 'Journal' && item.id) {
                                window.dispatchEvent(new CustomEvent('open-journal', { detail: { journalId: item.id } }));
                              }
                            }}
                            className={`p-2 rounded border border-[#21262d] bg-[var(--bg-base)] space-y-1 transition-all ${
                              item.type === 'Journal' ? 'hover:bg-[var(--bg-surface)] cursor-pointer hover:border-teal-500/30' : ''
                            }`}
                          >
                            <div className="flex justify-between items-center text-[10px] text-[var(--text-muted)]">
                              <span className="font-mono">{item.date.split('T')[0]}</span>
                              <span className="font-semibold px-1 rounded bg-[var(--bg-hover)] text-teal-400">
                                {item.type === 'Journal' ? item.refNo : (locale === 'ar' ? 'تسوية' : 'Adjustment')}
                              </span>
                            </div>
                            <p className="text-xs text-[var(--text-bright)]">{item.description}</p>
                            <div className="flex justify-between items-center text-[10px] text-[var(--text-muted)] font-mono">
                              <span>{locale === 'ar' ? `بواسطة: ${item.user}` : `By: ${item.user}`}</span>
                              {item.type === 'Journal' && (
                                <span>
                                  {item.debit > 0 ? `Dr: ${ERPFormatter.formatNumber(item.debit, locale, 2)}` : `Cr: ${ERPFormatter.formatNumber(item.credit, locale, 2)}`}
                                </span>
                              )}
                            </div>
                          </div>
                        ));
                      })()}
                    </div>
                  )}
                </div>
              </div>

              {/* Action operations panel */}
              <div className="pt-4 border-t border-[var(--border-base)] space-y-2">
                <button
                  onClick={() => handleViewLedger(selectedAccount.account_code)}
                  className="w-full flex items-center justify-center gap-2 px-3 py-2 rounded-lg bg-teal-400 hover:bg-teal-300 text-[#0d1117] text-xs font-bold transition-all cursor-pointer"
                >
                  <ArrowRightLeft size={14} />
                  <span>{locale === 'ar' ? 'استعراض كشف الحساب (كارت الأستاذ)' : 'View Account Ledger'}</span>
                </button>

                <div className="grid grid-cols-2 gap-2">
                  <button
                    onClick={() => handleStartEdit(selectedAccount)}
                    className="flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg border border-[var(--border-base)] bg-[var(--bg-surface)] hover:bg-[var(--bg-hover)] text-xs font-semibold text-[var(--text-bright)] transition-all cursor-pointer"
                  >
                    <Edit size={12} />
                    <span>{locale === 'ar' ? 'تعديل' : 'Edit'}</span>
                  </button>

                  <button
                    onClick={() => handleToggleStatus(selectedAccount)}
                    className={`flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg border border-[var(--border-base)] text-xs font-semibold transition-all cursor-pointer ${
                      selectedAccount.status === 'Active' 
                        ? 'bg-red-500/10 hover:bg-red-500/20 text-red-400' 
                        : 'bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-400'
                    }`}
                  >
                    <span>{selectedAccount.status === 'Active' ? (locale === 'ar' ? 'تعطيل' : 'Disable') : (locale === 'ar' ? 'تفعيل' : 'Activate')}</span>
                  </button>
                </div>

                <button
                  onClick={() => handleDeleteAccount(selectedAccount.account_code)}
                  className="w-full flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-red-500/10 hover:bg-red-500/20 text-red-400 text-xs font-bold transition-all cursor-pointer border border-red-500/20"
                >
                  <Trash2 size={14} />
                  <span>{locale === 'ar' ? 'حذف الحساب المالي نهائياً' : 'Delete Financial Account'}</span>
                </button>
              </div>
            </div>
          ) : (
            <div className="h-full flex items-center justify-center p-8 rounded-xl border border-dashed border-[var(--border-base)] text-[var(--text-muted)] text-xs italic min-h-[300px]">
              {locale === 'ar' 
                ? 'اختر حساباً مالياً من الشجرة لاستعراض تفاصيله وخياراته' 
                : 'Select a financial account node from the tree to view workspace details'}
            </div>
          )}
        </div>
      </div>

      {/* Add / Edit Account Modal */}
      {showModal && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-[var(--bg-surface)] border border-[var(--border-base)] rounded-xl max-w-lg w-full overflow-hidden shadow-2xl animate-scaleIn">
            <div className="p-4 border-b border-[var(--border-base)] flex items-center justify-between bg-[var(--bg-base)]">
              <h3 className="text-md font-bold text-[var(--text-bright)]">
                {editMode 
                  ? (locale === 'ar' ? `تعديل الحساب المالي: ${accountCode}` : `Edit Financial Account: ${accountCode}`)
                  : (locale === 'ar' ? 'إضافة حساب مالي جديد للشجرة' : 'Create New Financial Account')}
              </h3>
              <button 
                onClick={() => setShowModal(false)}
                className="text-[var(--text-muted)] hover:text-[var(--text-bright)] text-xl cursor-pointer"
              >
                &times;
              </button>
            </div>

            {error && (
              <div className="p-3 mx-4 mt-4 rounded-lg bg-red-500/10 border border-red-500/20 text-red-400 text-xs flex items-center gap-2">
                <AlertCircle size={14} className="flex-shrink-0" />
                <span>{error}</span>
              </div>
            )}
            
            {success && (
              <div className="p-3 mx-4 mt-4 rounded-lg bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 text-xs flex items-center gap-2">
                <CheckCircle size={14} className="flex-shrink-0" />
                <span>{success}</span>
              </div>
            )}

            <form onSubmit={handleSubmitForm} className="p-6 space-y-4 text-start">
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-[var(--text-muted)] mb-1">
                    {locale === 'ar' ? 'رمز الحساب (رقمي)' : 'Account Code (Numeric)'}
                  </label>
                  <input
                    type="text"
                    required
                    disabled={editMode}
                    value={accountCode}
                    onChange={(e) => setAccountCode(e.target.value)}
                    placeholder="e.g. 1003"
                    className="w-full px-3 py-1.5 border border-[var(--border-base)] bg-[var(--bg-base)] rounded-lg text-sm text-[var(--text-bright)] focus:outline-none focus:ring-2 focus:ring-teal-500 disabled:opacity-50 font-mono"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[var(--text-muted)] mb-1">
                    {locale === 'ar' ? 'الحساب الأب الرئيسي' : 'Parent Account'}
                  </label>
                  <select
                    value={parentCode}
                    disabled={editMode}
                    onChange={(e) => setParentCode(e.target.value)}
                    className="w-full px-3 py-1.5 border border-[var(--border-base)] bg-[var(--bg-base)] rounded-lg text-sm text-[var(--text-bright)] focus:outline-none focus:ring-2 focus:ring-teal-500 disabled:opacity-50"
                  >
                    <option value="">{locale === 'ar' ? '-- حساب رئيسي أعلى --' : '-- No Parent (Root Node) --'}</option>
                    {accounts.map(acc => (
                      <option key={acc.account_code} value={acc.account_code}>
                        {acc.account_code} - {locale === 'ar' ? acc.name_ar : acc.name_en}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-[var(--text-muted)] mb-1">
                    {locale === 'ar' ? 'الاسم باللغة العربية' : 'Account Name (Arabic)'}
                  </label>
                  <input
                    type="text"
                    required
                    value={nameAr}
                    onChange={(e) => setNameAr(e.target.value)}
                    placeholder="مثال: نقدية دولار"
                    className="w-full px-3 py-1.5 border border-[var(--border-base)] bg-[var(--bg-base)] rounded-lg text-sm text-[var(--text-bright)] focus:outline-none focus:ring-2 focus:ring-teal-500"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[var(--text-muted)] mb-1">
                    {locale === 'ar' ? 'الاسم باللغة الإنجليزية' : 'Account Name (English)'}
                  </label>
                  <input
                    type="text"
                    required
                    value={nameEn}
                    onChange={(e) => setNameEn(e.target.value)}
                    placeholder="e.g. Dollar Cash"
                    className="w-full px-3 py-1.5 border border-[var(--border-base)] bg-[var(--bg-base)] rounded-lg text-sm text-[var(--text-bright)] focus:outline-none focus:ring-2 focus:ring-teal-500"
                  />
                </div>
              </div>

              <div className="grid grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-[var(--text-muted)] mb-1">
                    {locale === 'ar' ? 'تصنيف الحساب' : 'Account Type'}
                  </label>
                  <select
                    value={accountType}
                    onChange={(e) => setAccountType(e.target.value)}
                    className="w-full px-3 py-1.5 border border-[var(--border-base)] bg-[var(--bg-base)] rounded-lg text-sm text-[var(--text-bright)] focus:outline-none focus:ring-2 focus:ring-teal-500 text-xs"
                  >
                    {accountTypes.map(type => (
                      <option key={type.value} value={type.value}>
                        {locale === 'ar' ? type.labelAr : type.labelEn}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[var(--text-muted)] mb-1">
                    {locale === 'ar' ? 'طبيعة الحساب' : 'Account Nature'}
                  </label>
                  <select
                    value={nature}
                    onChange={(e) => setNature(e.target.value)}
                    className="w-full px-3 py-1.5 border border-[var(--border-base)] bg-[var(--bg-base)] rounded-lg text-sm text-[var(--text-bright)] focus:outline-none focus:ring-2 focus:ring-teal-500 text-xs"
                  >
                    {natures.map(nat => (
                      <option key={nat.value} value={nat.value}>
                        {locale === 'ar' ? nat.labelAr : nat.labelEn}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[var(--text-muted)] mb-1">
                    {locale === 'ar' ? 'عملة الحساب' : 'Currency'}
                  </label>
                  <select
                    value={currency}
                    onChange={(e) => setCurrency(e.target.value)}
                    className="w-full px-3 py-1.5 border border-[var(--border-base)] bg-[var(--bg-base)] rounded-lg text-sm text-[var(--text-bright)] focus:outline-none focus:ring-2 focus:ring-teal-500"
                  >
                    <option value="ILS">ILS / شيكل ₪</option>
                    <option value="USD">USD / دولار $</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-[var(--text-muted)] mb-1">
                    {locale === 'ar' ? 'الرصيد الافتتاحي' : 'Opening Balance'}
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    required
                    value={openingBalance}
                    onChange={(e) => setOpeningBalance(e.target.value)}
                    className="w-full px-3 py-1.5 border border-[var(--border-base)] bg-[var(--bg-base)] rounded-lg text-sm text-[var(--text-bright)] focus:outline-none focus:ring-2 focus:ring-teal-500 font-mono"
                  />
                </div>
                
                {editMode && (
                  <div>
                    <label className="block text-xs font-semibold text-[var(--text-muted)] mb-1">
                      {locale === 'ar' ? 'الرصيد الجاري الحالي' : 'Current Balance'}
                    </label>
                    <input
                      type="number"
                      step="0.01"
                      required
                      value={currentBalance}
                      onChange={(e) => setCurrentBalance(e.target.value)}
                      className="w-full px-3 py-1.5 border border-[var(--border-base)] bg-[var(--bg-base)] rounded-lg text-sm text-[var(--text-bright)] focus:outline-none focus:ring-2 focus:ring-teal-500 font-mono"
                    />
                  </div>
                )}
              </div>

              <div>
                <label className="block text-xs font-semibold text-[var(--text-muted)] mb-1">
                  {locale === 'ar' ? 'ملاحظات وتفاصيل' : 'Notes & Details'}
                </label>
                <textarea
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  rows={2}
                  className="w-full px-3 py-1.5 border border-[var(--border-base)] bg-[var(--bg-base)] rounded-lg text-sm text-[var(--text-bright)] focus:outline-none focus:ring-2 focus:ring-teal-500"
                />
              </div>

              <div className="pt-4 border-t border-[var(--border-base)] flex items-center justify-end gap-3 bg-[var(--bg-surface)]">
                <button
                  type="button"
                  onClick={() => setShowModal(false)}
                  className="px-4 py-2 rounded-lg border border-[var(--border-base)] text-sm text-[var(--text-muted)] hover:bg-[var(--bg-hover)] transition-all cursor-pointer"
                >
                  {t('cancel')}
                </button>
                <button
                  type="submit"
                  disabled={loading}
                  className="px-4 py-2 rounded-lg bg-teal-400 hover:bg-teal-300 text-[#0d1117] text-sm font-semibold transition-all cursor-pointer disabled:opacity-50"
                >
                  {loading ? t('loading') : t('save')}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Balance Adjustment Dialog Modal */}
      {showAdjDialog && adjDetails && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-[var(--bg-surface)] border border-[var(--border-base)] rounded-xl max-w-md w-full overflow-hidden shadow-2xl animate-scaleIn">
            <div className="p-4 border-b border-[var(--border-base)] flex items-center justify-between bg-[var(--bg-base)]">
              <h3 className="text-md font-bold text-[var(--text-bright)]">
                {locale === 'ar' ? 'تسوية رصيد الحساب' : 'Account Balance Adjustment'}
              </h3>
              <button 
                type="button"
                onClick={() => { setShowAdjDialog(false); setAdjDetails(null); }}
                className="text-[var(--text-muted)] hover:text-[var(--text-bright)] text-xl cursor-pointer"
              >
                &times;
              </button>
            </div>

            <div className="p-6 space-y-4 text-start">
              {adjDetails.openingChanged && (
                <div className="p-3 rounded-lg bg-teal-500/10 border border-teal-500/20 text-xs space-y-1">
                  <div className="font-bold text-teal-400">{locale === 'ar' ? 'تعديل الرصيد الافتتاحي' : 'Opening Balance Adjustment'}</div>
                  <div className="grid grid-cols-3 gap-2 mt-1">
                    <div>
                      <span className="text-[var(--text-muted)] block">{locale === 'ar' ? 'الحالي' : 'Current'}</span>
                      <span className="font-mono text-[var(--text-bright)]">{ERPFormatter.formatNumber(adjDetails.origOpening, locale, 2)}</span>
                    </div>
                    <div>
                      <span className="text-[var(--text-muted)] block">{locale === 'ar' ? 'الجديد' : 'New'}</span>
                      <span className="font-mono text-[var(--text-bright)]">{ERPFormatter.formatNumber(adjDetails.newOpening, locale, 2)}</span>
                    </div>
                    <div>
                      <span className="text-[var(--text-muted)] block">{locale === 'ar' ? 'الفارق' : 'Difference'}</span>
                      <span className={`font-mono font-bold ${(adjDetails.newOpening - adjDetails.origOpening) >= 0 ? 'text-emerald-400' : 'text-red-400'}`}>
                        {ERPFormatter.formatNumber(adjDetails.newOpening - adjDetails.origOpening, locale, 2)}
                      </span>
                    </div>
                  </div>
                </div>
              )}

              {adjDetails.currentChanged && (
                <div className="p-3 rounded-lg bg-teal-500/10 border border-teal-500/20 text-xs space-y-1">
                  <div className="font-bold text-teal-400">{locale === 'ar' ? 'تعديل الرصيد الجاري' : 'Current Balance Adjustment'}</div>
                  <div className="grid grid-cols-3 gap-2 mt-1">
                    <div>
                      <span className="text-[var(--text-muted)] block">{locale === 'ar' ? 'الحالي' : 'Current'}</span>
                      <span className="font-mono text-[var(--text-bright)]">{ERPFormatter.formatNumber(adjDetails.origCurrent, locale, 2)}</span>
                    </div>
                    <div>
                      <span className="text-[var(--text-muted)] block">{locale === 'ar' ? 'الجديد' : 'New'}</span>
                      <span className="font-mono text-[var(--text-bright)]">{ERPFormatter.formatNumber(adjDetails.newCurrent, locale, 2)}</span>
                    </div>
                    <div>
                      <span className="text-[var(--text-muted)] block">{locale === 'ar' ? 'الفارق' : 'Difference'}</span>
                      <span className={`font-mono font-bold ${(adjDetails.newCurrent - adjDetails.origCurrent) >= 0 ? 'text-emerald-400' : 'text-red-400'}`}>
                        {ERPFormatter.formatNumber(adjDetails.newCurrent - adjDetails.origCurrent, locale, 2)}
                      </span>
                    </div>
                  </div>
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-[var(--text-muted)] mb-1">
                  {locale === 'ar' ? 'تاريخ التسوية' : 'Adjustment Date'}
                </label>
                <input
                  type="date"
                  value={adjDetails.date}
                  onChange={(e) => setAdjDetails({ ...adjDetails, date: e.target.value })}
                  className="w-full px-3 py-1.5 border border-[var(--border-base)] bg-[var(--bg-base)] rounded-lg text-sm text-[var(--text-bright)] focus:outline-none focus:ring-2 focus:ring-teal-500"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[var(--text-muted)] mb-1">
                  {locale === 'ar' ? 'سبب التسوية (إجباري)' : 'Adjustment Reason (Mandatory)'}
                </label>
                <textarea
                  required
                  rows={2}
                  placeholder={locale === 'ar' ? 'اكتب سبب تسوية وتعديل رصيد الحساب المالي...' : 'Explain the reason for this account balance change...'}
                  value={adjDetails.reason}
                  onChange={(e) => setAdjDetails({ ...adjDetails, reason: e.target.value })}
                  className="w-full px-3 py-1.5 border border-[var(--border-base)] bg-[var(--bg-base)] rounded-lg text-sm text-[var(--text-bright)] focus:outline-none focus:ring-2 focus:ring-teal-500"
                />
              </div>

              <div className="pt-4 border-t border-[var(--border-base)] flex items-center justify-end gap-3 bg-[var(--bg-surface)]">
                <button
                  type="button"
                  onClick={() => { setShowAdjDialog(false); setAdjDetails(null); }}
                  className="px-4 py-2 rounded-lg border border-[var(--border-base)] text-sm text-[var(--text-muted)] hover:bg-[var(--bg-hover)] transition-all cursor-pointer"
                >
                  {locale === 'ar' ? 'إلغاء' : 'Cancel'}
                </button>
                <button
                  type="button"
                  disabled={loading || !adjDetails.reason.trim()}
                  onClick={handleSaveAdjustment}
                  className="px-4 py-2 rounded-lg bg-teal-400 hover:bg-teal-300 text-[#0d1117] text-sm font-semibold transition-all cursor-pointer disabled:opacity-50"
                >
                  {loading ? t('loading') : (locale === 'ar' ? 'حفظ التسوية' : 'Save Adjustment')}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
