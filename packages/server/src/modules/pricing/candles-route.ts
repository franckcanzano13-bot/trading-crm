import { FastifyInstance } from 'fastify';
import { CRYPTO_FEED_SYMBOLS } from '@tradexlabel/shared';
import { logger } from '../../shared/utils/index';
import { priceEngine } from './price-engine';

/**
 * GET /api/v1/candles?symbol=BTCUSD&timeframe=1h&limit=500
 *
 * Market data scope (16 Dec 2026):
 *  - Crypto: Binance klines, then Coinbase Exchange candles (Binance is
 *    geo-blocked in some hosting regions), then candles built from live ticks.
 *  - Forex and metals: candles built from the live Live-Rates ticks held by
 *    the price engine. Live-Rates has no intraday history API, so after a
 *    restart a forex chart starts empty and fills as ticks arrive.
 *
 * Yahoo Finance, Finnhub and Twelve Data were removed: their free tiers do not
 * allow showing the data to our clients.
 */

const CRYPTO_SYMBOLS = new Set(CRYPTO_FEED_SYMBOLS);

const BINANCE_INTERVALS: Record<string, string> = {
  '1s': '1s', '1m': '1m', '5m': '5m', '15m': '15m', '1h': '1h', '4h': '4h', '1d': '1d',
};

// Coinbase granularity in seconds (no 4h: built from 1h).
const COINBASE_GRANULARITY: Record<string, number> = {
  '1m': 60, '5m': 300, '15m': 900, '1h': 3600, '4h': 3600, '1d': 86400,
};

interface CandleData {
  time: number;
  open: number;
  high: number;
  low: number;
  close: number;
  volume?: number;
}

async function fetchBinanceCandles(symbol: string, timeframe: string, limit: number): Promise<CandleData[]> {
  const interval = BINANCE_INTERVALS[timeframe];
  if (!interval) return [];
  const pair = symbol.replace('USD', 'USDT');
  const res = await fetch(`https://api.binance.com/api/v3/klines?symbol=${pair}&interval=${interval}&limit=${limit}`);
  if (!res.ok) { logger.warn(`[Candles] Binance ${res.status} for ${pair}`); return []; }
  const data = await res.json() as Array<[number, string, string, string, string, string, ...unknown[]]>;
  return data.map((k) => ({
    time: Math.floor(k[0] / 1000),
    open: parseFloat(k[1]),
    high: parseFloat(k[2]),
    low: parseFloat(k[3]),
    close: parseFloat(k[4]),
    volume: parseFloat(k[5]),
  }));
}

async function fetchCoinbaseCandles(symbol: string, timeframe: string, limit: number): Promise<CandleData[]> {
  const granularity = COINBASE_GRANULARITY[timeframe];
  if (!granularity) return [];
  const product = `${symbol.replace('USD', '')}-USD`;
  const res = await fetch(`https://api.exchange.coinbase.com/products/${product}/candles?granularity=${granularity}`, {
    headers: { 'User-Agent': 'tradexlabel-candles' },
  });
  if (!res.ok) { logger.warn(`[Candles] Coinbase ${res.status} for ${product}`); return []; }
  // [time, low, high, open, close, volume], newest first
  const rows = await res.json() as Array<[number, number, number, number, number, number]>;
  let candles: CandleData[] = rows
    .map(([time, low, high, open, close, volume]) => ({ time, open, high, low, close, volume }))
    .sort((a, b) => a.time - b.time);
  if (timeframe === '4h') candles = aggregate(candles, 4 * 3600);
  return candles.slice(-limit);
}

function aggregate(candles: CandleData[], bucketSeconds: number): CandleData[] {
  const buckets = new Map<number, CandleData>();
  for (const c of candles) {
    const t = Math.floor(c.time / bucketSeconds) * bucketSeconds;
    const b = buckets.get(t);
    if (!b) buckets.set(t, { ...c, time: t });
    else {
      b.high = Math.max(b.high, c.high);
      b.low = Math.min(b.low, c.low);
      b.close = c.close;
      b.volume = (b.volume || 0) + (c.volume || 0);
    }
  }
  return Array.from(buckets.values()).sort((a, b) => a.time - b.time);
}

function liveTickCandles(symbol: string, timeframe: string, limit: number): CandleData[] {
  const history = priceEngine.getCandleHistory(symbol, timeframe, limit);
  const current = priceEngine.getCurrentCandle(symbol, timeframe);
  const all = current ? [...history, current] : history;
  return all.slice(-limit).map((c) => ({
    time: Math.floor(c.timestamp / 1000), // ms → seconds
    open: c.open,
    high: c.high,
    low: c.low,
    close: c.close,
    volume: c.volume,
  }));
}

export async function candlesRoute(fastify: FastifyInstance) {
  fastify.get<{
    Querystring: { symbol?: string; timeframe?: string; limit?: string };
  }>('/api/v1/candles', async (request, reply) => {
    const symbol = (request.query.symbol || 'BTCUSD').toUpperCase();
    const timeframe = request.query.timeframe || '1h';
    const limit = Math.min(Math.max(parseInt(request.query.limit || '500', 10) || 500, 1), 1000);

    let candles: CandleData[] = [];
    if (CRYPTO_SYMBOLS.has(symbol)) {
      try {
        candles = await fetchBinanceCandles(symbol, timeframe, limit);
        if (candles.length === 0) candles = await fetchCoinbaseCandles(symbol, timeframe, limit);
      } catch (err) {
        logger.error(`[Candles] Fetch error for ${symbol}: ${err instanceof Error ? err.message : String(err)}`);
      }
    }
    if (candles.length === 0) candles = liveTickCandles(symbol, timeframe, limit);

    return reply.send({ symbol, timeframe, count: candles.length, candles });
  });
}
