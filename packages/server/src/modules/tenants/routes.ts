import { FastifyInstance } from 'fastify';
import bcrypt from 'bcrypt';
import { z } from 'zod';
import { prisma } from '../../shared/database/prisma';
import { requireSuperAdmin } from '../../shared/middleware/auth';
import { resolveTenantByHost } from '../../shared/middleware/tenant-resolver';
import { BCRYPT_SALT_ROUNDS, ALL_INSTRUMENTS } from '@tradexlabel/shared';
import { logger, isValidLei } from '../../shared/utils/index';
import { refreshTenantOriginCache } from '../../shared/middleware/cors-tenant-origins';
import { isValidAllowlist } from '../../shared/middleware/admin-ip-allowlist';

/**
 * "https://www.AlphaFX.com/" -> "www.alphafx.com": the domain is matched
 * against the request host to find the broker, so it must be a bare host.
 */
export function normalizeDomain(raw: string): string {
  return raw.trim().toLowerCase().replace(/^[a-z]+:\/\//, '').replace(/[/?#].*$/, '').replace(/\.$/, '');
}

/**
 * "Alpha FX" -> "alpha-fx" (lowercase letters, digits and hyphen only).
 *
 * Slugs live in hostnames since 30/12/2026 (the broker admin plane uses
 * `<slug>.${BROKER_ADMIN_ROOT}`), and `_` is not a valid DNS label character
 * (RFC 1123). We also drop any other non-ascii-alphanumeric so the final
 * value is always a valid DNS label and, as a bonus, a valid npm scope,
 * URL path segment and shell identifier.
 */
export function normalizeSlug(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, '-')
    .replace(/-{2,}/g, '-')
    .replace(/^-+|-+$/g, '');
}

