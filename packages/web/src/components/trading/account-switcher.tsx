'use client';
import { useEffect, useRef, useState } from 'react';
import { useAccountStore } from '@/stores/account-store';
import { useAuthStore } from '@/stores/auth-store';

/**
 * PR D.3 — dropdown that shows the trader's sub-accounts and lets them pick
 * which one is active. Compact enough to live in the trading-terminal
 * header, next to the user avatar.
 */
export function AccountSwitcher() {
  const token = useAuthStore((s) => s.token);
  const tenantId = useAuthStore((s) => s.tenantId);
  const accounts = useAccountStore((s) => s.accounts);
  const currentId = useAccountStore((s) => s.currentAccountId);
  const fetchAccounts = useAccountStore((s) => s.fetchAccounts);
  const selectAccount = useAccountStore((s) => s.selectAccount);
  const loading = useAccountStore((s) => s.loading);

  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (token && tenantId) void fetchAccounts(token, tenantId);
  }, [token, tenantId, fetchAccounts]);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', onDown);
    return () => document.removeEventListener('mousedown', onDown);
  }, [open]);

  const current = accounts.find((a) => a.id === currentId) ?? accounts.find((a) => a.is_default);
  if (!current && !loading) return null;

  const fmt = (cents: string, currency: string) => {
    const n = Number(cents) / 100;
    return new Intl.NumberFormat(undefined, { style: 'currency', currency, maximumFractionDigits: 0 }).format(n);
  };

  async function pick(id: string) {
    if (!token || !tenantId) return;
    setOpen(false);
    if (id !== currentId) await selectAccount(token, tenantId, id);
  }

  return (
    <div ref={rootRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="h-8 px-2.5 flex items-center gap-2 rounded-lg text-[11px] font-medium border border-border hover:bg-secondary/50 transition-all"
        title="Switch account"
      >
        <span
          className={`inline-block w-1.5 h-1.5 rounded-full ${
            current?.kind === 'DEMO' ? 'bg-amber-500' : current?.kind === 'ISOLATED' ? 'bg-indigo-500' : 'bg-buy'
          }`}
        />
        <span className="font-semibold truncate max-w-[110px]">{current?.name ?? '…'}</span>
        {current && (
          <span className="font-mono text-muted-foreground">
            {fmt(current.balance_cents, current.currency)}
          </span>
        )}
        <svg className="w-3 h-3 text-muted-foreground" fill="none" viewBox="0 0 24 24" stroke="currentColor">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
        </svg>
      </button>

      {open && (
        <div className="absolute right-0 mt-1.5 w-72 bg-card border border-border rounded-lg shadow-lg z-50 overflow-hidden">
          <div className="px-3 py-2 border-b border-border text-[10px] uppercase tracking-wide text-muted-foreground">
            Your accounts
          </div>
          <ul className="max-h-80 overflow-y-auto">
            {accounts.filter((a) => !a.is_archived).map((a) => (
              <li key={a.id}>
                <button
                  type="button"
                  onClick={() => pick(a.id)}
                  className={`w-full flex items-center justify-between px-3 py-2 text-left transition-colors ${
                    a.id === currentId ? 'bg-primary/10' : 'hover:bg-secondary/40'
                  }`}
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span
                        className={`inline-block w-1.5 h-1.5 rounded-full ${
                          a.kind === 'DEMO' ? 'bg-amber-500' : a.kind === 'ISOLATED' ? 'bg-indigo-500' : 'bg-buy'
                        }`}
                      />
                      <span className="text-xs font-semibold truncate">{a.name}</span>
                      <span className="text-[9px] uppercase tracking-wide text-muted-foreground">{a.kind}</span>
                      {a.is_default && (
                        <span className="text-[9px] uppercase tracking-wide text-primary font-semibold">Default</span>
                      )}
                    </div>
                    <div className="text-[10px] text-muted-foreground mt-0.5">
                      Leverage 1:{a.leverage} · {a.currency}
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <div className="text-xs font-mono font-semibold">
                      {fmt(a.balance_cents, a.currency)}
                    </div>
                    <div className="text-[10px] text-muted-foreground">
                      Equity {fmt(a.equity_cents, a.currency)}
                    </div>
                  </div>
                </button>
              </li>
            ))}
          </ul>
          <div className="px-3 py-2 border-t border-border text-[10px] text-muted-foreground">
            Only your broker can open or close a sub-account.
          </div>
        </div>
      )}
    </div>
  );
}
