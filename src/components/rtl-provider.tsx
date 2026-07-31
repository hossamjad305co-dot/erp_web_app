'use client';

import React, { createContext, useContext, useState, useEffect } from 'react';
import { commonTranslations as arCommon } from '../locales/ar/common';
import { reportsTranslations as arReports } from '../locales/ar/reports';
import { commonTranslations as enCommon } from '../locales/en/common';
import { reportsTranslations as enReports } from '../locales/en/reports';

type Locale = 'ar' | 'en';

const combinedTranslations = {
  ar: {
    ...arCommon,
    ...arReports
  },
  en: {
    ...enCommon,
    ...enReports
  }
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
    const dict = combinedTranslations[locale];
    return (dict as any)[key] || key;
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
    return {
      locale: 'ar' as Locale,
      setLocale: () => {},
      t: (key: string) => (combinedTranslations['ar'] as any)[key] || key
    };
  }
  return context;
}
