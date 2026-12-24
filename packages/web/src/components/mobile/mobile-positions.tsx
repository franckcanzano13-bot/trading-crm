'use client';
/**
 * Open positions as cards for the phone terminal (17 Dec 2026). P&L is
 * worked out from the live price like the account bar does; the list itself
 * is loaded by TradingBottomBar, which stays mounted (hidden) on phones.
 */
import { useState } from 'react';
import { tr, trServer } from '@/lib/tr';
import { useAuthStore } from '@/stores/auth-store';
import { useTradingStore } from '@/stores/trading-store';
import { tradingApi } from '@/lib/api';

function decimalsFor(symbol: string) {
  return symbol.includes('JPY') ? 3 : symbol.startsWith('BTC') || symbol.startsWith('ETH') || symbol.startsWith('XAU') ? 2 : 5;
}

export function MobilePositions() {
  const { token, tenantId } = useAuthStore();
  const positions = useTradingStore((s) => s.positions);
  const prices = useTradingStore((s) => s.prices);
  const setPositions = useTradingStore((s) => s.setPositions);
  const [closing, setClosing] = useState<string | null>(null);
  const [error, setError] = useState('');

  const close = async (id: string) => {
    if (!token || !tenantId) return;
    setClosing(id); setError('');
    try {
      await tradingApi.closePosition(token, tenantId, id);
    } catch (err) {
      setError(trServer((err as Error).message));
    }
    try { setPositions(await tradingApi.getPositions(token, tenantId)); } catch { /* keep the list */ }
    setClosing(null);
  };

  if (positions.length === 0) {
    return <p className="px-4 py-10 text-center text-sm text-muted-foreground">{tr('No open positions')}</p>;
  }

  return (
    <div className="p-4 space-y-3">
      {error && <div className="text-xs text-sell bg-sell/10 border border-sell/30 rounded-xl px-3 py-2">{error}</div>}
      {positions.map((pos) => {
        const d = decimalsFor(pos.symbol);
        const open = Number(pos.open_price) / 100000;
        const price = prices.get(pos.symbol);
        const current = price ? (pos.side === 'BUY' ? price.bid : price.ask) : null;
        const dir = pos.side === 'BUY' ? 1 : -1;
        const pnl = current !== null ? (current - open) * pos.volume * (pos.lot_size || 1) * dir : null;
        return (
          <div key={pos.id} className="panel p-4">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2 min-w-0">
                <span className={`text-[10px] font-semibold px-1.5 py-0.5 rounded-md ${pos.side === 'BUY' ? 'bg-buy/10 text-buy' : 'bg-sell/10 text-sell'}`}>
                  {pos.side === 'BUY' ? tr('BUY') : tr('SELL')}
                </span>
                <span className="text-sm font-semibold truncate">{pos.symbol.replace(/([A-Z]{3})([A-Z]{3,})/, '$1/$2')}</span>
                <span className="text-xs text-muted-foreground tabular">{pos.volume} lot</span>
              </div>
              <span className={`text-base font-semibold tabular ${pnl === null ? 'text-muted-foreground' : pnl >= 0 ? 'text-buy' : 'text-sell'}`}>
                {pnl === null ? '—' : `${pnl >= 0 ? '+' : '−'}$${Math.abs(pnl).toFixed(2)}`}
              </span>
            </div>
            <div className="mt-3 flex items-end justify-between gap-3">
              <div className="text-xs text-muted-foreground tabular">
                {tr('Entry')} {open.toFixed(d)} → {current !== null ? current.toFixed(d) : '—'}
                {(pos.stop_loss || pos.take_profit) && (
                  <div className="mt-1">SL {pos.stop_loss ?? '—'} · TP {pos.take_profit ?? '—'}</div>
                )}
              </div>
              <button onClick={() => close(pos.id)} disabled={closing === pos.id}
                className="px-4 py-2 rounded-xl bg-sell/10 text-sell text-sm font-semibold disabled:opacity-50">
                {closing === pos.id ? '…' : tr('Close')}
              </button>
            </div>
          </div>
        );
      })}
    </div>
  );
}
