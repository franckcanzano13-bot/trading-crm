'use client';
import { BrandMark, BrandName } from '@/components/brand/brand-mark';
import { useState, useEffect, useMemo } from 'react';
import { useResolvedTenant } from '@/hooks/use-resolved-tenant';
import { useResolvedBroker } from '@/hooks/use-resolved-broker';
import { useConsoleSession } from '@/hooks/use-console-session';
import { adminApi } from '@/lib/api';
import { TeamTab, PermissionsTab } from '@/components/admin/team-panel';
import { formatCurrency, formatTimeAgo } from '@/lib/utils';
import { tr } from '@/lib/tr';
import { useClientLanguage, LanguageSwitch } from '@/stores/language-store';
import { useThemeStore } from '@/stores/theme-store';
import { CrmWorkspace, type CrmTabKey } from '@/components/crm/CrmWorkspace';
import { t as t18n, type Lang } from '@/lib/i18n';

type BackofficeTabKey = 'dashboard' | 'clients' | 'instruments' | 'positions' | 'transactions' | 'withdrawals' | 'billing' | 'deposits' | 'team' | 'permissions';
type CrmNavKey = `crm-${CrmTabKey}`;
// 30 Dec 2026 — unified console: the admin sidebar drives every surface.
// Back Office keys render inline below, CRM keys render <CrmWorkspace> inline.
// The old `dealer` key was folded into `crm-retention`; the /dealer route
// still exists but redirects there.
type TabKey = BackofficeTabKey | CrmNavKey;

/**
 * 21 Dec 2026: every page follows the account's permissions. Billing, Team and
 * Permissions used to be admin-only; they are now grantable (admin.billing,
 * admin.team, admin.permissions). Admins still have every page.
 */
const ADMIN_ONLY_TABS: BackofficeTabKey[] = [];

