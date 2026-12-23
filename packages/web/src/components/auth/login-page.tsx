'use client';
import { tr, trServer } from '@/lib/tr';
import { LanguageSwitch } from '@/stores/language-store';
import { useClientLanguage } from '@/stores/language-store';
import { BrandMark, BrandName } from '@/components/brand/brand-mark';
import { useState } from 'react';
import { useResolvedTenant } from '@/hooks/use-resolved-tenant';
import { useAuthStore } from '@/stores/auth-store';
import { authApi } from '@/lib/api';

export function LoginPage() {
  useClientLanguage(); // English / French
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [name, setName] = useState('');
  const [acceptTerms, setAcceptTerms] = useState(false);
  const { tenantId, setTenantId, tenant: resolvedTenant } = useResolvedTenant();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [pendingLogin, setPendingLogin] = useState<null | (() => void)>(null);
  const login = useAuthStore((s) => s.login);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!tenantId) { setError(tr('Please enter your Broker ID')); return; }
    setLoading(true); setError('');
    try {
      if (mode === 'login') {
        const data = await authApi.login(tenantId, { email, password });
        login({ token: data.token, refreshToken: data.refreshToken, user: data.user, tenantId, execution_mode: data.execution_mode });
      } else {
        if (!acceptTerms) { setError(tr('Please accept the terms of service and privacy policy')); setLoading(false); return; }
        const data = await authApi.register(tenantId, { email, password, name, accept_terms: true });
        const enter = () => login({ token: data.token, refreshToken: data.refreshToken, user: data.user, tenantId, execution_mode: data.execution_mode });
        if (data.email_verification_required) setPendingLogin(() => enter); else enter();
      }
    } catch (err: any) {
      setError(trServer(err.message));
    } finally { setLoading(false); }
  };

  const brandDisplay = resolvedTenant?.branding?.company_name || resolvedTenant?.name;

  return (
    <div className="min-h-screen relative overflow-hidden bg-background text-foreground">
      {/* Soft orange glow + dot grid */}
      <div aria-hidden className="absolute inset-0 pointer-events-none">
        <div className="absolute -top-56 -left-40 w-[720px] h-[720px] rounded-full"
             style={{ background: 'radial-gradient(circle, hsl(var(--primary) / 0.10), transparent 62%)' }} />
        <div className="absolute inset-0 bg-dots opacity-50 [mask-image:radial-gradient(60%_50%_at_20%_10%,black,transparent)]" />
      </div>

      <div className="relative z-10 grid lg:grid-cols-[minmax(0,1fr)_minmax(0,1.08fr)] min-h-screen max-w-[1440px] mx-auto">
        {/* Left — form */}
        <div className="flex flex-col px-6 sm:px-10 lg:px-14 py-6">
          <header className="flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <BrandMark size="md" />
              <BrandName className="text-base font-bold tracking-tight" />
            </div>
            <LanguageSwitch className="bg-card shadow-[var(--shadow-xs)]" />
          </header>

          <main className="flex-1 flex items-center justify-center py-10">
            <div className="w-full max-w-[420px] animate-in fade-in slide-in-from-bottom-2">
              <div className="pill pill-primary">
                <span className="w-1.5 h-1.5 rounded-full bg-primary pulse-live" />
                {tr('Live markets · 24/7')}
              </div>

              <h1 className="display mt-5 text-[34px] sm:text-4xl font-semibold leading-[1.05]">
                {mode === 'login' ? tr('Welcome back') : tr('Get started')}
              </h1>
              <p className="mt-2 text-[15px] text-muted-foreground">
                {mode === 'login' ? tr('Sign in to your trading account') : tr('Create a new trading account')}
              </p>

              {/* Mode toggle */}
              <div className="relative grid grid-cols-2 p-1 mt-8 rounded-2xl bg-secondary border border-border">
                <div
                  aria-hidden
                  className="absolute top-1 bottom-1 left-1 w-[calc(50%-4px)] rounded-xl bg-card shadow-[var(--shadow-sm)] border border-border transition-transform duration-300 ease-out"
                  style={{ transform: mode === 'login' ? 'translateX(0%)' : 'translateX(100%)' }}
                />
                {(['login', 'register'] as const).map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => { setMode(m); setError(''); }}
                    className={`relative z-10 h-10 text-sm font-semibold transition-colors ${mode === m ? 'text-foreground' : 'text-muted-foreground hover:text-foreground'}`}
                  >
                    {m === 'login' ? tr('Sign in') : tr('Create account')}
                  </button>
                ))}
              </div>

              <form onSubmit={handleSubmit} className="mt-6 space-y-4">
                {resolvedTenant ? (
                  <div className="flex items-center gap-2 text-xs rounded-xl px-3.5 py-2.5 surface-tint">
                    <svg className="w-3.5 h-3.5 shrink-0 text-primary" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" /></svg>
                    <span className="text-muted-foreground">{tr('Signing in to')}</span>
                    <span className="font-semibold truncate">{brandDisplay}</span>
                  </div>
                ) : (
                  <Field label={tr('Broker ID')}>
                    <input value={tenantId} onChange={(e) => setTenantId(e.target.value)} placeholder={tr('Enter your broker UUID')} className={fieldClass} />
                  </Field>
                )}

                <Field label={tr('Email')}>
                  <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} required className={fieldClass} />
                </Field>

                {mode === 'register' && (
                  <Field label={tr('Full Name')}>
                    <input value={name} onChange={(e) => setName(e.target.value)} required className={fieldClass} />
                  </Field>
                )}

                <Field label={tr('Password')}>
                  <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} required className={fieldClass} />
                </Field>

                {mode === 'register' && (
                  <label className="flex items-start gap-2.5 text-xs text-muted-foreground cursor-pointer select-none">
                    <input type="checkbox" checked={acceptTerms} onChange={(e) => setAcceptTerms(e.target.checked)}
                      className="mt-0.5 w-4 h-4" style={{ accentColor: 'hsl(var(--primary))' }} />
                    <span>
                      {tr('I have read and accept the')}{' '}
                      <a href="/legal/terms" target="_blank" className="font-medium text-primary underline-offset-2 hover:underline">{tr('terms of service')}</a>{' '}
                      and the{' '}
                      <a href="/legal/privacy" target="_blank" className="font-medium text-primary underline-offset-2 hover:underline">{tr('privacy policy')}</a>.
                    </span>
                  </label>
                )}

                {pendingLogin && (
                  <div className="text-xs rounded-xl px-3.5 py-3 space-y-2 surface-tint">
                    <div>
                      {tr('Account created. We sent a confirmation link to')}{' '}
                      <span className="font-semibold">{email}</span>. You can explore the platform now; trading unlocks once your email is confirmed.
                    </div>
                    <button type="button" onClick={pendingLogin} className="text-xs font-semibold text-primary hover:underline">
                      {tr('Continue to the terminal')}
                    </button>
                  </div>
                )}
                {error && (
                  <div className="flex items-center gap-2 text-xs rounded-xl px-3.5 py-2.5 bg-destructive/10 border border-destructive/25 text-destructive">
                    <svg className="w-4 h-4 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" /></svg>
                    {error}
                  </div>
                )}

                <button
                  type="submit"
                  disabled={loading}
                  className="group relative w-full h-12 rounded-xl font-semibold text-[15px] text-primary-foreground gradient-primary overflow-hidden shadow-[0_10px_28px_hsl(var(--primary)/0.35)] hover:shadow-[0_14px_34px_hsl(var(--primary)/0.45)] disabled:opacity-60 disabled:cursor-not-allowed transition-all active:scale-[0.99]"
                >
                  <span aria-hidden className="absolute inset-x-0 top-0 h-px bg-white/40" />
                  <span className="relative flex items-center justify-center gap-2">
                    {loading ? (
                      <>
                        <svg className="animate-spin w-4 h-4" viewBox="0 0 24 24" fill="none">
                          <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                          <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
                        </svg>
                        {tr('Processing...')}
                      </>
                    ) : (
                      <>
                        {mode === 'login' ? tr('Sign In') : tr('Create Account')}
                        <svg className="w-4 h-4 transition-transform group-hover:translate-x-0.5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 7l5 5m0 0l-5 5m5-5H6" /></svg>
                      </>
                    )}
                  </span>
                </button>
              </form>

              <div className="mt-5 flex items-center justify-between text-xs text-muted-foreground">
                {mode === 'login' ? (
                  <a href={`/forgot-password?type=user${tenantId ? `&tenant=${tenantId}` : ''}`} className="hover:text-primary transition-colors">
                    {tr('Forgot your password?')}
                  </a>
                ) : <span />}
                <button
                  type="button"
                  onClick={() => { setMode(mode === 'login' ? 'register' : 'login'); setError(''); }}
                  className="font-medium text-foreground hover:text-primary transition-colors"
                >
                  {mode === 'login' ? tr("Don't have an account? Register") : tr('Already have an account? Sign in')}
                </button>
              </div>
            </div>
          </main>

          <p className="text-[11px] text-muted-foreground/80 max-w-[420px] mx-auto w-full">
            {tr('Risk Warning: Trading CFDs involves significant risk of loss.')}
          </p>
        </div>

        {/* Right — brand panel (always white, carries the 3D visual) */}
        <aside className="hidden lg:flex p-4 xl:p-5">
          <div className="relative flex-1 flex flex-col overflow-hidden rounded-[32px] bg-white border border-[hsl(30_14%_90%)] text-[hsl(20_14%_9%)] shadow-[0_30px_80px_rgba(41,24,12,0.10)]">
            <div aria-hidden className="absolute -top-40 -right-32 w-[560px] h-[560px] rounded-full"
                 style={{ background: 'radial-gradient(circle, hsl(var(--primary) / 0.14), transparent 62%)' }} />

            <div className="relative px-12 xl:px-14 pt-14 xl:pt-16 animate-in fade-in slide-in-from-right">
              <h2 className="display text-5xl xl:text-6xl font-semibold leading-[1.02]">
                {tr('Trade smarter.')}
                <br />
                <span className="text-gradient-primary">{tr('Grow faster.')}</span>
              </h2>
              <p className="mt-5 text-lg leading-relaxed max-w-md text-[hsl(20_6%_38%)]">
                {tr('Trade forex, gold, silver and crypto with real-time prices.')}
              </p>
            </div>

            <div className="absolute inset-x-0 bottom-0 top-[34%]">
              <img
                src="/brand/glass-ribbon.webp"
                alt=""
                aria-hidden
                width={1600}
                height={1200}
                decoding="async"
                className="absolute inset-0 w-full h-full object-contain object-bottom scale-110 [mask-image:linear-gradient(to_bottom,transparent,black_18%)]"
              />
            </div>

            <div className="relative mt-auto grid grid-cols-3 gap-3 px-6 pb-6">
              {[
                { k: 'Forex', v: tr('Major pairs') },
                { k: tr('Metals'), v: tr('Gold, silver') },
                { k: 'Crypto', v: tr('Trades 24/7') },
              ].map((it) => (
                <div key={it.k} className="rounded-2xl px-4 py-3.5 bg-white/80 backdrop-blur-md border border-[hsl(30_14%_90%)] shadow-[0_4px_14px_rgba(41,24,12,0.06)]">
                  <div className="flex items-center gap-2">
                    <span className="w-1.5 h-1.5 rounded-full bg-primary" />
                    <span className="text-[15px] font-semibold tracking-tight">{it.k}</span>
                  </div>
                  <div className="text-xs mt-0.5 text-[hsl(20_6%_44%)]">{it.v}</div>
                </div>
              ))}
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
}

const fieldClass = 'input-field h-11';

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="block">
      <span className="block text-xs font-medium text-foreground/80 mb-1.5">{label}</span>
      {children}
    </label>
  );
}
