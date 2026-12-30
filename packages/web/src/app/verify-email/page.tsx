'use client';
// Phase 1.2 — Landing page of the "confirm your email" link.
// URL: /verify-email?tenant=<id>&token=<raw>
import { tr, trServer } from '@/lib/tr';
import { useClientLanguage } from '@/stores/language-store';
import { useState, useEffect } from 'react';
import Link from 'next/link';
import { authApi } from '@/lib/api';
import { useBrandStore } from '@/stores/brand-store';

export default function VerifyEmailPage() {
  useClientLanguage();
  const brandName = useBrandStore((s) => s.name);
  const [state, setState] = useState<'working' | 'done' | 'error' | 'missing'>('working');
  const [message, setMessage] = useState('');

  useEffect(() => {
    let token = '';
    try {
      const q = new URLSearchParams(window.location.search);
      token = q.get('token') || '';
      const t = q.get('tenant');
      if (t) localStorage.setItem('tradexlabel-tenant', t);
    } catch { /* ignore */ }
    if (!token) { setState('missing'); return; }
    authApi.verifyEmail(token)
      .then(() => setState('done'))
      .catch((err) => { setMessage(err instanceof Error ? trServer(err.message) : tr('Verification failed')); setState('error'); });
  }, []);

  return (
    <main className="flex min-h-screen items-center justify-center bg-stone-50 px-4 text-stone-950 antialiased">
      <div className="w-full max-w-md">
        <div className="mb-10">
          <div className="border-t-[2px] border-orange-600 pt-5">
            <div className="flex items-center gap-3 text-[11px] uppercase tracking-[0.22em] text-stone-500">
              <span>{brandName}</span>
              <span className="text-orange-600">·</span>
              <span>{tr('Verification')}</span>
            </div>
            <h1 className="mt-3 font-serif italic text-5xl leading-[1] tracking-tight">
              {tr('Email confirmation')}
            </h1>
          </div>
        </div>

        <div className="rounded-2xl border border-stone-200 bg-white p-6 text-left shadow-sm">
          {state === 'working' && (
            <p className="text-sm text-stone-500">{tr('Confirming your address…')}</p>
          )}
          {state === 'done' && (
            <div className="text-sm text-stone-700">
              {tr('Your email is confirmed. Trading is now enabled on your account.')}
              <div className="mt-5">
                <Link
                  href="/"
                  className="inline-flex items-center gap-2 text-xs font-semibold text-orange-600 hover:text-orange-700"
                >
                  {tr('Go to the trading terminal')}
                  <span>→</span>
                </Link>
              </div>
            </div>
          )}
          {state === 'missing' && (
            <div className="text-sm text-red-700">
              {tr('This link is missing its token. Sign in and use “Resend confirmation email” from your profile.')}
            </div>
          )}
          {state === 'error' && (
            <div className="text-sm text-red-700">
              {message}
              <div className="mt-3 text-xs text-stone-500">
                {tr('Sign in and request a new link if this one has expired.')}
              </div>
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
          )}
        </div>
      </div>
    </main>
  );
}
