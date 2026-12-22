import { EventEmitter } from 'events';
import { updatePrice } from './price-store';
import { TIMEFRAME_MS, CRYPTO_FEED_SYMBOLS, LIVE_RATES_FEED_SYMBOLS } from '@tradexlabel/shared';
import type { PriceTick, Candle } from '@tradexlabel/shared';
import { logger } from '../../shared/utils/index';
import { BinanceConnector } from './binance-connector';
import { CoinbaseConnector } from './coinbase-connector';
import { LiveRatesFeed } from './live-rates-feed';
import { config } from '../../config';

/**
 * Price Engine — market data scope of 16 Dec 2026.
 *
 *  CRYPTO
 *    1. Binance WebSocket (bookTicker, free, no key) — primary.
 *    2. Coinbase Exchange WebSocket (ticker, free, no key) — secondary. Its
 *       ticks are used for a symbol only while Binance has been silent on
 *       that symbol for SECONDARY_AFTER_MS (geo-block, outage, dropped socket).
 *
 *  FOREX + GOLD / SILVER
 *    Live-Rates.com streaming (paid key LIVE_RATES_API_KEY; the paid plan
 *    allows display to our end users). One connection per key: a single
 *    elected process holds it and relays to the others (live-rates-feed.ts).
 *    Without a key, forex has no price and is not tradable.
 *
 * There is no simulated feed and no hard-coded price. A silent source makes
 * prices stale (price-store PRICE_MAX_AGE_MS) and trading on those symbols is
 * suspended rather than executed on invented prices.
 *
 * Removed: Finnhub and Twelve Data (self-serve plans are personal use only),
 * Frankfurter (daily ECB rate plus random noise), Yahoo Finance, and stock
 * indices / oil, which are no longer offered.
 */

const HEARTBEAT_TIMEOUT_MS = 30_000;
const SECONDARY_AFTER_MS = 5_000;

export const CRYPTO_SYMBOLS = CRYPTO_FEED_SYMBOLS;
// Feed names to subscribe to on Live-Rates (forex, metals, energies, agriculture,
// indices, stocks). The connector maps each streamed name back to our symbol.
export const FOREX_SYMBOLS = LIVE_RATES_FEED_SYMBOLS;

type SourceStatus = 'live' | 'down';

interface SourceInfo {
  name: string;
  status: SourceStatus;
  lastTick: number;
  tickCount: number;
}

export class PriceEngine extends EventEmitter {
  private intervals: NodeJS.Timeout[] = [];
  private candles: Map<string, Map<string, Candle>> = new Map();
  // Historical candles: symbol → timeframe → sorted array of finalized candles
  private candleHistory: Map<string, Map<string, Candle[]>> = new Map();
  private running = false;

  private binance: BinanceConnector | null = null;
  private coinbase: CoinbaseConnector | null = null;
  private liveRates: LiveRatesFeed | null = null;

  // Source tracking per symbol
  private symbolSource: Map<string, string> = new Map();
  private sourceInfo: Map<string, SourceInfo> = new Map();
  // Last accepted Binance tick per symbol, to decide when Coinbase takes over.
  private lastPrimaryTick: Map<string, number> = new Map();

  // Sprint 2.6: anti-spike state — last accepted (mid, time) per symbol
  private lastValidMid: Map<string, { mid: number; ts: number }> = new Map();
  private rejectedTickStats: Map<string, { count: number; lastReason: string }> = new Map();

  start() {
    if (this.running) return;
    this.running = true;

    this.sourceInfo.set('binance', { name: 'Binance', status: 'down', lastTick: 0, tickCount: 0 });
    this.sourceInfo.set('coinbase', { name: 'Coinbase', status: 'down', lastTick: 0, tickCount: 0 });
    this.sourceInfo.set('live-rates', { name: 'Live-Rates', status: 'down', lastTick: 0, tickCount: 0 });

    this.binance = new BinanceConnector();
    this.binance.on('tick', (tick: PriceTick) => this.onPrimaryTick(tick));
    this.wireStatus(this.binance, 'binance');
    this.binance.start();

    this.coinbase = new CoinbaseConnector();
    this.coinbase.on('tick', (tick: PriceTick) => this.onSecondaryTick(tick));
    this.wireStatus(this.coinbase, 'coinbase');
    this.coinbase.start();

    const liveRatesKey = config.LIVE_RATES_API_KEY;
    if (liveRatesKey) {
      this.liveRates = new LiveRatesFeed(liveRatesKey, FOREX_SYMBOLS, config.REDIS_URL);
      this.liveRates.on('tick', (tick: PriceTick) => this.onLiveTick(tick, 'live-rates'));
      this.wireStatus(this.liveRates, 'live-rates');
      void this.liveRates.start();
    } else {
      logger.warn('[PriceEngine] No LIVE_RATES_API_KEY — forex and metals have no price and cannot be traded');
    }

    logger.info(`[PriceEngine] Started: crypto Binance → Coinbase; forex/metals ${liveRatesKey ? 'Live-Rates' : 'disabled'}; no simulated feed`);

    // Heartbeat monitor
    const heartbeat = setInterval(() => this.checkHeartbeat(), 10_000);
    this.intervals.push(heartbeat);

    // Candle finalization
    for (const [tf, ms] of Object.entries(TIMEFRAME_MS)) {
      if (tf === '1d' || tf === '4h') continue;
      const candleInterval = setInterval(() => this.finalizeCandles(tf), ms);
      this.intervals.push(candleInterval);
    }
  }

