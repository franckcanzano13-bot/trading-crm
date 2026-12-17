import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import Fastify, { FastifyInstance } from 'fastify';
import jwt from '@fastify/jwt';
import websocket from '@fastify/websocket';
import WebSocket from 'ws';
import { prisma } from '../src/shared/database/prisma';
import { brokerQuote } from '../src/modules/pricing/broker-quote';
import { updatePrice } from '../src/modules/pricing/price-store';
import { priceEngine } from '../src/modules/pricing/price-engine';

/**
 * 16 Dec 2026: the price shown to a client is the price it trades at.
 * - brokerQuote widens the market quote by the broker's markup.
 * - /ws/prices serves authenticated traders only, with their broker's active
 *   instruments, at their broker's quote. Postgres-only, real WebSocket.
 */
describe('Broker quote', () => {
  it('widens bid/ask by half the markup each, keeps zero quotes at zero', () => {
    const q = brokerQuote({ symbol: 'EURUSD', bid: 1.1, ask: 1.1002, timestamp: 1 }, { pip_size: 0.0001, spread_markup: 10 });
    expect(q.bid).toBeCloseTo(1.0995, 10);
    expect(q.ask).toBeCloseTo(1.1007, 10);
    expect(brokerQuote({ bid: 0, ask: 0 }, { pip_size: 0.0001, spread_markup: 10 })).toEqual({ bid: 0, ask: 0 });
    expect(brokerQuote({ bid: 2, ask: 3 }, { pip_size: 0.01, spread_markup: 0 })).toEqual({ bid: 2, ask: 3 });
  });
});

describe('/ws/prices', () => {
  let app: FastifyInstance;
  let url: string;
  let tenantA: string;
  let tenantB: string;
  const stamp = Date.now();
  const SYM = `QQ${String(stamp).slice(-6)}`;
  const OFF = `QO${String(stamp).slice(-6)}`;

  type Msg = { type: string; data?: unknown };
  function open(): Promise<{ ws: WebSocket; msgs: Msg[]; closed: Promise<number> }> {
    return new Promise((resolveOpen, reject) => {
      const ws = new WebSocket(url);
      const msgs: Msg[] = [];
      const closed = new Promise<number>((r) => ws.on('close', (code) => r(code)));
      ws.on('message', (d) => msgs.push(JSON.parse(d.toString())));
      ws.on('open', () => resolveOpen({ ws, msgs, closed }));
      ws.on('error', reject);
    });
  }
  const until = async (fn: () => boolean, ms = 3000) => {
    const t0 = Date.now();
    while (!fn()) { if (Date.now() - t0 > ms) throw new Error('timeout'); await new Promise((r) => setTimeout(r, 20)); }
  };

  beforeAll(async () => {
    app = Fastify({ logger: false });
    await app.register(jwt, { secret: process.env.JWT_SECRET! });
    await app.register(websocket);
    const { setupWebSocketServer, _resetQuoteCache } = await import('../src/shared/websocket/ws-server');
    _resetQuoteCache();
    await app.register(async (f) => setupWebSocketServer(f));
    await app.listen({ port: 0, host: '127.0.0.1' });
    const addr = app.server.address();
    url = `ws://127.0.0.1:${typeof addr === 'object' && addr ? addr.port : 0}/ws/prices`;

    tenantA = (await prisma.tenant.create({ data: { name: 'WsA', domain: `wsa-${stamp}.test`, slug: `wsa-${stamp}` } })).id;
    tenantB = (await prisma.tenant.create({ data: { name: 'WsB', domain: `wsb-${stamp}.test`, slug: `wsb-${stamp}` } })).id;
    const inst = (tenant_id: string, symbol: string, spread_markup: number, is_active = true) =>
      ({ tenant_id, symbol, display_name: symbol, type: 'FOREX', pip_size: 0.0001, lot_size: 100000, spread_markup, is_active });
    await prisma.instrument.createMany({ data: [inst(tenantA, SYM, 10), inst(tenantA, OFF, 0, false), inst(tenantB, SYM, 0)] });
    updatePrice({ symbol: SYM, bid: 1.1, ask: 1.1002, timestamp: Date.now() });
    updatePrice({ symbol: OFF, bid: 2, ask: 2.0002, timestamp: Date.now() });
  });

  afterAll(async () => {
    await prisma.instrument.deleteMany({ where: { tenant_id: { in: [tenantA, tenantB] } } }).catch(() => {});
    await prisma.tenant.deleteMany({ where: { id: { in: [tenantA, tenantB] } } }).catch(() => {});
    await app.close();
  });

  const traderToken = (tenantId: string) => app.jwt.sign({ sub: `t-${tenantId}`, email: 't@x.test', role: 'trader', tenantId });

  it('sends nothing before authentication; a staff token is refused', async () => {
    const c = await open();
    await new Promise((r) => setTimeout(r, 150));
    expect(c.msgs).toEqual([]);
    c.ws.send(JSON.stringify({ type: 'auth', token: app.jwt.sign({ sub: 'a', email: 'a@x.test', role: 'admin', tenantId: tenantA }) }));
    expect(await c.closed).toBe(1008);
    expect(c.msgs.map((m) => m.type)).toEqual(['auth_failed']);
  });

  it('a trader gets its broker quote, only for active instruments', async () => {
    const c = await open();
    c.ws.send(JSON.stringify({ type: 'auth', token: traderToken(tenantA) }));
    await until(() => c.msgs.some((m) => m.type === 'snapshot'));
    const snap = c.msgs.find((m) => m.type === 'snapshot')!.data as Array<{ symbol: string; bid: number; ask: number }>;
    expect(snap.map((p) => p.symbol)).toEqual([SYM]); // OFF is inactive
    expect(snap[0].bid).toBeCloseTo(1.0995, 10);
    expect(snap[0].ask).toBeCloseTo(1.1007, 10);

    priceEngine.emit('tick', { symbol: SYM, bid: 1.2, ask: 1.2002, timestamp: Date.now() });
    await until(() => c.msgs.some((m) => m.type === 'tick'));
    const tick = c.msgs.find((m) => m.type === 'tick')!.data as { bid: number; ask: number };
    expect(tick.bid).toBeCloseTo(1.1995, 10);
    expect(tick.ask).toBeCloseTo(1.2007, 10);
    c.ws.close();
  });

  it('two brokers on the same tick each get their own quote', async () => {
    const a = await open(); const b = await open();
    a.ws.send(JSON.stringify({ type: 'auth', token: traderToken(tenantA) }));
    b.ws.send(JSON.stringify({ type: 'auth', token: traderToken(tenantB) }));
    await until(() => a.msgs.some((m) => m.type === 'snapshot') && b.msgs.some((m) => m.type === 'snapshot'));
    priceEngine.emit('tick', { symbol: SYM, bid: 1.3, ask: 1.3002, timestamp: Date.now() });
    await until(() => a.msgs.some((m) => m.type === 'tick') && b.msgs.some((m) => m.type === 'tick'));
    const ta = a.msgs.find((m) => m.type === 'tick')!.data as { bid: number };
    const tb = b.msgs.find((m) => m.type === 'tick')!.data as { bid: number };
    expect(ta.bid).toBeCloseTo(1.2995, 10); // markup 10 pips
    expect(tb.bid).toBeCloseTo(1.3, 10);    // no markup
    a.ws.close(); b.ws.close();
  });
});
