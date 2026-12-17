import { FastifyInstance } from 'fastify';
import { WebSocket } from 'ws';
import { priceEngine } from '../../modules/pricing/price-engine';
import { getAllPrices } from '../../modules/pricing/price-store';
import { brokerQuote } from '../../modules/pricing/broker-quote';
import { prisma } from '../database/prisma';
import { logger } from '../utils/index';
import type { PriceTick } from '@tradexlabel/shared';

interface WsClient {
  socket: WebSocket;
  subscriptions: Set<string>;
  tenantId?: string;
  userId?: string;
  isAlive?: boolean;  // Sprint 2.7: heartbeat tracking
}

const clients = new Set<WsClient>();

/**
 * Price stream per broker (16 Dec 2026). /ws/prices used to be public and
 * sent the raw market quote to everyone, while orders executed at the
 * broker's quote (spread markup). Now a client must authenticate first, only
 * receives its broker's ACTIVE instruments, and receives the broker quote:
 * exactly the price it trades at. Instrument settings are cached per broker
 * for QUOTE_CACHE_MS, so a spread change reaches the stream within that delay.
 */
const QUOTE_CACHE_MS = 30_000;
type TenantQuotes = Map<string, { pip_size: number; spread_markup: number }>;
const tenantQuoteCache = new Map<string, { at: number; quotes: TenantQuotes; loading?: Promise<TenantQuotes> }>();

async function quotesForTenant(tenantId: string): Promise<TenantQuotes> {
  const hit = tenantQuoteCache.get(tenantId);
  if (hit && Date.now() - hit.at < QUOTE_CACHE_MS) return hit.quotes;
  if (hit?.loading) return hit.loading;
  const loading = prisma.instrument
    .findMany({ where: { tenant_id: tenantId, is_active: true }, select: { symbol: true, pip_size: true, spread_markup: true } })
    .then((rows) => {
      const quotes: TenantQuotes = new Map(rows.map((r) => [r.symbol, { pip_size: r.pip_size, spread_markup: r.spread_markup }]));
      tenantQuoteCache.set(tenantId, { at: Date.now(), quotes });
      return quotes;
    })
    .catch((err) => {
      logger.error({ err, tenantId }, '[ws] could not load broker instruments');
      return hit?.quotes ?? new Map();
    });
  tenantQuoteCache.set(tenantId, { at: hit?.at ?? 0, quotes: hit?.quotes ?? new Map(), loading });
  return loading;
}

/** Cached quotes, refreshed in the background when old; never blocks a tick. */
function cachedQuotes(tenantId: string): TenantQuotes | undefined {
  const hit = tenantQuoteCache.get(tenantId);
  if (!hit || Date.now() - hit.at >= QUOTE_CACHE_MS) void quotesForTenant(tenantId);
  return hit?.quotes;
}

/** For tests. */
export function _resetQuoteCache() { tenantQuoteCache.clear(); }

// Sprint 2.7: heartbeat — every 30s, ping all sockets.
// If we don't get a pong before the next round, the socket is dead → terminate.
let heartbeatInterval: NodeJS.Timeout | null = null;
function startHeartbeat() {
  if (heartbeatInterval) return;
  heartbeatInterval = setInterval(() => {
    for (const client of clients) {
      if (client.isAlive === false) {
        // Did not respond to last ping — kill it
        try { client.socket.terminate(); } catch {}
        clients.delete(client);
        continue;
      }
      client.isAlive = false;
      try { client.socket.ping(); } catch {}
    }
  }, 30_000);
  // Don't keep the process alive just for this
  if (heartbeatInterval.unref) heartbeatInterval.unref();
}

function trackHeartbeat(client: WsClient) {
  client.isAlive = true;
  client.socket.on('pong', () => { client.isAlive = true; });
}

