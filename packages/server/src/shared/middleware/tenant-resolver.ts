import { FastifyRequest, FastifyReply } from 'fastify';
import { prisma } from '../database/prisma';
import { TenantQuery } from '../database/tenant-queries';

declare module 'fastify' {
  interface FastifyRequest {
    tenantId?: string;
    tenantSlug?: string;
    tenantConfig?: string;
    tenantExecutionMode?: string;
    tenantQuery?: TenantQuery;
    /**
     * Broker admin plane (28/12/2026). Set when the request host matches a
     * broker's `admin_domain`; the resolver then also picks a tenantId (the
     * brand selected via X-Brand-Id, default = broker's first brand).
     */
    brokerId?: string;
  }
}

type ResolvedTenant = { id: string; slug: string; config: string; execution_mode: string; name: string };
const TENANT_SELECT = { id: true, slug: true, config: true, execution_mode: true, name: true } as const;

/** Host header → bare hostname: lower-case, no port, no trailing dot. */
export function normalizeHost(raw: string | undefined | null): string {
  if (!raw) return '';
  const first = raw.split(',')[0].trim().toLowerCase();
  return first.replace(/:\d+$/, '').replace(/\.$/, '');
}

/**
 * Phase 1.4 — Resolve a tenant from the host it is served on.
 *
 * Order:
 *   1. tenant.domain equals the host, or the host minus a leading `api.` /
 *      `www.` (the API is typically on api.<broker-domain>).
 *   2. Legacy: first label of the host is the tenant slug (<slug>.tradexlabel.com).
 *
 * Only active tenants resolve. Returns null when nothing matches.
 */
/**
 * Broker admin plane resolver — host → broker + its brands. Returns the
 * broker and the ordered list of brand IDs (earliest first) so callers can
 * pick a default when the request does not name one. Used by the login
 * endpoint (pre-auth) and tenantResolver (post-auth).
 */
export async function resolveBrokerByAdminHost(rawHost: string | undefined | null):
  Promise<{ broker: { id: string; admin_domain: string }; brandIds: string[] } | null> {
  const host = normalizeHost(rawHost);
  if (!host) return null;
  const candidates = new Set<string>([host]);
  for (const prefix of ['www.', 'api.', 'app.', 'crm.']) {
    if (host.startsWith(prefix)) candidates.add(host.slice(prefix.length));
  }
  // tenant-scope: broker admin resolver, globally unique admin_domain lookup across brokers
  const broker = await prisma.broker.findFirst({
    where: { admin_domain: { in: [...candidates], mode: 'insensitive' }, is_active: true },
    select: {
      id: true,
      admin_domain: true,
      brands: { select: { id: true }, where: { is_active: true }, orderBy: { created_at: 'asc' } },
    },
  });
  if (!broker || broker.brands.length === 0) return null;
  return { broker: { id: broker.id, admin_domain: broker.admin_domain }, brandIds: broker.brands.map((b) => b.id) };
}

export async function resolveTenantByHost(rawHost: string | undefined | null): Promise<ResolvedTenant | null> {
  const host = normalizeHost(rawHost);
  if (!host || host === 'localhost' || host === '127.0.0.1') return null;

  const candidates = new Set<string>([host]);
  for (const prefix of ['api.', 'www.', 'app.']) {
    if (host.startsWith(prefix)) candidates.add(host.slice(prefix.length));
  }
  // Phase 2a white-label (28/12/2026) — the authoritative list of a broker's
  // domains is tenant_domains. We still fall back to tenant.domain for the
  // primary one, but a broker can add any number of extra domains that resolve
  // here without ever touching the Tenant row.
  // tenant-scope: resolver maps an incoming host to its broker; globally unique domain lookup
  const byTenantDomain = await prisma.tenantDomain.findFirst({
    where: { domain: { in: [...candidates], mode: 'insensitive' }, status: 'active' },
    select: { tenant: { select: TENANT_SELECT } },
  });
  if (byTenantDomain?.tenant && byTenantDomain.tenant) {
    // Only active tenants: the join above does not filter by is_active.
    const t = await prisma.tenant.findFirst({ where: { id: byTenantDomain.tenant.id, is_active: true }, select: TENANT_SELECT });
    if (t) return t;
  }
  const byDomain = await prisma.tenant.findFirst({
    where: { domain: { in: [...candidates], mode: 'insensitive' }, is_active: true },
    select: TENANT_SELECT,
  });
  if (byDomain) return byDomain;

  const subdomain = host.split('.')[0];
  if (subdomain && subdomain !== 'www' && subdomain !== 'api' && host.includes('.')) {
    const bySlug = await prisma.tenant.findFirst({ where: { slug: subdomain, is_active: true }, select: TENANT_SELECT });
    if (bySlug) return bySlug;
  }
  return null;
}

function attach(request: FastifyRequest, tenant: ResolvedTenant) {
  request.tenantId = tenant.id;
  request.tenantSlug = tenant.slug;
  request.tenantConfig = tenant.config;
  request.tenantExecutionMode = tenant.execution_mode;
  request.tenantQuery = new TenantQuery(tenant.id);
}

/**
 * Middleware: X-Tenant-ID header first (explicit, used by the SPA), otherwise
 * the host the request came in on (X-Forwarded-Host behind a proxy, then Host).
 *
 * Broker admin plane (28/12/2026): if the host matches a broker's
 * `admin_domain` instead of a brand's trader domain, the request is a staff
 * member on the back office. We then pick the brand to act on from
 * `X-Brand-Id` (default = broker's first brand). The JWT guard rejects
 * anything whose brokerId does not match.
 */
export async function tenantResolver(request: FastifyRequest, reply: FastifyReply) {
  const tenantId = request.headers['x-tenant-id'] as string | undefined;
  const brandIdHeader = request.headers['x-brand-id'] as string | undefined;

  if (!tenantId) {
    const forwarded = request.headers['x-forwarded-host'];
    const host = (Array.isArray(forwarded) ? forwarded[0] : forwarded) || request.headers.host || '';
    const tenant = await resolveTenantByHost(host);
    if (tenant) { attach(request, tenant); return; }
    // Broker admin plane fallback — the host is the broker's CRM domain.
    const brokerHit = await resolveBrokerByAdminHost(host);
    if (brokerHit) {
      const pickedId = brandIdHeader && brokerHit.brandIds.includes(brandIdHeader)
        ? brandIdHeader
        : brokerHit.brandIds[0];
      const brand = await prisma.tenant.findFirst({ where: { id: pickedId, is_active: true }, select: TENANT_SELECT });
      if (!brand) return reply.status(404).send({ error: 'Brand not found', code: 'TENANT_NOT_FOUND' });
      attach(request, brand);
      request.brokerId = brokerHit.broker.id;
      return;
    }
    return reply.status(400).send({ error: 'Missing tenant identifier', code: 'TENANT_REQUIRED' });
  }

  const tenant = await prisma.tenant.findFirst({ where: { id: tenantId, is_active: true }, select: { ...TENANT_SELECT, broker_id: true } });
  if (!tenant) {
    return reply.status(404).send({ error: 'Tenant not found', code: 'TENANT_NOT_FOUND' });
  }
  const { broker_id, ...rest } = tenant;
  attach(request, rest);
  if (broker_id) request.brokerId = broker_id;
}
