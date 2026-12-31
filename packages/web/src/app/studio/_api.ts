// Studio live bridge — reuses the broker-admin session already stored by the
// /admin or /crm console so the Studio's client actions hit the real API.
// Reads from `tradexlabel-auth` (Zustand persist shape) first, then falls back
// to the `crm_session` key written by /admin after a successful login — both
// paths yield the same admin JWT. No new auth: if there is no admin session in
// this browser, the Studio stays in design-preview mode.

const API_BASE = process.env.NEXT_PUBLIC_API_URL || '';

export interface StudioSession {
  token: string;
  tenantId: string;
  role: string;
  email: string;
}

function decodeJwt(token: string): Record<string, unknown> | null {
  try {
    const part = token.split('.')[1];
    if (!part) return null;
    const json = atob(part.replace(/-/g, '+').replace(/_/g, '/'));
    return JSON.parse(json);
  } catch {
    return null;
  }
}

function readToken(): string | null {
  try {
    const authRaw = localStorage.getItem('tradexlabel-auth');
    if (authRaw) {
      const t = JSON.parse(authRaw)?.state?.token;
      if (typeof t === 'string' && t) return t;
    }
  } catch { /* fall through to crm_session */ }
  try {
    const crmRaw = localStorage.getItem('crm_session');
    if (crmRaw) {
      const t = JSON.parse(crmRaw)?.token;
      if (typeof t === 'string' && t) return t;
    }
  } catch { /* ignore */ }
  return null;
}

/** The staff session from the shared auth store, or null in preview mode. */
export function getSession(): StudioSession | null {
  if (typeof window === 'undefined') return null;
  const token = readToken();
  if (!token) return null;
  const claims = decodeJwt(token);
  const role = String(claims?.role ?? '');
  const tenantId = claims?.tenantId ? String(claims.tenantId) : '';
  if (!tenantId || !['admin', 'seller', 'retention'].includes(role)) return null;
  return { token, tenantId, role, email: String(claims?.email ?? '') };
}

async function call<T = any>(s: StudioSession, path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${API_BASE}${path}`, {
    ...init,
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${s.token}`, 'X-Tenant-ID': s.tenantId, ...(init?.headers as Record<string, string>) },
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(body?.error || `HTTP ${res.status}`);
  return body as T;
}

export interface LiveClient { id: string; name: string; email: string; status?: string; kyc_status?: string; }

export async function listClients(s: StudioSession): Promise<LiveClient[]> {
  const body = await call<{ data?: LiveClient[] } | LiveClient[]>(s, '/api/v1/admin/clients');
  const rows = Array.isArray(body) ? body : body.data ?? [];
  return rows as LiveClient[];
}

export async function grantBonus(s: StudioSession, userId: string, amount: number, note: string) {
  return call<{ data: { amount_cents: string; new_balance_cents: string } }>(s, `/api/v1/admin/clients/${userId}/bonus`, {
    method: 'POST', body: JSON.stringify({ amount, note }),
  });
}

/**
 * Manual admin balance adjustment (PR C). `amount` is signed, in dollars:
 * positive credits, negative debits. `reason` is mandatory on the backend
 * (>= 10 chars) because this endpoint is for corrections and chargebacks.
 */
export async function adjustBalance(s: StudioSession, userId: string, amount: number, reason: string) {
  return call<{
    data: {
      amount_cents: string;
      direction: 'CREDIT' | 'DEBIT';
      transaction_id: string;
      new_balance_cents: string;
    };
  }>(s, `/api/v1/admin/clients/${userId}/adjust`, {
    method: 'POST', body: JSON.stringify({ amount, reason }),
  });
}

export async function impersonate(s: StudioSession, userId: string) {
  return call<{
    data: {
      token: string;
      expires_in: string;
      user: { id: string; email: string; name: string };
      tenant_id: string;
      tenant_domain: string | null;
      execution_mode: string | null;
      impersonator_email: string | null;
    };
  }>(s, `/api/v1/admin/clients/${userId}/impersonate`, {
    method: 'POST', body: '{}',
  });
}

export async function createSavings(s: StudioSession, userId: string, body: { name: string; principal: number; interest_rate: number; term_days?: number; note?: string }) {
  return call<{ data: { id: string } }>(s, `/api/v1/admin/clients/${userId}/savings`, {
    method: 'POST', body: JSON.stringify(body),
  });
}

export interface BrokerConfig { sip_domain?: string; [k: string]: unknown }

/** Broker CRM config (SMTP, SIP domain, …). Falls back to {} in preview/no-perm. */
export async function getBrokerConfig(s: StudioSession): Promise<BrokerConfig> {
  const body = await call<{ data?: BrokerConfig } | BrokerConfig>(s, '/api/v1/crm/broker-config');
  return (((body as { data?: BrokerConfig })?.data) ?? body ?? {}) as BrokerConfig;
}

// ───── Sub-accounts (PR D.3) ─────
export interface StudioSubAccount {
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
}

export async function listClientAccounts(s: StudioSession, userId: string, includeArchived = false): Promise<StudioSubAccount[]> {
  const body = await call<{ data: StudioSubAccount[] }>(
    s,
    `/api/v1/admin/clients/${userId}/accounts${includeArchived ? '?include_archived=true' : ''}`,
  );
  return body.data;
}

export async function createClientAccount(s: StudioSession, userId: string, body: { name: string; kind: StudioSubAccount['kind']; opening_balance?: number; leverage?: number }) {
  return call<{ data: StudioSubAccount }>(s, `/api/v1/admin/clients/${userId}/accounts`, {
    method: 'POST', body: JSON.stringify(body),
  });
}

export async function updateClientAccount(s: StudioSession, accountId: string, body: { name?: string; set_default?: true; archive?: true }) {
  return call<{ data: StudioSubAccount }>(s, `/api/v1/admin/accounts/${accountId}`, {
    method: 'PATCH', body: JSON.stringify(body),
  });
}

export async function transferBetweenClientAccounts(s: StudioSession, body: { from_account_id: string; to_account_id: string; amount: number; reason: string }) {
  return call<{ data: { amount_cents: string } }>(s, '/api/v1/admin/accounts/transfer', {
    method: 'POST', body: JSON.stringify(body),
  });
}

// ───── Account reports (PR D.4) ─────
export interface StudioAccountReportWindow {
  trades: number;
  volume: number;
  pnl_cents: string;
  commission_cents: string;
}

export interface StudioAccountReportRow {
  account_id: string;
  name: string;
  kind: 'REAL' | 'DEMO' | 'ISOLATED';
  currency: string;
  is_default: boolean;
  is_archived: boolean;
  balance_cents: string;
  equity_cents: string;
  report_7d: StudioAccountReportWindow;
  report_30d: StudioAccountReportWindow;
}

export async function listClientAccountReports(s: StudioSession, userId: string): Promise<StudioAccountReportRow[]> {
  const body = await call<{ data: StudioAccountReportRow[] }>(
    s,
    `/api/v1/admin/clients/${userId}/account-reports`,
  );
  return body.data;
}
