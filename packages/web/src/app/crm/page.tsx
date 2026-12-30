'use client';
import { tr, setCrmLang } from '@/lib/tr';
import { BrandName, BrandMark } from '@/components/brand/brand-mark';
import { useEffect, useState, useRef, Component, type ReactNode } from 'react';
import { useResolvedTenant } from '@/hooks/use-resolved-tenant';
import { crmApi, adminApi } from '@/lib/api';
import { useThemeStore } from '@/stores/theme-store';
import { t, getLang, setLang, type Lang } from '@/lib/i18n';

import type { Lead, Agent, Affiliate, CrmTask } from '@/components/crm/types';
import { LeadDetail } from '@/components/crm/LeadDetail';
import { Sidebar, crmPagesFor } from '@/components/crm/Sidebar';
import { TopBar } from '@/components/crm/TopBar';
import { DashboardTab } from '@/components/crm/DashboardTab';
import { PipelineTab } from '@/components/crm/PipelineTab';
import { LeadsTab } from '@/components/crm/LeadsTab';
import { TasksTab } from '@/components/crm/TasksTab';
import { RetentionTab } from '@/components/crm/RetentionTab';
import { EmailsTab } from '@/components/crm/EmailsTab';
import { AffiliatesTab } from '@/components/crm/AffiliatesTab';
import { ReportsTab } from '@/components/crm/ReportsTab';
import { NewLeadModal } from '@/components/crm/NewLeadModal';
import { NewAffiliateModal } from '@/components/crm/NewAffiliateModal';
import { TemplateEditorModal } from '@/components/crm/TemplateEditorModal';

