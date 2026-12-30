'use client';
// Phase 1.1 — "Forgot password" request page, shared by traders (type=user)
// and broker staff (type=admin). Always shows the same confirmation whether
// or not the email exists (no account enumeration).
import { tr, trServer } from '@/lib/tr';
import { useClientLanguage } from '@/stores/language-store';
import { useState, useEffect } from 'react';
import Link from 'next/link';
import { authApi } from '@/lib/api';
import { useBrandStore } from '@/stores/brand-store';

export default function ForgotPasswordPage() {
  useClientLanguage();
  const brandName = useBrandStore((s) => s.name);
  const [type, setType] = useState<'user' | 'admin'>('user');
  const [tenantId, setTenantId] = useState('');
  const [email, setEmail] = useState('');
  const [loading, setLoading] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    try {
      const q = new URLSearchParams(window.location.search);
      if (q.get('type') === 'admin') setType('admin');
      const t = q.get('tenant') || localStorage.getItem('tradexlabel-tenant') || '';
      if (t) setTenantId(t);
    } catch { /* ignore */ }
  }, []);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (!tenantId) { setError(tr('Broker (tenant) ID is required')); return; }
    setLoading(true);
    try {
      if (type === 'admin') await authApi.adminForgotPassword(tenantId, email);
      else await authApi.forgotPassword(tenantId, email);
      setDone(true);
    } catch (err) {
      setError(err instanceof Error ? trServer(err.message) : tr('Request failed'));
    } finally {
      setLoading(false);
    }
  };

  const input =
    'w-full rounded-lg border border-stone-300 bg-white px-3.5 py-2.5 text-sm text-stone-950 placeholder:text-stone-400 transition focus:border-orange-500/60 focus:outline-none focus:ring-2 focus:ring-orange-500/20';

  return (
    <main className="flex min-h-screen items-center justify-center bg-stone-50 px-4 text-stone-950 antialiased">
      <div className="w-full max-w-md">
        <div className="mb-10">
          <div className="border-t-[2px] border-orange-600 pt-5">
            <div className="flex items-center gap-3 text-[11px] uppercase tracking-[0.22em] text-stone-500">
              <span>{brandName}</span>
              <span className="text-orange-600">·</span>
              <span>{tr('Recovery')}</span>
            </div>
            <h1 className="mt-3 font-serif italic text-5xl leading-[1] tracking-tight">
              {tr('Reset your password')}
            </h1>
            <p className="mt-3 text-sm text-stone-500 max-w-md">
              {type === 'admin'
                ? tr('Broker staff account')
                : tr('Trading account')} — {tr('enter the email you signed up with.')}
            </p>
          </div>
        </div>

        {done ? (
          <div className="rounded-2xl border border-stone-200 bg-white p-6 text-sm text-stone-700">
            {tr('If an account exists for')}{' '}
            <span className="font-medium text-stone-950">{email}</span>
            {tr(', a reset link has been sent. It is valid for 30 minutes.')}
            <div className="mt-5">
              <Link
                href="/"
                className="inline-flex items-center gap-2 text-xs font-semibold text-orange-600 hover:text-orange-700"
              >
                {tr('Back to sign in')}
                <span>→</span>
              </Link>
            </div>
          </div>
        ) : (
          <form onSubmit={submit} className="space-y-4 rounded-2xl border border-stone-200 bg-white p-6 shadow-sm">
            <div>
              <label className="mb-1.5 block text-xs font-medium uppercase tracking-wider text-stone-500">
                {tr('Broker ID')}
              </label>
              <input
                value={tenantId}
                onChange={(e) => setTenantId(e.target.value)}
                required
                className={`${input} font-mono`}
              />
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-medium uppercase tracking-wider text-stone-500">
                {tr('Email')}
              </label>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
                className={input}
              />
            </div>
            {error && (
              <div className="rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-700">
                {error}
              </div>
            )}
            <button
              type="submit"
              disabled={loading}
              className="group inline-flex w-full items-center justify-center gap-2 rounded-full bg-stone-950 px-6 py-3 text-sm font-medium text-stone-50 transition hover:bg-stone-800 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {loading ? tr('Sending…') : tr('Send reset link')}
              <span className="text-orange-400 transition-transform group-hover:translate-x-0.5">→</span>
            </button>
            <div className="pt-1 text-center">
              <Link
                href={type === 'admin' ? '/crm' : '/'}
                className="text-xs text-stone-500 transition-colors hover:text-orange-600"
              >
                {tr('Back to sign in')}
              </Link>
            </div>
          </form>
        )}
      </div>
    </main>
  );
}
