'use client';

import React, { useState, useEffect } from 'react';
import { useTranslation } from './rtl-provider';
import { ERPFormatter } from '@/services/formatter';
import { 
  Wallet, Landmark, ArrowDownLeft, ArrowUpRight, DollarSign, 
  Send, RefreshCw, FileText, CheckCircle2, AlertCircle, Printer, Calendar
} from 'lucide-react';

interface Account {
  account_code: string;
  name_ar: string;
  name_en: string;
  current_balance: number;
}

interface Partner {
  id: number;
  code: string;
  name: string;
}

interface CashboxTx {
  ref_no: string;
  transaction_date: string;
  transaction_type: string;
  currency: string;
  amount: number;
  amount_ils: number;
  notes: string;
  created_by: string;
}

export default function TreasurerDashboard() {
  const { locale, t } = useTranslation();

  // Selected sub-view/tab
  const [activeTab, setActiveTab] = useState<'overview' | 'receipt' | 'payment' | 'expense' | 'transfer' | 'closing' | 'report'>('overview');
  const [partnerSearch, setPartnerSearch] = useState('');
  const [expenseSearch, setExpenseSearch] = useState('');
  const [submitted, setSubmitted] = useState(false);

  // Balances & KPIs
  const [cashboxBalance, setCashboxBalance] = useState(0);
  const [bankBalance, setBankBalance] = useState(0);
  const [todayReceipts, setTodayReceipts] = useState(0);
  const [todayPayments, setTodayPayments] = useState(0);
  
  // Lists
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [partners, setPartners] = useState<Partner[]>([]);
  const [expenseAccounts, setExpenseAccounts] = useState<Account[]>([]);

  // Status Alerts
  const [loading, setLoading] = useState(false);
  const [successMsg, setSuccessMsg] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  // 1. Receipt & Payment Form fields
  const [voucherNo, setVoucherNo] = useState('');
  const [transactionDate, setTransactionDate] = useState(new Date().toISOString().split('T')[0]);
  const [selectedCashAccount, setSelectedCashAccount] = useState('1001'); // default 1001 Cash
  const [selectedPartnerId, setSelectedPartnerId] = useState('');
  const [voucherAmount, setVoucherAmount] = useState('');
  const [voucherNotes, setVoucherNotes] = useState('');

  // 2. Expense Form fields
  const [selectedExpenseAccount, setSelectedExpenseAccount] = useState('');

  // 3. Cash Transfer fields
  const [transferSource, setTransferSource] = useState('1001'); // default Cash
  const [transferTarget, setTransferTarget] = useState('1002'); // default Bank
  const [transferAmount, setTransferAmount] = useState('');
  const [transferNotes, setTransferNotes] = useState('');

  // 4. Report date filters & data
  const [startDate, setStartDate] = useState(new Date().toISOString().split('T')[0]);
  const [endDate, setEndDate] = useState(new Date().toISOString().split('T')[0]);
  const [reportTransactions, setReportTransactions] = useState<CashboxTx[]>([]);
  const [reportSummary, setReportSummary] = useState<any>(null);

  // Load initial data
  useEffect(() => {
    fetchBalancesAndOverview();
    fetchOptionsData();
  }, [activeTab]);

  // Generate Reference numbers based on forms
  useEffect(() => {
    setErrorMsg('');
    setSuccessMsg('');
    fetchNextVoucherNo();
    setPartnerSearch('');
    setExpenseSearch('');
    setSubmitted(false);
    if (activeTab === 'receipt' || activeTab === 'payment' || activeTab === 'expense') {
      setSelectedCashAccount('1001');
    }
  }, [activeTab]);

  const fetchNextVoucherNo = async () => {
    const typeMap: Record<string, string> = { receipt: 'REC', payment: 'PAY', expense: 'EXP', transfer: 'TRANS' };
    const typeParam = typeMap[activeTab];
    if (!typeParam) return;
    try {
      const res = await fetch(`/api/settings/next-number?type=${typeParam}`);
      const data = await res.json();
      if (!res.ok || !data.refNo) throw new Error(data.message || 'Failed to generate reference number');
      setVoucherNo(data.refNo);
    } catch (err: any) {
      setVoucherNo('');
      setErrorMsg(err.message || 'Failed to generate reference number');
    }
  };

  const fetchBalancesAndOverview = async () => {
    try {
      // 1. Fetch current cash and bank balances
      const res = await fetch('/api/accounts');
      if (res.ok) {
        const data = await res.json();
        const accs: Account[] = data.accounts || [];
        setAccounts(accs);
        
        const cashbox = accs.find(a => a.account_code === '1001');
        const bank = accs.find(a => a.account_code === '1002');
        
        setCashboxBalance(cashbox ? cashbox.current_balance : 0);
        setBankBalance(bank ? bank.current_balance : 0);
      }

      // 2. Fetch today's transactions to calculate today's KPIs
      const today = new Date().toISOString().split('T')[0];
      const reportRes = await fetch('/api/reports?type=cashbox', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ startDate: today, endDate: today })
      });
      if (reportRes.ok) {
        const reportData = await reportRes.json();
        const summary = reportData.report?.summary || {};
        setTodayReceipts(summary.totalReceived || 0);
        setTodayPayments(summary.totalPaid || 0);
      }
    } catch (err) {
      console.error('Error fetching overview details:', err);
    }
  };

  const fetchOptionsData = async () => {
    try {
      const isReceipt = activeTab === 'receipt';
      const endpoint = isReceipt ? '/api/partners/customers' : '/api/partners/suppliers';
      const res = await fetch(endpoint);
      if (res.ok) {
        const data = await res.json();
        setPartners(isReceipt ? data.customers || [] : data.suppliers || []);
      }

      if (activeTab === 'expense') {
        const accRes = await fetch('/api/accounts');
        if (accRes.ok) {
          const data = await accRes.json();
          const accs = data.accounts || [];
          setExpenseAccounts(accs.filter((a: any) => a.account_type === 'Expense' && a.account_code !== '5003'));
        }
      }
    } catch (err) {
      console.error('Error fetching options list:', err);
    }
  };

  // Submit Receipt Voucher (سند قبض)
  const handlePostReceipt = async (e: React.FormEvent) => {
    setSubmitted(true);
    e.preventDefault();
    setErrorMsg('');
    setSuccessMsg('');

    if (!selectedPartnerId || !voucherAmount) {
      setErrorMsg(locale === 'ar' ? 'يرجى ملء جميع الحقول المطلوبة' : 'Please fill all required fields');
      return;
    }

    setLoading(true);
    try {
      const payload = {
        refNo: voucherNo,
        transactionDate,
        accountCode: selectedCashAccount, // 1001 or 1002
        customerId: Number(selectedPartnerId),
        amount: Number(voucherAmount),
        currency: 'ILS',
        exchangeRate: 1.0,
        notes: voucherNotes || (locale === 'ar' ? 'سند قبض نقدي' : 'Cash receipt voucher')
      };

      const res = await fetch('/api/vouchers/receipt', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.message || 'Posting failed');

      setSuccessMsg(locale === 'ar' 
        ? `تم ترحيل سند القبض بنجاح ورقم القيد: ${data.journalId}` 
        : `Receipt posted successfully! JV ID: ${data.journalId}`
      );
      
      // Reset Form
      setVoucherAmount('');
      setVoucherNotes('');
      setSelectedPartnerId('');
      fetchBalancesAndOverview();
    } catch (err: any) {
      setErrorMsg(err.message || 'Error occurred');
    } finally {
      setLoading(false);
    }
  };

  // Submit Payment Voucher (سند صرف)
  const handlePostPayment = async (e: React.FormEvent) => {
    setSubmitted(true);
    e.preventDefault();
    setErrorMsg('');
    setSuccessMsg('');

    if (!selectedPartnerId || !voucherAmount) {
      setErrorMsg(locale === 'ar' ? 'يرجى ملء جميع الحقول المطلوبة' : 'Please fill all required fields');
      return;
    }

    setLoading(true);
    try {
      const payload = {
        refNo: voucherNo,
        transactionDate,
        accountCode: selectedCashAccount, // 1001 or 1002
        supplierId: Number(selectedPartnerId),
        amount: Number(voucherAmount),
        currency: 'ILS',
        exchangeRate: 1.0,
        notes: voucherNotes || (locale === 'ar' ? 'سند صرف نقدية' : 'Cash payment voucher')
      };

      const res = await fetch('/api/vouchers/payment', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.message || 'Posting failed');

      setSuccessMsg(locale === 'ar' 
        ? `تم ترحيل سند الصرف بنجاح ورقم القيد: ${data.journalId}` 
        : `Payment posted successfully! JV ID: ${data.journalId}`
      );
      
      setVoucherAmount('');
      setVoucherNotes('');
      setSelectedPartnerId('');
      fetchBalancesAndOverview();
    } catch (err: any) {
      setErrorMsg(err.message || 'Error occurred');
    } finally {
      setLoading(false);
    }
  };

  // Submit Expense Payment (صرف مصروفات)
  const handlePostExpense = async (e: React.FormEvent) => {
    setSubmitted(true);
    e.preventDefault();
    setErrorMsg('');
    setSuccessMsg('');

    if (!selectedExpenseAccount || !voucherAmount) {
      setErrorMsg(locale === 'ar' ? 'يرجى ملء جميع الحقول المطلوبة' : 'Please fill all required fields');
      return;
    }

    setLoading(true);
    try {
      const payload = {
        voucherNo,
        expenseDate: transactionDate,
        accountCode: selectedExpenseAccount, // Expense account code
        amount: Number(voucherAmount),
        paidFrom: selectedCashAccount, // 1001 or 1002
        notes: voucherNotes || (locale === 'ar' ? 'صرف مصروف تشغيلي' : 'Operating expense payment')
      };

      const res = await fetch('/api/vouchers/expense', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.message || 'Posting failed');

      setSuccessMsg(locale === 'ar' 
        ? `تم صرف وترحيل سند المصروف بنجاح ورقم القيد: ${data.journalId}` 
        : `Expense posted successfully! JV ID: ${data.journalId}`
      );
      
      setVoucherAmount('');
      setVoucherNotes('');
      setSelectedExpenseAccount('');
      fetchBalancesAndOverview();
    } catch (err: any) {
      setErrorMsg(err.message || 'Error occurred');
    } finally {
      setLoading(false);
    }
  };

  // Submit Cash Transfer (تحويل نقدية بين الصندوق والبنك)
  const handlePostTransfer = async (e: React.FormEvent) => {
    setSubmitted(true);
    e.preventDefault();
    setErrorMsg('');
    setSuccessMsg('');

    if (transferSource === transferTarget) {
      setErrorMsg(locale === 'ar' ? 'حساب المصدر وحساب الهدف متطابقان' : 'Source and target account cannot be the same');
      return;
    }
    if (!transferAmount) {
      setErrorMsg(locale === 'ar' ? 'يرجى تحديد مبلغ التحويل' : 'Please specify transfer amount');
      return;
    }

    setLoading(true);
    try {
      const amountVal = Number(transferAmount);
      const payload = {
        entryDate: transactionDate,
        refType: 'Transfer',
        refNo: voucherNo,
        description: transferNotes || (locale === 'ar' ? `تحويل نقدية من ${transferSource} إلى ${transferTarget}` : `Cash transfer from ${transferSource} to ${transferTarget}`),
        lines: [
          // Debit Target
          {
            accountCode: transferTarget,
            debit: amountVal,
            credit: 0,
            notes: locale === 'ar' ? 'إيداع نقدية محولة' : 'Received cash transfer'
          },
          // Credit Source
          {
            accountCode: transferSource,
            debit: 0,
            credit: amountVal,
            notes: locale === 'ar' ? 'سحب نقدية للتحويل' : 'Withdrew cash for transfer'
          }
        ]
      };

      const res = await fetch('/api/vouchers/jv', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.message || 'Posting failed');

      setSuccessMsg(locale === 'ar' 
        ? `تم ترحيل قيد التحويل بنجاح ورقم القيد: ${data.journalId}` 
        : `Transfer JV posted successfully! JV ID: ${data.journalId}`
      );
      
      setTransferAmount('');
      setTransferNotes('');
      fetchBalancesAndOverview();
    } catch (err: any) {
      setErrorMsg(err.message || 'Error occurred');
    } finally {
      setLoading(false);
    }
  };

  // Fetch Cashbox transactions report
  const handleFetchReport = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    setLoading(true);
    setErrorMsg('');
    setSuccessMsg('');

    try {
      const res = await fetch('/api/reports?type=cashbox', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ startDate, endDate })
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.message || 'Report fetch failed');

      setReportTransactions(data.report?.rows || []);
      setReportSummary(data.report?.summary || null);
    } catch (err: any) {
      setErrorMsg(err.message || 'Error compiling report');
    } finally {
      setLoading(false);
    }
  };

  const filteredPartners = partners.filter(p => 
    p.name.toLowerCase().includes(partnerSearch.toLowerCase()) || 
    p.code.toLowerCase().includes(partnerSearch.toLowerCase())
  );
  const filteredExpenseAccounts = expenseAccounts.filter(a => 
    a.name_ar.toLowerCase().includes(expenseSearch.toLowerCase()) || 
    a.name_en.toLowerCase().includes(expenseSearch.toLowerCase()) || 
    a.account_code.includes(expenseSearch)
  );

  return (
    <div className="space-y-6 text-start" style={{ direction: 'rtl' }}>
      
      {/* Overview Cards & Header */}
      <div className="flex items-center justify-between border-b border-[var(--border-base)] pb-4">
        <div>
          <h2 className="text-xl font-bold text-[var(--text-bright)]">{locale === 'ar' ? 'لوحة تحكم الخزينة والصندوق' : 'Treasurer & Cashbox Workspace'}</h2>
          <p className="text-xs text-[var(--text-muted)] mt-1">{locale === 'ar' ? 'إجراء سندات القبض والصرف، صرف المصروفات التشغيلية، ومتابعة حركة النقدية اليومية' : 'Manage vouchers, expenses, transfers, and daily closings'}</p>
        </div>
      </div>

      {successMsg && (
        <div className="p-3 rounded-lg bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 text-xs flex items-center gap-2">
          <CheckCircle2 size={16} />
          <span>{successMsg}</span>
        </div>
      )}
      {errorMsg && (
        <div className="p-3 rounded-lg bg-red-500/10 border border-red-500/20 text-red-400 text-xs flex items-center gap-2">
          <AlertCircle size={16} />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* Tabs Selector */}
      <div className="flex flex-wrap border-b border-[var(--border-base)] gap-2 pb-1">
        {[
          { id: 'overview', labelAr: 'خلاصة الخزينة', icon: Wallet },
          { id: 'receipt', labelAr: 'سند قبض عميل', icon: ArrowDownLeft },
          { id: 'payment', labelAr: 'سند صرف مورد', icon: ArrowUpRight },
          { id: 'expense', labelAr: 'صرف مصروف', icon: DollarSign },
          { id: 'transfer', labelAr: 'تحويل نقدية', icon: RefreshCw },
          { id: 'closing', labelAr: 'إغلاق اليومية', icon: CheckCircle2 },
          { id: 'report', labelAr: 'دفتر حركة الصندوق', icon: FileText }
        ].map(tab => {
          const Icon = tab.icon;
          return (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id as any)}
              className={`flex items-center gap-1.5 px-3 py-2 text-xs font-bold border-b-2 cursor-pointer transition-all ${
                activeTab === tab.id 
                  ? 'border-[var(--color-primary)] text-[var(--color-primary)] bg-[var(--color-primary)]/5' 
                  : 'border-transparent text-[var(--text-muted)] hover:text-[var(--text-bright)] hover:bg-[var(--bg-hover)]/30'
              }`}
            >
              <Icon size={14} />
              <span>{tab.labelAr}</span>
            </button>
          );
        })}
      </div>

      {/* 1. Overview Tab */}
      {activeTab === 'overview' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
            
            {/* Cashbox Balance */}
            <div className="p-4 rounded-xl border border-[var(--border-base)] bg-[var(--bg-surface)] shadow flex justify-between items-center">
              <div className="text-right">
                <span className="text-xs text-[var(--text-muted)] block font-sans">رصيد الصندوق النقدية (1001)</span>
                <span className="text-2xl font-bold font-mono text-[var(--text-bright)]">{ERPFormatter.formatNumber(cashboxBalance, locale, 2)} ₪</span>
              </div>
              <Wallet size={32} className="text-[var(--color-primary)]" />
            </div>

            {/* Bank Balance */}
            <div className="p-4 rounded-xl border border-[var(--border-base)] bg-[var(--bg-surface)] shadow flex justify-between items-center">
              <div className="text-right">
                <span className="text-xs text-[var(--text-muted)] block font-sans">رصيد الحساب البنكي (1002)</span>
                <span className="text-2xl font-bold font-mono text-[var(--text-bright)]">{ERPFormatter.formatNumber(bankBalance, locale, 2)} ₪</span>
              </div>
              <Landmark size={32} className="text-blue-400" />
            </div>

            {/* Today Receipts */}
            <div className="p-4 rounded-xl border border-[var(--border-base)] bg-[var(--bg-surface)] shadow flex justify-between items-center">
              <div className="text-right">
                <span className="text-xs text-[var(--text-muted)] block font-sans">مقبوضات الصندوق اليوم</span>
                <span className="text-2xl font-bold font-mono text-emerald-400">+{ERPFormatter.formatNumber(todayReceipts, locale, 2)} ₪</span>
              </div>
              <ArrowDownLeft size={32} className="text-emerald-400 bg-emerald-500/10 p-1.5 rounded-full" />
            </div>

            {/* Today Payments */}
            <div className="p-4 rounded-xl border border-[var(--border-base)] bg-[var(--bg-surface)] shadow flex justify-between items-center">
              <div className="text-right">
                <span className="text-xs text-[var(--text-muted)] block font-sans">مدفوعات ومصاريف اليوم</span>
                <span className="text-2xl font-bold font-mono text-red-400">-{ERPFormatter.formatNumber(todayPayments, locale, 2)} ₪</span>
              </div>
              <ArrowUpRight size={32} className="text-red-400 bg-red-500/10 p-1.5 rounded-full" />
            </div>

          </div>

          {/* Quick Shortcuts */}
          <div className="p-6 rounded-xl border border-[var(--border-base)] bg-[var(--bg-surface)] shadow-lg text-start space-y-4">
            <h3 className="text-sm font-bold text-[var(--text-bright)] border-b border-[var(--border-base)] pb-2">عمليات الصندوق السريعة</h3>
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
              <button onClick={() => setActiveTab('receipt')} className="p-4 rounded-lg bg-[var(--bg-base)] border border-[var(--border-base)] text-center hover:bg-[var(--color-primary)]/5 transition-all text-xs font-semibold cursor-pointer">
                <ArrowDownLeft className="mx-auto text-emerald-400 mb-2" />
                <span>تسجيل سند قبض عميل</span>
              </button>
              <button onClick={() => setActiveTab('payment')} className="p-4 rounded-lg bg-[var(--bg-base)] border border-[var(--border-base)] text-center hover:bg-[var(--color-primary)]/5 transition-all text-xs font-semibold cursor-pointer">
                <ArrowUpRight className="mx-auto text-red-400 mb-2" />
                <span>تسجيل سند صرف مورد</span>
              </button>
              <button onClick={() => setActiveTab('expense')} className="p-4 rounded-lg bg-[var(--bg-base)] border border-[var(--border-base)] text-center hover:bg-[var(--color-primary)]/5 transition-all text-xs font-semibold cursor-pointer">
                <DollarSign className="mx-auto text-amber-400 mb-2" />
                <span>تسجيل مصروفات نقدية</span>
              </button>
              <button onClick={() => setActiveTab('transfer')} className="p-4 rounded-lg bg-[var(--bg-base)] border border-[var(--border-base)] text-center hover:bg-[var(--color-primary)]/5 transition-all text-xs font-semibold cursor-pointer">
                <RefreshCw className="mx-auto text-blue-400 mb-2" />
                <span>إيداع / سحب نقدية بالبنك</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 2. Receipt Voucher (سند قبض) & 3. Payment Voucher (سند صرف) */}
      {(activeTab === 'receipt' || activeTab === 'payment') && (
        <form onSubmit={activeTab === 'receipt' ? handlePostReceipt : handlePostPayment} className="space-y-4 max-w-xl mx-auto bg-[var(--bg-surface)] border border-[var(--border-base)] p-6 rounded-xl shadow-lg">
          <h3 className="text-md font-bold text-[var(--color-primary)] border-b border-[var(--border-base)] pb-2">
            {activeTab === 'receipt' ? 'تسجيل سند قبض عميل جديد' : 'تسجيل سند صرف مورد جديد'}
          </h3>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-[var(--text-muted)] mb-1">رقم السند</label>
              <input type="text" readOnly value={voucherNo} className="w-full px-3 py-1.5 border border-[var(--border-base)] bg-[var(--bg-base)] rounded-lg text-sm text-[var(--text-muted)] font-mono text-center" />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[var(--text-muted)] mb-1">التاريخ</label>
              <input type="date" value={transactionDate} onChange={(e) => setTransactionDate(e.target.value)} className="w-full px-3 py-1.5 border border-[var(--border-base)] bg-[var(--bg-base)] rounded-lg text-sm text-[var(--text-bright)] text-center" />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-[var(--text-muted)] mb-1">حساب النقدية المقابل</label>
            <select value={selectedCashAccount} onChange={(e) => setSelectedCashAccount(e.target.value)} className="w-full px-3 py-1.5 border border-[var(--border-base)] bg-[var(--bg-base)] rounded-lg text-sm text-[var(--text-bright)]">
              <option value="1001">1001 - صندوق النقدية الرئيسي</option>
              <option value="1002">1002 - البنك الرئيسي</option>
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-[var(--text-muted)] mb-1">
              {activeTab === 'receipt' ? 'العميل' : 'المورد'}
            </label>
            <div className="space-y-1.5">
              <input
                type="text"
                placeholder="🔍 ابحث عن العميل/المورد..."
                value={partnerSearch}
                onChange={(e) => setPartnerSearch(e.target.value)}
                className="w-full px-3 py-1 border border-[var(--border-base)] bg-[var(--bg-base)] rounded-lg text-xs text-[var(--text-bright)] focus:outline-none focus:ring-1 focus:ring-[var(--color-primary)] font-sans"
              />
              <select
                required
                value={selectedPartnerId}
                onChange={(e) => setSelectedPartnerId(e.target.value)}
                className="w-full px-3 py-1.5 border border-[var(--border-base)] bg-[var(--bg-surface)] rounded-lg text-sm text-[var(--text-bright)] focus:outline-none cursor-pointer"
              >
                <option value="">-- اختر الطرف الثاني --</option>
                {filteredPartners.map(p => (
                  <option key={p.id} value={p.id}>{p.name} ({p.code})</option>
                ))}
              </select>
              {submitted && !selectedPartnerId && (
                <span className="text-red-500 text-[10px] block mt-1">يرجى اختيار العميل أو المورد</span>
              )}
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-[var(--text-muted)] mb-1">المبلغ المطلوب (₪)</label>
            <input
              type="number"
              step="0.01"
              required
              value={voucherAmount}
              onChange={(e) => setVoucherAmount(e.target.value)}
              placeholder="0.00"
              className={`w-full px-3 py-1.5 border rounded-lg text-sm text-[var(--text-bright)] focus:outline-none font-mono ${
                submitted && (!voucherAmount || Number(voucherAmount) <= 0) ? 'border-red-500 bg-[var(--bg-surface)]' : 'border-[var(--border-base)] bg-[var(--bg-base)]'
              }`}
            />
            {submitted && (!voucherAmount || Number(voucherAmount) <= 0) && (
              <span className="text-red-500 text-[10px] block mt-1">يرجى إدخال مبلغ صالح أكبر من الصفر</span>
            )}
          </div>

          <div>
            <label className="block text-xs font-semibold text-[var(--text-muted)] mb-1">البيان والشرح</label>
            <textarea
              value={voucherNotes}
              onChange={(e) => setVoucherNotes(e.target.value)}
              placeholder="اكتب تفاصيل إضافية هنا..."
              className="w-full px-3 py-1.5 border border-[var(--border-base)] bg-[var(--bg-base)] rounded-lg text-sm text-[var(--text-bright)] font-sans"
              rows={2}
            />
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full py-2 bg-[var(--color-primary)] hover:bg-[var(--color-primary-hover)] text-[var(--bg-base)] rounded-lg font-bold text-sm transition-all cursor-pointer flex items-center justify-center gap-1.5"
          >
            <Send size={16} />
            <span>{loading ? t('loading') : 'حفظ وترحيل السند'}</span>
          </button>
        </form>
      )}

      {/* 4. Expense Voucher */}
      {activeTab === 'expense' && (
        <form onSubmit={handlePostExpense} className="space-y-4 max-w-xl mx-auto bg-[var(--bg-surface)] border border-[var(--border-base)] p-6 rounded-xl shadow-lg">
          <h3 className="text-md font-bold text-[var(--color-primary)] border-b border-[var(--border-base)] pb-2">تسجيل سند صرف مصروفات تشغيلية</h3>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-[var(--text-muted)] mb-1">رقم السند</label>
              <input type="text" readOnly value={voucherNo} className="w-full px-3 py-1.5 border border-[var(--border-base)] bg-[var(--bg-base)] rounded-lg text-sm text-[var(--text-muted)] font-mono text-center" />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[var(--text-muted)] mb-1">التاريخ</label>
              <input type="date" value={transactionDate} onChange={(e) => setTransactionDate(e.target.value)} className="w-full px-3 py-1.5 border border-[var(--border-base)] bg-[var(--bg-base)] rounded-lg text-sm text-[var(--text-bright)] text-center" />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-[var(--text-muted)] mb-1">مصدر النقدية (الدفع من)</label>
            <select value={selectedCashAccount} onChange={(e) => setSelectedCashAccount(e.target.value)} className="w-full px-3 py-1.5 border border-[var(--border-base)] bg-[var(--bg-base)] rounded-lg text-sm text-[var(--text-bright)]">
              <option value="1001">1001 - صندوق النقدية الرئيسي</option>
              <option value="1002">1002 - البنك الرئيسي</option>
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-[var(--text-muted)] mb-1">حساب المصروف التشغيلي</label>
            <select
              required
              value={selectedExpenseAccount}
              onChange={(e) => setSelectedExpenseAccount(e.target.value)}
              className="w-full px-3 py-1.5 border border-[var(--border-base)] bg-[var(--bg-base)] rounded-lg text-sm text-[var(--text-bright)]"
            >
              <option value="">-- اختر حساب المصروف --</option>
              {expenseAccounts.map(e => (
                <option key={e.account_code} value={e.account_code}>{e.account_code} - {e.name_ar}</option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-[var(--text-muted)] mb-1">قيمة المصروف (₪)</label>
            <input
              type="number"
              step="0.01"
              required
              value={voucherAmount}
              onChange={(e) => setVoucherAmount(e.target.value)}
              placeholder="0.00"
              className={`w-full px-3 py-1.5 border rounded-lg text-sm text-[var(--text-bright)] focus:outline-none font-mono ${
                submitted && (!voucherAmount || Number(voucherAmount) <= 0) ? 'border-red-500 bg-[var(--bg-surface)]' : 'border-[var(--border-base)] bg-[var(--bg-base)]'
              }`}
            />
            {submitted && (!voucherAmount || Number(voucherAmount) <= 0) && (
              <span className="text-red-500 text-[10px] block mt-1">يرجى إدخال مبلغ صالح أكبر من الصفر</span>
            )}
          </div>

          <div>
            <label className="block text-xs font-semibold text-[var(--text-muted)] mb-1">الشرح والتفاصيل</label>
            <textarea
              value={voucherNotes}
              onChange={(e) => setVoucherNotes(e.target.value)}
              placeholder="شرح المصروف (مثال: دفع فاتورة الكهرباء لمقر الإدارة)..."
              className="w-full px-3 py-1.5 border border-[var(--border-base)] bg-[var(--bg-base)] rounded-lg text-sm text-[var(--text-bright)] font-sans"
              rows={2}
            />
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full py-2 bg-[var(--color-primary)] hover:bg-[var(--color-primary-hover)] text-[var(--bg-base)] rounded-lg font-bold text-sm transition-all cursor-pointer flex items-center justify-center gap-1.5"
          >
            <Send size={16} />
            <span>{loading ? t('loading') : 'حفظ وترحيل قيد المصروف'}</span>
          </button>
        </form>
      )}

      {/* 5. Cash Transfer (تحويل نقدية بين الصندوق والبنك) */}
      {activeTab === 'transfer' && (
        <form onSubmit={handlePostTransfer} className="space-y-4 max-w-xl mx-auto bg-[var(--bg-surface)] border border-[var(--border-base)] p-6 rounded-xl shadow-lg">
          <h3 className="text-md font-bold text-[var(--color-primary)] border-b border-[var(--border-base)] pb-2">تحويل وإيداع نقدية (بين الصندوق والبنك)</h3>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-[var(--text-muted)] mb-1">رقم المرجع</label>
              <input type="text" readOnly value={voucherNo} className="w-full px-3 py-1.5 border border-[var(--border-base)] bg-[var(--bg-base)] rounded-lg text-sm text-[var(--text-muted)] font-mono text-center" />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[var(--text-muted)] mb-1">التاريخ</label>
              <input type="date" value={transactionDate} onChange={(e) => setTransactionDate(e.target.value)} className="w-full px-3 py-1.5 border border-[var(--border-base)] bg-[var(--bg-base)] rounded-lg text-sm text-[var(--text-bright)] text-center" />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-[var(--text-muted)] mb-1">الحساب المصدر (دائن)</label>
              <select value={transferSource} onChange={(e) => { setTransferSource(e.target.value); setTransferTarget(e.target.value === '1001' ? '1002' : '1001'); }} className="w-full px-3 py-1.5 border border-[var(--border-base)] bg-[var(--bg-base)] rounded-lg text-sm text-[var(--text-bright)]">
                <option value="1001">1001 - صندوق النقدية</option>
                <option value="1002">1002 - الحساب البنكي</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-[var(--text-muted)] mb-1">الحساب المستهدف (مدين)</label>
              <select value={transferTarget} onChange={(e) => { setTransferTarget(e.target.value); setTransferSource(e.target.value === '1001' ? '1002' : '1001'); }} className="w-full px-3 py-1.5 border border-[var(--border-base)] bg-[var(--bg-base)] rounded-lg text-sm text-[var(--text-bright)]">
                <option value="1002">1002 - الحساب البنكي</option>
                <option value="1001">1001 - صندوق النقدية</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-[var(--text-muted)] mb-1">مبلغ التحويل (₪)</label>
            <input
              type="number"
              step="0.01"
              required
              value={transferAmount}
              onChange={(e) => setTransferAmount(e.target.value)}
              placeholder="0.00"
              className={`w-full px-3 py-1.5 border rounded-lg text-sm text-[var(--text-bright)] focus:outline-none font-mono ${
                submitted && (!transferAmount || Number(transferAmount) <= 0) ? 'border-red-500 bg-[var(--bg-surface)]' : 'border-[var(--border-base)] bg-[var(--bg-base)]'
              }`}
            />
            {submitted && (!transferAmount || Number(transferAmount) <= 0) && (
              <span className="text-red-500 text-[10px] block mt-1">يرجى إدخال مبلغ تحويل صالح أكبر من الصفر</span>
            )}
          </div>

          <div>
            <label className="block text-xs font-semibold text-[var(--text-muted)] mb-1">الشرح والملاحظات</label>
            <input
              type="text"
              value={transferNotes}
              onChange={(e) => setTransferNotes(e.target.value)}
              placeholder="مثال: إيداع نقدية في البنك أو سحب نقدية شيك..."
              className="w-full px-3 py-1.5 border border-[var(--border-base)] bg-[var(--bg-base)] rounded-lg text-sm text-[var(--text-bright)] font-sans"
            />
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full py-2 bg-[var(--color-primary)] hover:bg-[var(--color-primary-hover)] text-[var(--bg-base)] rounded-lg font-bold text-sm transition-all cursor-pointer flex items-center justify-center gap-1.5"
          >
            <RefreshCw size={16} />
            <span>{loading ? t('loading') : 'حفظ وترحيل قيد تحويل النقدية'}</span>
          </button>
        </form>
      )}

      {/* 6. Daily Closing Tab */}
      {activeTab === 'closing' && (
        <div className="space-y-6 max-w-xl mx-auto bg-[var(--bg-surface)] border border-[var(--border-base)] p-6 rounded-xl shadow-lg print:bg-white print:text-black print:border-none print:shadow-none">
          <div className="text-center space-y-2 border-b border-[var(--border-base)] pb-4">
            <h3 className="text-md font-bold text-[var(--color-primary)] print:text-black">محضر إغلاق الصندوق والخزينة اليومي</h3>
            <p className="text-xs text-[var(--text-muted)] print:text-gray-500">التاريخ: {new Date().toLocaleDateString(undefined, { numberingSystem: 'latn' })}</p>
          </div>

          <div className="space-y-3 text-sm">
            <div className="flex justify-between border-b border-[var(--border-base)] py-2 font-mono">
              <span className="text-[var(--text-muted)] font-sans">الرصيد الفعلي للصندوق (1001)</span>
              <span className="font-bold text-[var(--text-bright)] print:text-black">{ERPFormatter.formatNumber(cashboxBalance, locale, 2)} ₪</span>
            </div>
            <div className="flex justify-between border-b border-[var(--border-base)] py-2 font-mono">
              <span className="text-[var(--text-muted)] font-sans">الرصيد الدفتري للبنك (1002)</span>
              <span className="font-bold text-[var(--text-bright)] print:text-black">{ERPFormatter.formatNumber(bankBalance, locale, 2)} ₪</span>
            </div>
            <div className="flex justify-between border-b border-[var(--border-base)] py-2 font-mono">
              <span className="text-[var(--text-muted)] font-sans">مجموع المقبوضات اليوم (+)</span>
              <span className="font-bold text-emerald-400">+{ERPFormatter.formatNumber(todayReceipts, locale, 2)} ₪</span>
            </div>
            <div className="flex justify-between border-b border-[var(--border-base)] py-2 font-mono">
              <span className="text-[var(--text-muted)] font-sans">مجموع المدفوعات اليوم (-)</span>
              <span className="font-bold text-red-400">-{ERPFormatter.formatNumber(todayPayments, locale, 2)} ₪</span>
            </div>
            <div className="flex justify-between py-2 font-mono font-bold text-[var(--color-primary)]">
              <span className="font-sans">صافي التدفق النقدي لليوم</span>
              <span>{ERPFormatter.formatNumber((todayReceipts - todayPayments), locale, 2)} ₪</span>
            </div>
          </div>

          <div className="border-t border-[var(--border-base)] pt-4 text-center space-y-4 no-print">
            <button
              onClick={() => window.print()}
              className="px-6 py-2 rounded-lg bg-[var(--color-primary)] hover:bg-[var(--color-primary-hover)] text-[var(--bg-base)] text-sm font-semibold transition-all cursor-pointer flex items-center justify-center gap-1.5 mx-auto"
            >
              <Printer size={16} />
              <span>طباعة وإغلاق اليومية</span>
            </button>
          </div>

          <div className="hidden print:block text-xs pt-12 space-y-4 font-sans text-right">
            <div className="grid grid-cols-2 gap-12">
              <div className="text-center">
                <p className="font-bold">توقيع أمين الصندوق</p>
                <div className="h-12 border-b border-gray-400 w-40 mx-auto mt-2"></div>
              </div>
              <div className="text-center">
                <p className="font-bold">توقيع المدير المالي</p>
                <div className="h-12 border-b border-gray-400 w-40 mx-auto mt-2"></div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* 7. Cashbox Report Tab */}
      {activeTab === 'report' && (
        <div className="space-y-4">
          <form onSubmit={handleFetchReport} className="flex flex-wrap items-end gap-4 p-4 rounded-xl border border-[var(--border-base)] bg-[var(--bg-surface)] no-print">
            <div>
              <label className="block text-xs font-semibold text-[var(--text-muted)] mb-1">تاريخ البدء</label>
              <input type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} className="px-3 py-1.5 border border-[var(--border-base)] bg-[var(--bg-base)] rounded-lg text-xs text-[var(--text-bright)] text-center focus:outline-none" />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[var(--text-muted)] mb-1">تاريخ الانتهاء</label>
              <input type="date" value={endDate} onChange={(e) => setEndDate(e.target.value)} className="px-3 py-1.5 border border-[var(--border-base)] bg-[var(--bg-base)] rounded-lg text-xs text-[var(--text-bright)] text-center focus:outline-none" />
            </div>
            <button
              type="submit"
              disabled={loading}
              className="px-4 py-1.5 rounded-lg bg-[var(--color-primary)] hover:bg-[var(--color-primary-hover)] text-[var(--bg-base)] text-xs font-semibold transition-all cursor-pointer flex items-center gap-1"
            >
              <Calendar size={14} />
              <span>{loading ? t('loading') : 'عرض التقرير'}</span>
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="px-4 py-1.5 rounded-lg border border-[var(--border-base)] bg-[var(--bg-surface)] text-[var(--text-base)] text-xs font-semibold hover:text-[var(--text-bright)] transition-all cursor-pointer flex items-center gap-1"
            >
              <Printer size={14} />
              <span>طباعة دفتر النقدية</span>
            </button>
          </form>

          {/* Transactions List */}
          <div className="border border-[var(--border-base)] rounded-lg overflow-hidden bg-[var(--bg-base)] print:border-none print:bg-white print:text-black">
            <div className="hidden print:block text-center space-y-2 py-4 border-b border-gray-300">
              <h3 className="text-md font-bold">دفتر حركة الصندوق التفصيلي</h3>
              <p className="text-xs text-gray-500">الفترة من: {startDate} إلى: {endDate}</p>
            </div>
            {reportTransactions.length === 0 ? (
              <p className="p-8 text-center text-sm text-[var(--text-muted)] italic font-sans">{locale === 'ar' ? 'لا يوجد حركات نقدية مسجلة في هذه الفترة' : 'No transactions recorded in this period'}</p>
            ) : (
              <table className="w-full text-xs">
                <thead className="bg-[var(--bg-surface)] text-[var(--text-muted)] border-b border-[var(--border-base)] print:bg-gray-100 print:text-black">
                  <tr>
                    <th className="py-2 px-3 text-right">{locale === 'ar' ? 'رقم السند' : 'Voucher No'}</th>
                    <th className="py-2 px-3 text-right">{locale === 'ar' ? 'التاريخ' : 'Date'}</th>
                    <th className="py-2 px-3 text-right">{locale === 'ar' ? 'نوع الحركة' : 'Type'}</th>
                    <th className="py-2 px-3 text-right">{locale === 'ar' ? 'المبلغ الأصلي' : 'Original Amount'}</th>
                    <th className="py-2 px-3 text-right">{locale === 'ar' ? 'المبلغ (₪)' : 'Amount (ILS)'}</th>
                    <th className="py-2 px-3 text-right">{locale === 'ar' ? 'البيان والشرح' : 'Notes'}</th>
                    <th className="py-2 px-3 text-center no-print">{locale === 'ar' ? 'بواسطة' : 'User'}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-base)] print:divide-gray-300">
                  {reportTransactions.map((tx, idx) => (
                    <tr key={idx} className="hover:bg-[var(--bg-surface)]/30 transition-all font-mono">
                      <td className="p-3 text-right font-bold text-[var(--color-primary)] print:text-black">{tx.ref_no}</td>
                      <td className="p-3 text-right text-[var(--text-muted)] print:text-black">{tx.transaction_date.substring(0, 10)}</td>
                      <td className={`p-3 text-right font-bold ${tx.transaction_type === 'Receipt' ? 'text-emerald-400' : 'text-red-400'}`}>
                        {tx.transaction_type === 'Receipt' ? '+' : '-'}{tx.transaction_type}
                      </td>
                      <td className="p-3 text-right">{Number(tx.amount).toFixed(2)} {tx.currency}</td>
                      <td className="p-3 text-right font-bold text-[var(--color-primary)] print:text-black">{Number(tx.amount_ils).toFixed(2)} ₪</td>
                      <td className="p-3 text-right text-[var(--text-base)] print:text-black font-sans">{tx.notes}</td>
                      <td className="p-3 text-center text-[var(--text-muted)] font-sans no-print">{tx.created_by}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
            
            {reportSummary && (
              <div className="bg-[var(--bg-surface)] p-4 border-t border-[var(--border-base)] flex justify-between items-center text-xs font-bold font-mono print:bg-gray-100 print:text-black">
                <span>المقبوضات الإجمالية: {Number(reportSummary.totalReceived || 0).toFixed(2)} ₪</span>
                <span>المدفوعات الإجمالية: {Number(reportSummary.totalPaid || 0).toFixed(2)} ₪</span>
                <span className="text-[var(--color-primary)] print:text-black">صافي الحركة: {Number(reportSummary.netFlow || 0).toFixed(2)} ₪</span>
              </div>
            )}
          </div>
        </div>
      )}

    </div>
  );
}
