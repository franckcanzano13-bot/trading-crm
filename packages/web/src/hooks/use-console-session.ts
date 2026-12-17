'use client';
/**
 * Back-office consoles (admin, dealer, superadmin) kept their session in
 * React state only: every page refresh logged staff out (16 Dec 2026).
 *
 * The session is now kept in sessionStorage: it survives a refresh, is
 * scoped to the browser tab (closing the tab logs out), and is dropped as
 * soon as the access token has expired.
 */
import { useEffect, useRef } from 'react';

export interface ConsoleSession {
  token: string;
  tenantId?: string;
  /** Superadmin: whether the account already has 2FA on. */
  totpEnabled?: boolean;
}

function tokenExpired(token: string): boolean {
  try {
    const payload = JSON.parse(atob(token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/'))) as { exp?: number };
    return typeof payload.exp === 'number' && payload.exp * 1000 <= Date.now();
  } catch {
    return true;
  }
}

export function useConsoleSession(name: 'admin' | 'dealer' | 'superadmin', onRestore: (s: ConsoleSession) => void) {
  const key = `tradexlabel-console-${name}`;
  const restore = useRef(onRestore);
  useEffect(() => { restore.current = onRestore; });

  useEffect(() => {
    try {
      const raw = sessionStorage.getItem(key);
      if (!raw) return;
      const s = JSON.parse(raw) as ConsoleSession;
      if (!s.token || tokenExpired(s.token)) { sessionStorage.removeItem(key); return; }
      restore.current(s);
    } catch { /* storage unavailable: stay logged out */ }
  }, [key]);

  return {
    save: (s: ConsoleSession) => { try { sessionStorage.setItem(key, JSON.stringify(s)); } catch { /* ignore */ } },
    clear: () => { try { sessionStorage.removeItem(key); } catch { /* ignore */ } },
  };
}
