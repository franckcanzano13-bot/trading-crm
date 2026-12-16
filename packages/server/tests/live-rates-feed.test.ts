import { describe, it, expect, afterEach } from 'vitest';
import { EventEmitter } from 'events';
import Redis from 'ioredis';
import { parseLiveRatesMessage } from '../src/modules/pricing/live-rates-connector';
import { LiveRatesFeed, FeedConnector } from '../src/modules/pricing/live-rates-feed';
import type { PriceTick } from '@tradexlabel/shared';

describe('Live-Rates message parser', () => {
  it('parses a streaming quote (numbers, no slash)', () => {
    const m = parseLiveRatesMessage(JSON.stringify({ currency: 'EURUSD', bid: 1.17949, ask: 1.17957, high: 1.18, low: 1.17, open: 'n/a', close: 'n/a', timestamp: 1 }), 42);
    expect(m).toEqual({ kind: 'tick', tick: { symbol: 'EURUSD', bid: 1.17949, ask: 1.17957, timestamp: 42 } });
  });

  it('accepts the REST shape too ("EUR/USD", string numbers)', () => {
    const m = parseLiveRatesMessage({ currency: 'XAU/USD', bid: '3637.17', ask: '3637.50' }, 7);
    expect(m).toEqual({ kind: 'tick', tick: { symbol: 'XAUUSD', bid: 3637.17, ask: 3637.5, timestamp: 7 } });
  });

  it('recognises info and error messages', () => {
    expect(parseLiveRatesMessage('{"info":"Connected ... Feed Subscribed (v4)!"}').kind).toBe('info');
    expect(parseLiveRatesMessage('{"error":"Another connection from this key.. Disconnected!"}')).toEqual({ kind: 'error', error: 'Another connection from this key.. Disconnected!' });
  });

  it('ignores garbage, zero or inverted quotes', () => {
    expect(parseLiveRatesMessage('not json').kind).toBe('ignore');
    expect(parseLiveRatesMessage({ currency: 'EURUSD', bid: 0, ask: 1.1 }).kind).toBe('ignore');
    expect(parseLiveRatesMessage({ currency: 'EURUSD', bid: 1.2, ask: 1.1 }).kind).toBe('ignore');
  });
});

/**
 * One streaming connection per Live-Rates key: exactly one process (the
 * leader) opens it and relays ticks to the others through Redis. Uses the
 * local Redis with a test-only lock key and channel.
 */
const REDIS_URL = process.env.REDIS_URL || 'redis://localhost:6379';

class FakeConnector extends EventEmitter implements FeedConnector {
  static live: FakeConnector[] = [];
  started = false;
  start() { this.started = true; FakeConnector.live.push(this); }
  stop() { this.started = false; FakeConnector.live = FakeConnector.live.filter((c) => c !== this); }
}

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function redisAvailable(): Promise<boolean> {
  const r = new Redis(REDIS_URL, { lazyConnect: true, maxRetriesPerRequest: 0, retryStrategy: () => null });
  try { await r.connect(); await r.ping(); return true; } catch { return false; } finally { r.disconnect(); }
}

describe('Live-Rates feed leader election and relay', async () => {
  const hasRedis = await redisAvailable();
  const feeds: LiveRatesFeed[] = [];
  const suffix = `${Date.now()}-${Math.random()}`;
  const opts = {
    lockKey: `test:lock:live-rates:${suffix}`,
    channel: `test:prices:live-rates:${suffix}`,
    lockTtlMs: 600,
    renewMs: 150,
    connectorFactory: () => new FakeConnector(),
  };

  afterEach(() => {
    for (const f of feeds.splice(0)) f.stop();
    FakeConnector.live = [];
  });

  it.skipIf(!hasRedis)('only one process holds the connection; its ticks reach the follower', async () => {
    const a = new LiveRatesFeed('key', ['EURUSD'], REDIS_URL, opts);
    const b = new LiveRatesFeed('key', ['EURUSD'], REDIS_URL, opts);
    feeds.push(a, b);
    await a.start();
    await b.start();
    expect([a.role, b.role].sort()).toEqual(['follower', 'leader']);
    expect(FakeConnector.live).toHaveLength(1);

    const [leader, follower] = a.role === 'leader' ? [a, b] : [b, a];
    const received: PriceTick[] = [];
    follower.on('tick', (t: PriceTick) => received.push(t));
    FakeConnector.live[0].emit('tick', { symbol: 'EURUSD', bid: 1.1, ask: 1.1002, timestamp: Date.now() });
    await wait(150);
    expect(received.map((t) => t.symbol)).toEqual(['EURUSD']);
    expect(leader.role).toBe('leader');
  });

  it.skipIf(!hasRedis)('when the leader stops, the follower takes over the single connection', async () => {
    const a = new LiveRatesFeed('key', ['EURUSD'], REDIS_URL, opts);
    const b = new LiveRatesFeed('key', ['EURUSD'], REDIS_URL, opts);
    feeds.push(a, b);
    await a.start();
    await b.start();
    const [leader, follower] = a.role === 'leader' ? [a, b] : [b, a];
    leader.stop();
    await wait(1_200); // > lock TTL + one renew period
    expect(follower.role).toBe('leader');
    expect(FakeConnector.live).toHaveLength(1);
  });

  it('without Redis the process is the leader on its own', async () => {
    const solo = new LiveRatesFeed('key', ['EURUSD'], '', opts);
    feeds.push(solo);
    await solo.start();
    expect(solo.role).toBe('leader');
    expect(FakeConnector.live).toHaveLength(1);
  });

  it('a refused feed (wrong key, or kicked) backs off instead of reconnecting at once', async () => {
    const solo = new LiveRatesFeed('key', ['EURUSD'], '', opts);
    feeds.push(solo);
    await solo.start();
    const failures: string[] = [];
    solo.on('failed', (r: string) => failures.push(r));
    FakeConnector.live[0].emit('failed', 'You are not Authorised!');
    expect(failures).toEqual(['You are not Authorised!']);
    expect(FakeConnector.live).toHaveLength(0);
  });
});
