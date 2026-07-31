'use client';

export const dynamic = 'force-dynamic';

import React, { useState, useEffect, useRef } from 'react';
import { useRouter } from 'next/navigation';
import { useTranslation } from '@/components/rtl-provider';

// Inline lightweight SVG icons to avoid external library overhead and load instantly
const LockIcon = ({ size = 18, className }: { size?: number; className?: string }) => (
  <svg xmlns="http://www.w3.org/2000/svg" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className}>
    <rect width="18" height="11" x="3" y="11" rx="2" ry="2"/>
    <path d="M7 11V7a5 5 0 0 1 10 0v4"/>
  </svg>
);

const UserIcon = ({ size = 18, className }: { size?: number; className?: string }) => (
  <svg xmlns="http://www.w3.org/2000/svg" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className}>
    <path d="M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2"/>
    <circle cx="12" cy="7" r="4"/>
  </svg>
);

const GlobeIcon = ({ size = 16, className }: { size?: number; className?: string }) => (
  <svg xmlns="http://www.w3.org/2000/svg" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className}>
    <circle cx="12" cy="12" r="10"/>
    <path d="M12 2a14.5 14.5 0 0 0 0 20 14.5 14.5 0 0 0 0-20"/>
    <path d="M2 12h20"/>
  </svg>
);

const AlertIcon = ({ size = 18, className }: { size?: number; className?: string }) => (
  <svg xmlns="http://www.w3.org/2000/svg" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className}>
    <path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3Z"/>
    <line x1="12" x2="12" y1="9" y2="13"/>
    <line x1="12" x2="12.01" y1="17" y2="17"/>
  </svg>
);

const CheckIcon = ({ size = 12, className }: { size?: number; className?: string }) => (
  <svg xmlns="http://www.w3.org/2000/svg" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" className={className}>
    <polyline points="20 6 9 17 4 12" />
  </svg>
);

