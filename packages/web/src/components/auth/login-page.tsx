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
  useClientLanguage();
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
    <div className="relative flex min-h-screen bg-stone-50 text-stone-950 antialiased">
      <LanguageSwitch className="absolute top-5 right-5 z-20 bg-white/80 backdrop-blur" />

      {/* Left panel — editorial photo + overlay */}
      <div className="relative hidden overflow-hidden lg:flex lg:w-[520px] xl:w-[600px]">
        <img
          src="/brand/hero/trader-desk.webp"
          alt=""
          aria-hidden
          loading="lazy"
          decoding="async"
          className="absolute inset-0 h-full w-full object-cover"
        />
        <div className="absolute inset-0 bg-gradient-to-br from-stone-950/85 via-stone-950/75 to-stone-900/60" />
        <div className="absolute inset-x-0 bottom-0 h-40 bg-gradient-to-t from-stone-950/90 to-transparent" />

        <div className="relative z-10 flex w-full flex-col justify-between p-10 text-stone-50">
          <div>
            <div className="flex items-center gap-3">
              <BrandMark size="lg" />
              <BrandName className="text-xl font-semibold tracking-tight" />
            </div>
            <p className="mt-2 text-xs uppercase tracking-[0.2em] text-stone-400">
              {tr('Online trading')}
            </p>
          </div>

          <div className="space-y-8">
            <h2 className="font-serif text-4xl leading-[1.05] tracking-tight xl:text-5xl">
              {tr('Trade smarter.')}
              <br />
              <span className="italic text-orange-400">
                {tr('Grow faster.')}
              </span>
            </h2>
            <p className="max-w-sm text-sm leading-relaxed text-stone-300">
              {tr('Trade forex, gold, silver and crypto with real-time prices.')}
            </p>

            <div className="grid grid-cols-3 gap-6 border-t border-stone-700/60 pt-6">
              {[
                ['Forex', tr('Major pairs')],
                [tr('Metals'), tr('Gold, silver')],
                ['Crypto', tr('Trades 24/7')],
              ].map(([title, sub]) => (
                <div key={title}>
                  <div className="font-serif text-xl tracking-tight text-stone-50">
                    {title}
                  </div>
                  <div className="mt-0.5 text-[11px] text-stone-400">{sub}</div>
                </div>
              ))}
            </div>
          </div>

          <p className="text-[10px] leading-relaxed text-stone-400">
            {tr('Risk Warning: Trading leveraged products carries significant risk of loss.')}
          </p>
        </div>
      </div>

      {/* Right panel — form */}
      <div className="flex flex-1 items-center justify-center p-6">
        <div className="w-full max-w-sm">
          {/* Mobile logo */}
          <div className="mb-10 text-center lg:hidden">
            <div className="mb-2 inline-flex items-center gap-2.5">
              <BrandMark size="md" />
              <BrandName className="text-lg font-semibold text-stone-950" />
            </div>
            <p className="text-xs text-stone-500">
              {mode === 'login'
                ? tr('Sign in to start trading')
                : tr('Create your trading account')}
            </p>
          </div>

          {/* Desktop header */}
          <div className="mb-10 hidden lg:block">
            <h1 className="font-serif text-4xl leading-tight tracking-tight text-stone-950">
              {mode === 'login' ? tr('Welcome back') : tr('Get started')}
            </h1>
            <p className="mt-2 text-sm text-stone-500">
              {mode === 'login'
                ? tr('Sign in to your trading account')
                : tr('Create a new trading account')}
            </p>
          </div>

          {/* Form */}
          <form onSubmit={handleSubmit} className="space-y-4">
            {resolvedTenant ? (
              <div className="rounded-lg border border-stone-200 bg-white px-3.5 py-2.5 text-xs text-stone-500">
                {tr('Signing in to')}{' '}
                <span className="font-medium text-stone-950">
                  {resolvedTenant.branding?.company_name || resolvedTenant.name}
                </span>
              </div>
            ) : (
              <div>
                <label className="mb-1.5 block text-xs font-medium uppercase tracking-wider text-stone-500">
                  {tr('Broker ID')}
                </label>
                <input
                  value={tenantId}
                  onChange={(e) => setTenantId(e.target.value)}
                  placeholder={tr('Enter your broker UUID')}
                  className="w-full rounded-lg border border-stone-300 bg-white px-3.5 py-2.5 text-sm text-stone-950 placeholder:text-stone-400 transition focus:border-orange-500/60 focus:outline-none focus:ring-2 focus:ring-orange-500/20"
                />
              </div>
            )}

            <div>
              <label className="mb-1.5 block text-xs font-medium uppercase tracking-wider text-stone-500">
                {tr('Email')}
              </label>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
                className="w-full rounded-lg border border-stone-300 bg-white px-3.5 py-2.5 text-sm text-stone-950 placeholder:text-stone-400 transition focus:border-orange-500/60 focus:outline-none focus:ring-2 focus:ring-orange-500/20"
              />
            </div>

            {mode === 'register' && (
              <div>
                <label className="mb-1.5 block text-xs font-medium uppercase tracking-wider text-stone-500">
                  {tr('Full Name')}
                </label>
                <input
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  required
                  className="w-full rounded-lg border border-stone-300 bg-white px-3.5 py-2.5 text-sm text-stone-950 placeholder:text-stone-400 transition focus:border-orange-500/60 focus:outline-none focus:ring-2 focus:ring-orange-500/20"
                />
              </div>
            )}

            <div>
              <label className="mb-1.5 block text-xs font-medium uppercase tracking-wider text-stone-500">
                {tr('Password')}
              </label>
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
                className="w-full rounded-lg border border-stone-300 bg-white px-3.5 py-2.5 text-sm text-stone-950 placeholder:text-stone-400 transition focus:border-orange-500/60 focus:outline-none focus:ring-2 focus:ring-orange-500/20"
              />
            </div>

            {mode === 'register' && (
              <label className="flex cursor-pointer items-start gap-2.5 text-xs text-stone-500">
                <input
                  type="checkbox"
                  checked={acceptTerms}
                  onChange={(e) => setAcceptTerms(e.target.checked)}
                  className="mt-0.5 accent-orange-600"
                />
                <span>
                  {tr('I have read and accept the')}{' '}
                  <a
                    href="/legal/terms"
                    target="_blank"
                    className="text-orange-600 hover:underline"
                  >
                    {tr('terms of service')}
                  </a>{' '}
                  and the{' '}
                  <a
                    href="/legal/privacy"
                    target="_blank"
                    className="text-orange-600 hover:underline"
                  >
                    {tr('privacy policy')}
                  </a>
                  .
                </span>
              </label>
            )}
            {pendingLogin && (
              <div className="space-y-2 rounded-lg border border-orange-200 bg-orange-50 px-3.5 py-3 text-xs text-stone-950">
                <div>
                  {tr('Account created. We sent a confirmation link to')}{' '}
                  <span className="font-medium">{email}</span>. You can explore
                  the platform now; trading unlocks once your email is
                  confirmed.
                </div>
                <button
                  type="button"
                  onClick={pendingLogin}
                  className="text-xs font-semibold text-orange-600 hover:underline"
                >
                  {tr('Continue to the terminal')}
                </button>
              </div>
            )}
            {error && (
              <div className="flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-700">
                <svg
                  className="h-4 w-4 shrink-0"
                  fill="none"
                  viewBox="0 0 24 24"
                  stroke="currentColor"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth={2}
                    d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z"
                  />
                </svg>
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className="w-full rounded-full bg-orange-600 px-6 py-3 text-sm font-semibold text-white transition hover:bg-orange-700 disabled:cursor-not-allowed disabled:opacity-50 active:scale-[0.98]"
            >
              {loading ? (
                <span className="flex items-center justify-center gap-2">
                  <svg
                    className="h-4 w-4 animate-spin"
                    viewBox="0 0 24 24"
                    fill="none"
                  >
                    <circle
                      className="opacity-25"
                      cx="12"
                      cy="12"
                      r="10"
                      stroke="currentColor"
                      strokeWidth="4"
                    />
                    <path
                      className="opacity-75"
                      fill="currentColor"
                      d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z"
                    />
                  </svg>
                  {tr('Processing...')}
                </span>
              ) : mode === 'login' ? (
                tr('Sign In')
              ) : (
                tr('Create Account')
              )}
            </button>
          </form>

          <div className="mt-8 space-y-2 text-center">
            {mode === 'login' && (
              <div>
                <a
                  href={`/forgot-password?type=user${tenantId ? `&tenant=${tenantId}` : ''}`}
                  className="text-xs text-stone-500 transition-colors hover:text-orange-600"
                >
                  {tr('Forgot your password?')}
                </a>
              </div>
            )}
            <button
              type="button"
              onClick={() => {
                setMode(mode === 'login' ? 'register' : 'login');
                setError('');
              }}
              className="text-xs text-stone-500 transition-colors hover:text-orange-600"
            >
              {mode === 'login'
                ? tr("Don't have an account? Register")
                : tr('Already have an account? Sign in')}
            </button>
          </div>

          <p className="mt-8 text-center text-[10px] leading-relaxed text-stone-400 lg:hidden">
            {tr('Risk Warning: Trading CFDs involves significant risk of loss.')}
          </p>
        </div>
      </div>
    </div>
  );
}