// ─── Deposit Modal ───
function DepositModal({
  clients,
  onClose,
  onConfirm,
}: {
  clients: any[];
  onClose: () => void;
  onConfirm: (accountId: string, amount: number) => Promise<void>;
}) {
  const [selectedClientId, setSelectedClientId] = useState('');
  const [amount, setAmount] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const selectedClient = clients.find((c) => c.id === selectedClientId);
  const accountId = selectedClient?.accounts?.[0]?.id || selectedClient?.account_id || '';

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!accountId || !amount) return;
    setLoading(true);
    setError('');
    try {
      await onConfirm(accountId, parseFloat(amount));
      onClose();
    } catch (err: any) {
      setError(err.message || tr('Deposit failed'));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm" onClick={onClose}>
      <div className="bg-card border border-border rounded-xl w-full max-w-md p-6 shadow-2xl" onClick={(e) => e.stopPropagation()}>
        <div className="text-[10px] font-semibold uppercase tracking-[0.22em] text-orange-600 mb-1">{tr('Back Office')}</div>
        <h3 className="font-serif text-2xl tracking-tight text-foreground mb-5">{tr('Deposit Funds')}</h3>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="text-xs text-muted-foreground font-medium block mb-1.5">{tr('Client')}</label>
            <select
              value={selectedClientId}
              onChange={(e) => setSelectedClientId(e.target.value)}
              required
              className="w-full bg-background border border-border rounded-lg text-sm px-3.5 py-2.5 text-foreground focus:outline-none focus:ring-2 focus:ring-primary/30 transition"
            >
              <option value="">{tr('Select a client...')}</option>
              {clients.filter((c) => c.status === 'ACTIVE').map((c) => (
                <option key={c.id} value={c.id}>{c.name} ({c.email})</option>
              ))}
            </select>
          </div>
          <div>
            <label className="text-xs text-muted-foreground font-medium block mb-1.5">{tr('Amount (USD)')}</label>
            <input
              type="number"
              step="0.01"
              min="0.01"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              required
              placeholder="0.00"
              className="w-full bg-background border border-border rounded-lg text-sm px-3.5 py-2.5 text-foreground placeholder:text-muted-foreground/40 focus:outline-none focus:ring-2 focus:ring-primary/30 transition"
            />
          </div>
          {error && (
            <div className="text-xs text-sell bg-sell/10 border border-sell/20 rounded-lg px-3.5 py-2.5">{error}</div>
          )}
          <div className="flex gap-3 pt-2">
            <button type="button" onClick={onClose}
              className="flex-1 bg-transparent border border-border text-foreground/80 hover:text-foreground hover:border-foreground/30 font-medium text-sm py-2.5 rounded-full transition-colors">
              {tr('Cancel')}
            </button>
            <button type="submit" disabled={loading || !accountId}
              className="flex-1 bg-stone-950 dark:bg-white hover:bg-stone-800 dark:hover:bg-stone-100 text-stone-50 dark:text-stone-950 font-medium text-sm py-2.5 rounded-full transition-colors disabled:opacity-50 inline-flex items-center justify-center gap-2">
              {loading ? tr('Processing...') : tr('Deposit')}
              {!loading && <span aria-hidden className="text-orange-500">→</span>}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

// ─── Main Component ───
export default function AdminPage() {
  const uiLang = useClientLanguage(); // EN / FR toggle, applied to tr() for this render
  // 30 Dec 2026 — the admin console was dark-only; a /crm light/dark toggle
  // sat right next to a locked dark admin on the same person's screen. Hook
  // into the shared theme store so flipping the switch here follows through
  // to /crm (and vice versa), persisted in `tradexlabel-theme`.
  const theme = useThemeStore((s) => s.theme);
  const toggleTheme = useThemeStore((s) => s.toggleTheme);
  useEffect(() => {
    if (typeof document !== 'undefined') {
      document.documentElement.classList.toggle('dark', theme === 'dark');
    }
  }, [theme]);
  // Only used when a CRM tab is active — TopBar inside CrmWorkspace calls T()
  // for its own strings.
  const crmT = (key: string) => t18n(key, uiLang as Lang);
  const [mobileMenu, setMobileMenu] = useState(false);
  const handleBrandSwitch = (brandId: string) => {
    if (!brandId) return;
    try {
      const raw = localStorage.getItem('crm_session');
      if (raw) {
        const s = JSON.parse(raw);
        s.tenantId = brandId;
        localStorage.setItem('crm_session', JSON.stringify(s));
      }
    } catch { /* ignore */ }
    window.location.href = `/admin?tab=${encodeURIComponent((typeof window !== 'undefined' ? new URLSearchParams(window.location.search).get('tab') : null) || 'dashboard')}`;
  };
  const [token, setToken] = useState('');
  const { tenantId, setTenantId, tenant: resolvedTenant } = useResolvedTenant(); // Phase 1.4
  // Broker admin plane (30 Dec 2026): on `<slug>.<admin-root>` the broker is
  // known from the host; the "Broker ID" field disappears and the login call
  // sends broker.first_brand_id as the tenant_id hint (the server ignores it
  // in favour of host-based broker resolution anyway).
  const { broker: resolvedBroker } = useResolvedBroker();
  const [isLoggedIn, setIsLoggedIn] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  // White-label (16 Dec 2026): no hard-coded broker id. The broker comes from
  // the domain or the remembered id; otherwise the admin types it.
  const [typedTenantId, setLoginTenantId] = useState('');
  const loginTenantId = typedTenantId || tenantId || resolvedBroker?.first_brand_id || '';
  // A page refresh keeps the staff session (until the token expires).
  const session = useConsoleSession('admin', (s) => {
    setToken(s.token);
    if (s.tenantId) setTenantId(s.tenantId);
    setIsLoggedIn(true);
    // Mirror to the CRM + dealer session stores so a sidebar handoff to /crm
    // or /dealer after a refresh keeps the signed-in state too.
    try {
      localStorage.setItem('crm_session', JSON.stringify({ token: s.token, tenantId: s.tenantId || '', admin: null }));
      sessionStorage.setItem('tradexlabel-console-dealer', JSON.stringify({ token: s.token, tenantId: s.tenantId || '' }));
    } catch { /* ignore */ }
  });
  const [error, setError] = useState('');

  const [dashboard, setDashboard] = useState<any>(null);
  const [clients, setClients] = useState<any[]>([]);
  const [instruments, setInstruments] = useState<any[]>([]);
  const [positions, setPositions] = useState<any[]>([]);
  const [transactions, setTransactions] = useState<any[]>([]);
  const [withdrawals, setWithdrawals] = useState<any[]>([]); // Phase 1.5
  const [billing, setBilling] = useState<any>(null); // Phase 2.2
  const loadBilling = () => { if (token && tenantId) adminApi.getBilling(token, tenantId).then(setBilling).catch(() => {}); };
  const [deposits, setDeposits] = useState<any[]>([]); // Phase 2.5a
  const loadDeposits = () => { if (token && tenantId) adminApi.getDeposits(token, tenantId).then(setDeposits).catch(() => {}); };
  const loadWithdrawals = () => { if (token && tenantId) adminApi.getWithdrawals(token, tenantId).then(setWithdrawals).catch(() => {}); };
  const [tab, setTab] = useState<TabKey>('dashboard');
  // ?tab= deep links the sidebar handoff from /crm back to /admin.
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const q = new URLSearchParams(window.location.search).get('tab');
    const valid: TabKey[] = [
      'dashboard', 'clients', 'instruments', 'positions', 'transactions', 'withdrawals', 'billing', 'deposits', 'team', 'permissions',
      'crm-dashboard', 'crm-pipeline', 'crm-leads', 'crm-tasks', 'crm-retention', 'crm-emails', 'crm-affiliates', 'crm-reports',
    ];
    if (q && (valid as string[]).includes(q)) setTab(q as TabKey);
    // Legacy `?tab=dealer` bookmark lands on Retention — one surface now.
    else if (q === 'dealer') setTab('crm-retention');
  }, []);
  // 17 Dec 2026: role and pages of the signed-in account (GET /admin/me).
  const [me, setMe] = useState<{ id: string; role: string; permissions: string[]; execution_mode?: string } | null>(null);
  const canOpen = (key: BackofficeTabKey) => !!me && (me.role === 'admin' || (!ADMIN_ONLY_TABS.includes(key) && me.permissions.includes(`admin.${key}`)));

  // Client tab state
  const [clientSearch, setClientSearch] = useState('');
  const [showDepositModal, setShowDepositModal] = useState(false);
  const [actionLoading, setActionLoading] = useState<string | null>(null);

  // Instrument tab state
  const [editingSpread, setEditingSpread] = useState<string | null>(null);
  const [spreadValue, setSpreadValue] = useState('');
  const [instrumentLoading, setInstrumentLoading] = useState<string | null>(null);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    try {
      const data = await adminApi.login({ email, password, tenant_id: loginTenantId });
      setToken(data.token);
      setTenantId(loginTenantId);
      setIsLoggedIn(true);
      session.save({ token: data.token, tenantId: loginTenantId });
      // 30 Dec 2026 — unified console: the sidebar lets the admin jump to
      // /crm and /dealer without re-signing in. Mirror the broker session
      // into the keys those pages already read.
      try {
        localStorage.setItem('crm_session', JSON.stringify({ token: data.token, tenantId: loginTenantId, admin: data.admin || null }));
        sessionStorage.setItem('tradexlabel-console-dealer', JSON.stringify({ token: data.token, tenantId: loginTenantId }));
      } catch { /* storage unavailable: cross-nav will prompt a login */ }
    } catch (err: any) {
      setError(err.message);
    }
  };

  useEffect(() => {
    if (!isLoggedIn || !token) return;
    adminApi.getMe(token, tenantId).then(setMe).catch(() => setMe({ id: '', role: 'none', permissions: [] }));
  }, [isLoggedIn, token, tenantId]);

  // Load only the pages this account may open (the server refuses the rest).
  const loadData = () => {
    if (!isLoggedIn || !me) return;
    if (canOpen('dashboard')) adminApi.getDashboard(token, tenantId).then(setDashboard).catch(() => {});
    if (canOpen('clients')) adminApi.getClients(token, tenantId).then(setClients).catch(() => {});
    adminApi.getInstruments(token, tenantId).then(setInstruments).catch(() => {});
    if (canOpen('positions')) adminApi.getPositions(token, tenantId).then(setPositions).catch(() => {});
    if (canOpen('withdrawals')) adminApi.getWithdrawals(token, tenantId).then(setWithdrawals).catch(() => {});
    if (canOpen('billing')) adminApi.getBilling(token, tenantId).then(setBilling).catch(() => {});
    if (canOpen('deposits')) adminApi.getDeposits(token, tenantId).then(setDeposits).catch(() => {});
    if (canOpen('transactions') || canOpen('dashboard')) adminApi.getTransactions(token, tenantId).then(setTransactions).catch(() => {});
  };

  useEffect(() => {
    loadData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isLoggedIn, token, tenantId, me]);

  // ─── Client Actions ───
  const handleToggleBlock = async (client: any) => {
    setActionLoading(client.id);
    try {
      const newStatus = client.status === 'ACTIVE' ? 'BLOCKED' : 'ACTIVE';
      await adminApi.updateClient(token, tenantId, client.id, { status: newStatus });
      setClients((prev) => prev.map((c) => c.id === client.id ? { ...c, status: newStatus } : c));
    } catch {}
    setActionLoading(null);
  };

  const handleKycApprove = async (client: any) => {
    setActionLoading(`kyc-${client.id}`);
    try {
      await adminApi.updateClient(token, tenantId, client.id, { kyc_status: 'VERIFIED' });
      setClients((prev) => prev.map((c) => c.id === client.id ? { ...c, kyc_status: 'VERIFIED' } : c));
    } catch {}
    setActionLoading(null);
  };

  const handleDeposit = async (accountId: string, amount: number) => {
    await adminApi.deposit(token, tenantId, accountId, amount);
    loadData();
  };

  // ─── Instrument Actions ───
  const handleToggleInstrument = async (instrument: any) => {
    setInstrumentLoading(instrument.id);
    try {
      await adminApi.updateInstrument(token, tenantId, instrument.id, { is_active: !instrument.is_active });
      setInstruments((prev) => prev.map((i) => i.id === instrument.id ? { ...i, is_active: !i.is_active } : i));
    } catch {}
    setInstrumentLoading(null);
  };

  const handleSaveSpread = async (instrument: any) => {
    setInstrumentLoading(`spread-${instrument.id}`);
    try {
      const newMarkup = parseFloat(spreadValue);
      if (isNaN(newMarkup) || newMarkup < 0) return;
      await adminApi.updateInstrument(token, tenantId, instrument.id, { spread_markup: newMarkup });
      setInstruments((prev) => prev.map((i) => i.id === instrument.id ? { ...i, spread_markup: newMarkup } : i));
      setEditingSpread(null);
    } catch {}
    setInstrumentLoading(null);
  };

  // ─── Filtered Clients ───
  const filteredClients = useMemo(() => {
    if (!clientSearch.trim()) return clients;
    const q = clientSearch.toLowerCase();
    return clients.filter(
      (c) => c.name?.toLowerCase().includes(q) || c.email?.toLowerCase().includes(q) || c.status?.toLowerCase().includes(q)
    );
  }, [clients, clientSearch]);

  // ─── Dashboard helpers ───
  const activeClients = clients.filter((c) => c.status === 'ACTIVE').length;
  const blockedClients = clients.filter((c) => c.status === 'BLOCKED').length;

  // Recent activity from transactions
  const recentActivity = useMemo(() => {
    return transactions.slice(0, 5).map((t: any) => {
      const amt = typeof t.amount === 'string' ? parseFloat(t.amount) : (t.amount ?? 0);
      return {
        id: t.id,
        type: t.type === 'DEPOSIT' ? 'deposit' : 'withdrawal',
        amountText: formatCurrency(amt),
        user: t.user_name || '-',
        time: t.created_at ? formatTimeAgo(new Date(t.created_at)) : '-',
        color: t.type === 'DEPOSIT' ? 'text-green-500' : 'text-amber-500',
      };
    });
  }, [transactions]);

  if (!isLoggedIn) {
    return (
      <div className={theme === 'dark' ? 'dark' : ''}>
      <div className="min-h-screen flex bg-background">
        {/* Left branding panel — editorial dark warm-stone */}
        <div className="relative hidden overflow-hidden lg:flex lg:w-[480px] xl:w-[540px]">
          <img
            src="/brand/hero/trader-desk.webp"
            alt=""
            aria-hidden
          loading="lazy"
          decoding="async"
            className="absolute inset-0 h-full w-full object-cover"
          />
          <div className="absolute inset-0 bg-gradient-to-br from-stone-950/90 via-stone-950/80 to-stone-900/65" />
          <div className="relative z-10 flex w-full flex-col justify-between p-10 text-stone-50">
            <div>
              <div className="flex items-center gap-3">
                <BrandMark size="lg" />
                <div>
                  <BrandName className="block font-serif text-xl leading-none tracking-tight" />
                  <span className="mt-1 block text-[10px] font-semibold uppercase tracking-[0.22em] text-orange-400">{tr('Broker Admin')}</span>
                </div>
              </div>
            </div>
            <div className="space-y-5">
              <h2 className="font-serif text-4xl leading-[1.05] tracking-tight xl:text-5xl">
                {tr('Manage your')}
                <br />
                <span className="italic text-orange-400">{tr('brokerage')}</span>.
              </h2>
              <p className="max-w-sm text-sm leading-relaxed text-stone-300">
                {tr('Monitor clients, manage instruments, track positions, and control your trading platform.')}
              </p>
            </div>
            <p className="text-[10px] uppercase tracking-[0.25em] text-stone-400">{tr('Back office')}</p>
          </div>
        </div>

        {/* Login form */}
        <div className="flex-1 flex items-center justify-center p-6">
          <div className="w-full max-w-sm">
            <div className="flex justify-end mb-4">
              <LanguageSwitch />
            </div>
            <div className="mb-10 hidden lg:block">
              <h1 className="font-serif text-4xl leading-tight tracking-tight text-foreground">{tr('Admin Login')}</h1>
              <p className="mt-2 text-sm text-muted-foreground">{tr('Sign in to your broker admin panel')}</p>
            </div>
            <div className="lg:hidden text-center mb-8">
              <div className="inline-flex items-center gap-2.5 mb-2">
                <BrandMark size="md" />
                <span className="text-lg font-bold">{tr('Admin')}</span>
              </div>
            </div>
            <form onSubmit={handleLogin} className="space-y-4">
              {resolvedBroker ? (
                <p className="text-xs text-muted-foreground">{tr('Signing in to')} <span className="font-semibold text-foreground">{resolvedBroker.name}</span></p>
              ) : resolvedTenant ? (
                <p className="text-xs text-muted-foreground">{tr('Signing in to')} <BrandName className="font-semibold text-foreground" /></p>
              ) : (
                <div>
                  <label htmlFor="admin-tenant-id" className="text-xs text-muted-foreground font-medium block mb-1.5">{tr('Broker ID')}</label>
                  <input id="admin-tenant-id" value={loginTenantId} onChange={(e) => setLoginTenantId(e.target.value.trim())} required placeholder={tr('Broker UUID')}
                    className="w-full bg-card border border-border rounded-lg text-sm px-3.5 py-2.5 text-foreground placeholder:text-muted-foreground/40 focus:outline-none focus:ring-2 focus:ring-primary/30 transition" />
                </div>
              )}
              <div>
                <label className="text-xs text-muted-foreground font-medium block mb-1.5">{tr('Email')}</label>
                <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} required
                  className="w-full bg-card border border-border rounded-lg text-sm px-3.5 py-2.5 text-foreground placeholder:text-muted-foreground/40 focus:outline-none focus:ring-2 focus:ring-primary/30 transition" />
              </div>
              <div>
                <label className="text-xs text-muted-foreground font-medium block mb-1.5">{tr('Password')}</label>
                <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} required
                  className="w-full bg-card border border-border rounded-lg text-sm px-3.5 py-2.5 text-foreground placeholder:text-muted-foreground/40 focus:outline-none focus:ring-2 focus:ring-primary/30 transition" />
              </div>
              {error && (
                <div className="text-xs text-sell bg-sell/10 border border-sell/20 rounded-lg px-3.5 py-2.5">{error}</div>
              )}
              <button type="submit"
                className="w-full rounded-full bg-orange-600 px-6 py-3 text-sm font-semibold text-white transition hover:bg-orange-700 active:scale-[0.98]">
                {tr('Sign In')}
              </button>
            </form>
          </div>
        </div>
      </div>
      </div>
    );
  }

  // 30 Dec 2026 — the sidebar is a single console: Back-office tabs stay local
  // (setTab), CRM and Dealing Desk tabs cross-navigate to /crm or /dealer,
  // carrying the admin session over (see handleLogin: it writes to the shared
  // CRM and dealer session keys too). `permKey` names the permission needed:
  // admins get everything; staff see only the tabs the admin granted them.
  type NavItem = { key: string; label: string; icon: string; group: 'backoffice' | 'crm' | 'dealing'; permKey?: string; href?: string };
  const NAV_ITEMS: NavItem[] = [
    { key: 'dashboard', label: tr('Dashboard'), group: 'backoffice', icon: 'M3 12l2-2m0 0l7-7 7 7M5 10v10a1 1 0 001 1h3m10-11l2 2m-2-2v10a1 1 0 01-1 1h-3m-6 0a1 1 0 001-1v-4a1 1 0 011-1h2a1 1 0 011 1v4a1 1 0 001 1m-6 0h6' },
    { key: 'clients', label: tr('Clients'), group: 'backoffice', icon: 'M12 4.354a4 4 0 110 5.292M15 21H3v-1a6 6 0 0112 0v1zm0 0h6v-1a6 6 0 00-9-5.197M13 7a4 4 0 11-8 0 4 4 0 018 0z' },
    { key: 'instruments', label: tr('Instruments'), group: 'backoffice', icon: 'M13 7h8m0 0v8m0-8l-8 8-4-4-6 6' },
    { key: 'positions', label: tr('Positions'), group: 'backoffice', icon: 'M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z' },
    { key: 'deposits', label: tr('Deposits'), group: 'backoffice', icon: 'M12 4v16m0 0l-6-6m6 6l6-6' },
    { key: 'withdrawals', label: tr('Withdrawals'), group: 'backoffice', icon: 'M12 8c-1.657 0-3 .895-3 2s1.343 2 3 2 3 .895 3 2-1.343 2-3 2m0-8c1.11 0 2.08.402 2.599 1M12 8V7m0 1v8m0 0v1m0-1c-1.11 0-2.08-.402-2.599-1M21 12a9 9 0 11-18 0 9 9 0 0118 0z' },
    { key: 'billing', label: tr('Billing'), group: 'backoffice', icon: 'M3 10h18M7 15h1m4 0h1m-7 4h12a3 3 0 003-3V8a3 3 0 00-3-3H6a3 3 0 00-3 3v8a3 3 0 003 3z' },
    { key: 'team', label: tr('Team'), group: 'backoffice', icon: 'M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0z' },
    { key: 'permissions', label: tr('Permissions'), group: 'backoffice', icon: 'M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z' },
    { key: 'transactions', label: tr('Transactions'), group: 'backoffice', icon: 'M3 10h18M7 15h1m4 0h1m-7 4h12a3 3 0 003-3V8a3 3 0 00-3-3H6a3 3 0 00-3 3v8a3 3 0 003 3z' },
    // CRM — same page, same sidebar. Clicking one of these keeps the admin
    // sidebar on screen and swaps the content area for <CrmWorkspace>, so
    // nobody loses the back-office menu by jumping to a Lead.
    { key: 'crm-dashboard', label: tr('CRM Dashboard'), group: 'crm', permKey: 'crm.dashboard', icon: 'M3 12l2-2m0 0l7-7 7 7M5 10v10a1 1 0 001 1h3m10-11l2 2m-2-2v10a1 1 0 01-1 1h-3m-6 0a1 1 0 001-1v-4a1 1 0 011-1h2a1 1 0 011 1v4a1 1 0 001 1m-6 0h6' },
    { key: 'crm-pipeline', label: tr('Pipeline'), group: 'crm', permKey: 'crm.pipeline', icon: 'M9 17V7m0 10a2 2 0 01-2 2H5a2 2 0 01-2-2V7a2 2 0 012-2h2a2 2 0 012 2m0 10a2 2 0 002 2h2a2 2 0 002-2M9 7a2 2 0 012-2h2a2 2 0 012 2m0 10V7' },
    { key: 'crm-leads', label: tr('Leads'), group: 'crm', permKey: 'crm.leads', icon: 'M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0z' },
    { key: 'crm-tasks', label: tr('Tasks'), group: 'crm', permKey: 'crm.tasks', icon: 'M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2m-6 9l2 2 4-4' },
    { key: 'crm-retention', label: tr('Retention'), group: 'crm', permKey: 'crm.retention', icon: 'M12 8c-1.657 0-3 .895-3 2s1.343 2 3 2 3 .895 3 2-1.343 2-3 2m0-8c1.11 0 2.08.402 2.599 1M12 8V7m0 1v8m0 0v1m0-1c-1.11 0-2.08-.402-2.599-1M21 12a9 9 0 11-18 0 9 9 0 0118 0z' },
    { key: 'crm-emails', label: tr('Emails'), group: 'crm', permKey: 'crm.emails', icon: 'M3 8l7.89 5.26a2 2 0 002.22 0L21 8M5 19h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z' },
    { key: 'crm-affiliates', label: tr('Affiliates'), group: 'crm', permKey: 'crm.affiliates', icon: 'M13.828 10.172a4 4 0 00-5.656 0l-4 4a4 4 0 105.656 5.656l1.102-1.101m-.758-4.899a4 4 0 005.656 0l4-4a4 4 0 00-5.656-5.656l-1.1 1.1' },
    { key: 'crm-reports', label: tr('CRM Reports'), group: 'crm', permKey: 'crm.reports', icon: 'M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z' },
    // Dealing desk entry retired 30 Dec 2026 — the Retention tab is now the
    // single dealing-desk surface (same /api/v1/dealer/* endpoints, same
    // operations, one menu). The `/dealer` route still exists and redirects
    // to `/admin?tab=crm-retention` for any lingering bookmark.
  ];
  // Legacy name for the back-office-only list still used by tabDescriptions.
  const TABS = NAV_ITEMS.filter((n) => n.group === 'backoffice') as { key: BackofficeTabKey; label: string; icon: string }[];

  const tabDescriptions: Record<BackofficeTabKey, string> = {
    dashboard: tr('Overview of your brokerage performance'),
    clients: tr('Manage your registered traders'),
    instruments: tr('Configure available trading instruments'),
    positions: tr('All open positions across clients'),
    withdrawals: tr('Client withdrawal requests awaiting your decision'),
    deposits: tr('Deposits declared by clients, to confirm once the money has arrived'),
    transactions: tr('Deposits and withdrawals history'),
    billing: tr('Your platform plan and invoices'),
    team: tr('Create and manage seller, retention and admin accounts'),
    permissions: tr('Choose the pages each team member can open'),
  };
  const visibleTabs = TABS.filter((t) => canOpen(t.key));
  // 30 Dec 2026 — one sidebar for Back Office + CRM + Dealing Desk.
  // CRM items use permKey (crm.*); admins see them all, staff see only what
  // the admin granted. The dealing desk is always listed; the server returns
  // 403 for brokers whose tenant isn't B_BOOK_DEALER, letting admins discover
  // the surface before enabling it. Items with `href` cross-navigate carrying
  // the shared broker-admin session (written on login).
  const canOpenPerm = (key?: string) => {
    if (!me) return false;
    if (!key) return true;
    if (me.role === 'admin') return true;
    return me.permissions.includes(key);
  };
  // 30 Dec 2026 — the Retention entry is the dealing-desk surface (same
  // `/api/v1/dealer/*` endpoints). It only appears when the active brand's
  // execution_mode is B_BOOK_DEALER; regulated brokers never see it.
  const isDealerBrand = me?.execution_mode === 'B_BOOK_DEALER';
  const visibleNav = NAV_ITEMS.filter((n) => {
    if (n.key === 'crm-retention' && !isDealerBrand) return false;
    return n.group === 'backoffice' ? canOpen(n.key as BackofficeTabKey) : canOpenPerm(n.permKey);
  });
  // Open the first page this account may see — back-office, CRM or dealing
  // desk — once we know what the account is allowed to open. Without this,
  // a seller who only has CRM grants would land on Dashboard (hidden) and
  // see an empty right column.
  if (me && visibleNav.length > 0 && !visibleNav.some((n) => n.key === tab)) {
    queueMicrotask(() => setTab(visibleNav[0].key as TabKey));
  }
  const navGroups: { key: 'backoffice' | 'crm' | 'dealing'; title: string }[] = [
    { key: 'backoffice', title: tr('Back Office') },
    { key: 'crm', title: tr('CRM') },
    // 30 Dec 2026 — Dealing Desk group dropped; Retention is the single
    // dealing-desk surface now.
  ];

  return (
    <div className={theme === 'dark' ? 'dark' : ''}>
    <div className="min-h-screen flex bg-background">
      {/* Sidebar */}
      <div className="w-[220px] surface-sidebar flex flex-col shrink-0 no-select">
        <div className="px-5 py-5 sidebar-border border-b">
          <div className="flex items-center gap-2.5">
            <BrandMark size="md" />
            <div>
              <BrandName className="text-sm font-bold block leading-tight truncate" />
              <span className="text-[9px] sidebar-muted">{me && me.role !== 'admin' ? (me.role === 'seller' ? tr('Seller') : tr('Retention')) : tr('Broker Admin')}</span>
            </div>
          </div>
        </div>

        <nav className="flex-1 overflow-y-auto py-4 px-3 space-y-4">
          {navGroups.map((g) => {
            const items = visibleNav.filter((n) => n.group === g.key);
            if (items.length === 0) return null;
            return (
              <div key={g.key} className="space-y-1">
                <div className="px-3 pb-1 text-[9px] font-semibold uppercase tracking-[0.22em] sidebar-muted">{g.title}</div>
                {items.map((n) => {
                  // `n.href` is only set on dealing-desk (cross-nav) today; CRM
                  // items live on the same page and highlight on tab match.
                  const common = `w-full flex items-center gap-2.5 px-3 py-2.5 rounded-lg text-[13px] font-medium transition-all ${
                    !n.href && tab === n.key ? 'sidebar-active' : 'sidebar-muted sidebar-hover'
                  }`;
                  const icon = (
                    <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d={n.icon} />
                    </svg>
                  );
                  if (n.href) {
                    return (
                      <a key={n.key} href={n.href} className={common}>
                        {icon}{n.label}
                      </a>
                    );
                  }
                  return (
                    <button key={n.key} onClick={() => setTab(n.key as TabKey)} className={common}>
                      {icon}{n.label}
                    </button>
                  );
                })}
              </div>
            );
          })}
        </nav>

        <div className="px-3 py-3 sidebar-border border-t space-y-2">
          <div className="flex items-center justify-center gap-2">
            <LanguageSwitch />
            <button onClick={toggleTheme}
              title={theme === 'dark' ? tr('Light mode') : tr('Dark mode')}
              aria-label={theme === 'dark' ? tr('Light mode') : tr('Dark mode')}
              className="inline-flex items-center justify-center w-7 h-7 rounded-lg border border-border text-muted-foreground hover:text-foreground hover:bg-secondary/40 transition-colors">
              <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                {theme === 'dark' ? (
                  // sun
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="M12 3v2m0 14v2m9-9h-2M5 12H3m14.95 6.95l-1.414-1.414M6.464 6.464L5.05 5.05m12.9 0l-1.414 1.414M6.464 17.536L5.05 18.95M16 12a4 4 0 11-8 0 4 4 0 018 0z" />
                ) : (
                  // moon
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="M21 12.79A9 9 0 1111.21 3 7 7 0 0021 12.79z" />
                )}
              </svg>
            </button>
          </div>
          <button onClick={() => { session.clear(); setToken(''); setIsLoggedIn(false); }}
            className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-[11px] text-red-400/70 hover:text-red-400 hover:bg-red-500/10 transition-colors">
            <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M17 16l4-4m0 0l-4-4m4 4H7m6 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h4a3 3 0 013 3v1" />
            </svg>
            {tr('Sign Out')}
          </button>
        </div>
      </div>

      {/* Main content */}
      <main className="flex-1 overflow-y-auto">
        <div className={`p-8 max-w-6xl ${typeof tab === 'string' && tab.startsWith('crm-') ? 'hidden' : ''}`}>
          {me && visibleNav.length === 0 && (
            <div className="bg-card rounded-xl border border-border p-6 text-sm">
              <div className="font-semibold">{tr('No page for this account')}</div>
              <div className="text-muted-foreground mt-1">{tr('Ask your admin for access.')}</div>
            </div>
          )}
          {/* Header — design refresh (30/12/2026): editorial crumb in orange
              tracked caps above a serif title, matching the TradeXLabel
              presentation page's typographic hierarchy. */}
          {visibleTabs.some((t) => t.key === tab) && <>
          <div className="mb-10 border-t-[2px] border-orange-600 pt-5">
            <div className="text-[10px] font-semibold uppercase tracking-[0.22em] text-orange-600">
              {tr('Back Office')} · <BrandName />
            </div>
            <h1 className="font-serif italic text-5xl tracking-tight leading-[1] text-foreground mt-2">{TABS.find(t => t.key === tab)?.label}</h1>
            <p className="text-sm leading-relaxed text-muted-foreground mt-2 max-w-xl">{tabDescriptions[tab as BackofficeTabKey]}</p>
          </div>

          {/* ════════════════════════════════════════════ DASHBOARD ════════════════════════════════════════════ */}
          {tab === 'dashboard' && dashboard && (
            <div className="space-y-8">
              {/* Stat cards */}
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-5">
                <StatCard label={tr('Total Clients')} value={String(dashboard.total_users)} icon="M12 4.354a4 4 0 110 5.292M15 21H3v-1a6 6 0 0112 0v1zm0 0h6v-1a6 6 0 00-9-5.197M13 7a4 4 0 11-8 0 4 4 0 018 0z" color="blue" />
                <StatCard label={tr('Total Balance')} value={formatCurrency(dashboard.total_balance_cents)} icon="M12 8c-1.657 0-3 .895-3 2s1.343 2 3 2 3 .895 3 2-1.343 2-3 2m0-8V7m0 10v1" color="green" />
                <StatCard label={tr('Open Positions')} value={String(dashboard.open_positions)} icon="M13 7h8m0 0v8m0-8l-8 8-4-4-6 6" color="amber" />
                <StatCard label={tr('Closed Trades')} value={String(dashboard.closed_trades)} icon="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2m-6 9l2 2 4-4" color="purple" />
              </div>

              {/* Active / Blocked counts */}
              <div className="grid grid-cols-2 gap-5">
                <StatCard label={tr('Active Clients')} value={String(activeClients)} icon="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" color="green" />
                <StatCard label={tr('Blocked Clients')} value={String(blockedClients)} icon="M18.364 18.364A9 9 0 005.636 5.636m12.728 12.728A9 9 0 015.636 5.636m12.728 12.728L5.636 5.636" color="red" />
              </div>

              {/* Recent activity. The "Monthly Revenue" bar chart next to it showed
                  hard-coded figures and was removed (16 Dec 2026). */}
              <div className="grid grid-cols-1 gap-5">
                {/* Recent Activity */}
                <div className="bg-card rounded-xl border border-border p-6">
                  <div className="text-[10px] font-semibold uppercase tracking-[0.22em] text-orange-600 mb-1">{tr('Live')}</div>
                  <h3 className="font-serif text-xl tracking-tight text-foreground mb-4">{tr('Recent Activity')}</h3>
                  <div className="space-y-3">
                    {recentActivity.map((a) => (
                      <div key={a.id} className="flex items-center gap-3 py-2 border-b border-border/30 last:border-0">
                        <div className={`w-8 h-8 rounded-lg flex items-center justify-center text-[10px] font-bold ${
                          a.type === 'trade' ? 'bg-orange-500/10 text-orange-500' :
                          a.type === 'deposit' ? 'bg-green-500/10 text-green-500' :
                          'bg-amber-500/10 text-amber-500'
                        }`}>
                          {a.type === 'trade' ? 'T' : a.type === 'deposit' ? 'D' : 'W'}
                        </div>
                        <div className="flex-1 min-w-0">
                          <p className={`text-xs font-medium truncate ${a.color}`}>{tr(a.type === 'deposit' ? 'Deposit' : 'Withdrawal')} {a.amountText}</p>
                          <p className="text-[10px] text-muted-foreground">{a.user}</p>
                        </div>
                        <span className="text-[10px] text-muted-foreground whitespace-nowrap">{a.time}</span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* ════════════════════════════════════════════ CLIENTS ════════════════════════════════════════════ */}
          {tab === 'clients' && (
            <div className="space-y-4">
              {/* Search + Actions Bar */}
              <div className="flex items-center gap-3">
                <div className="flex-1 relative">
                  <svg className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground/50" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
                  </svg>
                  <input
                    type="text"
                    placeholder={tr('Search by name, email, or status...')}
                    value={clientSearch}
                    onChange={(e) => setClientSearch(e.target.value)}
                    className="w-full bg-card border border-border rounded-lg text-sm pl-10 pr-3.5 py-2.5 text-foreground placeholder:text-muted-foreground/40 focus:outline-none focus:ring-2 focus:ring-primary/30 transition"
                  />
                </div>
                {canOpen('deposits') && (
                <button
                  onClick={() => setShowDepositModal(true)}
                  className="inline-flex items-center gap-2 bg-stone-950 dark:bg-white hover:bg-stone-800 dark:hover:bg-stone-100 text-stone-50 dark:text-stone-950 font-medium text-sm px-5 py-2.5 rounded-full transition-colors whitespace-nowrap"
                >
                  {tr('Deposit')}
                  <span aria-hidden className="text-orange-500">→</span>
                </button>
                )}
              </div>

              {/* Clients Table */}
              <div className="bg-card rounded-xl border border-border overflow-hidden">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-border bg-secondary/30">
                      <th className="text-left px-4 py-3 text-xs font-semibold text-muted-foreground uppercase tracking-wider">{tr('Name')}</th>
                      <th className="text-left px-4 py-3 text-xs font-semibold text-muted-foreground uppercase tracking-wider">{tr('Email')}</th>
                      <th className="text-right px-4 py-3 text-xs font-semibold text-muted-foreground uppercase tracking-wider">{tr('Balance')}</th>
                      <th className="text-left px-4 py-3 text-xs font-semibold text-muted-foreground uppercase tracking-wider">{tr('Status')}</th>
                      <th className="text-left px-4 py-3 text-xs font-semibold text-muted-foreground uppercase tracking-wider">{tr('KYC')}</th>
                      <th className="text-left px-4 py-3 text-xs font-semibold text-muted-foreground uppercase tracking-wider">{tr('Joined')}</th>
                      <th className="text-right px-4 py-3 text-xs font-semibold text-muted-foreground uppercase tracking-wider">{tr('Actions')}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredClients.map((c) => {
                      const balance = c.accounts?.[0]?.balance ?? c.balance_cents ?? 0;
                      return (
                        <tr key={c.id} className="border-b border-border/50 hover:bg-secondary/10 transition-colors">
                          <td className="px-4 py-3 font-medium">{c.name}</td>
                          <td className="px-4 py-3 text-muted-foreground">{c.email}</td>
                          <td className="px-4 py-3 text-right font-mono text-xs">{formatCurrency(balance)}</td>
                          <td className="px-4 py-3">
                            <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[10px] font-semibold ${
                              c.status === 'ACTIVE' ? 'bg-green-500/10 text-green-500' : 'bg-red-500/10 text-red-500'
                            }`}>{c.status}</span>
                          </td>
                          <td className="px-4 py-3">
                            <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[10px] font-semibold ${
                              c.kyc_status === 'VERIFIED' ? 'bg-green-500/10 text-green-500' :
                              c.kyc_status === 'PENDING' ? 'bg-amber-500/10 text-amber-500' : 'bg-secondary text-muted-foreground'
                            }`}>{c.kyc_status}</span>
                          </td>
                          <td className="px-4 py-3 text-xs text-muted-foreground">{new Date(c.created_at).toLocaleDateString()}</td>
                          <td className="px-4 py-3 text-right">
                            <div className="flex items-center justify-end gap-1.5">
                              <button
                                onClick={() => handleToggleBlock(c)}
                                disabled={actionLoading === c.id}
                                className={`text-[10px] font-semibold uppercase tracking-[0.14em] px-2.5 py-1.5 rounded-md border transition-colors disabled:opacity-50 ${
                                  c.status === 'ACTIVE'
                                    ? 'border-rose-600/30 text-rose-700 dark:text-rose-300 hover:bg-rose-500/5'
                                    : 'border-emerald-600/30 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-500/5'
                                }`}
                              >
                                {actionLoading === c.id ? '...' : c.status === 'ACTIVE' ? tr('Block') : tr('Unblock')}
                              </button>
                              {c.kyc_status !== 'VERIFIED' && (
                                <button
                                  onClick={() => handleKycApprove(c)}
                                  disabled={actionLoading === `kyc-${c.id}`}
                                  className="text-[10px] font-semibold uppercase tracking-[0.14em] px-2.5 py-1.5 rounded-md border border-orange-600/40 text-orange-700 dark:text-orange-300 hover:bg-orange-500/5 transition-colors disabled:opacity-50"
                                >
                                  {actionLoading === `kyc-${c.id}` ? '...' : tr('KYC')}
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                    {filteredClients.length === 0 && (
                      <tr><td colSpan={7} className="text-center py-12 text-muted-foreground">{tr('No clients found')}</td></tr>
                    )}
                  </tbody>
                </table>
              </div>

              {/* Deposit Modal */}
              {showDepositModal && (
                <DepositModal
                  clients={clients}
                  onClose={() => setShowDepositModal(false)}
                  onConfirm={handleDeposit}
                />
              )}
            </div>
          )}

          {/* ════════════════════════════════════════════ INSTRUMENTS ════════════════════════════════════════════ */}
          {tab === 'instruments' && (
            <div className="bg-card rounded-xl border border-border overflow-hidden">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-border bg-secondary/30">
                    <th className="text-left px-4 py-3 text-xs font-semibold text-muted-foreground uppercase tracking-wider">{tr('Symbol')}</th>
                    <th className="text-left px-4 py-3 text-xs font-semibold text-muted-foreground uppercase tracking-wider">{tr('Type')}</th>
                    <th className="text-right px-4 py-3 text-xs font-semibold text-muted-foreground uppercase tracking-wider">{tr('Base Spread')}</th>
                    <th className="text-right px-4 py-3 text-xs font-semibold text-muted-foreground uppercase tracking-wider">{tr('Markup')}</th>
                    <th className="text-center px-4 py-3 text-xs font-semibold text-muted-foreground uppercase tracking-wider">{tr('Status')}</th>
                    <th className="text-right px-4 py-3 text-xs font-semibold text-muted-foreground uppercase tracking-wider">{tr('Actions')}</th>
                  </tr>
                </thead>
                <tbody>
                  {instruments.map((i: any) => (
                    <tr key={i.id} className="border-b border-border/50 hover:bg-secondary/10 transition-colors">
                      <td className="px-4 py-3 font-semibold">{i.display_name}</td>
                      <td className="px-4 py-3">
                        <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[10px] font-semibold ${
                          i.type === 'FOREX' ? 'bg-orange-500/10 text-orange-500' :
                          i.type === 'CRYPTO' ? 'bg-amber-500/10 text-amber-500' :
                          i.type === 'INDICES' ? 'bg-amber-500/10 text-amber-500' : 'bg-secondary text-muted-foreground'
                        }`}>{i.type}</span>
                      </td>
                      <td className="px-4 py-3 text-right font-mono">{i.base_spread}</td>
                      <td className="px-4 py-3 text-right">
                        {editingSpread === i.id ? (
                          <div className="flex items-center justify-end gap-1.5">
                            <input
                              type="number"
                              step="0.0001"
                              min="0"
                              value={spreadValue}
                              onChange={(e) => setSpreadValue(e.target.value)}
                              className="w-24 bg-background border border-border rounded-md text-xs px-2 py-1.5 text-right font-mono text-foreground focus:outline-none focus:ring-2 focus:ring-primary/30"
                              autoFocus
                              onKeyDown={(e) => {
                                if (e.key === 'Enter') handleSaveSpread(i);
                                if (e.key === 'Escape') setEditingSpread(null);
                              }}
                            />
                            <button
                              onClick={() => handleSaveSpread(i)}
                              disabled={instrumentLoading === `spread-${i.id}`}
                              className="text-[10px] font-semibold uppercase tracking-[0.14em] px-2.5 py-1.5 rounded-md border border-emerald-600/30 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-500/5 transition-colors disabled:opacity-50"
                            >
                              {instrumentLoading === `spread-${i.id}` ? '...' : tr('Save')}
                            </button>
                            <button
                              onClick={() => setEditingSpread(null)}
                              className="text-[10px] font-semibold px-2.5 py-1.5 rounded-md border border-border text-muted-foreground hover:text-foreground hover:border-foreground/30 transition-colors"
                            >
                              X
                            </button>
                          </div>
                        ) : (
                          <span
                            className="font-mono cursor-pointer hover:text-orange-400 transition-colors"
                            onClick={() => { setEditingSpread(i.id); setSpreadValue(String(i.spread_markup)); }}
                            title={tr('Click to edit')}
                          >
                            {i.spread_markup}
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-center">
                        <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[10px] font-semibold ${
                          i.is_active ? 'bg-green-500/10 text-green-500' : 'bg-red-500/10 text-red-500'
                        }`}>{i.is_active ? tr('Active') : tr('Inactive')}</span>
                      </td>
                      <td className="px-4 py-3 text-right">
                        <button
                          onClick={() => handleToggleInstrument(i)}
                          disabled={instrumentLoading === i.id}
                          className={`text-[10px] font-semibold uppercase tracking-[0.14em] px-3 py-1.5 rounded-md border transition-colors disabled:opacity-50 ${
                            i.is_active
                              ? 'border-rose-600/30 text-rose-700 dark:text-rose-300 hover:bg-rose-500/5'
                              : 'border-emerald-600/30 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-500/5'
                          }`}
                        >
                          {instrumentLoading === i.id ? '...' : i.is_active ? tr('Disable') : tr('Enable')}
                        </button>
                      </td>
                    </tr>
                  ))}
                  {instruments.length === 0 && (
                    <tr><td colSpan={6} className="text-center py-12 text-muted-foreground">{tr('No instruments found')}</td></tr>
                  )}
                </tbody>
              </table>
            </div>
          )}

          {/* ════════════════════════════════════════════ POSITIONS ════════════════════════════════════════════ */}
          {tab === 'positions' && (
            <div className="bg-card rounded-xl border border-border overflow-hidden">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-border bg-secondary/30">
                    <th className="text-left px-4 py-3 text-xs font-semibold text-muted-foreground uppercase tracking-wider">{tr('Client')}</th>
                    <th className="text-left px-4 py-3 text-xs font-semibold text-muted-foreground uppercase tracking-wider">{tr('Instrument')}</th>
                    <th className="text-left px-4 py-3 text-xs font-semibold text-muted-foreground uppercase tracking-wider">{tr('Side')}</th>
                    <th className="text-right px-4 py-3 text-xs font-semibold text-muted-foreground uppercase tracking-wider">{tr('Volume')}</th>
                    <th className="text-right px-4 py-3 text-xs font-semibold text-muted-foreground uppercase tracking-wider">{tr('Open Price')}</th>
                    <th className="text-right px-4 py-3 text-xs font-semibold text-muted-foreground uppercase tracking-wider">{tr('Current P&L')}</th>
                    <th className="text-left px-4 py-3 text-xs font-semibold text-muted-foreground uppercase tracking-wider">{tr('Opened')}</th>
                  </tr>
                </thead>
                <tbody>
                  {positions.map((p: any) => {
                    const pnlValue = typeof p.pnl === 'string' ? parseFloat(p.pnl) : (p.pnl ?? 0);
                    const pnlPositive = pnlValue >= 0;
                    const rawPrice = typeof p.open_price === 'string' ? parseFloat(p.open_price) : (p.open_price ?? 0);
                    const pipSize = p.instrument?.pip_size ?? 0.0001;
                    const priceDisplay = pipSize < 0.001 ? (rawPrice / 100000).toFixed(5) : (rawPrice / 100).toFixed(2);
                    return (
                      <tr key={p.id} className="border-b border-border/50 hover:bg-secondary/10 transition-colors">
                        <td className="px-4 py-3 font-medium">{p.user_name || p.user?.name || '-'}</td>
                        <td className="px-4 py-3 font-semibold">{p.display_name || p.symbol || '-'}</td>
                        <td className="px-4 py-3">
                          <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[10px] font-semibold ${
                            p.side === 'BUY' ? 'bg-green-500/10 text-green-500' : 'bg-red-500/10 text-red-500'
                          }`}>{p.side}</span>
                        </td>
                        <td className="px-4 py-3 text-right font-mono">{p.volume}</td>
                        <td className="px-4 py-3 text-right font-mono">{priceDisplay}</td>
                        <td className={`px-4 py-3 text-right font-mono font-semibold ${pnlPositive ? 'text-green-500' : 'text-red-500'}`}>
                          {pnlPositive ? '+' : ''}{formatCurrency(pnlValue)}
                        </td>
                        <td className="px-4 py-3 text-xs text-muted-foreground">{p.open_time ? new Date(p.open_time).toLocaleString() : '-'}</td>
                      </tr>
                    );
                  })}
                  {positions.length === 0 && (
                    <tr><td colSpan={7} className="text-center py-12 text-muted-foreground">{tr('No open positions found')}</td></tr>
                  )}
                </tbody>
              </table>
            </div>
          )}

          {/* ════════════════════════════════════════════ TRANSACTIONS ════════════════════════════════════════════ */}
          {tab === 'deposits' && (
            <div className="bg-card rounded-xl border border-border overflow-hidden">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-border bg-secondary/30">
                    <th className="text-left px-4 py-3 text-xs font-semibold text-muted-foreground uppercase tracking-wider">{tr('Client')}</th>
                    <th className="text-right px-4 py-3 text-xs font-semibold text-muted-foreground uppercase tracking-wider">{tr('Declared')}</th>
                    <th className="text-left px-4 py-3 text-xs font-semibold text-muted-foreground uppercase tracking-wider">{tr('Method / reference')}</th>
                    <th className="text-left px-4 py-3 text-xs font-semibold text-muted-foreground uppercase tracking-wider">{tr('Declared at')}</th>
                    <th className="text-left px-4 py-3 text-xs font-semibold text-muted-foreground uppercase tracking-wider">{tr('Status')}</th>
                    <th className="text-right px-4 py-3 text-xs font-semibold text-muted-foreground uppercase tracking-wider">{tr('Decision')}</th>
                  </tr>
                </thead>
                <tbody>
                  {deposits.map((d: any) => (
                    <tr key={d.id} className="border-b border-border/50 hover:bg-secondary/10 transition-colors">
                      <td className="px-4 py-3"><div className="font-medium">{d.user?.name || '-'}</div><div className="text-[11px] text-muted-foreground">{d.user?.email}</div></td>
                      <td className="px-4 py-3 text-right font-mono font-semibold text-green-500">{formatCurrency(Number(d.amount_cents))}{d.credited_cents && <div className="text-[11px] text-muted-foreground">{tr('credited')} {formatCurrency(Number(d.credited_cents))}</div>}</td>
                      <td className="px-4 py-3 text-xs">{d.method}{d.reference ? <div className="text-muted-foreground font-mono">{d.reference}</div> : null}</td>
                      <td className="px-4 py-3 text-xs text-muted-foreground">{new Date(d.declared_at).toLocaleString()}</td>
                      <td className="px-4 py-3">
                        <span className={`inline-flex px-2.5 py-0.5 rounded-full text-[10px] font-semibold ${
                          d.status === 'CONFIRMED' ? 'bg-green-500/10 text-green-500' :
                          d.status === 'REJECTED' ? 'bg-red-500/10 text-red-500' :
                          d.status === 'CANCELLED' ? 'bg-secondary text-muted-foreground' :
                          'bg-amber-500/10 text-amber-500'
                        }`}>{d.status}</span>
                        {d.reason && <div className="text-[11px] text-muted-foreground mt-1">{d.reason}</div>}
                      </td>
                      <td className="px-4 py-3 text-right whitespace-nowrap">
                        {d.status === 'PENDING' && (
                          <>
                            <button className="px-3 py-1.5 rounded-md border border-emerald-600/30 text-emerald-700 dark:text-emerald-300 text-[11px] font-semibold uppercase tracking-[0.14em] hover:bg-emerald-500/5 transition-colors mr-2"
                              onClick={() => { const v = window.prompt(tr('Amount actually received (declared {amount}). Leave as is to confirm the declared amount:', { amount: formatCurrency(Number(d.amount_cents)) }), String(Number(d.amount_cents) / 100)); if (v === null) return; const n = parseFloat(v); if (!(n > 0)) { alert(tr('Invalid amount')); return; } adminApi.confirmDeposit(token, tenantId, d.id, n).then(() => { loadDeposits(); adminApi.getClients(token, tenantId).then(setClients).catch(() => {}); }).catch((e) => alert(e.message)); }}>
                              {tr('Confirm')}
                            </button>
                            <button className="px-3 py-1.5 rounded-md border border-rose-600/30 text-rose-700 dark:text-rose-300 text-[11px] font-semibold uppercase tracking-[0.14em] hover:bg-rose-500/5 transition-colors"
                              onClick={() => { const reason = window.prompt(tr('Reason shown to the client:')); if (reason) adminApi.rejectDeposit(token, tenantId, d.id, reason).then(loadDeposits).catch((e) => alert(e.message)); }}>
                              {tr('Reject')}
                            </button>
                          </>
                        )}
                      </td>
                    </tr>
                  ))}
                  {deposits.length === 0 && <tr><td colSpan={6} className="text-center py-12 text-muted-foreground">{tr('No deposit declarations')}</td></tr>}
                </tbody>
              </table>
            </div>
          )}
          {tab === 'withdrawals' && (
            <div className="bg-card rounded-xl border border-border overflow-hidden">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-border bg-secondary/30">
                    <th className="text-left px-4 py-3 text-xs font-semibold text-muted-foreground uppercase tracking-wider">{tr('Client')}</th>
                    <th className="text-right px-4 py-3 text-xs font-semibold text-muted-foreground uppercase tracking-wider">{tr('Amount')}</th>
                    <th className="text-left px-4 py-3 text-xs font-semibold text-muted-foreground uppercase tracking-wider">{tr('Method')}</th>
                    <th className="text-left px-4 py-3 text-xs font-semibold text-muted-foreground uppercase tracking-wider">{tr('KYC')}</th>
                    <th className="text-left px-4 py-3 text-xs font-semibold text-muted-foreground uppercase tracking-wider">{tr('Requested')}</th>
                    <th className="text-left px-4 py-3 text-xs font-semibold text-muted-foreground uppercase tracking-wider">{tr('Status')}</th>
                    <th className="text-right px-4 py-3 text-xs font-semibold text-muted-foreground uppercase tracking-wider">{tr('Decision')}</th>
                  </tr>
                </thead>
                <tbody>
                  {withdrawals.map((w: any) => (
                    <tr key={w.id} className="border-b border-border/50 hover:bg-secondary/10 transition-colors">
                      <td className="px-4 py-3">
                        <div className="font-medium">{w.user?.name || '-'}</div>
                        <div className="text-[11px] text-muted-foreground">{w.user?.email}</div>
                      </td>
                      <td className="px-4 py-3 text-right font-mono font-semibold text-amber-500">{formatCurrency(Number(w.amount_cents))}</td>
                      <td className="px-4 py-3 text-xs">{w.method || '-'}{w.destination ? <div className="text-muted-foreground">{w.destination}</div> : null}</td>
                      <td className="px-4 py-3 text-xs">{w.user?.kyc_status || '-'}</td>
                      <td className="px-4 py-3 text-xs text-muted-foreground">{new Date(w.requested_at).toLocaleString()}</td>
                      <td className="px-4 py-3">
                        <span className={`inline-flex px-2.5 py-0.5 rounded-full text-[10px] font-semibold ${
                          w.status === 'APPROVED' ? 'bg-green-500/10 text-green-500' :
                          w.status === 'REJECTED' ? 'bg-red-500/10 text-red-500' :
                          w.status === 'CANCELLED' ? 'bg-secondary text-muted-foreground' :
                          'bg-amber-500/10 text-amber-500'
                        }`}>{w.status}</span>
                        {w.reason && <div className="text-[11px] text-muted-foreground mt-1">{w.reason}</div>}
                      </td>
                      <td className="px-4 py-3 text-right whitespace-nowrap">
                        {w.status === 'PENDING' && (
                          <>
                            <button className="px-3 py-1.5 rounded-md border border-emerald-600/30 text-emerald-700 dark:text-emerald-300 text-[11px] font-semibold uppercase tracking-[0.14em] hover:bg-emerald-500/5 transition-colors mr-2"
                              onClick={() => { if (window.confirm(tr('Approve withdrawal of {amount}? The balance is debited immediately.', { amount: formatCurrency(Number(w.amount_cents)) }))) adminApi.approveWithdrawal(token, tenantId, w.id).then(() => { loadWithdrawals(); adminApi.getClients(token, tenantId).then(setClients).catch(() => {}); }).catch((e) => alert(e.message)); }}>
                              {tr('Approve')}
                            </button>
                            <button className="px-3 py-1.5 rounded-md border border-rose-600/30 text-rose-700 dark:text-rose-300 text-[11px] font-semibold uppercase tracking-[0.14em] hover:bg-rose-500/5 transition-colors"
                              onClick={() => { const reason = window.prompt(tr('Reason shown to the client:')); if (reason) adminApi.rejectWithdrawal(token, tenantId, w.id, reason).then(loadWithdrawals).catch((e) => alert(e.message)); }}>
                              {tr('Reject')}
                            </button>
                          </>
                        )}
                      </td>
                    </tr>
                  ))}
                  {withdrawals.length === 0 && (
                    <tr><td colSpan={7} className="text-center py-12 text-muted-foreground">{tr('No withdrawal requests')}</td></tr>
                  )}
                </tbody>
              </table>
            </div>
          )}
          {tab === 'billing' && canOpen('billing') && (
            <div className="space-y-6">
              <div className="bg-card rounded-xl border border-border p-6">
                {!billing ? <div className="text-muted-foreground text-sm">{tr('Loading…')}</div> : (
                  <>
                    <div className="flex items-start justify-between gap-6">
                      <div>
                        <div className="text-[10px] font-semibold uppercase tracking-[0.22em] text-orange-600">{tr('Current plan')}</div>
                        <div className="font-serif text-3xl tracking-tight mt-1">{billing.subscription?.plan?.name || tr('No plan')}</div>
                        {billing.subscription && (
                          <div className="text-sm text-muted-foreground mt-1">
                            {formatCurrency(billing.subscription.plan.price_cents)} {tr('/ month')} ·{' '}
                            <span className={billing.subscription.status === 'PAST_DUE' ? 'text-red-500 font-semibold' : billing.subscription.status === 'TRIAL' ? 'text-amber-500' : 'text-green-500'}>{billing.subscription.status}</span>
                            {billing.subscription.trial_ends_at && ` · ${tr('trial ends {date}', { date: new Date(billing.subscription.trial_ends_at).toLocaleDateString() })}`}
                            {billing.subscription.past_due_since && ` · ${tr('payment failing since {date} (suspension after {days} days)', { date: new Date(billing.subscription.past_due_since).toLocaleDateString(), days: billing.grace_days })}`}
                          </div>
                        )}
                      </div>
                    </div>
                    {/* Platform fees are billed off-platform (decision 16 Dec 2026): no payment buttons here. */}
                    <div className="mt-4 text-xs text-muted-foreground bg-secondary/40 rounded-lg px-3 py-2">{tr('Invoices are settled directly with your account manager, outside the platform.')}</div>
                  </>
                )}
              </div>

              <div className="bg-card rounded-xl border border-border overflow-hidden">
                <div className="px-4 py-3 border-b border-border text-xs font-semibold text-muted-foreground uppercase tracking-wider">{tr('Invoices')}</div>
                <table className="w-full text-sm">
                  <tbody>
                    {(billing?.invoices || []).map((inv: any) => (
                      <tr key={inv.id} className="border-b border-border/50 last:border-0">
                        <td className="px-4 py-3 text-xs text-muted-foreground">{new Date(inv.period_start).toLocaleDateString()} → {new Date(inv.period_end).toLocaleDateString()}</td>
                        <td className="px-4 py-3 font-mono font-semibold">{formatCurrency(inv.amount_cents)}</td>
                        <td className="px-4 py-3"><span className={`inline-flex px-2.5 py-0.5 rounded-full text-[10px] font-semibold ${inv.status === 'PAID' ? 'bg-green-500/10 text-green-500' : inv.status === 'OVERDUE' ? 'bg-red-500/10 text-red-500' : 'bg-amber-500/10 text-amber-500'}`}>{inv.status}</span></td>
                        <td className="px-4 py-3 text-right">{inv.hosted_invoice_url && <a href={inv.hosted_invoice_url} target="_blank" rel="noreferrer" className="text-xs text-primary hover:underline">{tr('View')}</a>}</td>
                      </tr>
                    ))}
                    {(!billing || billing.invoices.length === 0) && <tr><td className="text-center py-8 text-muted-foreground" colSpan={4}>{tr('No invoices yet')}</td></tr>}
                  </tbody>
                </table>
              </div>
            </div>
          )}
          {tab === 'team' && canOpen('team') && <TeamTab token={token} tenantId={tenantId} myId={me!.id} />}
          {tab === 'permissions' && canOpen('permissions') && <PermissionsTab token={token} tenantId={tenantId} />}
          {tab === 'transactions' && (
            <div className="bg-card rounded-xl border border-border overflow-hidden">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-border bg-secondary/30">
                    <th className="text-left px-4 py-3 text-xs font-semibold text-muted-foreground uppercase tracking-wider">{tr('Client')}</th>
                    <th className="text-left px-4 py-3 text-xs font-semibold text-muted-foreground uppercase tracking-wider">{tr('Type')}</th>
                    <th className="text-right px-4 py-3 text-xs font-semibold text-muted-foreground uppercase tracking-wider">{tr('Amount')}</th>
                    <th className="text-left px-4 py-3 text-xs font-semibold text-muted-foreground uppercase tracking-wider">{tr('Description')}</th>
                    <th className="text-left px-4 py-3 text-xs font-semibold text-muted-foreground uppercase tracking-wider">{tr('Date')}</th>
                  </tr>
                </thead>
                <tbody>
                  {transactions.map((t: any) => (
                    <tr key={t.id} className="border-b border-border/50 hover:bg-secondary/10 transition-colors">
                      <td className="px-4 py-3 font-medium">{t.user_name || t.user?.name || t.account_id?.substring(0, 8) || '-'}</td>
                      <td className="px-4 py-3">
                        <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[10px] font-semibold ${
                          t.type === 'DEPOSIT' ? 'bg-green-500/10 text-green-500' :
                          t.type === 'WITHDRAWAL' ? 'bg-amber-500/10 text-amber-500' :
                          'bg-secondary text-muted-foreground'
                        }`}>{t.type}</span>
                      </td>
                      <td className={`px-4 py-3 text-right font-mono font-semibold ${
                        t.type === 'DEPOSIT' ? 'text-green-500' : 'text-amber-500'
                      }`}>
                        {t.type === 'DEPOSIT' ? '+' : '-'}{formatCurrency(typeof t.amount === 'string' ? parseFloat(t.amount) : (t.amount ?? 0))}
                      </td>
                      <td className="px-4 py-3 text-xs text-muted-foreground">{t.description || '-'}</td>
                      <td className="px-4 py-3 text-xs text-muted-foreground">{t.created_at ? new Date(t.created_at).toLocaleString() : '-'}</td>
                    </tr>
                  ))}
                  {transactions.length === 0 && (
                    <tr><td colSpan={5} className="text-center py-12 text-muted-foreground">{tr('No transactions found')}</td></tr>
                  )}
                </tbody>
              </table>
            </div>
          )}
          </>}
        </div>
        {/* 30 Dec 2026 — unified console: CRM screens render in-place next
            to the Back Office content. The admin sidebar stays visible on
            the left, the content area becomes the CrmWorkspace. One page,
            one URL (?tab=crm-…), one menu. Rendered outside the padded
            back-office wrapper so the CRM uses its own paddings and width. */}
        {isLoggedIn && token && typeof tab === 'string' && tab.startsWith('crm-') && (
          <CrmWorkspace
            token={token}
            tenantId={tenantId}
            admin={{ email }}
            tab={tab.slice('crm-'.length) as CrmTabKey}
            setTab={(t) => setTab(`crm-${t}` as TabKey)}
            lang={uiLang as Lang}
            T={crmT}
            setMobileMenu={setMobileMenu}
            onBrandSwitch={handleBrandSwitch}
          />
        )}
      </main>
    </div>
    </div>
  );
}

// ─── Stat Card Component ───
/**
 * Design refresh (30/12/2026) — editorial stat card.
 *
 * Replaces the generic "coloured icon chip + dashboard number" layout with
 * the presentation page's StatMini shape: tiny uppercase tracked label on
 * top, serif figure below in brand face, muted sublabel. Chrome gets
 * reduced to a hairline + a 2px orange top-rule as the visual anchor,
 * so the number is what reads first.
 */
function StatCard({ label, value, icon, color }: { label: string; value: string; icon: string; color: string }) {
  // The accent remains semantic for status cards (blocked, closed…), but
  // defaults to the brand orange so a wall of them reads as one system.
  const iconColor: Record<string, string> = {
    blue: 'text-orange-600',
    green: 'text-emerald-600 dark:text-emerald-400',
    amber: 'text-orange-600',
    purple: 'text-orange-600',
    red: 'text-rose-600 dark:text-rose-400',
  };
  return (
    <div className="relative bg-card border border-border rounded-xl p-5 pt-6">
      <span aria-hidden className="absolute left-5 right-5 top-0 h-[2px] bg-orange-600/80" />
      <div className="flex items-start justify-between gap-3">
        <div className="text-[10px] font-semibold uppercase tracking-[0.18em] text-muted-foreground">{label}</div>
        <svg className={`w-4 h-4 shrink-0 ${iconColor[color] || iconColor.blue}`} fill="none" viewBox="0 0 24 24" stroke="currentColor">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d={icon} />
        </svg>
      </div>
      <div className="font-serif text-4xl tracking-tight tabular-nums mt-2 text-foreground">{value}</div>
    </div>
  );
}
