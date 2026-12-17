import type { Metadata } from 'next';
import { Inter } from 'next/font/google';
import './globals.css';
import { ThemeInitializer } from '@/components/layout/theme-initializer';
import { BrandInitializer } from '@/components/brand/brand-initializer';

const inter = Inter({ subsets: ['latin'] });

export const metadata: Metadata = {
  // White-label: BrandInitializer replaces this with the broker's name.
  title: 'Trading Platform',
  description: 'Online trading platform',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className="dark" suppressHydrationWarning>
      <body className={inter.className}>
        <ThemeInitializer />
        <BrandInitializer />
        {children}
      </body>
    </html>
  );
}
