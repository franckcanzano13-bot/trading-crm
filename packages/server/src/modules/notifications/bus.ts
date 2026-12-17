import Redis from 'ioredis';
import { logger } from '../../shared/utils/index';
import { sendNotification } from '../../shared/websocket/ws-server';

/**
 * Trader notifications across processes (16 Dec 2026).
 *
 * The position monitor (SL/TP, pending fills, margin call, stop-out) can run
 * in its own worker process, which holds no client WebSocket. Every
 * notification is therefore published on a Redis channel and each API
 * process delivers it to its own connected sockets. Without Redis (local dev,
 * single process) it is delivered in-process.
 */
const CHANNEL = 'notify:user';

export interface TraderNotification {
  type: 'MARGIN_CALL' | 'STOP_OUT' | 'ORDER_FILLED' | 'TRADE_CLOSED' | 'DEPOSIT' | 'WITHDRAWAL';
  message: string;
  details?: unknown;
}

let pub: Redis | null = null;
let sub: Redis | null = null;

export async function startNotificationBus(redisUrl: string): Promise<void> {
  if (!redisUrl || pub) return;
  try {
    const p = new Redis(redisUrl, { lazyConnect: true, maxRetriesPerRequest: 2 });
    const s = new Redis(redisUrl, { lazyConnect: true, maxRetriesPerRequest: 2 });
    await Promise.all([p.connect(), s.connect()]);
    await s.subscribe(CHANNEL);
    s.on('message', (_channel: string, raw: string) => {
      try {
        const { userId, data } = JSON.parse(raw) as { userId: string; data: TraderNotification };
        if (userId && data) sendNotification(userId, data);
      } catch { /* ignore malformed */ }
    });
    pub = p; sub = s;
    logger.info('[notifications] Redis bus connected');
  } catch (err) {
    logger.warn({ err: err instanceof Error ? err.message : String(err) }, '[notifications] Redis unreachable — in-process delivery only');
  }
}

export function stopNotificationBus() {
  pub?.disconnect(); sub?.disconnect();
  pub = null; sub = null;
}

/** Deliver to every process that may hold the user's socket. */
export function publishNotification(userId: string, data: TraderNotification): void {
  if (pub) {
    void pub.publish(CHANNEL, JSON.stringify({ userId, data })).catch(() => sendNotification(userId, data));
    return;
  }
  sendNotification(userId, data);
}
