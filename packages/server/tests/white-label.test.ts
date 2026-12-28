import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import Fastify, { FastifyInstance } from 'fastify';
import jwt from '@fastify/jwt';
import rateLimit from '@fastify/rate-limit';
import { prisma } from '../src/shared/database/prisma';

/**
 * White-label (16 Dec 2026). Postgres-only.
 * - GET /tenant/:id/branding exposes only the public brand fields.
 * - PATCH /crm/broker-config needs the Broker configuration page (crm.config,
 *   21 Dec 2026 — admins have it, staff only when granted) and accepts a
 *   closed, validated list of fields (it used to write the whole request body).
 */
describe('White-label branding', () => {
  let app: FastifyInstance;
  let tenantId: string;
  let otherTenantId: string;
  let brokerId: string;
  const stamp = Date.now();

  const staff = (role: 'admin' | 'seller') => app.jwt.sign({ sub: `${role}-${stamp}`, email: `${role}@x.test`, role, brokerId, tenantId });
  const patch = (role: 'admin' | 'seller', payload: unknown) =>
    app.inject({ method: 'PATCH', url: '/api/v1/crm/broker-config', headers: { 'x-tenant-id': tenantId, authorization: `Bearer ${staff(role)}` }, payload: payload as object });

  beforeAll(async () => {
    process.env.NODE_ENV = 'test';
    app = Fastify({ logger: false });
    await app.register(jwt, { secret: process.env.JWT_SECRET! });
    await app.register(rateLimit, { max: 1000, timeWindow: '1 minute' });
    await app.register((await import('../src/modules/tenants/routes')).tenantRoutes);
    await app.register((await import('../src/modules/crm/email-routes')).emailRoutes);
    const b = await prisma.broker.create({ data: { name: 'Acme Parent', slug: `wl-broker-${stamp}`, admin_domain: `admin-wl-${stamp}.test` } });
    brokerId = b.id;
    const t = await prisma.tenant.create({ data: { name: 'Acme FX', domain: `wl-${stamp}.test`, slug: `wl-${stamp}`, broker_id: brokerId, execution_mode: 'B_BOOK' } });
    tenantId = t.id;
    const o = await prisma.tenant.create({ data: { name: 'Other', domain: `wl2-${stamp}.test`, slug: `wl2-${stamp}`, broker_id: brokerId, execution_mode: 'B_BOOK' } });
    otherTenantId = o.id;
    await prisma.brokerConfig.create({ data: { tenant_id: tenantId, company_name: 'Acme FX', smtp_host: 'smtp.acme.test', smtp_pass: 'secret-cipher' } });
  });

  afterAll(async () => {
    await prisma.brokerConfig.deleteMany({ where: { tenant_id: { in: [tenantId, otherTenantId] } } }).catch(() => {});
    await prisma.brokerAdmin.deleteMany({ where: { broker_id: brokerId } }).catch(() => {});
    await prisma.tenant.deleteMany({ where: { id: { in: [tenantId, otherTenantId] } } }).catch(() => {});
    await prisma.broker.delete({ where: { id: brokerId } }).catch(() => {});
    await app.close();
  });

  it('broker admin sets the brand; public branding returns only public fields', async () => {
    const r = await patch('admin', {
      company_name: 'Acme Markets', logo_url: 'https://cdn.acme.test/logo.png', primary_color: '#0f766e',
      support_email: 'help@acme.test', support_phone: '+44 20 7946 0000', website: 'https://acme.test',
    });
    expect(r.statusCode).toBe(200);
    const b = await app.inject({ method: 'GET', url: `/api/v1/tenant/${tenantId}/branding` });
    expect(b.statusCode).toBe(200);
    expect(b.json().data).toEqual({
      id: tenantId, name: 'Acme FX', slug: `wl-${stamp}`,
      branding: {
        company_name: 'Acme Markets', logo_url: 'https://cdn.acme.test/logo.png', primary_color: '#0f766e',
        website: 'https://acme.test', support_email: 'help@acme.test', support_phone: '+44 20 7946 0000',
        // 25/12/2026 — public branding also carries the deposit-page shape so
        // the client app can render the right currency symbol and the exact
        // set of payment methods the broker admin enabled.
        deposit_methods: '', default_currency: 'USD',
      },
    });
    expect(JSON.stringify(b.json())).not.toMatch(/smtp|secret|ip_whitelist/);
  });

  it('unknown, malformed or inactive broker → 404', async () => {
    expect((await app.inject({ method: 'GET', url: '/api/v1/tenant/not-a-uuid/branding' })).statusCode).toBe(404);
    expect((await app.inject({ method: 'GET', url: '/api/v1/tenant/00000000-0000-0000-0000-000000000000/branding' })).statusCode).toBe(404);
    await prisma.tenant.update({ where: { id: otherTenantId }, data: { is_active: false } });
    expect((await app.inject({ method: 'GET', url: `/api/v1/tenant/${otherTenantId}/branding` })).statusCode).toBe(404);
  });

  it('a seller without the Broker configuration page cannot change it; granting crm.config lets them', async () => {
    const seller = await prisma.brokerAdmin.create({
      data: { broker_id: brokerId, email: `seller-${stamp}@x.test`, name: 'Seller', role: 'seller', password_hash: 'x', permissions: [] },
    });
    const token = app.jwt.sign({ sub: seller.id, email: seller.email, role: 'seller', brokerId, tenantId });
    const sellerPatch = (payload: unknown) =>
      app.inject({ method: 'PATCH', url: '/api/v1/crm/broker-config', headers: { 'x-tenant-id': tenantId, authorization: `Bearer ${token}` }, payload: payload as object });

    const denied = await sellerPatch({ company_name: 'Hijacked' });
    expect(denied.statusCode).toBe(403);
    expect(denied.json().code).toBe('PERMISSION_REQUIRED');

    // 21 Dec 2026: Broker configuration is a grantable page.
    await prisma.brokerAdmin.update({ where: { id: seller.id }, data: { permissions: { set: ['crm.config'] } } });
    const allowed = await sellerPatch({ company_name: 'Acme Markets' });
    expect(allowed.statusCode).toBe(200);
  });

  it('rejects unknown fields (tenant_id, id) and invalid values', async () => {
    expect((await patch('admin', { tenant_id: otherTenantId })).statusCode).toBe(400);
    expect((await patch('admin', { logo_url: 'javascript:alert(1)' })).statusCode).toBe(400);
    expect((await patch('admin', { logo_url: 'http://insecure.test/logo.png' })).statusCode).toBe(400);
    expect((await patch('admin', { primary_color: 'red; background:url(x)' })).statusCode).toBe(400);
    expect((await patch('admin', { support_email: 'not-an-email' })).statusCode).toBe(400);
    const row = await prisma.brokerConfig.findUnique({ where: { tenant_id: tenantId } });
    expect(row!.company_name).toBe('Acme Markets');
  });

  it('the masked SMTP password "***" sent back by the UI does not overwrite the real one', async () => {
    expect((await patch('admin', { smtp_pass: '***', company_name: 'Acme Markets' })).statusCode).toBe(200);
    const row = await prisma.brokerConfig.findUnique({ where: { tenant_id: tenantId } });
    expect(row!.smtp_pass).toBe('secret-cipher');
  });
});
