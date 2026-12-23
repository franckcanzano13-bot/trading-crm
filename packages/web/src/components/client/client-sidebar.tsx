'use client';
import { tr } from '@/lib/tr';
import { LanguageSwitch } from '@/stores/language-store';
import { isClientPageAvailable } from '@/lib/client-features';
import { BrandMark, BrandName } from '@/components/brand/brand-mark';
import { useState, useRef, useEffect } from 'react';
import { useNavigationStore } from '@/stores/navigation-store';
import { useAuthStore } from '@/stores/auth-store';
import { useThemeStore } from '@/stores/theme-store';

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
    icon: <svg className="w-[18px] h-[18px]" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.75} d="M3 12l2-2m0 0l7-7 7 7M5 10v10a1 1 0 001 1h3m10-11l2 2m-2-2v10a1 1 0 01-1 1h-3m-6 0a1 1 0 001-1v-4a1 1 0 011-1h2a1 1 0 011 1v4a1 1 0 001 1m-6 0h6" /></svg>,
  },
  {
    key: 'trade' as const, get label() { return tr('Trade'); },
    icon: <svg className="w-[18px] h-[18px]" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.75} d="M13 7h8m0 0v8m0-8l-8 8-4-4-6 6" /></svg>,
  },
  {
    key: 'feed' as const, get label() { return tr('Social Feed'); },
    icon: <svg className="w-[18px] h-[18px]" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.75} d="M17 8h2a2 2 0 012 2v6a2 2 0 01-2 2h-2v4l-4-4H9a1.994 1.994 0 01-1.414-.586m0 0L11 14h4a2 2 0 002-2V6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2v4l.586-.586z" /></svg>,
  },
  {
    key: 'copy' as const, get label() { return tr('Copy Trading'); },
    icon: <svg className="w-[18px] h-[18px]" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.75} d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0zm6 3a2 2 0 11-4 0 2 2 0 014 0zM7 10a2 2 0 11-4 0 2 2 0 014 0z" /></svg>,
  },
  {
    key: 'deposit' as const, get label() { return tr('Funds'); },
    icon: <svg className="w-[18px] h-[18px]" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.75} d="M12 8c-1.657 0-3 .895-3 2s1.343 2 3 2 3 .895 3 2-1.343 2-3 2m0-8c1.11 0 2.08.402 2.599 1M12 8V7m0 1v8m0 0v1m0-1c-1.11 0-2.08-.402-2.599-1M21 12a9 9 0 11-18 0 9 9 0 0118 0z" /></svg>,
  },
  {
    key: 'alerts' as const, get label() { return tr('Price Alerts'); },
    icon: <svg className="w-[18px] h-[18px]" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.75} d="M15 17h5l-1.405-1.405A2.032 2.032 0 0118 14.158V11a6.002 6.002 0 00-4-5.659V5a2 2 0 10-4 0v.341C7.67 6.165 6 8.388 6 11v3.159c0 .538-.214 1.055-.595 1.436L4 17h5m6 0v1a3 3 0 11-6 0v-1m6 0H9" /></svg>,
  },
  {
    key: 'history' as const, get label() { return tr('History'); },
    icon: <svg className="w-[18px] h-[18px]" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.75} d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" /></svg>,
  },
  {
    key: 'profile' as const, get label() { return tr('Settings'); },
    icon: <svg className="w-[18px] h-[18px]" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.75} d="M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.066 2.573c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.573 1.066c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 00-1.066-2.573c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065z" /><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.75} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" /></svg>,
  },
];

