'use client';
// Standalone /crm entry point (30 Dec 2026). Thin shell around CrmWorkspace:
// login, theme + language, sidebar. The admin unified console mounts the same
// CrmWorkspace inline next to its own tabs, so switching from Back Office to
// CRM there never swaps pages or menus — only the content area changes.
import { tr, setCrmLang } from '@/lib/tr';
import { BrandName, BrandMark } from '@/components/brand/brand-mark';
import { useEffect, useState, Component, type ReactNode } from 'react';
import { useResolvedTenant } from '@/hooks/use-resolved-tenant';
import { adminApi } from '@/lib/api';
import { useThemeStore } from '@/stores/theme-store';
import { t, getLang, setLang, type Lang } from '@/lib/i18n';
import { Sidebar, crmPagesFor } from '@/components/crm/Sidebar';
import { CrmWorkspace, type CrmTabKey } from '@/components/crm/CrmWorkspace';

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

function LoginPanel({ onLogin }: { onLogin: (token: string, tenantId: string, admin: any) => void }) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const { tenantId, setTenantId } = useResolvedTenant();
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const theme = useThemeStore((s) => s.theme);

  useEffect(() => {
    const saved = localStorage.getItem('crm_session');
    if (saved) {
      try {
        const s = JSON.parse(saved);
        if (s.token) {
          const payload = JSON.parse(atob(s.token.split('.')[1]));
          if (payload.exp * 1000 > Date.now()) onLogin(s.token, s.tenantId, s.admin);
          else localStorage.removeItem('crm_session');
        }
      } catch { localStorage.removeItem('crm_session'); }
    }
  }, []);

  const handleLogin = async () => {
    setLoading(true); setError('');
    try {
      const d = await adminApi.login({ email, password, tenant_id: tenantId });
      localStorage.setItem('crm_session', JSON.stringify({ token: d.token, tenantId, admin: d.admin }));
      // Mirror to the admin + dealer stores: /admin and /dealer stand on their own,
      // and signing in on /crm should let someone open either without re-auth.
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
        <div className="relative hidden overflow-hidden lg:flex lg:w-[480px] xl:w-[540px]">
          <img src="/brand/hero/trader-desk.webp" alt="" aria-hidden loading="lazy" decoding="async" className="absolute inset-0 h-full w-full object-cover" />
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
              <h1 className="mt-10 font-serif text-4xl leading-[1.05] tracking-tight xl:text-5xl">{tr('Enterprise Broker Management')}</h1>
              <p className="mt-4 max-w-sm text-sm leading-relaxed text-stone-300">{tr('Leads, retention, affiliates — one console for the whole broker, in the same system as the terminal.')}</p>
            </div>
            <div className="space-y-6 border-t border-stone-700/60 pt-8">
              {[{ title: tr('Lead Pipeline'), desc: tr('Track every lead from first contact to conversion') },
                { title: tr('1-Click Calling'), desc: tr('Call leads instantly with built-in call logging') },
                { title: tr('Affiliate Management'), desc: tr('Track commissions, payouts, and partner performance') }].map((f) => (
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
        <div className="flex-1 flex items-center justify-center p-8">
          <div className="w-full max-w-[380px]">
            <div className="mb-10">
              <h2 className="font-serif text-4xl leading-tight tracking-tight text-foreground">{tr('Welcome back')}</h2>
              <p className="mt-2 text-sm text-muted-foreground">{tr('Sign in to your CRM dashboard')}</p>
            </div>
            <div className="space-y-4">
              <div>
                <label className="text-xs font-medium text-muted-foreground mb-1.5 block">{tr('Tenant ID')}</label>
                <input value={tenantId} onChange={(e) => setTenantId(e.target.value)} className="w-full bg-background border border-border rounded-xl px-4 py-3 text-sm font-mono focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary/50 transition-all" />
              </div>
              <div>
                <label className="text-xs font-medium text-muted-foreground mb-1.5 block">{tr('Email')}</label>
                <input value={email} onChange={(e) => setEmail(e.target.value)} className="w-full bg-background border border-border rounded-xl px-4 py-3 text-sm focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary/50 transition-all" />
              </div>
              <div>
                <label className="text-xs font-medium text-muted-foreground mb-1.5 block">{tr('Password')}</label>
                <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && handleLogin()} className="w-full bg-background border border-border rounded-xl px-4 py-3 text-sm focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary/50 transition-all" />
              </div>
              {error && <div className="text-sm text-red-400 bg-red-500/10 border border-red-500/20 rounded-xl px-4 py-3 flex items-center gap-2"><span className="text-red-400">⚠</span> {error}</div>}
              <button onClick={handleLogin} disabled={loading} className="w-full rounded-full bg-orange-600 px-6 py-3 text-sm font-semibold text-white transition hover:bg-orange-700 disabled:cursor-not-allowed disabled:opacity-50 active:scale-[0.98]">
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
  setCrmLang(lang);

  const [token, setToken] = useState('');
  const { tenantId, setTenantId } = useResolvedTenant();
  const [admin, setAdmin] = useState<any>(null);

  const initialTab: CrmTabKey = (() => {
    if (typeof window === 'undefined') return 'dashboard';
    const q = new URLSearchParams(window.location.search).get('tab');
    const valid: CrmTabKey[] = ['dashboard', 'pipeline', 'leads', 'tasks', 'affiliates', 'retention', 'emails', 'reports'];
    return q && valid.includes(q as CrmTabKey) ? (q as CrmTabKey) : 'dashboard';
  })();
  const [tab, setTab] = useState<CrmTabKey>(initialTab);
  const [department, setDepartment] = useState<'ALL' | 'SELLER' | 'RETENTION'>('ALL');
  const [mobileMenu, setMobileMenu] = useState(false);
  const [me, setMe] = useState<{ role: string; permissions: string[] } | null>(null);
  useEffect(() => { if (token) adminApi.getMe(token, tenantId).then(setMe).catch(() => setMe({ role: 'none', permissions: [] })); }, [token, tenantId]);

  const handleLogin = (tk: string, tid: string, a: any) => { setToken(tk); setTenantId(tid); setAdmin(a); };
  const handleLogout = () => { localStorage.removeItem('crm_session'); setToken(''); };
  const handleBrandSwitch = (brandId: string) => {
    if (brandId === tenantId) return;
    try {
      const raw = localStorage.getItem('crm_session');
      if (raw) {
        const s = JSON.parse(raw);
        s.tenantId = brandId;
        localStorage.setItem('crm_session', JSON.stringify(s));
      }
    } catch { /* ignore */ }
    window.location.reload();
  };

  if (!token) return <LoginPanel onLogin={handleLogin} />;

  const userRole = me?.role || admin?.role || 'admin';

  return (
    <div className={theme === 'dark' ? 'dark' : ''}>
      <div className="min-h-screen flex bg-background text-foreground">
        {mobileMenu && <div className="fixed inset-0 z-40 bg-black/40 backdrop-blur-sm lg:hidden" onClick={() => setMobileMenu(false)} />}
        <Sidebar
          admin={admin}
          userRole={userRole}
          permissions={me?.permissions ?? null}
          tab={tab}
          setTab={setTab as (t: string) => void}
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
        <CrmWorkspace
          token={token}
          tenantId={tenantId}
          admin={admin}
          tab={tab}
          setTab={setTab}
          lang={lang}
          T={T}
          setMobileMenu={setMobileMenu}
          onBrandSwitch={handleBrandSwitch}
        />
      </div>
    </div>
  );
}
