'use client';
import { tr } from '@/lib/tr';
import { useLanguageStore } from '@/stores/language-store';
import { isClientPageAvailable } from '@/lib/client-features';
import { BrandMark } from '@/components/brand/brand-mark';
import { useAuthStore } from '@/stores/auth-store';
import { useNavigationStore } from '@/stores/navigation-store';
import { useThemeStore } from '@/stores/theme-store';
import { useTradingStore } from '@/stores/trading-store';

/**
 * Terminal navigation rail (17 Dec 2026): icons with a short label, so the
 * chart gets the width. Language, theme and sign-out sit at the bottom.
 *
 * Mobile (24 Dec 2026): the rail hides below `md:` and a fixed bottom tab bar
 * replaces it with 5 icon-only destinations. Content scrolls under it.
 */
export const MOBILE_BOTTOM_NAV_HEIGHT = 56;

const RAIL_ITEMS = [
  { key: 'trade', get label() { return tr('Trade'); }, icon: 'trending', page: 'trade' as const },
  { key: 'dashboard', get label() { return tr('Portfolio'); }, icon: 'briefcase', page: 'dashboard' as const },
  { key: 'deposit', get label() { return tr('Funds'); }, icon: 'wallet', page: 'deposit' as const },
  { key: 'history', get label() { return tr('History'); }, icon: 'clock', page: 'history' as const },
  { key: 'profile', get label() { return tr('Settings'); }, icon: 'settings', page: 'profile' as const },
  { key: 'help', get label() { return tr('Help'); }, icon: 'help', page: 'help' as const },
] as const;

export function TradingSidebar() {
  const { user, logout } = useAuthStore();
  const { theme, toggleTheme } = useThemeStore();
  const setPage = useNavigationStore((s) => s.setPage);
  const currentPage = useNavigationStore((s) => s.currentPage);
  const lang = useLanguageStore((s) => s.lang);
  const setLang = useLanguageStore((s) => s.setLang);
  const positionsCount = useTradingStore((s) => s.positions.length);

  return (
    <>
    <nav className="relative w-[72px] surface-sidebar hidden md:flex flex-col items-center shrink-0 no-select sidebar-border border-r" aria-label={tr('Trading Platform')}>
      <span className="absolute inset-x-0 top-0 h-[2px] bg-orange-600" />
      <button onClick={() => setPage('dashboard')} className="mt-4 mb-2 rounded-md p-1 sidebar-hover transition-colors" title={tr('Portfolio')}>
        <BrandMark size="md" />
      </button>

      <div className="flex-1 w-full flex flex-col items-center gap-1 py-2 overflow-y-auto scrollbar-none">
        {RAIL_ITEMS.filter((item) => isClientPageAvailable(item.page)).map((item) => {
          const active = currentPage === item.page;
          const showBadge = item.page === 'trade' && positionsCount > 0;
          return (
            <button
              key={item.key}
              onClick={() => setPage(item.page)}
              aria-current={active ? 'page' : undefined}
              className={`relative w-[60px] flex flex-col items-center gap-1 rounded-xl py-2 transition-colors ${
                active ? 'bg-orange-600/15 text-orange-500 ring-1 ring-orange-600/30' : 'sidebar-muted sidebar-hover'
              }`}
            >
              {showBadge && (
                <span className="absolute top-1 right-2 min-w-[18px] h-[18px] px-1 flex items-center justify-center rounded-full bg-orange-600 text-[10px] font-bold text-white leading-none tabular-nums">
                  {positionsCount}
                </span>
              )}
              <SidebarIcon name={item.icon} />
              <span className="text-[10px] leading-none font-medium truncate max-w-[56px]">{item.label}</span>
            </button>
          );
        })}
      </div>

      <div className="w-full flex flex-col items-center gap-1 py-3 sidebar-border border-t">
        <button
          onClick={() => setLang(lang === 'fr' ? 'en' : 'fr')}
          className="w-10 h-8 rounded-lg text-[11px] font-semibold sidebar-muted sidebar-hover transition-colors"
          title={lang === 'fr' ? 'English' : 'Français'}
          aria-label={lang === 'fr' ? 'Switch to English' : 'Passer en français'}
        >
          {lang === 'fr' ? 'FR' : 'EN'}
        </button>
        <button onClick={toggleTheme} className="w-10 h-8 rounded-lg flex items-center justify-center sidebar-muted sidebar-hover transition-colors"
          title={theme === 'dark' ? tr('Light Mode') : tr('Dark Mode')} aria-label={theme === 'dark' ? tr('Light Mode') : tr('Dark Mode')}>
          <SidebarIcon name={theme === 'dark' ? 'sun' : 'moon'} />
        </button>
        <button onClick={logout} className="w-10 h-8 rounded-lg flex items-center justify-center text-red-400/80 hover:text-red-400 hover:bg-red-500/10 transition-colors"
          title={tr('Sign Out')} aria-label={tr('Sign Out')}>
          <SidebarIcon name="logout" />
        </button>
        <div className="mt-1 w-8 h-8 rounded-full bg-stone-950 text-stone-50 flex items-center justify-center font-serif text-sm" title={`${user?.name ?? ''} · ${user?.email ?? ''}`}>
          {user?.name?.charAt(0)?.toUpperCase() || 'U'}
        </div>
      </div>
    </nav>

    {/* Mobile bottom tab bar (below md) — matches the rail's active states and badge. */}
    <nav
      className="md:hidden fixed inset-x-0 bottom-0 z-40 surface-sidebar sidebar-border border-t flex items-stretch justify-around px-1 no-select"
      style={{ height: MOBILE_BOTTOM_NAV_HEIGHT, paddingBottom: 'env(safe-area-inset-bottom)' }}
      aria-label={tr('Trading Platform')}
    >
      {RAIL_ITEMS.filter((item) => isClientPageAvailable(item.page)).slice(0, 5).map((item) => {
        const active = currentPage === item.page;
        const showBadge = item.page === 'trade' && positionsCount > 0;
        return (
          <button
            key={item.key}
            onClick={() => setPage(item.page)}
            aria-current={active ? 'page' : undefined}
            aria-label={item.label}
            className={`relative flex-1 flex flex-col items-center justify-center gap-0.5 rounded-lg my-1 mx-0.5 transition-colors ${
              active ? 'bg-orange-600/15 text-orange-500 ring-1 ring-orange-600/30' : 'sidebar-muted sidebar-hover'
            }`}
          >
            {showBadge && (
              <span className="absolute top-1 right-1/2 translate-x-4 min-w-[16px] h-[16px] px-1 flex items-center justify-center rounded-full bg-orange-600 text-[9px] font-bold text-white leading-none tabular-nums">
                {positionsCount}
              </span>
            )}
            <SidebarIcon name={item.icon} />
            <span className="text-[10px] leading-none font-semibold">{item.label}</span>
          </button>
        );
      })}
    </nav>
    </>
  );
}

