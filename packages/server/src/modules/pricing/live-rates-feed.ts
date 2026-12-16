import { EventEmitter } from 'events';
import crypto from 'crypto';
import Redis from 'ioredis';
import { logger } from '../../shared/utils/index';
import { LiveRatesConnector } from './live-rates-connector';
import type { PriceTick } from '@tradexlabel/shared';

/**
 * Live-Rates allows ONE streaming connection per key; a second one kicks the
 * first. Every API replica and the position-monitor worker run a price
 * engine, so exactly one process (the feed leader) holds the socket and
 * relays the ticks to the others through Redis pub/sub.
 *
 * Leadership is a Redis lock (SET NX PX, renewed every RENEW_MS, expires after
 * LOCK_TTL_MS if the leader dies). Without Redis (local dev, one process) the
 * process is simply the leader.
 *
 * This is internal fan-out inside our own platform, not redistribution of the
 * feed to a third party.
 */
const LOCK_KEY = 'lock:live-rates-feed';
const CHANNEL = 'prices:live-rates';
const LOCK_TTL_MS = 15_000;
const RENEW_MS = 5_000;
const RETRY_AFTER_FAILURE_MS = 5 * 60_000;

// Renew only if we still own the lock.
const RENEW_SCRIPT = `if redis.call('get', KEYS[1]) == ARGV[1] then return redis.call('pexpire', KEYS[1], ARGV[2]) else return 0 end`;
// Release only if we still own the lock.
const RELEASE_SCRIPT = `if redis.call('get', KEYS[1]) == ARGV[1] then return redis.call('del', KEYS[1]) else return 0 end`;

export type FeedRole = 'leader' | 'follower' | 'off';

/** What the feed needs from a connector (LiveRatesConnector, or a fake in tests). */
export interface FeedConnector extends EventEmitter {
  start(): void;
  stop(): void;
}

export interface LiveRatesFeedOptions {
  lockKey?: string;
  channel?: string;
  lockTtlMs?: number;
  renewMs?: number;
  connectorFactory?: (apiKey: string, symbols: string[]) => FeedConnector;
}

export class LiveRatesFeed extends EventEmitter {
  private readonly id = crypto.randomUUID();
  private readonly lockKey: string;
  private readonly channel: string;
  private readonly lockTtlMs: number;
  private readonly renewMs: number;
  private readonly makeConnector: (apiKey: string, symbols: string[]) => FeedConnector;
  private connector: FeedConnector | null = null;
  private pub: Redis | null = null;
  private sub: Redis | null = null;
  private timer: NodeJS.Timeout | null = null;
  private retryTimer: NodeJS.Timeout | null = null;
  private leader = false;
  private stopped = false;

  constructor(
    private readonly apiKey: string,
    private readonly symbols: string[],
    private readonly redisUrl: string,
    opts: LiveRatesFeedOptions = {},
  ) {
    super();
    this.lockKey = opts.lockKey ?? LOCK_KEY;
    this.channel = opts.channel ?? CHANNEL;
    this.lockTtlMs = opts.lockTtlMs ?? LOCK_TTL_MS;
    this.renewMs = opts.renewMs ?? RENEW_MS;
    this.makeConnector = opts.connectorFactory ?? ((key, symbols) => new LiveRatesConnector(key, symbols));
  }

  get role(): FeedRole {
    if (this.stopped || !this.apiKey) return 'off';
    return this.leader ? 'leader' : 'follower';
  }

  async start() {
    this.stopped = false;
    if (!this.redisUrl) {
      this.becomeLeader();
      return;
    }
    try {
      this.pub = new Redis(this.redisUrl, { lazyConnect: true, maxRetriesPerRequest: 2 });
      this.sub = new Redis(this.redisUrl, { lazyConnect: true, maxRetriesPerRequest: 2 });
      await Promise.all([this.pub.connect(), this.sub.connect()]);
    } catch (err) {
      logger.warn({ err: err instanceof Error ? err.message : String(err) }, '[LiveRatesFeed] Redis unreachable — this process connects directly');
      this.pub?.disconnect(); this.sub?.disconnect();
      this.pub = null; this.sub = null;
      this.becomeLeader();
      return;
    }

    // Followers receive the leader's ticks.
    await this.sub.subscribe(this.channel);
    this.sub.on('message', (_channel: string, message: string) => {
      if (this.leader) return; // our own publish
      try {
        const tick = JSON.parse(message) as PriceTick;
        this.emit('tick', { ...tick, timestamp: Date.now() });
      } catch { /* ignore */ }
    });

    await this.electionTick();
    this.timer = setInterval(() => { void this.electionTick(); }, this.renewMs);
  }

  stop() {
    this.stopped = true;
    if (this.timer) clearInterval(this.timer);
    if (this.retryTimer) clearTimeout(this.retryTimer);
    this.stepDown();
    if (this.pub && this.leader) void this.pub.eval(RELEASE_SCRIPT, 1, this.lockKey, this.id).catch(() => {});
    this.pub?.disconnect();
    this.sub?.disconnect();
  }

  private async electionTick() {
    if (!this.pub || this.stopped) return;
    try {
      if (this.leader) {
        const renewed = await this.pub.eval(RENEW_SCRIPT, 1, this.lockKey, this.id, String(this.lockTtlMs));
        if (renewed !== 1) {
          logger.warn('[LiveRatesFeed] lost feed leadership');
          this.stepDown();
        }
      } else {
        const ok = await this.pub.set(this.lockKey, this.id, 'PX', this.lockTtlMs, 'NX');
        if (ok === 'OK') this.becomeLeader();
      }
    } catch (err) {
      logger.error({ err: err instanceof Error ? err.message : String(err) }, '[LiveRatesFeed] election error');
    }
  }

  private becomeLeader() {
    this.leader = true;
    logger.info('[LiveRatesFeed] this process holds the Live-Rates connection');
    this.connect();
  }

  private stepDown() {
    this.leader = false;
    this.connector?.stop();
    this.connector = null;
  }

  private connect() {
    if (this.connector || this.stopped) return;
    const c = this.makeConnector(this.apiKey, this.symbols);
    this.connector = c;
    c.on('tick', (tick: PriceTick) => {
      this.emit('tick', tick);
      if (this.pub) void this.pub.publish(this.channel, JSON.stringify(tick)).catch(() => {});
    });
    c.on('connected', () => this.emit('connected'));
    c.on('disconnected', () => this.emit('disconnected'));
    c.on('error', () => this.emit('disconnected'));
    c.on('failed', (reason: string) => {
      // Bad/expired key, or kicked by another connection: back off instead of
      // fighting over the single allowed connection.
      this.emit('failed', reason);
      c.stop();
      if (this.connector === c) this.connector = null;
      if (this.retryTimer) clearTimeout(this.retryTimer);
      this.retryTimer = setTimeout(() => { if (this.leader) this.connect(); }, RETRY_AFTER_FAILURE_MS);
    });
    c.start();
  }
}
