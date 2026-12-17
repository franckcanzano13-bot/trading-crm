/**
 * Broker trading settings (tenant.config.trading), 16 Dec 2026.
 *
 * Set at broker creation and editable by the superadmin, they were stored but
 * never read: stop-out was hard-coded at 50 %, leverage and position limits
 * were not enforced. They are now parsed here (with safe defaults and bounds)
 * and applied by the order engine, the instrument list and the position
 * monitor.
 */
import { prisma } from './database/prisma';

export interface TradingSettings {
  /** Leverage of new client accounts. */
  default_leverage: number;
  /** Ceiling on any account's leverage, before the country × instrument caps. */
  max_leverage: number;
  /** Margin level (%) at which the client is warned. */
  margin_call_level: number;
  /** Margin level (%) at which positions are closed, worst first. */
  stop_out_level: number;
  /** Open positions + pending orders per client. */
  max_positions: number;
  /** Lots per order. */
  max_volume_per_trade: number;
}

export const DEFAULT_TRADING_SETTINGS: TradingSettings = {
  default_leverage: 100,
  max_leverage: 500,
  margin_call_level: 100,
  stop_out_level: 50,
  max_positions: 100,
  max_volume_per_trade: 50,
};

function num(v: unknown, min: number, max: number, fallback: number): number {
  const n = typeof v === 'number' ? v : typeof v === 'string' && v.trim() !== '' ? Number(v) : NaN;
  return Number.isFinite(n) && n >= min && n <= max ? n : fallback;
}

/** Parse tenant.config (JSON string or object). Invalid values fall back to the defaults. */
export function parseTradingSettings(config: unknown): TradingSettings {
  let obj: unknown = config;
  if (typeof config === 'string') {
    try { obj = JSON.parse(config); } catch { obj = {}; }
  }
  const t = (obj && typeof obj === 'object' ? (obj as { trading?: Record<string, unknown> }).trading : undefined) ?? {};
  const d = DEFAULT_TRADING_SETTINGS;
  const max_leverage = num(t.max_leverage, 1, 1000, d.max_leverage);
  const stop_out_level = num(t.stop_out_level, 0, 100, d.stop_out_level);
  return {
    max_leverage,
    default_leverage: Math.min(num(t.default_leverage, 1, 1000, d.default_leverage), max_leverage),
    stop_out_level,
    // A margin call below the stop-out would never be seen.
    margin_call_level: Math.max(num(t.margin_call_level, 0, 1000, d.margin_call_level), stop_out_level),
    max_positions: Math.floor(num(t.max_positions, 1, 100_000, d.max_positions)),
    max_volume_per_trade: num(t.max_volume_per_trade, 0.01, 10_000, d.max_volume_per_trade),
  };
}

const CACHE_MS = 30_000;
const cache = new Map<string, { at: number; settings: TradingSettings }>();

/** Settings of a broker, cached 30 s (the position monitor reads them every tick). */
export async function getTradingSettings(tenantId: string): Promise<TradingSettings> {
  const hit = cache.get(tenantId);
  if (hit && Date.now() - hit.at < CACHE_MS) return hit.settings;
  const tenant = await prisma.tenant.findUnique({ where: { id: tenantId }, select: { config: true } });
  const settings = parseTradingSettings(tenant?.config ?? '{}');
  cache.set(tenantId, { at: Date.now(), settings });
  return settings;
}

/** For tests and after a superadmin edit. */
export function invalidateTradingSettings(tenantId?: string) {
  if (tenantId) cache.delete(tenantId); else cache.clear();
}
