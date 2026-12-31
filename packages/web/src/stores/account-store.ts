'use client';
import { create } from 'zustand';
import { subAccountApi, type SubAccount } from '@/lib/api';

/**
 * PR D.3 — trader-side sub-account store.
 *
 * Holds the list of accounts the trader owns and a `currentAccountId` that
 * every order placement, deposit and withdrawal UI reads to know which
 * account to target. The source of truth stays server-side (the
 * `is_default` flag on `accounts`); this store is a thin cache +
 * optimistic update layer.
 */
interface AccountState {
  accounts: SubAccount[];
  currentAccountId: string | null;
  loading: boolean;
  error: string | null;

  /** Current account as an object, or null while loading. */
  current: () => SubAccount | null;

  fetchAccounts: (token: string, tenantId: string) => Promise<void>;
  /** Promote an account as default on the server, then refresh the cache. */
  selectAccount: (token: string, tenantId: string, accountId: string) => Promise<void>;
  reset: () => void;
}

export const useAccountStore = create<AccountState>((set, get) => ({
  accounts: [],
  currentAccountId: null,
  loading: false,
  error: null,

  current: () => {
    const { accounts, currentAccountId } = get();
    if (!currentAccountId) return accounts.find((a) => a.is_default) ?? null;
    return accounts.find((a) => a.id === currentAccountId) ?? null;
  },

  fetchAccounts: async (token, tenantId) => {
    set({ loading: true, error: null });
    try {
      const { data } = await subAccountApi.list(token, tenantId);
      const def = data.find((a) => a.is_default);
      set({
        accounts: data,
        currentAccountId: def?.id ?? data[0]?.id ?? null,
        loading: false,
      });
    } catch (err) {
      set({ error: err instanceof Error ? err.message : String(err), loading: false });
    }
  },

  selectAccount: async (token, tenantId, accountId) => {
    const prev = get().accounts;
    // Optimistic flip so the UI feels instant; the server is the real gate.
    set({
      accounts: prev.map((a) => ({ ...a, is_default: a.id === accountId })),
      currentAccountId: accountId,
    });
    try {
      await subAccountApi.select(token, tenantId, accountId);
      await get().fetchAccounts(token, tenantId);
    } catch (err) {
      // Roll back on failure.
      set({ accounts: prev, error: err instanceof Error ? err.message : String(err) });
      const def = prev.find((a) => a.is_default);
      set({ currentAccountId: def?.id ?? null });
    }
  },

  reset: () => set({ accounts: [], currentAccountId: null, loading: false, error: null }),
}));
