import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import Fastify, { FastifyInstance } from 'fastify';
import jwt from '@fastify/jwt';
import rateLimit from '@fastify/rate-limit';
import bcrypt from 'bcrypt';
import { prisma } from '../src/shared/database/prisma';
import { updatePrice, PRICE_MAX_AGE_MS } from '../src/modules/pricing/price-store';

/**
 * Market data scope (16 Dec 2026). No simulated or default prices: without a
 * fresh quote the platform refuses to trade (503 PRICE_UNAVAILABLE) instead of
 * executing on an invented price. Postgres-only.
 */
describe('Trading is suspended without a live price', () => {
  let app: FastifyInstance;
  let tenantId: string;
  let token: string;
  let instrumentSymbol: string;
  const stamp = Date.now();

  const call = (url: string, method = 'GET', payload?: unknown) =>
    app.inject({ method: method as 'GET', url, headers: { 'x-tenant-id': tenantId, authorization: `Bearer ${token}` }, payload: payload as object | undefined });

  beforeAll(async () => {
    process.env.NODE_ENV = 'test';
    app = Fastify({ logger: false });
    await app.register(jwt, { secret: process.env.JWT_SECRET! });
    await app.register(rateLimit, { max: 1000, timeWindow: '1 minute' });
    await app.register((await import('../src/modules/trading/routes')).tradingRoutes);

    const t = await prisma.tenant.create({ data: { name: 'Freeze', domain: `fz-${stamp}.test`, slug: `fz-${stamp}`, execution_mode: 'B_BOOK' } });
    tenantId = t.id;
    const u = await prisma.user.create({ data: { tenant_id: tenantId, email: `fz-${stamp}@x.test`, name: 'T', password_hash: await bcrypt.hash('x', 4), email_verified_at: new Date(), country: 'FR' } });
    await prisma.account.create({ data: { tenant_id: tenantId, user_id: u.id, balance: 10_000_000n, equity: 10_000_000n, leverage: 100 } });
    // A symbol unique to this run, so ticks from other tests cannot leak in.
    instrumentSymbol = `ZZ${String(stamp).slice(-6)}`;
    await prisma.instrument.create({ data: { tenant_id: tenantId, symbol: instrumentSymbol, display_name: 'Test pair', type: 'FOREX', pip_size: 0.0001, lot_size: 100000, spread_markup: 0, is_active: true } });
    token = app.jwt.sign({ sub: u.id, email: u.email, role: 'trader', tenantId });
  });

  afterAll(async () => {
    for (const m of ['trade', 'transaction', 'clientFundsLedger', 'auditLog', 'account', 'instrument', 'user'] as const) {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      await (prisma[m] as any).deleteMany({ where: { tenant_id: tenantId } }).catch(() => {});
    }
    await prisma.tenant.delete({ where: { id: tenantId } }).catch(() => {});
    await app.close();
  });

  const order = () => call('/api/v1/orders', 'POST', { symbol: instrumentSymbol, side: 'BUY', type: 'MARKET', volume: 0.01 });

  it('never-priced symbol: order refused with 503 PRICE_UNAVAILABLE, nothing opened', async () => {
    const r = await order();
    expect(r.statusCode).toBe(503);
    expect(r.json().code).toBe('PRICE_UNAVAILABLE');
    expect(await prisma.trade.count({ where: { tenant_id: tenantId } })).toBe(0);
  });

  let tradeId: string;
  it('with a fresh quote the same order executes', async () => {
    updatePrice({ symbol: instrumentSymbol, bid: 1.1, ask: 1.1002, timestamp: Date.now() });
    const r = await order();
    if (r.statusCode >= 300) console.error(r.body);
    expect(r.statusCode).toBeLessThan(300);
    const trade = await prisma.trade.findFirst({ where: { tenant_id: tenantId } });
    expect(trade).not.toBeNull();
    tradeId = trade!.id;
  });

  it('once the quote is stale: new orders, closes and SL/TP edits are refused', async () => {
    updatePrice({ symbol: instrumentSymbol, bid: 1.1, ask: 1.1002, timestamp: Date.now() - PRICE_MAX_AGE_MS - 1 });
    expect((await order()).json().code).toBe('PRICE_UNAVAILABLE');
    const close = await call(`/api/v1/positions/${tradeId}/close`, 'POST');
    expect(close.statusCode).toBe(503);
    expect(close.json().code).toBe('PRICE_UNAVAILABLE');
    const sltp = await call(`/api/v1/positions/${tradeId}/sltp`, 'PATCH', { stop_loss: 1.05 });
    expect(sltp.statusCode).toBe(503);
    const still = await prisma.trade.findUnique({ where: { id: tradeId } });
    expect(still!.status).toBe('OPEN');
  });

  it('open and close happen at the broker quote (spread markup on both sides)', async () => {
    const sym = `ZM${String(stamp).slice(-6)}`;
    await prisma.instrument.create({ data: { tenant_id: tenantId, symbol: sym, display_name: sym, type: 'FOREX', pip_size: 0.0001, lot_size: 100000, spread_markup: 10, is_active: true } });
    updatePrice({ symbol: sym, bid: 1.1, ask: 1.1002, timestamp: Date.now() });
    const r = await call('/api/v1/orders', 'POST', { symbol: sym, side: 'BUY', type: 'MARKET', volume: 0.01 });
    expect(r.statusCode).toBeLessThan(300);
    const opened = await prisma.trade.findFirst({ where: { tenant_id: tenantId, instrument: { symbol: sym } } });
    expect(Number(opened!.open_price) / 100000).toBeCloseTo(1.1007, 5); // ask + 5 pips
    updatePrice({ symbol: sym, bid: 1.101, ask: 1.1012, timestamp: Date.now() });
    const c = await call(`/api/v1/positions/${opened!.id}/close`, 'POST');
    expect(c.statusCode).toBeLessThan(300);
    const closed = await prisma.trade.findUnique({ where: { id: opened!.id } });
    expect(Number(closed!.close_price) / 100000).toBeCloseTo(1.1005, 5); // bid - 5 pips
  });
});

