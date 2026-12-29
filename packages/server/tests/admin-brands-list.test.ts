import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import Fastify, { FastifyInstance } from 'fastify';
import jwt from '@fastify/jwt';
import bcrypt from 'bcrypt';
import { prisma } from '../src/shared/database/prisma';

/**
 * Follow-up to #155 (29/12/2026) — GET /api/v1/admin/brands
 * Lets the CRM top bar show every brand of the authenticated broker so the
 * operator can switch between them. The broker admin plane serves one CRM
 * for all brands, this is the data behind the switcher.
 */
describe('Admin brands list (broker admin plane)', () => {
  let app: FastifyInstance;
  let brokerId: string;
  let tenantA: string;
  let tenantB: string;
  let otherBrokerTenant: string;
  let adminId: string;
  let adminToken: string;
  const stamp = Date.now();

  const call = (url: string, opts: { token?: string; tenantId?: string } = {}) =>
    app.inject({
      method: 'GET',
      url,
      headers: {
        'x-tenant-id': opts.tenantId ?? tenantA,
        ...(opts.token ? { authorization: `Bearer ${opts.token}` } : {}),
      },
    });

  beforeAll(async () => {
    process.env.NODE_ENV = 'test';
    app = Fastify({ logger: false });
    await app.register(jwt, { secret: process.env.JWT_SECRET! });
    await app.register((await import('../src/modules/team/routes')).teamRoutes);

    const broker = await prisma.broker.create({
      data: { name: 'Multi Broker', slug: `multi-${stamp}`, admin_domain: `multi-${stamp}.test` },
    });
    brokerId = broker.id;
    const a = await prisma.tenant.create({
      data: { name: 'Brand A', domain: `brand-a-${stamp}.test`, slug: `brand-a-${stamp}`, broker_id: brokerId, execution_mode: 'B_BOOK', config: '{}' },
    });
    tenantA = a.id;
    const b = await prisma.tenant.create({
      data: { name: 'Brand B', domain: `brand-b-${stamp}.test`, slug: `brand-b-${stamp}`, broker_id: brokerId, execution_mode: 'B_BOOK_DEALER', config: '{}' },
    });
    tenantB = b.id;

    // A tenant on a separate broker — must NOT appear in the list.
    const other = await prisma.broker.create({
      data: { name: 'Other Broker', slug: `other-${stamp}`, admin_domain: `other-${stamp}.test` },
    });
    const ot = await prisma.tenant.create({
      data: { name: 'Other Brand', domain: `other-brand-${stamp}.test`, slug: `other-brand-${stamp}`, broker_id: other.id, execution_mode: 'B_BOOK', config: '{}' },
    });
    otherBrokerTenant = ot.id;

    const admin = await prisma.brokerAdmin.create({
      data: { broker_id: brokerId, email: `multi-${stamp}@x.test`, name: 'Multi', role: 'admin', password_hash: await bcrypt.hash('pass-pass', 4) },
    });
    adminId = admin.id;
    adminToken = app.jwt.sign({ sub: adminId, email: admin.email, role: 'admin', brokerId, tenantId: tenantA });
  });

  afterAll(async () => {
    await prisma.brokerAdmin.deleteMany({ where: { broker_id: brokerId } }).catch(() => {});
    await prisma.tenant.delete({ where: { id: tenantA } }).catch(() => {});
    await prisma.tenant.delete({ where: { id: tenantB } }).catch(() => {});
    await prisma.tenant.delete({ where: { id: otherBrokerTenant } }).catch(() => {});
    await prisma.broker.deleteMany({ where: { slug: { in: [`multi-${stamp}`, `other-${stamp}`] } } }).catch(() => {});
    await app.close();
  });

  it('returns every brand of the authenticated broker', async () => {
    const res = await call('/api/v1/admin/brands', { token: adminToken });
    expect(res.statusCode).toBe(200);
    const list = res.json().data as Array<{ id: string; name: string; execution_mode: string }>;
    const ids = list.map((b) => b.id).sort();
    expect(ids).toEqual([tenantA, tenantB].sort());
    const a = list.find((b) => b.id === tenantA)!;
    expect(a.name).toBe('Brand A');
    expect(a.execution_mode).toBe('B_BOOK');
  });

  it('does not leak brands from other brokers', async () => {
    const res = await call('/api/v1/admin/brands', { token: adminToken });
    const list = res.json().data as Array<{ id: string }>;
    expect(list.some((b) => b.id === otherBrokerTenant)).toBe(false);
  });

  it('401 without a token', async () => {
    const res = await call('/api/v1/admin/brands');
    expect(res.statusCode).toBe(401);
  });

  it('works when the request is scoped to brand B — still lists both', async () => {
    const res = await call('/api/v1/admin/brands', { token: adminToken, tenantId: tenantB });
    expect(res.statusCode).toBe(200);
    const list = res.json().data as Array<{ id: string }>;
    expect(list.map((b) => b.id).sort()).toEqual([tenantA, tenantB].sort());
  });
});
