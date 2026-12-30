'use client';
import { create } from 'zustand';
import { persist } from 'zustand/middleware';

type AccountMode = 'real' | 'demo';

interface AuthState {
  token: string | null;
  refreshToken: string | null;
  user: { id: string; email: string; name: string; role?: string } | null;
  tenantId: string | null;
  executionMode: string | null; // A_BOOK, B_BOOK, B_BOOK_DEALER
  isAuthenticated: boolean;
  accountMode: AccountMode;
  demoBalance: number;
  isDealerManaged: boolean;
  // Impersonation (support/retention logged in as this trader).
  // Set only by the /handshake route after the CRM mints a short-lived token;
  // `null` during a normal trader login.
  impersonatorEmail: string | null;
  impersonationExpiresAt: number | null; // epoch ms
  login: (data: { token: string; refreshToken: string; user: any; tenantId: string; execution_mode?: string }) => void;
  beginImpersonation: (data: {
    token: string;
    user: { id: string; email: string; name: string };
    tenantId: string;
    executionMode: string | null;
    impersonatorEmail: string;
    expiresAt: number;
  }) => void;
  logout: () => void;
  setTenantId: (id: string) => void;
  setAccountMode: (mode: AccountMode) => void;
  setExecutionMode: (mode: string) => void;
}

export const useAuthStore = create<AuthState>()(
  persist(
    (set) => ({
      token: null,
      refreshToken: null,
      user: null,
      tenantId: null,
      executionMode: null,
      isAuthenticated: false,
      accountMode: 'real',
      demoBalance: 10000000, // $100,000 in cents
      isDealerManaged: false,
      impersonatorEmail: null,
      impersonationExpiresAt: null,
      login: (data) =>
        set({
          token: data.token,
          refreshToken: data.refreshToken,
          user: data.user,
          tenantId: data.tenantId,
          executionMode: data.execution_mode || null,
          isDealerManaged: data.execution_mode === 'B_BOOK_DEALER',
          isAuthenticated: true,
          // A real trader login always clears any stale impersonation marker.
          impersonatorEmail: null,
          impersonationExpiresAt: null,
        }),
      beginImpersonation: (data) =>
        set({
          token: data.token,
          // No refresh token on purpose: impersonation sessions expire with
          // the access token and cannot be silently extended.
          refreshToken: null,
          user: data.user,
          tenantId: data.tenantId,
          executionMode: data.executionMode,
          isDealerManaged: data.executionMode === 'B_BOOK_DEALER',
          isAuthenticated: true,
          impersonatorEmail: data.impersonatorEmail,
          impersonationExpiresAt: data.expiresAt,
        }),
      logout: () =>
        set({
          token: null,
          refreshToken: null,
          user: null,
          executionMode: null,
          isDealerManaged: false,
          isAuthenticated: false,
          impersonatorEmail: null,
          impersonationExpiresAt: null,
        }),
      setTenantId: (id) => set({ tenantId: id }),
      setAccountMode: (mode) => set({ accountMode: mode }),
      setExecutionMode: (mode) => set({ executionMode: mode, isDealerManaged: mode === 'B_BOOK_DEALER' }),
    }),
    { name: 'tradexlabel-auth' }
  )
);
