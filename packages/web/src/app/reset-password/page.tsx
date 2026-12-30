'use client';
// Phase 1.1 — Landing page of the reset link sent by email.
// URL: /reset-password?type=user|admin&tenant=<id>&token=<raw>
import { tr, trServer } from '@/lib/tr';
import { useClientLanguage } from '@/stores/language-store';
import { useState, useEffect } from 'react';
import Link from 'next/link';
import { authApi } from '@/lib/api';
import { useBrandStore } from '@/stores/brand-store';

export default function ResetPasswordPage() {
  useClientLanguage();
  const brandName = useBrandStore((s) => s.name);
  const [type, setType] = useState<'user' | 'admin'>('user');
  const [token, setToken] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [loading, setLoading] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    try {
      const q = new URLSearchParams(window.location.search);
      if (q.get('type') === 'admin') setType('admin');
      setToken(q.get('token') || '');
      const t = q.get('tenant');
      if (t) localStorage.setItem('tradexlabel-tenant', t);
    } catch { /* ignore */ }
  }, []);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (password.length < 8) { setError(tr('Password must be at least 8 characters')); return; }
    if (password !== confirm) { setError(tr('Passwords do not match')); return; }
    setLoading(true);
    try {
      if (type === 'admin') await authApi.adminResetPassword(token, password);
      else await authApi.resetPassword(token, password);
      setDone(true);
    } catch (err) {
      setError(err instanceof Error ? trServer(err.message) : tr('Reset failed'));
    } finally {
      setLoading(false);
    }
  };

  const input =
    'w-full rounded-lg border border-stone-300 bg-white px-3.5 py-2.5 text-sm text-stone-950 placeholder:text-stone-400 transition focus:border-orange-500/60 focus:outline-none focus:ring-2 focus:ring-orange-500/20';
  const backHref = type === 'admin' ? '/crm' : '/';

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
              {tr('Choose a new password')}
            </h1>
            <p className="mt-3 text-sm text-stone-500 max-w-md">
              {type === 'admin' ? tr('Broker staff account') : tr('Trading account')}
            </p>
          </div>
        </div>

        {!token ? (
          <div className="rounded-2xl border border-red-200 bg-red-50 p-6 text-sm text-red-700">
            {tr('This link is missing its token. Request a new one from the')}{' '}
            <Link href={`/forgot-password?type=${type}`} className="font-medium underline">
              {tr('forgot password')}
            </Link>{' '}
            {tr('page.')}
          </div>
        ) : done ? (
          <div className="rounded-2xl border border-stone-200 bg-white p-6 text-sm text-stone-700">
            {tr('Your password has been changed.')}
            <div className="mt-5">
              <Link
                href={backHref}
                className="inline-flex items-center gap-2 text-xs font-semibold text-orange-600 hover:text-orange-700"
              >
                {tr('Sign in')}
                <span>→</span>
              </Link>
            </div>
          </div>
        ) : (
          <form onSubmit={submit} className="space-y-4 rounded-2xl border border-stone-200 bg-white p-6 shadow-sm">
            <div>
              <label className="mb-1.5 block text-xs font-medium uppercase tracking-wider text-stone-500">
                {tr('New password')}
              </label>
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
                minLength={8}
                className={input}
              />
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-medium uppercase tracking-wider text-stone-500">
                {tr('Confirm password')}
              </label>
              <input
                type="password"
                value={confirm}
                onChange={(e) => setConfirm(e.target.value)}
                required
                minLength={8}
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
              {loading ? tr('Saving…') : tr('Save new password')}
              <span className="text-orange-400 transition-transform group-hover:translate-x-0.5">→</span>
            </button>
          </form>
        )}
      </div>
    </main>
  );
}
