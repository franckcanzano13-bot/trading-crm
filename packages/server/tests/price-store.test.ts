import { describe, it, expect } from 'vitest';
import { getCurrentPrice, updatePrice, getAllPrices, staleSymbols, isFresh, PRICE_MAX_AGE_MS } from '../src/modules/pricing/price-store';

/**
 * Market data scope (16 Dec 2026): no hard-coded default prices, and a quote
 * is only usable while fresh. A zero quote means "no price, do not trade".
 */
describe('Price Store', () => {
  it('has no default prices: an unpriced symbol returns a zero quote', () => {
    const p = getCurrentPrice('EURUSD-never-ticked');
    expect(p.bid).toBe(0);
    expect(p.ask).toBe(0);
  });

  it('returns a fresh quote as received', () => {
    updatePrice({ symbol: 'EURUSD', bid: 1.1000, ask: 1.1002, timestamp: Date.now() });
    const price = getCurrentPrice('EURUSD');
    expect(price.bid).toBe(1.1000);
    expect(price.ask).toBe(1.1002);
  });

  it('a quote older than PRICE_MAX_AGE_MS is no longer tradable', () => {
    updatePrice({ symbol: 'GBPUSD', bid: 1.27, ask: 1.2702, timestamp: Date.now() - PRICE_MAX_AGE_MS - 1 });
    const p = getCurrentPrice('GBPUSD');
    expect(p.bid).toBe(0);
    expect(p.ask).toBe(0);
    expect(staleSymbols(['EURUSD', 'GBPUSD', 'USDJPY'])).toEqual(['GBPUSD', 'USDJPY']);
  });

  it('getAllPrices keeps last known quotes for display, flagged stale', () => {
    const all = getAllPrices();
    expect(all.find((p) => p.symbol === 'EURUSD')?.stale).toBe(false);
    expect(all.find((p) => p.symbol === 'GBPUSD')?.stale).toBe(true);
  });

  it('isFresh rejects zero or inverted-free nonsense quotes', () => {
    expect(isFresh({ symbol: 'X', bid: 0, ask: 1, timestamp: Date.now() })).toBe(false);
    expect(isFresh(undefined)).toBe(false);
  });
});