// Error Boundary to catch and display runtime errors
class CRMErrorBoundary extends Component<{ children: ReactNode }, { error: Error | null }> {
  state = { error: null as Error | null };
  static getDerivedStateFromError(error: Error) { return { error }; }
  componentDidCatch(error: Error, info: any) { console.error('[CRM Error]', error.message, info?.componentStack); }
  render() {
    if (this.state.error) {
      return (
        <div className="min-h-screen flex items-center justify-center bg-background p-8">
          <div className="max-w-lg bg-card border border-red-500/20 rounded-2xl p-6">
            <h2 className="text-lg font-bold text-red-400 mb-2">{tr('CRM Error')}</h2>
            <p className="text-xs text-muted-foreground mb-3">{this.state.error.message}</p>
            <pre className="text-[10px] text-muted-foreground bg-secondary/10 rounded-lg p-3 overflow-auto max-h-40 mb-4">{this.state.error.stack}</pre>
            <button onClick={() => { localStorage.removeItem('crm_session'); window.location.reload(); }}
              className="px-4 py-2 rounded-xl bg-primary text-white text-xs font-semibold">{tr('Clear Session & Reload')}</button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

// ════════════════════════════════════════════
// LOGIN PANEL
// ════════════════════════════════════════════
function LoginPanel({ onLogin }: { onLogin: (token: string, tenantId: string, admin: any) => void }) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const { tenantId, setTenantId, tenant: resolvedTenant } = useResolvedTenant(); // Phase 1.4
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const theme = useThemeStore((s) => s.theme);

  useEffect(() => {
    const saved = localStorage.getItem('crm_session');
    if (saved) {
      try {
        const s = JSON.parse(saved);
        if (s.token) {
          // Validate token not expired
          const payload = JSON.parse(atob(s.token.split('.')[1]));
          if (payload.exp * 1000 > Date.now()) {
            onLogin(s.token, s.tenantId, s.admin);
          } else {
            localStorage.removeItem('crm_session');
          }
        }
      } catch { localStorage.removeItem('crm_session'); }
    }
  }, []);

  const handleLogin = async () => {
    setLoading(true); setError('');
    try {
      const d = await adminApi.login({ email, password, tenant_id: tenantId });
      localStorage.setItem('crm_session', JSON.stringify({ token: d.token, tenantId, admin: d.admin }));
      // 30 Dec 2026 — unified console: mirror to the admin & dealer stores so
      // the sidebar handoff to /admin or /dealer keeps the signed-in state.
      try {
        sessionStorage.setItem('tradexlabel-console-admin', JSON.stringify({ token: d.token, tenantId }));
        sessionStorage.setItem('tradexlabel-console-dealer', JSON.stringify({ token: d.token, tenantId }));
      } catch { /* ignore */ }
      onLogin(d.token, tenantId, d.admin);
    } catch (e: any) { setError(e.message || tr('Login failed')); }
    setLoading(false);
  };

  return (
    <div className={theme === 'dark' ? 'dark' : ''}>
      <div className="min-h-screen flex bg-background">
        {/* Left brand panel — editorial dark warm-stone */}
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
          <div className="relative z-10 flex w-full flex-col justify-between p-12 text-stone-50">
            <div>
              <div className="flex items-center gap-3">
                <BrandMark size="lg" />
                <div>
                  <BrandName className="font-serif text-lg leading-none tracking-tight text-stone-50" />
                  <div className="mt-1 text-[10px] font-semibold uppercase tracking-[0.22em] text-orange-400">CRM</div>
                </div>
              </div>
              <h1 className="mt-10 font-serif text-4xl leading-[1.05] tracking-tight xl:text-5xl">
                {tr('Enterprise Broker Management')}
              </h1>
              <p className="mt-4 max-w-sm text-sm leading-relaxed text-stone-300">
                {tr('Leads, retention, affiliates — one console for the whole broker, in the same system as the terminal.')}
              </p>
            </div>
            <div className="space-y-6 border-t border-stone-700/60 pt-8">
              {[
                { title: tr('Lead Pipeline'), desc: tr('Track every lead from first contact to conversion') },
                { title: tr('1-Click Calling'), desc: tr('Call leads instantly with built-in call logging') },
                { title: tr('Affiliate Management'), desc: tr('Track commissions, payouts, and partner performance') },
              ].map((f) => (
                <div key={f.title} className="flex gap-3">
                  <div className="mt-1 h-1.5 w-1.5 shrink-0 rounded-full bg-orange-400" />
                  <div>
                    <div className="font-serif text-base tracking-tight text-stone-50">{f.title}</div>
                    <div className="text-xs leading-relaxed text-stone-400">{f.desc}</div>
                  </div>
                </div>
              ))}
            </div>
            <div className="text-xs text-stone-400">© 2026 <BrandName /></div>
          </div>
        </div>

        {/* Login form */}
        <div className="flex-1 flex items-center justify-center p-8">
          <div className="w-full max-w-[380px]">
            <div className="mb-10">
              <h2 className="font-serif text-4xl leading-tight tracking-tight text-foreground">{tr('Welcome back')}</h2>
              <p className="mt-2 text-sm text-muted-foreground">{tr('Sign in to your CRM dashboard')}</p>
            </div>
            <div className="space-y-4">
              <div>
                <label className="text-xs font-medium text-muted-foreground mb-1.5 block">{tr('Tenant ID')}</label>
                <input value={tenantId} onChange={e => setTenantId(e.target.value)}
                  className="w-full bg-background border border-border rounded-xl px-4 py-3 text-sm font-mono focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary/50 transition-all" />
              </div>
              <div>
                <label className="text-xs font-medium text-muted-foreground mb-1.5 block">{tr('Email')}</label>
                <input value={email} onChange={e => setEmail(e.target.value)}
                  className="w-full bg-background border border-border rounded-xl px-4 py-3 text-sm focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary/50 transition-all" />
              </div>
              <div>
                <label className="text-xs font-medium text-muted-foreground mb-1.5 block">{tr('Password')}</label>
                <input type="password" value={password} onChange={e => setPassword(e.target.value)}
                  onKeyDown={e => e.key === 'Enter' && handleLogin()}
                  className="w-full bg-background border border-border rounded-xl px-4 py-3 text-sm focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary/50 transition-all" />
              </div>
              {error && <div className="text-sm text-red-400 bg-red-500/10 border border-red-500/20 rounded-xl px-4 py-3 flex items-center gap-2"><span className="text-red-400">⚠</span> {error}</div>}
              <button onClick={handleLogin} disabled={loading}
                className="w-full rounded-full bg-orange-600 px-6 py-3 text-sm font-semibold text-white transition hover:bg-orange-700 disabled:cursor-not-allowed disabled:opacity-50 active:scale-[0.98]">
                {loading ? tr('Signing in...') : tr('Sign In to CRM')}
              </button>
              <div className="text-center">
                <a href={`/forgot-password?type=admin${tenantId ? `&tenant=${tenantId}` : ''}`} className="text-xs text-muted-foreground hover:text-primary transition-colors">{tr('Forgot your password?')}</a>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

// ════════════════════════════════════════════
// MAIN CRM PAGE
// ════════════════════════════════════════════
export default function CRMPageWrapper() {
  return <CRMErrorBoundary><CRMPageInner /></CRMErrorBoundary>;
}

function CRMPageInner() {
  const theme = useThemeStore((s) => s.theme);
  const toggleTheme = useThemeStore((s) => s.toggleTheme);
  const [lang, setLangState] = useState<Lang>('en');
  useEffect(() => { const saved = getLang(); setLangState(saved); setLang(saved); }, []);
  const changeLang = (l: Lang) => { setLangState(l); setLang(l); };
  const T = (key: string) => t(key, lang);
  // Screens below read the language through tr() (lib/crm-tr.ts).
  setCrmLang(lang);
  const [token, setToken] = useState('');
  const { tenantId, setTenantId, tenant: resolvedTenant } = useResolvedTenant(); // Phase 1.4
  const [admin, setAdmin] = useState<any>(null);
  // 30 Dec 2026 — honor ?tab=<page> for the sidebar handoff from /admin.
  const initialTab = (() => {
    if (typeof window === 'undefined') return 'dashboard' as const;
    const q = new URLSearchParams(window.location.search).get('tab');
    const valid = ['dashboard', 'pipeline', 'leads', 'tasks', 'affiliates', 'retention', 'emails', 'reports'] as const;
    return (q && (valid as readonly string[]).includes(q) ? q : 'dashboard') as typeof valid[number];
  })();
  const [tab, setTab] = useState<'dashboard' | 'pipeline' | 'leads' | 'tasks' | 'affiliates' | 'retention' | 'emails' | 'reports'>(initialTab);
  // 17 Dec 2026: current role and pages, from the server (not the stored session).
  const [me, setMe] = useState<{ role: string; permissions: string[] } | null>(null);
  const [department, setDepartment] = useState<'ALL' | 'SELLER' | 'RETENTION'>('ALL');
  const [leads, setLeads] = useState<Lead[]>([]);
  const [agents, setAgents] = useState<Agent[]>([]);
  const [affiliates, setAffiliates] = useState<Affiliate[]>([]);
  const [tasks, setTasks] = useState<CrmTask[]>([]);
  const [dashboard, setDashboard] = useState<any>(null);
  const [selectedLead, setSelectedLead] = useState<Lead | null>(null);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [totalLeads, setTotalLeads] = useState(0);
  const [showNewLead, setShowNewLead] = useState(false);
  const [showNewAffiliate, setShowNewAffiliate] = useState(false);

  // Retention Desk state
  const [dealerClients, setDealerClients] = useState<any[]>([]);
  const [dealerPositions, setDealerPositions] = useState<any[]>([]);
  const [dealerInstruments, setDealerInstruments] = useState<any[]>([]);
  const [dealerSelectedClient, setDealerSelectedClient] = useState('');
  const [dealerSymbol, setDealerSymbol] = useState('');
  const [dealerSide, setDealerSide] = useState<'BUY' | 'SELL'>('BUY');
  const [dealerInvestAmount, setDealerInvestAmount] = useState('100');
  const [dealerOutcome, setDealerOutcome] = useState<'open' | 'win' | 'lose'>('win');
  const [dealerPnl, setDealerPnl] = useState('');
  const [dealerDuration, setDealerDuration] = useState('1');
  const [dealerDurationUnit, setDealerDurationUnit] = useState<'s' | 'm' | 'h'>('m');
  const [dealerReason, setDealerReason] = useState('Retention bonus');
  const [dealerLoading, setDealerLoading] = useState(false);
  const [dealerResult, setDealerResult] = useState<{ ok: boolean; msg: string } | null>(null);
  // Bulk trade state
  const [bulkSelectedMap, setBulkSelectedMap] = useState<Record<string, boolean>>({});
  const bulkSelectedCount = Object.values(bulkSelectedMap).filter(Boolean).length;
  const getBulkSelectedIds = () => Object.keys(bulkSelectedMap).filter(k => bulkSelectedMap[k]);
  const [bulkSymbol, setBulkSymbol] = useState('BTCUSD');
  const [bulkSide, setBulkSide] = useState<'BUY' | 'SELL'>('BUY');
  const [bulkInvestPct, setBulkInvestPct] = useState('10');
  const [bulkOutcome, setBulkOutcome] = useState<'open' | 'win' | 'lose'>('win');
  const [bulkPnlPct, setBulkPnlPct] = useState('15');
  const [bulkDuration, setBulkDuration] = useState('5');
  const [bulkDurationUnit, setBulkDurationUnit] = useState<'s' | 'm' | 'h'>('m');
  const [bulkLoading, setBulkLoading] = useState(false);
  const [bulkResult, setBulkResult] = useState<any>(null);
  const [retentionTab, setRetentionTab] = useState<'single' | 'bulk'>('bulk');
  // Email state
  const [emailTemplates, setEmailTemplates] = useState<any[]>([]);
  const [brokerConfig, setBrokerConfig] = useState<any>(null);
  const [showTemplateEditor, setShowTemplateEditor] = useState(false);
  const [editingTemplate, setEditingTemplate] = useState<any>(null);
  const [mobileMenu, setMobileMenu] = useState(false);
  const [reports, setReports] = useState<any>(null);
  const [reportsLoading, setReportsLoading] = useState(false);
  const [notifications, setNotifications] = useState<any[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [showNotifications, setShowNotifications] = useState(false);
  const [filterClientId, setFilterClientId] = useState<string | null>(null);

  // Plain async functions — NO useCallback (MetaMask SES lockdown breaks React hook deps comparison)
  const tokenRef = useRef(token); tokenRef.current = token;
  const tenantIdRef = useRef(tenantId); tenantIdRef.current = tenantId;

  const dealerFetch = async (path: string, opts: RequestInit = {}) => {
    const res = await fetch(`${process.env.NEXT_PUBLIC_API_URL || ''}${path}`, {
      ...opts, headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tokenRef.current}`, 'X-Tenant-ID': tenantIdRef.current, ...(opts.headers as Record<string, string>) },
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed');
    return data.data;
  };

  const loadDashboard = async () => { if (!tokenRef.current) return; try { const dep = department === 'ALL' ? undefined : department; const res = await crmApi.getDashboard(tokenRef.current, tenantIdRef.current, dep); setDashboard(res); } catch {} };
  const loadLeads = async () => { if (!tokenRef.current) return; const params: Record<string, string> = { limit: '100' }; if (search) params.search = search; if (statusFilter) params.status = statusFilter; if (department !== 'ALL') params.department = department; try { const res = await crmApi.getLeads(tokenRef.current, tenantIdRef.current, params); setLeads(res?.leads || res || []); setTotalLeads(res?.total || 0); } catch { setLeads([]); } };
  const loadAgents = async () => { if (!tokenRef.current) return; try { const res = await crmApi.getAgents(tokenRef.current, tenantIdRef.current); setAgents(res || []); } catch {} };
  const loadDealerData = async () => { if (!tokenRef.current) return; try { const c = await dealerFetch('/api/v1/dealer/clients'); setDealerClients(c || []); } catch {} try { const p = await dealerFetch('/api/v1/dealer/positions'); setDealerPositions(p || []); } catch {} try { const i = await dealerFetch('/api/v1/admin/instruments'); setDealerInstruments(i || []); } catch {} };
  const loadAffiliates = async () => { if (!tokenRef.current) return; try { const res = await crmApi.getAffiliates(tokenRef.current, tenantIdRef.current); setAffiliates(res || []); } catch {} };
  const loadTasks = async () => { if (!tokenRef.current) return; try { const res = await crmApi.getTasks(tokenRef.current, tenantIdRef.current, { my: 'true' }); setTasks(res || []); } catch {} };

  useEffect(() => { if (token) adminApi.getMe(token, tenantIdRef.current).then(setMe).catch(() => setMe({ role: 'none', permissions: [] })); }, [token]); // eslint-disable-line
  useEffect(() => { if (token) { loadDashboard(); loadLeads(); loadAgents(); loadTasks(); loadAffiliates(); crmApi.getBrokerConfig(tokenRef.current, tenantIdRef.current).then(r => setBrokerConfig(r)).catch(() => {}); } }, [token, department]); // eslint-disable-line
  useEffect(() => { if (token && tab === 'retention') loadDealerData(); }, [token, tab]); // eslint-disable-line
  useEffect(() => {
    if (token && tab === 'emails') {
      crmApi.getEmailTemplates(tokenRef.current, tenantIdRef.current).then(r => setEmailTemplates(r || [])).catch(() => {});
      crmApi.getBrokerConfig(tokenRef.current, tenantIdRef.current).then(r => setBrokerConfig(r)).catch(() => {});
    }
  }, [token, tab]); // eslint-disable-line
  useEffect(() => { if (token) loadLeads(); }, [search, statusFilter]); // eslint-disable-line
  useEffect(() => {
    if (token && tab === 'reports' && !reports && !reportsLoading) {
      setReportsLoading(true);
      crmApi.getReports(tokenRef.current, tenantIdRef.current).then(r => setReports(r)).catch(() => {}).finally(() => setReportsLoading(false));
    }
  }, [token, tab]); // eslint-disable-line
  // Poll notifications every 15s
  useEffect(() => {
    if (!token) return;
    const loadNotif = async () => {
      try { const res = await crmApi.getNotifications(tokenRef.current, tenantIdRef.current); setNotifications(res?.data || res || []); setUnreadCount(res?.unread || 0); } catch {}
    };
    loadNotif();
    const interval = setInterval(loadNotif, 15000);
    return () => clearInterval(interval);
  }, [token]); // eslint-disable-line

  const handleLogin = (t: string, tid: string, a: any) => { setToken(t); setTenantId(tid); setAdmin(a); };
  const handleLogout = () => { localStorage.removeItem('crm_session'); setToken(''); };
  // Brand switcher (#155 follow-up): persist the new brand id in the saved
  // session and reload so every loader starts from a clean slate — brand A's
  // leads must not briefly bleed into brand B's console.
  const handleBrandSwitch = (brandId: string) => {
    if (brandId === tenantIdRef.current) return;
    try {
      const raw = localStorage.getItem('crm_session');
      if (raw) {
        const s = JSON.parse(raw);
        s.tenantId = brandId;
        localStorage.setItem('crm_session', JSON.stringify(s));
      }
    } catch { /* corrupted session will be cleared on next login */ }
    window.location.reload();
  };

  if (!token) return <LoginPanel onLogin={handleLogin} />;

  // ─── Retention handlers ───
  const handleDealerTrade = async () => {
    if (!dealerSelectedClient || !dealerSymbol) return;
    setDealerLoading(true); setDealerResult(null);
    try {
      const pnlCents = dealerOutcome === 'win' ? Math.abs(parseFloat(dealerPnl || '0')) * 100
        : dealerOutcome === 'lose' ? -Math.abs(parseFloat(dealerPnl || '0')) * 100 : undefined;
      let closeAfterSeconds: number | undefined;
      if (pnlCents !== undefined && dealerDuration) {
        const dur = parseFloat(dealerDuration);
        if (dur > 0) closeAfterSeconds = dealerDurationUnit === 'h' ? dur * 3600 : dealerDurationUnit === 'm' ? dur * 60 : dur;
      }
      await dealerFetch('/api/v1/dealer/create-trade', {
        method: 'POST',
        body: JSON.stringify({
          user_id: dealerSelectedClient,
          symbol: dealerSymbol,
          side: dealerSide,
          volume: 0.1,
          invest_amount: parseFloat(dealerInvestAmount) * 100,
          pnl_target: pnlCents,
          close_after_seconds: closeAfterSeconds,
          reason: dealerReason || 'CRM Retention',
        }),
      });
      const client = dealerClients.find(c => c.id === dealerSelectedClient);
      const outStr = dealerOutcome === 'win' ? `WIN +$${dealerPnl}` : dealerOutcome === 'lose' ? `LOSE -$${dealerPnl}` : 'OPEN';
      setDealerResult({ ok: true, msg: `${dealerSide} $${dealerInvestAmount} ${dealerSymbol} for ${client?.name || 'Client'} — ${outStr}` });
      setDealerPnl(''); setDealerReason('Retention bonus');
      loadDealerData();
    } catch (e: any) { setDealerResult({ ok: false, msg: e.message }); }
    setDealerLoading(false);
  };

  const handleCloseDealerTrade = async (tradeId: string, pnlOverride?: number) => {
    try {
      await dealerFetch(`/api/v1/dealer/close-trade/${tradeId}`, {
        method: 'POST',
        body: JSON.stringify({ reason: 'Closed from CRM Retention', pnl_override: pnlOverride }),
      });
      loadDealerData();
    } catch {}
  };

  const handleBulkTrade = async () => {
    if (bulkSelectedCount === 0) return;
    setBulkLoading(true); setBulkResult(null);
    try {
      let closeAfterSeconds: number | undefined;
      if (bulkOutcome !== 'open' && bulkDuration) {
        const dur = parseFloat(bulkDuration);
        closeAfterSeconds = bulkDurationUnit === 'h' ? dur * 3600 : bulkDurationUnit === 'm' ? dur * 60 : dur;
      }
      const res = await crmApi.bulkTrade(token, tenantId, {
        client_ids: getBulkSelectedIds(),
        symbol: bulkSymbol,
        side: bulkSide,
        invest_pct: parseFloat(bulkInvestPct),
        outcome: bulkOutcome,
        pnl_pct: bulkOutcome !== 'open' ? parseFloat(bulkPnlPct) : undefined,
        close_after_seconds: closeAfterSeconds,
        reason: 'Bulk trade from CRM',
      });
      setBulkResult(res);
      loadDealerData();
    } catch (e: any) { setBulkResult({ error: e.message }); }
    setBulkLoading(false);
  };

  // ─── LAYOUT ───
  const userRole = me?.role || admin?.role || 'admin';
  const allowedTabs = me ? crmPagesFor(me.role, me.permissions).map((n) => n.key) : [];
  // Open the first page this account may see.
  if (me && allowedTabs.length > 0 && !allowedTabs.includes(tab)) {
    queueMicrotask(() => setTab(allowedTabs[0] as typeof tab));
  }

  return (
    <div className={theme === 'dark' ? 'dark' : ''}>
      <div className="min-h-screen flex bg-background text-foreground">
        {/* Mobile overlay */}
        {mobileMenu && <div className="fixed inset-0 z-40 bg-black/40 backdrop-blur-sm lg:hidden" onClick={() => setMobileMenu(false)} />}

        {/* Sidebar */}
        <Sidebar
          admin={admin}
          userRole={userRole}
          permissions={me?.permissions ?? null}
          tab={tab}
          setTab={setTab}
          department={department}
          setDepartment={setDepartment}
          mobileMenu={mobileMenu}
          setMobileMenu={setMobileMenu}
          theme={theme}
          toggleTheme={toggleTheme}
          lang={lang}
          changeLang={changeLang}
          T={T}
          onLogout={handleLogout}
        />

        {/* Main content */}
        <div className="flex-1 overflow-auto">
          {/* Top bar */}
          <TopBar
            tab={tab}
            department={department}
            setMobileMenu={setMobileMenu}
            token={tokenRef.current}
            tenantId={tenantIdRef.current}
            notifications={notifications}
            unreadCount={unreadCount}
            setUnreadCount={setUnreadCount}
            showNotifications={showNotifications}
            setShowNotifications={setShowNotifications}
            setSelectedLead={setSelectedLead}
            T={T}
            onBrandSwitch={handleBrandSwitch}
          />

          {/* Content */}
          <div className="p-3 lg:p-6">
            {tab === 'dashboard' && <DashboardTab dashboard={dashboard} T={T} />}
            {tab === 'pipeline' && <PipelineTab leads={leads} brokerConfig={brokerConfig} onSelectLead={setSelectedLead} />}
            {tab === 'leads' && (
              <LeadsTab
                leads={leads}
                totalLeads={totalLeads}
                search={search}
                setSearch={setSearch}
                statusFilter={statusFilter}
                setStatusFilter={setStatusFilter}
                department={department}
                agents={agents}
                brokerConfig={brokerConfig}
                token={token}
                tenantId={tenantId}
                onSelectLead={setSelectedLead}
                onShowNewLead={() => setShowNewLead(true)}
                onLoadLeads={loadLeads}
                onLoadDashboard={loadDashboard}
                T={T}
              />
            )}
            {tab === 'tasks' && (
              <TasksTab tasks={tasks} token={token} tenantId={tenantId} onLoadTasks={loadTasks} />
            )}
            {tab === 'affiliates' && (
              <AffiliatesTab affiliates={affiliates} onShowNewAffiliate={() => setShowNewAffiliate(true)} />
            )}
            {tab === 'reports' && (
              <ReportsTab
                reports={reports}
                reportsLoading={reportsLoading}
                token={tokenRef.current}
                tenantId={tenantIdRef.current}
                setReports={setReports}
                setReportsLoading={setReportsLoading}
                T={T}
              />
            )}
            {tab === 'retention' && allowedTabs.includes('retention') && (
              <RetentionTab
                token={token}
                tenantId={tenantId}
                dealerClients={dealerClients}
                dealerPositions={dealerPositions}
                dealerInstruments={dealerInstruments}
                dealerSelectedClient={dealerSelectedClient}
                setDealerSelectedClient={setDealerSelectedClient}
                dealerSymbol={dealerSymbol}
                setDealerSymbol={setDealerSymbol}
                dealerSide={dealerSide}
                setDealerSide={setDealerSide}
                dealerInvestAmount={dealerInvestAmount}
                setDealerInvestAmount={setDealerInvestAmount}
                dealerOutcome={dealerOutcome}
                setDealerOutcome={setDealerOutcome}
                dealerPnl={dealerPnl}
                setDealerPnl={setDealerPnl}
                dealerDuration={dealerDuration}
                setDealerDuration={setDealerDuration}
                dealerDurationUnit={dealerDurationUnit}
                setDealerDurationUnit={setDealerDurationUnit}
                dealerReason={dealerReason}
                setDealerReason={setDealerReason}
                dealerLoading={dealerLoading}
                dealerResult={dealerResult}
                bulkSelectedMap={bulkSelectedMap}
                setBulkSelectedMap={setBulkSelectedMap}
                bulkSymbol={bulkSymbol}
                setBulkSymbol={setBulkSymbol}
                bulkSide={bulkSide}
                setBulkSide={setBulkSide}
                bulkInvestPct={bulkInvestPct}
                setBulkInvestPct={setBulkInvestPct}
                bulkOutcome={bulkOutcome}
                setBulkOutcome={setBulkOutcome}
                bulkPnlPct={bulkPnlPct}
                setBulkPnlPct={setBulkPnlPct}
                bulkDuration={bulkDuration}
                setBulkDuration={setBulkDuration}
                bulkDurationUnit={bulkDurationUnit}
                setBulkDurationUnit={setBulkDurationUnit}
                bulkLoading={bulkLoading}
                bulkResult={bulkResult}
                retentionTab={retentionTab}
                setRetentionTab={setRetentionTab}
                filterClientId={filterClientId}
                setFilterClientId={setFilterClientId}
                onDealerTrade={handleDealerTrade}
                onCloseDealerTrade={handleCloseDealerTrade}
                onBulkTrade={handleBulkTrade}
                onLoadDealerData={loadDealerData}
              />
            )}
            {tab === 'emails' && (
              <EmailsTab
                emailTemplates={emailTemplates}
                setEmailTemplates={setEmailTemplates}
                brokerConfig={brokerConfig}
                setBrokerConfig={setBrokerConfig}
                canEditConfig={userRole === 'admin' || !!me?.permissions?.includes('crm.config')}
                token={tokenRef.current}
                tenantId={tenantIdRef.current}
                onShowTemplateEditor={(tpl) => { setEditingTemplate(tpl); setShowTemplateEditor(true); }}
              />
            )}
          </div>
        </div>

        {/* Modals & Slide-overs */}
        {selectedLead && (
          <LeadDetail
            lead={selectedLead}
            agents={agents}
            token={token}
            tenantId={tenantId}
            onClose={() => setSelectedLead(null)}
            onRefresh={() => { loadLeads(); loadDashboard(); }}
            sipDomain={brokerConfig?.sip_domain || ''}
          />
        )}
        {showNewLead && (
          <NewLeadModal
            token={token}
            tenantId={tenantId}
            department={department}
            onClose={() => setShowNewLead(false)}
            onLoadLeads={loadLeads}
            onLoadDashboard={loadDashboard}
          />
        )}
        {showNewAffiliate && (
          <NewAffiliateModal
            token={token}
            tenantId={tenantId}
            onClose={() => setShowNewAffiliate(false)}
            onLoadAffiliates={loadAffiliates}
          />
        )}
        {showTemplateEditor && (
          <TemplateEditorModal
            editingTemplate={editingTemplate}
            token={tokenRef.current}
            tenantId={tenantIdRef.current}
            onClose={() => setShowTemplateEditor(false)}
            setEmailTemplates={setEmailTemplates}
          />
        )}
      </div>
    </div>
  );
}