const CreateTenantSchema = z.object({
  name: z.string().trim().min(1, 'Broker name is required'),
  domain: z.string().transform(normalizeDomain)
    .pipe(z.string().regex(/^(?=.{1,253}$)([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/, 'Domain must be a host name such as alphafx.com (no https://, no path)')),
  slug: z.string().transform(normalizeSlug)
    .pipe(z.string().min(2, 'Slug must be at least 2 characters').max(50, 'Slug must be at most 50 characters')
      .regex(/^[a-z0-9]([a-z0-9-]*[a-z0-9])?$/, 'Slug may only contain lowercase letters, digits and hyphens')),
  execution_mode: z.enum(['A_BOOK', 'B_BOOK', 'B_BOOK_DEALER']).default('B_BOOK'),
  // Broker admin plane (28/12/2026) — admin credentials now live at the
  // broker, not the brand. These fields stay optional for back-compat and
  // are ignored: the admin is created once via POST /super/brokers.
  admin_email: z.string().trim().toLowerCase().email('Admin email is not a valid email address').optional(),
  admin_password: z.string().min(8, 'Admin password must be at least 8 characters').optional(),
  admin_name: z.string().trim().min(1, 'Admin name is required').optional(),
  config: z.any().optional(),
  // Phase 2.1: optional plan assignment at creation (self-serve onboarding)
  plan_id: z.string().uuid().optional(),
  trial: z.boolean().optional().default(false),
  // Wizard SuperAdmin (24/12/2026): per-brand visual identity carried through
  // on create, so the brokerConfig row lands with the right colour/logo.
  primary_color: z.string().regex(/^#[0-9a-fA-F]{6}$/, 'primary_color must be a hex colour like #FF640A').optional(),
  logo_url: z.string().url('logo_url must be a valid URL').optional().or(z.literal('')),
  // CSV CIDRs allowed to reach the broker's back office; empty = any IP.
  admin_ip_allowlist: z.string().optional().default('').refine(
    (v) => isValidAllowlist(v),
    { message: 'admin_ip_allowlist must be a comma-separated list of IPv4 CIDRs (e.g. 203.0.113.0/24,198.51.100.42)' },
  ),
  // Option C (28/12/2026): parent broker. When provided, this tenant becomes
  // a brand under that broker; omitted = a 1:1 broker is created inline.
  broker_id: z.string().uuid().optional(),
});

/** The branding fields a client may see. */
async function publicBranding(tenantId: string) {
  return prisma.brokerConfig.findUnique({
    where: { tenant_id: tenantId },
    select: {
      company_name: true, logo_url: true, primary_color: true,
      website: true, support_email: true, support_phone: true,
      // 25/12/2026 — deposit UI shape is public (the client sees it anyway):
      // broker admin controls which payment methods appear and the account
      // currency symbol.
      deposit_methods: true, default_currency: true,
    },
  });
}

export async function tenantRoutes(fastify: FastifyInstance) {
  // Phase 1.4 — Public: which broker is served on this host? Lets the web
  // app on a white-label domain skip the "Tenant ID" field. Returns only
  // what a login page needs (identity + branding), never tenant.config.
  fastify.get<{ Querystring: { host?: string } }>('/api/v1/tenant/resolve', {
    config: { rateLimit: { max: 60, timeWindow: '1 minute' } },
  }, async (request, reply) => {
    const forwarded = request.headers['x-forwarded-host'];
    const host = request.query.host || (Array.isArray(forwarded) ? forwarded[0] : forwarded) || request.headers.host || '';
    const tenant = await resolveTenantByHost(host);
    if (!tenant) return reply.status(404).send({ error: 'No broker on this domain', code: 'TENANT_NOT_FOUND' });
    const branding = await publicBranding(tenant.id);
    return reply.send({ data: { id: tenant.id, name: tenant.name, slug: tenant.slug, branding } });
  });

  // Broker admin plane (30 Dec 2026) — Public: which broker owns the admin host
  // this page is served on? Lets the `/admin` login page skip the "Broker ID"
  // field when the superadmin domain already identifies the broker. Returns
  // only identity + the oldest active brand id (seed for the login call's
  // tenant_id hint). Never leaks admin_ip_allowlist or admin_domain.
  fastify.get<{ Querystring: { host?: string } }>('/api/v1/broker/resolve', {
    config: { rateLimit: { max: 60, timeWindow: '1 minute' } },
  }, async (request, reply) => {
    const { resolveBrokerByAdminHost } = await import('../../shared/middleware/tenant-resolver');
    const forwarded = request.headers['x-forwarded-host'];
    const host = request.query.host || (Array.isArray(forwarded) ? forwarded[0] : forwarded) || request.headers.host || '';
    const hit = await resolveBrokerByAdminHost(host);
    if (!hit) return reply.status(404).send({ error: 'No broker on this admin host', code: 'BROKER_NOT_FOUND' });
    const broker = await prisma.broker.findUnique({
      where: { id: hit.broker.id },
      select: { id: true, name: true, slug: true },
    });
    if (!broker) return reply.status(404).send({ error: 'No broker on this admin host', code: 'BROKER_NOT_FOUND' });
    return reply.send({ data: { id: broker.id, name: broker.name, slug: broker.slug, first_brand_id: hit.brandIds[0] ?? null } });
  });

  // White-label (16 Dec 2026) — Public: the branding of a broker known by id
  // (client who signed in with a Broker ID, or a remembered broker), so every
  // client screen shows the broker's name, logo, colour and support contact.
  // Same public fields as /tenant/resolve; never config or SMTP.
  fastify.get<{ Params: { id: string } }>('/api/v1/tenant/:id/branding', {
    config: { rateLimit: { max: 60, timeWindow: '1 minute' } },
  }, async (request, reply) => {
    const { id } = request.params;
    if (!/^[0-9a-f-]{36}$/i.test(id)) return reply.status(404).send({ error: 'Broker not found', code: 'TENANT_NOT_FOUND' });
    const tenant = await prisma.tenant.findFirst({ where: { id, is_active: true }, select: { id: true, name: true, slug: true } });
    if (!tenant) return reply.status(404).send({ error: 'Broker not found', code: 'TENANT_NOT_FOUND' });
    return reply.send({ data: { ...tenant, branding: await publicBranding(tenant.id) } });
  });

  // ─── Option C: Brokers (parent) ─────────────────────────────────────
  // A broker is the contractual legal entity; each brand it operates is a
  // Tenant row with its own domain, logo and admin. See docs/BROKER-BRAND-
  // ARCHITECTURE.md. These endpoints live next to tenants on purpose: the
  // superadmin UI walks `brokers → tenants` together.

  const CreateBrokerSchema = z.object({
    name: z.string().trim().min(1, 'Broker name is required'),
    slug: z.string().transform(normalizeSlug)
      .pipe(z.string().min(2, 'Slug must be at least 2 characters').max(50, 'Slug must be at most 50 characters')
        .regex(/^[a-z0-9]([a-z0-9-]*[a-z0-9])?$/, 'Slug may only contain lowercase letters, digits and hyphens')),
    // Broker admin plane (28/12/2026) — dedicated CRM host, separate from
    // every brand's public trader domain. Empty = wizard will fill it with
    // `${slug}.${BROKER_ADMIN_ROOT}` (requires BROKER_ADMIN_ROOT to be set).
    admin_domain: z.string().transform(normalizeDomain)
      .pipe(z.string().regex(/^(?=.{1,253}$)([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/, 'admin_domain must be a host name such as crm.alphafx.com (no https://, no path)'))
      .optional(),
    admin_ip_allowlist: z.string().optional().default('').refine(
      (v) => isValidAllowlist(v),
      { message: 'admin_ip_allowlist must be a comma-separated list of IPv4 CIDRs' },
    ),
    // The first admin of the broker. Required: they sign in on admin_domain
    // and see every brand. Further staff are created from the team UI.
    admin_email: z.string().trim().toLowerCase().email('Admin email is not a valid email address'),
    admin_password: z.string().min(8, 'Admin password must be at least 8 characters'),
    admin_name: z.string().trim().min(1, 'Admin name is required'),
  });

  fastify.post('/api/v1/super/brokers', {
    preHandler: [requireSuperAdmin],
  }, async (request, reply) => {
    const parsed = CreateBrokerSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.status(400).send({ error: parsed.error.issues.map(i => i.message).join(' · '), code: 'VALIDATION_ERROR' });
    }
    const { name, slug, admin_domain, admin_ip_allowlist, admin_email, admin_password, admin_name } = parsed.data;

    const existing = await prisma.broker.findUnique({ where: { slug }, select: { id: true } });
    if (existing) return reply.status(409).send({ error: 'Broker slug already exists', code: 'BROKER_EXISTS' });

    // Default admin_domain comes from BROKER_ADMIN_ROOT when the superadmin
    // left the field empty. The env var is a single apex (e.g. tradex-ops.io)
    // we own; each new broker gets `<slug>.<root>`.
    const { config } = await import('../../config');
    let effectiveAdminDomain = admin_domain ?? '';
    if (!effectiveAdminDomain) {
      const root = (config.BROKER_ADMIN_ROOT ?? '').trim();
      if (!root) {
        return reply.status(400).send({
          error: 'BROKER_ADMIN_ROOT is not configured and no admin_domain was supplied; provide admin_domain or set BROKER_ADMIN_ROOT on the server.',
          code: 'ADMIN_DOMAIN_REQUIRED',
        });
      }
      effectiveAdminDomain = `${slug}.${root}`;
    }
    const domainClash = await prisma.broker.findFirst({ where: { admin_domain: effectiveAdminDomain }, select: { id: true } });
    if (domainClash) return reply.status(409).send({ error: 'admin_domain already attached to a broker', code: 'ADMIN_DOMAIN_EXISTS' });

    const passwordHash = await bcrypt.hash(admin_password, BCRYPT_SALT_ROUNDS);

    const result = await prisma.$transaction(async (tx) => {
      const broker = await tx.broker.create({
        data: { name, slug, admin_domain: effectiveAdminDomain, admin_ip_allowlist: admin_ip_allowlist || '' },
      });
      const admin = await tx.brokerAdmin.create({
        data: { broker_id: broker.id, email: admin_email, password_hash: passwordHash, name: admin_name, role: 'admin' },
      });
      return { broker, admin };
    });

    await auditLog(request, 'CREATE_BROKER', `broker:${result.broker.id}`, {
      name, slug, admin_domain: effectiveAdminDomain, admin_email,
    });
    return reply.status(201).send({
      data: {
        ...result.broker,
        admin: { id: result.admin.id, email: result.admin.email, name: result.admin.name, role: result.admin.role },
      },
    });
  });

  fastify.get('/api/v1/super/brokers', {
    preHandler: [requireSuperAdmin],
  }, async (request, reply) => {
    const brokers = await prisma.broker.findMany({
      include: {
        brands: {
          select: { id: true, name: true, slug: true, domain: true, execution_mode: true, is_active: true, created_at: true },
          orderBy: { created_at: 'asc' },
        },
      },
      orderBy: { created_at: 'desc' },
    });
    return reply.send({ data: brokers });
  });

  // Edit broker-level fields: name, admin_domain, admin_ip_allowlist.
  // Changing admin_domain re-routes every admin-login hit; the server will
  // resolve the new host on the next call.
  const UpdateBrokerSchema = z.object({
    name: z.string().trim().min(1, 'Broker name is required').optional(),
    admin_domain: z.string().transform(normalizeDomain)
      .pipe(z.string().regex(/^(?=.{1,253}$)([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/, 'admin_domain must be a host name such as crm.alphafx.com (no https://, no path)'))
      .optional(),
    admin_ip_allowlist: z.string().optional().refine(
      (v) => v === undefined || isValidAllowlist(v),
      { message: 'admin_ip_allowlist must be a comma-separated list of IPv4 CIDRs' },
    ),
  });

  fastify.patch<{ Params: { id: string } }>('/api/v1/super/brokers/:id', {
    preHandler: [requireSuperAdmin],
  }, async (request, reply) => {
    const { id } = request.params;
    const parsed = UpdateBrokerSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.status(400).send({ error: parsed.error.issues.map(i => i.message).join(' · '), code: 'VALIDATION_ERROR' });
    }
    const existing = await prisma.broker.findUnique({ where: { id }, select: { id: true } });
    if (!existing) return reply.status(404).send({ error: 'Broker not found', code: 'BROKER_NOT_FOUND' });

    if (parsed.data.admin_domain) {
      const clash = await prisma.broker.findFirst({
        where: { admin_domain: parsed.data.admin_domain, NOT: { id } },
        select: { id: true },
      });
      if (clash) return reply.status(409).send({ error: 'admin_domain already attached to another broker', code: 'ADMIN_DOMAIN_EXISTS' });
    }

    const broker = await prisma.broker.update({
      where: { id },
      data: {
        ...(parsed.data.name !== undefined && { name: parsed.data.name }),
        ...(parsed.data.admin_domain !== undefined && { admin_domain: parsed.data.admin_domain }),
        ...(parsed.data.admin_ip_allowlist !== undefined && { admin_ip_allowlist: parsed.data.admin_ip_allowlist }),
      },
    });
    await auditLog(request, 'UPDATE_BROKER', `broker:${id}`, { changes: parsed.data });
    return reply.send({ data: broker });
  });

  // List tenants (superadmin)
  fastify.get('/api/v1/super/tenants', {
    preHandler: [requireSuperAdmin],
  }, async (request, reply) => {
    const tenants = await prisma.tenant.findMany({
      include: {
        broker: {
          select: {
            id: true, name: true, slug: true,
            admin_domain: true, admin_ip_allowlist: true,
            // Broker admin plane (#155) — surfaced on each brand so the
            // superadmin UI can still show the people who sign in for it.
            admins: {
              select: { id: true, email: true, name: true, role: true },
              orderBy: { created_at: 'asc' },
            },
          },
        },
      },
      orderBy: { created_at: 'desc' },
    });
    // Per-broker client count and total client balance (cents), shown in the
    // Brokers list. Two grouped queries, not one per broker.
    const [users, balances] = await Promise.all([
      prisma.user.groupBy({ by: ['tenant_id'], _count: { _all: true } }),
      prisma.account.groupBy({ by: ['tenant_id'], _sum: { balance: true } }),
    ]);
    const userCount = new Map(users.map((u) => [u.tenant_id, u._count._all]));
    const balance = new Map(balances.map((b) => [b.tenant_id, Number(b._sum.balance ?? 0)]));
    return reply.send({
      data: tenants.map((t) => ({ ...t, user_count: userCount.get(t.id) ?? 0, total_balance: balance.get(t.id) ?? 0 })),
    });
  });

  // Create tenant (superadmin)
  fastify.post('/api/v1/super/tenants', {
    preHandler: [requireSuperAdmin],
  }, async (request, reply) => {
    const parsed = CreateTenantSchema.safeParse(request.body);
    if (!parsed.success) {
      // Name the field(s) at fault: the console shows `error` as is.
      const reasons = parsed.error.issues.map((i) => i.message).join(' · ');
      return reply.status(400).send({ error: `Validation failed: ${reasons}`, code: 'VALIDATION_ERROR', details: parsed.error.flatten() });
    }

    const { slug, name, domain, execution_mode, config, plan_id, trial, primary_color, logo_url, admin_ip_allowlist, broker_id } = parsed.data;

    // Check unique
    const existing = await prisma.tenant.findFirst({ where: { OR: [{ slug }, { domain }] } });
    if (existing) {
      return reply.status(409).send({ error: 'Tenant slug or domain already exists', code: 'TENANT_EXISTS' });
    }
    const plan = plan_id ? await prisma.plan.findUnique({ where: { id: plan_id } }) : null;
    if (plan_id && !plan) {
      return reply.status(404).send({ error: 'Plan not found', code: 'PLAN_NOT_FOUND' });
    }

    const effectivePrimary = primary_color || '#FF640A';
    const effectiveLogo = logo_url || '';
    const tenantConfig = JSON.stringify(config || {
      branding: { logo_url: effectiveLogo, primary_color: effectivePrimary, company_name: name },
      trading: {
        default_leverage: 100,
        max_leverage: 500,
        margin_call_level: 100,
        stop_out_level: 50,
        max_positions: 100,
        max_volume_per_trade: 50,
      },
    });

    // Broker admin plane (28/12/2026) — the admin lives at the broker, not
    // the brand. This endpoint creates ONLY the brand (tenant + branding +
    // instruments + optional subscription); the admin is created once via
    // POST /super/brokers. broker_id is required: a brand without a parent
    // broker has no admin login and nobody to manage it.
    if (!broker_id) {
      return reply.status(400).send({ error: 'broker_id is required; create a broker first via POST /super/brokers', code: 'BROKER_REQUIRED' });
    }
    const parent = await prisma.broker.findUnique({ where: { id: broker_id }, select: { id: true } });
    if (!parent) return reply.status(404).send({ error: 'Parent broker not found', code: 'BROKER_NOT_FOUND' });

    const result = await prisma.$transaction(async (tx) => {
      const tenant = await tx.tenant.create({
        data: { name, domain, slug, execution_mode, config: tenantConfig, admin_ip_allowlist: admin_ip_allowlist || '', broker_id },
      });
      await tx.tenantDomain.create({
        data: { tenant_id: tenant.id, domain, is_primary: true, status: 'active', dns_verified_at: new Date() },
      });
      await tx.brokerConfig.create({ data: { tenant_id: tenant.id, company_name: name, primary_color: effectivePrimary, logo_url: effectiveLogo } });
      const instruments = await tx.instrument.createMany({
        data: ALL_INSTRUMENTS.map((inst) => ({
          tenant_id: tenant.id, symbol: inst.symbol, display_name: inst.display, type: inst.type,
          pip_size: inst.pip_size, lot_size: inst.lot_size, base_spread: inst.base_spread,
        })),
      });
      let subscription: { status: string; plan_name: string; trial_ends_at: Date | null } | null = null;
      if (plan) {
        const sub = await tx.subscription.create({
          data: {
            tenant_id: tenant.id, plan_id: plan.id,
            status: trial ? 'TRIAL' : 'ACTIVE',
            trial_ends_at: trial ? new Date(Date.now() + 14 * 86400000) : null,
          },
        });
        subscription = { status: sub.status, plan_name: plan.name, trial_ends_at: sub.trial_ends_at };
      }
      return { tenant, instruments: instruments.count, subscription };
    });

    logger.info({ tenantId: result.tenant.id, slug, plan: plan?.name ?? null }, 'Tenant created');
    await auditLog(request, 'CREATE_TENANT', `tenant:${result.tenant.id}`, { name, slug, execution_mode, broker_id, plan_id: plan?.id ?? null, trial });

    return reply.status(201).send({
      data: {
        ...result.tenant,
        instruments: result.instruments,
        subscription: result.subscription,
      },
    });
  });

  // Update tenant (superadmin)
  fastify.patch<{ Params: { id: string } }>('/api/v1/super/tenants/:id', {
    preHandler: [requireSuperAdmin],
  }, async (request, reply) => {
    const { id } = request.params;
    const body = (request.body ?? {}) as {
      name?: string;
      execution_mode?: string;
      config?: string;
      is_active?: boolean;
      lei?: string;
      admin_ip_allowlist?: string;
      // Brand-level branding lives in brokerConfig, not the tenant row itself.
      // Accepting them here means the UI can edit a brand in one call.
      primary_color?: string;
      logo_url?: string;
    };

    // Sprint 6.6: LEI must be ISO 17442-valid (or empty to clear).
    if (body.lei !== undefined && !isValidLei(body.lei)) {
      return reply.status(400).send({
        error: 'LEI must be 20-char ISO 17442 with valid mod-97 checksum, or empty',
        code: 'INVALID_LEI',
      });
    }

    if (body.admin_ip_allowlist !== undefined && !isValidAllowlist(body.admin_ip_allowlist)) {
      return reply.status(400).send({
        error: 'admin_ip_allowlist must be a comma-separated list of IPv4 CIDRs (e.g. 203.0.113.0/24,198.51.100.42)',
        code: 'INVALID_IP_ALLOWLIST',
      });
    }

    if (body.primary_color !== undefined && body.primary_color !== '' && !/^#[0-9a-fA-F]{6}$/.test(body.primary_color)) {
      return reply.status(400).send({ error: 'primary_color must be a hex colour like #FF640A', code: 'INVALID_PRIMARY_COLOR' });
    }
    if (body.logo_url !== undefined && body.logo_url !== '') {
      try { new URL(body.logo_url); } catch { return reply.status(400).send({ error: 'logo_url must be a valid URL', code: 'INVALID_LOGO_URL' }); }
    }

    const tenant = await prisma.$transaction(async (tx) => {
      const t = await tx.tenant.update({
        where: { id },
        data: {
          name: body.name,
          execution_mode: body.execution_mode,
          config: body.config,
          is_active: body.is_active,
          ...(body.lei !== undefined && { lei: body.lei }),
          ...(body.admin_ip_allowlist !== undefined && { admin_ip_allowlist: body.admin_ip_allowlist }),
        },
      });
      if (body.primary_color !== undefined || body.logo_url !== undefined || body.name !== undefined) {
        const brandingData: { primary_color?: string; logo_url?: string; company_name?: string } = {};
        if (body.primary_color !== undefined) brandingData.primary_color = body.primary_color;
        if (body.logo_url !== undefined) brandingData.logo_url = body.logo_url;
        if (body.name !== undefined) brandingData.company_name = body.name;
        if (Object.keys(brandingData).length > 0) {
          await tx.brokerConfig.upsert({
            where: { tenant_id: id },
            update: brandingData,
            create: {
              tenant_id: id,
              company_name: brandingData.company_name ?? t.name,
              primary_color: brandingData.primary_color ?? '#FF640A',
              logo_url: brandingData.logo_url ?? '',
            },
          });
        }
      }
      return t;
    });

    await auditLog(request, 'UPDATE_TENANT', `tenant:${id}`, { changes: body });
    return reply.send({ data: tenant });
  });

  // ─── Phase 2a white-label: broker custom domains ─────────────────────
  // Each broker can serve its platform on any number of its own domains.
  // The list here drives the host→tenant resolver and the dynamic CORS
  // allowlist; Traefik cert provisioning per-domain is Phase 2b.

  fastify.get<{ Params: { id: string } }>('/api/v1/super/tenants/:id/domains', {
    preHandler: [requireSuperAdmin],
  }, async (request, reply) => {
    const { id } = request.params;
    const tenant = await prisma.tenant.findUnique({ where: { id }, select: { id: true } });
    if (!tenant) return reply.status(404).send({ error: 'Broker not found', code: 'TENANT_NOT_FOUND' });
    const domains = await prisma.tenantDomain.findMany({
      where: { tenant_id: id },
      orderBy: [{ is_primary: 'desc' }, { created_at: 'asc' }],
    });
    return reply.send({ data: domains });
  });

  const AddDomainSchema = z.object({
    domain: z.string().transform(normalizeDomain)
      .pipe(z.string().regex(/^(?=.{1,253}$)([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/,
        'Domain must be a host name such as brokerxyz.com (no https://, no path)')),
  });

  fastify.post<{ Params: { id: string } }>('/api/v1/super/tenants/:id/domains', {
    preHandler: [requireSuperAdmin],
  }, async (request, reply) => {
    const { id } = request.params;
    const parsed = AddDomainSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.status(400).send({ error: parsed.error.issues.map(i => i.message).join(' · '), code: 'VALIDATION_ERROR' });
    }
    const { domain } = parsed.data;
    const tenant = await prisma.tenant.findUnique({ where: { id }, select: { id: true } });
    if (!tenant) return reply.status(404).send({ error: 'Broker not found', code: 'TENANT_NOT_FOUND' });
    // A domain belongs to a single broker. 409 on any clash (same or other
    // tenant) so an operator never silently steals someone else's hostname.
    const existing = await prisma.tenantDomain.findUnique({ where: { domain } });
    if (existing) {
      return reply.status(409).send({ error: 'Domain already attached to a broker', code: 'DOMAIN_EXISTS' });
    }
    const row = await prisma.tenantDomain.create({
      data: { tenant_id: id, domain, is_primary: false, status: 'pending' },
    });
    await auditLog(request, 'ADD_TENANT_DOMAIN', `tenant:${id}`, { domain });
    // 2b will set status=active once Let's Encrypt issues the cert; until then
    // the entry sits as pending and is NOT returned by the resolver, so an
    // unverified domain cannot steal traffic by being added here.
    return reply.status(201).send({ data: row });
  });

  fastify.delete<{ Params: { id: string; domainId: string } }>('/api/v1/super/tenants/:id/domains/:domainId', {
    preHandler: [requireSuperAdmin],
  }, async (request, reply) => {
    const { id, domainId } = request.params;
    const row = await prisma.tenantDomain.findFirst({ where: { id: domainId, tenant_id: id } });
    if (!row) return reply.status(404).send({ error: 'Domain not found on this broker', code: 'DOMAIN_NOT_FOUND' });
    if (row.is_primary) {
      return reply.status(400).send({
        error: 'Cannot remove the primary domain; set another one as primary first',
        code: 'PRIMARY_DOMAIN_LOCKED',
      });
    }
    await prisma.tenantDomain.delete({ where: { id: domainId } });
    await auditLog(request, 'REMOVE_TENANT_DOMAIN', `tenant:${id}`, { domain: row.domain });
    await refreshTenantOriginCache();
    return reply.send({ data: { id: domainId, removed: true } });
  });

  // 28/12/2026 — Hard-delete a broker. Wipes every tenant-scoped row then the
  // tenant row itself, in one transaction. Irreversible — confirmation is the
  // tenant's slug in a query param, so a double-click on the wrong row cannot
  // trigger it. Audited BEFORE the delete runs, so the trail survives even if
  // the transaction fails midway.
  fastify.delete<{ Params: { id: string }; Querystring: { confirm?: string } }>('/api/v1/super/tenants/:id', {
    preHandler: [requireSuperAdmin],
  }, async (request, reply) => {
    const { id } = request.params;
    const confirm = request.query.confirm?.trim() ?? '';

    const tenant = await prisma.tenant.findUnique({ where: { id } });
    if (!tenant) {
      return reply.status(404).send({ error: 'Broker not found', code: 'TENANT_NOT_FOUND' });
    }
    if (confirm !== tenant.slug) {
      return reply.status(400).send({
        error: `Confirmation required: pass ?confirm=${tenant.slug}`,
        code: 'CONFIRMATION_REQUIRED',
      });
    }

    // Snapshot counts for the audit log before anything disappears.
    const [userCount, tradeCount, accountCount, leadCount] = await Promise.all([
      prisma.user.count({ where: { tenant_id: id } }),
      prisma.trade.count({ where: { tenant_id: id } }),
      prisma.account.count({ where: { tenant_id: id } }),
      prisma.lead.count({ where: { tenant_id: id } }),
    ]);

    await auditLog(request, 'DELETE_TENANT', `tenant:${id}`, {
      name: tenant.name, slug: tenant.slug, domain: tenant.domain,
      counts: { users: userCount, trades: tradeCount, accounts: accountCount, leads: leadCount },
    });

    // Child-first order: anything with a FK into another tenant-scoped row
    // goes before the row it points to. One transaction so a mid-delete
    // failure leaves the broker intact rather than partially wiped.
    await prisma.$transaction(async (tx) => {
      await tx.$executeRaw`DELETE FROM dealer_interventions WHERE tenant_id = ${id}`;
      await tx.$executeRaw`DELETE FROM client_funds_ledger WHERE tenant_id = ${id}`;
      await tx.$executeRaw`DELETE FROM transactions WHERE tenant_id = ${id}`;
      await tx.$executeRaw`DELETE FROM trades WHERE tenant_id = ${id}`;
      await tx.$executeRaw`DELETE FROM orders WHERE tenant_id = ${id}`;
      await tx.$executeRaw`DELETE FROM price_history WHERE tenant_id = ${id}`;
      await tx.$executeRaw`DELETE FROM accounts WHERE tenant_id = ${id}`;
      await tx.$executeRaw`DELETE FROM users WHERE tenant_id = ${id}`;
      await tx.$executeRaw`DELETE FROM instruments WHERE tenant_id = ${id}`;
      await tx.$executeRaw`DELETE FROM calls WHERE tenant_id = ${id}`;
      await tx.$executeRaw`DELETE FROM notes WHERE tenant_id = ${id}`;
      await tx.$executeRaw`DELETE FROM email_logs WHERE tenant_id = ${id}`;
      await tx.$executeRaw`DELETE FROM email_templates WHERE tenant_id = ${id}`;
      await tx.$executeRaw`DELETE FROM commissions WHERE tenant_id = ${id}`;
      await tx.$executeRaw`DELETE FROM affiliates WHERE tenant_id = ${id}`;
      await tx.$executeRaw`DELETE FROM campaigns WHERE tenant_id = ${id}`;
      await tx.$executeRaw`DELETE FROM leads WHERE tenant_id = ${id}`;
      await tx.$executeRaw`DELETE FROM trade_programs WHERE tenant_id = ${id}`;
      await tx.$executeRaw`DELETE FROM crm_notifications WHERE tenant_id = ${id}`;
      await tx.$executeRaw`DELETE FROM crm_tasks WHERE tenant_id = ${id}`;
      await tx.$executeRaw`DELETE FROM withdrawal_requests WHERE tenant_id = ${id}`;
      await tx.$executeRaw`DELETE FROM deposit_requests WHERE tenant_id = ${id}`;
      await tx.$executeRaw`DELETE FROM savings_accounts WHERE tenant_id = ${id}`;
      await tx.$executeRaw`DELETE FROM auth_tokens WHERE tenant_id = ${id}`;
      await tx.$executeRaw`DELETE FROM invoices WHERE tenant_id = ${id}`;
      await tx.$executeRaw`DELETE FROM subscriptions WHERE tenant_id = ${id}`;
      await tx.$executeRaw`DELETE FROM dealer_settings WHERE tenant_id = ${id}`;
      await tx.$executeRaw`DELETE FROM broker_configs WHERE tenant_id = ${id}`;
      await tx.$executeRaw`DELETE FROM tenant_domains WHERE tenant_id = ${id}`;
      await tx.$executeRaw`DELETE FROM audit_logs WHERE tenant_id = ${id}`;
      await tx.$executeRaw`DELETE FROM tenants WHERE id = ${id}`;
      // Option C: if the parent broker now has no brands left, drop its admins
      // and the broker row so the UI does not show an orphan broker header.
      // FK is SET NULL on tenants so the broker is still queryable here.
      if (tenant.broker_id) {
        await tx.$executeRaw`DELETE FROM broker_admins WHERE broker_id = ${tenant.broker_id} AND NOT EXISTS (SELECT 1 FROM tenants WHERE broker_id = ${tenant.broker_id})`;
        await tx.$executeRaw`DELETE FROM brokers WHERE id = ${tenant.broker_id} AND NOT EXISTS (SELECT 1 FROM tenants WHERE broker_id = ${tenant.broker_id})`;
      }
    }, { timeout: 60_000 });

    logger.warn({ tenantId: id, slug: tenant.slug, by: request.userData?.sub }, '[super] Tenant hard-deleted');
    return reply.send({ data: { id, slug: tenant.slug, deleted: true } });
  });

  // Sprint 9.3 — Lost-device 2FA recovery (closes the ADR-005 follow-up).
  // A superadmin clears an admin's TOTP secret + backup codes so they can
  // enrol again from a new device. Scoped by broker id in the URL so a typo
  // in adminId cannot hit another broker's staff. Audited as 2FA_RESET with
  // actor_type superadmin; the admin's next login will NOT ask for a code
  // until they re-run /admin/2fa/setup + verify.
  fastify.post<{ Params: { brokerId: string; adminId: string } }>('/api/v1/super/brokers/:brokerId/admins/:adminId/2fa/reset', {
    preHandler: [requireSuperAdmin],
  }, async (request, reply) => {
    const { brokerId, adminId } = request.params;
    const admin = await prisma.brokerAdmin.findFirst({ where: { id: adminId, broker_id: brokerId } });
    if (!admin) {
      return reply.status(404).send({ error: 'Admin not found in this broker', code: 'ADMIN_NOT_FOUND' });
    }
    const wasEnabled = admin.totp_enabled;
    await prisma.brokerAdmin.update({
      where: { id: admin.id },
      // Security hardening: also revoke the admin's sessions.
      data: { totp_secret: '', totp_enabled: false, totp_backup_codes: '', token_version: { increment: 1 } },
    });
    await auditLog(request, '2FA_RESET', `broker_admin:${admin.id}`, {
      broker_id: brokerId, email: admin.email, was_enabled: wasEnabled,
    });
    logger.warn({ brokerId, adminId: admin.id, by: request.userData?.sub }, '[super] 2FA reset for broker admin');
    return reply.send({ data: { admin_id: admin.id, email: admin.email, totp_enabled: false, was_enabled: wasEnabled } });
  });

  // Follow-up to #155 (29/12/2026) — emergency admin recovery path.
  // The broker's own team UI (POST /admin/team) is the primary way to add
  // staff; this endpoint exists so support can seat a replacement admin on a
  // broker whose own admins are locked out (forgot password, 2FA lost, role
  // demoted by mistake). Scoped to role=admin: superadmin does not provision
  // seller or retention accounts, that is the broker's own operation.
  fastify.get<{ Params: { brokerId: string } }>('/api/v1/super/brokers/:brokerId/admins', {
    preHandler: [requireSuperAdmin],
  }, async (request, reply) => {
    const { brokerId } = request.params;
    const broker = await prisma.broker.findUnique({ where: { id: brokerId }, select: { id: true } });
    if (!broker) return reply.status(404).send({ error: 'Broker not found', code: 'BROKER_NOT_FOUND' });
    const admins = await prisma.brokerAdmin.findMany({
      where: { broker_id: brokerId },
      select: {
        id: true, email: true, name: true, role: true, is_active: true,
        totp_enabled: true, created_at: true,
      },
      orderBy: [{ is_active: 'desc' }, { created_at: 'asc' }],
    });
    return reply.send({ data: admins });
  });

  const CreateBrokerAdminSchema = z.object({
    email: z.string().trim().toLowerCase().email('Admin email is not a valid email address'),
    password: z.string().min(8, 'Admin password must be at least 8 characters'),
    name: z.string().trim().min(1, 'Admin name is required').max(100),
  });

  fastify.post<{ Params: { brokerId: string } }>('/api/v1/super/brokers/:brokerId/admins', {
    preHandler: [requireSuperAdmin],
  }, async (request, reply) => {
    const { brokerId } = request.params;
    const parsed = CreateBrokerAdminSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.status(400).send({ error: parsed.error.issues.map(i => i.message).join(' · '), code: 'VALIDATION_ERROR' });
    }
    const { email, password, name } = parsed.data;

    const broker = await prisma.broker.findUnique({ where: { id: brokerId }, select: { id: true } });
    if (!broker) return reply.status(404).send({ error: 'Broker not found', code: 'BROKER_NOT_FOUND' });

    const clash = await prisma.brokerAdmin.findFirst({ where: { broker_id: brokerId, email }, select: { id: true } });
    if (clash) return reply.status(409).send({ error: 'This email is already used by an admin of this broker', code: 'ADMIN_EXISTS' });

    const passwordHash = await bcrypt.hash(password, BCRYPT_SALT_ROUNDS);
    const admin = await prisma.brokerAdmin.create({
      data: { broker_id: brokerId, email, password_hash: passwordHash, name, role: 'admin' },
      select: { id: true, email: true, name: true, role: true, is_active: true, totp_enabled: true, created_at: true },
    });
    await auditLog(request, 'CREATE_BROKER_ADMIN', `broker_admin:${admin.id}`, { broker_id: brokerId, email, name });
    logger.warn({ brokerId, adminId: admin.id, by: request.userData?.sub }, '[super] emergency broker admin created');
    return reply.status(201).send({ data: admin });
  });

  // Monitoring (superadmin)
  fastify.get('/api/v1/super/monitoring', {
    preHandler: [requireSuperAdmin],
  }, async (request, reply) => {
    const tenants = await prisma.tenant.findMany({ where: { is_active: true } });
    const stats = {
      total_tenants: tenants.length,
      active_tenants: tenants.length,
      uptime: process.uptime(),
      memory: process.memoryUsage(),
      node_version: process.version,
    };
    return reply.send({ data: stats });
  });

  // ─── Analytics per broker ───
  fastify.get('/api/v1/super/analytics', {
    preHandler: [requireSuperAdmin],
  }, async (request, reply) => {
    // Broker admin plane: the admin email lives on broker_admins now, exposed
    // via the brand's parent broker. tenant_admins was drained by #155 and
    // dropped by its follow-up migration.
    const tenants = await prisma.tenant.findMany({
      include: { broker: { select: { admins: { select: { email: true }, orderBy: { created_at: 'asc' }, take: 1 } } } },
    });
    const analytics = [];

    for (const tenant of tenants) {
      const [userCount, accountStats, tradeStats, openPositions, closedTrades] = await Promise.all([
        prisma.user.count({ where: { tenant_id: tenant.id } }),
        prisma.account.aggregate({ where: { tenant_id: tenant.id }, _sum: { balance: true, equity: true, margin_used: true }, _count: true }),
        prisma.trade.aggregate({ where: { tenant_id: tenant.id, status: 'CLOSED' }, _count: true, _sum: { pnl: true, commission: true } }),
        prisma.trade.count({ where: { tenant_id: tenant.id, status: 'OPEN' } }),
        prisma.trade.count({ where: { tenant_id: tenant.id, status: 'CLOSED' } }),
      ]);

      // tenant-scope: superadmin endpoint, lists across tenants on purpose
      const subscription = await prisma.subscription.findFirst({
        where: { tenant_id: tenant.id, status: 'ACTIVE' },
        include: { plan: { select: { name: true, price_cents: true } } },
      });

      analytics.push({
        tenant_id: tenant.id,
        name: tenant.name,
        slug: tenant.slug,
        execution_mode: tenant.execution_mode,
        is_active: tenant.is_active,
        admin_email: tenant.broker?.admins[0]?.email || '',
        users: userCount,
        accounts: accountStats._count,
        total_balance_cents: (accountStats._sum.balance ?? BigInt(0)).toString(),
        total_equity_cents: (accountStats._sum.equity ?? BigInt(0)).toString(),
        total_margin_used_cents: (accountStats._sum.margin_used ?? BigInt(0)).toString(),
        open_positions: openPositions,
        closed_trades: closedTrades,
        broker_pnl_cents: (tradeStats._sum.pnl ?? BigInt(0)).toString(),
        total_commissions_cents: (tradeStats._sum.commission ?? BigInt(0)).toString(),
        plan: subscription?.plan?.name || 'No Plan',
        plan_price_cents: subscription?.plan?.price_cents || 0,
        subscription_status: subscription?.status || 'NONE',
      });
    }

    return reply.send({ data: analytics });
  });

  // ─── Plans CRUD ───
  fastify.get('/api/v1/super/plans', {
    preHandler: [requireSuperAdmin],
  }, async (request, reply) => {
    const plans = await prisma.plan.findMany({ orderBy: { price_cents: 'asc' } });
    return reply.send({ data: plans });
  });

  fastify.post('/api/v1/super/plans', {
    preHandler: [requireSuperAdmin],
  }, async (request, reply) => {
    const body = (request.body ?? {}) as {
      name: string;
      description?: string;
      price_cents?: number;
      max_users?: number;
      max_instruments?: number;
      features?: Record<string, unknown>;
      stripe_price_id?: string; // Phase 2.2
    };
    const plan = await prisma.plan.create({
      data: {
        name: body.name,
        description: body.description || '',
        price_cents: body.price_cents || 0,
        max_users: body.max_users || 100,
        max_instruments: body.max_instruments || 50,
        features: JSON.stringify(body.features || {}),
        stripe_price_id: body.stripe_price_id || null,
      },
    });
    await auditLog(request, 'CREATE_PLAN', `plan:${plan.id}`, { name: plan.name });
    return reply.status(201).send({ data: plan });
  });

  // Phase 2.2: superadmin edits a plan (ceilings, price, Stripe price id, active flag)
  fastify.patch<{ Params: { id: string } }>('/api/v1/super/plans/:id', {
    preHandler: [requireSuperAdmin],
  }, async (request, reply) => {
    const body = (request.body ?? {}) as {
      name?: string; description?: string; price_cents?: number; max_users?: number; max_instruments?: number;
      features?: Record<string, unknown>; stripe_price_id?: string | null; is_active?: boolean;
    };
    const plan = await prisma.plan.update({
      where: { id: request.params.id },
      data: {
        ...(body.name !== undefined && { name: body.name }),
        ...(body.description !== undefined && { description: body.description }),
        ...(body.price_cents !== undefined && { price_cents: body.price_cents }),
        ...(body.max_users !== undefined && { max_users: body.max_users }),
        ...(body.max_instruments !== undefined && { max_instruments: body.max_instruments }),
        ...(body.features !== undefined && { features: JSON.stringify(body.features) }),
        ...(body.stripe_price_id !== undefined && { stripe_price_id: body.stripe_price_id || null }),
        ...(body.is_active !== undefined && { is_active: body.is_active }),
      },
    });
    await auditLog(request, 'UPDATE_PLAN', `plan:${plan.id}`, { changes: body });
    return reply.send({ data: plan });
  });

  // ─── Subscriptions ───
  fastify.get('/api/v1/super/subscriptions', {
    preHandler: [requireSuperAdmin],
  }, async (request, reply) => {
    // tenant-scope: superadmin endpoint, lists across tenants on purpose
    const subs = await prisma.subscription.findMany({
      include: { plan: true, invoices: { orderBy: { created_at: 'desc' }, take: 3 } },
      orderBy: { created_at: 'desc' },
    });
    return reply.send({ data: subs });
  });

  fastify.post('/api/v1/super/subscriptions', {
    preHandler: [requireSuperAdmin],
  }, async (request, reply) => {
    const body = (request.body ?? {}) as {
      tenant_id: string;
      plan_id: string;
      trial?: boolean;
    };
    const plan = await prisma.plan.findUnique({ where: { id: body.plan_id } });
    if (!plan) return reply.status(404).send({ error: 'Plan not found', code: 'PLAN_NOT_FOUND' });

    // Cancel existing active subscription
    // tenant-scope: superadmin endpoint, lists across tenants on purpose
    await prisma.subscription.updateMany({
      where: { tenant_id: body.tenant_id, status: 'ACTIVE' },
      data: { status: 'CANCELLED', ends_at: new Date() },
    });

    const sub = await prisma.subscription.create({
      data: {
        tenant_id: body.tenant_id,
        plan_id: body.plan_id,
        status: body.trial ? 'TRIAL' : 'ACTIVE',
        trial_ends_at: body.trial ? new Date(Date.now() + 14 * 86400000) : null,
      },
    });

    // Create first invoice
    const now = new Date();
    const nextMonth = new Date(now.getFullYear(), now.getMonth() + 1, now.getDate());
    await prisma.invoice.create({
      data: {
        subscription_id: sub.id,
        tenant_id: body.tenant_id,
        amount_cents: plan.price_cents,
        status: body.trial ? 'PENDING' : 'PENDING',
        period_start: now,
        period_end: nextMonth,
      },
    });

    await auditLog(request, 'CREATE_SUBSCRIPTION', `tenant:${body.tenant_id}`, { plan: plan.name });
    return reply.status(201).send({ data: sub });
  });

  // ─── Invoices ───
  fastify.get('/api/v1/super/invoices', {
    preHandler: [requireSuperAdmin],
  }, async (request, reply) => {
    // tenant-scope: superadmin endpoint, lists across tenants on purpose
    const invoices = await prisma.invoice.findMany({
      orderBy: { created_at: 'desc' },
      take: 100,
    });
    return reply.send({ data: invoices });
  });

  fastify.patch<{ Params: { id: string } }>('/api/v1/super/invoices/:id/pay', {
    preHandler: [requireSuperAdmin],
  }, async (request, reply) => {
    const invoice = await prisma.invoice.update({
      where: { id: request.params.id },
      data: { status: 'PAID', paid_at: new Date() },
    });
    await auditLog(request, 'MARK_INVOICE_PAID', `invoice:${invoice.id}`, { amount: invoice.amount_cents });
    return reply.send({ data: invoice });
  });

  // ─── Audit Logs ───
  fastify.get('/api/v1/super/audit-logs', {
    preHandler: [requireSuperAdmin],
  }, async (request, reply) => {
    // tenant-scope: superadmin endpoint, lists across tenants on purpose
    const logs = await prisma.auditLog.findMany({
      orderBy: { created_at: 'desc' },
      take: 200,
    });
    return reply.send({ data: logs });
  });
}

// Audit log helper
async function auditLog(
  request: { userData?: { sub?: string }; ip?: string },
  action: string,
  target: string,
  details: Record<string, unknown> = {},
) {
  try {
    const actorId = request.userData?.sub || 'system';
    const ip = request.ip || '';
    await prisma.auditLog.create({
      data: {
        actor_id: actorId,
        actor_type: 'superadmin',
        action,
        target,
        details: JSON.stringify(details),
        ip_address: ip,
      },
    });
  } catch (err) {
    logger.error({ err }, 'Failed to write audit log');
  }
}
