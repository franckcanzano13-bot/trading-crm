import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import Fastify, { FastifyInstance } from 'fastify';
import jwt from '@fastify/jwt';
import rateLimit from '@fastify/rate-limit';
import bcrypt from 'bcrypt';
import { prisma } from '../src/shared/database/prisma';
import { parseTradingSettings, invalidateTradingSettings, DEFAULT_TRADING_SETTINGS } from '../src/shared/trading-settings';
import { updatePrice } from '../src/modules/pricing/price-store';

/**
 * 16 Dec 2026: broker trading settings (tenant.config.trading) were stored
 * but never applied. Postgres-only.
 */
describe('parseTradingSettings', () => {
  it('defaults when missing or invalid, bounds and coherence enforced', () => {
    expect(parseTradingSettings('{}')).toEqual(DEFAULT_TRADING_SETTINGS);
    expect(parseTradingSettings('not json')).toEqual(DEFAULT_TRADING_SETTINGS);
    const s = parseTradingSettings({ trading: { max_leverage: 30, default_leverage: 200, stop_out_level: 80, margin_call_level: 40, max_positions: '5', max_volume_per_trade: -1 } });
    expect(s.max_leverage).toBe(30);
    expect(s.default_leverage).toBe(30);       // never above the maximum
    expect(s.stop_out_level).toBe(80);
    expect(s.margin_call_level).toBe(80);      // never below the stop-out
    expect(s.max_positions).toBe(5);
    expect(s.max_volume_per_trade).toBe(50);   // invalid -> default
    expect(parseTradingSettings({ trading: { stop_out_level: 150 } }).stop_out_level).toBe(50);
  });
});

describe('Broker trading settings are enforced', () => {
  let app: FastifyInstance;
  let tenantId: string;
  let userId: string;
  let accountId: string;
  let token: string;
  const stamp = Date.now();
  const SYM = `ZS${String(stamp).slice(-6)}`;
  const call = (url: string, method = 'GET', payload?: unknown) =>
    app.inject({ method: method as 'GET', url, headers: { 'x-tenant-id': tenantId, authorization: `Bearer ${token}` }, payload: payload as object | undefined });

  beforeAll(async () => {
    process.env.NODE_ENV = 'test';
    app = Fastify({ logger: false });
    await app.register(jwt, { secret: process.env.JWT_SECRET! });
    await app.register(rateLimit, { max: 1000, timeWindow: '1 minute' });
    await app.register((await import('../src/modules/trading/routes')).tradingRoutes);
    await app.register((await import('../src/modules/auth/routes')).authRoutes);
    await app.register((await import('../src/modules/instruments/routes')).instrumentRoutes);
    const t = await prisma.tenant.create({ data: {
      name: 'Settings', domain: `ts-${stamp}.test`, slug: `ts-${stamp}`, execution_mode: 'B_BOOK',
      config: JSON.stringify({ trading: { default_leverage: 50, max_leverage: 20, stop_out_level: 80, max_positions: 2, max_volume_per_trade: 1 }, require_email_verification: false }),
    } });
    tenantId = t.id;
    invalidateTradingSettings();
    const u = await prisma.user.create({ data: { tenant_id: tenantId, email: `ts-${stamp}@x.test`, name: 'T', password_hash: await bcrypt.hash('x', 4), email_verified_at: new Date() } });
    userId = u.id;
    accountId = (await prisma.account.create({ data: { tenant_id: tenantId, user_id: userId, balance: 10_000_000n, equity: 10_000_000n, leverage: 500 } })).id;
    await prisma.instrument.create({ data: { tenant_id: tenantId, symbol: SYM, display_name: SYM, type: 'FOREX', pip_size: 0.0001, lot_size: 100, is_active: true } });
    updatePrice({ symbol: SYM, bid: 100, ask: 100, timestamp: Date.now() });
    token = app.jwt.sign({ sub: userId, email: u.email, role: 'trader', tenantId });
  });

  afterAll(async () => {
    for (const m of ['trade', 'order', 'transaction', 'clientFundsLedger', 'auditLog', 'account', 'instrument', 'user'] as const) {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      await (prisma[m] as any).deleteMany({ where: { tenant_id: tenantId } }).catch(() => {});
    }
    await prisma.tenant.delete({ where: { id: tenantId } }).catch(() => {});
    await app.close();
  });

  const buy = (volume: number) => call('/api/v1/orders', 'POST', { symbol: SYM, side: 'BUY', type: 'MARKET', volume });

  it('max_volume_per_trade: an order above it is refused', async () => {
    const r = await buy(2);
    expect(r.statusCode).toBe(400);
    expect(r.json().code).toBe('VOLUME_LIMIT');
  });

  it('max_leverage: a 1:500 account trades at the broker maximum 1:20', async () => {
    updatePrice({ symbol: SYM, bid: 100, ask: 100, timestamp: Date.now() });
    const r = await buy(1);
    expect(r.statusCode).toBeLessThan(300);
    const acct = await prisma.account.findUnique({ where: { id: accountId } });
    // 1 lot x 100 units x 100 = 10 000 notional / 20 = 500 $ margin (not 20 $ at 1:500)
    expect(acct!.margin_used).toBe(50_000n);
    const list = await call('/api/v1/instruments');
    expect(list.json().data.find((i: { symbol: string }) => i.symbol === SYM).leverage).toBe(20);
  });

  it('max_positions: open positions + pending orders are capped', async () => {
    expect((await buy(1)).statusCode).toBeLessThan(300); // second position
    const r = await buy(1);
    expect(r.statusCode).toBe(400);
    expect(r.json().code).toBe('POSITION_LIMIT');
  });

  it("stop_out_level: the broker's level (80 %) is used, not a fixed 50 %", async () => {
    // Two open positions, 1 000 $ of margin in total. Set the balance so the
    // margin level lands between 50 % (old fixed level) and 80 % (this broker).
    await prisma.account.update({ where: { id: accountId }, data: { balance: 100_000n } }); // 1 000 $
    updatePrice({ symbol: SYM, bid: 98.5, ask: 98.5, timestamp: Date.now() });
    // P&L = 2 trades x (98.5 - 100) x 100 = -300 $ -> equity 700 $ / margin 1 000 $ = 70 %
    const { checkMarginCalls } = await import('../src/modules/trading/position-monitor');
    await checkMarginCalls();
    const open = await prisma.trade.count({ where: { tenant_id: tenantId, status: 'OPEN' } });
    expect(open).toBeLessThan(2); // stopped out at 70 % < 80 %
  });

  it('default_leverage: a new client account gets the broker default (capped by max)', async () => {
    const r = await app.inject({ method: 'POST', url: '/api/v1/auth/register', headers: { 'x-tenant-id': tenantId },
      payload: { email: `new-${stamp}@x.test`, password: 'long enough pw', name: 'New', accept_terms: true } });
    expect(r.statusCode).toBe(201);
    expect(r.json().data.account.leverage).toBe(20); // default 50 capped by max 20
  });
});
