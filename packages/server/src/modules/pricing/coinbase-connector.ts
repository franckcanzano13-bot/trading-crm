import { EventEmitter } from 'events';
import WebSocket from 'ws';
import { detachSocket, isPermanentUpgradeFailure } from './ws-utils';
import { logger } from '../../shared/utils/index';
import type { PriceTick } from '@tradexlabel/shared';

/**
 * Crypto-only platform (16 Dec 2026) — secondary real-time crypto source.
 *
 * Coinbase Exchange public WebSocket, `ticker` channel: best bid / best ask on
 * every trade. No API key. Used by the price engine only for symbols whose
 * Binance feed has gone quiet (Binance geo-blocks some hosting regions with
 * HTTP 451, and any single feed can drop).
 *
 * Same event contract as BinanceConnector: 'tick', 'connected',
 * 'disconnected', 'failed', 'error'.
 */

// Coinbase product id → internal symbol
const COINBASE_TO_INTERNAL: Record<string, string> = {
  'BTC-USD': 'BTCUSD',
  'ETH-USD': 'ETHUSD',
  'XRP-USD': 'XRPUSD',
  'SOL-USD': 'SOLUSD',
  'ADA-USD': 'ADAUSD',
  'DOGE-USD': 'DOGEUSD',
  'LTC-USD': 'LTCUSD',
  'BCH-USD': 'BCHUSD',
  'LINK-USD': 'LINKUSD',
  'DOT-USD': 'DOTUSD',
  'AVAX-USD': 'AVAXUSD',
  'XLM-USD': 'XLMUSD',
  'UNI-USD': 'UNIUSD',
  'ATOM-USD': 'ATOMUSD',
  'ETC-USD': 'ETCUSD',
  'AAVE-USD': 'AAVEUSD',
  'ALGO-USD': 'ALGOUSD',
  'FIL-USD': 'FILUSD',
  'NEAR-USD': 'NEARUSD',
  'APT-USD': 'APTUSD',
  'ARB-USD': 'ARBUSD',
  'OP-USD': 'OPUSD',
  'INJ-USD': 'INJUSD',
  'SUI-USD': 'SUIUSD',
};

const URL = 'wss://ws-feed.exchange.coinbase.com';

export class CoinbaseConnector extends EventEmitter {
  private ws: WebSocket | null = null;
  private reconnectTimer: NodeJS.Timeout | null = null;
  private reconnectAttempts = 0;
  private givenUp = false;
  private connected = false;
  private stopped = false;

  get isConnected() { return this.connected; }
  get symbols() { return Object.values(COINBASE_TO_INTERNAL); }

  start() {
    this.stopped = false;
    this.connect();
  }

  stop() {
    this.stopped = true;
    this.connected = false;
    if (this.reconnectTimer) clearTimeout(this.reconnectTimer);
    if (this.ws) {
      detachSocket(this.ws);
      this.ws = null;
    }
    logger.info('[Coinbase] Connector stopped');
  }

  private connect() {
    if (this.ws) detachSocket(this.ws);
    this.ws = new WebSocket(URL);

    this.ws.on('unexpected-response', (_req, res) => {
      const status = res.statusCode;
      logger.error({ status }, '[Coinbase] WebSocket upgrade refused (HTTP %s)', status);
      this.connected = false;
      detachSocket(this.ws);
      this.ws = null;
      if (isPermanentUpgradeFailure(status)) {
        this.givenUp = true;
        this.emit('failed');
        return;
      }
      this.scheduleReconnect();
    });

    this.ws.on('open', () => {
      this.connected = true;
      this.reconnectAttempts = 0;
      this.ws?.send(JSON.stringify({
        type: 'subscribe',
        product_ids: Object.keys(COINBASE_TO_INTERNAL),
        channels: ['ticker'],
      }));
      logger.info('[Coinbase] WebSocket connected (secondary crypto prices)');
      this.emit('connected');
    });

    this.ws.on('message', (data: Buffer) => {
      try {
        const msg = JSON.parse(data.toString()) as { type?: string; product_id?: string; best_bid?: string; best_ask?: string };
        if (msg.type !== 'ticker' || !msg.product_id) return;
        const internal = COINBASE_TO_INTERNAL[msg.product_id];
        if (!internal) return;
        const bid = Number(msg.best_bid);
        const ask = Number(msg.best_ask);
        if (!bid || !ask || bid <= 0 || ask <= 0) return;
        const tick: PriceTick = { symbol: internal, bid, ask, timestamp: Date.now() };
        this.emit('tick', tick);
      } catch {
        // Ignore parse errors
      }
    });

    this.ws.on('close', () => {
      this.connected = false;
      logger.warn('[Coinbase] WebSocket disconnected');
      this.emit('disconnected');
      this.scheduleReconnect();
    });

    this.ws.on('error', (err: Error) => {
      logger.error({ err: err.message }, '[Coinbase] WebSocket error');
      this.connected = false;
      this.emit('error', err);
    });
  }

  private scheduleReconnect() {
    if (this.givenUp || this.stopped) return;
    // Crypto-only: never stop retrying (prices are the product). Back off to 30 s.
    const delay = Math.min(1000 * Math.pow(2, this.reconnectAttempts), 30_000);
    this.reconnectAttempts++;
    this.reconnectTimer = setTimeout(() => this.connect(), delay);
  }
}
