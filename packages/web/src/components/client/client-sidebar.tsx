'use client';
import { tr } from '@/lib/tr';
import { LanguageSwitch } from '@/stores/language-store';
import { isClientPageAvailable } from '@/lib/client-features';
import { BrandMark, BrandName } from '@/components/brand/brand-mark';
import { useState, useRef, useEffect } from 'react';
import { useNavigationStore } from '@/stores/navigation-store';
import { useAuthStore } from '@/stores/auth-store';
import { useThemeStore } from '@/stores/theme-store';
import { useTradingStore } from '@/stores/trading-store';

export const MOBILE_CLIENT_NAV_HEIGHT = 56;

const SEARCH_ITEMS = [
  { get label() { return tr('EUR/USD'); }, type: 'instrument', page: 'trade' as const },
  { get label() { return tr('GBP/USD'); }, type: 'instrument', page: 'trade' as const },
  { get label() { return tr('USD/JPY'); }, type: 'instrument', page: 'trade' as const },
  { get label() { return tr('XAU/USD (Gold)'); }, type: 'instrument', page: 'trade' as const },
  { get label() { return tr('BTC/USD'); }, type: 'instrument', page: 'trade' as const },
  { get label() { return tr('ETH/USD'); }, type: 'instrument', page: 'trade' as const },
  { get label() { return tr('Dashboard'); }, type: 'page', page: 'dashboard' as const },
  { get label() { return tr('Deposit Funds'); }, type: 'page', page: 'deposit' as const },
  { get label() { return tr('Withdraw Funds'); }, type: 'page', page: 'deposit' as const },
  { get label() { return tr('Trade History'); }, type: 'page', page: 'history' as const },
  { get label() { return tr('Profile Settings'); }, type: 'page', page: 'profile' as const },
];

const NAV_ITEMS = [
  {
    key: 'dashboard' as const, get label() { return tr('Dashboard'); },
    icon: <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M3 12l2-2m0 0l7-7 7 7M5 10v10a1 1 0 001 1h3m10-11l2 2m-2-2v10a1 1 0 01-1 1h-3m-6 0a1 1 0 001-1v-4a1 1 0 011-1h2a1 1 0 011 1v4a1 1 0 001 1m-6 0h6" /></svg>,
  },
  {
    key: 'trade' as const, get label() { return tr('Trade'); },
    icon: <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M13 7h8m0 0v8m0-8l-8 8-4-4-6 6" /></svg>,
  },
  {
    key: 'feed' as const, get label() { return tr('Social Feed'); },
    icon: <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M17 8h2a2 2 0 012 2v6a2 2 0 01-2 2h-2v4l-4-4H9a1.994 1.994 0 01-1.414-.586m0 0L11 14h4a2 2 0 002-2V6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2v4l.586-.586z" /></svg>,
  },
  {
    key: 'copy' as const, get label() { return tr('Copy Trading'); },
    icon: <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0zm6 3a2 2 0 11-4 0 2 2 0 014 0zM7 10a2 2 0 11-4 0 2 2 0 014 0z" /></svg>,
  },
  {
    key: 'deposit' as const, get label() { return tr('Funds'); },
    icon: <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M12 8c-1.657 0-3 .895-3 2s1.343 2 3 2 3 .895 3 2-1.343 2-3 2m0-8c1.11 0 2.08.402 2.599 1M12 8V7m0 1v8m0 0v1m0-1c-1.11 0-2.08-.402-2.599-1M21 12a9 9 0 11-18 0 9 9 0 0118 0z" /></svg>,
  },
  {
    key: 'alerts' as const, get label() { return tr('Price Alerts'); },
    icon: <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M15 17h5l-1.405-1.405A2.032 2.032 0 0118 14.158V11a6.002 6.002 0 00-4-5.659V5a2 2 0 10-4 0v.341C7.67 6.165 6 8.388 6 11v3.159c0 .538-.214 1.055-.595 1.436L4 17h5m6 0v1a3 3 0 11-6 0v-1m6 0H9" /></svg>,
  },
  {
    key: 'history' as const, get label() { return tr('History'); },
    icon: <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" /></svg>,
  },
  {
    key: 'profile' as const, get label() { return tr('Settings'); },
    icon: <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.066 2.573c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.573 1.066c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 00-1.066-2.573c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065z" /><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" /></svg>,
  },
];

