'use client';
import { useTradingStore, ChartLayout, ChartTile } from '@/stores/trading-store';
import { TradingChart } from './trading-chart';
import { tr } from '@/lib/tr';

const LAYOUT_SHAPE: Record<Exclude<ChartLayout, 'single'>, { cols: number; rows: number; count: number }> = {
  'split-v': { cols: 2, rows: 1, count: 2 },
  'split-h': { cols: 1, rows: 2, count: 2 },
  'triple-v': { cols: 3, rows: 1, count: 3 },
  'triple-h': { cols: 1, rows: 3, count: 3 },
  'quad': { cols: 2, rows: 2, count: 4 },
};

const TF = ['1m', '5m', '15m', '1h', '4h', '1d'] as const;

interface Props {
  layout: ChartLayout;
  tiles: ChartTile[];
  // Values passed to the tile bound to the global active symbol/timeframe so
  // SL / TP / Open-price lines show on the chart the trader is acting on.
  activeSymbol: string;
  activeTimeframe: string;
  openPrice?: number | null;
  stopLoss?: number | null;
  takeProfit?: number | null;
  tradeSide?: 'BUY' | 'SELL' | null;
}

export function MultiChartGrid({
  layout, tiles,
  activeSymbol, activeTimeframe,
  openPrice, stopLoss, takeProfit, tradeSide,
}: Props) {
  const shape = layout === 'single' ? { cols: 1, rows: 1, count: 1 } : LAYOUT_SHAPE[layout];
  const setTileSymbol = useTradingStore((s) => s.setTileSymbol);
  const setTileTimeframe = useTradingStore((s) => s.setTileTimeframe);
  const instruments = useTradingStore((s) => s.instruments);
  const symbols = instruments.map((i) => i.symbol);

  const visibleTiles = Array.from({ length: shape.count }).map((_, i) => tiles[i] || { symbol: 'BTCUSD', timeframe: '15m' });

  return (
    <div
      className="w-full h-full grid gap-[2px] bg-border/60"
      style={{
        gridTemplateColumns: `repeat(${shape.cols}, minmax(0, 1fr))`,
        gridTemplateRows: `repeat(${shape.rows}, minmax(0, 1fr))`,
      }}
    >
      {visibleTiles.map((tile, idx) => {
        const isActive = tile.symbol === activeSymbol && tile.timeframe === activeTimeframe;
        return (
          <div key={idx} className="relative bg-background flex flex-col min-h-0 min-w-0">
            {/* Mini toolbar per tile — pick symbol + timeframe */}
            <div className="h-7 flex items-center gap-2 px-2 border-b border-border/50 bg-card/50">
              <select
                value={tile.symbol}
                onChange={(e) => setTileSymbol(idx, e.target.value)}
                className="bg-transparent text-[11px] font-serif leading-none px-1 py-0.5 rounded hover:bg-secondary/40 focus:outline-none cursor-pointer"
                aria-label={tr('Symbol')}
              >
                {symbols.length === 0 ? <option>{tile.symbol}</option> :
                  symbols.map((s) => <option key={s} value={s}>{s}</option>)}
              </select>
              <div className="flex gap-0.5">
                {TF.map((tf) => (
                  <button
                    key={tf}
                    onClick={() => setTileTimeframe(idx, tf)}
                    className={`text-[9px] font-bold uppercase tracking-wider px-1.5 py-0.5 rounded transition-colors ${
                      tile.timeframe === tf
                        ? 'bg-primary/15 text-primary'
                        : 'text-muted-foreground hover:text-foreground'
                    }`}
                  >
                    {tf}
                  </button>
                ))}
              </div>
              {isActive && (
                <span className="ml-auto text-[9px] font-bold uppercase tracking-[0.18em] text-orange-600">
                  {tr('Active')}
                </span>
              )}
            </div>
            <div className="flex-1 min-h-0 min-w-0">
              <TradingChart
                symbol={tile.symbol}
                timeframe={tile.timeframe}
                openPrice={isActive ? openPrice : null}
                stopLoss={isActive ? stopLoss : null}
                takeProfit={isActive ? takeProfit : null}
                tradeSide={isActive ? tradeSide : null}
              />
            </div>
          </div>
        );
      })}
    </div>
  );
}
