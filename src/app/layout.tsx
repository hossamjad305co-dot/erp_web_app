import type { Metadata } from 'next';
import './globals.css';
import { RtlProvider } from '@/components/rtl-provider';
import { ThemeProvider } from '@/components/theme-provider';
import { LoadingProvider } from '@/components/loading-provider';

export const metadata: Metadata = {
  title: 'نظام البركة للمحاسبة والمستودعات - ERP System',
  description: 'نظام محاسبي وإدارة مستودعات متكامل - Al-Barakah ERP',
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="ar" dir="rtl" className="h-full">
      <body className="h-full antialiased bg-[var(--bg-base)] text-[var(--text-base)] overflow-x-hidden">
        <ThemeProvider>
          <RtlProvider>
            <LoadingProvider>
              {children}
            </LoadingProvider>
          </RtlProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
