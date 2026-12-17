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
  useClientLanguage(); // 17 Dec 2026: English / French (stores/language-store)
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [name, setName] = useState('');
  const [acceptTerms, setAcceptTerms] = useState(false); // Phase 1.13
  const { tenantId, setTenantId, tenant: resolvedTenant } = useResolvedTenant(); // Phase 1.4
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  // Phase 1.2: after registering, hold the session until the user has read the confirmation notice.
  const [pendingLogin, setPendingLogin] = useState<null | (() => void)>(null);
  const login = useAuthStore((s) => s.login);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!tenantId) {
      setError(tr('Please enter your Broker ID'));
      return;
    }
    setLoading(true);
    setError('');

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
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex bg-background relative">
      <LanguageSwitch className="absolute top-4 right-4 z-20 bg-card" />
      {/* Left panel — branding (bicolor: dark panel) */}
      <div className="hidden lg:flex lg:w-[480px] xl:w-[540px] surface-sidebar flex-col justify-between p-10 relative overflow-hidden">
        {/* Background decoration */}
        <div className="absolute inset-0 overflow-hidden pointer-events-none">
          <div className="absolute -top-24 -right-24 w-64 h-64 rounded-full bg-blue-500/10 blur-3xl" />
          <div className="absolute -bottom-24 -left-24 w-64 h-64 rounded-full bg-blue-400/5 blur-3xl" />
          <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-96 h-96 rounded-full bg-blue-500/5 blur-3xl" />
        </div>

        <div className="relative z-10">
          <div className="flex items-center gap-3 mb-2">
            <BrandMark size="lg" />
            <BrandName className="text-xl font-bold" />
          </div>
          <p className="text-sm sidebar-muted mt-1">{tr('Online trading')}</p>
        </div>

        <div className="relative z-10 space-y-8">
          <div>
            <h2 className="text-2xl font-bold leading-tight">
              {tr('Trade smarter.')}<br />
              <span className="text-blue-400">{tr('Grow faster.')}</span>
            </h2>
            <p className="sidebar-muted text-sm mt-3 leading-relaxed max-w-sm">
              {tr('Trade forex, gold, silver and crypto with real-time prices.')}
            </p>
          </div>

          {/* What is actually offered (16 Dec 2026). The old "500+ instruments,
              0.1 ms execution, 1:500 leverage" figures were invented. */}
          <div className="flex gap-6">
            {[['Forex', tr('Major pairs')], [tr('Metals'), tr('Gold, silver')], ['Crypto', tr('Trades 24/7')]].map(([title, sub]) => (
              <div key={title}>
                <div className="text-2xl font-bold text-primary">{title}</div>
                <div className="text-[11px] sidebar-muted">{sub}</div>
              </div>
            ))}
          </div>
        </div>

        <div className="relative z-10">
          <p className="text-[10px] sidebar-muted">
            {tr('Risk Warning: Trading leveraged products carries significant risk of loss.')}
          </p>
        </div>
      </div>

      {/* Right panel — form */}
      <div className="flex-1 flex items-center justify-center p-6">
        <div className="w-full max-w-sm">
          {/* Mobile logo */}
          <div className="text-center mb-8 lg:hidden">
            <div className="inline-flex items-center gap-2.5 mb-2">
              <BrandMark size="md" />
              <BrandName className="text-lg font-bold text-foreground" />
            </div>
            <p className="text-xs text-muted-foreground">
              {mode === 'login' ? tr('Sign in to start trading') : tr('Create your trading account')}
            </p>
          </div>

          {/* Desktop header */}
          <div className="hidden lg:block mb-8">
            <h1 className="text-2xl font-bold text-foreground">
              {mode === 'login' ? tr('Welcome back') : tr('Get started')}
            </h1>
            <p className="text-sm text-muted-foreground mt-1">
              {mode === 'login' ? tr('Sign in to your trading account') : tr('Create a new trading account')}
            </p>
          </div>

          {/* Form */}
          <form onSubmit={handleSubmit} className="space-y-4">
            {resolvedTenant ? (
              // Phase 1.4: served on the broker's own domain — no id to type.
              <div className="text-xs text-muted-foreground">
                {tr('Signing in to')} <span className="font-medium text-foreground">{resolvedTenant.branding?.company_name || resolvedTenant.name}</span>
              </div>
            ) : (
              <div>
                <label className="text-xs text-muted-foreground font-medium block mb-1.5">{tr('Broker ID')}</label>
                <input
                  value={tenantId}
                  onChange={(e) => setTenantId(e.target.value)}
                  placeholder={tr('Enter your broker UUID')}
                  className="w-full bg-card border border-border rounded-lg text-sm px-3.5 py-2.5 text-foreground placeholder:text-muted-foreground/40 focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary/40 transition"
                />
              </div>
            )}

            <div>
              <label className="text-xs text-muted-foreground font-medium block mb-1.5">{tr('Email')}</label>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
                className="w-full bg-card border border-border rounded-lg text-sm px-3.5 py-2.5 text-foreground placeholder:text-muted-foreground/40 focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary/40 transition"
              />
            </div>

            {mode === 'register' && (
              <div>
                <label className="text-xs text-muted-foreground font-medium block mb-1.5">{tr('Full Name')}</label>
                <input
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  required
                  className="w-full bg-card border border-border rounded-lg text-sm px-3.5 py-2.5 text-foreground placeholder:text-muted-foreground/40 focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary/40 transition"
                />
              </div>
            )}

            <div>
              <label className="text-xs text-muted-foreground font-medium block mb-1.5">{tr('Password')}</label>
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
                className="w-full bg-card border border-border rounded-lg text-sm px-3.5 py-2.5 text-foreground placeholder:text-muted-foreground/40 focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary/40 transition"
              />
            </div>

            {mode === 'register' && (
              <label className="flex items-start gap-2.5 text-xs text-muted-foreground cursor-pointer">
                <input type="checkbox" checked={acceptTerms} onChange={(e) => setAcceptTerms(e.target.checked)} className="mt-0.5 accent-primary" />
                <span>
                  {tr('I have read and accept the')} <a href="/legal/terms" target="_blank" className="text-primary hover:underline">{tr('terms of service')}</a> and the{' '}
                  <a href="/legal/privacy" target="_blank" className="text-primary hover:underline">{tr('privacy policy')}</a>.
                </span>
              </label>
            )}
            {pendingLogin && (
              <div className="text-xs text-foreground bg-primary/10 border border-primary/20 rounded-lg px-3.5 py-3 space-y-2">
                <div>{tr('Account created. We sent a confirmation link to')} <span className="font-medium">{email}</span>. You can explore the platform now; trading unlocks once your email is confirmed.</div>
                <button type="button" onClick={pendingLogin} className="text-xs font-semibold text-primary hover:underline">{tr('Continue to the terminal')}</button>
              </div>
            )}
            {error && (
              <div className="text-xs text-sell bg-sell/10 border border-sell/20 rounded-lg px-3.5 py-2.5 flex items-center gap-2">
                <svg className="w-4 h-4 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                </svg>
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className="w-full bg-gradient-to-r from-blue-500 to-blue-600 hover:from-blue-600 hover:to-blue-700 text-white font-semibold text-sm py-3 rounded-lg transition-all disabled:opacity-50 disabled:cursor-not-allowed shadow-lg shadow-blue-500/25 active:scale-[0.98]"
            >
              {loading ? (
                <span className="flex items-center justify-center gap-2">
                  <svg className="animate-spin w-4 h-4" viewBox="0 0 24 24" fill="none">
                    <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                    <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
                  </svg>
                  {tr('Processing...')}
                </span>
              ) : mode === 'login' ? tr('Sign In') : tr('Create Account')}
            </button>
          </form>

          <div className="mt-6 text-center space-y-2">
            {mode === 'login' && (
              <div>
                <a href={`/forgot-password?type=user${tenantId ? `&tenant=${tenantId}` : ''}`} className="text-xs text-muted-foreground hover:text-primary transition-colors">
                  {tr('Forgot your password?')}
                </a>
              </div>
            )}
            <button
              type="button"
              onClick={() => { setMode(mode === 'login' ? 'register' : 'login'); setError(''); }}
              className="text-xs text-muted-foreground hover:text-primary transition-colors"
            >
              {mode === 'login' ? tr("Don't have an account? Register") : tr('Already have an account? Sign in')}
            </button>
          </div>

          {/* Risk warning - mobile */}
          <p className="text-center text-[10px] text-muted-foreground/50 mt-6 lg:hidden">
            {tr('Risk Warning: Trading CFDs involves significant risk of loss.')}
          </p>
        </div>
      </div>
    </div>
  );
}