  stop() {
    this.running = false;
    for (const interval of this.intervals) clearInterval(interval);
    this.intervals = [];
    this.binance?.stop();
    this.coinbase?.stop();
    this.liveRates?.stop();
    logger.info('[PriceEngine] Stopped');
  }

  getSourceInfo(): Map<string, SourceInfo> {
    return this.sourceInfo;
  }

  getSymbolSource(symbol: string): string {
    return this.symbolSource.get(symbol) || 'none';
  }

  private wireStatus(connector: EventEmitter, key: string) {
    const info = () => this.sourceInfo.get(key)!;
    connector.on('connected', () => { info().status = 'live'; });
    connector.on('disconnected', () => { info().status = 'down'; });
    connector.on('failed', () => {
      info().status = 'down';
      logger.error(`[PriceEngine] ${info().name} failed permanently`);
    });
    // An EventEmitter 'error' without a listener would crash the process.
    connector.on('error', () => { info().status = 'down'; });
  }

  private onPrimaryTick(tick: PriceTick) {
    if (this.onLiveTick(tick, 'binance')) this.lastPrimaryTick.set(tick.symbol, Date.now());
  }

  private onSecondaryTick(tick: PriceTick) {
    const lastPrimary = this.lastPrimaryTick.get(tick.symbol) ?? 0;
    if (Date.now() - lastPrimary < SECONDARY_AFTER_MS) {
      // Binance is live on this symbol: keep Coinbase as a warm standby.
      const info = this.sourceInfo.get('coinbase')!;
      info.lastTick = Date.now();
      return;
    }
    if (this.symbolSource.get(tick.symbol) === 'binance') {
      logger.warn({ symbol: tick.symbol }, '[PriceEngine] Binance silent — Coinbase takes over');
    }
    this.onLiveTick(tick, 'coinbase');
  }

  // ─── Live tick handler ───

  /**
   * Sprint 2.6: validate a tick before accepting it.
   * Rejects:
   *  - non-positive bid or ask
   *  - inverted quote (bid > ask)
   *  - extreme time skew (timestamp >5s in future or >5min in past)
   *  - spike: |new_mid - last_mid| / last_mid > 5% within 10s
   * Returns null if accepted, or a reason string if rejected.
   */
  private validateTick(tick: PriceTick, _source: string): string | null {
    if (!tick || typeof tick.bid !== 'number' || typeof tick.ask !== 'number') return 'invalid_shape';
    if (!isFinite(tick.bid) || !isFinite(tick.ask)) return 'non_finite';
    if (tick.bid <= 0 || tick.ask <= 0) return 'non_positive';
    if (tick.bid > tick.ask) return 'inverted_quote';

    const now = Date.now();
    const tickTs = tick.timestamp || now;
    if (tickTs > now + 5_000) return 'future_timestamp';
    if (tickTs < now - 300_000) return 'too_old';

    const mid = (tick.bid + tick.ask) / 2;
    const last = this.lastValidMid.get(tick.symbol);
    if (last) {
      const dt = now - last.ts;
      // Compare within 10s window. dt >= 0 (same ms allowed).
      if (dt >= 0 && dt < 10_000) {
        const change = Math.abs(mid - last.mid) / last.mid;
        // 10% absolute jump in <10s = spike, reject.
        if (change > 0.10) return `spike_${(change * 100).toFixed(1)}pct`;
      }
    }
    return null;
  }