function SidebarIcon({ name }: { name: string }) {
  const cls = "w-5 h-5 shrink-0";
  switch (name) {
    case 'star':
      return <svg className={cls} fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M11.049 2.927c.3-.921 1.603-.921 1.902 0l1.519 4.674a1 1 0 00.95.69h4.915c.969 0 1.371 1.24.588 1.81l-3.976 2.888a1 1 0 00-.363 1.118l1.518 4.674c.3.922-.755 1.688-1.538 1.118l-3.976-2.888a1 1 0 00-1.176 0l-3.976 2.888c-.783.57-1.838-.197-1.538-1.118l1.518-4.674a1 1 0 00-.363-1.118l-3.976-2.888c-.784-.57-.38-1.81.588-1.81h4.914a1 1 0 00.951-.69l1.519-4.674z" /></svg>;
    case 'briefcase':
      return <svg className={cls} fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M20 7H4a2 2 0 00-2 2v10a2 2 0 002 2h16a2 2 0 002-2V9a2 2 0 00-2-2zM16 7V5a2 2 0 00-2-2h-4a2 2 0 00-2 2v2" /></svg>;
    case 'clock':
      return <svg className={cls} fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" /></svg>;
    case 'wallet':
      return <svg className={cls} fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M3 7a2 2 0 012-2h13a1 1 0 011 1v2M3 7v10a2 2 0 002 2h14a1 1 0 001-1v-3M3 7h16a1 1 0 011 1v3m0 4h-4a2 2 0 010-4h4m0 4v-4" /></svg>;
    case 'trending':
      return <svg className={cls} fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M13 7h8m0 0v8m0-8l-8 8-4-4-6 6" /></svg>;
    case 'users':
      return <svg className={cls} fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0zm6 3a2 2 0 11-4 0 2 2 0 014 0zM7 10a2 2 0 11-4 0 2 2 0 014 0z" /></svg>;
    case 'bell':
      return <svg className={cls} fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M15 17h5l-1.405-1.405A2.032 2.032 0 0118 14.158V11a6 6 0 00-4-5.659V5a2 2 0 10-4 0v.341C7.67 6.165 6 8.388 6 11v3.159c0 .538-.214 1.055-.595 1.436L4 17h5m6 0v1a3 3 0 11-6 0v-1m6 0H9" /></svg>;
    case 'rss':
      return <svg className={cls} fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M6 5c7.18 0 13 5.82 13 13M6 11a7 7 0 017 7m-6 0a1 1 0 11-2 0 1 1 0 012 0z" /></svg>;
    case 'settings':
      return <svg className={cls} fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.066 2.573c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.573 1.066c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 00-1.066-2.573c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065z" /><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" /></svg>;
    case 'help':
      return <svg className={cls} fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M8.228 9c.549-1.165 2.03-2 3.772-2 2.21 0 4 1.343 4 3 0 1.4-1.278 2.575-3.006 2.907-.542.104-.994.54-.994 1.093m0 3h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" /></svg>;
    case 'sun':
      return <svg className={cls} fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M12 3v1m0 16v1m9-9h-1M4 12H3m15.364 6.364l-.707-.707M6.343 6.343l-.707-.707m12.728 0l-.707.707M6.343 17.657l-.707.707M16 12a4 4 0 11-8 0 4 4 0 018 0z" /></svg>;
    case 'moon':
      return <svg className={cls} fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M20.354 15.354A9 9 0 018.646 3.646 9.003 9.003 0 0012 21a9.003 9.003 0 008.354-5.646z" /></svg>;
    case 'logout':
      return <svg className={cls} fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M17 16l4-4m0 0l-4-4m4 4H7m6 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h4a3 3 0 013 3v1" /></svg>;
    default:
      return <div className={cls} />;
  }
}
