'use client';
import { tr } from '@/lib/tr';
import { LANGUAGES, type Lang } from '@/lib/i18n';
import { Icon } from './helpers';
import { BrandMark, BrandName } from '@/components/brand/brand-mark';

const ROLE_LABELS: Record<string, { label: string; color: string }> = {
  admin: { get label() { return tr('Admin'); }, color: 'bg-amber-500/15 text-amber-400' },
  seller: { get label() { return tr('Seller'); }, color: 'bg-orange-500/15 text-orange-400' },
  retention: { get label() { return tr('Retention'); }, color: 'bg-orange-500/15 text-orange-400' },
};

const ALL_NAV_ITEMS = [
  { key: 'dashboard', labelKey: 'nav.dashboard', icon: 'M3 12l2-2m0 0l7-7 7 7M5 10v10a1 1 0 001 1h3m10-11l2 2m-2-2v10a1 1 0 01-1 1h-3m-6 0a1 1 0 001-1v-4a1 1 0 011-1h2a1 1 0 011 1v4a1 1 0 001 1m-6 0h6', roles: ['admin', 'seller', 'retention'] },
  { key: 'pipeline', labelKey: 'nav.pipeline', icon: 'M9 17V7m0 10a2 2 0 01-2 2H5a2 2 0 01-2-2V7a2 2 0 012-2h2a2 2 0 012 2m0 10a2 2 0 002 2h2a2 2 0 002-2M9 7a2 2 0 012-2h2a2 2 0 012 2m0 10V7', roles: ['admin', 'seller'] },
  { key: 'leads', labelKey: 'nav.leads', icon: 'M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0z', roles: ['admin', 'seller'] },
  { key: 'tasks', labelKey: 'nav.tasks', icon: 'M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2m-6 9l2 2 4-4', roles: ['admin', 'seller', 'retention'] },
  { key: 'retention', labelKey: 'nav.retention', icon: 'M12 8c-1.657 0-3 .895-3 2s1.343 2 3 2 3 .895 3 2-1.343 2-3 2m0-8c1.11 0 2.08.402 2.599 1M12 8V7m0 1v8m0 0v1m0-1c-1.11 0-2.08-.402-2.599-1M21 12a9 9 0 11-18 0 9 9 0 0118 0z', roles: ['admin', 'retention'] },
  { key: 'emails', labelKey: 'nav.emails', icon: 'M3 8l7.89 5.26a2 2 0 002.22 0L21 8M5 19h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z', roles: ['admin', 'seller', 'retention'] },
  { key: 'affiliates', labelKey: 'nav.affiliates', icon: 'M13.828 10.172a4 4 0 00-5.656 0l-4 4a4 4 0 105.656 5.656l1.102-1.101m-.758-4.899a4 4 0 005.656 0l4-4a4 4 0 00-5.656-5.656l-1.1 1.1', roles: ['admin'] },
  { key: 'reports', labelKey: 'nav.reports', icon: 'M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z', roles: ['admin'] },
];

/**
 * The CRM pages an account may open, in menu order.
 *
 * 30 Dec 2026 — `retention` is the dealing-desk surface (single/bulk trades,
 * programs, audit, settings — all on `/api/v1/dealer/*` which the server
 * gates with `requireDealerMode`). It only shows when the active brand's
 * `execution_mode` is B_BOOK_DEALER; regulated (A_BOOK) or plain B_BOOK
 * brands never see it, since the server would refuse every click.
 */
export function crmPagesFor(role: string, permissions: string[] | null, executionMode?: string) {
  const isDealer = executionMode === 'B_BOOK_DEALER';
  return ALL_NAV_ITEMS.filter((n) => {
    if (n.key === 'retention' && !isDealer) return false;
    if (role === 'admin') return true;
    // 21 Dec 2026: the retention desk follows crm.retention like any other page.
    return !!permissions?.includes(`crm.${n.key}`);
  });
}

