import type { PriceTick } from '@tradexlabel/shared';
import { getCurrentPrice } from './price-store';

/**
 * The broker's quote: the market quote widened by the broker's spread markup
 * (instrument.spread_markup, in pips), half on each side.
 *
 * Used for EVERYTHING the client sees or gets (16 Dec 2026): the live price
 * stream, market and pending order fills, manual closes, SL/TP and trailing
 * triggers, and stop-out valuation. Before, the markup was applied only to
 * market-order opens, so the price shown to the client was not the price it
 * traded at, pending orders filled at the raw price, and closes ignored the
 * markup (the broker earned half the spread it configured).
 *
 * A zero (stale / missing) quote stays zero, so "no price" still means
 * "do not trade".
 */
export interface QuotedInstrument {
  symbol: string;
  pip_size: number;
  spread_markup?: number | null;
}

export function brokerQuote<T extends { bid: number; ask: number }>(tick: T, instrument: Pick<QuotedInstrument, 'pip_size' | 'spread_markup'>): T {
  if (!(tick.bid > 0) || !(tick.ask > 0)) return tick;
  const half = ((instrument.spread_markup ?? 0) * instrument.pip_size) / 2;
  if (!(half > 0)) return tick;
  return { ...tick, bid: tick.bid - half, ask: tick.ask + half };
}

/** Fresh broker quote for an instrument, or a zero quote if the market price is stale. */
export function getBrokerPrice(instrument: QuotedInstrument): PriceTick {
  return brokerQuote(getCurrentPrice(instrument.symbol), instrument);
}
