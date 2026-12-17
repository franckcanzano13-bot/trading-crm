'use client';
/**
 * Client-space language (17 Dec 2026): English or French, saved in the
 * browser. Without a saved choice the browser language decides (French for
 * fr-*), see useClientLanguage().
 */
import { useEffect } from 'react';
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { setUiLang } from '@/lib/tr';

export type UiLang = 'en' | 'fr';

interface LanguageState {
  lang: UiLang;
  chosen: boolean;
  setLang: (lang: UiLang) => void;
}

export const useLanguageStore = create<LanguageState>()(
  persist(
    (set) => ({
      lang: 'en',
      chosen: false,
      setLang: (lang) => set({ lang, chosen: true }),
    }),
    { name: 'tradexlabel-lang' },
  ),
);

/**
 * Call at the top of a client-space page: applies the language to tr() for
 * this render and, on first visit, follows the browser language.
 */
export function useClientLanguage(): UiLang {
  const lang = useLanguageStore((s) => s.lang);
  setUiLang(lang);
  useEffect(() => {
    const { chosen } = useLanguageStore.getState();
    if (!chosen && navigator.language?.toLowerCase().startsWith('fr')) {
      useLanguageStore.setState({ lang: 'fr' });
    }
  }, []);
  useEffect(() => {
    document.documentElement.lang = lang;
  }, [lang]);
  return lang;
}

/** EN / FR switch for the client space. */
export function LanguageSwitch({ className = '' }: { className?: string }) {
  const lang = useLanguageStore((s) => s.lang);
  const setLang = useLanguageStore((s) => s.setLang);
  return (
    <div className={`inline-flex rounded-lg border border-border overflow-hidden text-[11px] font-semibold ${className}`} role="group" aria-label="Language">
      {(['en', 'fr'] as const).map((l) => (
        <button key={l} type="button" onClick={() => setLang(l)} aria-pressed={lang === l}
          className={`px-2.5 py-1 ${lang === l ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:text-foreground'}`}>
          {l.toUpperCase()}
        </button>
      ))}
    </div>
  );
}
