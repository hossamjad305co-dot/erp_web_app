import type { Metadata } from 'next';
import './globals.css';
import { RtlProvider } from '@/components/rtl-provider';
import { ThemeProvider } from '@/components/theme-provider';
import { ToastProvider } from '@/components/toast-provider';

export const metadata: Metadata = {
  title: 'نظام البركة للمحاسبة والمستودعات - ERP System',
  description: 'Enterprise Accounting and Inventory ERP System for Al-Barakah Food Wholesale Company',
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="ar" dir="rtl" className="h-full" suppressHydrationWarning>
      <body className="h-full antialiased bg-[#0d1117] text-[#c9d1d9] overflow-x-hidden">
        <ThemeProvider>
          <RtlProvider>
            <ToastProvider>
              {children}
            </ToastProvider>
          </RtlProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
