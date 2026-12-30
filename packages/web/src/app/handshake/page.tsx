'use client';
/**
 * Impersonation handshake landing page.
 *
 * The CRM mints a short-lived trader token via POST /admin/clients/:id/impersonate,
 * then opens this page on the trader host with the minted token in the URL
 * fragment. The fragment is never sent to any server, so the token is not
 * written to access logs, proxies or Referer headers.
 *
 * On mount we parse the fragment, write the session into the auth store with
 * beginImpersonation() (which deliberately stores no refresh token), then
 * redirect to the trading room. The impersonation banner is shown by
 * ClientLayout as long as impersonatorEmail is set.
 */
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useAuthStore } from '@/stores/auth-store';

export default function HandshakePage() {
  const router = useRouter();
  const beginImpersonation = useAuthStore((s) => s.beginImpersonation);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const raw = typeof window !== 'undefined' ? window.location.hash.slice(1) : '';
    if (!raw) {
      setError('Lien d’impersonation invalide (fragment manquant).');
      return;
    }
    const q = new URLSearchParams(raw);
    const token = q.get('t');
    const tenantId = q.get('tid');
    const executionMode = q.get('m');
    const impersonatorEmail = q.get('by');
    const expiresIn = Number(q.get('exp') ?? '0');
    const userId = q.get('uid');
    const userEmail = q.get('ue');
    const userName = q.get('un') ?? userEmail ?? '';
    if (!token || !tenantId || !impersonatorEmail || !userId || !userEmail) {
      setError('Lien d’impersonation invalide (paramètres manquants).');
      return;
    }
    const expiresAt = Date.now() + Math.max(0, expiresIn) * 1000;
    beginImpersonation({
      token,
      user: { id: userId, email: userEmail, name: userName },
      tenantId,
      executionMode: executionMode || null,
      impersonatorEmail,
      expiresAt,
    });
    // Clear the fragment before navigating so the token is not left in the
    // address bar or in the SPA history.
    try {
      window.history.replaceState(null, '', window.location.pathname);
    } catch {}
    router.replace('/');
  }, [beginImpersonation, router]);

  return (
    <div className="flex min-h-screen items-center justify-center bg-stone-50 px-6 text-stone-950">
      <div className="max-w-md text-center">
        {error ? (
          <>
            <p className="mb-2 font-serif text-2xl tracking-tight text-stone-950">
              Session d’impersonation refusée
            </p>
            <p className="text-sm text-stone-600">{error}</p>
            <Link
              href="/"
              className="mt-6 inline-flex items-center gap-2 rounded-lg bg-stone-950 px-4 py-2 text-sm text-stone-50 hover:bg-stone-800"
            >
              Retour <span className="text-orange-500">→</span>
            </Link>
          </>
        ) : (
          <>
            <p className="mb-2 font-serif text-2xl tracking-tight text-stone-950">
              Ouverture de la session trader…
            </p>
            <p className="text-xs uppercase tracking-[0.22em] text-stone-500">
              Mode support · session auditée
            </p>
          </>
        )}
      </div>
    </div>
  );
}
