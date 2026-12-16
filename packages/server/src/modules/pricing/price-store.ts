import type { PriceTick } from '@tradexlabel/shared';

/**
 * In-memory price store, fed by the price engine.
 *
 * Crypto-only platform (16 Dec 2026): no hard-coded default prices and no
 * simulated feed any more. Before, every symbol started at a fixed price
 * (BTC 67 500 while the market was ~43 800) and a mock random walk took over
 * when sources dropped, so orders, SL/TP and liquidations could run on
 * invented prices.
 *
 * Now a price is only usable while it is fresh: getCurrentPrice() returns a
 * zero quote when the last tick is older than PRICE_MAX_AGE_MS. Every
 * consumer already treats bid = ask = 0 as "no price": order execution is
 * refused (PRICE_UNAVAILABLE) and the position monitor skips SL/TP, pending
 * orders and liquidation for that symbol until prices come back.
 */
const prices = new Map<string, PriceTick>();

/** A tick older than this is not tradable. Overridable for ops via env. */
export const PRICE_MAX_AGE_MS = Number(process.env.PRICE_MAX_AGE_MS) > 0
  ? Number(process.env.PRICE_MAX_AGE_MS)
  : 15_000;

export class PriceUnavailableError extends Error {
  readonly code = 'PRICE_UNAVAILABLE';
  constructor(symbol: string) {
    super(`No live price for ${symbol}: trading is suspended until the market data feed recovers`);
    this.name = 'PriceUnavailableError';
  }
}

export function isFresh(tick: PriceTick | undefined, now = Date.now()): tick is PriceTick {
  return !!tick && tick.bid > 0 && tick.ask > 0 && now - tick.timestamp <= PRICE_MAX_AGE_MS;
}

/** Last fresh quote for a symbol, or a zero quote if none (unknown or stale). */
export function getCurrentPrice(symbol: string): PriceTick {
  const p = prices.get(symbol);
  if (isFresh(p)) return p;
  return { symbol, bid: 0, ask: 0, timestamp: Date.now() };
}

export function updatePrice(tick: PriceTick): void {
  prices.set(tick.symbol, tick);
}

/** Every last known quote, fresh or not, with a `stale` flag for display. */
export function getAllPrices(): Array<PriceTick & { stale: boolean }> {
  const now = Date.now();
  return Array.from(prices.values(), (t) => ({ ...t, stale: !isFresh(t, now) }));
}

/** Symbols whose last quote is missing or stale among the given list. */
export function staleSymbols(symbols: string[], now = Date.now()): string[] {
  return symbols.filter((s) => !isFresh(prices.get(s), now));
}

export function getPriceMap(): Map<string, PriceTick> {
  return prices;
}
