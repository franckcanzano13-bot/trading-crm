import { describe, it, expect, beforeAll, afterAll, vi } from 'vitest';
import bcrypt from 'bcrypt';
import Redis from 'ioredis';

/**
 * 16 Dec 2026: trader notifications were written but never sent.
 * - The Redis bus delivers a notification published by any process.
 * - The position monitor warns once on margin call, then reports a stop-out
 *   with the closed positions. Postgres + local Redis.
 */
const delivered: Array<{ userId: string; data: { type: string; message: string } }> = [];
vi.mock('../src/shared/websocket/ws-server', () => ({
  sendNotification: (userId: string, data: { type: string; message: string }) => delivered.push({ userId, data }),
}));

const REDIS_URL = process.env.REDIS_URL || 'redis://localhost:6379';
async function redisAvailable() {
  const r = new Redis(REDIS_URL, { lazyConnect: true, maxRetriesPerRequest: 0, retryStrategy: () => null });
  try { await r.connect(); return true; } catch { return false; } finally { r.disconnect(); }
}
const until = async (fn: () => boolean, ms = 3000) => {
  const t0 = Date.now();
  while (!fn()) { if (Date.now() - t0 > ms) throw new Error('timeout'); await new Promise((r) => setTimeout(r, 20)); }
};

describe('Notification bus', async () => {
  const hasRedis = await redisAvailable();
  it.skipIf(!hasRedis)('a notification published through Redis is delivered to the sockets', async () => {
    const bus = await import('../src/modules/notifications/bus');
    await bus.startNotificationBus(REDIS_URL);
    delivered.length = 0;
    bus.publishNotification('user-bus', { type: 'ORDER_FILLED', message: 'Order filled: BUY 1 EURUSD' });
    await until(() => delivered.some((d) => d.userId === 'user-bus'));
    expect(delivered.find((d) => d.userId === 'user-bus')!.data.type).toBe('ORDER_FILLED');
    bus.stopNotificationBus();
  });
});

describe('Position monitor notifications', () => {
  let tenantId: string;
  let userId: string;
  let accountId: string;
  const stamp = Date.now();
  const SYM = `ZN${String(stamp).slice(-6)}`;
  let prisma: typeof import('../src/shared/database/prisma').prisma;
  let updatePrice: typeof import('../src/modules/pricing/price-store').updatePrice;
  let checkMarginCalls: () => Promise<void>;

  beforeAll(async () => {
    ({ prisma } = await import('../src/shared/database/prisma'));
    ({ updatePrice } = await import('../src/modules/pricing/price-store'));
    ({ checkMarginCalls } = await import('../src/modules/trading/position-monitor'));
    (await import('../src/shared/trading-settings')).invalidateTradingSettings();
    tenantId = (await prisma.tenant.create({ data: { name: 'N', domain: `nt-${stamp}.test`, slug: `nt-${stamp}`,
      config: JSON.stringify({ trading: { margin_call_level: 100, stop_out_level: 50 } }) } })).id;
    userId = (await prisma.user.create({ data: { tenant_id: tenantId, email: `nt-${stamp}@x.test`, name: 'N', password_hash: await bcrypt.hash('x', 4) } })).id;
    // Balance 1 000 $, margin used 1 000 $ (one 1-lot position on a 100-unit lot at 100, 1:10).
    accountId = (await prisma.account.create({ data: { tenant_id: tenantId, user_id: userId, balance: 100_000n, equity: 100_000n, margin_used: 100_000n, leverage: 10 } })).id;
    const inst = await prisma.instrument.create({ data: { tenant_id: tenantId, symbol: SYM, display_name: SYM, type: 'FOREX', pip_size: 0.0001, lot_size: 100, is_active: true } });
    await prisma.trade.create({ data: { tenant_id: tenantId, user_id: userId, account_id: accountId, instrument_id: inst.id, side: 'BUY', volume: 1, open_price: 10_000_000n, status: 'OPEN' } });
  });

  afterAll(async () => {
    for (const m of ['trade', 'transaction', 'clientFundsLedger', 'auditLog', 'emailLog', 'account', 'instrument', 'user'] as const) {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      await (prisma[m] as any).deleteMany({ where: { tenant_id: tenantId } }).catch(() => {});
    }
    await prisma.tenant.delete({ where: { id: tenantId } }).catch(() => {});
  });

  const mine = () => delivered.filter((d) => d.userId === userId).map((d) => d.data.type);

  it('margin call: warned once while the level stays between stop-out and margin call', async () => {
    delivered.length = 0;
    updatePrice({ symbol: SYM, bid: 97, ask: 97, timestamp: Date.now() }); // P&L -300 $ -> 70 %
    await checkMarginCalls();
    await checkMarginCalls();
    expect(mine()).toEqual(['MARGIN_CALL']);
    expect(delivered.find((d) => d.userId === userId)!.data.message).toMatch(/70\.0%/);
  });

  it('stop-out: positions closed and the client told once', async () => {
    delivered.length = 0;
    updatePrice({ symbol: SYM, bid: 94, ask: 94, timestamp: Date.now() }); // P&L -600 $ -> 40 % < 50 %
    await checkMarginCalls();
    expect(mine()).toEqual(['STOP_OUT']);
    expect(await prisma.trade.count({ where: { tenant_id: tenantId, status: 'OPEN' } })).toBe(0);
  });
});
