'use client';
import { useEffect, useState } from 'react';
import { TradingChart } from '@/components/charts/trading-chart';
import { MultiChartGrid } from '@/components/charts/multi-chart-grid';
import { ChartToolbar } from '@/components/charts/chart-toolbar';
import { OrderPanel } from '@/components/trading/order-panel';
import { InstrumentSelector } from '@/components/trading/instrument-selector';
import { TradingSidebar } from '@/components/trading/trading-sidebar';
import { TradingTopBar } from '@/components/trading/trading-top-bar';
import { TradingBottomBar } from '@/components/trading/trading-bottom-bar';
import { AccountMetricsBar } from '@/components/trading/account-metrics-bar';
import { useTradingStore } from '@/stores/trading-store';
import { useAuthStore } from '@/stores/auth-store';
import { usePriceWebSocket } from '@/hooks/use-websocket';
import { useTradeSimulation } from '@/hooks/use-trade-simulation';
import { tradingApi, authApi } from '@/lib/api';
import { formatPrice, formatCurrency } from '@/lib/utils';
import { tr } from '@/lib/tr';

const TIMEFRAMES = ['1s', '1m', '5m', '15m', '1h', '4h', '1d'] as const;

type MobilePane = 'markets' | 'chart' | 'order';

export function TradingTerminal() {
  const [mobilePane, setMobilePane] = useState<MobilePane>('chart');
  const { token, tenantId, executionMode } = useAuthStore();
  const selectedSymbol = useTradingStore((s) => s.selectedSymbol);
  const selectedTimeframe = useTradingStore((s) => s.selectedTimeframe);
  const setSelectedTimeframe = useTradingStore((s) => s.setSelectedTimeframe);
  const chartLayout = useTradingStore((s) => s.chartLayout);
  const chartTiles = useTradingStore((s) => s.chartTiles);
  const setInstruments = useTradingStore((s) => s.setInstruments);
  const instruments = useTradingStore((s) => s.instruments);
  const positions = useTradingStore((s) => s.positions);
  const allPrices = useTradingStore((s) => s.prices);
  const selectedTradeId = useTradingStore((s) => s.selectedTradeId);
  const getPrice = useTradingStore((s) => s.getPrice);

  usePriceWebSocket();

  const simulations = useTradeSimulation(positions, allPrices);

  useEffect(() => {
    if (!token || !tenantId || executionMode) return;
    authApi.me(token, tenantId).then((data) => {
      if (data?.execution_mode) {
        useAuthStore.getState().setExecutionMode(data.execution_mode);
      }
    }).catch(() => {});
  }, [token, tenantId, executionMode]);

  useEffect(() => {
    if (!token || !tenantId) return;
    tradingApi.getInstruments(token, tenantId).then((data) => {
      if (Array.isArray(data)) setInstruments(data);
    }).catch((err) => {
      console.error('Failed to load instruments:', err);
    });
  }, [token, tenantId, setInstruments]);

  const instrument = instruments.find((i) => i.symbol === selectedSymbol);
  const price = getPrice(selectedSymbol);
  const displaySymbol = selectedSymbol.replace(/([A-Z]{3})([A-Z]{3,})/, '$1/$2');
  const decimals = selectedSymbol.includes('JPY') ? 3 : selectedSymbol.startsWith('BTC') ? 2 : 5;

  const selectedTrade = selectedTradeId ? positions.find((p) => p.id === selectedTradeId) : null;
  const selectedSim = selectedTradeId ? simulations.get(selectedTradeId) : null;
  const showPnlOverlay = selectedTrade && parseFloat(selectedTrade.swap || '0') > 0;

  // Find any position for current symbol (for SL/TP lines on chart)
  const activePosition = selectedTrade && selectedTrade.symbol === selectedSymbol
    ? selectedTrade
    : positions.find((p) => p.symbol === selectedSymbol);
  const chartOpenPrice = activePosition ? Number(activePosition.open_price) / 100000 : null;
  const chartSL = activePosition?.stop_loss || null;
  const chartTP = activePosition?.take_profit || null;
  const chartSide = (activePosition?.side as 'BUY' | 'SELL') || null;

  const pnlCents = selectedSim?.currentPnlCents || 0;
  const pnlDollars = (pnlCents / 100).toFixed(2);
  const investCents = selectedTrade ? parseFloat(selectedTrade.swap || '0') : 0;
  const pnlPercent = investCents > 0 ? ((pnlCents / investCents) * 100).toFixed(2) : '0.00';
  const pnlPositive = pnlCents >= 0;

  return (
    <div className="h-screen flex overflow-hidden bg-background">
      <TradingSidebar />

      <div className="flex-1 flex flex-col min-w-0 pb-[calc(56px+env(safe-area-inset-bottom))] md:pb-0">
        <TradingTopBar />

        {/* Mobile pane switcher — hidden on md+ */}
        <div className="md:hidden flex items-center gap-1.5 px-3 py-2 border-b border-border bg-card shrink-0 overflow-x-auto scrollbar-none">
          {([
            { key: 'markets', label: tr('Marchés') },
            { key: 'chart', label: tr('Graphique') },
            { key: 'order', label: tr('Ordre') },
          ] as const).map((p) => (
            <button
              key={p.key}
              onClick={() => setMobilePane(p.key)}
              className={`shrink-0 px-3.5 py-1.5 rounded-full text-[11px] font-bold uppercase tracking-[0.22em] transition-colors ${
                mobilePane === p.key
                  ? 'bg-orange-600/15 text-orange-600 ring-1 ring-orange-600/30'
                  : 'text-foreground/70 hover:text-foreground'
              }`}
            >
              {p.label}
            </button>
          ))}
        </div>

        <div className="flex-1 flex flex-col md:flex-row overflow-hidden">
          {/* Watchlist */}
          <div className={`md:w-[248px] md:flex md:flex-col border-r border-border bg-card shrink-0 ${
            mobilePane === 'markets' ? 'flex flex-col flex-1 min-h-0' : 'hidden md:flex'
          }`}>
            <InstrumentSelector />
          </div>

          {/* Chart area */}
          <div className={`md:flex-1 md:flex md:flex-col min-w-0 ${
            mobilePane === 'chart' ? 'flex flex-col flex-1 min-h-0' : 'hidden md:flex'
          }`}>
            {/* Chart toolbar row 1: Symbol + Timeframes + Live */}
            <div className="min-h-12 flex items-center px-3 md:px-4 border-b border-border bg-card gap-3 md:gap-4 shrink-0 no-select overflow-x-auto scrollbar-none">
              <div className="flex items-baseline gap-2.5 min-w-0 shrink-0">
                <span className="font-serif text-[17px] md:text-[19px] font-medium leading-none tracking-tight text-foreground">{displaySymbol}</span>
                {instrument && (
                  <span className="hidden sm:inline text-[10px] font-bold uppercase tracking-[0.18em] text-foreground/70 truncate">{instrument.display_name}</span>
                )}
              </div>

              {price && (
                <div className="flex items-center gap-2">
                  <span className="text-sm font-semibold text-sell tabular">
                    {formatPrice(price.bid, decimals)}
                  </span>
                  <span className="text-xs text-muted-foreground">/</span>
                  <span className="text-sm font-semibold text-buy tabular">
                    {formatPrice(price.ask, decimals)}
                  </span>
                  <span className="text-[9px] px-1.5 py-0.5 rounded bg-secondary/50 text-muted-foreground font-mono">
                    {((price.ask - price.bid) * Math.pow(10, decimals)).toFixed(1)}
                  </span>
                </div>
              )}

              <div className="hidden sm:block w-px h-5 bg-border/50" />

              {/* Timeframes */}
              <div className="flex items-center gap-0.5 shrink-0">
                {TIMEFRAMES.map((tf) => (
                  <button
                    key={tf}
                    onClick={() => setSelectedTimeframe(tf)}
                    className={`px-2.5 py-1 text-xs font-medium rounded-lg tabular-nums transition-colors ${
                      selectedTimeframe === tf
                        ? 'bg-orange-600/15 text-orange-600 ring-1 ring-orange-600/30'
                        : 'text-muted-foreground hover:text-foreground hover:bg-secondary'
                    }`}
                  >
                    {tf}
                  </button>
                ))}
              </div>

              <div className="flex-1 min-w-2" />

              {positions.length > 0 && (() => {
                const openTotal = positions.reduce((sum, pos) => {
                  const p = allPrices.get(pos.symbol);
                  if (!p) return sum;
                  const openPrice = Number(pos.open_price) / 100000;
                  const closePrice = pos.side === 'BUY' ? p.bid : p.ask;
                  const direction = pos.side === 'BUY' ? 1 : -1;
                  return sum + (closePrice - openPrice) * pos.volume * (pos.lot_size || 1) * direction;
                }, 0);
                const pos = openTotal >= 0;
                return (
                  <div className="flex items-center gap-2 px-3 py-1 rounded-full bg-orange-600/10 ring-1 ring-orange-600/30 shrink-0">
                    <span className="h-1.5 w-1.5 rounded-full bg-orange-600 animate-pulse" />
                    <span className="text-[10px] font-semibold uppercase tracking-[0.22em] text-orange-600">
                      {positions.length} {positions.length > 1 ? 'positions' : 'position'}
                    </span>
                    <span className={`font-serif text-base leading-none tabular-nums ${pos ? 'text-buy' : 'text-sell'}`}>
                      {pos ? '+' : ''}{openTotal.toFixed(2)}
                    </span>
                  </div>
                );
              })()}
            </div>

            {/* Chart toolbar row 2: Chart Type + Indicators + Tools + Multiscreen + Cleaning + 1-Click */}
            <div className="h-10 flex items-center px-3 border-b border-border bg-background shrink-0 no-select">
              <ChartToolbar />
            </div>

            {/* Chart area with optional P&L overlay. When the user asks for a
                 multi-screen layout, render a grid of charts; the tile bound
                 to the global selected symbol/timeframe still carries the SL/
                 TP/open overlay. */}
            <div className="flex-1 min-h-[55vh] md:min-h-0 relative">
              {chartLayout === 'single' ? (
                <TradingChart
                  symbol={selectedSymbol}
                  timeframe={selectedTimeframe}
                  openPrice={chartOpenPrice}
                  stopLoss={chartSL}
                  takeProfit={chartTP}
                  tradeSide={chartSide}
                />
              ) : (
                <MultiChartGrid
                  layout={chartLayout}
                  tiles={chartTiles}
                  activeSymbol={selectedSymbol}
                  activeTimeframe={selectedTimeframe}
                  openPrice={chartOpenPrice}
                  stopLoss={chartSL}
                  takeProfit={chartTP}
                  tradeSide={chartSide}
                />
              )}

              {showPnlOverlay && (
                <div className="absolute top-3 left-4 z-10 flex items-center gap-3 px-4 py-2.5 rounded-md bg-card/95 backdrop-blur-sm border border-border/60">
                  <div className="flex flex-col gap-0.5">
                    <span className="text-[9px] text-muted-foreground font-semibold uppercase tracking-[0.2em]">
                      {selectedTrade.symbol.replace(/([A-Z]{3})([A-Z]{3,})/, '$1/$2')} &middot; {selectedTrade.side} &middot; {formatCurrency(investCents)}
                    </span>
                    <div className="flex items-baseline gap-2">
                      <span className={`font-serif text-xl font-medium tabular-nums ${pnlPositive ? 'text-buy' : 'text-sell'}`}>
                        {pnlPositive ? '+' : ''}{pnlDollars} <span className="text-xs text-muted-foreground font-sans font-normal ml-0.5">USD</span>
                      </span>
                      <span className={`text-[11px] font-mono font-semibold px-1.5 py-0.5 rounded tabular-nums ${
                        pnlPositive ? 'bg-buy/10 text-buy' : 'bg-sell/10 text-sell'
                      }`}>
                        {pnlPositive ? '+' : ''}{pnlPercent}%
                      </span>
                    </div>
                  </div>
                  <div className={`w-2 h-2 rounded-full animate-pulse ${pnlPositive ? 'bg-buy' : 'bg-sell'}`} />
                </div>
              )}
            </div>
          </div>

          {/* Order panel */}
          <div className={`md:w-[288px] md:flex md:flex-col border-l border-border bg-card shrink-0 ${
            mobilePane === 'order' ? 'flex flex-col flex-1 min-h-0' : 'hidden md:flex'
          }`}>
            <OrderPanel />
          </div>
        </div>

        {/* Bottom bar — positions */}
        <TradingBottomBar simulations={simulations} />

        {/* Account metrics bar */}
        <AccountMetricsBar />
      </div>
    </div>
  );
}
