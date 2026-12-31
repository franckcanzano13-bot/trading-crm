import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import Fastify, { FastifyInstance } from 'fastify';
import jwt from '@fastify/jwt';
import rateLimit from '@fastify/rate-limit';
import bcrypt from 'bcrypt';
import { prisma } from '../src/shared/database/prisma';
import { BCRYPT_SALT_ROUNDS } from '@tradexlabel/shared';

/**
 * PR D.2 (31 Dec 2026) — trader-side sub-account endpoints.
 * Covers list, promote-default (REAL/ISOLATED only, not DEMO or archived),
 * cross-user refusal, and the one-default invariant.
 */
describe('Trader sub-accounts', () => {
  let app: FastifyInstance;
  let brokerId: string;
  let tenantId: string;
  let userId: string;
  let traderToken: string;
  let defaultAccountId: string;
  let secondReal: string;
  let demoAccount: string;
  const stamp = Date.now();
  const createdAccountIds: string[] = [];

  beforeAll(async () => {
    process.env.NODE_ENV = 'test';
    app = Fastify({ logger: false });
    await app.register(jwt, { secret: 'test-trader-sub' });
    await app.register(rateLimit, { max: 1_000_000, timeWindow: '1 hour' });
    await app.register((await import('../src/modules/accounts/trader-accounts')).traderAccountsRoutes);

    const broker = await prisma.broker.create({
      data: {
        name: 'Trader Sub Broker',
        slug: `tsub-${stamp}`,
        admin_domain: `admin-tsub-${stamp}.test.local`,
        admin_ip_allowlist: '',
      },
    });
    brokerId = broker.id;

    const tenant = await prisma.tenant.create({
      data: {
        name: 'Trader Sub Tenant',
        slug: `tsub-t-${stamp}`,
        domain: `tsub-${stamp}.test.local`,
        broker_id: brokerId,
        execution_mode: 'B_BOOK',
        config: '{}',
      },
    });
    tenantId = tenant.id;

    const user = await prisma.user.create({
      data: {
        tenant_id: tenantId,
        email: `trader-tsub-${stamp}@test.local`,
        password_hash: await bcrypt.hash('x', BCRYPT_SALT_ROUNDS),
        name: 'Trader',
        status: 'ACTIVE',
        email_verified_at: new Date(),
      },
    });
    userId = user.id;
    traderToken = app.jwt.sign({ sub: userId, email: user.email, role: 'trader', tenantId });

    const def = await prisma.account.create({
      data: {
        tenant_id: tenantId, user_id: userId, currency: 'USD',
        balance: 100_000n, equity: 100_000n, margin_used: 0n,
        name: 'Principal', kind: 'REAL', is_default: true, is_archived: false,
      },
    });
    defaultAccountId = def.id;
    createdAccountIds.push(defaultAccountId);

    const second = await prisma.account.create({
      data: {
        tenant_id: tenantId, user_id: userId, currency: 'USD',
        balance: 50_000n, equity: 50_000n, margin_used: 0n,
        name: 'Scalp', kind: 'REAL', is_default: false, is_archived: false,
      },
    });
    secondReal = second.id;
    createdAccountIds.push(secondReal);

    const demo = await prisma.account.create({
      data: {
        tenant_id: tenantId, user_id: userId, currency: 'USD',
        balance: 1_000_000n, equity: 1_000_000n, margin_used: 0n,
        name: 'Demo', kind: 'DEMO', is_default: false, is_archived: false,
      },
    });
    demoAccount = demo.id;
    createdAccountIds.push(demoAccount);
  });

  afterAll(async () => {
    await prisma.auditLog.deleteMany({ where: { target: { startsWith: 'account:' } } }).catch(() => {});
    for (const id of createdAccountIds) {
      await prisma.account.delete({ where: { id } }).catch(() => {});
    }
    await prisma.user.delete({ where: { id: userId } }).catch(() => {});
    await prisma.tenant.delete({ where: { id: tenantId } }).catch(() => {});
    await prisma.broker.delete({ where: { id: brokerId } }).catch(() => {});
    await app.close();
  });

  const headers = () => ({ authorization: `Bearer ${traderToken}`, 'x-tenant-id': tenantId });

  it('lists the trader own non-archived accounts default-first', async () => {
    const r = await app.inject({ method: 'GET', url: '/api/v1/accounts', headers: headers() });
    expect(r.statusCode).toBe(200);
    const body = r.json() as { data: Array<{ id: string; kind: string; is_default: boolean }> };
    expect(body.data).toHaveLength(3);
    expect(body.data[0].is_default).toBe(true);
    expect(body.data[0].id).toBe(defaultAccountId);
  });

  it('promotes a different REAL account as default, demotes the previous atomically', async () => {
    const r = await app.inject({ method: 'POST', url: `/api/v1/accounts/${secondReal}/select`, headers: headers() });
    expect(r.statusCode).toBe(200);
    expect((r.json() as { data: { is_default: boolean } }).data.is_default).toBe(true);

    const defaults = await prisma.account.count({
      where: { tenant_id: tenantId, user_id: userId, is_default: true, is_archived: false },
    });
    expect(defaults).toBe(1);

    // flip back so later tests keep their layout
    await app.inject({ method: 'POST', url: `/api/v1/accounts/${defaultAccountId}/select`, headers: headers() });
  });

  it('refuses to promote a DEMO account as default', async () => {
    const r = await app.inject({ method: 'POST', url: `/api/v1/accounts/${demoAccount}/select`, headers: headers() });
    expect(r.statusCode).toBe(400);
    expect(r.json()).toMatchObject({ code: 'CANNOT_DEFAULT_NON_REAL' });
  });

  it('refuses to promote another user account', async () => {
    const other = await prisma.user.create({
      data: {
        tenant_id: tenantId, email: `trader-other-${stamp}@test.local`,
        password_hash: await bcrypt.hash('x', BCRYPT_SALT_ROUNDS),
        name: 'Other', status: 'ACTIVE',
      },
    });
    const otherAccount = await prisma.account.create({
      data: {
        tenant_id: tenantId, user_id: other.id, currency: 'USD',
        balance: 1n, equity: 1n, margin_used: 0n,
        name: 'Alien', kind: 'REAL', is_default: true, is_archived: false,
      },
    });
    try {
      const r = await app.inject({ method: 'POST', url: `/api/v1/accounts/${otherAccount.id}/select`, headers: headers() });
      expect(r.statusCode).toBe(404);
    } finally {
      await prisma.account.delete({ where: { id: otherAccount.id } }).catch(() => {});
      await prisma.user.delete({ where: { id: other.id } }).catch(() => {});
    }
  });

  it('is idempotent when the chosen account is already default', async () => {
    const r = await app.inject({ method: 'POST', url: `/api/v1/accounts/${defaultAccountId}/select`, headers: headers() });
    expect(r.statusCode).toBe(200);
    expect((r.json() as { data: { is_default: boolean } }).data.is_default).toBe(true);
    const defaults = await prisma.account.count({
      where: { tenant_id: tenantId, user_id: userId, is_default: true, is_archived: false },
    });
    expect(defaults).toBe(1);
  });
});