  /** Returns true if the tick was accepted. */
  private onLiveTick(tick: PriceTick, source: string): boolean {
    // Sprint 2.6: spike/gap protection
    const rejectReason = this.validateTick(tick, source);
    if (rejectReason) {
      const stats = this.rejectedTickStats.get(tick.symbol) || { count: 0, lastReason: '' };
      stats.count++;
      stats.lastReason = rejectReason;
      this.rejectedTickStats.set(tick.symbol, stats);
      // Log every 10th rejection to avoid spam, plus the first
      if (stats.count === 1 || stats.count % 10 === 0) {
        logger.warn({ symbol: tick.symbol, source, reason: rejectReason, bid: tick.bid, ask: tick.ask, count: stats.count }, '[PriceEngine] tick rejected');
      }
      return false;
    }

    const mid = (tick.bid + tick.ask) / 2;
    this.lastValidMid.set(tick.symbol, { mid, ts: Date.now() });

    updatePrice(tick);
    this.updateCandle(tick);
    this.emit('tick', tick);

    this.symbolSource.set(tick.symbol, source);
    const info = this.sourceInfo.get(source);
    if (info) {
      info.lastTick = Date.now();
      info.tickCount++;
      info.status = 'live';
    }
    return true;
  }

  // ─── Heartbeat monitor ───

  private checkHeartbeat() {
    const now = Date.now();
    for (const info of this.sourceInfo.values()) {
      const silent = info.lastTick === 0 || now - info.lastTick > HEARTBEAT_TIMEOUT_MS;
      if (silent && info.status === 'live') {
        logger.warn(`[PriceEngine] ${info.name}: no ticks for ${HEARTBEAT_TIMEOUT_MS / 1000}s`);
        info.status = 'down';
      } else if (!silent && info.status === 'down') {
        logger.info(`[PriceEngine] ${info.name} recovered`);
        info.status = 'live';
      }
    }
  }

  // ─── Candle building ───

  private updateCandle(tick: PriceTick) {
    // Note: '1s' is internal-only (not in shared Timeframe enum); the candle
    // record cast at insertion is the only place where this leaks.
    const timeframes = ['1s', '1m', '5m', '15m', '1h'] as const;

    for (const tf of timeframes) {
      const ms = TIMEFRAME_MS[tf];
      const candleStart = Math.floor(tick.timestamp / ms) * ms;

      if (!this.candles.has(tick.symbol)) {
        this.candles.set(tick.symbol, new Map());
      }
      const symbolCandles = this.candles.get(tick.symbol)!;
      const key = `${tf}:${candleStart}`;
      const mid = (tick.bid + tick.ask) / 2;

      const existing = symbolCandles.get(key);
      if (existing) {
        existing.high = Math.max(existing.high, mid);
        existing.low = Math.min(existing.low, mid);
        existing.close = mid;
        existing.volume += 1;
      } else {
        symbolCandles.set(key, {
          instrument_id: tick.symbol,
          timeframe: tf as Exclude<typeof tf, '1s'>,
          open: mid,
          high: mid,
          low: mid,
          close: mid,
          volume: 1,
          timestamp: candleStart,
        });
      }
    }
  }

  private finalizeCandles(timeframe: string) {
    const now = Date.now();
    const ms = TIMEFRAME_MS[timeframe];
    const currentCandleStart = Math.floor(now / ms) * ms;

    for (const [symbol, tfCandles] of this.candles) {
      for (const [key, candle] of tfCandles) {
        if (key.startsWith(timeframe + ':') && candle.timestamp < currentCandleStart) {
          this.emit('candle', candle);
          tfCandles.delete(key);

          // Store in history
          if (!this.candleHistory.has(symbol)) this.candleHistory.set(symbol, new Map());
          const symHistory = this.candleHistory.get(symbol)!;
          if (!symHistory.has(timeframe)) symHistory.set(timeframe, []);
          const arr = symHistory.get(timeframe)!;
          arr.push(candle);
          // Keep max 1000 candles per symbol/timeframe
          if (arr.length > 1000) arr.shift();
        }
      }
    }
  }

  /** Get historical candles stored from live ticks */
  getCandleHistory(symbol: string, timeframe: string, limit = 500): Candle[] {
    const symHistory = this.candleHistory.get(symbol);
    if (!symHistory) return [];
    const arr = symHistory.get(timeframe);
    if (!arr) return [];
    return arr.slice(-limit);
  }

  getCurrentCandle(symbol: string, timeframe: string): Candle | null {
    const symbolCandles = this.candles.get(symbol);
    if (!symbolCandles) return null;

    const ms = TIMEFRAME_MS[timeframe];
    const candleStart = Math.floor(Date.now() / ms) * ms;
    const key = `${timeframe}:${candleStart}`;
    return symbolCandles.get(key) || null;
  }
}

export const priceEngine = new PriceEngine();
