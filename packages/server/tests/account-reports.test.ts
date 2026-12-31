import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import Fastify, { FastifyInstance } from 'fastify';
import jwt from '@fastify/jwt';
import rateLimit from '@fastify/rate-limit';
import bcrypt from 'bcrypt';
import { prisma } from '../src/shared/database/prisma';
import { BCRYPT_SALT_ROUNDS } from '@tradexlabel/shared';
import { getAccountSegregationBreakdown } from '../src/shared/segregation';

/**
 * PR D.4 — per-account reports.
 *   - GET /api/v1/admin/reports/segregation?by_account=true returns the
 *     per-account breakdown, with DEMO rows flagged expected_drift.
 *   - GET /api/v1/admin/clients/:userId/account-reports returns per-account
 *     7d/30d aggregates (closed trades only, open trades excluded).
 */
describe('Per-account reports (D.4)', () => {
  let app: FastifyInstance;
  let brokerId: string;
  let tenantId: string;
  let adminId: string;
  let adminToken: string;
  let userId: string;
  let realAccountId: string;
  let demoAccountId: string;
  let instrumentId: string;
  const stamp = Date.now();
  const createdTradeIds: string[] = [];

  beforeAll(async () => {
    process.env.NODE_ENV = 'test';
    app = Fastify({ logger: false });
    await app.register(jwt, { secret: 'test-account-reports' });
    await app.register(rateLimit, { max: 1_000_000, timeWindow: '1 hour' });
    await app.register((await import('../src/modules/reports/routes')).reportsRoutes);
    await app.register((await import('../src/modules/accounts/sub-accounts')).subAccountsRoutes);

    const broker = await prisma.broker.create({
      data: {
        name: 'Reports Broker',
        slug: `rep-${stamp}`,
        admin_domain: `admin-rep-${stamp}.test.local`,
        admin_ip_allowlist: '',
      },
    });
    brokerId = broker.id;

    const tenant = await prisma.tenant.create({
      data: {
        name: 'Reports Tenant',
        slug: `rep-t-${stamp}`,
        domain: `rep-${stamp}.test.local`,
        broker_id: brokerId,
        execution_mode: 'B_BOOK',
        config: '{}',
      },
    });
    tenantId = tenant.id;

    const admin = await prisma.brokerAdmin.create({
      data: {
        broker_id: brokerId,
        email: `admin-rep-${stamp}@test.local`,
        password_hash: await bcrypt.hash('x', BCRYPT_SALT_ROUNDS),
        name: 'Rep Admin',
        role: 'admin',
      },
    });
    adminId = admin.id;
    adminToken = app.jwt.sign({ sub: adminId, email: admin.email, role: 'admin', tenantId, brokerId });

    const user = await prisma.user.create({
      data: {
        tenant_id: tenantId,
        email: `trader-rep-${stamp}@test.local`,
        password_hash: await bcrypt.hash('x', BCRYPT_SALT_ROUNDS),
        name: 'Rep Trader',
        status: 'ACTIVE',
      },
    });
    userId = user.id;

    const real = await prisma.account.create({
      data: {
        tenant_id: tenantId, user_id: userId, currency: 'USD',
        balance: 500_000n, equity: 500_000n, margin_used: 0n,
        name: 'Principal', kind: 'REAL', is_default: true, is_archived: false,
      },
    });
    realAccountId = real.id;
    const demo = await prisma.account.create({
      data: {
        tenant_id: tenantId, user_id: userId, currency: 'USD',
        balance: 1_000_000n, equity: 1_000_000n, margin_used: 0n,
        name: 'Démo', kind: 'DEMO', is_default: false, is_archived: false,
      },
    });
    demoAccountId = demo.id;

    // Seed ledger entry for the REAL account so it has a non-zero
    // ledger balance. DEMO deliberately has no ledger row (Q5=B).
    await prisma.clientFundsLedger.create({
      data: {
        tenant_id: tenantId, account_id: realAccountId,
        pool: 'CLIENT_TRUST', amount_cents: 500_000n,
        kind: 'DEPOSIT', reference: `seed:${stamp}`, description: 'seed',
      },
    });

    const instrument = await prisma.instrument.create({
      data: {
        tenant_id: tenantId, symbol: `TESTUSD-${stamp}`, display_name: 'Test',
        type: 'forex', pip_size: 0.0001, lot_size: 100_000, base_spread: 0, spread_markup: 0,
      },
    });
    instrumentId = instrument.id;

    const now = new Date();
    const d3 = new Date(now.getTime() - 3 * 86_400_000);
    const d20 = new Date(now.getTime() - 20 * 86_400_000);
    const d60 = new Date(now.getTime() - 60 * 86_400_000);

    // REAL account: trade at -3d (counts for 7d+30d), -20d (30d only), -60d (neither),
    // plus one open trade that must be excluded even though it's recent.
    const mk = (opts: { accountId: string; closeAt: Date | null; pnl: bigint; vol: number; status: string }) =>
      prisma.trade.create({
        data: {
          tenant_id: tenantId, user_id: userId, account_id: opts.accountId,
          instrument_id: instrumentId, side: 'BUY', volume: opts.vol,
          open_price: 10_000n, close_price: opts.closeAt ? 10_100n : null,
          open_time: new Date(opts.closeAt ? opts.closeAt.getTime() - 3_600_000 : now.getTime() - 60_000),
          close_time: opts.closeAt, pnl: opts.pnl, commission: 100n, status: opts.status,
        },
      }).then((t) => { createdTradeIds.push(t.id); return t; });

    await mk({ accountId: realAccountId, closeAt: d3,  pnl:  20_000n, vol: 1.0, status: 'CLOSED' });
    await mk({ accountId: realAccountId, closeAt: d20, pnl: -5_000n, vol: 0.5, status: 'CLOSED' });
    await mk({ accountId: realAccountId, closeAt: d60, pnl:  99_999n, vol: 9.9, status: 'CLOSED' });
    await mk({ accountId: realAccountId, closeAt: null, pnl: 0n, vol: 2.0, status: 'OPEN' });
    await mk({ accountId: demoAccountId, closeAt: d3,  pnl: 123_456n, vol: 2.5, status: 'CLOSED' });
  });

  afterAll(async () => {
    for (const id of createdTradeIds) {
      await prisma.trade.delete({ where: { id } }).catch(() => {});
    }
    await prisma.instrument.delete({ where: { id: instrumentId } }).catch(() => {});
    await prisma.clientFundsLedger.deleteMany({ where: { account_id: { in: [realAccountId, demoAccountId] } } }).catch(() => {});
    await prisma.account.deleteMany({ where: { id: { in: [realAccountId, demoAccountId] } } }).catch(() => {});
    await prisma.user.delete({ where: { id: userId } }).catch(() => {});
    await prisma.auditLog.deleteMany({ where: { tenant_id: tenantId } }).catch(() => {});
    await prisma.brokerAdmin.delete({ where: { id: adminId } }).catch(() => {});
    await prisma.tenant.delete({ where: { id: tenantId } }).catch(() => {});
    await prisma.broker.delete({ where: { id: brokerId } }).catch(() => {});
    await app.close();
  });

  const headers = () => ({ authorization: `Bearer ${adminToken}`, 'x-tenant-id': tenantId });

  it('getAccountSegregationBreakdown returns one row per account with ledger & balance', async () => {
    const rows = await getAccountSegregationBreakdown(tenantId);
    const real = rows.find((r) => r.account_id === realAccountId)!;
    const demo = rows.find((r) => r.account_id === demoAccountId)!;
    expect(real.ledger_balance_cents).toBe(500_000n);
    expect(real.account_balance_cents).toBe(500_000n);
    expect(real.drift_cents).toBe(0n);
    // DEMO: no ledger row → drift = -balance, expected.
    expect(demo.ledger_balance_cents).toBe(0n);
    expect(demo.account_balance_cents).toBe(1_000_000n);
    expect(demo.drift_cents).toBe(-1_000_000n);
  });

  it('GET /segregation?by_account=true embeds the per-account breakdown', async () => {
    const r = await app.inject({
      method: 'GET',
      url: '/api/v1/admin/reports/segregation?by_account=true',
      headers: headers(),
    });
    expect(r.statusCode).toBe(200);
    const body = r.json() as {
      by_account: Array<{ account_id: string; kind: string; expected_drift: boolean; drift_cents: string }>;
    };
    expect(Array.isArray(body.by_account)).toBe(true);
    const demo = body.by_account.find((x) => x.account_id === demoAccountId)!;
    expect(demo.kind).toBe('DEMO');
    expect(demo.expected_drift).toBe(true);
  });

  it('GET /segregation without by_account keeps the old shape (no by_account key)', async () => {
    const r = await app.inject({
      method: 'GET',
      url: '/api/v1/admin/reports/segregation',
      headers: headers(),
    });
    expect(r.statusCode).toBe(200);
    const body = r.json() as Record<string, unknown>;
    expect(body).not.toHaveProperty('by_account');
    expect(body).toHaveProperty('client_trust_cents');
  });

  it('GET /clients/:userId/account-reports aggregates 7d and 30d per account, excluding open trades', async () => {
    const r = await app.inject({
      method: 'GET',
      url: `/api/v1/admin/clients/${userId}/account-reports`,
      headers: headers(),
    });
    expect(r.statusCode).toBe(200);
    const body = r.json() as {
      data: Array<{
        account_id: string; kind: string;
        report_7d: { trades: number; pnl_cents: string; volume: number };
        report_30d: { trades: number; pnl_cents: string; volume: number };
      }>;
    };
    const real = body.data.find((x) => x.account_id === realAccountId)!;
    // 7d: only the -3d closed trade (pnl 20_000). Open trade excluded.
    expect(real.report_7d.trades).toBe(1);
    expect(real.report_7d.pnl_cents).toBe('20000');
    // 30d: -3d + -20d = 20_000 - 5_000 = 15_000. -60d and open excluded.
    expect(real.report_30d.trades).toBe(2);
    expect(real.report_30d.pnl_cents).toBe('15000');

    const demo = body.data.find((x) => x.account_id === demoAccountId)!;
    expect(demo.kind).toBe('DEMO');
    expect(demo.report_7d.pnl_cents).toBe('123456');
  });

  it('GET /clients/:userId/account-reports returns [] for a user with no accounts', async () => {
    const other = await prisma.user.create({
      data: {
        tenant_id: tenantId,
        email: `empty-${stamp}@test.local`,
        password_hash: await bcrypt.hash('x', BCRYPT_SALT_ROUNDS),
        name: 'Empty',
        status: 'ACTIVE',
      },
    });
    try {
      const r = await app.inject({
        method: 'GET',
        url: `/api/v1/admin/clients/${other.id}/account-reports`,
        headers: headers(),
      });
      expect(r.statusCode).toBe(200);
      expect((r.json() as { data: unknown[] }).data).toEqual([]);
    } finally {
      await prisma.user.delete({ where: { id: other.id } }).catch(() => {});
    }
  });
});
