'use client';
import { useState, useEffect, useCallback } from 'react';
import { superAdminApi } from '@/lib/api';
import { useThemeStore } from '@/stores/theme-store';
import { SuperAdminTwoFactor } from '@/components/superadmin/two-factor';
import { useConsoleSession } from '@/hooks/use-console-session';
import { tr } from '@/lib/tr';
import { useClientLanguage, LanguageSwitch } from '@/stores/language-store';
import { BrokerWizard } from '@/components/superadmin/broker-wizard';
import { TenantDomainsModal } from '@/components/superadmin/tenant-domains-modal';
import { EditBrokerModal, AddBrandModal, EditBrandModal, ManageBrokerAdminsModal, type BrokerForEdit, type BrandForEdit } from '@/components/superadmin/broker-brand-editor';

export default function SuperAdminPage() {
  useClientLanguage(); // EN / FR toggle, applied to tr() for this render
  const [token, setToken] = useState('');
  const [isLoggedIn, setIsLoggedIn] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [code, setCode] = useState('');
  const [needsCode, setNeedsCode] = useState(false);
  const [twoFactorOn, setTwoFactorOn] = useState(true);
  // A page refresh keeps the session (tab-scoped, until the token expires).
  const session = useConsoleSession('superadmin', (s) => {
    setToken(s.token);
    setTwoFactorOn(s.totpEnabled !== false);
    setIsLoggedIn(true);
  });
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [copiedId, setCopiedId] = useState('');

  const [tenants, setTenants] = useState<any[]>([]);
  const [monitoring, setMonitoring] = useState<any>(null);
  const [tab, setTab] = useState<'tenants' | 'monitoring' | 'create' | 'settings' | 'analytics' | 'billing' | 'audit'>('tenants');
  const [togglingTenant, setTogglingTenant] = useState('');
  // Hard-delete modal state — deleteTarget is the tenant row being wiped,
  // deleteConfirm is what the user typed; the Delete button stays disabled
  // until deleteConfirm matches deleteTarget.slug exactly.
  const [deleteTarget, setDeleteTarget] = useState<any>(null);
  const [deleteConfirm, setDeleteConfirm] = useState('');
  const [deletingTenant, setDeletingTenant] = useState(false);
  // Phase 2a — which broker has its Domains modal open.
  const [domainsTarget, setDomainsTarget] = useState<any>(null);
  // 29/12/2026 — post-creation editors.
  const [editBrokerTarget, setEditBrokerTarget] = useState<BrokerForEdit | null>(null);
  const [addBrandTarget, setAddBrandTarget] = useState<{ id: string; name: string } | null>(null);
  const [editBrandTarget, setEditBrandTarget] = useState<BrandForEdit | null>(null);
  // Follow-up to #155 — emergency admin recovery, surfaced per broker.
  const [manageAdminsTarget, setManageAdminsTarget] = useState<{ id: string; name: string } | null>(null);
  const [analytics, setAnalytics] = useState<any[]>([]);
  const [plans, setPlans] = useState<any[]>([]);
  const [invoices, setInvoices] = useState<any[]>([]);
  const [auditLogs, setAuditLogs] = useState<any[]>([]);
  const [assignPlan, setAssignPlan] = useState({ tenant_id: '', plan_id: '', trial: false });

  const [newTenant, setNewTenant] = useState({
    name: '', domain: '', slug: '', execution_mode: 'B_BOOK',
    admin_email: '', admin_password: '', admin_name: '', plan_id: '', trial: true });

  const [settings, setSettings] = useState({
    platform_name: 'TradeXLabel',
    default_execution_mode: 'B_BOOK',
    max_leverage: '500',
    jwt_expiry: '24h',
  });

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    try {
      const data = await superAdminApi.login({ email, password, ...(needsCode ? { code } : {}) });
      // Security hardening: password accepted, second factor required.
      if (data.requires_2fa) {
        setNeedsCode(true);
        setCode('');
        return;
      }
      // Security hardening (28/12/2026): SUPERADMIN_REQUIRE_2FA forces TOTP
      // enrollment before any business endpoint is reachable. The server
      // issues a short-lived enrollment token; we drop the user straight into
      // the Settings tab's TwoFactor component and force a re-login after.
      if (data.requires_totp_enrollment) {
        setToken(data.enrollment_token);
        setTwoFactorOn(false);
        setIsLoggedIn(true);
        setTab('settings');
        setError(tr('Enroll TOTP to continue — this is a one-time step.'));
        return;
      }
      setToken(data.token);
      setTwoFactorOn(Boolean(data.superadmin?.totp_enabled));
      setIsLoggedIn(true);
      session.save({ token: data.token, totpEnabled: Boolean(data.superadmin?.totp_enabled) });
    } catch (err: any) {
      setError(err.message);
    }
  };

  const refreshData = useCallback(() => {
    if (!token) return;
    superAdminApi.getTenants(token).then(setTenants).catch(() => {});
    superAdminApi.getMonitoring(token).then(setMonitoring).catch(() => {});
    superAdminApi.getAnalytics(token).then(setAnalytics).catch(() => {});
    superAdminApi.getPlans(token).then(setPlans).catch(() => {});
    superAdminApi.getInvoices(token).then(setInvoices).catch(() => {});
    superAdminApi.getAuditLogs(token).then(setAuditLogs).catch(() => {});
  }, [token]);

  useEffect(() => {
    if (!isLoggedIn) return;
    refreshData();
  }, [isLoggedIn, refreshData]);

  const handleToggleTenant = async (tenant: any) => {
    setTogglingTenant(tenant.id);
    setError('');
    try {
      await superAdminApi.updateTenant(token, tenant.id, { is_active: !tenant.is_active });
      const data = await superAdminApi.getTenants(token);
      setTenants(data);
      setSuccess(tr(tenant.is_active ? 'Broker "{name}" disabled successfully' : 'Broker "{name}" enabled successfully', { name: tenant.name }));
      setTimeout(() => setSuccess(''), 3000);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setTogglingTenant('');
    }
  };

  const [deleteError, setDeleteError] = useState('');
  const handleDeleteTenant = async () => {
    if (!deleteTarget || deleteConfirm !== deleteTarget.slug) return;
    setDeletingTenant(true);
    setDeleteError('');
    try {
      await superAdminApi.deleteTenant(token, deleteTarget.id, deleteTarget.slug);
      const data = await superAdminApi.getTenants(token);
      setTenants(data);
      setSuccess(tr('Broker "{name}" deleted permanently', { name: deleteTarget.name }));
      setTimeout(() => setSuccess(''), 4000);
      setDeleteTarget(null);
      setDeleteConfirm('');
    } catch (err: any) {
      // Keep the modal open and show the server's reason inline, so the
      // operator sees why the delete failed rather than a silent close.
      setDeleteError(err?.message || tr('Delete failed'));
    } finally {
      setDeletingTenant(false);
    }
  };

  const handleCopyId = (id: string) => {
    navigator.clipboard.writeText(id).then(() => {
      setCopiedId(id);
      setTimeout(() => setCopiedId(''), 2000);
    });
  };

  const handleCreateTenant = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    try {
      await superAdminApi.createTenant(token, { ...newTenant, plan_id: newTenant.plan_id || undefined });
      const data = await superAdminApi.getTenants(token);
      setTenants(data);
      setSuccess(tr('Broker created successfully!'));
      setTimeout(() => setSuccess(''), 3000);
      setTab('tenants');
      setNewTenant({ name: '', domain: '', slug: '', execution_mode: 'B_BOOK', admin_email: '', admin_password: '', admin_name: '', plan_id: '', trial: true });
    } catch (err: any) {
      setError(err.message);
    }
  };

  if (!isLoggedIn) {
    return (
      <div className="min-h-screen flex bg-background">
        {/* Left branding — editorial dark warm-stone */}
        <div className="relative hidden overflow-hidden lg:flex lg:w-[480px] xl:w-[540px]">
          <img
            src="/brand/hero/trader-desk.webp"
            alt=""
            aria-hidden
          loading="lazy"
          decoding="async"
            className="absolute inset-0 h-full w-full object-cover"
          />
          {/* Two-layer overlay so the hero photo stays visible up top while
              the text block below sits on a near-opaque base. 29/12/2026 —
              the single diagonal gradient left the headline white-on-bright
              and hard to read. */}
          <div className="absolute inset-0 bg-stone-950/55" />
          <div className="absolute inset-x-0 bottom-0 h-2/3 bg-gradient-to-t from-stone-950 via-stone-950/95 to-transparent" />
          <div className="relative z-10 flex w-full flex-col justify-between p-10 text-stone-50">
            <div>
              <div className="flex items-center gap-3">
                <div className="relative flex h-11 w-11 items-center justify-center rounded-md bg-stone-950 ring-1 ring-stone-700">
                  <span className="font-serif text-[17px] font-medium leading-none tracking-tight text-stone-50">
                    T<span className="text-orange-500">X</span>
                  </span>
                  <span className="absolute -bottom-0.5 -right-0.5 h-1.5 w-1.5 rounded-full bg-orange-500" />
                </div>
                <div>
                  <span className="block font-serif text-xl tracking-tight">TradeXLabel</span>
                  <span className="text-[10px] font-semibold uppercase tracking-[0.22em] text-orange-500">SuperAdmin</span>
                </div>
              </div>
            </div>
            <div className="space-y-5 drop-shadow-[0_2px_8px_rgba(0,0,0,0.6)]">
              <h2 className="font-serif text-4xl leading-[1.05] tracking-tight text-white xl:text-5xl">
                {tr('Platform')}
                <br />
                <span className="italic text-orange-400">{tr('Control Center')}</span>.
              </h2>
              <p className="max-w-sm text-sm leading-relaxed text-stone-200">
                {tr('Manage brokers, monitor system health, and configure the entire platform from a single dashboard.')}
              </p>
            </div>
            <p className="text-[10px] uppercase tracking-[0.25em] text-stone-400">TradeXLabel Platform v1.0</p>
          </div>
        </div>

        {/* Login */}
        <div className="flex-1 flex items-center justify-center p-6">
          <div className="w-full max-w-sm">
            <div className="flex justify-end mb-4">
              <LanguageSwitch />
            </div>
            <div className="mb-10 hidden lg:block">
              <h1 className="font-serif text-4xl leading-tight tracking-tight text-foreground">SuperAdmin</h1>
              <p className="mt-2 text-sm text-muted-foreground">{tr('Platform-level administration')}</p>
            </div>
            <form onSubmit={handleLogin} className="space-y-4">
              <div>
                <label className="text-xs text-muted-foreground font-medium block mb-1.5">{tr('Email')}</label>
                <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} required
                  className="w-full bg-card border border-border rounded-lg text-sm px-3.5 py-2.5 text-foreground focus:outline-none focus:ring-2 focus:ring-primary/30 transition" />
              </div>
              <div>
                <label className="text-xs text-muted-foreground font-medium block mb-1.5">{tr('Password')}</label>
                <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} required
                  className="w-full bg-card border border-border rounded-lg text-sm px-3.5 py-2.5 text-foreground focus:outline-none focus:ring-2 focus:ring-primary/30 transition" />
              </div>
              {needsCode && (
                <div>
                  <label htmlFor="sa-login-code" className="text-xs text-muted-foreground font-medium block mb-1.5">{tr('2FA code or backup code')}</label>
                  <input id="sa-login-code" autoFocus autoComplete="one-time-code" value={code} onChange={(e) => setCode(e.target.value.trim())} required
                    className="w-full bg-card border border-border rounded-lg text-sm px-3.5 py-2.5 text-foreground focus:outline-none focus:ring-2 focus:ring-primary/30 transition tracking-widest" />
                </div>
              )}
              {error && <div className="text-xs text-sell bg-sell/10 border border-sell/20 rounded-lg px-3.5 py-2.5">{error}</div>}
              <button type="submit"
                className="w-full rounded-full bg-orange-600 px-6 py-3 text-sm font-semibold text-white transition hover:bg-orange-700 active:scale-[0.98]">
                {tr('Sign In')}
              </button>
            </form>
          </div>
        </div>
      </div>
    );
  }

  const TABS = [
    { key: 'tenants' as const, label: tr('Brokers'), icon: 'M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16m14 0h2m-2 0h-5m-9 0H3m2 0h5M9 7h1m-1 4h1m4-4h1m-1 4h1m-5 10v-5a1 1 0 011-1h2a1 1 0 011 1v5m-4 0h4' },
    { key: 'analytics' as const, label: tr('Analytics'), icon: 'M16 8v8m-4-5v5m-4-2v2m-2 4h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z' },
    { key: 'billing' as const, label: tr('Billing'), icon: 'M3 10h18M7 15h1m4 0h1m-7 4h12a3 3 0 003-3V8a3 3 0 00-3-3H6a3 3 0 00-3 3v8a3 3 0 003 3z' },
    { key: 'monitoring' as const, label: tr('Monitoring'), icon: 'M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z' },
    { key: 'audit' as const, label: tr('Audit Log'), icon: 'M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z' },
    { key: 'create' as const, label: tr('New Broker'), icon: 'M12 6v6m0 0v6m0-6h6m-6 0H6' },
    { key: 'settings' as const, label: tr('Settings'), icon: 'M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.066 2.573c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.573 1.066c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 00-1.066-2.573c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065z M15 12a3 3 0 11-6 0 3 3 0 016 0z' },
  ];

  const totalUsers = tenants.reduce((sum: number, t: any) => sum + (t.user_count || 0), 0);
  const totalBalance = tenants.reduce((sum: number, t: any) => sum + (t.total_balance || 0), 0);
  const activeBrokers = tenants.filter((t: any) => t.is_active);

  return (
    <div className="min-h-screen flex bg-background">
      {/* Sidebar */}
      <div className="w-[220px] surface-sidebar flex flex-col shrink-0 no-select">
        <div className="relative px-5 py-5 sidebar-border border-b">
          <div className="absolute inset-x-0 top-0 h-[2px] bg-orange-600" />
          <div className="flex items-center gap-2.5">
            <div className="relative w-9 h-9 rounded-md bg-stone-950 flex items-center justify-center">
              <span className="font-serif text-[15px] font-medium leading-none tracking-tight text-stone-50">
                T<span className="text-orange-500">X</span>
              </span>
              <span className="absolute -bottom-0.5 -right-0.5 h-1.5 w-1.5 rounded-full bg-orange-500" />
            </div>
            <div>
              <span className="font-serif text-[17px] block leading-none tracking-tight">TradeXLabel</span>
              <span className="mt-1 block text-[9px] font-semibold uppercase tracking-[0.22em] text-orange-600">SuperAdmin</span>
            </div>
          </div>
        </div>

        <nav className="flex-1 py-4 px-3 space-y-1">
          {TABS.map((t) => (
            <button
              key={t.key}
              onClick={() => setTab(t.key)}
              className={`w-full flex items-center gap-2.5 px-3 py-2.5 rounded-lg text-[13px] font-medium transition-all ${
                tab === t.key ? 'sidebar-active' : 'sidebar-muted sidebar-hover'
              }`}
            >
              <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d={t.icon} />
              </svg>
              {t.label}
            </button>
          ))}
        </nav>

        <div className="px-3 py-3 sidebar-border border-t space-y-2">
          <div className="flex justify-center">
            <LanguageSwitch />
          </div>
          <ThemeToggle />
          <button onClick={() => { session.clear(); setToken(''); setIsLoggedIn(false); }}
            className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-[11px] text-red-400/70 hover:text-red-400 hover:bg-red-500/10 transition-colors">
            <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M17 16l4-4m0 0l-4-4m4 4H7m6 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h4a3 3 0 013 3v1" />
            </svg>
            {tr('Sign Out')}
          </button>
        </div>
      </div>

      {/* Main */}
      <main className="flex-1 overflow-y-auto">
        <div className="p-8 max-w-6xl">
          <div className="mb-8 border-t-[2px] border-orange-600 pt-5">
            <div className="text-[10px] font-semibold uppercase tracking-[0.22em] text-orange-600 mb-2">{tr('Platform')} · SuperAdmin</div>
            <h1 className="font-serif italic text-5xl tracking-tight leading-[1] text-foreground">{TABS.find(t => t.key === tab)?.label}</h1>
            <p className="text-sm text-muted-foreground mt-1">
              {tab === 'tenants' && tr('All registered brokers on the platform')}
              {tab === 'monitoring' && tr('System health and performance metrics')}
              {tab === 'create' && tr('Register a new broker on the platform')}
              {tab === 'settings' && tr('Platform configuration and defaults')}
            </p>
          </div>

          {!twoFactorOn && tab !== 'settings' && (
            <div role="status" className="mb-6 flex flex-wrap items-center justify-between gap-3 text-sm text-sell bg-sell/10 border border-sell/20 rounded-lg px-4 py-3">
              <span>{tr('Two-factor authentication is not enabled on this superadmin account.')}</span>
              <button type="button" onClick={() => setTab('settings')} className="font-semibold underline">{tr('Enable it in Settings')}</button>
            </div>
          )}
          {success && (
            <div className="mb-6 text-sm text-buy bg-buy/10 border border-buy/20 rounded-lg px-4 py-3">{success}</div>
          )}
          {error && tab !== 'create' && (
            <div className="mb-6 text-xs text-sell bg-sell/10 border border-sell/20 rounded-lg px-3.5 py-2.5">{error}</div>
          )}

          {/* =================== BROKERS TAB =================== */}
          {tab === 'tenants' && (
            <div className="space-y-5">
              {/* Summary cards */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div className="relative bg-card rounded-xl border border-border p-5 pt-6 overflow-hidden">
                  <div className="absolute top-0 left-0 h-[2px] w-full bg-orange-600/80" />
                  <div className="text-[10px] uppercase tracking-[0.18em] text-muted-foreground">{tr('Total Brokers')}</div>
                  <div className="font-serif text-3xl tracking-tight tabular-nums mt-2 price-value">{tenants.length}</div>
                  <div className="text-[10px] uppercase tracking-[0.14em] text-muted-foreground mt-1">{tr('{n} active', { n: activeBrokers.length })}</div>
                </div>
                <div className="relative bg-card rounded-xl border border-border p-5 pt-6 overflow-hidden">
                  <div className="absolute top-0 left-0 h-[2px] w-full bg-orange-600/80" />
                  <div className="text-[10px] uppercase tracking-[0.18em] text-muted-foreground">{tr('Total Users')}</div>
                  <div className="font-serif text-3xl tracking-tight tabular-nums mt-2 price-value">{totalUsers.toLocaleString()}</div>
                  <div className="text-[10px] uppercase tracking-[0.14em] text-muted-foreground mt-1">{tr('across all brokers')}</div>
                </div>
                <div className="relative bg-card rounded-xl border border-border p-5 pt-6 overflow-hidden">
                  <div className="absolute top-0 left-0 h-[2px] w-full bg-emerald-600/80" />
                  <div className="text-[10px] uppercase tracking-[0.18em] text-muted-foreground">{tr('Total Balance')}</div>
                  <div className="font-serif text-3xl tracking-tight tabular-nums mt-2 price-value">${(totalBalance / 100).toLocaleString(undefined, { minimumFractionDigits: 2 })}</div>
                  <div className="text-[10px] uppercase tracking-[0.14em] text-muted-foreground mt-1">{tr('platform-wide')}</div>
                </div>
              </div>

              {/* Brokers table */}
              {/* overflow-x-auto so the actions column stays reachable
                  after the Modifier / Add brand buttons widened the row
                  past the available width on 1440px viewports. */}
              <div className="bg-card rounded-xl border border-border overflow-x-auto">
                <table className="w-full text-sm min-w-[980px]">
                  <thead>
                    <tr className="border-b border-border bg-secondary/30">
                      <th className="text-left px-4 py-3 text-xs font-semibold text-muted-foreground uppercase tracking-wider">{tr('Name')}</th>
                      <th className="text-left px-4 py-3 text-xs font-semibold text-muted-foreground uppercase tracking-wider">{tr('Slug')}</th>
                      <th className="text-left px-4 py-3 text-xs font-semibold text-muted-foreground uppercase tracking-wider">{tr('Mode')}</th>
                      <th className="text-center px-4 py-3 text-xs font-semibold text-muted-foreground uppercase tracking-wider">{tr('Users')}</th>
                      <th className="text-right px-4 py-3 text-xs font-semibold text-muted-foreground uppercase tracking-wider">{tr('Balance')}</th>
                      <th className="text-center px-4 py-3 text-xs font-semibold text-muted-foreground uppercase tracking-wider">{tr('Status')}</th>
                      <th className="text-center px-4 py-3 text-xs font-semibold text-muted-foreground uppercase tracking-wider">{tr('Actions')}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {(() => {
                      // Option C (28/12/2026): group brands by their parent broker.
                      // Falls back to a synthetic "unassigned" group for any legacy
                      // tenant that has no broker_id — the migration backfills them,
                      // but this keeps the UI honest if one slips through.
                      const groups = new Map<string, { label: string; rows: any[] }>();
                      for (const t of tenants as any[]) {
                        const key = t.broker?.id ?? `__unassigned_${t.id}`;
                        const label = t.broker?.name ?? t.name;
                        const g = groups.get(key);
                        if (g) g.rows.push(t);
                        else groups.set(key, { label, rows: [t] });
                      }
                      const out: React.ReactNode[] = [];
                      for (const [key, g] of Array.from(groups.entries())) {
                        if (g.rows.length > 1 || g.rows[0]?.broker) {
                          const brokerInfo = g.rows[0]?.broker;
                          out.push(
                            <tr key={`hdr_${key}`} className="bg-orange-500/5">
                              <td colSpan={7} className="px-4 py-2">
                                <div className="flex items-center justify-between gap-3">
                                  <div className="text-[11px] font-semibold uppercase tracking-[0.18em] text-orange-600">
                                    {g.label} <span className="ml-2 text-muted-foreground/80 tracking-normal normal-case">· {g.rows.length} {tr(g.rows.length === 1 ? 'brand' : 'brands')}</span>
                                  </div>
                                  {brokerInfo && (
                                    <div className="flex items-center gap-1.5">
                                      <button
                                        onClick={() => setEditBrokerTarget(brokerInfo)}
                                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-medium bg-secondary/50 text-muted-foreground hover:bg-secondary hover:text-foreground transition-all"
                                        title={tr('Edit broker')}
                                      >
                                        <svg className="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15.232 5.232l3.536 3.536m-2.036-5.036a2.5 2.5 0 113.536 3.536L6.5 21.036H3v-3.572L16.732 3.732z" />
                                        </svg>
                                        <span className="hidden xl:inline">{tr('Edit broker')}</span>
                                      </button>
                                      <button
                                        onClick={() => setManageAdminsTarget({ id: brokerInfo.id, name: brokerInfo.name })}
                                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-medium bg-secondary/50 text-muted-foreground hover:bg-secondary hover:text-foreground transition-all"
                                        title={tr('Manage broker admins (emergency recovery)')}
                                      >
                                        <svg className="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4.354a4 4 0 110 5.292M15 21H3v-1a6 6 0 0112 0v1zm0 0h6v-1a6 6 0 00-9-5.197M13 7a4 4 0 11-8 0 4 4 0 018 0z" />
                                        </svg>
                                        <span className="hidden xl:inline">{tr('Admins')}</span>
                                      </button>
                                      <button
                                        onClick={() => setAddBrandTarget(brokerInfo)}
                                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-medium bg-orange-500/15 text-orange-600 hover:bg-orange-500/25 transition-all"
                                        title={tr('Add brand')}
                                      >
                                        <svg className="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
                                        </svg>
                                        <span className="hidden xl:inline">{tr('Add brand')}</span>
                                      </button>
                                    </div>
                                  )}
                                </div>
                              </td>
                            </tr>,
                          );
                        }
                        for (const t of g.rows) out.push((
                          <tr key={t.id} className="border-b border-border/50 hover:bg-secondary/10 transition-colors">
                            <td className="px-4 py-3">
                              <div className={`font-semibold ${t.broker ? 'pl-4' : ''}`}>{t.broker && <span className="mr-1 text-muted-foreground">↳</span>}{t.name}</div>
                              <div className="text-[10px] text-muted-foreground">{t.domain}</div>
                            </td>
                        <td className="px-4 py-3 text-muted-foreground">{t.slug}</td>
                        <td className="px-4 py-3">
                          <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[10px] font-semibold ${
                            t.execution_mode === 'A_BOOK' ? 'bg-green-500/10 text-green-500' :
                            t.execution_mode === 'B_BOOK' ? 'bg-orange-500/10 text-orange-500' : 'bg-amber-500/10 text-amber-500'
                          }`}>{t.execution_mode}</span>
                        </td>
                        <td className="px-4 py-3 text-center font-medium">{t.user_count ?? 0}</td>
                        <td className="px-4 py-3 text-right font-mono text-xs">${((t.total_balance || 0) / 100).toLocaleString(undefined, { minimumFractionDigits: 2 })}</td>
                        <td className="px-4 py-3 text-center">
                          <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[10px] font-semibold ${
                            t.is_active ? 'bg-green-500/10 text-green-500' : 'bg-red-500/10 text-red-500'
                          }`}>{t.is_active ? tr('Active') : tr('Inactive')}</span>
                        </td>
                        <td className="px-4 py-3 text-center">
                          <div className="flex items-center justify-center gap-1.5">
                            {/* Compact action row: icon + label on ≥xl, icon-only
                                below so 5 buttons fit on a 1440px viewport. */}
                            <button
                              onClick={() => handleToggleTenant(t)}
                              disabled={togglingTenant === t.id}
                              title={t.is_active ? tr('Disable') : tr('Enable')}
                              className={`inline-flex items-center gap-1 px-2 py-1.5 rounded-lg text-[11px] font-medium transition-all ${
                                t.is_active
                                  ? 'bg-red-500/10 text-red-400 hover:bg-red-500/20'
                                  : 'bg-green-500/10 text-green-400 hover:bg-green-500/20'
                              } ${togglingTenant === t.id ? 'opacity-50 cursor-not-allowed' : ''}`}
                            >
                              {togglingTenant === t.id ? (
                                <svg className="w-3 h-3 animate-spin" viewBox="0 0 24 24" fill="none">
                                  <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                                  <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
                                </svg>
                              ) : (
                                <svg className="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d={t.is_active ? 'M18.364 18.364A9 9 0 005.636 5.636m12.728 12.728A9 9 0 015.636 5.636m12.728 12.728L5.636 5.636' : 'M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z'} />
                                </svg>
                              )}
                              <span className="hidden xl:inline">{t.is_active ? tr('Disable') : tr('Enable')}</span>
                            </button>
                            <button
                              onClick={() => handleCopyId(t.id)}
                              title={copiedId === t.id ? tr('Copied') : tr('Copy ID')}
                              className="inline-flex items-center gap-1 px-2 py-1.5 rounded-lg text-[11px] font-medium bg-secondary/50 text-muted-foreground hover:bg-secondary hover:text-foreground transition-all"
                            >
                              <svg className="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d={copiedId === t.id ? 'M5 13l4 4L19 7' : 'M8 16H6a2 2 0 01-2-2V6a2 2 0 012-2h8a2 2 0 012 2v2m-6 12h8a2 2 0 002-2v-8a2 2 0 00-2-2h-8a2 2 0 00-2 2v8a2 2 0 002 2z'} />
                              </svg>
                              <span className="hidden xl:inline">{copiedId === t.id ? tr('Copied') : tr('Copy ID')}</span>
                            </button>
                            <button
                              onClick={() => setDomainsTarget(t)}
                              title={tr('Manage domains')}
                              className="inline-flex items-center gap-1 px-2 py-1.5 rounded-lg text-[11px] font-medium bg-secondary/50 text-muted-foreground hover:bg-secondary hover:text-foreground transition-all"
                            >
                              <svg className="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 12a9 9 0 11-18 0 9 9 0 0118 0zM3.6 9h16.8M3.6 15h16.8M11.5 3a17 17 0 000 18M12.5 3a17 17 0 010 18" />
                              </svg>
                              <span className="hidden xl:inline">{tr('Domains')}</span>
                            </button>
                            <button
                              onClick={() => setEditBrandTarget(t)}
                              title={tr('Edit brand')}
                              className="inline-flex items-center gap-1 px-2 py-1.5 rounded-lg text-[11px] font-medium bg-secondary/50 text-muted-foreground hover:bg-secondary hover:text-foreground transition-all"
                            >
                              <svg className="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15.232 5.232l3.536 3.536m-2.036-5.036a2.5 2.5 0 113.536 3.536L6.5 21.036H3v-3.572L16.732 3.732z" />
                              </svg>
                              <span className="hidden xl:inline">{tr('Edit')}</span>
                            </button>
                            <button
                              onClick={() => { setDeleteTarget(t); setDeleteConfirm(''); }}
                              title={tr('Delete broker permanently')}
                              className="inline-flex items-center gap-1 px-2 py-1.5 rounded-lg text-[11px] font-medium bg-red-600/15 text-red-500 hover:bg-red-600/25 transition-all"
                            >
                              <svg className="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6M1 7h22M9 7V3h6v4" />
                              </svg>
                              <span className="hidden xl:inline">{tr('Delete')}</span>
                            </button>
                          </div>
                        </td>
                      </tr>
                        ));
                      }
                      return out;
                    })()}
                    {tenants.length === 0 && (
                      <tr><td colSpan={7} className="text-center py-12 text-muted-foreground">{tr('No brokers registered')}</td></tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* =================== MONITORING TAB =================== */}
          {tab === 'monitoring' && monitoring && (
            <div className="space-y-6">
              {/* Top stats row */}
              <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
                <div className="relative bg-card rounded-xl border border-border p-5 pt-6 overflow-hidden">
                  <div className="absolute top-0 left-0 h-[2px] w-full bg-orange-600/80" />
                  <div className="text-[10px] uppercase tracking-[0.18em] text-muted-foreground">{tr('Total Brokers')}</div>
                  <div className="font-serif text-3xl tracking-tight tabular-nums mt-2 price-value">{monitoring.total_tenants}</div>
                </div>

                <div className="relative bg-card rounded-xl border border-border p-5 pt-6 overflow-hidden">
                  <div className="absolute top-0 left-0 h-[2px] w-full bg-amber-600/80" />
                  <div className="text-[10px] uppercase tracking-[0.18em] text-muted-foreground">{tr('Total Users')}</div>
                  <div className="font-serif text-3xl tracking-tight tabular-nums mt-2 price-value">{totalUsers.toLocaleString()}</div>
                </div>

                <div className="relative bg-card rounded-xl border border-border p-5 pt-6 overflow-hidden">
                  <div className="absolute top-0 left-0 h-[2px] w-full bg-emerald-600/80" />
                  <div className="flex items-center gap-2 mb-1">
                    <div className="w-1.5 h-1.5 rounded-full bg-emerald-500 pulse-live" />
                    <span className="text-[10px] uppercase tracking-[0.18em] text-emerald-700 dark:text-emerald-400">{tr('Online')}</span>
                  </div>
                  <div className="text-[10px] uppercase tracking-[0.18em] text-muted-foreground">{tr('Server Uptime')}</div>
                  <div className="font-serif text-3xl tracking-tight tabular-nums mt-2 price-value">{formatUptime(monitoring.uptime)}</div>
                </div>

                <div className="relative bg-card rounded-xl border border-border p-5 pt-6 overflow-hidden">
                  <div className="absolute top-0 left-0 h-[2px] w-full bg-sky-600/80" />
                  <div className="text-[10px] uppercase tracking-[0.18em] text-muted-foreground">{tr('Since Last Restart')}</div>
                  <div className="font-serif text-3xl tracking-tight tabular-nums mt-2 price-value">{formatUptime(monitoring.uptime)}</div>
                </div>
              </div>

              {/* CPU & Memory progress bars */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                <div className="bg-card rounded-xl border border-border p-5">
                  <div className="flex items-center justify-between mb-3">
                    <div className="flex items-center gap-2">
                      <div className="w-8 h-8 rounded-lg bg-amber-500/10 flex items-center justify-center">
                        <svg className="w-4 h-4 text-amber-500" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M9 3v2m6-2v2M9 19v2m6-2v2M5 9H3m2 6H3m18-6h-2m2 6h-2M7 19h10a2 2 0 002-2V7a2 2 0 00-2-2H7a2 2 0 00-2 2v10a2 2 0 002 2zM9 9h6v6H9V9z" />
                        </svg>
                      </div>
                      <span className="text-sm font-semibold text-foreground">{tr('Memory Usage')}</span>
                    </div>
                    <span className="text-xs font-mono text-muted-foreground">
                      {(monitoring.memory?.heapUsed / 1024 / 1024).toFixed(0)} / {(monitoring.memory?.heapTotal / 1024 / 1024).toFixed(0)} MB
                    </span>
                  </div>
                  <div className="h-3 rounded-full bg-secondary overflow-hidden">
                    <div className="h-full rounded-full bg-orange-600 transition-all" style={{
                      width: `${Math.min(100, (monitoring.memory?.heapUsed / monitoring.memory?.heapTotal) * 100)}%`
                    }} />
                  </div>
                  <div className="text-[10px] text-muted-foreground mt-2">
                    {tr('{used}% used - RSS: {rss} MB', { used: Math.round((monitoring.memory?.heapUsed / monitoring.memory?.heapTotal) * 100), rss: (monitoring.memory?.rss / 1024 / 1024).toFixed(0) })}
                  </div>
                </div>

                <div className="bg-card rounded-xl border border-border p-5">
                  <div className="flex items-center justify-between mb-3">
                    <div className="flex items-center gap-2">
                      <div className="w-8 h-8 rounded-lg bg-orange-500/10 flex items-center justify-center">
                        <svg className="w-4 h-4 text-orange-500" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M9 3v2m6-2v2M9 19v2m6-2v2M5 9H3m2 6H3m18-6h-2m2 6h-2M7 19h10a2 2 0 002-2V7a2 2 0 00-2-2H7a2 2 0 00-2 2v10a2 2 0 002 2zM9 9h6v6H9V9z" />
                        </svg>
                      </div>
                      <span className="text-sm font-semibold text-foreground">{tr('CPU / External Memory')}</span>
                    </div>
                    <span className="text-xs font-mono text-muted-foreground">
                      {tr('{ext} MB ext', { ext: (monitoring.memory?.external / 1024 / 1024).toFixed(1) })}
                    </span>
                  </div>
                  <div className="h-3 rounded-full bg-secondary overflow-hidden">
                    <div className="h-full rounded-full bg-orange-500 transition-all" style={{
                      width: `${Math.min(100, (monitoring.memory?.external / monitoring.memory?.heapTotal) * 100)}%`
                    }} />
                  </div>
                  <div className="text-[10px] text-muted-foreground mt-2">
                    {tr('External memory relative to heap total')}
                  </div>
                </div>
              </div>

              {/* System info + Active brokers */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                {/* System info */}
                <div className="relative bg-card rounded-xl border border-border p-5 pt-6 overflow-hidden">
                  <div className="absolute top-0 left-0 h-[2px] w-full bg-orange-600/70" />
                  <div className="text-[10px] uppercase tracking-[0.18em] text-orange-600 mb-0.5">{tr('System')}</div>
                  <h3 className="font-serif text-xl tracking-tight mb-4">{tr('System Information')}</h3>
                  <div className="space-y-3">
                    <div className="flex items-center justify-between">
                      <span className="text-xs text-muted-foreground">{tr('Node.js Version')}</span>
                      <span className="text-xs font-mono text-foreground">{monitoring.node_version || process.env.NODE_VERSION || 'v20.x'}</span>
                    </div>
                    <div className="border-t border-border/50" />
                    <div className="flex items-center justify-between">
                      <span className="text-xs text-muted-foreground">{tr('Platform')}</span>
                      <span className="text-xs font-mono text-foreground">{monitoring.platform || 'linux-x64'}</span>
                    </div>
                    <div className="border-t border-border/50" />
                    <div className="flex items-center justify-between">
                      <span className="text-xs text-muted-foreground">{tr('Environment')}</span>
                      <span className="text-xs font-mono text-foreground">{monitoring.environment || 'production'}</span>
                    </div>
                    <div className="border-t border-border/50" />
                    <div className="flex items-center justify-between">
                      <span className="text-xs text-muted-foreground">{tr('Heap Total')}</span>
                      <span className="text-xs font-mono text-foreground">{(monitoring.memory?.heapTotal / 1024 / 1024).toFixed(0)} MB</span>
                    </div>
                    <div className="border-t border-border/50" />
                    <div className="flex items-center justify-between">
                      <span className="text-xs text-muted-foreground">{tr('RSS Memory')}</span>
                      <span className="text-xs font-mono text-foreground">{(monitoring.memory?.rss / 1024 / 1024).toFixed(0)} MB</span>
                    </div>
                  </div>
                </div>

                {/* Active brokers list */}
                <div className="relative bg-card rounded-xl border border-border p-5 pt-6 overflow-hidden">
                  <div className="absolute top-0 left-0 h-[2px] w-full bg-emerald-600/70" />
                  <div className="text-[10px] uppercase tracking-[0.18em] text-emerald-700 dark:text-emerald-400 mb-0.5">{tr('Live')}</div>
                  <h3 className="font-serif text-xl tracking-tight mb-4">{tr('Active Brokers ({n})', { n: activeBrokers.length })}</h3>
                  {activeBrokers.length > 0 ? (
                    <div className="space-y-2.5 max-h-[280px] overflow-y-auto">
                      {activeBrokers.map((t: any) => (
                        <div key={t.id} className="flex items-center justify-between p-2.5 rounded-lg bg-secondary/20 hover:bg-secondary/30 transition-colors">
                          <div className="flex items-center gap-2.5">
                            <div className="w-7 h-7 rounded-lg bg-orange-500/10 flex items-center justify-center">
                              <span className="text-[9px] font-bold text-amber-400">{t.name?.slice(0, 2).toUpperCase()}</span>
                            </div>
                            <div>
                              <div className="text-xs font-semibold text-foreground">{t.name}</div>
                              <div className="text-[10px] text-muted-foreground">{t.slug}</div>
                            </div>
                          </div>
                          <div className="text-right">
                            <div className="text-xs font-semibold text-foreground">{t.user_count ?? 0}</div>
                            <div className="text-[10px] text-muted-foreground">{tr('users')}</div>
                          </div>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <div className="text-center py-8 text-muted-foreground text-xs">{tr('No active brokers')}</div>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* =================== CREATE TAB — WIZARD =================== */}
          {tab === 'create' && (
            <BrokerWizard
              token={token}
              plans={plans}
              onDone={() => {
                // Re-fetch tenants and jump back to the list.
                superAdminApi.getTenants(token).then((res: any) => setTenants(res?.data || res || [])).catch(() => {});
                setTab('tenants');
                setSuccess(tr('Brands created. The links are ready to hand over.'));
                setTimeout(() => setSuccess(''), 4000);
              }}
            />
          )}

          {/* =================== LEGACY CREATE FORM (hidden, kept for safety) =================== */}
          {false && (
            <div className="bg-card rounded-xl border border-border p-6 max-w-lg">
              <form onSubmit={handleCreateTenant} className="space-y-5">
                <div className="space-y-4">
                  <h3 className="text-sm font-semibold text-foreground">{tr('Broker Details')}</h3>
                  <div>
                    <label className="text-xs text-muted-foreground font-medium block mb-1.5">{tr('Broker Name')}</label>
                    <input value={newTenant.name} onChange={(e) => {
                      const name = e.target.value;
                      // Fill the slug from the name until the slug is edited by hand.
                      const auto = (s: string) => s.trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '');
                      setNewTenant({ ...newTenant, name, slug: newTenant.slug === '' || newTenant.slug === auto(newTenant.name) ? auto(name) : newTenant.slug });
                    }} required placeholder="e.g. AlphaFX"
                      className="w-full bg-background border border-border rounded-lg text-sm px-3.5 py-2.5 text-foreground placeholder:text-muted-foreground/40 focus:outline-none focus:ring-2 focus:ring-primary/30 transition" />
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="text-xs text-muted-foreground font-medium block mb-1.5">{tr('Slug')} <span className="opacity-60">{tr('(a-z, 0-9, _ or -)')}</span></label>
                      <input value={newTenant.slug} onChange={(e) => setNewTenant({ ...newTenant, slug: e.target.value.toLowerCase() })} required placeholder="alphafx"
                        pattern="[a-z0-9][a-z0-9_\-]{1,49}" title={tr('2 to 50 characters: lowercase letters, digits, _ or -')}
                        className="w-full bg-background border border-border rounded-lg text-sm px-3.5 py-2.5 text-foreground placeholder:text-muted-foreground/40 focus:outline-none focus:ring-2 focus:ring-primary/30 transition" />
                    </div>
                    <div>
                      <label className="text-xs text-muted-foreground font-medium block mb-1.5">{tr('Domain')} <span className="opacity-60">{tr('(e.g. alphafx.com)')}</span></label>
                      <input value={newTenant.domain} onChange={(e) => setNewTenant({ ...newTenant, domain: e.target.value })} required placeholder="alphafx.com"
                        title={tr('The broker\'s host name, e.g. alphafx.com (https:// is removed automatically)')}
                        className="w-full bg-background border border-border rounded-lg text-sm px-3.5 py-2.5 text-foreground placeholder:text-muted-foreground/40 focus:outline-none focus:ring-2 focus:ring-primary/30 transition" />
                    </div>
                  </div>
                  <div>
                    <label className="text-xs text-muted-foreground font-medium block mb-1.5">{tr('Execution Mode')}</label>
                    <select value={newTenant.execution_mode} onChange={(e) => setNewTenant({ ...newTenant, execution_mode: e.target.value })}
                      className="w-full bg-background border border-border rounded-lg text-sm px-3.5 py-2.5 text-foreground focus:outline-none focus:ring-2 focus:ring-primary/30 transition">
                      <option value="A_BOOK">{tr('A-Book (STP)')}</option>
                      <option value="B_BOOK">{tr('B-Book (Market Maker)')}</option>
                      <option value="B_BOOK_DEALER">{tr('B-Book + Dealer Desk')}</option>
                    </select>
                  </div>
                  <div>
                    <label className="text-xs text-muted-foreground font-medium block mb-1.5">{tr('Plan (optional)')}</label>
                    <select value={newTenant.plan_id} onChange={(e) => setNewTenant({ ...newTenant, plan_id: e.target.value })}
                      className="w-full bg-background border border-border rounded-lg text-sm px-3.5 py-2.5 text-foreground focus:outline-none focus:ring-2 focus:ring-primary/30">
                      <option value="">{tr('No plan (unlimited, sandbox)')}</option>
                      {plans.map((p: any) => <option key={p.id} value={p.id}>{p.name} — ${(p.price_cents / 100).toFixed(0)}{tr('/mo')} · {p.max_users} {tr('users')} · {p.max_instruments} {tr('instruments')}</option>)}
                    </select>
                    {newTenant.plan_id && (
                      <label className="flex items-center gap-2 mt-2 text-xs text-muted-foreground">
                        <input type="checkbox" checked={newTenant.trial} onChange={(e) => setNewTenant({ ...newTenant, trial: e.target.checked })} className="accent-primary" />
                        {tr('Start with a 14-day trial')}
                      </label>
                    )}
                  </div>
                </div>

                <div className="border-t border-border pt-5 space-y-4">
                  <h3 className="text-sm font-semibold text-foreground">{tr('Admin Account')}</h3>
                  <div>
                    <label className="text-xs text-muted-foreground font-medium block mb-1.5">{tr('Admin Name')}</label>
                    <input value={newTenant.admin_name} onChange={(e) => setNewTenant({ ...newTenant, admin_name: e.target.value })} required
                      className="w-full bg-background border border-border rounded-lg text-sm px-3.5 py-2.5 text-foreground placeholder:text-muted-foreground/40 focus:outline-none focus:ring-2 focus:ring-primary/30 transition" />
                  </div>
                  <div>
                    <label className="text-xs text-muted-foreground font-medium block mb-1.5">{tr('Admin Email')}</label>
                    <input type="email" value={newTenant.admin_email} onChange={(e) => setNewTenant({ ...newTenant, admin_email: e.target.value })} required
                      className="w-full bg-background border border-border rounded-lg text-sm px-3.5 py-2.5 text-foreground placeholder:text-muted-foreground/40 focus:outline-none focus:ring-2 focus:ring-primary/30 transition" />
                  </div>
                  <div>
                    <label className="text-xs text-muted-foreground font-medium block mb-1.5">{tr('Admin Password')} <span className="opacity-60">{tr('(min. 8 characters)')}</span></label>
                    <input type="password" value={newTenant.admin_password} onChange={(e) => setNewTenant({ ...newTenant, admin_password: e.target.value })} required minLength={8}
                      title={tr('At least 8 characters')}
                      className="w-full bg-background border border-border rounded-lg text-sm px-3.5 py-2.5 text-foreground placeholder:text-muted-foreground/40 focus:outline-none focus:ring-2 focus:ring-primary/30 transition" />
                  </div>
                </div>

                {error && <div className="text-xs text-sell bg-sell/10 border border-sell/20 rounded-lg px-3.5 py-2.5">{error}</div>}

                <button type="submit"
                  className="w-full bg-orange-600 hover:bg-orange-700 text-white font-semibold text-sm py-3 rounded-lg transition-all shadow-lg active:scale-[0.98]">
                  {tr('Create Broker')}
                </button>
              </form>
            </div>
          )}

          {/* =================== SETTINGS TAB =================== */}
          {tab === 'settings' && (
            <div className="space-y-6 max-w-2xl">
              <SuperAdminTwoFactor token={token} />
              {/* Platform config */}
              <div className="relative bg-card rounded-xl border border-border p-6 pt-7 overflow-hidden">
                <div className="absolute top-0 left-0 h-[2px] w-full bg-orange-600/70" />
                <div className="text-[10px] uppercase tracking-[0.18em] text-orange-600 mb-0.5">{tr('Settings')}</div>
                <h3 className="font-serif text-xl tracking-tight mb-5">{tr('Platform Configuration')}</h3>
                <div className="space-y-4">
                  <div>
                    <label className="text-xs text-muted-foreground font-medium block mb-1.5">{tr('Platform Name')}</label>
                    <input value={settings.platform_name} onChange={(e) => setSettings({ ...settings, platform_name: e.target.value })}
                      className="w-full bg-background border border-border rounded-lg text-sm px-3.5 py-2.5 text-foreground focus:outline-none focus:ring-2 focus:ring-primary/30 transition" />
                  </div>
                  <div>
                    <label className="text-xs text-muted-foreground font-medium block mb-1.5">{tr('Default Execution Mode')}</label>
                    <select value={settings.default_execution_mode} onChange={(e) => setSettings({ ...settings, default_execution_mode: e.target.value })}
                      className="w-full bg-background border border-border rounded-lg text-sm px-3.5 py-2.5 text-foreground focus:outline-none focus:ring-2 focus:ring-primary/30 transition">
                      <option value="A_BOOK">{tr('A-Book (STP)')}</option>
                      <option value="B_BOOK">{tr('B-Book (Market Maker)')}</option>
                      <option value="B_BOOK_DEALER">{tr('B-Book + Dealer Desk')}</option>
                    </select>
                  </div>
                  <div>
                    <label className="text-xs text-muted-foreground font-medium block mb-1.5">{tr('Max Leverage')}</label>
                    <select value={settings.max_leverage} onChange={(e) => setSettings({ ...settings, max_leverage: e.target.value })}
                      className="w-full bg-background border border-border rounded-lg text-sm px-3.5 py-2.5 text-foreground focus:outline-none focus:ring-2 focus:ring-primary/30 transition">
                      <option value="100">1:100</option>
                      <option value="200">1:200</option>
                      <option value="300">1:300</option>
                      <option value="500">1:500</option>
                      <option value="1000">1:1000</option>
                    </select>
                  </div>
                  <div>
                    <label className="text-xs text-muted-foreground font-medium block mb-1.5">{tr('JWT Token Expiry')}</label>
                    <input value={settings.jwt_expiry} readOnly
                      className="w-full bg-background border border-border rounded-lg text-sm px-3.5 py-2.5 text-muted-foreground cursor-not-allowed focus:outline-none transition" />
                    <p className="text-[10px] text-muted-foreground mt-1">{tr('Configured via environment variable JWT_EXPIRY')}</p>
                  </div>
                </div>
              </div>

              {/* Runtime config display */}
              <div className="relative bg-card rounded-xl border border-border p-6 pt-7 overflow-hidden">
                <div className="absolute top-0 left-0 h-[2px] w-full bg-orange-600/70" />
                <div className="text-[10px] uppercase tracking-[0.18em] text-orange-600 mb-0.5">{tr('Runtime')}</div>
                <h3 className="font-serif text-xl tracking-tight mb-5">{tr('Runtime Configuration')}</h3>
                <div className="space-y-2.5">
                  {[
                    { label: 'Database', value: 'PostgreSQL 16 (multi-tenant)', color: 'text-orange-400' },
                    { label: 'Cache / Pub-Sub', value: 'Redis', color: 'text-red-400' },
                    { label: 'ORM', value: 'Prisma', color: 'text-amber-400' },
                    { label: 'Queue System', value: 'BullMQ', color: 'text-amber-400' },
                    { label: 'Auth Method', value: 'JWT (access + refresh)', color: 'text-green-400' },
                    { label: 'Validation', value: 'Zod', color: 'text-cyan-400' },
                    { label: 'WebSocket', value: 'ws (native)', color: 'text-pink-400' },
                    { label: 'Logging', value: 'Pino (structured)', color: 'text-orange-400' },
                  ].map((item) => (
                    <div key={item.label} className="flex items-center justify-between py-2 px-3 rounded-lg bg-secondary/20">
                      <span className="text-xs text-muted-foreground">{tr(item.label)}</span>
                      <span className={`text-xs font-mono font-medium ${item.color}`}>{item.value}</span>
                    </div>
                  ))}
                </div>
              </div>

              {/* Platform stats */}
              <div className="relative bg-card rounded-xl border border-border p-6 pt-7 overflow-hidden">
                <div className="absolute top-0 left-0 h-[2px] w-full bg-orange-600/70" />
                <div className="text-[10px] uppercase tracking-[0.18em] text-orange-600 mb-1">{tr('Overview')}</div>
                <h3 className="font-serif text-xl tracking-tight mb-5">{tr('Platform Overview')}</h3>
                <dl className="grid grid-cols-2 md:grid-cols-4 gap-6">
                  <div><dd className="font-serif text-3xl tracking-tight tabular-nums price-value">{tenants.length}</dd><dt className="text-[10px] uppercase tracking-[0.14em] text-muted-foreground mt-1">{tr('Brokers')}</dt></div>
                  <div><dd className="font-serif text-3xl tracking-tight tabular-nums price-value">{activeBrokers.length}</dd><dt className="text-[10px] uppercase tracking-[0.14em] text-muted-foreground mt-1">{tr('Active')}</dt></div>
                  <div><dd className="font-serif text-3xl tracking-tight tabular-nums price-value">{totalUsers.toLocaleString()}</dd><dt className="text-[10px] uppercase tracking-[0.14em] text-muted-foreground mt-1">{tr('Users')}</dt></div>
                  <div><dd className="font-serif text-3xl tracking-tight tabular-nums price-value">{monitoring ? formatUptime(monitoring.uptime) : '--'}</dd><dt className="text-[10px] uppercase tracking-[0.14em] text-muted-foreground mt-1">{tr('Uptime')}</dt></div>
                </dl>
              </div>
            </div>
          )}
          {/* ─── Analytics Tab ─── */}
          {tab === 'analytics' && (
            <div className="space-y-6">
              {/* Summary cards */}
              <div className="grid grid-cols-4 gap-4">
                <div className="relative bg-card border border-border rounded-xl p-5 pt-6 overflow-hidden">
                  <div className="absolute top-0 left-0 h-[2px] w-full bg-orange-600/80" />
                  <div className="text-[10px] uppercase tracking-[0.18em] text-muted-foreground">{tr('Total Revenue')}</div>
                  <div className="font-serif text-3xl tracking-tight tabular-nums mt-2">${(analytics.reduce((s, a) => s + (a.plan_price_cents || 0), 0) / 100).toLocaleString()}<span className="text-sm text-muted-foreground font-sans">{tr('/mo')}</span></div>
                </div>
                <div className="relative bg-card border border-border rounded-xl p-5 pt-6 overflow-hidden">
                  <div className="absolute top-0 left-0 h-[2px] w-full bg-orange-600/80" />
                  <div className="text-[10px] uppercase tracking-[0.18em] text-muted-foreground">{tr('Total Users')}</div>
                  <div className="font-serif text-3xl tracking-tight tabular-nums mt-2">{analytics.reduce((s, a) => s + a.users, 0).toLocaleString()}</div>
                </div>
                <div className="relative bg-card border border-border rounded-xl p-5 pt-6 overflow-hidden">
                  <div className="absolute top-0 left-0 h-[2px] w-full bg-amber-600/80" />
                  <div className="text-[10px] uppercase tracking-[0.18em] text-muted-foreground">{tr('Open Positions')}</div>
                  <div className="font-serif text-3xl tracking-tight tabular-nums mt-2">{analytics.reduce((s, a) => s + a.open_positions, 0).toLocaleString()}</div>
                </div>
                <div className="relative bg-card border border-border rounded-xl p-5 pt-6 overflow-hidden">
                  <div className="absolute top-0 left-0 h-[2px] w-full bg-emerald-600/80" />
                  <div className="text-[10px] uppercase tracking-[0.18em] text-muted-foreground">{tr('Total Balance')}</div>
                  <div className="font-serif text-3xl tracking-tight tabular-nums mt-2">${(analytics.reduce((s, a) => s + parseInt(a.total_balance_cents || '0'), 0) / 100).toLocaleString()}</div>
                </div>
              </div>

              {/* Per-broker analytics table */}
              <div className="bg-card border border-border rounded-xl overflow-hidden">
                <div className="px-5 py-4 border-b border-border">
                  <div className="text-[10px] uppercase tracking-[0.18em] text-orange-600 mb-0.5">{tr('Breakdown')}</div>
                  <h3 className="font-serif text-xl tracking-tight">{tr('Broker Analytics')}</h3>
                </div>
                <table className="w-full text-[12px]">
                  <thead>
                    <tr className="text-muted-foreground text-left border-b border-border/50">
                      <th className="px-4 py-2.5 font-medium">{tr('Broker')}</th>
                      <th className="px-3 py-2.5 font-medium">{tr('Mode')}</th>
                      <th className="px-3 py-2.5 font-medium">{tr('Plan')}</th>
                      <th className="px-3 py-2.5 font-medium text-right">{tr('Users')}</th>
                      <th className="px-3 py-2.5 font-medium text-right">{tr('Balance')}</th>
                      <th className="px-3 py-2.5 font-medium text-right">{tr('Open')}</th>
                      <th className="px-3 py-2.5 font-medium text-right">{tr('Closed')}</th>
                      <th className="px-3 py-2.5 font-medium text-right">{tr('Broker P&L')}</th>
                      <th className="px-3 py-2.5 font-medium text-right">{tr('Status')}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {analytics.map((a) => (
                      <tr key={a.tenant_id} className="border-b border-border/20 hover:bg-secondary/5">
                        <td className="px-4 py-2.5 font-semibold">{a.name}</td>
                        <td className="px-3 py-2.5">
                          <span className={`text-[10px] px-2 py-0.5 rounded-full font-semibold ${
                            a.execution_mode === 'B_BOOK_DEALER' ? 'bg-amber-500/10 text-amber-400' :
                            a.execution_mode === 'B_BOOK' ? 'bg-orange-500/10 text-orange-400' :
                            'bg-green-500/10 text-green-400'
                          }`}>{a.execution_mode}</span>
                        </td>
                        <td className="px-3 py-2.5 text-muted-foreground">{a.plan}</td>
                        <td className="px-3 py-2.5 text-right font-mono">{a.users}</td>
                        <td className="px-3 py-2.5 text-right font-mono">${(parseInt(a.total_balance_cents) / 100).toLocaleString()}</td>
                        <td className="px-3 py-2.5 text-right font-mono">{a.open_positions}</td>
                        <td className="px-3 py-2.5 text-right font-mono">{a.closed_trades}</td>
                        <td className={`px-3 py-2.5 text-right font-mono font-semibold ${parseInt(a.broker_pnl_cents) >= 0 ? 'text-buy' : 'text-sell'}`}>
                          ${(parseInt(a.broker_pnl_cents) / 100).toLocaleString()}
                        </td>
                        <td className="px-3 py-2.5 text-right">
                          <span className={`text-[10px] px-2 py-0.5 rounded-full font-semibold ${a.is_active ? 'bg-green-500/10 text-green-400' : 'bg-red-500/10 text-red-400'}`}>
                            {a.is_active ? tr('Active') : tr('Disabled')}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* ─── Billing Tab ─── */}
          {tab === 'billing' && (
            <div className="space-y-6">
              {/* Plans */}
              <div className="bg-card border border-border rounded-xl overflow-hidden">
                <div className="px-5 py-4 border-b border-border flex items-center justify-between">
                  <div>
                    <div className="text-[10px] uppercase tracking-[0.18em] text-orange-600 mb-0.5">{tr('Billing')}</div>
                    <h3 className="font-serif text-xl tracking-tight">{tr('Plans')}</h3>
                  </div>
                </div>
                <div className="grid grid-cols-3 gap-4 p-5">
                  {plans.map((plan) => (
                    <div key={plan.id} className="relative border border-border rounded-xl p-5 pt-6 hover:border-foreground/30 transition-colors overflow-hidden">
                      <div className="absolute top-0 left-0 h-[2px] w-full bg-orange-600/70" />
                      <div className="text-[10px] uppercase tracking-[0.18em] text-orange-600">{tr('Plan')}</div>
                      <div className="font-serif text-xl tracking-tight mt-0.5">{plan.name}</div>
                      <div className="text-[11px] text-muted-foreground mt-1.5">{plan.description}</div>
                      <div className="font-serif text-4xl tracking-tight tabular-nums mt-4">
                        ${(plan.price_cents / 100).toLocaleString()}
                        <span className="text-sm text-muted-foreground font-sans font-normal ml-0.5">/mo</span>
                      </div>
                      <div className="space-y-1 mt-4 text-[10px] uppercase tracking-[0.12em] text-muted-foreground border-t border-border pt-3">
                        <div>{tr('Up to {n} users', { n: plan.max_users.toLocaleString() })}</div>
                        <div>{tr('Up to {n} instruments', { n: plan.max_instruments })}</div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Assign plan to broker */}
              <div className="bg-card border border-border rounded-xl overflow-hidden">
                <div className="px-5 py-4 border-b border-border">
                  <div className="text-[10px] uppercase tracking-[0.18em] text-orange-600 mb-0.5">{tr('Billing')}</div>
                  <h3 className="font-serif text-xl tracking-tight">{tr('Assign Plan to Broker')}</h3>
                </div>
                <div className="p-5 flex gap-3 items-end">
                  <div className="flex-1">
                    <label className="text-[10px] text-muted-foreground block mb-1">{tr('Broker')}</label>
                    <select value={assignPlan.tenant_id} onChange={(e) => setAssignPlan({ ...assignPlan, tenant_id: e.target.value })}
                      className="w-full bg-secondary/20 border border-border rounded-lg text-sm px-3 py-2 focus:outline-none focus:ring-2 focus:ring-primary/30">
                      <option value="">{tr('Select broker...')}</option>
                      {tenants.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
                    </select>
                  </div>
                  <div className="flex-1">
                    <label className="text-[10px] text-muted-foreground block mb-1">{tr('Plan')}</label>
                    <select value={assignPlan.plan_id} onChange={(e) => setAssignPlan({ ...assignPlan, plan_id: e.target.value })}
                      className="w-full bg-secondary/20 border border-border rounded-lg text-sm px-3 py-2 focus:outline-none focus:ring-2 focus:ring-primary/30">
                      <option value="">{tr('Select plan...')}</option>
                      {plans.map((p) => <option key={p.id} value={p.id}>{p.name} (${(p.price_cents / 100)}{tr('/mo')})</option>)}
                    </select>
                  </div>
                  <label className="flex items-center gap-2 text-[11px]">
                    <input type="checkbox" checked={assignPlan.trial} onChange={(e) => setAssignPlan({ ...assignPlan, trial: e.target.checked })} />
                    {tr('14-day trial')}
                  </label>
                  <button
                    onClick={async () => {
                      if (!assignPlan.tenant_id || !assignPlan.plan_id) return;
                      try {
                        await superAdminApi.createSubscription(token, assignPlan);
                        setSuccess(tr('Plan assigned!')); setTimeout(() => setSuccess(''), 3000);
                        refreshData();
                      } catch (err: any) { setError(err.message); }
                    }}
                    className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-stone-950 dark:bg-white text-stone-50 dark:text-stone-950 text-[11px] uppercase tracking-[0.14em] font-medium transition-all hover:opacity-90"
                  >{tr('Assign')} <span className="text-orange-500">→</span></button>
                </div>
              </div>

              {/* Invoices */}
              <div className="bg-card border border-border rounded-xl overflow-hidden">
                <div className="px-5 py-4 border-b border-border">
                  <div className="text-[10px] uppercase tracking-[0.18em] text-orange-600 mb-0.5">{tr('Billing')}</div>
                  <h3 className="font-serif text-xl tracking-tight">{tr('Invoices')}</h3>
                </div>
                <table className="w-full text-[12px]">
                  <thead>
                    <tr className="text-muted-foreground text-left border-b border-border/50">
                      <th className="px-4 py-2.5 font-medium">{tr('Tenant')}</th>
                      <th className="px-3 py-2.5 font-medium">{tr('Amount')}</th>
                      <th className="px-3 py-2.5 font-medium">{tr('Period')}</th>
                      <th className="px-3 py-2.5 font-medium">{tr('Status')}</th>
                      <th className="px-3 py-2.5 font-medium">{tr('Actions')}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {invoices.map((inv) => {
                      const tenant = tenants.find((t) => t.id === inv.tenant_id);
                      return (
                        <tr key={inv.id} className="border-b border-border/20 hover:bg-secondary/5">
                          <td className="px-4 py-2.5 font-semibold">{tenant?.name || inv.tenant_id.slice(0, 8)}</td>
                          <td className="px-3 py-2.5 font-mono">${(inv.amount_cents / 100).toLocaleString()}</td>
                          <td className="px-3 py-2.5 text-muted-foreground">{new Date(inv.period_start).toLocaleDateString()} - {new Date(inv.period_end).toLocaleDateString()}</td>
                          <td className="px-3 py-2.5">
                            <span className={`text-[10px] px-2 py-0.5 rounded-full font-semibold ${
                              inv.status === 'PAID' ? 'bg-green-500/10 text-green-400' :
                              inv.status === 'OVERDUE' ? 'bg-red-500/10 text-red-400' :
                              'bg-yellow-500/10 text-yellow-400'
                            }`}>{inv.status}</span>
                          </td>
                          <td className="px-3 py-2.5">
                            {inv.status !== 'PAID' && (
                              <button onClick={async () => {
                                try {
                                  await superAdminApi.markInvoicePaid(token, inv.id);
                                  refreshData();
                                  setSuccess(tr('Invoice marked as paid')); setTimeout(() => setSuccess(''), 3000);
                                } catch (err: any) { setError(err.message); }
                              }} className="text-[10px] uppercase tracking-[0.14em] px-2.5 py-1 border border-emerald-600/30 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-500/5 rounded-full font-medium transition-colors">
                                {tr('Mark Paid')}
                              </button>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                    {invoices.length === 0 && (
                      <tr><td colSpan={5} className="px-4 py-6 text-center text-muted-foreground text-sm">{tr('No invoices yet')}</td></tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* ─── Audit Log Tab ─── */}
          {tab === 'audit' && (
            <div className="bg-card border border-border rounded-xl overflow-hidden">
              <div className="px-5 py-4 border-b border-border flex items-center justify-between">
                <div>
                  <div className="text-[10px] uppercase tracking-[0.18em] text-orange-600 mb-0.5">{tr('Platform')}</div>
                  <h3 className="font-serif text-xl tracking-tight">{tr('Audit Log')}</h3>
                </div>
                <span className="text-[10px] uppercase tracking-[0.14em] text-muted-foreground tabular-nums">{tr('{n} entries', { n: auditLogs.length })}</span>
              </div>
              <table className="w-full text-[12px]">
                <thead>
                  <tr className="text-muted-foreground text-left border-b border-border/50">
                    <th className="px-4 py-2.5 font-medium">{tr('Time')}</th>
                    <th className="px-3 py-2.5 font-medium">{tr('Action')}</th>
                    <th className="px-3 py-2.5 font-medium">{tr('Target')}</th>
                    <th className="px-3 py-2.5 font-medium">{tr('Details')}</th>
                    <th className="px-3 py-2.5 font-medium">{tr('IP')}</th>
                  </tr>
                </thead>
                <tbody>
                  {auditLogs.map((log) => {
                    let details = {};
                    try { details = JSON.parse(log.details); } catch {}
                    return (
                      <tr key={log.id} className="border-b border-border/20 hover:bg-secondary/5">
                        <td className="px-4 py-2.5 text-muted-foreground font-mono">{new Date(log.created_at).toLocaleString()}</td>
                        <td className="px-3 py-2.5">
                          <span className={`text-[10px] px-2 py-0.5 rounded-md font-semibold ${
                            log.action.includes('CREATE') ? 'bg-green-500/10 text-green-400' :
                            log.action.includes('UPDATE') ? 'bg-orange-500/10 text-orange-400' :
                            log.action.includes('DELETE') || log.action.includes('DISABLE') ? 'bg-red-500/10 text-red-400' :
                            'bg-secondary/30 text-foreground'
                          }`}>{log.action}</span>
                        </td>
                        <td className="px-3 py-2.5 font-mono text-muted-foreground">{log.target}</td>
                        <td className="px-3 py-2.5 text-muted-foreground truncate max-w-[200px]">{JSON.stringify(details).slice(0, 80)}</td>
                        <td className="px-3 py-2.5 font-mono text-muted-foreground">{log.ip_address || '—'}</td>
                      </tr>
                    );
                  })}
                  {auditLogs.length === 0 && (
                    <tr><td colSpan={5} className="px-4 py-6 text-center text-muted-foreground text-sm">{tr('No audit entries yet')}</td></tr>
                  )}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </main>

      {/* ============== TENANT DOMAINS MODAL (phase 2a) ============== */}
      <TenantDomainsModal
        token={token}
        tenant={domainsTarget}
        onClose={() => setDomainsTarget(null)}
      />

      {/* ============== POST-CREATION EDITORS (29/12/2026) ============== */}
      <EditBrokerModal
        token={token}
        broker={editBrokerTarget}
        onClose={() => setEditBrokerTarget(null)}
        onSaved={() => {
          refreshData();
          setSuccess(tr('Broker updated'));
          setTimeout(() => setSuccess(''), 3000);
        }}
      />
      <AddBrandModal
        token={token}
        broker={addBrandTarget}
        onClose={() => setAddBrandTarget(null)}
        onCreated={(b) => {
          refreshData();
          setSuccess(tr('Brand "{name}" created', { name: b.name }));
          setTimeout(() => setSuccess(''), 3000);
        }}
      />
      <EditBrandModal
        token={token}
        brand={editBrandTarget}
        onClose={() => setEditBrandTarget(null)}
        onSaved={() => {
          refreshData();
          setSuccess(tr('Brand updated'));
          setTimeout(() => setSuccess(''), 3000);
        }}
      />
      <ManageBrokerAdminsModal
        token={token}
        broker={manageAdminsTarget}
        onClose={() => setManageAdminsTarget(null)}
      />

      {/* ============== HARD DELETE CONFIRMATION MODAL ============== */}
      {deleteTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4"
          onClick={() => { if (!deletingTenant) { setDeleteTarget(null); setDeleteError(''); } }}
        >
          <div
            className="bg-card border border-border rounded-xl shadow-2xl max-w-md w-full p-6"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start gap-3 mb-4">
              <div className="w-10 h-10 rounded-full bg-red-500/15 flex items-center justify-center shrink-0">
                <svg className="w-5 h-5 text-red-500" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
                </svg>
              </div>
              <div>
                <h3 className="text-lg font-semibold text-foreground">{tr('Delete broker permanently?')}</h3>
                <p className="text-sm text-muted-foreground mt-1">
                  {tr('This wipes every trader, account, trade, instrument, lead and config for ')}
                  <strong className="text-foreground">{deleteTarget.name}</strong>
                  {tr('. Irreversible.')}
                </p>
              </div>
            </div>

            <div className="bg-secondary/40 rounded-lg px-3 py-2 text-xs text-muted-foreground mb-4 space-y-0.5">
              <div>{tr('Users')}: <span className="text-foreground font-medium">{deleteTarget.user_count ?? 0}</span></div>
              <div>{tr('Domain')}: <span className="text-foreground font-mono">{deleteTarget.domain}</span></div>
              <div>{tr('Slug')}: <span className="text-foreground font-mono">{deleteTarget.slug}</span></div>
            </div>

            <label className="block text-sm text-foreground mb-2">
              {tr('Type the slug to confirm')}: <code className="bg-secondary/60 px-1.5 py-0.5 rounded text-xs">{deleteTarget.slug}</code>
            </label>
            <input
              type="text"
              value={deleteConfirm}
              onChange={(e) => setDeleteConfirm(e.target.value)}
              disabled={deletingTenant}
              autoFocus
              placeholder={deleteTarget.slug}
              className="w-full bg-background border border-border rounded-lg px-3 py-2 text-sm font-mono text-foreground placeholder:text-muted-foreground/40 focus:outline-none focus:border-red-500 disabled:opacity-50"
            />

            {deleteError && (
              <div className="mt-3 rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-xs text-red-500">
                {deleteError}
              </div>
            )}

            <div className="flex gap-2 mt-5">
              <button
                onClick={() => { setDeleteTarget(null); setDeleteError(''); }}
                disabled={deletingTenant}
                className="flex-1 px-4 py-2 rounded-lg border border-border text-sm text-foreground hover:bg-secondary/50 transition disabled:opacity-50"
              >
                {tr('Cancel')}
              </button>
              <button
                onClick={handleDeleteTenant}
                disabled={deleteConfirm !== deleteTarget.slug || deletingTenant}
                className="flex-1 px-4 py-2 rounded-lg bg-red-600 text-white text-sm font-medium hover:bg-red-700 transition disabled:opacity-40 disabled:cursor-not-allowed inline-flex items-center justify-center gap-2"
              >
                {deletingTenant && (
                  <svg className="w-4 h-4 animate-spin" viewBox="0 0 24 24" fill="none">
                    <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                    <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
                  </svg>
                )}
                {deletingTenant ? tr('Deleting...') : tr('Delete permanently')}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function formatUptime(seconds: number): string {
  const d = Math.floor(seconds / 86400);
  const h = Math.floor((seconds % 86400) / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  if (d > 0) return `${d}d ${h}h`;
  if (h > 0) return `${h}h ${m}m`;
  return `${m}m ${Math.floor(seconds % 60)}s`;
}

function ThemeToggle() {
  const { theme, toggleTheme } = useThemeStore();
  return (
    <button
      onClick={toggleTheme}
      className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-[11px] sidebar-muted sidebar-hover transition-colors"
    >
      {theme === 'dark' ? (
        <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M12 3v1m0 16v1m9-9h-1M4 12H3m15.364 6.364l-.707-.707M6.343 6.343l-.707-.707m12.728 0l-.707.707M6.343 17.657l-.707.707M16 12a4 4 0 11-8 0 4 4 0 018 0z" />
        </svg>
      ) : (
        <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M20.354 15.354A9 9 0 018.646 3.646 9.003 9.003 0 0012 21a9.003 9.003 0 008.354-5.646z" />
        </svg>
      )}
      {theme === 'dark' ? tr('Light Mode') : tr('Dark Mode')}
    </button>
  );
}