export default function LoginPage() {
  const router = useRouter();
  const { locale, setLocale, t } = useTranslation();
  
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const usernameRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const timer = setTimeout(() => {
      if (usernameRef.current) {
        usernameRef.current.focus();
      }
    }, 50);
    return () => clearTimeout(timer);
  }, []);

  const handleLogin = async (e?: React.FormEvent | React.KeyboardEvent) => {
    if (e) e.preventDefault();
    setError('');
    setLoading(true);

    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username, password }),
      });

      const data = await res.json();

      if (!res.ok) {
        throw new Error(data.message || 'Authentication failed');
      }

      router.push('/');
    } catch (err: any) {
      setError(err.message || 'Connection error. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      handleLogin(e);
    }
  };

  const toggleLanguage = () => {
    setLocale(locale === 'ar' ? 'en' : 'ar');
  };

  return (
    <div className="min-h-screen flex flex-col lg:flex-row bg-[var(--bg-base)] text-[var(--text-base)] font-sans">
      
      {/* Brand Visual Showcase Panel (Hidden on Mobile) */}
      <div className="hidden lg:flex lg:w-1/2 bg-[var(--bg-surface)] border-e border-[var(--border-base)] flex-col justify-between p-16 relative overflow-hidden">
        {/* Soft Background Accent Glows */}
        <div className="absolute top-[-10%] start-[-10%] w-96 h-96 rounded-full bg-[var(--color-primary)]/5 blur-[120px] pointer-events-none" />
        <div className="absolute bottom-[-10%] end-[-10%] w-96 h-96 rounded-full bg-[var(--color-accent)]/5 blur-[120px] pointer-events-none" />

        {/* Panel Header */}
        <div className="flex items-center gap-3 relative z-10">
          <div className="h-10 w-10 rounded-lg bg-[var(--color-primary)] flex items-center justify-center text-[var(--bg-base)] shadow-sm">
            <LockIcon size={20} className="stroke-[2.5]" />
          </div>
          <div>
            <h1 className="text-md font-bold text-[var(--text-bright)] tracking-tight">
              {locale === 'ar' ? 'نظام البركة للمحاسبة' : 'Al-Barakah ERP'}
            </h1>
            <p className="text-[10px] text-[var(--text-muted)] font-mono uppercase tracking-wider">
              {locale === 'ar' ? 'شركة الرزاق الاستثمارية' : 'Al-Razzaq Investment Co.'}
            </p>
          </div>
        </div>

        {/* Panel Middle: Simulated Balanced Ledger Status Mockup */}
        <div className="my-auto space-y-8 relative z-10 max-w-md">
          <div className="space-y-3">
            <h2 className="text-3xl font-extrabold tracking-tight text-[var(--text-bright)] leading-tight">
              {locale === 'ar' 
                ? 'إدارة مالية ذكية ومحاسبة قيود متكاملة' 
                : 'Advanced Enterprise Resource Planning'}
            </h2>
            <p className="text-sm text-[var(--text-muted)] leading-relaxed">
              {locale === 'ar'
                ? 'نظام متكامل لتتبع الأرصدة الافتتاحية، التقييم المخزني بالمتوسط المتحرك، إدارة الفروع، وإصدار التقارير المالية والضريبية بدقة متناهية.'
                : 'A comprehensive accounting, warehouse management, and cashier solution built to ensure double-entry precision and financial compliance.'}
            </p>
          </div>

          {/* Brand Highlights list */}
          <div className="space-y-4">
            <div className="flex gap-4 p-4 rounded-xl border border-[var(--border-base)] bg-[var(--bg-base)] shadow-sm">
              <div className="h-8 w-8 rounded-lg bg-[var(--color-primary-light)] border border-[var(--color-primary)]/10 flex items-center justify-center text-[var(--color-primary)] flex-shrink-0">
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth="2.5">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z" />
                </svg>
              </div>
              <div className="text-start">
                <h3 className="text-xs font-bold text-[var(--text-bright)] mb-0.5">
                  {locale === 'ar' ? 'دخول موحد للنظام' : 'Centralized ERP Access'}
                </h3>
                <p className="text-[11px] text-[var(--text-muted)] leading-relaxed">
                  {locale === 'ar' ? 'جلسات دخول مصرحة للموظفين لإدارة عمليات الحسابات والمخازن.' : 'Authorized user sessions for accounting and inventory workflows.'}
                </p>
              </div>
            </div>

            <div className="flex gap-4 p-4 rounded-xl border border-[var(--border-base)] bg-[var(--bg-base)] shadow-sm">
              <div className="h-8 w-8 rounded-lg bg-[var(--color-primary-light)] border border-[var(--color-primary)]/10 flex items-center justify-center text-[var(--color-primary)] flex-shrink-0">
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth="2.5">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2" />
                </svg>
              </div>
              <div className="text-start">
                <h3 className="text-xs font-bold text-[var(--text-bright)] mb-0.5">
                  {locale === 'ar' ? 'عمليات المحاسبة والمستودعات' : 'Accounting & Inventory Workflows'}
                </h3>
                <p className="text-[11px] text-[var(--text-muted)] leading-relaxed">
                  {locale === 'ar' ? 'إدخال الفواتير، ترحيل القيود اليومية، ومتابعة حركة المخزون بالفروع.' : 'Posting ledger journals, handling invoices, and tracking branch inventory movements.'}
                </p>
              </div>
            </div>

            <div className="flex gap-4 p-4 rounded-xl border border-[var(--border-base)] bg-[var(--bg-base)] shadow-sm">
              <div className="h-8 w-8 rounded-lg bg-[var(--color-primary-light)] border border-[var(--color-primary)]/10 flex items-center justify-center text-[var(--color-primary)] flex-shrink-0">
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth="2.5">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0zm6 3a2 2 0 11-4 0 2 2 0 014 0zM7 10a2 2 0 11-4 0 2 2 0 014 0z" />
                </svg>
              </div>
              <div className="text-start">
                <h3 className="text-xs font-bold text-[var(--text-bright)] mb-0.5">
                  {locale === 'ar' ? 'صلاحيات وصول المستخدمين' : 'Role-Based System Access'}
                </h3>
                <p className="text-[11px] text-[var(--text-muted)] leading-relaxed">
                  {locale === 'ar' ? 'صلاحيات دقيقة للتحكم بفرص وصول موظفي الصناديق والمبيعات والمخازن.' : 'Strict permission enforcement for cashiers, sales agents, and accountants.'}
                </p>
              </div>
            </div>
          </div>
        </div>

        {/* Panel Footer */}
        <div className="text-[10px] text-[var(--text-muted)] font-mono relative z-10 flex justify-between items-center">
          <span>{locale === 'ar' ? 'النسخة الإنتاجية v1.2.0' : 'Production Build v1.2.0'}</span>
          <span>{locale === 'ar' ? 'اتصال مخصص للصلاحيات' : 'Role-Based Workspace Connection'}</span>
        </div>
      </div>

      {/* Form Credentials Panel */}
      <div className="flex-1 flex flex-col justify-between p-8 sm:p-12 lg:p-16 relative bg-[var(--bg-base)]">
        
        {/* Top Header / Language Switcher */}
        <div className="flex justify-between items-center w-full">
          {/* Small Logo for Mobile layout */}
          <div className="flex items-center gap-2 lg:hidden">
            <div className="h-8 w-8 rounded-lg bg-[var(--color-primary)] flex items-center justify-center text-[var(--bg-base)]">
              <LockIcon size={16} />
            </div>
            <span className="font-bold text-sm text-[var(--text-bright)]">Al-Barakah</span>
          </div>

          <button
            onClick={toggleLanguage}
            className="ms-auto flex items-center gap-2 px-3 py-1.5 rounded-lg border border-[var(--border-base)] bg-[var(--bg-surface)] hover:bg-[var(--bg-hover)] text-xs text-[var(--text-muted)] hover:text-[var(--text-bright)] transition-all cursor-pointer shadow-sm"
          >
            <GlobeIcon size={14} />
            <span>{locale === 'ar' ? 'English' : 'عربي'}</span>
          </button>
        </div>

        {/* Center Form Section */}
        <div className="my-auto mx-auto w-full max-w-sm space-y-8">
          <div className="text-center lg:text-start space-y-2">
            <h2 className="text-2xl font-extrabold tracking-tight text-[var(--text-bright)]">
              {locale === 'ar' ? 'تسجيل الدخول للنظام' : 'Welcome back'}
            </h2>
            <p className="text-xs text-[var(--text-muted)]">
              {locale === 'ar' 
                ? 'أدخل بيانات الاعتماد الخاصة بك للوصول للمستودعات والحسابات' 
                : 'Enter your credentials to manage your accounting operations'}
            </p>
          </div>

          {error && (
            <div className="p-3.5 rounded-lg bg-red-500/10 border border-red-500/20 flex items-start gap-3 text-red-400 text-xs text-start">
              <AlertIcon size={16} className="flex-shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          <form className="space-y-5" onSubmit={handleLogin}>
            <div className="space-y-4">
              <div>
                <label htmlFor="username-input" className="block text-[11px] font-bold text-[var(--text-muted)] mb-1 text-start uppercase tracking-wider">
                  {locale === 'ar' ? 'اسم المستخدم' : 'Username'}
                </label>
                <div className="relative">
                  <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-[var(--text-muted)]">
                    <UserIcon size={16} />
                  </div>
                  <input
                    ref={usernameRef}
                    autoFocus
                    id="username-input"
                    name="username"
                    type="text"
                    required
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    onKeyDown={handleKeyDown}
                    className="appearance-none rounded-lg relative block w-full pl-9 pr-3 py-2.5 border border-[var(--border-base)] bg-[var(--bg-base)] placeholder-[var(--text-muted)] text-[var(--text-base)] focus:outline-none focus:ring-1 focus:ring-[var(--color-primary)] focus:border-transparent text-xs transition-all shadow-sm"
                    placeholder={locale === 'ar' ? 'أدخل اسم المستخدم (مثال: admin)' : 'Enter username (e.g. admin)'}
                  />
                </div>
              </div>

              <div>
                <label htmlFor="password-input" className="block text-[11px] font-bold text-[var(--text-muted)] mb-1 text-start uppercase tracking-wider">
                  {locale === 'ar' ? 'كلمة المرور' : 'Password'}
                </label>
                <div className="relative">
                  <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-[var(--text-muted)]">
                    <LockIcon size={16} />
                  </div>
                  <input
                    id="password-input"
                    name="password"
                    type="password"
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    onKeyDown={handleKeyDown}
                    className="appearance-none rounded-lg relative block w-full pl-9 pr-3 py-2.5 border border-[var(--border-base)] bg-[var(--bg-base)] placeholder-[var(--text-muted)] text-[var(--text-base)] focus:outline-none focus:ring-1 focus:ring-[var(--color-primary)] focus:border-transparent text-xs transition-all shadow-sm"
                    placeholder={locale === 'ar' ? 'أدخل كلمة المرور (مثال: admin123)' : 'Enter password (e.g. admin123)'}
                  />
                </div>
              </div>
            </div>

            <div>
              <button
                type="submit"
                disabled={loading}
                className="group relative w-full flex justify-center items-center gap-2 py-2.5 px-3 border border-transparent text-xs font-semibold rounded-lg text-[var(--bg-base)] bg-[var(--color-primary)] hover:bg-[var(--color-primary-hover)] focus:outline-none focus:ring-1 focus:ring-offset-1 focus:ring-[var(--color-primary)] transition-all cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed shadow"
              >
                {loading ? (
                  <>
                    <span className="spinner"></span>
                    <span>{t('loading')}</span>
                  </>
                ) : (
                  locale === 'ar' ? 'تسجيل الدخول' : 'Sign In'
                )}
              </button>
            </div>
          </form>
        </div>

        {/* Footer info for mobile / generic views */}
        <div className="text-center text-[10px] text-[var(--text-muted)] mt-8">
          <p className="font-semibold">{locale === 'ar' ? 'شركة الرزاق الاستثمارية' : 'Al-Razzaq Investment Co.'}</p>
          <p className="mt-0.5 opacity-70">
            {locale === 'ar' 
              ? 'نظام محاسبي وإدارة مستودعات متكامل - البركة ERP' 
              : 'Integrated Accounting & Warehouse Management System'}
          </p>
        </div>
      </div>
    </div>
  );
}
