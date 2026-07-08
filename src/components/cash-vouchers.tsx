'use client';

import React, { useState, useEffect } from 'react';
import { useTranslation } from './rtl-provider';
import { useLoading } from './loading-provider';
import { CheckCircle, AlertCircle, Plus, Eye, X, Printer, FileText } from 'lucide-react';

interface Account {
  account_code: string;
  name_ar: string;
  name_en: string;
}

interface Partner {
  id: number;
  code: string;
  name: string;
}

export default function CashVouchers() {
  const { locale, t } = useTranslation();
  const { registerLoadingTask } = useLoading();
  
  const [voucherType, setVoucherType] = useState<'Receipt' | 'Payment' | 'Expense'>('Receipt');
  const [cashAccounts, setCashAccounts] = useState<Account[]>([]);
  const [expenseAccounts, setExpenseAccounts] = useState<Account[]>([]);
  const [partners, setPartners] = useState<Partner[]>([]);

  // Form Fields
  const [refNo, setRefNo] = useState('');
  const [transactionDate, setTransactionDate] = useState(new Date().toISOString().split('T')[0]);
  const [accountCode, setAccountCode] = useState('1001'); // Default Cash in Hand
  const [partnerId, setPartnerId] = useState('');
  const [expenseAccountCode, setExpenseAccountCode] = useState('');
  const [amount, setAmount] = useState('');
  const [currency, setCurrency] = useState('ILS');
  const [exchangeRate, setExchangeRate] = useState(1.0);
  const [notes, setNotes] = useState('');

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  // Branding and Preview States
  const [settings, setSettings] = useState<Record<string, string>>({});
  const [user, setUser] = useState<any>(null);
  const [showPreviewModal, setShowPreviewModal] = useState(false);
  const [usdExchangeRate, setUsdExchangeRate] = useState(3.7);

  useEffect(() => {
    fetchNextRefNo();
    fetchFilterOptions();
    fetchSettingsAndUser();
  }, [voucherType]);

  const fetchNextRefNo = async () => {
    try {
      const typeParam = voucherType === 'Receipt' ? 'REC' : voucherType === 'Payment' ? 'PAY' : 'EXP';
      const res = await fetch(`/api/settings/next-number?type=${typeParam}`);
      const data = await res.json();
      if (!res.ok || !data.refNo) throw new Error(data.message || 'Failed to generate voucher number');
      setRefNo(data.refNo);
    } catch (err: any) {
      setRefNo('');
      setError(err.message || 'Failed to generate voucher number');
    }
  };

  useEffect(() => {
    setExchangeRate(currency === 'USD' ? usdExchangeRate : 1.0);
  }, [currency, usdExchangeRate]);

  const fetchSettingsAndUser = async () => {
    try {
      const [settingsRes, userRes] = await Promise.all([
        fetch('/api/settings'),
        fetch('/api/auth/me')
      ]);
      if (settingsRes.ok) {
        const settingsData = await settingsRes.json();
        setSettings(settingsData.settings || {});
        if (settingsData.usdExchangeRate) {
          setUsdExchangeRate(settingsData.usdExchangeRate);
        }
      }
      if (userRes.ok) {
        const userData = await userRes.json();
        setUser(userData.user);
      }
    } catch (err) {
      console.error('Error fetching settings/user in cash-vouchers:', err);
    }
  };

  const logPrintAction = async (actionType: 'Print' | 'Export PDF') => {
    try {
      await fetch('/api/print-log', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          documentType: voucherType === 'Receipt' ? 'Receipt Voucher' : voucherType === 'Payment' ? 'Payment Voucher' : 'Expense Voucher',
          documentNumber: refNo || 'Draft',
          actionType,
        }),
      });
    } catch (err) {
      console.error('Failed to log print action:', err);
    }
  };

  const fetchFilterOptions = async () => {
    const resolve = registerLoadingTask('cashbox-filters');
    try {
      const [accRes, custRes, suppRes] = await Promise.all([
        fetch('/api/accounts'),
        fetch('/api/partners/customers'),
        fetch('/api/partners/suppliers')
      ]);

      const accData = await accRes.json();
      const custData = await custRes.json();
      const suppData = await suppRes.json();

      const accs = accData.accounts || [];
      
      // Filter Cashbox and Bank accounts
      setCashAccounts(accs.filter((a: any) => a.account_code === '1001' || a.account_code === '1002'));
      // Filter Expense accounts
      setExpenseAccounts(accs.filter((a: any) => a.account_type === 'Expense' && a.account_code !== '5003'));

      // Set partner lists based on voucher type
      if (voucherType === 'Receipt') {
        setPartners(custData.customers || []);
      } else if (voucherType === 'Payment') {
        setPartners(suppData.suppliers || []);
      }
    } catch (err) {
      console.error(err);
    } finally {
      resolve();
    }
  };

  const handlePostVoucher = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSuccess('');
    setLoading(true);

    try {
      let endpoint = '';
      const payload: Record<string, any> = {
        refNo,
        transactionDate,
        accountCode, // Cash/Bank
        amount: Number(amount),
        notes
      };

      if (voucherType === 'Receipt') {
        endpoint = '/api/vouchers/receipt';
        payload.customerId = Number(partnerId);
        payload.currency = currency;
        payload.exchangeRate = exchangeRate;
      } else if (voucherType === 'Payment') {
        endpoint = '/api/vouchers/payment';
        payload.supplierId = Number(partnerId);
        payload.currency = currency;
        payload.exchangeRate = exchangeRate;
      } else {
        endpoint = '/api/vouchers/expense';
        payload.voucherNo = refNo;
        payload.expenseDate = transactionDate;
        payload.accountCode = expenseAccountCode; // Expense account
        payload.paidFrom = accountCode; // Cash account
        // Expenses are in base currency ILS
        delete payload.accountCode; // Remove general accountCode key
        payload.accountCode = expenseAccountCode;
      }

      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.message || 'Voucher posting failed');
      }

      setSuccess(locale === 'ar' ? 'تم حفظ وترحيل السند المحاسبي بنجاح ورقم القيد: ' + data.journalId : 'Voucher posted successfully! JV ID: ' + data.journalId);
      
      // Reset Form
      await fetchNextRefNo();
      setPartnerId('');
      setExpenseAccountCode('');
      setAmount('');
      setNotes('');
    } catch (err: any) {
      setError(err.message || 'Error posting voucher');
    } finally {
      setLoading(false);
    }
  };

  const renderVoucherDocument = (isPrintView = false) => {
    const companyLogoUrl = settings['Company Logo'] || '';
    const companyStampUrl = settings['Company Stamp'] || '';
    const watermarkUrl = settings['Invoice Watermark'] || ''; // Vouchers can use invoice watermark
    
    const showLogo = settings['Print Show Logo'] === 'Yes' && companyLogoUrl;
    const showStamp = settings['Print Show Stamp'] === 'Yes' && companyStampUrl;
    const showWatermark = settings['Print Show Watermark'] === 'Yes' && watermarkUrl;
    const watermarkOpacity = Number(settings['Print Watermark Opacity']) || 0.15;
    
    const headerLayout = settings['Print Header Layout'] || 'Standard';
    const showSig = settings['Print Show Signature Area'] !== 'No';
    const showStampArea = settings['Print Show Stamp Area'] !== 'No';
    const showPageNum = settings['Print Show Page Numbers'] !== 'No';
    const showPrintDate = settings['Print Show Date'] !== 'No';
    const showPrintedByUser = settings['Print Show Printed By'] !== 'No';

    const selectedPartner = partners.find(p => p.id === Number(partnerId));
    const selectedCashAccount = cashAccounts.find(a => a.account_code === accountCode);
    const selectedExpenseAccount = expenseAccounts.find(a => a.account_code === expenseAccountCode);

    return (
      <div className={`relative bg-white text-black p-8 border border-gray-200 rounded-lg max-w-4xl mx-auto font-sans text-start leading-relaxed ${isPrintView ? 'w-full print:border-none print:shadow-none print:p-0' : 'w-full'}`} style={{ direction: locale === 'ar' ? 'rtl' : 'ltr' }}>
        {/* Watermark Overlay */}
        {showWatermark && (
          <div className="absolute inset-0 flex items-center justify-center pointer-events-none z-0" style={{ opacity: watermarkOpacity }}>
            <img src={watermarkUrl} alt="Watermark" className="w-[300px] h-[300px] object-contain" />
          </div>
        )}

        {/* Content */}
        <div className="relative z-10 flex flex-col justify-between space-y-6">
          {/* Header */}
          <div className="border-b-2 border-gray-800 pb-4">
            {headerLayout === 'Standard' && (
              <div className="flex justify-between items-start gap-4">
                <div className="text-start space-y-1">
                  {settings['Company Name Arabic'] && <h2 className="text-lg font-bold text-gray-900">{settings['Company Name Arabic']}</h2>}
                  {settings['Company Address Arabic'] && <p className="text-xs text-gray-600">{settings['Company Address Arabic']}</p>}
                  {settings['Company Phone'] && <p className="text-xs text-gray-600">تلفون: {settings['Company Phone']}</p>}
                  {settings['Company Tax Number'] && <p className="text-xs text-gray-600">الرقم الضريبي: {settings['Company Tax Number']}</p>}
                </div>
                {showLogo && (
                  <div className="flex-shrink-0 flex items-center justify-center h-20 w-24">
                    <img src={companyLogoUrl} alt="Company Logo" className="max-h-full max-w-full object-contain" />
                  </div>
                )}
                <div className="text-end space-y-1">
                  {settings['Company Name English'] && <h2 className="text-lg font-bold text-gray-900">{settings['Company Name English']}</h2>}
                  {settings['Company Address English'] && <p className="text-xs text-gray-600">{settings['Company Address English']}</p>}
                  {settings['Company Mobile'] && <p className="text-xs text-gray-600">Mobile: {settings['Company Mobile']}</p>}
                  {settings['Company Email'] && <p className="text-xs text-gray-600">Email: {settings['Company Email']}</p>}
                </div>
              </div>
            )}
            {headerLayout === 'Simple' && (
              <div className="flex items-center gap-6 justify-center">
                {showLogo && (
                  <div className="h-16 w-20">
                    <img src={companyLogoUrl} alt="Logo" className="max-h-full max-w-full object-contain" />
                  </div>
                )}
                <div className="text-center">
                  <h2 className="text-xl font-bold text-gray-900">{locale === 'ar' ? (settings['Company Name Arabic'] || 'سند') : (settings['Company Name English'] || 'Voucher')}</h2>
                  <p className="text-xs text-gray-600">{locale === 'ar' ? settings['Company Address Arabic'] : settings['Company Address English']}</p>
                </div>
              </div>
            )}
            {headerLayout === 'Compact' && (
              <div className="flex justify-between items-center text-xs">
                <span className="font-bold">{locale === 'ar' ? settings['Company Name Arabic'] : settings['Company Name English']}</span>
                {settings['Company Phone'] && <span>Tel: {settings['Company Phone']}</span>}
                {settings['Company Tax Number'] && <span>Tax: {settings['Company Tax Number']}</span>}
              </div>
            )}
          </div>

          {/* Title */}
          <div className="text-center">
            <h3 className="text-lg font-bold text-gray-900 border-b border-gray-300 pb-2 inline-block px-6">
              {voucherType === 'Receipt' ? (locale === 'ar' ? 'سند قبض نقدية' : 'Cash Receipt Voucher') :
               voucherType === 'Payment' ? (locale === 'ar' ? 'سند صرف نقدية' : 'Cash Payment Voucher') :
               (locale === 'ar' ? 'سند إثبات مصروف' : 'Operational Expense Voucher')}
            </h3>
          </div>

          {/* Metadata */}
          <div className="grid grid-cols-2 gap-4 text-xs bg-gray-50 p-4 rounded border border-gray-200">
            <div className="space-y-1">
              <p><span className="font-semibold">{locale === 'ar' ? 'رقم السند المرجعي:' : 'Voucher Ref No:'}</span> <span className="font-mono">{refNo}</span></p>
              <p><span className="font-semibold">{locale === 'ar' ? 'تاريخ المعاملة:' : 'Transaction Date:'}</span> {transactionDate}</p>
              <p><span className="font-semibold">{locale === 'ar' ? 'الصندوق / الحساب المالي:' : 'Cash Ledger Account:'}</span> {selectedCashAccount ? `${selectedCashAccount.account_code} - ${locale === 'ar' ? selectedCashAccount.name_ar : selectedCashAccount.name_en}` : accountCode}</p>
            </div>
            <div className="text-end space-y-1">
              {voucherType === 'Expense' ? (
                <p><span className="font-semibold">{locale === 'ar' ? 'حساب المصروف:' : 'Expense Account:'}</span> {selectedExpenseAccount ? `${selectedExpenseAccount.account_code} - ${locale === 'ar' ? selectedExpenseAccount.name_ar : selectedExpenseAccount.name_en}` : expenseAccountCode}</p>
              ) : (
                <p><span className="font-semibold">{voucherType === 'Receipt' ? (locale === 'ar' ? 'العميل المقابل:' : 'From Customer:') : (locale === 'ar' ? 'المورد المقابل:' : 'To Supplier:')}</span> {selectedPartner ? `${selectedPartner.code} - ${selectedPartner.name}` : partnerId}</p>
              )}
              <p><span className="font-semibold">{locale === 'ar' ? 'العملة:' : 'Currency:'}</span> {currency}</p>
              {currency !== 'ILS' && <p><span className="font-semibold">{locale === 'ar' ? 'سعر الصرف:' : 'Exchange Rate:'}</span> {exchangeRate}</p>}
            </div>
          </div>

          {/* Amount Box */}
          <div className="border border-gray-300 rounded p-4 bg-gray-50 flex justify-between items-center">
            <div className="text-xs">
              <span className="font-bold text-gray-700">{locale === 'ar' ? 'المبلغ المستحق:' : 'Voucher Value:'}</span>
              <p className="text-xl font-bold font-mono text-gray-900 mt-1">
                {(Number(amount) || 0).toFixed(2)} {currency === 'ILS' ? '₪' : '$'}
              </p>
            </div>
            {currency !== 'ILS' && (
              <div className="text-end text-xs font-semibold text-gray-600">
                <span>{locale === 'ar' ? 'القيمة بالشيكل:' : 'Equivalent in ILS:'}</span>
                <p className="text-md font-bold font-mono text-gray-950">
                  {((Number(amount) || 0) * exchangeRate).toFixed(2)} ₪
                </p>
              </div>
            )}
          </div>

          {/* Notes */}
          <div className="border border-gray-200 rounded p-4 text-xs bg-white">
            <span className="font-bold text-gray-700 block mb-1">{locale === 'ar' ? 'البيان والتفاصيل:' : 'Notes Description:'}</span>
            <p className="text-gray-800 whitespace-pre-line min-h-[40px]">{notes || '-'}</p>
          </div>

          {/* Signatures & Stamp */}
          {(showSig || showStampArea) && (
            <div className="flex justify-between items-end pt-12 mt-8 border-t border-dashed border-gray-200">
              {showSig && (
                <div className="w-[30%] text-center text-[10px]">
                  <div className="border-t border-dashed border-gray-400 pt-1">
                    {locale === 'ar' ? 'توقيع المستلم والجهة المقابلة' : 'Counterparty Signature'}
                  </div>
                </div>
              )}
              {showStampArea && (
                <div className="w-[30%] h-24 border border-dashed border-gray-400 rounded-lg flex items-center justify-center p-2 relative">
                  <span className="text-[9px] text-gray-400 select-none absolute top-1">{locale === 'ar' ? 'خاتم الشركة' : 'Company Stamp'}</span>
                  {showStamp && (
                    <img src={companyStampUrl} alt="Stamp" className="max-h-full max-w-full object-contain z-10" />
                  )}
                </div>
              )}
              {showSig && (
                <div className="w-[30%] text-center text-[10px]">
                  <div className="border-t border-dashed border-gray-400 pt-1">
                    {locale === 'ar' ? 'توقيع المحاسب المسؤول' : 'Authorized Signature'}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Footer Page Meta */}
          <div className="border-t border-gray-300 pt-2 flex justify-between text-[9px] text-gray-500 font-mono">
            {showPrintedByUser && (
              <span>
                {locale === 'ar' 
                  ? `المستخرج: ${user ? `${user.username} (${user.fullname})` : 'نظام ERP'}` 
                  : `Printed by: ${user ? `${user.username} (${user.fullname})` : 'ERP System'}`}
              </span>
            )}
            {showPrintDate && (
              <span>
                {locale === 'ar' 
                  ? `تاريخ وقت الطباعة: ${new Date().toLocaleString()}` 
                  : `Printed on: ${new Date().toLocaleString()}`}
              </span>
            )}
            {showPageNum && (
              <span>
                {locale === 'ar' ? 'صفحة 1 من 1' : 'Page 1 of 1'}
              </span>
            )}
          </div>
        </div>
      </div>
    );
  };

  return (
    <>
      {/* On-screen Input Form Dashboard UI (hidden when printing) */}
      <div className="p-6 rounded-xl border border-[#30363d] bg-[#161b22] shadow-lg space-y-6 text-start no-print">
        {/* Header */}
        <div className="flex flex-col md:flex-row items-start md:items-center justify-between border-b border-[#30363d] pb-4 gap-4">
          <div>
            <h2 className="text-xl font-bold text-[#f0f6fc]">
              {voucherType === 'Receipt' ? (locale === 'ar' ? 'سند قبض جديد' : 'New Receipt Voucher') :
               voucherType === 'Payment' ? (locale === 'ar' ? 'سند صرف جديد' : 'New Payment Voucher') :
               (locale === 'ar' ? 'سند إثبات مصروف' : 'New Expense Voucher')}
            </h2>
            <p className="text-xs text-[#8b949e] mt-1">
              {locale === 'ar' ? 'إدخل حركات القبض والصرف للموردين والعملاء والمصاريف التشغيلية مباشرة' : 'Direct cash operations vouchers posting to directories'}
            </p>
          </div>

          {/* Voucher Type selector */}
          <div className="flex rounded-lg border border-[#30363d] p-0.5 bg-[#0d1117]">
            <button
              type="button"
              onClick={() => setVoucherType('Receipt')}
              className={`px-3 py-1 text-xs rounded-md transition-all cursor-pointer font-semibold ${
                voucherType === 'Receipt' ? 'bg-teal-400 text-[#0d1117]' : 'text-[#8b949e] hover:text-[#f0f6fc]'
              }`}
            >
              {locale === 'ar' ? 'سند قبض' : 'Receipt'}
            </button>
            <button
              type="button"
              onClick={() => setVoucherType('Payment')}
              className={`px-3 py-1 text-xs rounded-md transition-all cursor-pointer font-semibold ${
                voucherType === 'Payment' ? 'bg-teal-400 text-[#0d1117]' : 'text-[#8b949e] hover:text-[#f0f6fc]'
              }`}
            >
              {locale === 'ar' ? 'سند صرف' : 'Payment'}
            </button>
            <button
              type="button"
              onClick={() => setVoucherType('Expense')}
              className={`px-3 py-1 text-xs rounded-md transition-all cursor-pointer font-semibold ${
                voucherType === 'Expense' ? 'bg-teal-400 text-[#0d1117]' : 'text-[#8b949e] hover:text-[#f0f6fc]'
              }`}
            >
              {locale === 'ar' ? 'سند مصروف' : 'Expense'}
            </button>
          </div>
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

        {/* Form */}
        <form onSubmit={handlePostVoucher} className="space-y-4 max-w-2xl mx-auto">
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-[#8b949e] mb-1">
                {locale === 'ar' ? 'رقم السند المرجعي' : 'Voucher Ref No.'}
              </label>
              <input
                type="text"
                required
                value={refNo}
                onChange={(e) => setRefNo(e.target.value)}
                className="w-full px-3 py-1.5 border border-[#30363d] bg-[#0d1117] rounded-lg text-sm text-[#f0f6fc] focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#8b949e] mb-1">
                {locale === 'ar' ? 'تاريخ السند' : 'Voucher Date'}
              </label>
              <input
                type="date"
                required
                value={transactionDate}
                onChange={(e) => setTransactionDate(e.target.value)}
                className="w-full px-3 py-1.5 border border-[#30363d] bg-[#0d1117] rounded-lg text-sm text-[#f0f6fc] focus:outline-none"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-[#8b949e] mb-1">
                {locale === 'ar' ? 'صندوق نقدية الصرف/القبض' : 'Paid From / Received To'}
              </label>
              <select
                value={accountCode}
                onChange={(e) => setAccountCode(e.target.value)}
                className="w-full px-3 py-1.5 border border-[#30363d] bg-[#0d1117] rounded-lg text-sm text-[#f0f6fc] focus:outline-none"
              >
                {cashAccounts.map(acc => (
                  <option key={acc.account_code} value={acc.account_code}>
                    {acc.account_code} - {locale === 'ar' ? acc.name_ar : acc.name_en}
                  </option>
                ))}
              </select>
            </div>

            {/* Dynamic input based on Voucher type */}
            <div>
              {voucherType === 'Expense' ? (
                <>
                  <label className="block text-xs font-semibold text-[#8b949e] mb-1 font-sans">
                    {locale === 'ar' ? 'حساب المصروف المستهدف' : 'Target Expense Account'}
                  </label>
                  <select
                    required
                    value={expenseAccountCode}
                    onChange={(e) => setExpenseAccountCode(e.target.value)}
                    className="w-full px-3 py-1.5 border border-[#30363d] bg-[#0d1117] rounded-lg text-sm text-[#f0f6fc] focus:outline-none"
                  >
                    <option value="">{locale === 'ar' ? '-- اختر حساب المصروف --' : '-- Select Expense Account --'}</option>
                    {expenseAccounts.map(acc => (
                      <option key={acc.account_code} value={acc.account_code}>
                        {acc.account_code} - {locale === 'ar' ? acc.name_ar : acc.name_en}
                      </option>
                    ))}
                  </select>
                </>
              ) : (
                <>
                  <label className="block text-xs font-semibold text-[#8b949e] mb-1 font-sans">
                    {voucherType === 'Receipt' ? (locale === 'ar' ? 'العميل المستحق القبض' : 'Customer') : (locale === 'ar' ? 'المورد المستحق الصرف' : 'Supplier')}
                  </label>
                  <select
                    required
                    value={partnerId}
                    onChange={(e) => setPartnerId(e.target.value)}
                    className="w-full px-3 py-1.5 border border-[#30363d] bg-[#0d1117] rounded-lg text-sm text-[#f0f6fc] focus:outline-none"
                  >
                    <option value="">{locale === 'ar' ? '-- اختر الحساب المقابل --' : '-- Select Partner --'}</option>
                    {partners.map(p => (
                      <option key={p.id} value={p.id}>{p.code} - {p.name}</option>
                    ))}
                  </select>
                </>
              )}
            </div>
          </div>

          {/* Currency selection row (only for partners) */}
          {voucherType !== 'Expense' && (
            <div className="grid grid-cols-3 gap-4 bg-[#0d1117] p-3 rounded-lg border border-[#30363d]">
              <div>
                <label className="block text-xs font-semibold text-[#8b949e] mb-1">
                  {locale === 'ar' ? 'عملة السند' : 'Voucher Currency'}
                </label>
                <select
                  value={currency}
                  onChange={(e) => setCurrency(e.target.value)}
                  className="w-full px-3 py-1.5 border border-[#30363d] bg-[#161b22] rounded-lg text-sm text-[#f0f6fc] focus:outline-none"
                >
                  <option value="ILS">ILS / شيكل ₪</option>
                  <option value="USD">USD / دولار $</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#8b949e] mb-1">
                  {locale === 'ar' ? 'سعر الصرف للشيكل' : 'Exchange Rate'}
                </label>
                <input
                  type="number"
                  step="0.01"
                  required
                  disabled={currency === 'ILS'}
                  value={exchangeRate}
                  onChange={(e) => setExchangeRate(Number(e.target.value) || 1.0)}
                  className="w-full px-3 py-1.5 border border-[#30363d] bg-[#161b22] rounded-lg text-sm text-[#f0f6fc] focus:outline-none disabled:opacity-50"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#8b949e] mb-1">
                  {locale === 'ar' ? 'المعادل المعروض بالشيكل' : 'ILS Equivalent'}
                </label>
                <div className="px-3 py-2 text-sm text-teal-400 font-mono font-bold">
                  {((Number(amount) || 0) * exchangeRate).toFixed(2)} ₪
                </div>
              </div>
            </div>
          )}

          <div>
            <label className="block text-xs font-semibold text-[#8b949e] mb-1 font-sans">
              {locale === 'ar' ? 'مبلغ الحركة المالي' : 'Voucher Amount'}
            </label>
            <input
              type="number"
              step="0.01"
              required
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              placeholder="0.00"
              className="w-full px-3 py-1.5 border border-[#30363d] bg-[#0d1117] rounded-lg text-sm text-[#f0f6fc] focus:outline-none font-mono text-right"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#8b949e] mb-1 font-sans">
              {locale === 'ar' ? 'شرح وتفاصيل السند' : 'Description Notes'}
            </label>
            <textarea
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              rows={2}
              placeholder={locale === 'ar' ? 'تفصيل إضافي لعملية القبض/الصرف...' : 'Voucher line notes details...'}
              className="w-full px-3 py-1.5 border border-[#30363d] bg-[#0d1117] rounded-lg text-sm text-[#f0f6fc] focus:outline-none"
            />
          </div>

          <div className="pt-4 border-t border-[#30363d] flex items-center justify-end gap-3 bg-[#161b22]/50 p-4 rounded-xl">
            <button
              type="button"
              onClick={() => setShowPreviewModal(true)}
              className="px-4 py-2 rounded-lg border border-[#30363d] bg-teal-400/10 text-teal-400 hover:bg-teal-400/20 text-sm font-semibold transition-all cursor-pointer flex items-center gap-1 font-sans"
            >
              <Eye size={16} />
              <span>{locale === 'ar' ? 'معاينة المطبوع' : 'Print Preview'}</span>
            </button>
            <button
              type="button"
              onClick={() => {
                logPrintAction('Print');
                window.print();
              }}
              className="px-4 py-2 rounded-lg border border-[#30363d] text-sm text-[#8b949e] hover:bg-[#21262d] transition-all cursor-pointer flex items-center gap-1 font-sans"
            >
              <FileText size={16} />
              <span>{locale === 'ar' ? 'طباعة السند' : 'Print Voucher'}</span>
            </button>
            <button
              type="submit"
              disabled={loading}
              className="px-6 py-2 rounded-lg bg-teal-400 hover:bg-teal-300 text-[#0d1117] text-sm font-semibold transition-all cursor-pointer disabled:opacity-50 font-sans"
            >
              {loading ? t('loading') : t('save')}
            </button>
          </div>
        </form>
      </div>

      {/* Dedicated Print View Container (only visible when printing) */}
      <div className="hidden print:block w-full">
        {renderVoucherDocument(true)}
      </div>

      {/* On-Screen Print Preview Modal */}
      {showPreviewModal && (
        <div className="fixed inset-0 bg-black/80 backdrop-blur-sm z-50 flex items-center justify-center p-4 overflow-y-auto no-print">
          <div className="bg-[#161b22] border border-[#30363d] rounded-xl max-w-4xl w-full shadow-2xl animate-scaleIn flex flex-col my-8">
            <div className="p-4 border-b border-[#30363d] flex items-center justify-between bg-[#0d1117]">
              <h3 className="text-md font-bold text-[#f0f6fc] flex items-center gap-2">
                <Eye size={18} className="text-teal-400" />
                <span>{locale === 'ar' ? 'معاينة ترويسة وهندسة المطبوعات للسند' : 'Voucher Layout Print Preview'}</span>
              </h3>
              <button 
                onClick={() => setShowPreviewModal(false)}
                className="text-[#8b949e] hover:text-[#f0f6fc] text-xl cursor-pointer"
              >
                <X size={20} />
              </button>
            </div>
            
            <div className="p-6 overflow-y-auto flex-1 max-h-[70vh] bg-[#0d1117]/30">
              {renderVoucherDocument(false)}
            </div>

            <div className="p-4 border-t border-[#30363d] flex justify-end gap-3 bg-[#0d1117] no-print">
              <button
                onClick={() => setShowPreviewModal(false)}
                className="px-4 py-2 rounded-lg border border-[#30363d] text-sm text-[#8b949e] hover:bg-[#21262d] transition-all cursor-pointer"
              >
                {locale === 'ar' ? 'إغلاق المعاينة' : 'Close Preview'}
              </button>
              <button
                onClick={() => {
                  setShowPreviewModal(false);
                  logPrintAction('Print');
                  setTimeout(() => window.print(), 100);
                }}
                className="px-6 py-2 rounded-lg bg-teal-400 hover:bg-teal-300 text-[#0d1117] text-sm font-semibold transition-all cursor-pointer flex items-center gap-1"
              >
                <Printer size={16} />
                <span>{locale === 'ar' ? 'طباعة المستند' : 'Print Document'}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
