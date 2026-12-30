'use client';
/**
 * Impersonation banner — sticks at the top of every trader page while an
 * admin is logged in as a client. Makes the "support session" state
 * impossible to miss and gives a one-click way out.
 */
import { useEffect, useState } from 'react';
import { useAuthStore } from '@/stores/auth-store';

function formatRemaining(expiresAt: number): string {
  const ms = Math.max(0, expiresAt - Date.now());
  const totalSec = Math.floor(ms / 1000);
  const h = Math.floor(totalSec / 3600);
  const m = Math.floor((totalSec % 3600) / 60);
  if (h > 0) return `${h} h ${String(m).padStart(2, '0')} min`;
  return `${m} min`;
}

export function ImpersonationBanner() {
  const impersonatorEmail = useAuthStore((s) => s.impersonatorEmail);
  const expiresAt = useAuthStore((s) => s.impersonationExpiresAt);
  const user = useAuthStore((s) => s.user);
  const logout = useAuthStore((s) => s.logout);
  const [tick, setTick] = useState(0);

  useEffect(() => {
    if (!impersonatorEmail || !expiresAt) return;
    const id = window.setInterval(() => setTick((t) => t + 1), 30_000);
    return () => window.clearInterval(id);
  }, [impersonatorEmail, expiresAt]);

  useEffect(() => {
    if (!impersonatorEmail || !expiresAt) return;
    if (Date.now() >= expiresAt) logout();
  }, [tick, impersonatorEmail, expiresAt, logout]);

  if (!impersonatorEmail) return null;

  return (
    <div className="sticky top-0 z-[60] w-full border-b border-orange-600/40 bg-orange-600/10 text-orange-900 dark:text-orange-100">
      <div className="mx-auto flex max-w-screen-2xl flex-wrap items-center gap-x-4 gap-y-1 px-4 py-2 text-xs">
        <span className="font-semibold uppercase tracking-[0.22em] text-orange-700 dark:text-orange-300">
          Mode support
        </span>
        <span>
          Connecté en tant que <strong>{user?.email ?? '—'}</strong> par{' '}
          <strong>{impersonatorEmail}</strong>
        </span>
        {expiresAt ? (
          <span className="text-orange-800/80 dark:text-orange-200/80">
            · expire dans {formatRemaining(expiresAt)}
          </span>
        ) : null}
        <button
          type="button"
          onClick={logout}
          className="ml-auto inline-flex items-center gap-1.5 rounded-md bg-stone-950 px-3 py-1 text-[11px] font-medium text-stone-50 hover:bg-stone-800"
        >
          Quitter la session <span className="text-orange-500">→</span>
        </button>
      </div>
    </div>
  );
}
