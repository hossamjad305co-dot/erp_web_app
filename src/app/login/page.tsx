'use client';

import React, { useState, useEffect, useRef } from 'react';
import { useRouter } from 'next/navigation';
import { useTranslation } from '@/components/rtl-provider';

// Inline lightweight SVG components to eliminate lucide-react import overhead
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

      // Success, route to dashboard landing page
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
    <div className="min-h-full flex items-center justify-center bg-[var(--bg-base)] py-12 px-4 sm:px-6 lg:px-8 relative overflow-hidden">
      {/* Decorative ambient background glows */}
      <div className="absolute top-1/4 left-1/4 w-96 h-96 rounded-full bg-[var(--color-primary)]/10 blur-[120px] pointer-events-none" />
      <div className="absolute bottom-1/4 right-1/4 w-96 h-96 rounded-full bg-[var(--color-accent)]/10 blur-[120px] pointer-events-none" />

      {/* Floating Language Selector */}
      <button
        onClick={toggleLanguage}
        className="absolute top-6 right-6 flex items-center gap-2 px-3 py-1.5 rounded-lg border border-[var(--border-base)] bg-[var(--bg-surface)] hover:bg-[var(--bg-hover)] text-sm text-[var(--text-muted)] hover:text-[var(--text-base)] transition-all cursor-pointer shadow-sm z-10"
      >
        <GlobeIcon size={16} />
        <span>{locale === 'ar' ? 'English' : 'عربي'}</span>
      </button>

      <div className="max-w-md w-full space-y-8 bg-[var(--bg-surface)]/80 border border-[var(--border-base)] p-8 rounded-2xl shadow-2xl backdrop-blur-lg animate-loginFadeIn relative z-10">
        <div>
          {/* ERP Logo / Header */}
          <div className="mx-auto h-14 w-14 rounded-2xl bg-[var(--color-primary)]/10 flex items-center justify-center border border-[var(--color-primary)]/20 text-[var(--color-primary)] shadow-inner">
            <LockIcon size={28} className="stroke-[2.5]" />
          </div>
          <h2 className="mt-6 text-center text-3xl font-extrabold tracking-tight text-[var(--text-bright)]">
            {t('appName')}
          </h2>
          <p className="mt-2 text-center text-sm text-[var(--text-muted)]">
            {locale === 'ar' ? 'تسجيل الدخول إلى لوحة التحكم' : 'Sign in to access your dashboard'}
          </p>
        </div>

        {error && (
          <div className="p-4 rounded-xl bg-red-500/10 border border-red-500/20 flex items-center gap-3 text-red-400 text-sm animate-pulse text-start">
            <AlertIcon size={18} className="flex-shrink-0" />
            <span>{error}</span>
          </div>
        )}

        <form className="mt-8 space-y-6" onSubmit={handleLogin}>
          <div className="space-y-4">
            <div>
              <label htmlFor="username-input" className="block text-xs font-semibold text-[var(--text-muted)] mb-1.5 text-start uppercase tracking-wider">
                {locale === 'ar' ? 'اسم المستخدم' : 'Username'}
              </label>
              <div className="relative">
                <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-[var(--text-muted)]">
                  <UserIcon size={18} />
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
                  className="appearance-none rounded-xl relative block w-full pl-11 pr-4 py-2.5 border border-[var(--border-base)] bg-[var(--bg-base)] placeholder-[var(--text-muted)] text-[var(--text-base)] focus:outline-none focus:ring-2 focus:ring-[var(--color-primary)] focus:border-transparent text-sm transition-all shadow-sm"
                  placeholder={locale === 'ar' ? 'أدخل اسم المستخدم (مثال: admin)' : 'Enter username (e.g. admin)'}
                />
              </div>
            </div>

            <div>
              <label htmlFor="password-input" className="block text-xs font-semibold text-[var(--text-muted)] mb-1.5 text-start uppercase tracking-wider">
                {locale === 'ar' ? 'كلمة المرور' : 'Password'}
              </label>
              <div className="relative">
                <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-[var(--text-muted)]">
                  <LockIcon size={18} />
                </div>
                <input
                  id="password-input"
                  name="password"
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  onKeyDown={handleKeyDown}
                  className="appearance-none rounded-xl relative block w-full pl-11 pr-4 py-2.5 border border-[var(--border-base)] bg-[var(--bg-base)] placeholder-[var(--text-muted)] text-[var(--text-base)] focus:outline-none focus:ring-2 focus:ring-[var(--color-primary)] focus:border-transparent text-sm transition-all shadow-sm"
                  placeholder={locale === 'ar' ? 'أدخل كلمة المرور (مثال: admin123)' : 'Enter password (e.g. admin123)'}
                />
              </div>
            </div>
          </div>

          <div>
            <button
              type="submit"
              disabled={loading}
              className="group relative w-full flex justify-center items-center gap-2 py-3 px-4 border border-transparent text-sm font-semibold rounded-xl text-[var(--bg-base)] bg-[var(--color-primary)] hover:bg-[var(--color-primary-hover)] focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-[var(--color-primary)] transition-all cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed shadow-lg shadow-[var(--color-primary)]/10"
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

        <div className="pt-4 border-t border-[var(--border-base)] text-center text-xs text-[var(--text-muted)]">
          <p className="font-medium">{locale === 'ar' ? 'نظام البركة للمحاسبة والمستودعات' : 'Al-Barakah Accounting & ERP System'}</p>
          <p className="mt-1 text-[var(--text-muted)] opacity-70">{locale === 'ar' ? 'للمساعدة تواصل مع مسؤول النظام' : 'Contact your system administrator for access'}</p>
        </div>
      </div>
    </div>
  );
}
