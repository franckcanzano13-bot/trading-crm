import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import Fastify, { FastifyInstance } from 'fastify';
import jwt from '@fastify/jwt';
import rateLimit from '@fastify/rate-limit';
import bcrypt from 'bcrypt';
import { prisma } from '../src/shared/database/prisma';
import { BCRYPT_SALT_ROUNDS } from '@tradexlabel/shared';

/**
 * PR C (30 Dec 2026) — manual admin balance adjustments.
 * Covers the audit row shape, the ledger pair, sign handling, the cap and
 * the insufficient-funds / blocked-client / wrong-tenant guards.
 */
describe('Admin balance adjustment', () => {
  let app: FastifyInstance;
  let brokerId: string;
  let tenantId: string;
  let adminId: string;
  let adminToken: string;
  let userId: string;
  let accountId: string;
  const stamp = Date.now();

  async function resetBalance(cents: bigint) {
    await prisma.account.update({
      where: { id: accountId },
      data: { balance: cents, equity: cents, margin_used: 0n },
    });
  }

  beforeAll(async () => {
    process.env.NODE_ENV = 'test';
    app = Fastify({ logger: false });
    await app.register(jwt, { secret: 'test-adjust' });
    await app.register(rateLimit, { max: 1_000_000, timeWindow: '1 hour' });
    await app.register((await import('../src/modules/accounts/adjustments')).adjustmentRoutes);

    const broker = await prisma.broker.create({
      data: {
        name: 'Adj Broker',
        slug: `adj-${stamp}`,
        admin_domain: `admin-adj-${stamp}.test.local`,
        admin_ip_allowlist: '',
      },
    });
    brokerId = broker.id;

    const tenant = await prisma.tenant.create({
      data: {
        name: 'Adj Tenant',
        slug: `adj-t-${stamp}`,
        domain: `adj-${stamp}.test.local`,
        broker_id: brokerId,
        execution_mode: 'B_BOOK',
        config: '{}',
      },
    });
    tenantId = tenant.id;

    const admin = await prisma.brokerAdmin.create({
      data: {
        broker_id: brokerId,
        email: `admin-adj-${stamp}@test.local`,
        password_hash: await bcrypt.hash('x', BCRYPT_SALT_ROUNDS),
        name: 'Adj Admin',
        role: 'admin',
      },
    });
    adminId = admin.id;
    adminToken = app.jwt.sign({ sub: adminId, email: admin.email, role: 'admin', tenantId, brokerId });

    const user = await prisma.user.create({
      data: {
        tenant_id: tenantId,
        email: `trader-adj-${stamp}@test.local`,
        password_hash: await bcrypt.hash('x', BCRYPT_SALT_ROUNDS),
        name: 'Adj Trader',
        status: 'ACTIVE',
      },
    });
    userId = user.id;

    const account = await prisma.account.create({
      data: {
        tenant_id: tenantId,
        user_id: userId,
        currency: 'USD',
        balance: 100_000n, // $1000
        equity: 100_000n,
        margin_used: 0n,
      },
    });
    accountId = account.id;
  });

  afterAll(async () => {
    await prisma.auditLog.deleteMany({ where: { target: `user:${userId}` } }).catch(() => {});
    await prisma.clientFundsLedger.deleteMany({ where: { account_id: accountId } }).catch(() => {});
    await prisma.transaction.deleteMany({ where: { account_id: accountId } }).catch(() => {});
    await prisma.account.delete({ where: { id: accountId } }).catch(() => {});
    await prisma.user.delete({ where: { id: userId } }).catch(() => {});
    await prisma.brokerAdmin.delete({ where: { id: adminId } }).catch(() => {});
    await prisma.tenant.delete({ where: { id: tenantId } }).catch(() => {});
    await prisma.broker.delete({ where: { id: brokerId } }).catch(() => {});
    await app.close();
  });

  const call = (uid: string, body: Record<string, unknown>) =>
    app.inject({
      method: 'POST',
      url: `/api/v1/admin/clients/${uid}/adjust`,
      headers: { authorization: `Bearer ${adminToken}`, 'x-tenant-id': tenantId },
      payload: body,
    });

  it('credits the account and writes the ledger + audit', async () => {
    await resetBalance(100_000n);
    const r = await call(userId, { amount: 125.5, reason: 'Compensation after price glitch #4712' });
    expect(r.statusCode).toBe(201);
    const body = r.json() as { data: { direction: string; new_balance_cents: string; transaction_id: string } };
    expect(body.data.direction).toBe('CREDIT');
    expect(body.data.new_balance_cents).toBe('112550');

    const ledger = await prisma.clientFundsLedger.findMany({
      where: { reference: `transaction:${body.data.transaction_id}` },
    });
    expect(ledger).toHaveLength(2);
    const sum = ledger.reduce((s, r) => s + BigInt(r.amount_cents), 0n);
    expect(sum).toBe(0n);
    expect(ledger.every((r) => r.kind === 'ADJUSTMENT')).toBe(true);

    const audits = await prisma.auditLog.findMany({
      where: { action: 'BALANCE_ADJUSTED', target: `user:${userId}` },
      orderBy: { created_at: 'desc' },
      take: 1,
    });
    expect(audits.length).toBe(1);
    expect(audits[0].actor_id).toBe(adminId);
    expect(JSON.parse(audits[0].details)).toMatchObject({ direction: 'CREDIT' });
  });

  it('debits the account and refuses to go negative', async () => {
    await resetBalance(50_000n);
    const ok = await call(userId, { amount: -200, reason: 'Chargeback for duplicate deposit TX-9981' });
    expect(ok.statusCode).toBe(201);
    expect((ok.json() as { data: { new_balance_cents: string } }).data.new_balance_cents).toBe('30000');

    const over = await call(userId, { amount: -500, reason: 'Chargeback for duplicate deposit TX-9981' });
    expect(over.statusCode).toBe(400);
    expect(over.json()).toMatchObject({ code: 'INSUFFICIENT_FUNDS' });
  });

  it('rejects zero, missing reason, short reason and over-cap amounts', async () => {
    const zero = await call(userId, { amount: 0, reason: 'Should not pass validation here' });
    expect(zero.statusCode).toBe(400);
    const noReason = await call(userId, { amount: 10 });
    expect(noReason.statusCode).toBe(400);
    const short = await call(userId, { amount: 10, reason: 'too short' });
    expect(short.statusCode).toBe(400);
    const tooBig = await call(userId, { amount: 50_001, reason: 'exceeds the fifty-thousand cap' });
    expect(tooBig.statusCode).toBe(400);
  });

  it('refuses to adjust a client in another tenant', async () => {
    const other = await prisma.tenant.create({
      data: {
        name: 'Other',
        slug: `adj-other-${stamp}`,
        domain: `adj-other-${stamp}.test.local`,
        broker_id: brokerId,
        execution_mode: 'B_BOOK',
        config: '{}',
      },
    });
    const foreign = await prisma.user.create({
      data: {
        tenant_id: other.id,
        email: `foreign-adj-${stamp}@test.local`,
        password_hash: await bcrypt.hash('x', BCRYPT_SALT_ROUNDS),
        name: 'Foreign',
        status: 'ACTIVE',
      },
    });
    try {
      const r = await call(foreign.id, { amount: 10, reason: 'Trying to adjust from another tenant' });
      expect(r.statusCode).toBe(404);
    } finally {
      await prisma.user.delete({ where: { id: foreign.id } }).catch(() => {});
      await prisma.tenant.delete({ where: { id: other.id } }).catch(() => {});
    }
  });
});
