import type { Metadata } from 'next';
import { Inter, Instrument_Serif } from 'next/font/google';
import './globals.css';
import { ThemeInitializer } from '@/components/layout/theme-initializer';
import { BrandInitializer } from '@/components/brand/brand-initializer';

const inter = Inter({ subsets: ['latin'], variable: '--font-sans' });
// Design refresh (30/12/2026): Instrument Serif is the brand display face
// used on the presentation page ("L'infrastructure des courtiers modernes").
// Exposing it as --font-serif makes every `font-serif` utility in admin +
// CRM render in the brand face instead of Georgia.
const instrumentSerif = Instrument_Serif({
  subsets: ['latin'],
  weight: ['400'],
  style: ['normal', 'italic'],
  variable: '--font-serif',
  display: 'swap',
});

export const metadata: Metadata = {
  // White-label: BrandInitializer replaces this with the broker's name.
  title: 'Trading Platform',
  description: 'Online trading platform',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`dark ${inter.variable} ${instrumentSerif.variable}`} suppressHydrationWarning>
      <body className={inter.className}>
        <ThemeInitializer />
        <BrandInitializer />
        {children}
      </body>
    </html>
  );
}
