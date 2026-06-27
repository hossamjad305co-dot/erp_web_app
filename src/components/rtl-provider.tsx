'use client';

import React, { createContext, useContext, useState, useEffect } from 'react';

type Locale = 'ar' | 'en';

interface TranslationKeys {
  [key: string]: {
    ar: string;
    en: string;
  };
}

const translations: TranslationKeys = {
  // Navigation & General
  appName: { ar: 'نظام البركة للمحاسبة والمستودعات', en: 'Al-Barakah Accounting & ERP' },
  dashboard: { ar: 'لوحة التحكم', en: 'Dashboard' },
  accountant: { ar: 'المحاسب المالي', en: 'Accountant View' },
  dataEntry: { ar: 'مدخل البيانات', en: 'Data Entry' },
  ownerDashboard: { ar: 'لوحة المالك', en: 'Owner Dashboard' },
  chartOfAccounts: { ar: 'دليل الحسابات', en: 'Chart of Accounts' },
  journalEntries: { ar: 'القيود اليومية', en: 'Journal Entries' },
  generalLedger: { ar: 'دفتر الأستاذ العام', en: 'General Ledger' },
  trialBalance: { ar: 'ميزان المراجعة', en: 'Trial Balance' },
  profitLoss: { ar: 'الأرباح والخسائر', en: 'Profit & Loss' },
  balanceSheet: { ar: 'الميزانية العمومية', en: 'Balance Sheet' },
  products: { ar: 'المنتجات والأصناف', en: 'Products Directory' },
  customers: { ar: 'دليل العملاء', en: 'Customers' },
  suppliers: { ar: 'دليل الموردين', en: 'Suppliers' },
  salesInvoices: { ar: 'فواتير البيع', en: 'Sales Invoices' },
  purchaseInvoices: { ar: 'فواتير الشراء', en: 'Purchase Invoices' },
  cashbox: { ar: 'حركة الصندوق', en: 'Cashbox Ledger' },
  expenses: { ar: 'سندات المصاريف', en: 'Expenses Vouchers' },
  settings: { ar: 'إعدادات النظام', en: 'System Settings' },
  backups: { ar: 'النسخ الاحتياطي', en: 'Backups & Restore' },
  logout: { ar: 'تسجيل الخروج', en: 'Logout' },
  
  // Dashboard & KPIs
  salesKpi: { ar: 'إجمالي المبيعات', en: 'Total Sales' },
  purchasesKpi: { ar: 'إجمالي المشتريات', en: 'Total Purchases' },
  profitKpi: { ar: 'صافي الربح YTD', en: 'Net Profit YTD' },
  cashKpi: { ar: 'رصيد النقدية', en: 'Cash Balances' },
  receivablesKpi: { ar: 'ذمم العملاء المدينة', en: 'Customer Receivables' },
  payablesKpi: { ar: 'ذمم الموردين الدائنة', en: 'Supplier Payables' },
  topProducts: { ar: 'أكثر المنتجات مبيعاً', en: 'Best Selling Products' },
  stockAlerts: { ar: 'نواقص المستودع (تحت حد الطلب)', en: 'Stock Safety Alerts' },
  recentTransactions: { ar: 'آخر العمليات المدخلة', en: 'Recent Transactions' },
  originalCurrency: { ar: 'بالعملة الأصلية', en: 'Original Currency' },
  baseCurrencyVal: { ar: 'بالشيكل الإسرائيلي', en: 'Israeli Shekel (Base)' },

  // Forms & Actions
  add: { ar: 'إضافة جديد', en: 'Add New' },
  save: { ar: 'حفظ وترحيل (F9)', en: 'Post & Save (F9)' },
  cancel: { ar: 'إلغاء (ESC)', en: 'Cancel (ESC)' },
  print: { ar: 'طباعة (Ctrl+P)', en: 'Print (Ctrl+P)' },
  exportExcel: { ar: 'تصدير إكسل', en: 'Export Excel' },
  search: { ar: 'بحث سريع...', en: 'Search everywhere...' },
  date: { ar: 'التاريخ', en: 'Date' },
  number: { ar: 'رقم السند/الفاتورة', en: 'No.' },
  currency: { ar: 'العملة', en: 'Currency' },
  amount: { ar: 'المبلغ', en: 'Amount' },
  notes: { ar: 'البيان والتفاصيل', en: 'Notes' },
  loading: { ar: 'جاري التحميل...', en: 'Loading...' },
  success: { ar: 'تمت العملية بنجاح', en: 'Operation completed successfully' }
};

interface LocaleContextType {
  locale: Locale;
  setLocale: (locale: Locale) => void;
  t: (key: string) => string;
}

const LocaleContext = createContext<LocaleContextType | undefined>(undefined);

export function RtlProvider({ children }: { children: React.ReactNode }) {
  const [locale, setLocaleState] = useState<Locale>('ar');

  useEffect(() => {
    // Read persisted locale from localStorage
    const saved = localStorage.getItem('locale') as Locale | null;
    if (saved === 'en' || saved === 'ar') {
      setLocaleState(saved);
    }
  }, []);

  useEffect(() => {
    // Apply RTL/LTR dir attribute on HTML document element
    const dir = locale === 'ar' ? 'rtl' : 'ltr';
    document.documentElement.dir = dir;
    document.documentElement.lang = locale;
    localStorage.setItem('locale', locale);
  }, [locale]);

  const setLocale = (newLocale: Locale) => {
    setLocaleState(newLocale);
  };

  const t = (key: string): string => {
    const item = translations[key];
    if (!item) return key;
    return item[locale];
  };

  return (
    <LocaleContext.Provider value={{ locale, setLocale, t }}>
      {children}
    </LocaleContext.Provider>
  );
}

export function useTranslation() {
  const context = useContext(LocaleContext);
  if (!context) {
    throw new Error('useTranslation must be used within an RtlProvider');
  }
  return context;
}