export function setupWebSocketServer(fastify: FastifyInstance) {
  // Sprint 2.7: start the global heartbeat once
  startHeartbeat();

  fastify.get('/ws/prices', { websocket: true }, (socket, _request) => {
    // Not added to `clients` (no ticks) until authenticated.
    const client: WsClient = { socket, subscriptions: new Set(['*']) };
    trackHeartbeat(client);
    let authTimer: NodeJS.Timeout | null = setTimeout(() => {
      if (!client.tenantId) { try { socket.close(1008, 'auth_timeout'); } catch {} }
    }, 5000);

    socket.on('message', async (data: Buffer) => {
      let msg: { type?: string; token?: string; symbols?: unknown };
      try { msg = JSON.parse(data.toString()); } catch { return; }

      if (msg.type === 'auth' && typeof msg.token === 'string') {
        try {
          const decoded = await fastify.jwt.verify(msg.token) as { sub: string; role?: string; tenantId?: string };
          // Clients of a broker only: prices are licensed for display to our
          // brokers' users, not for an anonymous public feed.
          if (decoded.role !== 'trader' || !decoded.tenantId) throw new Error('not a trader');
          client.userId = decoded.sub;
          client.tenantId = decoded.tenantId;
          if (authTimer) { clearTimeout(authTimer); authTimer = null; }
          const quotes = await quotesForTenant(decoded.tenantId);
          clients.add(client);
          const snapshot = getAllPrices()
            .filter((p) => quotes.has(p.symbol))
            .map((p) => brokerQuote(p, quotes.get(p.symbol)!));
          socket.send(JSON.stringify({ type: 'auth_ok' }));
          socket.send(JSON.stringify({ type: 'snapshot', data: snapshot }));
          logger.info({ clientCount: clients.size }, 'Price WebSocket client authenticated');
        } catch {
          socket.send(JSON.stringify({ type: 'auth_failed' }));
          try { socket.close(1008, 'auth_failed'); } catch {}
        }
        return;
      }

      if (msg.type === 'subscribe' && Array.isArray(msg.symbols)) {
        client.subscriptions = new Set(msg.symbols.filter((x): x is string => typeof x === 'string'));
      } else if (msg.type === 'unsubscribe' && Array.isArray(msg.symbols)) {
        for (const s of msg.symbols) if (typeof s === 'string') client.subscriptions.delete(s);
      }
    });

    socket.on('close', () => { if (authTimer) clearTimeout(authTimer); clients.delete(client); });
    socket.on('error', () => { if (authTimer) clearTimeout(authTimer); clients.delete(client); });
  });

  // Account updates WebSocket
  fastify.get('/ws/account', { websocket: true }, (socket, _request) => {
    const client: WsClient = { socket, subscriptions: new Set() };
    clients.add(client);
    trackHeartbeat(client);
    let authTimer: NodeJS.Timeout | null = setTimeout(() => {
      // Drop unauthenticated clients after 5s
      if (!client.userId) {
        try { socket.close(1008, 'auth_timeout'); } catch {}
      }
    }, 5000);

    socket.on('message', async (data: Buffer) => {
      try {
        const msg = JSON.parse(data.toString());
        if (msg.type === 'auth' && msg.token) {
          // VULN-002 fix: actually verify the JWT, never trust client-supplied userId/tenantId
          try {
            const decoded = await fastify.jwt.verify(msg.token) as { sub: string; tenantId?: string };
            client.userId = decoded.sub;
            client.tenantId = decoded.tenantId;
            if (authTimer) { clearTimeout(authTimer); authTimer = null; }
            socket.send(JSON.stringify({ type: 'auth_ok' }));
          } catch {
            socket.send(JSON.stringify({ type: 'auth_failed' }));
            try { socket.close(1008, 'auth_failed'); } catch {}
          }
        }
      } catch {
        // ignore malformed messages
      }
    });

    socket.on('close', () => { if (authTimer) clearTimeout(authTimer); clients.delete(client); });
    socket.on('error', () => { if (authTimer) clearTimeout(authTimer); clients.delete(client); });
  });

  // Notifications WebSocket — same JWT auth model as /ws/account
  fastify.get('/ws/notifications', { websocket: true }, (socket, _request) => {
    const client: WsClient = { socket, subscriptions: new Set() };
    clients.add(client);
    trackHeartbeat(client);
    let authTimer: NodeJS.Timeout | null = setTimeout(() => {
      if (!client.userId) { try { socket.close(1008, 'auth_timeout'); } catch {} }
    }, 5000);

    socket.on('message', async (data: Buffer) => {
      try {
        const msg = JSON.parse(data.toString());
        if (msg.type === 'auth' && msg.token) {
          try {
            const decoded = await fastify.jwt.verify(msg.token) as { sub: string; tenantId?: string };
            client.userId = decoded.sub;
            client.tenantId = decoded.tenantId;
            if (authTimer) { clearTimeout(authTimer); authTimer = null; }
            socket.send(JSON.stringify({ type: 'auth_ok' }));
          } catch {
            socket.send(JSON.stringify({ type: 'auth_failed' }));
            try { socket.close(1008, 'auth_failed'); } catch {}
          }
        }
      } catch {
        // ignore malformed messages
      }
    });

    socket.on('close', () => { if (authTimer) clearTimeout(authTimer); clients.delete(client); });
    socket.on('error', () => { if (authTimer) clearTimeout(authTimer); clients.delete(client); });
  });

  // Broadcast each tick as the broker quote of each client's broker. The
  // message is built once per broker per tick.
  priceEngine.on('tick', (tick: PriceTick) => {
    const perTenant = new Map<string, string | null>();
    for (const client of clients) {
      if (!client.tenantId || client.socket.readyState !== WebSocket.OPEN) continue;
      if (!client.subscriptions.has('*') && !client.subscriptions.has(tick.symbol)) continue;
      let msg = perTenant.get(client.tenantId);
      if (msg === undefined) {
        const inst = cachedQuotes(client.tenantId)?.get(tick.symbol);
        msg = inst ? JSON.stringify({ type: 'tick', data: brokerQuote(tick, inst) }) : null;
        perTenant.set(client.tenantId, msg);
      }
      if (msg) client.socket.send(msg);
    }
  });
}

/**
 * Send an account update to a specific user.
 */
export function sendAccountUpdate(userId: string, data: unknown) {
  const msg = JSON.stringify({ type: 'account_update', data });
  for (const client of clients) {
    if (client.userId === userId && client.socket.readyState === WebSocket.OPEN) {
      client.socket.send(msg);
    }
  }
}

/**
 * Send a notification to a specific user.
 */
export function sendNotification(userId: string, data: { type: string; message: string; details?: unknown }) {
  const msg = JSON.stringify({ type: 'notification', data });
  for (const client of clients) {
    if (client.userId === userId && client.socket.readyState === WebSocket.OPEN) {
      client.socket.send(msg);
    }
  }
}
