'use client';

import React, { useState, useEffect } from 'react';
import { ERPFormatter } from '@/services/formatter';
import { useTranslation } from './rtl-provider';
import { CheckCircle, AlertCircle, RefreshCw, Save, DollarSign } from 'lucide-react';

interface Account {
  account_code: string;
  name_ar: string;
  name_en: string;
  account_type: string;
  nature: string;
  currency: string;
  opening_balance: number;
  current_balance: number;
}

export default function OpeningBalancesSetup() {
  const { locale, t } = useTranslation();
  
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [editedBalances, setEditedBalances] = useState<Record<string, string>>({});
  const [useAutoCapital, setUseAutoCapital] = useState(true);
  const [manualCapitalValue, setManualCapitalValue] = useState('0');

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  useEffect(() => {
    fetchAccounts();
  }, []);

  const fetchAccounts = async () => {
    try {
      setLoading(true);
      setError('');
      const res = await fetch('/api/accounts/opening-balances');
      const data = await res.json();
      if (res.ok) {
        setAccounts(data.accounts || []);
        
        // Populate inputs with seeded values
        const initialBalances: Record<string, string> = {};
        data.accounts.forEach((acc: Account) => {
          if (acc.account_code === '3001') {
            setManualCapitalValue(String(acc.opening_balance));
          } else {
            initialBalances[acc.account_code] = String(acc.opening_balance);
          }
        });
        setEditedBalances(initialBalances);
      } else {
        setError(data.message || 'Failed to load accounts');
      }
    } catch (err: any) {
      setError(err.message || 'Error fetching accounts');
    } finally {
      setLoading(false);
    }
  };

  const handleBalanceChange = (code: string, val: string) => {
    setEditedBalances(prev => ({
      ...prev,
      [code]: val
    }));
  };

  // Computations
  const totalDebits = accounts.reduce((sum, acc) => {
    if (acc.account_code === '3001') return sum;
    const val = Number(editedBalances[acc.account_code] ?? acc.opening_balance) || 0;
    const isDebit = acc.nature.toLowerCase() === 'debit';
    return isDebit ? sum + val : sum;
  }, 0);

  const totalCreditsExcludingCapital = accounts.reduce((sum, acc) => {
    if (acc.account_code === '3001') return sum;
    const val = Number(editedBalances[acc.account_code] ?? acc.opening_balance) || 0;
    const isCredit = acc.nature.toLowerCase() === 'credit';
    return isCredit ? sum + val : sum;
  }, 0);

  const calculatedCapitalValue = totalDebits - totalCreditsExcludingCapital;
  const activeCapitalValue = useAutoCapital ? calculatedCapitalValue : (Number(manualCapitalValue) || 0);

  const totalCredits = totalCreditsExcludingCapital + activeCapitalValue;
  const difference = Math.abs(totalDebits - totalCredits);
  const isBalanced = difference < 0.01;

  const handleSaveBalances = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSuccess('');

    if (!isBalanced) {
      setError(locale === 'ar' 
        ? 'الأرصدة الافتتاحية غير متزنة! يجب أن يتساوى مجموع المدين مع مجموع الدائن.' 
        : 'Opening balances are unbalanced! Total Debit must equal Total Credit.'
      );
      return;
    }

    setLoading(true);

    // Build payload array
    const balancesPayload = Object.entries(editedBalances).map(([accountCode, openingBalance]) => ({
      accountCode,
      openingBalance: Number(openingBalance) || 0
    }));

    // Explicitly add capital
    balancesPayload.push({
      accountCode: '3001',
      openingBalance: activeCapitalValue
    });

    try {
      const res = await fetch('/api/accounts/opening-balances', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          balances: balancesPayload,
          useAutoCapital,
          manualCapitalValue: activeCapitalValue
        })
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.message || 'Saving opening balances failed');
      }

      setSuccess(locale === 'ar' 
        ? 'تم حفظ الأرصدة الافتتاحية بنجاح وتحديث الحسابات!' 
        : 'Opening balances successfully updated in databases!'
      );
      
      fetchAccounts();
    } catch (err: any) {
      setError(err.message || 'Error updating balances');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="p-6 rounded-xl border border-[var(--border-base)] bg-[var(--bg-surface)] shadow-lg space-y-6 text-start">
      {/* Header bar */}
      <div className="border-b border-[var(--border-base)] pb-4 flex items-center justify-between">
        <div>
          <h2 className="text-xl font-bold text-[var(--text-bright)]">
            {locale === 'ar' ? 'تهيئة الأرصدة الافتتاحية للحسابات' : 'Setup Account Opening Balances'}
          </h2>
          <p className="text-xs text-[var(--text-muted)] mt-1">
            {locale === 'ar' 
              ? 'مراجعة وتعديل أرصدة البداية للمستودعات والصناديق وتحديد رأس مال الشركة' 
              : 'Review and modify opening ledger values, adjust capital, and confirm setup.'}
          </p>
        </div>

        <button
          onClick={fetchAccounts}
          disabled={loading}
          className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[var(--border-base)] bg-[var(--bg-surface)] hover:bg-[var(--bg-hover)] text-xs text-[var(--text-muted)] transition-all cursor-pointer disabled:opacity-50"
        >
          <RefreshCw size={14} className={loading ? 'animate-spin' : ''} />
          <span>{locale === 'ar' ? 'تحديث البيانات' : 'Reload'}</span>
        </button>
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

      <form onSubmit={handleSaveBalances} className="space-y-6">
        
        {/* Controls Option Card */}
        <div className="p-4 bg-[var(--bg-base)] border border-[var(--border-base)] rounded-xl grid grid-cols-1 md:grid-cols-2 gap-6 items-center">
          <div className="text-start">
            <h3 className="text-sm font-semibold text-[var(--text-bright)]">
              {locale === 'ar' ? 'معالجة حساب رأس المال (3001)' : 'Seeded Capital Account Control (3001)'}
            </h3>
            <p className="text-xs text-[var(--text-muted)] mt-0.5">
              {locale === 'ar' 
                ? 'موازنة الدائن والمدين تلقائياً في رأس المال أو إدخاله بشكل يدوي بالكامل' 
                : 'Recalculate balancing capital automatically or specify it manually.'}
            </p>
          </div>

          <div className="flex flex-col gap-3 md:items-end">
            <label className="flex items-center gap-2 cursor-pointer text-sm text-[var(--text-bright)]">
              <input
                type="checkbox"
                checked={useAutoCapital}
                onChange={(e) => setUseAutoCapital(e.target.checked)}
                className="w-4 h-4 rounded border-[var(--border-base)] text-teal-400 focus:ring-teal-500 bg-[var(--bg-base)]"
              />
              <span>{locale === 'ar' ? 'موازنة وحساب رأس المال تلقائياً' : 'Balance/Compute Capital automatically'}</span>
            </label>

            {!useAutoCapital && (
              <div className="w-full max-w-[200px]">
                <label className="block text-[10px] text-[var(--text-muted)] mb-1 text-start">
                  {locale === 'ar' ? 'رأس المال اليدوي (ILS)' : 'Manual Capital (ILS)'}
                </label>
                <input
                  type="number"
                  step="0.01"
                  value={manualCapitalValue}
                  onChange={(e) => setManualCapitalValue(ERPFormatter.normalizeDigitsToLatin(e.target.value))}
                  className="w-full px-2.5 py-1 border border-[var(--border-base)] bg-[var(--bg-surface)] rounded text-sm text-[var(--text-bright)] text-right font-mono"
                />
              </div>
            )}
          </div>
        </div>

        {/* Ledger list */}
        <div className="border border-[var(--border-base)] rounded-lg overflow-hidden bg-[var(--bg-base)]">
          <table className="w-full text-sm">
            <thead className="bg-[var(--bg-surface)] text-[var(--text-muted)] border-b border-[var(--border-base)]">
              <tr>
                <th className="py-2 px-3 text-start w-28">{locale === 'ar' ? 'رمز الحساب' : 'Code'}</th>
                <th className="py-2 px-3 text-start">{locale === 'ar' ? 'اسم الحساب' : 'Account Name'}</th>
                <th className="py-2 px-3 text-start w-32">{locale === 'ar' ? 'طبيعة الحساب' : 'Nature'}</th>
                <th className="py-2 px-3 text-start w-32">{locale === 'ar' ? 'النوع' : 'Type'}</th>
                <th className="py-2 px-3 text-right w-44">{locale === 'ar' ? 'الرصيد الافتتاحي (ILS)' : 'Opening Balance (ILS)'}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#21262d]">
              {accounts.map(acc => {
                const isCapital = acc.account_code === '3001';
                const currentVal = isCapital ? activeCapitalValue : (editedBalances[acc.account_code] || '0');

                return (
                  <tr key={acc.account_code} className="hover:bg-[var(--bg-surface)]/30 transition-all font-mono text-xs">
                    <td className="p-3 text-start font-bold text-teal-400">{acc.account_code}</td>
                    <td className="p-3 text-start font-sans font-medium text-sm text-[var(--text-bright)]">
                      {locale === 'ar' ? acc.name_ar : acc.name_en}
                    </td>
                    <td className="p-3 text-start font-sans">
                      <span className={`px-2 py-0.5 rounded text-[10px] font-semibold border ${
                        acc.nature.toLowerCase() === 'debit' 
                          ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20' 
                          : 'bg-teal-500/10 text-teal-400 border-teal-500/20'
                      }`}>
                        {acc.nature === 'Debit' ? (locale === 'ar' ? 'مدين' : 'Debit') : (locale === 'ar' ? 'دائن' : 'Credit')}
                      </span>
                    </td>
                    <td className="p-3 text-start font-sans text-[var(--text-muted)]">{acc.account_type}</td>
                    <td className="p-3 text-right">
                      {isCapital ? (
                        <div className="text-right font-bold text-teal-400 px-3 py-1 font-mono text-sm">
                          {ERPFormatter.formatNumber(activeCapitalValue, locale, 2)} ₪
                          {useAutoCapital && <span className="text-[9px] text-[var(--text-muted)] font-sans ml-1">({locale === 'ar' ? 'تلقائي' : 'auto'})</span>}
                        </div>
                      ) : (
                        <input
                          type="number"
                          step="0.01"
                          value={currentVal}
                          onChange={(e) => handleBalanceChange(acc.account_code, ERPFormatter.normalizeDigitsToLatin(e.target.value))}
                          className="w-32 px-2 py-1 border border-[var(--border-base)] bg-[var(--bg-surface)]/50 hover:bg-[var(--bg-surface)] focus:bg-[var(--bg-base)] rounded text-xs text-[var(--text-bright)] text-right font-mono focus:outline-none focus:ring-1 focus:ring-teal-500 focus:border-transparent transition-all"
                        />
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        {/* Balancing Totals & Submit */}
        <div className="flex flex-col md:flex-row items-center justify-between gap-4 p-4 rounded-lg bg-[var(--bg-base)] border border-[var(--border-base)]">
          <div className="grid grid-cols-3 gap-6 text-center font-mono w-full md:w-auto">
            <div className="text-start">
              <span className="block text-xs text-[var(--text-muted)]">{locale === 'ar' ? 'مجموع المدين (الأصول)' : 'Total Debit (Assets)'}</span>
              <span className="text-md font-bold text-emerald-400">{ERPFormatter.formatNumber(totalDebits, locale, 2)} ₪</span>
            </div>
            <div className="text-start">
              <span className="block text-xs text-[var(--text-muted)]">{locale === 'ar' ? 'مجموع الدائن (الالتزامات)' : 'Total Credit (Liabilities)'}</span>
              <span className="text-md font-bold text-teal-400">{ERPFormatter.formatNumber(totalCredits, locale, 2)} ₪</span>
            </div>
            <div className="text-start">
              <span className="block text-xs text-[var(--text-muted)]">{locale === 'ar' ? 'فارق التوازن' : 'Balancing Difference'}</span>
              <span className={`text-md font-bold ${isBalanced ? 'text-emerald-400' : 'text-red-400'}`}>
                {ERPFormatter.formatNumber(difference, locale, 2)} ₪
              </span>
            </div>
          </div>

          <div className="flex gap-3 w-full md:w-auto justify-end">
            <button
              type="submit"
              disabled={loading || !isBalanced}
              className={`flex items-center gap-1.5 px-6 py-2.5 rounded-lg text-sm font-semibold transition-all cursor-pointer ${
                isBalanced 
                  ? 'bg-teal-400 hover:bg-teal-300 text-[#0d1117]' 
                  : 'bg-[var(--bg-hover)] text-[var(--text-muted)] border border-[var(--border-base)] cursor-not-allowed opacity-50'
              }`}
            >
              <Save size={16} />
              <span>{loading ? t('loading') : (locale === 'ar' ? 'تأكيد وحفظ الأرصدة' : 'Confirm & Save Setup')}</span>
            </button>
          </div>
        </div>
      </form>
    </div>
  );
}
