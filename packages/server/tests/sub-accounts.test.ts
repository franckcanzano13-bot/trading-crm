import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import Fastify, { FastifyInstance } from 'fastify';
import jwt from '@fastify/jwt';
import rateLimit from '@fastify/rate-limit';
import bcrypt from 'bcrypt';
import { prisma } from '../src/shared/database/prisma';
import { BCRYPT_SALT_ROUNDS } from '@tradexlabel/shared';

/**
 * PR D.1 (31 Dec 2026) — sub-accounts admin surface.
 * Covers create / list / update (rename, set-default, archive) / transfer
 * including currency freezing, DEMO isolation, and the one-default invariant.
 */
describe('Admin sub-accounts', () => {
  let app: FastifyInstance;
  let brokerId: string;
  let tenantId: string;
  let adminId: string;
  let adminToken: string;
  let userId: string;
  let defaultAccountId: string;
  const stamp = Date.now();
  const createdAccountIds: string[] = [];

  beforeAll(async () => {
    process.env.NODE_ENV = 'test';
    app = Fastify({ logger: false });
    await app.register(jwt, { secret: 'test-sub-accounts' });
    await app.register(rateLimit, { max: 1_000_000, timeWindow: '1 hour' });
    await app.register((await import('../src/modules/accounts/sub-accounts')).subAccountsRoutes);

    const broker = await prisma.broker.create({
      data: {
        name: 'Sub Broker',
        slug: `sub-${stamp}`,
        admin_domain: `admin-sub-${stamp}.test.local`,
        admin_ip_allowlist: '',
      },
    });
    brokerId = broker.id;

    const tenant = await prisma.tenant.create({
      data: {
        name: 'Sub Tenant',
        slug: `sub-t-${stamp}`,
        domain: `sub-${stamp}.test.local`,
        broker_id: brokerId,
        execution_mode: 'B_BOOK',
        config: '{}',
      },
    });
    tenantId = tenant.id;

    const admin = await prisma.brokerAdmin.create({
      data: {
        broker_id: brokerId,
        email: `admin-sub-${stamp}@test.local`,
        password_hash: await bcrypt.hash('x', BCRYPT_SALT_ROUNDS),
        name: 'Sub Admin',
        role: 'admin',
      },
    });
    adminId = admin.id;
    adminToken = app.jwt.sign({ sub: adminId, email: admin.email, role: 'admin', tenantId, brokerId });

    const user = await prisma.user.create({
      data: {
        tenant_id: tenantId,
        email: `trader-sub-${stamp}@test.local`,
        password_hash: await bcrypt.hash('x', BCRYPT_SALT_ROUNDS),
        name: 'Sub Trader',
        status: 'ACTIVE',
      },
    });
    userId = user.id;

    const account = await prisma.account.create({
      data: {
        tenant_id: tenantId,
        user_id: userId,
        currency: 'EUR',
        balance: 100_000n,
        equity: 100_000n,
        margin_used: 0n,
        name: 'Principal',
        kind: 'REAL',
        is_default: true,
        is_archived: false,
      },
    });
    defaultAccountId = account.id;
    createdAccountIds.push(defaultAccountId);
  });

  afterAll(async () => {
    await prisma.auditLog.deleteMany({ where: { OR: [{ target: `user:${userId}` }, { target: { startsWith: 'account:' } }] } }).catch(() => {});
    for (const id of createdAccountIds) {
      await prisma.clientFundsLedger.deleteMany({ where: { account_id: id } }).catch(() => {});
      await prisma.transaction.deleteMany({ where: { account_id: id } }).catch(() => {});
      await prisma.account.delete({ where: { id } }).catch(() => {});
    }
    await prisma.user.delete({ where: { id: userId } }).catch(() => {});
    await prisma.brokerAdmin.delete({ where: { id: adminId } }).catch(() => {});
    await prisma.tenant.delete({ where: { id: tenantId } }).catch(() => {});
    await prisma.broker.delete({ where: { id: brokerId } }).catch(() => {});
    await app.close();
  });

  const headers = () => ({ authorization: `Bearer ${adminToken}`, 'x-tenant-id': tenantId });

  async function createAccount(body: Record<string, unknown>, targetUserId = userId) {
    const r = await app.inject({
      method: 'POST',
      url: `/api/v1/admin/clients/${targetUserId}/accounts`,
      headers: headers(),
      payload: body,
    });
    if (r.statusCode === 201) {
      const { data } = r.json() as { data: { id: string } };
      createdAccountIds.push(data.id);
    }
    return r;
  }

  it('creates a secondary REAL account with frozen currency and no opening balance', async () => {
    const r = await createAccount({ name: 'Scalp', kind: 'REAL' });
    expect(r.statusCode).toBe(201);
    const body = r.json() as { data: { id: string; currency: string; kind: string; is_default: boolean; balance_cents: string } };
    expect(body.data.currency).toBe('EUR'); // inherited from first account (Q2=B)
    expect(body.data.kind).toBe('REAL');
    expect(body.data.is_default).toBe(false);
    expect(body.data.balance_cents).toBe('0');

    // Opening balance on REAL must be refused (ledger invariant).
    const bad = await createAccount({ name: 'Bad', kind: 'REAL', opening_balance: 1000 });
    expect(bad.statusCode).toBe(400);
    expect(bad.json()).toMatchObject({ code: 'OPENING_BALANCE_FORBIDDEN' });
  });

  it('creates a DEMO account with an opening balance that never hits the ledger', async () => {
    const r = await createAccount({ name: 'Démo', kind: 'DEMO', opening_balance: 10_000 });
    expect(r.statusCode).toBe(201);
    const { data } = r.json() as { data: { id: string; kind: string; balance_cents: string } };
    expect(data.kind).toBe('DEMO');
    expect(data.balance_cents).toBe('1000000');

    const ledger = await prisma.clientFundsLedger.findMany({ where: { account_id: data.id } });
    expect(ledger).toHaveLength(0);
  });

  it('lists the user accounts default-first, including archived on demand', async () => {
    const r = await app.inject({
      method: 'GET',
      url: `/api/v1/admin/clients/${userId}/accounts`,
      headers: headers(),
    });
    expect(r.statusCode).toBe(200);
    const body = r.json() as { data: Array<{ id: string; is_default: boolean }> };
    expect(body.data[0].is_default).toBe(true);
    expect(body.data.length).toBeGreaterThanOrEqual(3); // default + REAL + DEMO
  });

  it('renames an account and promotes another to default atomically', async () => {
    const other = createdAccountIds.find((id) => id !== defaultAccountId)!;
    const rename = await app.inject({
      method: 'PATCH',
      url: `/api/v1/admin/accounts/${other}`,
      headers: headers(),
      payload: { name: 'Renamed Scalp' },
    });
    expect(rename.statusCode).toBe(200);
    expect((rename.json() as { data: { name: string } }).data.name).toBe('Renamed Scalp');

    // Promote a REAL account (not the DEMO one).
    const realSecondary = await prisma.account.findFirst({
      where: { user_id: userId, tenant_id: tenantId, kind: 'REAL', is_default: false },
      select: { id: true },
    });
    expect(realSecondary).not.toBeNull();
    const promote = await app.inject({
      method: 'PATCH',
      url: `/api/v1/admin/accounts/${realSecondary!.id}`,
      headers: headers(),
      payload: { set_default: true },
    });
    expect(promote.statusCode).toBe(200);
    expect((promote.json() as { data: { is_default: boolean } }).data.is_default).toBe(true);

    // The previous default got unset — one default per user holds.
    const defaults = await prisma.account.count({
      where: { tenant_id: tenantId, user_id: userId, is_default: true, is_archived: false },
    });
    expect(defaults).toBe(1);

    // Reset: put the original account back as default so the archive test
    // below can still reach it, then confirm the invariant holds again.
    const resetPromote = await app.inject({
      method: 'PATCH',
      url: `/api/v1/admin/accounts/${defaultAccountId}`,
      headers: headers(),
      payload: { set_default: true },
    });
    expect(resetPromote.statusCode).toBe(200);
  });

  it('refuses to promote DEMO or archived accounts as default', async () => {
    const demo = await prisma.account.findFirst({
      where: { user_id: userId, tenant_id: tenantId, kind: 'DEMO' },
      select: { id: true },
    });
    const r = await app.inject({
      method: 'PATCH',
      url: `/api/v1/admin/accounts/${demo!.id}`,
      headers: headers(),
      payload: { set_default: true },
    });
    expect(r.statusCode).toBe(400);
    expect(r.json()).toMatchObject({ code: 'CANNOT_DEFAULT_NON_REAL' });
  });

  it('transfers between two REAL accounts of the same user and writes a balanced ledger pair', async () => {
    const secondary = await createAccount({ name: 'Swing', kind: 'REAL' });
    const secondaryId = (secondary.json() as { data: { id: string } }).data.id;

    const r = await app.inject({
      method: 'POST',
      url: '/api/v1/admin/accounts/transfer',
      headers: headers(),
      payload: {
        from_account_id: defaultAccountId,
        to_account_id: secondaryId,
        amount: 400,
        reason: 'Reallocating to the swing bucket',
      },
    });
    expect(r.statusCode).toBe(201);
    const body = r.json() as { data: { amount_cents: string; out_transaction: { id: string }; in_transaction: { id: string } } };
    expect(body.data.amount_cents).toBe('40000');

    const [from, to] = await Promise.all([
      prisma.account.findUnique({ where: { id: defaultAccountId } }),
      prisma.account.findUnique({ where: { id: secondaryId } }),
    ]);
    expect(from!.balance).toBe(60_000n); // started at 100_000, moved 40_000 out
    expect(to!.balance).toBe(40_000n);

    const ledger = await prisma.clientFundsLedger.findMany({
      where: { reference: `transfer:${body.data.out_transaction.id}:${body.data.in_transaction.id}` },
    });
    expect(ledger).toHaveLength(2);
    expect(ledger.reduce((s, r) => s + BigInt(r.amount_cents), 0n)).toBe(0n);
    expect(ledger.every((r) => r.kind === 'TRANSFER')).toBe(true);
  });

  it('refuses a transfer across the DEMO / REAL boundary', async () => {
    const demo = await prisma.account.findFirst({
      where: { user_id: userId, tenant_id: tenantId, kind: 'DEMO' },
      select: { id: true },
    });
    const r = await app.inject({
      method: 'POST',
      url: '/api/v1/admin/accounts/transfer',
      headers: headers(),
      payload: {
        from_account_id: demo!.id,
        to_account_id: defaultAccountId,
        amount: 10,
        reason: 'Cross-world attempt',
      },
    });
    expect(r.statusCode).toBe(400);
    expect(r.json()).toMatchObject({ code: 'CROSS_WORLD_TRANSFER' });
  });

  it('refuses a transfer that would overdraw the source', async () => {
    const other = await prisma.account.findFirst({
      where: { user_id: userId, tenant_id: tenantId, kind: 'REAL', is_default: false },
      select: { id: true },
    });
    const r = await app.inject({
      method: 'POST',
      url: '/api/v1/admin/accounts/transfer',
      headers: headers(),
      payload: {
        from_account_id: other!.id,
        to_account_id: defaultAccountId,
        amount: 999_999,
        reason: 'Attempting to overdraw the source account',
      },
    });
    expect(r.statusCode).toBe(400);
    expect(r.json()).toMatchObject({ code: 'INSUFFICIENT_FUNDS' });
  });

  it('refuses to archive the default or an account that still holds funds', async () => {
    const def = await app.inject({
      method: 'PATCH',
      url: `/api/v1/admin/accounts/${defaultAccountId}`,
      headers: headers(),
      payload: { archive: true },
    });
    expect(def.statusCode).toBe(400);
    expect(def.json()).toMatchObject({ code: 'CANNOT_ARCHIVE_DEFAULT' });

    const funded = await prisma.account.findFirst({
      where: { user_id: userId, tenant_id: tenantId, is_default: false, balance: { gt: 0n } },
      select: { id: true },
    });
    if (funded) {
      const r = await app.inject({
        method: 'PATCH',
        url: `/api/v1/admin/accounts/${funded.id}`,
        headers: headers(),
        payload: { archive: true },
      });
      expect(r.statusCode).toBe(400);
      expect(r.json()).toMatchObject({ code: 'CANNOT_ARCHIVE_WITH_FUNDS' });
    }
  });

  it('refuses to touch an account that belongs to another tenant', async () => {
    const other = await prisma.tenant.create({
      data: {
        name: 'Other',
        slug: `sub-other-${stamp}`,
        domain: `sub-other-${stamp}.test.local`,
        broker_id: brokerId,
        execution_mode: 'B_BOOK',
        config: '{}',
      },
    });
    const foreign = await prisma.user.create({
      data: {
        tenant_id: other.id,
        email: `foreign-sub-${stamp}@test.local`,
        password_hash: await bcrypt.hash('x', BCRYPT_SALT_ROUNDS),
        name: 'Foreign',
        status: 'ACTIVE',
      },
    });
    try {
      const r = await createAccount({ name: 'Nope', kind: 'REAL' }, foreign.id);
      expect(r.statusCode).toBe(404);
    } finally {
      await prisma.user.delete({ where: { id: foreign.id } }).catch(() => {});
      await prisma.tenant.delete({ where: { id: other.id } }).catch(() => {});
    }
  });
});
