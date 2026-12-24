'use client';
/**
 * Bottom tab bar for phones (17 Dec 2026), in place of the sidebar below
 * 768 px. Hidden from md up.
 */
import { tr } from '@/lib/tr';
import { useNavigationStore } from '@/stores/navigation-store';

const TABS = [
  { page: 'dashboard' as const, get label() { return tr('Home'); }, d: 'M3 12l2-2m0 0l7-7 7 7M5 10v10a1 1 0 001 1h3m10-11l2 2m-2-2v10a1 1 0 01-1 1h-3m-6 0a1 1 0 001-1v-4a1 1 0 011-1h2a1 1 0 011 1v4a1 1 0 001 1m-6 0h6' },
  { page: 'trade' as const, get label() { return tr('Trade'); }, d: 'M13 7h8m0 0v8m0-8l-8 8-4-4-6 6' },
  { page: 'deposit' as const, get label() { return tr('Funds'); }, d: 'M3 7a2 2 0 012-2h13a1 1 0 011 1v2M3 7v10a2 2 0 002 2h14a1 1 0 001-1v-3M3 7h16a1 1 0 011 1v3m0 4h-4a2 2 0 010-4h4m0 4v-4' },
  { page: 'history' as const, get label() { return tr('History'); }, d: 'M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z' },
  { page: 'profile' as const, get label() { return tr('Profile'); }, d: 'M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z' },
];

export function MobileTabBar() {
  const currentPage = useNavigationStore((s) => s.currentPage);
  const setPage = useNavigationStore((s) => s.setPage);
  return (
    <nav className="md:hidden fixed bottom-0 inset-x-0 z-40 surface-sidebar border-t sidebar-border pb-[env(safe-area-inset-bottom)]" aria-label={tr('Menu')}>
      <div className="grid grid-cols-5 h-16">
        {TABS.map((t) => {
          const active = currentPage === t.page || (t.page === 'profile' && currentPage === 'help');
          return (
            <button key={t.page} onClick={() => setPage(t.page)} aria-current={active ? 'page' : undefined}
              className={`flex flex-col items-center justify-center gap-1 text-[11px] font-medium ${active ? 'text-primary' : 'sidebar-muted'}`}>
              <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" aria-hidden="true">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.6} d={t.d} />
              </svg>
              {t.label}
            </button>
          );
        })}
      </div>
    </nav>
  );
}
