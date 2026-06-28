'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import { useTranslation } from '@/components/rtl-provider';
import { Lock, User, Globe, AlertTriangle } from 'lucide-react';

export default function LoginPage() {
  const router = useRouter();
  const { locale, setLocale, t } = useTranslation();
  
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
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

  const toggleLanguage = () => {
    setLocale(locale === 'ar' ? 'en' : 'ar');
  };

  return (
    <div className="min-h-full flex items-center justify-center bg-[#0d1117] py-12 px-4 sm:px-6 lg:px-8 relative">
      {/* Floating Language Selector */}
      <button
        onClick={toggleLanguage}
        className="absolute top-6 right-6 flex items-center gap-2 px-3 py-1.5 rounded-lg border border-[#30363d] bg-[#161b22] hover:bg-[#21262d] text-sm text-[#8b949e] transition-all cursor-pointer"
      >
        <Globe size={16} />
        <span>{locale === 'ar' ? 'English' : 'عربي'}</span>
      </button>

      <div className="max-w-md w-full space-y-8 bg-[#161b22] border border-[#30363d] p-8 rounded-xl shadow-2xl backdrop-blur-md">
        <div>
          {/* ERP Logo / Header */}
          <div className="mx-auto h-12 w-12 rounded-full bg-teal-500/10 flex items-center justify-center border border-teal-500/20 text-teal-400">
            <Lock size={24} />
          </div>
          <h2 className="mt-6 text-center text-3xl font-bold tracking-tight text-[#f0f6fc]">
            {t('appName')}
          </h2>
          <p className="mt-2 text-center text-sm text-[#8b949e]">
            {locale === 'ar' ? 'تسجيل الدخول إلى لوحة التحكم' : 'Sign in to access your dashboard'}
          </p>
        </div>

        {error && (
          <div className="p-4 rounded-lg bg-red-500/10 border border-red-500/20 flex items-center gap-3 text-red-400 text-sm animate-pulse">
            <AlertTriangle size={18} className="flex-shrink-0" />
            <span>{error}</span>
          </div>
        )}

        <form className="mt-8 space-y-6" onSubmit={handleLogin}>
          <div className="rounded-md shadow-sm space-y-4">
            <div>
              <label htmlFor="username-input" className="block text-sm font-medium text-[#8b949e] mb-1 text-start">
                {locale === 'ar' ? 'اسم المستخدم' : 'Username'}
              </label>
              <div className="relative">
                <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-[#8b949e]">
                  <User size={18} />
                </div>
                <input
                  id="username-input"
                  name="username"
                  type="text"
                  required
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  className="appearance-none rounded-lg relative block w-full pl-10 pr-3 py-2 border border-[#30363d] bg-[#0d1117] placeholder-[#484f58] text-[#f0f6fc] focus:outline-none focus:ring-2 focus:ring-teal-500 focus:border-transparent text-sm transition-all"
                  placeholder={locale === 'ar' ? 'أدخل اسم المستخدم (مثال: admin)' : 'Enter username (e.g. admin)'}
                />
              </div>
            </div>

            <div>
              <label htmlFor="password-input" className="block text-sm font-medium text-[#8b949e] mb-1 text-start">
                {locale === 'ar' ? 'كلمة المرور' : 'Password'}
              </label>
              <div className="relative">
                <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-[#8b949e]">
                  <Lock size={18} />
                </div>
                <input
                  id="password-input"
                  name="password"
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="appearance-none rounded-lg relative block w-full pl-10 pr-3 py-2 border border-[#30363d] bg-[#0d1117] placeholder-[#484f58] text-[#f0f6fc] focus:outline-none focus:ring-2 focus:ring-teal-500 focus:border-transparent text-sm transition-all"
                  placeholder={locale === 'ar' ? 'أدخل كلمة المرور (مثال: admin123)' : 'Enter password (e.g. admin123)'}
                />
              </div>
            </div>
          </div>

          <div>
            <button
              type="submit"
              disabled={loading}
              className="group relative w-full flex justify-center py-2.5 px-4 border border-transparent text-sm font-medium rounded-lg text-[#0d1117] bg-teal-400 hover:bg-teal-300 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-teal-500 transition-all font-semibold cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {loading ? t('loading') : (locale === 'ar' ? 'تسجيل الدخول' : 'Sign In')}
            </button>
          </div>
        </form>

        <div className="pt-4 border-t border-[#30363d] text-center text-xs text-[#8b949e]">
          <p>{locale === 'ar' ? 'نظام البركة للمحاسبة والمستودعات' : 'Al-Barakah Accounting & ERP System'}</p>
          <p className="mt-1 text-[#484f58]">{locale === 'ar' ? 'للمساعدة تواصل مع مسؤول النظام' : 'Contact your system administrator for access'}</p>
        </div>
      </div>
    </div>
  );
}
