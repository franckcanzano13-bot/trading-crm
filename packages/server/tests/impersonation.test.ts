import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import Fastify, { FastifyInstance } from 'fastify';
import jwt from '@fastify/jwt';
import bcrypt from 'bcrypt';
import { prisma } from '../src/shared/database/prisma';
import { BCRYPT_SALT_ROUNDS } from '@tradexlabel/shared';

/**
 * PR B (30 Dec 2026) — impersonation handshake response shape.
 *
 * The endpoint itself (POST /api/v1/admin/clients/:userId/impersonate) already
 * existed. This PR adds `tenant_id`, `tenant_domain`, `execution_mode` and
 * `impersonator_email` to the response so the CRM can open the handshake on
 * the trader host and the trader UI can display a visible support banner.
 */
describe('Impersonation handshake', () => {
  let app: FastifyInstance;
  let brokerId: string;
  let tenantId: string;
  let adminId: string;
  let adminToken: string;
  let traderId: string;
  const stamp = Date.now();
  const adminEmail = `admin-imp-${stamp}@test.local`;
  const traderEmail = `trader-imp-${stamp}@test.local`;
  const tenantDomain = `imp-${stamp}.test.local`;

  beforeAll(async () => {
    process.env.NODE_ENV = 'test';
    app = Fastify({ logger: false });
    await app.register(jwt, { secret: 'test-impersonation' });
    await app.register((await import('../src/modules/users/impersonation')).impersonationRoutes);

    const broker = await prisma.broker.create({
      data: {
        name: 'Imp Broker',
        slug: `imp-${stamp}`,
        admin_domain: `admin-imp-${stamp}.test.local`,
        admin_ip_allowlist: '',
      },
    });
    brokerId = broker.id;

    const tenant = await prisma.tenant.create({
      data: {
        name: 'Imp Tenant',
        slug: `imp-t-${stamp}`,
        domain: tenantDomain,
        broker_id: brokerId,
        execution_mode: 'B_BOOK',
        config: '{}',
      },
    });
    tenantId = tenant.id;

    const admin = await prisma.brokerAdmin.create({
      data: {
        broker_id: brokerId,
        email: adminEmail,
        password_hash: await bcrypt.hash('placeholder', BCRYPT_SALT_ROUNDS),
        name: 'Imp Admin',
        role: 'admin',
      },
    });
    adminId = admin.id;
    adminToken = app.jwt.sign({ sub: adminId, email: adminEmail, role: 'admin', tenantId, brokerId });

    const trader = await prisma.user.create({
      data: {
        tenant_id: tenantId,
        email: traderEmail,
        password_hash: await bcrypt.hash('placeholder', BCRYPT_SALT_ROUNDS),
        name: 'Imp Trader',
        status: 'ACTIVE',
      },
    });
    traderId = trader.id;
  });

  afterAll(async () => {
    await prisma.auditLog.deleteMany({ where: { target: `user:${traderId}` } }).catch(() => {});
    await prisma.user.delete({ where: { id: traderId } }).catch(() => {});
    await prisma.brokerAdmin.delete({ where: { id: adminId } }).catch(() => {});
    await prisma.tenant.delete({ where: { id: tenantId } }).catch(() => {});
    await prisma.broker.delete({ where: { id: brokerId } }).catch(() => {});
    await app.close();
  });

  const impersonate = (userId: string) =>
    app.inject({
      method: 'POST',
      url: `/api/v1/admin/clients/${userId}/impersonate`,
      headers: { authorization: `Bearer ${adminToken}`, 'x-tenant-id': tenantId },
      payload: {},
    });

  it('returns a token and the full handshake context', async () => {
    const r = await impersonate(traderId);
    expect(r.statusCode).toBe(200);
    const body = r.json() as { data: Record<string, unknown> };
    expect(body.data.token).toEqual(expect.any(String));
    expect(body.data.tenant_id).toBe(tenantId);
    expect(body.data.tenant_domain).toBe(tenantDomain);
    expect(body.data.execution_mode).toBe('B_BOOK');
    expect(body.data.impersonator_email).toBe(adminEmail);
    expect(body.data.user).toMatchObject({ id: traderId, email: traderEmail });
  });

  it('writes an audit row naming the admin and the client', async () => {
    await impersonate(traderId);
    const rows = await prisma.auditLog.findMany({
      where: { target: `user:${traderId}`, action: 'CLIENT_IMPERSONATED' },
      orderBy: { created_at: 'desc' },
      take: 1,
    });
    expect(rows.length).toBe(1);
    expect(rows[0].actor_id).toBe(adminId);
    expect(rows[0].tenant_id).toBe(tenantId);
  });

  it('returns 404 for a client in another tenant', async () => {
    const other = await prisma.tenant.create({
      data: {
        name: 'Other',
        slug: `other-imp-${stamp}`,
        domain: `other-imp-${stamp}.test.local`,
        broker_id: brokerId,
        execution_mode: 'B_BOOK',
        config: '{}',
      },
    });
    const foreignTrader = await prisma.user.create({
      data: {
        tenant_id: other.id,
        email: `foreign-${stamp}@test.local`,
        password_hash: await bcrypt.hash('placeholder', BCRYPT_SALT_ROUNDS),
        name: 'Foreign',
        status: 'ACTIVE',
      },
    });
    try {
      const r = await impersonate(foreignTrader.id);
      expect(r.statusCode).toBe(404);
    } finally {
      await prisma.user.delete({ where: { id: foreignTrader.id } }).catch(() => {});
      await prisma.tenant.delete({ where: { id: other.id } }).catch(() => {});
    }
  });

  it('refuses to impersonate a blocked client', async () => {
    const blocked = await prisma.user.create({
      data: {
        tenant_id: tenantId,
        email: `blocked-${stamp}@test.local`,
        password_hash: await bcrypt.hash('placeholder', BCRYPT_SALT_ROUNDS),
        name: 'Blocked',
        status: 'BLOCKED',
      },
    });
    try {
      const r = await impersonate(blocked.id);
      expect(r.statusCode).toBe(403);
      expect(r.json()).toMatchObject({ code: 'ACCOUNT_BLOCKED' });
    } finally {
      await prisma.user.delete({ where: { id: blocked.id } }).catch(() => {});
    }
  });
});
