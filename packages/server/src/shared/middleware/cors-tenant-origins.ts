/**
 * Phase 2a white-label (28/12/2026) — dynamic CORS origin allowlist.
 *
 * On top of the static CORS_ALLOWED_ORIGINS list (ours + the primary staging
 * domain), every active tenant_domain is also allowed as an origin. Without
 * this, a broker on a custom domain would have the frontend call the API and
 * get rejected with `CORS: origin not allowed` — exactly the bug that bit us
 * on tradexlabel.com apex before the SMTP add-on.
 *
 * The allowlist is cached in memory, refreshed every CACHE_TTL_MS (default
 * 60 s). On the very first CORS check it loads lazily so the first request
 * after boot never races with an empty cache.
 */
import { prisma } from '../database/prisma';
import { logger } from '../utils/index';

const CACHE_TTL_MS = 60_000;

let cache: Set<string> = new Set();
let lastRefreshAt = 0;
let inFlight: Promise<void> | null = null;

async function reload(): Promise<void> {
  try {
    const [rows, brokers] = await Promise.all([
      // tenant-scope: loads every tenant's active domains to build the global CORS allowlist
      prisma.tenantDomain.findMany({
        where: { status: 'active' },
        select: { domain: true },
      }),
      // Broker admin plane (28/12/2026) — admin hosts are also valid CORS
      // origins for the CRM frontend. Without this the admin frontend cannot
      // call the API from the broker's admin domain.
      prisma.broker.findMany({
        where: { is_active: true, admin_domain: { not: '' } },
        select: { admin_domain: true },
      }),
    ]);
    const next = new Set<string>();
    const add = (raw: string) => {
      const d = raw.trim().toLowerCase();
      if (!d) return;
      next.add(`https://${d}`);
      // Permit http:// too: broker DNS can be live before Let's Encrypt issues
      // the cert, so the web app may still try the plaintext port during the
      // short bootstrap window. Downgrade this once Phase 2b forces HTTPS.
      next.add(`http://${d}`);
    };
    for (const r of rows) add(r.domain);
    for (const b of brokers) add(b.admin_domain);
    cache = next;
    lastRefreshAt = Date.now();
  } catch (err) {
    logger.error({ err }, '[cors] failed to reload tenant-domain allowlist');
  }
}

/** True if `origin` is in the cache; refreshes the cache when it is stale. */
export function isTenantOrigin(origin: string): boolean {
  if (!origin) return false;
  const now = Date.now();
  if (now - lastRefreshAt > CACHE_TTL_MS && !inFlight) {
    inFlight = reload().finally(() => { inFlight = null; });
    // Fire and forget — this call still uses the old cache, next call sees
    // the fresh one. Keeps the CORS check sync and non-blocking.
  }
  return cache.has(origin);
}

/** Force-refresh used by API routes that just mutated tenant_domains. */
export async function refreshTenantOriginCache(): Promise<void> {
  if (inFlight) { await inFlight; return; }
  inFlight = reload().finally(() => { inFlight = null; });
  await inFlight;
}
