import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import Fastify, { FastifyInstance } from 'fastify';
import jwt from '@fastify/jwt';
import { prisma } from '../src/shared/database/prisma';

/**
 * Post-creation editors (29/12/2026) — PATCH /super/brokers/:id for
 * broker-level fields, and PATCH /super/tenants/:id extended with
 * primary_color + logo_url so one call edits a brand's branding.
 */
describe('Broker + brand post-creation editors', () => {
  let app: FastifyInstance;
  let superToken: string;
  let brokerId: string;
  let brandId: string;
  const stamp = Date.now();

  beforeAll(async () => {
    process.env.NODE_ENV = 'test';
    app = Fastify({ logger: false });
    await app.register(jwt, { secret: 'test-broker-edit' });
    await app.register((await import('../src/modules/tenants/routes')).tenantRoutes);
    superToken = app.jwt.sign({ sub: 'super-be', email: 'root@be.test', role: 'superadmin' });

    const broker = await prisma.broker.create({
      data: {
        name: 'Edit Broker',
        slug: `edit-broker-${stamp}`,
        admin_domain: `admin-edit-${stamp}.test`,
        admin_ip_allowlist: '',
      },
    });
    brokerId = broker.id;

    const brand = await prisma.tenant.create({
      data: {
        name: 'Edit Brand',
        slug: `edit-brand-${stamp}`,
        domain: `edit-brand-${stamp}.test`,
        broker_id: brokerId,
        execution_mode: 'B_BOOK',
        config: '{}',
      },
    });
    brandId = brand.id;
    await prisma.brokerConfig.create({
      data: { tenant_id: brandId, company_name: 'Edit Brand', primary_color: '#FF640A', logo_url: '' },
    });
  });

  afterAll(async () => {
    await prisma.brokerConfig.deleteMany({ where: { tenant_id: brandId } }).catch(() => {});
    await prisma.auditLog.deleteMany({ where: { OR: [{ target: `broker:${brokerId}` }, { target: `tenant:${brandId}` }] } }).catch(() => {});
    await prisma.tenant.delete({ where: { id: brandId } }).catch(() => {});
    await prisma.broker.delete({ where: { id: brokerId } }).catch(() => {});
    await app.close();
  });

  const patchBroker = (id: string, body: Record<string, unknown>) =>
    app.inject({ method: 'PATCH', url: `/api/v1/super/brokers/${id}`, headers: { authorization: `Bearer ${superToken}` }, payload: body });
  const patchTenant = (id: string, body: Record<string, unknown>) =>
    app.inject({ method: 'PATCH', url: `/api/v1/super/tenants/${id}`, headers: { authorization: `Bearer ${superToken}` }, payload: body });

  describe('PATCH /super/brokers/:id', () => {
    it('updates name, admin_domain, admin_ip_allowlist', async () => {
      const res = await patchBroker(brokerId, {
        name: 'Edit Broker v2',
        admin_domain: `admin-edit-v2-${stamp}.test`,
        admin_ip_allowlist: '203.0.113.0/24',
      });
      expect(res.statusCode).toBe(200);
      const b = await prisma.broker.findUnique({ where: { id: brokerId } });
      expect(b!.name).toBe('Edit Broker v2');
      expect(b!.admin_domain).toBe(`admin-edit-v2-${stamp}.test`);
      expect(b!.admin_ip_allowlist).toBe('203.0.113.0/24');
      const audit = await prisma.auditLog.findFirst({ where: { action: 'UPDATE_BROKER', target: `broker:${brokerId}` } });
      expect(audit).not.toBeNull();
    });

    it('404 on unknown broker', async () => {
      const res = await patchBroker('00000000-0000-0000-0000-000000000000', { name: 'Ghost' });
      expect(res.statusCode).toBe(404);
      expect(res.json().code).toBe('BROKER_NOT_FOUND');
    });

    it('409 when admin_domain clashes with another broker', async () => {
      const other = await prisma.broker.create({
        data: { name: 'Other', slug: `other-${stamp}`, admin_domain: `other-admin-${stamp}.test` },
      });
      try {
        const res = await patchBroker(brokerId, { admin_domain: `other-admin-${stamp}.test` });
        expect(res.statusCode).toBe(409);
        expect(res.json().code).toBe('ADMIN_DOMAIN_EXISTS');
      } finally {
        await prisma.broker.delete({ where: { id: other.id } });
      }
    });

    it('400 on invalid admin_ip_allowlist', async () => {
      const res = await patchBroker(brokerId, { admin_ip_allowlist: 'not-an-ip' });
      expect(res.statusCode).toBe(400);
      expect(res.json().code).toBe('VALIDATION_ERROR');
    });

    it('400 on invalid admin_domain', async () => {
      // normalizeDomain strips the scheme and path, so this must be unparseable
      // even after normalisation: no dot, not a hostname at all.
      const res = await patchBroker(brokerId, { admin_domain: 'not_a_domain' });
      expect(res.statusCode).toBe(400);
      expect(res.json().code).toBe('VALIDATION_ERROR');
    });
  });

  describe('PATCH /super/tenants/:id with branding', () => {
    it('updates primary_color + logo_url via brokerConfig upsert', async () => {
      const res = await patchTenant(brandId, {
        name: 'Edit Brand v2',
        primary_color: '#2563EB',
        logo_url: 'https://cdn.example.com/logo.svg',
      });
      expect(res.statusCode).toBe(200);
      const cfg = await prisma.brokerConfig.findUnique({ where: { tenant_id: brandId } });
      expect(cfg!.primary_color).toBe('#2563EB');
      expect(cfg!.logo_url).toBe('https://cdn.example.com/logo.svg');
      expect(cfg!.company_name).toBe('Edit Brand v2');
    });

    it('400 on invalid primary_color', async () => {
      const res = await patchTenant(brandId, { primary_color: 'not-a-hex' });
      expect(res.statusCode).toBe(400);
      expect(res.json().code).toBe('INVALID_PRIMARY_COLOR');
    });

    it('400 on invalid logo_url', async () => {
      const res = await patchTenant(brandId, { logo_url: 'not a url' });
      expect(res.statusCode).toBe(400);
      expect(res.json().code).toBe('INVALID_LOGO_URL');
    });

    it('empty logo_url clears the field', async () => {
      const res = await patchTenant(brandId, { logo_url: '' });
      expect(res.statusCode).toBe(200);
      const cfg = await prisma.brokerConfig.findUnique({ where: { tenant_id: brandId } });
      expect(cfg!.logo_url).toBe('');
    });
  });

  describe('POST /super/tenants under existing broker', () => {
    it('creates a brand attached to broker_id', async () => {
      const res = await app.inject({
        method: 'POST', url: '/api/v1/super/tenants',
        headers: { authorization: `Bearer ${superToken}` },
        payload: {
          name: 'Second Brand',
          slug: `second-brand-${stamp}`,
          domain: `second-brand-${stamp}.test`,
          execution_mode: 'B_BOOK',
          primary_color: '#059669',
          broker_id: brokerId,
        },
      });
      expect(res.statusCode).toBe(201);
      const tenantId = res.json().data.id as string;
      try {
        const t = await prisma.tenant.findUnique({ where: { id: tenantId } });
        expect(t!.broker_id).toBe(brokerId);
        const cfg = await prisma.brokerConfig.findUnique({ where: { tenant_id: tenantId } });
        expect(cfg!.primary_color).toBe('#059669');
      } finally {
        await prisma.brokerConfig.deleteMany({ where: { tenant_id: tenantId } }).catch(() => {});
        await prisma.tenantDomain.deleteMany({ where: { tenant_id: tenantId } }).catch(() => {});
        await prisma.instrument.deleteMany({ where: { tenant_id: tenantId } }).catch(() => {});
        await prisma.auditLog.deleteMany({ where: { target: `tenant:${tenantId}` } }).catch(() => {});
        await prisma.tenant.delete({ where: { id: tenantId } }).catch(() => {});
      }
    });
  });
});