// Mobile bottom nav: les 5 destinations essentielles pour le client.
const MOBILE_NAV_KEYS = ['dashboard', 'trade', 'deposit', 'history', 'profile'] as const;

export function ClientSidebar() {
  const { currentPage, setPage } = useNavigationStore();
  const { user, logout } = useAuthStore();
  const { theme, toggleTheme } = useThemeStore();
  const positionsCount = useTradingStore((s) => s.positions.length);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchOpen, setSearchOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const searchRef = useRef<HTMLDivElement>(null);
  const profileRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (searchRef.current && !searchRef.current.contains(e.target as Node)) {
        setSearchOpen(false);
      }
      if (profileRef.current && !profileRef.current.contains(e.target as Node)) {
        setProfileOpen(false);
      }
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, []);

  const searchResults = searchQuery.length > 0
    ? SEARCH_ITEMS.filter((item) => item.label.toLowerCase().includes(searchQuery.toLowerCase())).slice(0, 6)
    : [];

  const mobileItems = NAV_ITEMS.filter((item) => MOBILE_NAV_KEYS.includes(item.key as (typeof MOBILE_NAV_KEYS)[number]) && isClientPageAvailable(item.key));

  return (
    <>
      {/* ─────────── Desktop sidebar (≥ md) ─────────── */}
      <aside className="hidden md:flex w-[240px] surface-sidebar flex-col shrink-0 no-select border-r sidebar-border relative">
        {/* Design refresh pass 4 (30/12/2026): orange masthead rule matching
            the presentation page + editorial crumb above the brand name. */}
        <div className="absolute top-0 left-0 right-0 h-[2px] bg-orange-600" />
        <div className="h-20 flex items-center gap-3 px-5 pt-1">
          <BrandMark size="md" />
          <div className="min-w-0">
            <BrandName className="font-serif text-[17px] leading-none tracking-tight block truncate" />
            <div className="mt-1.5 text-[9px] uppercase tracking-[0.22em] text-orange-600">{tr('Trading Platform')}</div>
          </div>
        </div>

        {/* Universal Search */}
        <div className="px-4 pb-3 relative" ref={searchRef}>
          <div className="relative">
            <svg className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 sidebar-muted" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
            </svg>
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => { setSearchQuery(e.target.value); setSearchOpen(true); }}
              onFocus={() => setSearchOpen(true)}
              placeholder={tr('Search...')}
              className="w-full rounded-lg text-xs pl-9 pr-3 py-2 placeholder:opacity-40 focus:outline-none focus:ring-1 transition-all border"
              style={{
                backgroundColor: 'hsl(var(--surface-sidebar-hover))',
                borderColor: 'hsl(var(--surface-sidebar-border))',
                color: 'hsl(var(--surface-sidebar-fg))',
              }}
            />
          </div>
          {searchOpen && searchResults.length > 0 && (
            <div className="absolute left-4 right-4 mt-2 bg-card rounded-xl shadow-xl z-50 overflow-hidden p-1 text-foreground">
              {searchResults.map((item, idx) => (
                <button
                  key={idx}
                  onClick={() => {
                    setPage(item.page);
                    setSearchQuery('');
                    setSearchOpen(false);
                  }}
                  className="w-full flex items-center gap-2.5 px-3 py-2.5 text-xs rounded-lg hover:bg-secondary/50 transition-colors text-left"
                >
                  <span className={`text-[9px] px-2 py-0.5 rounded border uppercase tracking-[0.14em] font-medium ${
                    item.type === 'instrument' ? 'border-orange-600/40 text-orange-700 dark:text-orange-400' : 'border-border text-muted-foreground'
                  }`}>
                    {item.type === 'instrument' ? 'INSTR' : 'PAGE'}
                  </span>
                  <span className="font-medium">{item.label}</span>
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Navigation */}
        <nav className="flex-1 py-2 px-3 space-y-0.5 overflow-y-auto scrollbar-none">
          {NAV_ITEMS.filter((item) => isClientPageAvailable(item.key)).map((item) => (
            <button
              key={item.key}
              onClick={() => setPage(item.key)}
              className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-[13px] font-medium transition-all ${
                currentPage === item.key
                  ? 'sidebar-active'
                  : 'sidebar-muted sidebar-hover'
              }`}
            >
              <span className={currentPage === item.key ? '' : 'opacity-60'}>{item.icon}</span>
              {item.label}
              {currentPage === item.key && (
                <div className="ml-auto w-1.5 h-1.5 rounded-full" style={{ backgroundColor: 'hsl(var(--surface-sidebar-active))' }} />
              )}
            </button>
          ))}
        </nav>

        {/* Bottom section */}
        <div className="p-3 space-y-1 sidebar-border border-t">
          <div className="px-3 py-1.5"><LanguageSwitch /></div>
          <button
            onClick={toggleTheme}
            className="w-full flex items-center gap-3 px-3 py-2 rounded-lg text-xs sidebar-muted sidebar-hover transition-all"
          >
            {theme === 'dark' ? (
              <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M12 3v1m0 16v1m9-9h-1M4 12H3m15.364 6.364l-.707-.707M6.343 6.343l-.707-.707m12.728 0l-.707.707M6.343 17.657l-.707.707M16 12a4 4 0 11-8 0 4 4 0 018 0z" /></svg>
            ) : (
              <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M20.354 15.354A9 9 0 018.646 3.646 9.003 9.003 0 0012 21a9.003 9.003 0 008.354-5.646z" /></svg>
            )}
            {theme === 'dark' ? tr('Light Mode') : tr('Dark Mode')}
          </button>

          <div className="flex items-center gap-3 px-3 py-2.5 rounded-lg" style={{ backgroundColor: 'hsl(var(--surface-sidebar-hover))' }}>
            <div className="w-9 h-9 rounded-lg bg-stone-950 dark:bg-white flex items-center justify-center shrink-0">
              <span className="font-serif text-sm text-stone-50 dark:text-stone-950">{user?.name?.charAt(0)?.toUpperCase() || 'U'}</span>
            </div>
            <div className="flex-1 min-w-0">
              <div className="font-serif text-sm tracking-tight truncate">{user?.name || 'Trader'}</div>
              <div className="text-[10px] uppercase tracking-[0.14em] sidebar-muted truncate">{user?.email}</div>
            </div>
            <div className="w-1.5 h-1.5 rounded-full bg-emerald-500 shadow-sm shadow-emerald-500/50" />
          </div>

          <button
            onClick={logout}
            className="w-full flex items-center justify-center gap-2 px-3 py-2 rounded-full border border-border text-[10px] uppercase tracking-[0.14em] sidebar-muted hover:text-rose-600 hover:border-rose-600/40 transition-all"
          >
            <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M17 16l4-4m0 0l-4-4m4 4H7m6 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h4a3 3 0 013 3v1" /></svg>
            {tr('Sign Out')}
          </button>
        </div>
      </aside>

      {/* ─────────── Mobile profile button (top-left) ─────────── */}
      <div ref={profileRef} className="md:hidden fixed top-3 left-3 z-40">
        <button
          onClick={() => setProfileOpen((v) => !v)}
          aria-label={tr('Profile')}
          className="w-10 h-10 rounded-full bg-card border border-border flex items-center justify-center shadow-sm hover:bg-secondary/40 transition-colors"
        >
          <span className="text-[13px] font-bold text-orange-600">{user?.name?.charAt(0)?.toUpperCase() || 'U'}</span>
        </button>
        {profileOpen && (
          <div className="absolute top-12 left-0 w-64 rounded-md border border-border bg-card shadow-xl p-3 space-y-3">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-full bg-gradient-to-br from-orange-400/30 to-orange-600/30 flex items-center justify-center ring-1 ring-orange-500/20 shrink-0">
                <span className="text-sm font-bold text-orange-600">{user?.name?.charAt(0)?.toUpperCase() || 'U'}</span>
              </div>
              <div className="min-w-0 flex-1">
                <div className="font-serif text-base leading-none tracking-tight text-foreground truncate">{user?.name || 'Trader'}</div>
                <div className="mt-1 text-[10px] font-bold uppercase tracking-[0.18em] text-foreground/70 truncate">{user?.email}</div>
              </div>
            </div>
            <div className="border-t border-border/60 pt-3">
              <LanguageSwitch />
            </div>
            <button
              onClick={() => { setProfileOpen(false); logout(); }}
              className="w-full rounded-full bg-red-500/10 text-red-500 hover:bg-red-500/20 py-2 text-[10px] font-bold uppercase tracking-[0.2em] transition-colors"
            >
              {tr('Sign Out')}
            </button>
          </div>
        )}
      </div>

      {/* ─────────── Mobile theme toggle (top-right) ─────────── */}
      <button
        onClick={toggleTheme}
        aria-label={theme === 'dark' ? tr('Light Mode') : tr('Dark Mode')}
        className="md:hidden fixed top-3 right-3 z-40 w-10 h-10 rounded-full bg-card border border-border flex items-center justify-center shadow-sm hover:bg-secondary/40 transition-colors text-foreground/75"
      >
        {theme === 'dark' ? (
          <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.75} d="M12 3v1m0 16v1m9-9h-1M4 12H3m15.364 6.364l-.707-.707M6.343 6.343l-.707-.707m12.728 0l-.707.707M6.343 17.657l-.707.707M16 12a4 4 0 11-8 0 4 4 0 018 0z" /></svg>
        ) : (
          <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.75} d="M20.354 15.354A9 9 0 018.646 3.646 9.003 9.003 0 0012 21a9.003 9.003 0 008.354-5.646z" /></svg>
        )}
      </button>

      {/* ─────────── Mobile bottom nav (fixed) ─────────── */}
      <nav
        className="md:hidden fixed inset-x-0 bottom-0 z-40 surface-sidebar sidebar-border border-t flex items-stretch justify-around px-1 no-select"
        style={{ height: MOBILE_CLIENT_NAV_HEIGHT, paddingBottom: 'env(safe-area-inset-bottom)' }}
      >
        {mobileItems.map((item) => {
          const active = currentPage === item.key;
          const showBadge = item.key === 'trade' && positionsCount > 0;
          return (
            <button
              key={item.key}
              onClick={() => setPage(item.key)}
              className={`relative flex-1 flex flex-col items-center justify-center gap-1 py-1 rounded-md transition-colors ${
                active ? 'text-orange-500' : 'sidebar-muted sidebar-hover'
              }`}
              aria-label={item.label}
            >
              {active && (
                <span className="absolute inset-x-3 top-0.5 h-[2px] rounded-full bg-orange-500" />
              )}
              <span className="relative">
                {item.icon}
                {showBadge && (
                  <span className="absolute -top-1.5 -right-2 min-w-[16px] h-[16px] px-1 flex items-center justify-center rounded-full bg-orange-500 text-[9px] font-bold text-white leading-none tabular-nums">
                    {positionsCount}
                  </span>
                )}
              </span>
              <span className="text-[10px] leading-none font-bold uppercase tracking-[0.12em]">{item.label}</span>
            </button>
          );
        })}
      </nav>
    </>
  );
}
