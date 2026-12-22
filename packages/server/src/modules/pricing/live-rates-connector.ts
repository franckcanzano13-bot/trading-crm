import { EventEmitter } from 'events';
import { io, Socket } from 'socket.io-client';
import { logger } from '../../shared/utils/index';
import { LIVE_RATES_FEED_TO_SYMBOL } from '@tradexlabel/shared';
import type { PriceTick } from '@tradexlabel/shared';

/**
 * Market data scope (16 Dec 2026) — forex and precious metals.
 *
 * Live-Rates.com streaming API (socket.io). Paid plans allow displaying the
 * data to our own end users (ToS "Data Use & Display"); the raw feed must not
 * be resold or relayed as a data feed to third parties.
 *
 * Protocol (https://github.com/Live-Rates/live-rates.com#streaming-api):
 *   connect → emit 'instruments' (array) → emit 'key' → listen on 'rates'.
 *   'rates' payload is a JSON string: { info } | { error } | a quote
 *   { currency: "EURUSD", bid, ask, high, low, open, close, timestamp }.
 *
 * Only ONE connection per key is allowed: a second one drops the first. The
 * price engine therefore runs this connector in a single elected process and
 * relays the ticks to the others (see live-rates-feed.ts).
 *
 * Events: 'tick', 'connected', 'disconnected', 'failed' (bad/expired key or
 * kicked by another connection), 'error'.
 */
export type LiveRatesMessage =
  | { kind: 'info'; info: string }
  | { kind: 'error'; error: string }
  | { kind: 'tick'; tick: PriceTick }
  | { kind: 'ignore' };

/** Parse one 'rates' payload (a JSON string, or an object from older servers). */
export function parseLiveRatesMessage(raw: unknown, now = Date.now()): LiveRatesMessage {
  let msg: Record<string, unknown>;
  try {
    msg = typeof raw === 'string' ? JSON.parse(raw) : (raw as Record<string, unknown>);
  } catch {
    return { kind: 'ignore' };
  }
  if (!msg || typeof msg !== 'object') return { kind: 'ignore' };
  if (typeof msg.error === 'string') return { kind: 'error', error: msg.error };
  if (typeof msg.info === 'string') return { kind: 'info', info: msg.info };
  const symbol = typeof msg.currency === 'string' ? msg.currency.replace('/', '') : '';
  const bid = Number(msg.bid);
  const ask = Number(msg.ask);
  if (!symbol || !(bid > 0) || !(ask > 0) || bid > ask) return { kind: 'ignore' };
  // Stamp on receipt so freshness reflects when we last heard from the feed.
  return { kind: 'tick', tick: { symbol, bid, ask, timestamp: now } };
}

export class LiveRatesConnector extends EventEmitter {
  private socket: Socket | null = null;
  private connected = false;

  constructor(
    private readonly apiKey: string,
    private readonly symbols: string[],
    private readonly url = process.env.LIVE_RATES_WS_URL || 'https://wss.live-rates.com',
  ) {
    super();
  }

  get isConnected() { return this.connected; }

  start() {
    if (this.socket) return;
    const socket = io(this.url, {
      transports: ['websocket'],
      reconnection: true,
      reconnectionDelay: 1_000,
      reconnectionDelayMax: 30_000,
    });
    this.socket = socket;

    socket.on('connect', () => {
      socket.emit('instruments', this.symbols);
      socket.emit('key', this.apiKey);
    });

    socket.on('rates', (raw: unknown) => {
      const m = parseLiveRatesMessage(raw);
      if (m.kind === 'error') {
        // Wrong/expired key, or another connection with this key took over.
        logger.error({ error: m.error }, '[LiveRates] feed refused');
        this.connected = false;
        this.emit('failed', m.error);
      } else if (m.kind === 'info') {
        logger.info({ info: m.info }, '[LiveRates] connected');
        this.connected = true;
        this.emit('connected');
      } else if (m.kind === 'tick') {
        // The stream's `currency` (slash-free) is the feed name; map it to our
        // internal symbol (identity for forex/metals, e.g. AAPL.us → AAPL).
        const internal = LIVE_RATES_FEED_TO_SYMBOL[m.tick.symbol] ?? m.tick.symbol;
        this.emit('tick', internal === m.tick.symbol ? m.tick : { ...m.tick, symbol: internal });
      }
    });

    socket.on('disconnect', (reason) => {
      this.connected = false;
      logger.warn({ reason }, '[LiveRates] disconnected');
      this.emit('disconnected');
    });

    socket.on('connect_error', (err) => {
      this.connected = false;
      this.emit('error', err);
    });
  }

  stop() {
    this.connected = false;
    if (this.socket) {
      this.socket.removeAllListeners();
      this.socket.disconnect();
      this.socket = null;
    }
  }
}
