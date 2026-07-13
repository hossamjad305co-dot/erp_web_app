'use client';

import React, { useState, useEffect, useRef } from 'react';
import { useTranslation } from './rtl-provider';
import { ERPFormatter } from '@/services/formatter';
import { useToast } from './toast-provider';
import { useLoading } from './loading-provider';
import { 
  Plus, Trash, CheckCircle, AlertCircle, Search, Eye, Edit, RotateCcw, 
  Trash2, Printer, FileDown, ArrowRightLeft, X 
} from 'lucide-react';

interface Account {
  account_code: string;
  name_ar: string;
  name_en: string;
}

interface JVLine {
  accountCode: string;
  debit: number;
  credit: number;
  notes: string;
}

interface JournalEntryHeader {
  journal_id: string;
  entry_date: string;
  ref_type: string;
  ref_no: string;
  description: string;
  authorized_operator: string;
  total_amount: number;
  created_at: string;
}

interface DetailedJournalEntry extends JournalEntryHeader {
  lines: {
    id: number;
    account_code: string;
    name_ar: string;
    name_en: string;
    debit: number;
    credit: number;
    notes: string;
  }[];
}

interface JournalEntryProps {
  prefilledJournalId?: string | null;
  clearPrefilled?: () => void;
}

export default function JournalEntry({ prefilledJournalId, clearPrefilled }: JournalEntryProps = {}) {
  const { locale, t } = useTranslation();
  const { showToast } = useToast();
  const { registerLoadingTask } = useLoading();
  
  // Tab states: 'list' | 'form'
  const [activeSubTab, setActiveSubTab] = useState<'list' | 'form'>('list');
  
  // Data states
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [journalEntries, setJournalEntries] = useState<JournalEntryHeader[]>([]);
  
  // Form states
  const [editMode, setEditMode] = useState(false);
  const [editJournalId, setEditJournalId] = useState<string | null>(null);
  const [entryDate, setEntryDate] = useState(new Date().toISOString().split('T')[0]);
  const [description, setDescription] = useState('');
  const [lines, setLines] = useState<JVLine[]>([
    { accountCode: '', debit: 0, credit: 0, notes: '' },
    { accountCode: '', debit: 0, credit: 0, notes: '' }
  ]);
  
  // Filtering states
  const [startDate, setStartDate] = useState(
    new Date(new Date().getFullYear(), new Date().getMonth(), 1).toISOString().split('T')[0]
  );
  const [endDate, setEndDate] = useState(new Date().toISOString().split('T')[0]);
  const [searchQuery, setSearchQuery] = useState('');
  
  // Detail Modal states
  const [selectedJvId, setSelectedJvId] = useState<string | null>(null);
  const [detailedJv, setDetailedJv] = useState<DetailedJournalEntry | null>(null);
  const [loadingDetail, setLoadingDetail] = useState(false);
  
  // User info state
  const [currentUser, setCurrentUser] = useState<any>(null);

  // Deletion Modal states
  const [deleteJvId, setDeleteJvId] = useState<string | null>(null);
  const [deleteReason, setDeleteReason] = useState('');
  const [deleteIsLinked, setDeleteIsLinked] = useState(false);
  const [deleteSourceModule, setDeleteSourceModule] = useState('');
  const [deleteSourceId, setDeleteSourceId] = useState('');
  const [deleteOption, setDeleteOption] = useState<'only_jv' | 'full_source'>('only_jv');
  const [showDeleteModal, setShowDeleteModal] = useState(false);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const printRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    fetchAccounts();
    fetchJournalEntries();

    const fetchCurrentUser = async () => {
      try {
        const res = await fetch('/api/auth/me');
        if (res.ok) {
          const data = await res.json();
          setCurrentUser(data.user);
        }
      } catch (err) {
        console.error('Error fetching current user:', err);
      }
    };
    fetchCurrentUser();

    const handleOpenJournal = (e: Event) => {
      const customEvent = e as CustomEvent;
      if (customEvent.detail?.journalId) {
        setSelectedJvId(String(customEvent.detail.journalId));
        setActiveSubTab('list');
      }
    };
    window.addEventListener('open-journal', handleOpenJournal);
    return () => {
      window.removeEventListener('open-journal', handleOpenJournal);
    };
  }, []);

  useEffect(() => {
    if (prefilledJournalId) {
      setSelectedJvId(prefilledJournalId);
      setActiveSubTab('list');
      if (clearPrefilled) clearPrefilled();
    }
  }, [prefilledJournalId]);

  useEffect(() => {
    fetchJournalEntries();
  }, [startDate, endDate, searchQuery]);

  useEffect(() => {
    if (selectedJvId) {
      fetchJvDetails(selectedJvId);
    } else {
      setDetailedJv(null);
    }
  }, [selectedJvId]);

  const fetchAccounts = async () => {
    try {
      const res = await fetch('/api/accounts');
      const data = await res.json();
      if (res.ok) {
        setAccounts(data.accounts || []);
      }
    } catch (err) {
      console.error(err);
    }
  };

  const fetchJournalEntries = async () => {
    const resolve = registerLoadingTask('journals');
    try {
      setLoading(true);
      const params = new URLSearchParams({
        startDate,
        endDate,
        search: searchQuery
      });
      const res = await fetch(`/api/vouchers/jv?${params.toString()}`);
      const data = await res.json();
      if (res.ok) {
        setJournalEntries(data.journalEntries || []);
      }
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
      resolve();
    }
  };

  const fetchJvDetails = async (id: string) => {
    try {
      setLoadingDetail(true);
      const res = await fetch(`/api/vouchers/jv?id=${id}`);
      const data = await res.json();
      if (res.ok) {
        setDetailedJv(data.journalEntry);
      }
    } catch (err) {
      console.error(err);
    } finally {
      setLoadingDetail(false);
    }
  };

  const handleLineChange = (index: number, field: keyof JVLine, val: any) => {
    const updated = [...lines];
    if (field === 'debit') {
      updated[index].debit = Number(val) || 0;
      if (updated[index].debit > 0) updated[index].credit = 0; // mutually exclusive
    } else if (field === 'credit') {
      updated[index].credit = Number(val) || 0;
      if (updated[index].credit > 0) updated[index].debit = 0; // mutually exclusive
    } else {
      updated[index][field] = val as never;
    }
    setLines(updated);
  };

  const addLine = () => {
    setLines([...lines, { accountCode: '', debit: 0, credit: 0, notes: '' }]);
  };

  const removeLine = (index: number) => {
    if (lines.length <= 2) return;
    setLines(lines.filter((_, i) => i !== index));
  };

  // Computations
  const totalDebits = lines.reduce((sum, l) => sum + l.debit, 0);
  const totalCredits = lines.reduce((sum, l) => sum + l.credit, 0);
  const difference = Math.abs(totalDebits - totalCredits);
  const isBalanced = difference < 0.01 && totalDebits > 0;

  const handleAutoBalance = () => {
    const diff = totalDebits - totalCredits;
    if (Math.abs(diff) < 0.01) return;
    const balanceAmount = Math.abs(diff);
    
    // Check if we can find an empty account row to fill instead of creating a new row
    const emptyRowIndex = lines.findIndex(l => !l.accountCode && !l.debit && !l.credit);
    if (emptyRowIndex > -1) {
      const updated = [...lines];
      updated[emptyRowIndex].debit = diff < 0 ? balanceAmount : 0;
      updated[emptyRowIndex].credit = diff > 0 ? balanceAmount : 0;
      updated[emptyRowIndex].notes = locale === 'ar' ? 'موازنة تلقائية' : 'Auto balanced';
      setLines(updated);
    } else {
      setLines([...lines, {
        accountCode: '',
        debit: diff < 0 ? balanceAmount : 0,
        credit: diff > 0 ? balanceAmount : 0,
        notes: locale === 'ar' ? 'موازنة تلقائية' : 'Auto balanced'
      }]);
    }
  };

  useEffect(() => {
    const handleShortcut = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'b') {
        e.preventDefault();
        handleAutoBalance();
      }
    };
    window.addEventListener('keydown', handleShortcut);
    return () => window.removeEventListener('keydown', handleShortcut);
  }, [lines, totalDebits, totalCredits, locale]);

  const handlePostJV = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSuccess('');
    
    if (!isBalanced) {
      setError(locale === 'ar' 
        ? 'القيد غير متزن. يجب أن يتساوى مجموع الجانب المدين مع الجانب الدائن.' 
        : 'JV is unbalanced. Total Debits must equal Total Credits.'
      );
      return;
    }

    // Filter empty lines
    const validLines = lines.filter(l => l.accountCode !== '');
    if (validLines.length < 2) {
      setError(locale === 'ar' ? 'يجب إدخال حسابين على الأقل للقيد.' : 'At least two account lines are required.');
      return;
    }

    // Validation checks
    for (let i = 0; i < validLines.length; i++) {
      const line = validLines[i];
      if (line.debit === 0 && line.credit === 0) {
        setError(locale === 'ar' 
          ? `السطر ${i + 1}: يجب تحديد مبلغ مدين أو دائن أكبر من الصفر.` 
          : `Line ${i + 1}: Must specify a debit or credit amount greater than zero.`
        );
        return;
      }
    }

    setLoading(true);

    try {
      const url = '/api/vouchers/jv';
      const method = editMode ? 'PUT' : 'POST';
      const bodyPayload = editMode ? {
        journalId: editJournalId,
        entryDate,
        description,
        lines: validLines
      } : {
        entryDate,
        refType: 'Manual',
        refNo: 'MANUAL',
        description,
        lines: validLines
      };

      const res = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(bodyPayload),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.message || 'JV Saving failed');
      }

      setSuccess(locale === 'ar' 
        ? 'تم حفظ وترحيل القيد المحاسبي بنجاح ورقم الحركة: ' + data.journalId 
        : 'JV saved and posted successfully with ID: ' + data.journalId
      );
      
      // Reset form
      handleCancelForm();
      fetchJournalEntries();
      
      // Switch back to list after delay
      setTimeout(() => {
        setActiveSubTab('list');
        setSuccess('');
      }, 1500);

    } catch (err: any) {
      setError(err.message || 'Error saving JV');
    } finally {
      setLoading(false);
    }
  };

  const handleCancelForm = () => {
    setEditMode(false);
    setEditJournalId(null);
    setDescription('');
    setEntryDate(new Date().toISOString().split('T')[0]);
    setLines([
      { accountCode: '', debit: 0, credit: 0, notes: '' },
      { accountCode: '', debit: 0, credit: 0, notes: '' }
    ]);
    setError('');
  };

  const handleStartEdit = async (entry: JournalEntryHeader) => {
    setError('');
    setSuccess('');
    setLoading(true);
    try {
      const res = await fetch(`/api/vouchers/jv?id=${entry.journal_id}`);
      const data = await res.json();
      if (res.ok) {
        const jv = data.journalEntry;
        setEditMode(true);
        setEditJournalId(jv.journal_id);
        setEntryDate(jv.entry_date.split(/[T ]/)[0]);
        setDescription(jv.description);
        setLines(jv.lines.map((l: any) => ({
          accountCode: l.account_code,
          debit: l.debit,
          credit: l.credit,
          notes: l.notes || ''
        })));
        setActiveSubTab('form');
      } else {
        showToast(data.message || (locale === 'ar' ? 'فشل تحميل تفاصيل السند' : 'Failed to load details for editing'), 'error');
      }
    } catch (err: any) {
      console.error(err);
      showToast(locale === 'ar' ? 'خطأ في تحميل تفاصيل السند' : 'Error fetching JV details', 'error');
    } finally {
      setLoading(false);
    }
  };

  const handleDeleteJvClick = (id: string) => {
    setDeleteJvId(id);
    setDeleteReason('');
    setDeleteIsLinked(false);
    setDeleteSourceModule('');
    setDeleteSourceId('');
    setDeleteOption('only_jv');
    setShowDeleteModal(true);
  };

  const handleConfirmDelete = async () => {
    if (!deleteReason.trim()) {
      showToast(locale === 'ar' ? 'يرجى إدخال سبب الحذف' : 'Please enter a deletion reason', 'warning');
      return;
    }

    try {
      setLoading(true);
      const params = new URLSearchParams({
        id: deleteJvId || '',
        reason: deleteReason
      });
      if (deleteIsLinked) {
        params.append('deleteOption', deleteOption);
      }
      
      const res = await fetch(`/api/vouchers/jv?${params.toString()}`, {
        method: 'DELETE'
      });
      
      const data = await res.json();
      if (res.ok) {
        if (data.isLinked) {
          setDeleteIsLinked(true);
          setDeleteSourceModule(data.sourceModule);
          setDeleteSourceId(data.sourceId);
        } else {
          showToast(locale === 'ar' ? 'تم حذف السند بنجاح' : 'Journal entry deleted successfully', 'success');
          setShowDeleteModal(false);
          fetchJournalEntries();
        }
      } else {
        showToast(data.message || (locale === 'ar' ? 'فشل حذف السند' : 'Deletion failed'), 'error');
      }
    } catch (err: any) {
      showToast(err.message || (locale === 'ar' ? 'خطأ أثناء حذف السند' : 'Error deleting journal entry'), 'error');
    } finally {
      setLoading(false);
    }
  };

  const handleReverseJv = async (id: string) => {
    const confirmMsg = locale === 'ar'
      ? `هل أنت متأكد من توليد قيد عكسي تلقائي للقيد رقم ${id}؟`
      : `Are you sure you want to generate a reversal journal entry for ${id}?`;
    
    if (!confirm(confirmMsg)) return;

    try {
      setLoading(true);
      const res = await fetch('/api/vouchers/jv', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'reverse',
          originalJournalId: id
        })
      });
      const data = await res.json();
      if (res.ok) {
        showToast(locale === 'ar' 
          ? `تم توليد القيد العكسي بنجاح برقم: ${data.journalId}` 
          : `Reversal entry posted successfully with ID: ${data.journalId}`,
          'success'
        );
        fetchJournalEntries();
      } else {
        showToast(data.message || (locale === 'ar' ? 'فشل توليد القيد العكسي' : 'Reversal failed'), 'error');
      }
    } catch (err: any) {
      showToast(err.message || (locale === 'ar' ? 'خطأ أثناء توليد القيد العكسي' : 'Error reversing journal entry'), 'error');
    } finally {
      setLoading(false);
    }
  };

  const handlePrint = () => {
    const printContent = printRef.current?.innerHTML;
    const originalContent = document.body.innerHTML;
    
    if (printContent) {
      const iframe = document.createElement('iframe');
      iframe.style.position = 'absolute';
      iframe.style.width = '0px';
      iframe.style.height = '0px';
      iframe.style.border = 'none';
      document.body.appendChild(iframe);
      
      const doc = iframe.contentWindow?.document;
      if (doc) {
        doc.open();
        doc.write(`
          <html dir="${locale === 'ar' ? 'rtl' : 'ltr'}">
            <head>
              <title>Journal Voucher / سند قيد يومية</title>
              <style>
                body {
                  font-family: 'Cairo', 'Inter', sans-serif;
                  padding: 20px;
                  color: #000;
                  background: #fff;
                }
                .header {
                  text-align: center;
                  margin-bottom: 30px;
                  border-bottom: 2px solid #000;
                  padding-bottom: 10px;
                }
                .meta-table {
                  width: 100%;
                  margin-bottom: 20px;
                  border-collapse: collapse;
                }
                .meta-table td {
                  padding: 6px;
                  font-size: 14px;
                }
                .lines-table {
                  width: 100%;
                  border-collapse: collapse;
                  margin-bottom: 40px;
                }
                .lines-table th, .lines-table td {
                  border: 1px solid #000;
                  padding: 8px;
                  font-size: 13px;
                  text-align: start;
                }
                .lines-table th {
                  background-color: #f2f2f2;
                }
                .total-row {
                  font-weight: bold;
                  background-color: #f9f9f9;
                }
                .signatures {
                  margin-top: 50px;
                  display: flex;
                  justify-content: space-between;
                }
                .sig-box {
                  text-align: center;
                  width: 30%;
                  border-top: 1px dashed #000;
                  padding-top: 8px;
                  font-size: 14px;
                }
                .no-print { display: none; }
              </style>
            </head>
            <body>
              ${printContent}
              <script>
                window.onload = function() {
                  window.print();
                  setTimeout(function() {
                    window.frameElement.remove();
                  }, 100);
                };
              </script>
            </body>
          </html>
        `);
        doc.close();
      }
    }
  };

  return (
    <div className="space-y-6">
      {/* Sub Tabs Header */}
      <div className="flex items-center justify-between border-b border-[var(--border-base)] pb-2 no-print">
        <div className="flex gap-4">
          <button
            onClick={() => {
              setActiveSubTab('list');
              handleCancelForm();
            }}
            className={`pb-2 px-1 text-sm font-semibold border-b-2 transition-all cursor-pointer ${
              activeSubTab === 'list' 
                ? 'border-teal-400 text-teal-400' 
                : 'border-transparent text-[var(--text-muted)] hover:text-[var(--text-bright)]'
            }`}
          >
            {locale === 'ar' ? 'سجل القيود المحاسبية' : 'Journal Entries Review'}
          </button>
          
          <button
            onClick={() => setActiveSubTab('form')}
            className={`pb-2 px-1 text-sm font-semibold border-b-2 transition-all cursor-pointer ${
              activeSubTab === 'form' 
                ? 'border-teal-400 text-teal-400' 
                : 'border-transparent text-[var(--text-muted)] hover:text-[var(--text-bright)]'
            }`}
          >
            {editMode 
              ? (locale === 'ar' ? `تعديل قيد: ${editJournalId}` : `Edit JV: ${editJournalId}`)
              : (locale === 'ar' ? 'إدخال قيد يومية يدوي' : 'New Journal Entry')}
          </button>
        </div>
      </div>

      {/* 1. LIST VIEW */}
      {activeSubTab === 'list' && (
        <div className="p-6 rounded-xl border border-[var(--border-base)] bg-[var(--bg-surface)] shadow-lg space-y-6 text-start no-print">
          <div>
            <h2 className="text-xl font-bold text-[var(--text-bright)]">
              {locale === 'ar' ? 'مراجعة وتدقيق القيود اليومية' : 'Journal Entries Registry'}
            </h2>
            <p className="text-xs text-[var(--text-muted)] mt-1">
              {locale === 'ar' 
                ? 'استعراض القيود اليدوية والتلقائية والبحث بالرقم أو القيمة أو حساب القيد' 
                : 'Review manual and automatic entries, search details, check balances'}
            </p>
          </div>

          {/* Filtering Widgets */}
          <div className="bg-[var(--bg-base)] p-4 rounded-xl border border-[var(--border-base)] grid grid-cols-1 md:grid-cols-4 gap-4 items-end">
            <div>
              <label className="block text-xs font-semibold text-[var(--text-muted)] mb-1">
                {locale === 'ar' ? 'من تاريخ' : 'From Date'}
              </label>
              <input
                type="date"
                value={startDate}
                onChange={(e) => setStartDate(ERPFormatter.normalizeDigitsToLatin(e.target.value))}
                className="w-full px-3 py-1.5 border border-[var(--border-base)] bg-[var(--bg-surface)] rounded-lg text-sm text-[var(--text-bright)] focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[var(--text-muted)] mb-1">
                {locale === 'ar' ? 'إلى تاريخ' : 'To Date'}
              </label>
              <input
                type="date"
                value={endDate}
                onChange={(e) => setEndDate(ERPFormatter.normalizeDigitsToLatin(e.target.value))}
                className="w-full px-3 py-1.5 border border-[var(--border-base)] bg-[var(--bg-surface)] rounded-lg text-sm text-[var(--text-bright)] focus:outline-none"
              />
            </div>

            <div className="md:col-span-2">
              <label className="block text-xs font-semibold text-[var(--text-muted)] mb-1">
                {locale === 'ar' ? 'البحث عن قيد' : 'Search Entries'}
              </label>
              <div className="relative">
                <Search size={16} className="absolute left-3 top-2.5 text-[var(--text-muted)]" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder={locale === 'ar' ? 'رقم القيد، المرجع، الشرح، الرمز، القيمة...' : 'JV No, reference, account, value...'}
                  className="w-full pl-9 pr-3 py-1.5 border border-[var(--border-base)] bg-[var(--bg-surface)] rounded-lg text-sm text-[var(--text-bright)] focus:outline-none"
                />
              </div>
            </div>
          </div>

          {/* Registry Table */}
          <div className="border border-[var(--border-base)] rounded-lg overflow-hidden bg-[var(--bg-base)]">
            <table className="w-full text-sm">
              <thead className="bg-[var(--bg-surface)] text-[var(--text-muted)] border-b border-[var(--border-base)]">
                <tr>
                  <th className="py-2 px-3 text-start w-32">{locale === 'ar' ? 'رقم الحركة' : 'JV ID'}</th>
                  <th className="py-2 px-3 text-start w-28">{locale === 'ar' ? 'التاريخ' : 'Date'}</th>
                  <th className="py-2 px-3 text-start w-28">{locale === 'ar' ? 'المصدر / النوع' : 'Source'}</th>
                  <th className="py-2 px-3 text-start w-28">{locale === 'ar' ? 'المرجع' : 'Ref No'}</th>
                  <th className="py-2 px-3 text-start">{locale === 'ar' ? 'البيان العام للقيد' : 'Description'}</th>
                  <th className="py-2 px-3 text-start w-28">{locale === 'ar' ? 'المبلغ الإجمالي' : 'Total Amount'}</th>
                  <th className="py-2 px-3 text-center w-48">{locale === 'ar' ? 'العمليات' : 'Actions'}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#21262d]">
                {loading && journalEntries.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="text-center p-8 italic text-[var(--text-muted)]">
                      {t('loading')}
                    </td>
                  </tr>
                ) : journalEntries.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="text-center p-8 italic text-[var(--text-muted)]">
                      {locale === 'ar' ? 'لا يوجد قيود يومية مسجلة تطابق الفلاتر المحددة.' : 'No journal entry logs found for this filter.'}
                    </td>
                  </tr>
                ) : (
                  journalEntries.map((entry) => (
                    <tr key={entry.journal_id} className="hover:bg-[var(--bg-surface)]/30 transition-all font-mono text-xs">
                      <td className="p-3 text-start font-bold text-teal-400">{entry.journal_id}</td>
                      <td className="p-3 text-start text-[var(--text-bright)]">{entry.entry_date.split(/[T ]/)[0]}</td>
                      <td className="p-3 text-start">
                        <span className={`px-2 py-0.5 rounded text-[10px] font-semibold border ${
                          entry.ref_type === 'Manual' 
                            ? 'bg-purple-500/10 text-purple-400 border-purple-500/20' 
                            : 'bg-blue-500/10 text-blue-400 border-blue-500/20'
                        }`}>
                          {entry.ref_type === 'Manual' ? (locale === 'ar' ? 'يدوي' : 'Manual') : 
                           entry.ref_type === 'Invoice' ? (locale === 'ar' ? 'فاتورة' : 'Invoice') : 
                           entry.ref_type === 'Voucher' ? (locale === 'ar' ? 'سند نقدية' : 'Voucher') : entry.ref_type}
                        </span>
                      </td>
                      <td className="p-3 text-start text-[var(--text-muted)]">{entry.ref_no || '-'}</td>
                      <td className="p-3 text-start text-[var(--text-bright)] font-sans truncate max-w-[200px]" title={entry.description}>
                        {entry.description}
                      </td>
                      <td className="p-3 text-start font-bold text-emerald-400">
                        {ERPFormatter.formatNumber(entry.total_amount, locale, 2)} ₪
                      </td>
                      <td className="p-3 text-center flex items-center justify-center gap-1.5 font-sans">
                        <button
                          onClick={() => setSelectedJvId(entry.journal_id)}
                          className="p-1 rounded bg-[var(--bg-surface)] border border-[var(--border-base)] hover:bg-[var(--bg-hover)] text-[var(--text-muted)] hover:text-[var(--text-bright)] transition-all cursor-pointer"
                          title={locale === 'ar' ? 'عرض السند' : 'View Voucher'}
                        >
                          <Eye size={14} />
                        </button>
                        
                        {entry.ref_type === 'Manual' && (
                          <button
                            onClick={() => handleStartEdit(entry)}
                            className="p-1 rounded bg-teal-400/10 border border-teal-500/20 hover:bg-teal-400/20 text-teal-400 transition-all cursor-pointer"
                            title={locale === 'ar' ? 'تعديل السند' : 'Edit Manual JV'}
                          >
                            <Edit size={14} />
                          </button>
                        )}
                        {(entry.ref_type === 'Manual' || currentUser?.role === 'Administrator') && (
                          <button
                            onClick={() => handleDeleteJvClick(entry.journal_id)}
                            className="p-1 rounded bg-red-500/10 border border-red-500/20 hover:bg-red-500/20 text-red-400 transition-all cursor-pointer"
                            title={locale === 'ar' ? 'حذف السند' : 'Delete JV'}
                          >
                            <Trash2 size={14} />
                          </button>
                        )}
                        {entry.ref_type !== 'Manual' && (
                          <button
                            onClick={() => handleReverseJv(entry.journal_id)}
                            className="p-1 rounded bg-amber-500/10 border border-amber-500/20 hover:bg-amber-500/20 text-amber-400 transition-all cursor-pointer"
                            title={locale === 'ar' ? 'عكس القيد (قيد عكسي)' : 'Post Reversal Entry'}
                          >
                            <RotateCcw size={14} />
                          </button>
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* 2. FORM VIEW (ADD / EDIT) */}
      {activeSubTab === 'form' && (
        <div className="p-6 rounded-xl border border-[var(--border-base)] bg-[var(--bg-surface)] shadow-lg space-y-6 text-start no-print">
          {/* Header */}
          <div className="border-b border-[var(--border-base)] pb-4 flex items-center justify-between">
            <div>
              <h2 className="text-xl font-bold text-[var(--text-bright)]">
                {editMode 
                  ? (locale === 'ar' ? `تعديل القيد اليومي رقم: ${editJournalId}` : `Edit Journal Entry: ${editJournalId}`) 
                  : (locale === 'ar' ? 'إدخال قيد محاسبي يدوي' : 'Manual Journal Entry Posting')}
              </h2>
              <p className="text-xs text-[var(--text-muted)] mt-1">
                {locale === 'ar' ? 'إدخال التسويات المالية المباشرة وتوزيع المدين والدائن على شجرة الحسابات' : 'Direct general ledger adjustments and journal entry lines'}
              </p>
            </div>
            {editMode && (
              <button
                onClick={handleCancelForm}
                className="px-3 py-1 border border-red-500/20 bg-red-500/10 hover:bg-red-500/20 text-red-400 text-xs rounded-lg transition-all cursor-pointer"
              >
                {locale === 'ar' ? 'إلغاء التعديل' : 'Cancel Edit'}
              </button>
            )}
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

          <form onSubmit={handlePostJV} className="space-y-6">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-[var(--text-muted)] mb-1">
                  {locale === 'ar' ? 'تاريخ الاستحقاق والقيد' : 'Posting Date'}
                </label>
                <input
                  type="date"
                  required
                  value={entryDate}
                  onChange={(e) => setEntryDate(ERPFormatter.normalizeDigitsToLatin(e.target.value))}
                  className="w-full px-3 py-1.5 border border-[var(--border-base)] bg-[var(--bg-base)] rounded-lg text-sm text-[var(--text-bright)] focus:outline-none focus:ring-2 focus:ring-teal-500"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[var(--text-muted)] mb-1">
                  {locale === 'ar' ? 'البيان العام للقيد المحاسبي' : 'General Description'}
                </label>
                <input
                  type="text"
                  required
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder={locale === 'ar' ? 'مثال: تسوية فروقات مخزون أو أرباح...' : 'e.g. Year-end adjustment or equity splits'}
                  className="w-full px-3 py-1.5 border border-[var(--border-base)] bg-[var(--bg-base)] rounded-lg text-sm text-[var(--text-bright)] focus:outline-none focus:ring-2 focus:ring-teal-500"
                />
              </div>
            </div>

            {/* Lines Grid Table */}
            <div className="border border-[var(--border-base)] rounded-lg overflow-hidden bg-[var(--bg-base)]">
              <table className="w-full text-sm">
                <thead className="bg-[var(--bg-surface)] text-[var(--text-muted)] border-b border-[var(--border-base)]">
                  <tr>
                    <th className="py-2 px-3 text-start w-1/3">{locale === 'ar' ? 'الحساب المالي' : 'Account'}</th>
                    <th className="py-2 px-3 text-start w-28">{locale === 'ar' ? 'مدين (+)' : 'Debit (+)'}</th>
                    <th className="py-2 px-3 text-start w-28">{locale === 'ar' ? 'دائن (-)' : 'Credit (-)'}</th>
                    <th className="py-2 px-3 text-start">{locale === 'ar' ? 'الشرح التفصيلي للسطر' : 'Line Notes'}</th>
                    <th className="py-2 px-3 text-center w-12">&nbsp;</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#21262d]">
                  {lines.map((line, idx) => (
                    <tr key={idx} className="hover:bg-[var(--bg-surface)]/30 transition-all">
                      <td className="p-2">
                        <input
                          type="text"
                          value={line.accountCode}
                          required
                          onChange={(e) => handleLineChange(idx, 'accountCode', ERPFormatter.normalizeDigitsToLatin(e.target.value))}
                          list={`accounts-list-${idx}`}
                          placeholder={locale === 'ar' ? 'ابحث برمز أو اسم الحساب...' : 'Search code or name...'}
                          className="w-full px-2 py-1 border border-[var(--border-base)] bg-[var(--bg-base)] rounded text-sm text-[var(--text-bright)] focus:outline-none focus:ring-2 focus:ring-teal-500 font-mono"
                        />
                        <datalist id={`accounts-list-${idx}`}>
                          {accounts.map(acc => (
                            <option key={acc.account_code} value={acc.account_code}>
                              {acc.account_code} - {locale === 'ar' ? acc.name_ar : acc.name_en}
                            </option>
                          ))}
                        </datalist>
                        {(() => {
                          const matched = accounts.find(a => a.account_code === line.accountCode);
                          if (matched) {
                            return (
                              <span className="text-[10px] text-teal-400 block mt-0.5 truncate font-sans px-1">
                                {locale === 'ar' ? matched.name_ar : matched.name_en}
                              </span>
                            );
                          }
                          return null;
                        })()}
                      </td>
                      <td className="p-2">
                        <input
                          type="number"
                          step="0.01"
                          min="0"
                          value={line.debit || ''}
                          onChange={(e) => handleLineChange(idx, 'debit', ERPFormatter.normalizeDigitsToLatin(e.target.value))}
                          placeholder="0.00"
                          className="w-full px-2 py-1 border border-[var(--border-base)] bg-[var(--bg-base)] rounded text-sm text-[var(--text-bright)] focus:outline-none text-right font-mono"
                        />
                      </td>
                      <td className="p-2">
                        <input
                          type="number"
                          step="0.01"
                          min="0"
                          value={line.credit || ''}
                          onChange={(e) => handleLineChange(idx, 'credit', ERPFormatter.normalizeDigitsToLatin(e.target.value))}
                          placeholder="0.00"
                          className="w-full px-2 py-1 border border-[var(--border-base)] bg-[var(--bg-base)] rounded text-sm text-[var(--text-bright)] focus:outline-none text-right font-mono"
                        />
                      </td>
                      <td className="p-2">
                        <input
                          type="text"
                          value={line.notes}
                          onChange={(e) => handleLineChange(idx, 'notes', e.target.value)}
                          placeholder={locale === 'ar' ? 'ملاحظة للسطر...' : 'Line details...'}
                          className="w-full px-2 py-1 border border-[var(--border-base)] bg-[var(--bg-base)] rounded text-sm text-[var(--text-bright)] focus:outline-none"
                        />
                      </td>
                      <td className="p-2 text-center">
                        <button
                          type="button"
                          onClick={() => removeLine(idx)}
                          disabled={lines.length <= 2}
                          className="text-red-500 hover:text-red-400 p-1 cursor-pointer disabled:opacity-30 disabled:cursor-not-allowed"
                        >
                          <Trash size={16} />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>

              {/* Add Line & Auto-Balance buttons */}
              <div className="p-3 bg-[var(--bg-surface)]/50 border-t border-[var(--border-base)] text-start flex flex-wrap gap-3">
                <button
                  type="button"
                  onClick={addLine}
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[var(--border-base)] bg-[var(--bg-surface)] hover:bg-[var(--bg-hover)] text-xs text-[var(--text-muted)] transition-all cursor-pointer font-semibold"
                >
                  <Plus size={14} />
                  <span>{locale === 'ar' ? 'إضافة سطر حساب' : 'Add Ledger Row'}</span>
                </button>

                {difference >= 0.01 && (
                  <button
                    type="button"
                    onClick={handleAutoBalance}
                    className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-teal-500/30 bg-teal-500/10 hover:bg-teal-500/20 text-xs text-teal-400 transition-all cursor-pointer font-semibold"
                  >
                    <span>{locale === 'ar' ? '⚖️ موازنة القيد تلقائياً (Ctrl + B)' : '⚖️ Auto-Balance (Ctrl + B)'}</span>
                  </button>
                )}
              </div>
            </div>

            {/* Balancing Summary & Submission */}
            <div className="flex flex-col md:flex-row items-center justify-between gap-4 p-4 rounded-lg bg-[var(--bg-base)] border border-[var(--border-base)]">
              <div className="grid grid-cols-3 gap-6 text-center font-mono w-full md:w-auto">
                <div className="text-start">
                  <span className="block text-xs text-[var(--text-muted)]">{locale === 'ar' ? 'مجموع المدين' : 'Total Debit'}</span>
                  <span className="text-md font-bold text-emerald-400">{totalDebits.toFixed(2)} ₪</span>
                </div>
                <div className="text-start">
                  <span className="block text-xs text-[var(--text-muted)]">{locale === 'ar' ? 'مجموع الدائن' : 'Total Credit'}</span>
                  <span className="text-md font-bold text-teal-400">{totalCredits.toFixed(2)} ₪</span>
                </div>
                <div className="text-start">
                  <span className="block text-xs text-[var(--text-muted)]">{locale === 'ar' ? 'الفارق' : 'Balance Diff'}</span>
                  <span className={`text-md font-bold ${isBalanced ? 'text-emerald-400' : 'text-red-400'}`}>
                    {difference.toFixed(2)} ₪
                  </span>
                </div>
              </div>

              <div className="flex gap-3 w-full md:w-auto justify-end">
                <button
                  type="button"
                  onClick={handleCancelForm}
                  className="px-5 py-2 rounded-lg border border-[var(--border-base)] text-sm text-[var(--text-muted)] hover:bg-[var(--bg-hover)] transition-all cursor-pointer"
                >
                  {t('cancel')}
                </button>
                <button
                  type="submit"
                  disabled={loading || !isBalanced}
                  className={`px-6 py-2 rounded-lg text-sm font-semibold transition-all cursor-pointer ${
                    isBalanced 
                      ? 'bg-teal-400 hover:bg-teal-300 text-[#0d1117]' 
                      : 'bg-[var(--bg-hover)] text-[var(--text-muted)] border border-[var(--border-base)] cursor-not-allowed opacity-50'
                  }`}
                >
                  {loading ? t('loading') : t('save')}
                </button>
              </div>
            </div>
          </form>
        </div>
      )}

      {/* 3. DETAIL VIEW MODAL */}
      {selectedJvId && (
        <div className="fixed inset-0 bg-black/70 backdrop-blur-sm z-50 flex items-center justify-center p-4 no-print">
          <div className="bg-[var(--bg-surface)] border border-[var(--border-base)] rounded-xl max-w-3xl w-full overflow-hidden shadow-2xl animate-scaleIn flex flex-col max-h-[90vh]">
            <div className="p-4 border-b border-[var(--border-base)] flex items-center justify-between bg-[var(--bg-base)]">
              <h3 className="text-md font-bold text-[var(--text-bright)] flex items-center gap-2">
                <ArrowRightLeft size={18} className="text-teal-400" />
                <span>{locale === 'ar' ? `تفاصيل السند المحاسبي: ${selectedJvId}` : `JV Details: ${selectedJvId}`}</span>
              </h3>
              <button 
                onClick={() => setSelectedJvId(null)}
                className="text-[var(--text-muted)] hover:text-[var(--text-bright)] text-xl cursor-pointer"
              >
                <X size={20} />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-6 space-y-6">
              {loadingDetail || !detailedJv ? (
                <div className="py-12 text-center text-[var(--text-muted)] italic">{t('loading')}</div>
              ) : (
                <div className="space-y-6 text-start">
                  
                  {/* Printable Area Wrapper */}
                  <div ref={printRef} className="p-2 text-start">
                    {/* Header info */}
                    <div className="grid grid-cols-2 md:grid-cols-4 gap-4 bg-[var(--bg-base)]/80 p-4 rounded-xl border border-[var(--border-base)] text-xs">
                      <div>
                        <span className="block text-[var(--text-muted)] mb-1 font-semibold">{locale === 'ar' ? 'رقم السند:' : 'Voucher No:'}</span>
                        <span className="font-bold text-[var(--text-bright)] font-mono">{detailedJv.journal_id}</span>
                      </div>
                      <div>
                        <span className="block text-[var(--text-muted)] mb-1 font-semibold">{locale === 'ar' ? 'تاريخ السند:' : 'Posting Date:'}</span>
                        <span className="font-medium text-[var(--text-bright)] font-mono">{detailedJv.entry_date.split(/[T ]/)[0]}</span>
                      </div>
                      <div>
                        <span className="block text-[var(--text-muted)] mb-1 font-semibold">{locale === 'ar' ? 'المرجع والنوع:' : 'Ref & Type:'}</span>
                        <span className="font-medium text-[var(--text-bright)]">
                          {detailedJv.ref_type} {detailedJv.ref_no ? `(${detailedJv.ref_no})` : ''}
                        </span>
                      </div>
                      <div>
                        <span className="block text-[var(--text-muted)] mb-1 font-semibold">{locale === 'ar' ? 'المحاسب المسؤول:' : 'Prepared By:'}</span>
                        <span className="font-medium text-teal-400">{detailedJv.authorized_operator}</span>
                      </div>
                    </div>

                    {/* General description */}
                    <div className="p-3 bg-[var(--bg-base)]/40 rounded-lg border border-[var(--border-base)] text-xs">
                      <span className="font-semibold text-[var(--text-muted)] block mb-1">{locale === 'ar' ? 'البيان العام:' : 'General Description:'}</span>
                      <p className="text-[var(--text-bright)] text-sm">{detailedJv.description}</p>
                    </div>

                    {/* Table of lines */}
                    <div className="border border-[var(--border-base)] rounded-lg overflow-hidden bg-[var(--bg-base)] mt-4">
                      <table className="w-full text-xs">
                        <thead className="bg-[var(--bg-surface)] text-[var(--text-muted)] border-b border-[var(--border-base)]">
                          <tr>
                            <th className="py-2 px-3 text-start w-32">{locale === 'ar' ? 'حساب مالي' : 'Account Code'}</th>
                            <th className="py-2 px-3 text-start">{locale === 'ar' ? 'اسم الحساب' : 'Account Name'}</th>
                            <th className="py-2 px-3 text-right w-28">{locale === 'ar' ? 'مدين (+)' : 'Debit (+)'}</th>
                            <th className="py-2 px-3 text-right w-28">{locale === 'ar' ? 'دائن (-)' : 'Credit (-)'}</th>
                            <th className="py-2 px-3 text-start">{locale === 'ar' ? 'ملاحظات السطر' : 'Line Notes'}</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[#21262d] text-start font-mono">
                          {detailedJv.lines.map((line) => (
                            <tr key={line.id} className="hover:bg-[var(--bg-surface)]/30 transition-all">
                              <td className="p-2.5 text-start font-bold text-teal-400">{line.account_code}</td>
                              <td className="p-2.5 text-start font-sans text-[var(--text-bright)]">
                                {locale === 'ar' ? line.name_ar : line.name_en}
                              </td>
                              <td className="p-2.5 text-right font-bold text-emerald-400">
                                {line.debit > 0 ? line.debit.toFixed(2) + ' ₪' : '-'}
                              </td>
                              <td className="p-2.5 text-right font-bold text-teal-400">
                                {line.credit > 0 ? line.credit.toFixed(2) + ' ₪' : '-'}
                              </td>
                              <td className="p-2.5 text-start font-sans text-[var(--text-muted)]">{line.notes || '-'}</td>
                            </tr>
                          ))}
                          
                          {/* Totals row */}
                          <tr className="bg-[var(--bg-surface)] font-bold text-[var(--text-bright)] border-t border-[var(--border-base)]">
                            <td colSpan={2} className="p-3 text-start font-sans">
                              {locale === 'ar' ? 'الإجمالي المتوازن' : 'Total Balanced'}
                            </td>
                            <td className="p-3 text-right text-emerald-400">
                              {detailedJv.lines.reduce((sum, l) => sum + l.debit, 0).toFixed(2)} ₪
                            </td>
                            <td className="p-3 text-right text-teal-400">
                              {detailedJv.lines.reduce((sum, l) => sum + l.credit, 0).toFixed(2)} ₪
                            </td>
                            <td>&nbsp;</td>
                          </tr>
                        </tbody>
                      </table>
                    </div>

                    {/* Signature block for printed version */}
                    <div className="signatures hidden print:flex mt-12 justify-between">
                      <div className="sig-box border-t border-dashed border-gray-400 pt-2 text-center w-[30%]">
                        {locale === 'ar' ? 'المحاسب المسؤول' : 'Prepared By'}
                      </div>
                      <div className="sig-box border-t border-dashed border-gray-400 pt-2 text-center w-[30%]">
                        {locale === 'ar' ? 'المدير المالي' : 'Checked By'}
                      </div>
                      <div className="sig-box border-t border-dashed border-gray-400 pt-2 text-center w-[30%]">
                        {locale === 'ar' ? 'المدير العام للمؤسسة' : 'Approved By'}
                      </div>
                    </div>
                  </div>

                </div>
              )}
            </div>

            <div className="p-4 border-t border-[var(--border-base)] flex items-center justify-between bg-[var(--bg-surface)] no-print">
              <button
                onClick={() => setSelectedJvId(null)}
                className="px-4 py-2 border border-[var(--border-base)] rounded-lg text-sm text-[var(--text-muted)] hover:bg-[var(--bg-hover)] transition-all cursor-pointer"
              >
                {locale === 'ar' ? 'إغلاق' : 'Close'}
              </button>
              
              <div className="flex gap-2">
                <button
                  onClick={handlePrint}
                  disabled={loadingDetail || !detailedJv}
                  className="flex items-center gap-1.5 px-4 py-2 rounded-lg bg-teal-400 hover:bg-teal-300 text-[#0d1117] text-sm font-semibold transition-all cursor-pointer disabled:opacity-50"
                >
                  <Printer size={16} />
                  <span>{locale === 'ar' ? 'طباعة السند' : 'Print Voucher'}</span>
                </button>
                <button
                  onClick={handlePrint} // Trigger print where user can save as PDF directly
                  disabled={loadingDetail || !detailedJv}
                  className="flex items-center gap-1.5 px-4 py-2 rounded-lg border border-[var(--border-base)] bg-[var(--bg-surface)] hover:bg-[var(--bg-hover)] text-sm text-[var(--text-muted)] transition-all cursor-pointer disabled:opacity-50"
                >
                  <FileDown size={16} />
                  <span>{locale === 'ar' ? 'حفظ PDF' : 'Save PDF'}</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* 4. DELETION MODAL */}
      {showDeleteModal && (
        <div className="fixed inset-0 bg-black/70 backdrop-blur-sm z-50 flex items-center justify-center p-4 no-print font-sans">
          <div className="bg-[var(--bg-surface)] border border-red-500/30 rounded-xl max-w-md w-full overflow-hidden shadow-2xl animate-scaleIn flex flex-col">
            <div className="p-4 border-b border-[var(--border-base)] flex items-center justify-between bg-[var(--bg-base)]">
              <h3 className="text-md font-bold text-red-400 flex items-center gap-2">
                <Trash2 size={18} />
                <span>{locale === 'ar' ? `حذف القيد اليومي: ${deleteJvId}` : `Delete Journal Entry: ${deleteJvId}`}</span>
              </h3>
              <button 
                onClick={() => setShowDeleteModal(false)}
                className="text-[var(--text-muted)] hover:text-[var(--text-bright)] text-xl cursor-pointer"
              >
                <X size={20} />
              </button>
            </div>

            <div className="p-6 space-y-4 text-start">
              {deleteIsLinked ? (
                <div className="space-y-4">
                  <div className="p-3 bg-amber-500/15 border border-amber-500/30 rounded-lg text-amber-400 text-xs">
                    {locale === 'ar' 
                      ? `تنبيه: هذا القيد مرتبط بالمستند المصدر (${deleteSourceModule}) رقم: ${deleteSourceId}. يرجى اختيار خيار الحذف المناسب:`
                      : `Warning: This entry is linked to source document (${deleteSourceModule}) Ref: ${deleteSourceId}. Please select a delete option:`}
                  </div>

                  <div className="space-y-2">
                    <label className="flex items-start gap-2.5 p-2.5 rounded-lg border border-[var(--border-base)] bg-[var(--bg-base)] cursor-pointer hover:bg-[var(--bg-surface)] transition-all">
                      <input
                        type="radio"
                        name="deleteOption"
                        value="only_jv"
                        checked={deleteOption === 'only_jv'}
                        onChange={() => setDeleteOption('only_jv')}
                        className="mt-1 accent-teal-400"
                      />
                      <div>
                        <span className="block text-xs font-semibold text-[var(--text-bright)]">
                          {locale === 'ar' ? 'حذف القيد المحاسبي فقط' : 'Delete journal entry only'}
                        </span>
                        <span className="block text-[10px] text-[var(--text-muted)] mt-0.5 font-sans">
                          {locale === 'ar' ? 'يحذف القيد اليومي فقط، ويفصل الارتباط مع السند المصدر دون حذفه.' : 'Removes the journal entry but keeps the source transaction intact.'}
                        </span>
                      </div>
                    </label>

                    <label className="flex items-start gap-2.5 p-2.5 rounded-lg border border-[var(--border-base)] bg-[var(--bg-base)] cursor-pointer hover:bg-[var(--bg-surface)] transition-all">
                      <input
                        type="radio"
                        name="deleteOption"
                        value="full_source"
                        checked={deleteOption === 'full_source'}
                        onChange={() => setDeleteOption('full_source')}
                        className="mt-1 accent-teal-400"
                      />
                      <div>
                        <span className="block text-xs font-semibold text-[var(--text-bright)]">
                          {locale === 'ar' ? 'حذف المستند المصدر بالكامل (موصى به)' : 'Delete full source transaction (Recommended)'}
                        </span>
                        <span className="block text-[10px] text-[var(--text-muted)] mt-0.5 font-sans">
                          {locale === 'ar' ? 'يحذف القيد والمستند المصدر المرتبط معه، ويعيد حسابات الأرصدة والمخازن لطبيعتها.' : 'Soft-deletes both the JV and the source document, reverting customer/supplier balances and inventory.'}
                        </span>
                      </div>
                    </label>
                  </div>
                </div>
              ) : (
                <div className="p-3 bg-red-500/10 border border-red-500/20 rounded-lg text-red-400 text-xs">
                  {locale === 'ar' 
                    ? 'هل أنت متأكد من رغبتك في حذف هذا القيد؟ سيتم نقل السجل إلى سلة المحذوفات وتصفير تأثيره على الأرصدة.'
                    : 'Are you sure you want to delete this journal entry? The record will be soft-deleted and its balance impact reversed.'}
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-[var(--text-muted)] mb-1.5">
                  {locale === 'ar' ? 'سبب الحذف (مطلوب)' : 'Deletion Reason (Required)'}
                </label>
                <textarea
                  required
                  rows={3}
                  value={deleteReason}
                  onChange={(e) => setDeleteReason(e.target.value)}
                  placeholder={locale === 'ar' ? 'يرجى كتابة سبب الحذف هنا للتدقيق والمتابعة...' : 'Enter the deletion reason...'}
                  className="w-full px-3 py-2 border border-[var(--border-base)] bg-[var(--bg-base)] rounded-lg text-xs text-[var(--text-bright)] focus:outline-none focus:ring-2 focus:ring-teal-500"
                />
              </div>
            </div>

            <div className="p-4 border-t border-[var(--border-base)] flex items-center justify-between bg-[var(--bg-base)]">
              <button
                onClick={() => setShowDeleteModal(false)}
                className="px-4 py-2 border border-[var(--border-base)] rounded-lg text-xs text-[var(--text-muted)] hover:bg-[var(--bg-hover)] transition-all cursor-pointer"
              >
                {locale === 'ar' ? 'إلغاء' : 'Cancel'}
              </button>
              
              <button
                onClick={handleConfirmDelete}
                disabled={loading || !deleteReason.trim()}
                className="px-4 py-2 rounded-lg bg-red-500 hover:bg-red-400 text-white text-xs font-semibold transition-all cursor-pointer disabled:opacity-50"
              >
                {loading ? t('loading') : (locale === 'ar' ? 'تأكيد الحذف' : 'Confirm Delete')}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
