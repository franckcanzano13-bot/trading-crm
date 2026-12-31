const API_BASE = process.env.NEXT_PUBLIC_API_URL || '';

interface FetchOptions extends RequestInit {
  token?: string;
  tenantId?: string;
}

// Token refresh logic
let isRefreshing = false;
let refreshPromise: Promise<void> | null = null;

function getAuthStore() {
  if (typeof window === 'undefined') return null;
  try {
    const raw = localStorage.getItem('tradexlabel-auth');
    if (!raw) return null;
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

function updateAuthStore(token: string, refreshToken: string) {
  if (typeof window === 'undefined') return;
  try {
    const raw = localStorage.getItem('tradexlabel-auth');
    if (!raw) return;
    const store = JSON.parse(raw);
    store.state.token = token;
    store.state.refreshToken = refreshToken;
    localStorage.setItem('tradexlabel-auth', JSON.stringify(store));
  } catch {}
}

function clearAuthStore() {
  if (typeof window === 'undefined') return;
  try {
    const raw = localStorage.getItem('tradexlabel-auth');
    if (!raw) return;
    const store = JSON.parse(raw);
    store.state.token = null;
    store.state.refreshToken = null;
    store.state.user = null;
    store.state.isAuthenticated = false;
    localStorage.setItem('tradexlabel-auth', JSON.stringify(store));
    // Trigger page reload to go back to login
    window.location.reload();
  } catch {}
}

async function tryRefreshToken(): Promise<boolean> {
  const store = getAuthStore();
  if (!store?.state?.refreshToken) return false;

  try {
    const response = await fetch(`${API_BASE}/api/v1/auth/refresh`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${store.state.refreshToken}`,
      },
    });

    if (!response.ok) return false;

    const data = await response.json();
    if (data.data?.token) {
      updateAuthStore(data.data.token, data.data.refreshToken);
      return true;
    }
    return false;
  } catch {
    return false;
  }
}

export async function apiFetch<T = any>(path: string, options: FetchOptions = {}): Promise<T> {
  const { token, tenantId, ...fetchOpts } = options;
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(options.headers as Record<string, string>),
  };

  // Use the latest token from store (might have been refreshed)
  const currentStore = getAuthStore();
  const activeToken = token || currentStore?.state?.token;

  if (activeToken) headers['Authorization'] = `Bearer ${activeToken}`;
  if (tenantId) headers['X-Tenant-ID'] = tenantId;

  const response = await fetch(`${API_BASE}${path}`, {
    ...fetchOpts,
    headers,
  });

  // If 401 and we have a refresh token, try to refresh
  if (response.status === 401 && activeToken && !path.includes('/auth/refresh') && !path.includes('/auth/login')) {
    if (!isRefreshing) {
      isRefreshing = true;
      refreshPromise = tryRefreshToken().then((success) => {
        isRefreshing = false;
        refreshPromise = null;
        if (!success) {
          clearAuthStore();
        }
      });
    }

    if (refreshPromise) {
      await refreshPromise;
    }

    // Retry with new token
    const newStore = getAuthStore();
    if (newStore?.state?.token && newStore.state.token !== activeToken) {
      headers['Authorization'] = `Bearer ${newStore.state.token}`;
      const retryResponse = await fetch(`${API_BASE}${path}`, {
        ...fetchOpts,
        headers,
      });
      const retryData = await retryResponse.json();
      if (!retryResponse.ok) {
        throw new Error(friendlyApiError(retryResponse.status, retryData));
      }
      return retryData.data;
    }

    // Refresh failed, throw
    const data = await response.json();
    throw new Error(data.error || 'Unauthorized');
  }

  const data = await response.json().catch(() => ({}));

  if (!response.ok) {
    throw new Error(friendlyApiError(response.status, data));
  }

  return data.data;
}

// Maps server responses to user-facing strings. The server's `error`/`message`
// payload sometimes leaks internals ("Rate limit exceeded, retry in 11 minutes"
// is fine; "Internal Server Error" is not), and a 500 that comes from a CORS
// refusal has no useful body at all. Keep it short — the panel is cramped.
export function friendlyApiError(status: number, data: any): string {
  const raw = (data && (data.error || data.message)) as string | undefined;
  if (status === 401) return 'Identifiants invalides';
  if (status === 403) return "Accès refusé";
  if (status === 429) {
    const m = raw && /retry in (\d+) (minute|second)/i.exec(raw);
    if (m) return `Trop de tentatives. Réessayez dans ${m[1]} ${m[2] === 'second' ? 'secondes' : 'minutes'}.`;
    return 'Trop de tentatives. Patiente quelques minutes.';
  }
  if (status >= 500) return 'Service momentanément indisponible. Réessaye dans un instant.';
  if (raw && raw !== 'Internal Server Error') return raw;
  return 'Requête refusée';
}

// ─── Auth API ───
export const authApi = {
  register: (tenantId: string, body: { email: string; password: string; name: string; accept_terms: true }) =>
    apiFetch('/api/v1/auth/register', { method: 'POST', body: JSON.stringify(body), tenantId }),

  login: (tenantId: string, body: { email: string; password: string }) =>
    apiFetch('/api/v1/auth/login', { method: 'POST', body: JSON.stringify(body), tenantId }),

  me: (token: string, tenantId: string) =>
    apiFetch('/api/v1/auth/me', { token, tenantId }),
  logoutEverywhere: (token: string) =>
    apiFetch('/api/v1/auth/logout-everywhere', { method: 'POST', body: '{}', token }),

  refresh: (token: string) =>
    apiFetch('/api/v1/auth/refresh', { method: 'POST', token }),

  // Phase 1.1 — password reset (trader)
  forgotPassword: (tenantId: string, email: string) =>
    apiFetch('/api/v1/auth/password/forgot', { method: 'POST', body: JSON.stringify({ email }), tenantId }),
  resetPassword: (token: string, password: string) =>
    apiFetch('/api/v1/auth/password/reset', { method: 'POST', body: JSON.stringify({ token, password }) }),
  // Phase 1.1 — password reset (broker staff)
  adminForgotPassword: (tenantId: string, email: string) =>
    apiFetch('/api/v1/admin/password/forgot', { method: 'POST', body: JSON.stringify({ email, tenant_id: tenantId }) }),
  adminResetPassword: (token: string, password: string) =>
    apiFetch('/api/v1/admin/password/reset', { method: 'POST', body: JSON.stringify({ token, password }) }),
  // Phase 1.2 — email verification
  verifyEmail: (token: string) =>
    apiFetch('/api/v1/auth/email/verify', { method: 'POST', body: JSON.stringify({ token }) }),
  resendVerification: (token: string, tenantId: string) =>
    apiFetch('/api/v1/auth/email/resend', { method: 'POST', body: '{}', token, tenantId }),
};

// ─── Trading API ───
export const tradingApi = {
  getInstruments: (token: string, tenantId: string) =>
    apiFetch('/api/v1/instruments', { token, tenantId }),

  getCandles: (token: string, tenantId: string, symbol: string, timeframe = '1h', limit = 500) =>
    apiFetch(`/api/v1/instruments/${symbol}/candles?timeframe=${timeframe}&limit=${limit}`, { token, tenantId }),

  placeOrder: (token: string, tenantId: string, order: any) =>
    apiFetch('/api/v1/orders', { method: 'POST', body: JSON.stringify(order), token, tenantId }),

  cancelOrder: (token: string, tenantId: string, orderId: string) =>
    apiFetch(`/api/v1/orders/${orderId}`, { method: 'DELETE', token, tenantId }),

  getPositions: (token: string, tenantId: string) =>
    apiFetch('/api/v1/positions', { token, tenantId }),

  closePosition: (token: string, tenantId: string, tradeId: string) =>
    apiFetch(`/api/v1/positions/${tradeId}/close`, { method: 'POST', token, tenantId, body: '{}' }),

  updateSLTP: (token: string, tenantId: string, tradeId: string, data: { stop_loss?: number | null; take_profit?: number | null }) =>
    apiFetch(`/api/v1/positions/${tradeId}/sltp`, { method: 'PATCH', body: JSON.stringify(data), token, tenantId }),

  getTradeHistory: (token: string, tenantId: string) =>
    apiFetch('/api/v1/trades/history', { token, tenantId }),
};

// ─── Account API ───
export const accountApi = {
  getAccount: (token: string, tenantId: string) =>
    apiFetch('/api/v1/account', { token, tenantId }),

  getTransactions: (token: string, tenantId: string) =>
    apiFetch('/api/v1/account/transactions', { token, tenantId }),
};

// ─── Sub-accounts (PR D.2 / D.3) ───
export type SubAccount = {
  id: string;
  name: string;
  kind: 'REAL' | 'DEMO' | 'ISOLATED';
  currency: string;
  leverage: number;
  is_default: boolean;
  is_archived?: boolean;
  balance_cents: string;
  equity_cents: string;
  margin_used_cents: string;
  created_at: string;
};

export const subAccountApi = {
  // Trader-facing
  list: (token: string, tenantId: string) =>
    apiFetch<{ data: SubAccount[] }>('/api/v1/accounts', { token, tenantId }),
  select: (token: string, tenantId: string, accountId: string) =>
    apiFetch<{ data: SubAccount }>(`/api/v1/accounts/${accountId}/select`, {
      method: 'POST', body: '{}', token, tenantId,
    }),

  // Admin-facing (used by the Studio client-360)
  adminList: (token: string, tenantId: string, userId: string, includeArchived = false) =>
    apiFetch<{ data: SubAccount[] }>(
      `/api/v1/admin/clients/${userId}/accounts${includeArchived ? '?include_archived=true' : ''}`,
      { token, tenantId },
    ),
  adminCreate: (token: string, tenantId: string, userId: string, body: { name: string; kind: SubAccount['kind']; opening_balance?: number; leverage?: number }) =>
    apiFetch<{ data: SubAccount }>(`/api/v1/admin/clients/${userId}/accounts`, {
      method: 'POST', body: JSON.stringify(body), token, tenantId,
    }),
  adminUpdate: (token: string, tenantId: string, accountId: string, body: { name?: string; set_default?: true; archive?: true }) =>
    apiFetch<{ data: SubAccount }>(`/api/v1/admin/accounts/${accountId}`, {
      method: 'PATCH', body: JSON.stringify(body), token, tenantId,
    }),
  adminTransfer: (
    token: string,
    tenantId: string,
    body: { from_account_id: string; to_account_id: string; amount: number; reason: string },
  ) =>
    apiFetch('/api/v1/admin/accounts/transfer', {
      method: 'POST', body: JSON.stringify(body), token, tenantId,
    }),
};

// ─── Deposits (Phase 2.5a) ───
export const depositApi = {
  declare: (token: string, tenantId: string, body: { amount: number; method: string; reference?: string }) =>
    apiFetch('/api/v1/deposits', { method: 'POST', body: JSON.stringify(body), token, tenantId }),
  list: (token: string, tenantId: string) =>
    apiFetch('/api/v1/deposits', { token, tenantId }),
  cancel: (token: string, tenantId: string, id: string) =>
    apiFetch(`/api/v1/deposits/${id}/cancel`, { method: 'POST', body: '{}', token, tenantId }),
};

// ─── Withdrawals (Phase 1.5) ───
export const withdrawalApi = {
  request: (token: string, tenantId: string, body: { amount: number; method?: string; destination?: string }) =>
    apiFetch('/api/v1/withdrawals', { method: 'POST', body: JSON.stringify(body), token, tenantId }),
  list: (token: string, tenantId: string) =>
    apiFetch('/api/v1/withdrawals', { token, tenantId }),
  cancel: (token: string, tenantId: string, id: string) =>
    apiFetch(`/api/v1/withdrawals/${id}/cancel`, { method: 'POST', body: '{}', token, tenantId }),
};

// ─── Admin API ───
export const adminApi = {
  // 17 Dec 2026 — broker team and page permissions
  getMe: (token: string, tenantId: string) =>
    apiFetch('/api/v1/admin/me', { token, tenantId }),
  // Follow-up to #155 — list every brand of the authenticated broker so the
  // CRM top bar can offer a brand switcher. Returns the current tenant alone
  // for legacy accounts whose JWT has no brokerId.
  listBrands: (token: string, tenantId: string) =>
    apiFetch<Array<{
      id: string; name: string; slug: string; domain: string;
      execution_mode: string; is_active: boolean;
    }>>('/api/v1/admin/brands', { token, tenantId }),
  getTeam: (token: string, tenantId: string) =>
    apiFetch('/api/v1/admin/team', { token, tenantId }),
  getPermissionCatalogue: (token: string, tenantId: string) =>
    apiFetch('/api/v1/admin/team/permissions', { token, tenantId }),
  createStaff: (token: string, tenantId: string, body: { name: string; email: string; role: string; password?: string; permissions?: string[] }) =>
    apiFetch('/api/v1/admin/team', { method: 'POST', body: JSON.stringify(body), token, tenantId }),
  updateStaff: (token: string, tenantId: string, id: string, body: { name?: string; role?: string; is_active?: boolean; permissions?: string[] }) =>
    apiFetch(`/api/v1/admin/team/${id}`, { method: 'PATCH', body: JSON.stringify(body), token, tenantId }),
  resetStaffPassword: (token: string, tenantId: string, id: string) =>
    apiFetch(`/api/v1/admin/team/${id}/reset-password`, { method: 'POST', body: '{}', token, tenantId }),
  // Phase 2.2 — billing
  getBilling: (token: string, tenantId: string) =>
    apiFetch('/api/v1/admin/billing', { token, tenantId }),
  // Phase 2.5a — deposit confirmations
  getDeposits: (token: string, tenantId: string, status?: string) =>
    apiFetch(`/api/v1/admin/deposits${status ? `?status=${status}` : ''}`, { token, tenantId }),
  confirmDeposit: (token: string, tenantId: string, id: string, amountReceived?: number) =>
    apiFetch(`/api/v1/admin/deposits/${id}/confirm`, { method: 'POST', body: JSON.stringify(amountReceived ? { amount_received: amountReceived } : {}), token, tenantId }),
  rejectDeposit: (token: string, tenantId: string, id: string, reason: string) =>
    apiFetch(`/api/v1/admin/deposits/${id}/reject`, { method: 'POST', body: JSON.stringify({ reason }), token, tenantId }),
  // Phase 1.5 — withdrawal decisions
  getWithdrawals: (token: string, tenantId: string, status?: string) =>
    apiFetch(`/api/v1/admin/withdrawals${status ? `?status=${status}` : ''}`, { token, tenantId }),
  approveWithdrawal: (token: string, tenantId: string, id: string) =>
    apiFetch(`/api/v1/admin/withdrawals/${id}/approve`, { method: 'POST', body: '{}', token, tenantId }),
  rejectWithdrawal: (token: string, tenantId: string, id: string, reason: string) =>
    apiFetch(`/api/v1/admin/withdrawals/${id}/reject`, { method: 'POST', body: JSON.stringify({ reason }), token, tenantId }),

  login: (body: { email: string; password: string; tenant_id: string }) =>
    apiFetch('/api/v1/admin/login', { method: 'POST', body: JSON.stringify(body) }),

  getDashboard: (token: string, tenantId: string) =>
    apiFetch('/api/v1/admin/dashboard', { token, tenantId }),

  getClients: (token: string, tenantId: string) =>
    apiFetch('/api/v1/admin/clients', { token, tenantId }),

  updateClient: (token: string, tenantId: string, id: string, data: any) =>
    apiFetch(`/api/v1/admin/clients/${id}`, { method: 'PATCH', body: JSON.stringify(data), token, tenantId }),

  getInstruments: (token: string, tenantId: string) =>
    apiFetch('/api/v1/admin/instruments', { token, tenantId }),

  updateInstrument: (token: string, tenantId: string, id: string, data: any) =>
    apiFetch(`/api/v1/admin/instruments/${id}`, { method: 'PATCH', body: JSON.stringify(data), token, tenantId }),

  deposit: (token: string, tenantId: string, accountId: string, amount: number) =>
    apiFetch(`/api/v1/admin/accounts/${accountId}/deposit`, { method: 'POST', body: JSON.stringify({ amount }), token, tenantId }),

  withdraw: (token: string, tenantId: string, accountId: string, amount: number) =>
    apiFetch(`/api/v1/admin/accounts/${accountId}/withdraw`, { method: 'POST', body: JSON.stringify({ amount }), token, tenantId }),

  getPositions: (token: string, tenantId: string) =>
    apiFetch('/api/v1/admin/positions', { token, tenantId }),

  getTransactions: (token: string, tenantId: string) =>
    apiFetch('/api/v1/admin/transactions', { token, tenantId }),

  getTrades: (token: string, tenantId: string) =>
    apiFetch('/api/v1/admin/trades', { token, tenantId }),
};

// ─── SuperAdmin API ───
export const superAdminApi = {
  login: (body: { email: string; password: string; code?: string }) =>
    apiFetch('/api/v1/super/login', { method: 'POST', body: JSON.stringify(body) }),

  // Security hardening (16 Dec 2026): superadmin TOTP 2FA
  twoFactorStatus: (token: string) =>
    apiFetch<{ enabled: boolean }>('/api/v1/super/2fa/status', { token }),
  twoFactorSetup: (token: string) =>
    apiFetch<{ secret: string; qr_code_url: string; otpauth_url: string }>('/api/v1/super/2fa/setup', { method: 'POST', body: '{}', token }),
  twoFactorVerify: (token: string, code: string) =>
    apiFetch<{ enabled: boolean; backup_codes?: string[] }>('/api/v1/super/2fa/verify', { method: 'POST', body: JSON.stringify({ code }), token }),
  twoFactorDisable: (token: string, code: string) =>
    apiFetch<{ enabled: boolean }>('/api/v1/super/2fa/disable', { method: 'POST', body: JSON.stringify({ code }), token }),

  getTenants: (token: string) =>
    apiFetch('/api/v1/super/tenants', { token }),

  createTenant: (token: string, data: any) =>
    apiFetch('/api/v1/super/tenants', { method: 'POST', body: JSON.stringify(data), token }),

  // Option C (28/12/2026) — Brokers (parents of brands). A broker is the
  // contractual entity; each brand under it is a tenant with its own domain.
  listBrokers: (token: string) =>
    apiFetch<{ id: string; name: string; slug: string; created_at: string; brands: Array<{ id: string; name: string; slug: string; domain: string; execution_mode: string; is_active: boolean; created_at: string }> }[]>(
      '/api/v1/super/brokers', { token },
    ),
  createBroker: (token: string, data: {
    name: string;
    slug: string;
    admin_domain?: string;
    admin_ip_allowlist?: string;
    admin_email: string;
    admin_password: string;
    admin_name: string;
  }) =>
    apiFetch<{ id: string; name: string; slug: string; admin_domain: string }>('/api/v1/super/brokers', { method: 'POST', body: JSON.stringify(data), token }),

  updateBroker: (token: string, id: string, data: {
    name?: string;
    admin_domain?: string;
    admin_ip_allowlist?: string;
  }) =>
    apiFetch<{ id: string; name: string; slug: string; admin_domain: string; admin_ip_allowlist: string }>(
      `/api/v1/super/brokers/${id}`, { method: 'PATCH', body: JSON.stringify(data), token },
    ),

  // Follow-up to #155 — emergency admin recovery. List + add admins of a
  // broker from the superadmin console, so support can seat a replacement
  // admin when the broker's own admins are locked out.
  listBrokerAdmins: (token: string, brokerId: string) =>
    apiFetch<Array<{
      id: string; email: string; name: string; role: string;
      is_active: boolean; totp_enabled: boolean; created_at: string;
    }>>(`/api/v1/super/brokers/${brokerId}/admins`, { token }),

  createBrokerAdmin: (token: string, brokerId: string, data: {
    email: string; password: string; name: string;
  }) =>
    apiFetch<{
      id: string; email: string; name: string; role: string;
      is_active: boolean; totp_enabled: boolean; created_at: string;
    }>(`/api/v1/super/brokers/${brokerId}/admins`, {
      method: 'POST', body: JSON.stringify(data), token,
    }),

  updateTenant: (token: string, id: string, data: any) =>
    apiFetch(`/api/v1/super/tenants/${id}`, { method: 'PATCH', body: JSON.stringify(data), token }),

  // Hard-delete: pass the tenant's slug as `confirm` so a double-click on the
  // wrong row cannot wipe a broker. body:'{}' because apiFetch always sends
  // Content-Type: application/json and Fastify refuses an empty JSON body.
  deleteTenant: (token: string, id: string, confirmSlug: string) =>
    apiFetch(`/api/v1/super/tenants/${id}?confirm=${encodeURIComponent(confirmSlug)}`, { method: 'DELETE', body: '{}', token }),

  // Phase 2a white-label — custom domains per broker.
  listTenantDomains: (token: string, tenantId: string) =>
    apiFetch<{ id: string; domain: string; is_primary: boolean; status: string; created_at: string }[]>(
      `/api/v1/super/tenants/${tenantId}/domains`, { token },
    ),
  addTenantDomain: (token: string, tenantId: string, domain: string) =>
    apiFetch(`/api/v1/super/tenants/${tenantId}/domains`, { method: 'POST', body: JSON.stringify({ domain }), token }),
  removeTenantDomain: (token: string, tenantId: string, domainId: string) =>
    apiFetch(`/api/v1/super/tenants/${tenantId}/domains/${domainId}`, { method: 'DELETE', body: '{}', token }),

  getMonitoring: (token: string) =>
    apiFetch('/api/v1/super/monitoring', { token }),

  getAnalytics: (token: string) =>
    apiFetch('/api/v1/super/analytics', { token }),

  getPlans: (token: string) =>
    apiFetch('/api/v1/super/plans', { token }),

  createPlan: (token: string, data: any) =>
    apiFetch('/api/v1/super/plans', { method: 'POST', body: JSON.stringify(data), token }),

  getSubscriptions: (token: string) =>
    apiFetch('/api/v1/super/subscriptions', { token }),

  createSubscription: (token: string, data: any) =>
    apiFetch('/api/v1/super/subscriptions', { method: 'POST', body: JSON.stringify(data), token }),

  getInvoices: (token: string) =>
    apiFetch('/api/v1/super/invoices', { token }),

  markInvoicePaid: (token: string, id: string) =>
    apiFetch(`/api/v1/super/invoices/${id}/pay`, { method: 'PATCH', token }),

  getAuditLogs: (token: string) =>
    apiFetch('/api/v1/super/audit-logs', { token }),
};

// ─── CRM API ───

export const crmApi = {
  // Dashboard
  getDashboard: (token: string, tenantId: string, department?: string) =>
    apiFetch(`/api/v1/crm/dashboard${department ? `?department=${department}` : ''}`, { token, tenantId }),

  // Leads
  getLeads: (token: string, tenantId: string, params?: Record<string, string>) => {
    const qs = params ? '?' + new URLSearchParams(params).toString() : '';
    return apiFetch(`/api/v1/crm/leads${qs}`, { token, tenantId });
  },
  getLead: (token: string, tenantId: string, id: string) =>
    apiFetch(`/api/v1/crm/leads/${id}`, { token, tenantId }),
  createLead: (token: string, tenantId: string, data: any) =>
    apiFetch('/api/v1/crm/leads', { method: 'POST', body: JSON.stringify(data), token, tenantId }),
  updateLead: (token: string, tenantId: string, id: string, data: any) =>
    apiFetch(`/api/v1/crm/leads/${id}`, { method: 'PATCH', body: JSON.stringify(data), token, tenantId }),
  deleteLead: (token: string, tenantId: string, id: string) =>
    apiFetch(`/api/v1/crm/leads/${id}`, { method: 'DELETE', token, tenantId }),
  convertLead: (token: string, tenantId: string, id: string, data: any) =>
    apiFetch(`/api/v1/crm/leads/${id}/convert`, { method: 'POST', body: JSON.stringify(data), token, tenantId }),
  bulkAssign: (token: string, tenantId: string, data: any) =>
    apiFetch('/api/v1/crm/leads/bulk-assign', { method: 'POST', body: JSON.stringify(data), token, tenantId }),
  bulkDeleteLeads: (token: string, tenantId: string, lead_ids: string[]) =>
    apiFetch('/api/v1/crm/leads/bulk-delete', { method: 'POST', body: JSON.stringify({ lead_ids }), token, tenantId }),

  // Notes
  createNote: (token: string, tenantId: string, data: any) =>
    apiFetch('/api/v1/crm/notes', { method: 'POST', body: JSON.stringify(data), token, tenantId }),

  // Calls
  getCalls: (token: string, tenantId: string, params?: Record<string, string>) => {
    const qs = params ? '?' + new URLSearchParams(params).toString() : '';
    return apiFetch(`/api/v1/crm/calls${qs}`, { token, tenantId });
  },
  logCall: (token: string, tenantId: string, data: any) =>
    apiFetch('/api/v1/crm/calls', { method: 'POST', body: JSON.stringify(data), token, tenantId }),

  // Tasks
  getTasks: (token: string, tenantId: string, params?: Record<string, string>) => {
    const qs = params ? '?' + new URLSearchParams(params).toString() : '';
    return apiFetch(`/api/v1/crm/tasks${qs}`, { token, tenantId });
  },
  createTask: (token: string, tenantId: string, data: any) =>
    apiFetch('/api/v1/crm/tasks', { method: 'POST', body: JSON.stringify(data), token, tenantId }),
  updateTask: (token: string, tenantId: string, id: string, data: any) =>
    apiFetch(`/api/v1/crm/tasks/${id}`, { method: 'PATCH', body: JSON.stringify(data), token, tenantId }),

  // Affiliates
  getAffiliates: (token: string, tenantId: string) =>
    apiFetch('/api/v1/crm/affiliates', { token, tenantId }),
  createAffiliate: (token: string, tenantId: string, data: any) =>
    apiFetch('/api/v1/crm/affiliates', { method: 'POST', body: JSON.stringify(data), token, tenantId }),
  updateAffiliate: (token: string, tenantId: string, id: string, data: any) =>
    apiFetch(`/api/v1/crm/affiliates/${id}`, { method: 'PATCH', body: JSON.stringify(data), token, tenantId }),
  getCommissions: (token: string, tenantId: string, affiliateId: string) =>
    apiFetch(`/api/v1/crm/affiliates/${affiliateId}/commissions`, { token, tenantId }),
  updateCommission: (token: string, tenantId: string, id: string, data: any) =>
    apiFetch(`/api/v1/crm/commissions/${id}`, { method: 'PATCH', body: JSON.stringify(data), token, tenantId }),

  // Campaigns
  getCampaigns: (token: string, tenantId: string) =>
    apiFetch('/api/v1/crm/campaigns', { token, tenantId }),
  createCampaign: (token: string, tenantId: string, data: any) =>
    apiFetch('/api/v1/crm/campaigns', { method: 'POST', body: JSON.stringify(data), token, tenantId }),

  // Agents
  getAgents: (token: string, tenantId: string) =>
    apiFetch('/api/v1/crm/agents', { token, tenantId }),

  // KYC
  sendKyc: (token: string, tenantId: string, leadId: string) =>
    apiFetch(`/api/v1/crm/kyc/send/${leadId}`, { method: 'POST', token, tenantId }),
  getKycStatus: (token: string, tenantId: string, leadId: string) =>
    apiFetch(`/api/v1/crm/kyc/status/${leadId}`, { token, tenantId }),
  approveKyc: (token: string, tenantId: string, leadId: string) =>
    apiFetch(`/api/v1/crm/kyc/approve/${leadId}`, { method: 'POST', token, tenantId }),
  rejectKyc: (token: string, tenantId: string, leadId: string, reason: string) =>
    apiFetch(`/api/v1/crm/kyc/reject/${leadId}`, { method: 'POST', body: JSON.stringify({ reason }), token, tenantId }),
  resendKyc: (token: string, tenantId: string, leadId: string, requiredDocuments?: string[]) =>
    apiFetch(`/api/v1/crm/kyc/resend/${leadId}`, { method: 'POST', body: JSON.stringify({ requiredDocuments }), token, tenantId }),

  // Broker Config
  getBrokerConfig: (token: string, tenantId: string) =>
    apiFetch('/api/v1/crm/broker-config', { token, tenantId }),
  updateBrokerConfig: (token: string, tenantId: string, data: any) =>
    apiFetch('/api/v1/crm/broker-config', { method: 'PATCH', body: JSON.stringify(data), token, tenantId }),

  // Email Templates
  getEmailTemplates: (token: string, tenantId: string) =>
    apiFetch('/api/v1/crm/email-templates', { token, tenantId }),
  createEmailTemplate: (token: string, tenantId: string, data: any) =>
    apiFetch('/api/v1/crm/email-templates', { method: 'POST', body: JSON.stringify(data), token, tenantId }),
  updateEmailTemplate: (token: string, tenantId: string, id: string, data: any) =>
    apiFetch(`/api/v1/crm/email-templates/${id}`, { method: 'PATCH', body: JSON.stringify(data), token, tenantId }),
  deleteEmailTemplate: (token: string, tenantId: string, id: string) =>
    apiFetch(`/api/v1/crm/email-templates/${id}`, { method: 'DELETE', token, tenantId }),
  seedEmailTemplates: (token: string, tenantId: string) =>
    apiFetch('/api/v1/crm/email-templates/seed', { method: 'POST', token, tenantId }),

  // Send Email
  sendEmail: (token: string, tenantId: string, data: any) =>
    apiFetch('/api/v1/crm/email/send', { method: 'POST', body: JSON.stringify(data), token, tenantId }),
  getEmailHistory: (token: string, tenantId: string, leadId?: string) => {
    const qs = leadId ? `?lead_id=${leadId}` : '';
    return apiFetch(`/api/v1/crm/email/history${qs}`, { token, tenantId });
  },
  getEmailVariables: (token: string, tenantId: string) =>
    apiFetch('/api/v1/crm/email/variables', { token, tenantId }),

  // Notifications
  getNotifications: (token: string, tenantId: string) =>
    apiFetch('/api/v1/crm/notifications', { token, tenantId }),
  markNotificationsRead: (token: string, tenantId: string, ids?: string[]) =>
    apiFetch('/api/v1/crm/notifications/read', { method: 'PATCH', body: JSON.stringify({ ids }), token, tenantId }),

  // Trades (for Lead Detail)
  getUserTrades: (token: string, tenantId: string, userId: string) =>
    apiFetch(`/api/v1/crm/trades/${userId}`, { token, tenantId }),

  // CSV Export — returns raw text (not JSON)
  exportLeadsCsv: async (token: string, tenantId: string, params?: Record<string, string>) => {
    const headers: Record<string, string> = {
      Authorization: `Bearer ${token}`,
      'X-Tenant-ID': tenantId,
    };
    const qs = new URLSearchParams({ format: 'csv', ...(params || {}) }).toString();
    const res = await fetch(`${API_BASE}/api/v1/crm/leads/export?${qs}`, { headers });
    if (!res.ok) throw new Error('Export failed');
    return res.text();
  },

  // IP Geolocation
  getGeo: (token: string, tenantId: string, ip: string) =>
    apiFetch(`/api/v1/crm/geo/${encodeURIComponent(ip)}`, { token, tenantId }),

  // CSV Import — accepts mapped lead objects array
  importLeadsCsv: (token: string, tenantId: string, csv_data: string) =>
    apiFetch('/api/v1/crm/leads/import', { method: 'POST', body: JSON.stringify({ csv_data }), token, tenantId }),
  importLeadsMapped: (token: string, tenantId: string, leads: Record<string, string>[]) =>
    apiFetch('/api/v1/crm/leads/import', { method: 'POST', body: JSON.stringify({ leads }), token, tenantId }),

  // Reports
  getReports: (token: string, tenantId: string) =>
    apiFetch('/api/v1/crm/reports', { token, tenantId }),

  // Bulk Trade
  bulkTrade: (token: string, tenantId: string, data: any) =>
    apiFetch('/api/v1/crm/bulk-trade', { method: 'POST', body: JSON.stringify(data), token, tenantId }),
};