export function Sidebar({
  admin, userRole, permissions, tab, setTab, department, setDepartment,
  mobileMenu, setMobileMenu, theme, toggleTheme,
  lang, changeLang, T, onLogout,
}: {
  admin: any;
  userRole: string;
  /** Pages granted by the broker admin (crm.<page>); null while loading. */
  permissions: string[] | null;
  tab: string;
  setTab: (t: any) => void;
  department: 'ALL' | 'SELLER' | 'RETENTION';
  setDepartment: (d: 'ALL' | 'SELLER' | 'RETENTION') => void;
  mobileMenu: boolean;
  setMobileMenu: (b: boolean) => void;
  theme: string;
  toggleTheme: () => void;
  lang: Lang;
  changeLang: (l: Lang) => void;
  T: (key: string) => string;
  onLogout: () => void;
}) {
  // Pages follow the permissions the admin granted (21 Dec 2026: the retention
  // desk is grantable too, via crm.retention).
  const navItems = crmPagesFor(userRole, permissions);

  return (
    <div className={`fixed lg:relative z-50 lg:z-auto w-[260px] lg:w-[220px] bg-card border-r border-border flex flex-col shrink-0 h-full transition-transform lg:translate-x-0 ${mobileMenu ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'}`}>
      {/* Brand */}
      <div className="relative border-b border-border/50 px-5 py-5">
        <div className="absolute inset-x-0 top-0 h-[2px] bg-orange-600" />
        <div className="flex items-center gap-2.5">
          <BrandMark size="md" />
          <div className="min-w-0 flex-1">
            <BrandName className="block text-[9px] font-semibold uppercase tracking-[0.22em] text-orange-600 truncate" />
            <h1 className="font-serif text-xl leading-none tracking-tight">CRM</h1>
          </div>
        </div>
      </div>

      {/* Agent info + role badge */}
      <div className="px-4 py-3 border-b border-border/50">
        <div className="flex items-center gap-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-orange-600 text-[10px] font-bold text-white">
            {admin?.name?.[0] || 'A'}
          </div>
          <div className="min-w-0 flex-1">
            <div className="text-xs font-semibold truncate">{admin?.name || 'Admin'}</div>
            <div className="text-[10px] text-muted-foreground truncate">{admin?.email}</div>
          </div>
          <span className={`text-[9px] px-2 py-0.5 rounded-lg font-bold ${ROLE_LABELS[userRole]?.color || ROLE_LABELS.admin.color}`}>
            {ROLE_LABELS[userRole]?.label || tr('Admin')}
          </span>
        </div>
      </div>

      {/* Department toggle — admin only */}
      {userRole === 'admin' && (
        <div className="px-4 py-3 border-b border-border/50">
          <label className="text-[9px] text-muted-foreground font-semibold uppercase tracking-wider mb-2 block">{T('sidebar.department')}</label>
          <div className="flex border border-border rounded-lg overflow-hidden">
            {(['ALL', 'SELLER', 'RETENTION'] as const).map((d, i) => (
              <button key={d} onClick={() => setDepartment(d)}
                className={`flex-1 py-1.5 text-[10px] font-semibold uppercase tracking-[0.14em] transition-colors ${i > 0 ? 'border-l border-border' : ''} ${department === d ? 'bg-stone-950 dark:bg-white text-stone-50 dark:text-stone-950' : 'text-muted-foreground hover:text-foreground'}`}>
                {d === 'ALL' ? T('sidebar.all') : d === 'SELLER' ? T('sidebar.seller') : T('sidebar.retention')}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Navigation */}
      <nav className="flex-1 overflow-y-auto py-3 px-3 space-y-3">
        <div className="space-y-0.5">
          <div className="px-3 pb-1 text-[9px] font-semibold uppercase tracking-[0.22em] text-muted-foreground">{tr('CRM')}</div>
          {navItems.map(item => (
            <button key={item.key} onClick={() => { setTab(item.key); setMobileMenu(false); }}
              className={`group relative w-full flex items-center gap-2.5 pl-4 pr-3 py-2.5 rounded-md text-[11px] font-medium transition-colors ${
                tab === item.key
                  ? 'text-foreground'
                  : 'text-muted-foreground hover:text-foreground'
              }`}>
              {tab === item.key && <span aria-hidden className="absolute left-0 top-1.5 bottom-1.5 w-[2px] bg-orange-600 rounded-full" />}
              <Icon d={item.icon} size={16} />
              {T(item.labelKey)}
            </button>
          ))}
        </div>
        {/* 30 Dec 2026 — handoff back to the unified admin console. Session is
            shared on login so no re-sign-in; the admin page resolves the broker
            from the host (brokers.admin_domain). */}
        <div className="space-y-0.5">
          <div className="px-3 pb-1 text-[9px] font-semibold uppercase tracking-[0.22em] text-muted-foreground">{tr('Back Office')}</div>
          <a href="/admin" className="w-full flex items-center gap-2.5 pl-4 pr-3 py-2.5 rounded-md text-[11px] font-medium text-muted-foreground hover:text-foreground transition-colors">
            <Icon d="M3 12l2-2m0 0l7-7 7 7M5 10v10a1 1 0 001 1h3m10-11l2 2m-2-2v10a1 1 0 01-1 1h-3m-6 0a1 1 0 001-1v-4a1 1 0 011-1h2a1 1 0 011 1v4a1 1 0 001 1m-6 0h6" size={16} />
            {tr('Open Back Office')}
          </a>
        </div>
      </nav>

      {/* Footer */}
      <div className="px-4 py-3 border-t border-border/50 space-y-2">
        <div className="flex items-center gap-2 px-1 py-1">
          <span className="text-[10px] text-muted-foreground">{T('sidebar.language')}:</span>
          <select value={lang} onChange={e => changeLang(e.target.value as Lang)}
            className="bg-background border border-border rounded-lg px-2 py-0.5 text-[10px] font-medium focus:outline-none">
            {LANGUAGES.map(l => <option key={l.code} value={l.code}>{l.label}</option>)}
          </select>
        </div>
        <button onClick={toggleTheme} className="w-full flex items-center gap-2 text-[11px] text-muted-foreground hover:text-foreground transition-colors px-1 py-1">
          <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            {theme === 'dark'
              ? <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="M12 3v2m0 14v2m9-9h-2M5 12H3m14.95 6.95l-1.414-1.414M6.464 6.464L5.05 5.05m12.9 0l-1.414 1.414M6.464 17.536L5.05 18.95M16 12a4 4 0 11-8 0 4 4 0 018 0z" />
              : <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="M21 12.79A9 9 0 1111.21 3 7 7 0 0021 12.79z" />}
          </svg>
          {theme === 'dark' ? T('sidebar.lightMode') : T('sidebar.darkMode')}
        </button>
        <button onClick={onLogout} className="w-full flex items-center gap-2 text-[11px] text-muted-foreground hover:text-rose-600 dark:hover:text-rose-400 transition-colors px-1 py-1">
          <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="M17 16l4-4m0 0l-4-4m4 4H7m6 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h4a3 3 0 013 3v1" />
          </svg>
          {T('sidebar.signOut')}
        </button>
      </div>
    </div>
  );
}