export function ClientSidebar() {
  const { currentPage, setPage } = useNavigationStore();
  const { user, logout } = useAuthStore();
  const { theme, toggleTheme } = useThemeStore();
  const [searchQuery, setSearchQuery] = useState('');
  const [searchOpen, setSearchOpen] = useState(false);
  const searchRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (searchRef.current && !searchRef.current.contains(e.target as Node)) setSearchOpen(false);
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, []);

  const available = NAV_ITEMS.filter((item) => isClientPageAvailable(item.key));
  const searchResults = searchQuery.length > 0
    ? SEARCH_ITEMS.filter((item) => item.label.toLowerCase().includes(searchQuery.toLowerCase())).slice(0, 6)
    : [];

  return (
    <aside className="w-[244px] surface-sidebar flex flex-col shrink-0 no-select border-r sidebar-border relative">
      {/* Logo */}
      <div className="h-16 flex items-center gap-3 px-5 relative">
        <div className="relative">
          <BrandMark size="md" />
          <div className="absolute -inset-1 rounded-xl blur-md opacity-40"
               style={{ background: 'hsl(var(--surface-sidebar-active) / 0.35)' }} />
        </div>
        <div className="min-w-0 relative">
          <BrandName className="text-[13px] font-bold leading-tight tracking-tight block truncate" />
          <div className="text-[10px] sidebar-muted leading-tight">{tr('Trading Platform')}</div>
        </div>
      </div>

      {/* Universal Search */}
      <div className="px-3 pb-3 relative" ref={searchRef}>
        <div className="relative group">
          <svg className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 sidebar-muted transition-colors group-focus-within:text-primary" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
          </svg>
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => { setSearchQuery(e.target.value); setSearchOpen(true); }}
            onFocus={() => setSearchOpen(true)}
            placeholder={tr('Search...')}
            className="w-full h-10 rounded-xl text-[13px] pl-9 pr-10 placeholder:opacity-45 focus:outline-none focus:ring-4 focus:ring-primary/10 focus:border-primary/40 transition-all border"
            style={{
              backgroundColor: 'hsl(var(--surface-sidebar-hover))',
              borderColor: 'hsl(var(--surface-sidebar-border))',
              color: 'hsl(var(--surface-sidebar-fg))',
            }}
          />
          <kbd className="hidden lg:flex absolute right-2.5 top-1/2 -translate-y-1/2 items-center h-5 px-1.5 rounded-md text-[10px] font-mono border sidebar-border sidebar-muted"
               style={{ backgroundColor: 'hsl(var(--surface-sidebar-hover))' }}>⌘K</kbd>
        </div>
        {searchOpen && searchResults.length > 0 && (
          <div className="absolute left-3 right-3 mt-2 bg-card rounded-2xl shadow-2xl z-50 overflow-hidden p-1.5 text-foreground border border-border animate-in fade-in slide-in-from-top-2">
            {searchResults.map((item, idx) => (
              <button
                key={idx}
                onClick={() => { setPage(item.page); setSearchQuery(''); setSearchOpen(false); }}
                className="w-full flex items-center gap-2.5 px-2.5 py-2 text-xs rounded-lg hover:bg-secondary/60 transition-colors text-left"
              >
                <span className={`text-[9px] px-2 py-0.5 rounded-full font-semibold tracking-wider ${
                  item.type === 'instrument' ? 'bg-primary/10 text-primary border border-primary/20' : 'bg-secondary text-muted-foreground border border-border'
                }`}>
                  {item.type === 'instrument' ? 'INSTR' : 'PAGE'}
                </span>
                <span className="font-medium">{item.label}</span>
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Section label */}
      <div className="px-5 pt-1 pb-1.5 text-[10px] uppercase tracking-[0.12em] font-semibold sidebar-muted">
        {tr('Menu')}
      </div>

      {/* Navigation */}
      <nav className="flex-1 px-3 space-y-0.5 overflow-y-auto scrollbar-none">
        {available.map((item) => {
          const active = currentPage === item.key;
          return (
            <button
              key={item.key}
              onClick={() => setPage(item.key)}
              className={`group relative w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-[13px] font-medium transition-all duration-200 ${
                active ? 'sidebar-active' : 'sidebar-muted sidebar-hover'
              }`}
            >
              <span className={active ? '' : 'opacity-70 group-hover:opacity-100 transition-opacity'}>{item.icon}</span>
              <span className="truncate">{item.label}</span>
              {active && (
                <span className="ml-auto w-1.5 h-1.5 rounded-full"
                      style={{
                        backgroundColor: 'hsl(var(--surface-sidebar-active))',
                        boxShadow: '0 0 12px hsl(var(--surface-sidebar-active) / 0.9)',
                      }} />
              )}
            </button>
          );
        })}
      </nav>

      {/* Bottom section */}
      <div className="p-3 space-y-2 sidebar-border border-t">
        {/* Theme + language */}
        <div className="flex items-center gap-2">
          <button
            onClick={toggleTheme}
            className="flex-1 flex items-center justify-center gap-2 h-9 rounded-xl text-[11px] font-medium sidebar-muted sidebar-hover transition-all"
          >
            {theme === 'dark' ? (
              <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.75} d="M12 3v1m0 16v1m9-9h-1M4 12H3m15.364 6.364l-.707-.707M6.343 6.343l-.707-.707m12.728 0l-.707.707M6.343 17.657l-.707.707M16 12a4 4 0 11-8 0 4 4 0 018 0z" /></svg>
            ) : (
              <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.75} d="M20.354 15.354A9 9 0 018.646 3.646 9.003 9.003 0 0012 21a9.003 9.003 0 008.354-5.646z" /></svg>
            )}
            {theme === 'dark' ? tr('Light') : tr('Dark')}
          </button>
          <LanguageSwitch className="h-9 shrink-0" />
        </div>

        {/* User card */}
        <div className="relative overflow-hidden rounded-2xl p-3 border sidebar-border"
             style={{ backgroundColor: 'hsl(var(--surface-sidebar-hover))' }}>
          <div
            className="absolute -top-8 -right-8 w-24 h-24 rounded-full blur-2xl opacity-20"
            style={{ background: 'hsl(var(--surface-sidebar-active))' }}
          />
          <div className="relative flex items-center gap-3">
            <div className="relative shrink-0">
              <div className="w-9 h-9 rounded-xl flex items-center justify-center text-[13px] font-bold text-white gradient-primary shadow-[0_4px_12px_hsl(var(--primary)/0.30)]">
                {user?.name?.charAt(0)?.toUpperCase() || 'U'}
              </div>
              <span className="absolute -bottom-0.5 -right-0.5 w-3 h-3 rounded-full bg-emerald-500 border-2"
                    style={{ borderColor: 'hsl(var(--surface-sidebar-hover))' }} />
            </div>
            <div className="flex-1 min-w-0">
              <div className="text-[13px] font-semibold truncate">{user?.name || 'Trader'}</div>
              <div className="text-[10px] sidebar-muted truncate">{user?.email}</div>
            </div>
            <button
              onClick={logout}
              title={tr('Sign Out')}
              className="shrink-0 w-8 h-8 rounded-lg flex items-center justify-center sidebar-muted hover:text-destructive hover:bg-destructive/10 transition-all"
            >
              <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.75} d="M17 16l4-4m0 0l-4-4m4 4H7m6 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h4a3 3 0 013 3v1" /></svg>
            </button>
          </div>
        </div>
      </div>
    </aside>
  );
}
