import type { Metadata } from 'next';
import './globals.css';
import { RtlProvider } from '@/components/rtl-provider';
import { ThemeProvider } from '@/components/theme-provider';
import { LoadingProvider } from '@/components/loading-provider';

export const metadata: Metadata = {
  metadataBase: new URL('https://erp-web-app-8jyb.vercel.app'),
  title: 'نظام البركة السحابي للمحاسبة والمستودعات | Al-Baraka Cloud ERP (IFRS)',
  description:
    'نظام ERP سحابي ومحاسبي متكامل: قيد مزدوج متوازن، شجرة حسابات هرمية، جرد مستمر للمستودعات، فواتير وتقارير مالية آلية وفق معايير IFRS.',
  alternates: {
    canonical: '/',
  },
  robots: {
    index: true,
    follow: true,
  },
  openGraph: {
    type: 'website',
    siteName: 'Al-Baraka Cloud ERP — نظام البركة للمحاسبة',
    locale: 'ar_PS',
    alternateLocale: ['en_US'],
    url: 'https://erp-web-app-8jyb.vercel.app',
    title: 'نظام البركة السحابي للمحاسبة والمستودعات | Al-Baraka Cloud ERP (IFRS)',
    description:
      'نظام البركة السحابي للـ ERP والمحاسبة: محرك قيد مزدوج متوازن، شجرة حسابات هرمية، جرد مستمر للمستودعات، فواتير وتقارير مالية آلية وفق معايير IFRS.',
    images: [
      {
        url: '/og-image.jpg',
        width: 1200,
        height: 630,
        type: 'image/jpeg',
        alt: 'نظام البركة السحابي للمحاسبة والمستودعات — Al-Baraka Cloud ERP',
      },
    ],
  },
  twitter: {
    card: 'summary_large_image',
    title: 'نظام البركة السحابي للمحاسبة والمستودعات | Al-Baraka Cloud ERP (IFRS)',
    description:
      'نظام البركة السحابي للـ ERP والمحاسبة: محرك قيد مزدوج متوازن، شجرة حسابات هرمية، جرد مستمر للمستودعات، فواتير وتقارير مالية آلية وفق معايير IFRS.',
    images: ['/og-image.jpg'],
  },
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
