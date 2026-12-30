import type { Metadata, Viewport } from 'next';
import { getLook } from '@/lib/look';
import './globals.css';

export const metadata: Metadata = {
  title: 'Case Diary',
  description: 'Cases, payments received and what is still pending.',
  robots: { index: false, follow: false },
  appleWebApp: { capable: true, title: 'Case Diary', statusBarStyle: 'black-translucent' },
  other: { 'apple-mobile-web-app-capable': 'yes' },
  formatDetection: { telephone: false, date: false, address: false, email: false },
  icons: { icon: '/icon-192.png', apple: '/apple-touch-icon.png' },
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
  themeColor: '#6b1326',
  colorScheme: 'light dark',
};

export default async function Layout({ children }: { children: React.ReactNode }) {
  const { lang, theme } = await getLook();
  return (
    <html lang={lang === 'hi' ? 'hi' : 'en-IN'} data-theme={theme || undefined} suppressHydrationWarning>
      <body>{children}</body>
    </html>
  );
}
