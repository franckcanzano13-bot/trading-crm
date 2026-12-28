'use client';
import { create } from 'zustand';

export interface PriceTick {
  symbol: string;
  bid: number;
  ask: number;
  timestamp: number;
}

export interface Position {
  id: string;
  symbol: string;
  display_name: string;
  side: string;
  volume: number;
  open_price: string;
  pnl: string;
  swap: string; // invest_amount for dealer trades (cents)
  pnl_target: string | null; // target P&L in cents (dealer trades)
  scheduled_close_at: string | null; // when to auto-close (dealer trades)
  open_time: string;
  status: string;
  pip_size: number;
  lot_size: number;
  stop_loss: number | null;
  take_profit: number | null;
}

export interface Instrument {
  id: string;
  symbol: string;
  display_name: string;
  type: string;
  pip_size: number;
  lot_size: number;
  leverage?: number; // effective leverage for this client (server-capped)
  base_spread: number;
  spread_markup: number;
  is_active: boolean;
}

export type ChartType = 'candles' | 'bars' | 'line' | 'area';

export type IndicatorType = 'ema' | 'sma' | 'bollinger' | 'rsi' | 'macd' | 'ichimoku' | 'stochastic' | 'atr' | 'adx' | 'cci' | 'williams' | 'parabolic_sar' | 'volume';

// 25/12/2026 — Multi-screen layouts. Each tile holds its own (symbol, timeframe)
// and renders its own TradingChart instance. 'single' keeps the terminal's main
// chart bound to the global selectedSymbol / selectedTimeframe for order flow.
export type ChartLayout = 'single' | 'split-v' | 'split-h' | 'triple-v' | 'triple-h' | 'quad';
export interface ChartTile {
  symbol: string;
  timeframe: string;
}

// User-drawn horizontal price line on the chart. Scoped per symbol so a
// drawing on BTC does not land on EUR. The trader clicks a Tools menu entry
// (Horizontal Line) and the current price is saved here; the chart renders
// the lines as priceLines on the main series.
export type DrawingKind = 'HLINE' | 'TLINE';
export interface ChartDrawing {
  id: string;
  symbol: string;
  kind?: DrawingKind; // defaults to 'HLINE' for legacy entries
  price?: number; // HLINE
  points?: Array<{ time: number; price: number }>; // TLINE (2 points)
  label: string;
  color: string;
}

interface TradingState {
  prices: Map<string, PriceTick>;
  instruments: Instrument[];
  positions: Position[];
  selectedSymbol: string;
  selectedTimeframe: string;
  selectedTradeId: string | null;
  chartType: ChartType;
  activeIndicators: IndicatorType[];
  chartLayout: ChartLayout;
  chartTiles: ChartTile[];
  drawings: ChartDrawing[];
  oneClickTrading: boolean;
  updatePrice: (tick: PriceTick) => void;
  setPrices: (ticks: PriceTick[]) => void;
  setInstruments: (instruments: Instrument[]) => void;
  setPositions: (positions: Position[]) => void;
  // 25/12/2026 — optimistic insert, used by order-panel so the trader
  // sees their position the moment they click BUY/SELL, before the server
  // round-trip finishes. Replaced by the real list on the next poll.
  optimisticAddPosition: (position: Position) => void;
  removePosition: (id: string) => void;
  setSelectedSymbol: (symbol: string) => void;
  setSelectedTimeframe: (tf: string) => void;
  setSelectedTradeId: (id: string | null) => void;
  setChartType: (type: ChartType) => void;
  toggleIndicator: (indicator: IndicatorType) => void;
  clearIndicators: () => void;
  setChartLayout: (layout: ChartLayout) => void;
  setTileSymbol: (index: number, symbol: string) => void;
  setTileTimeframe: (index: number, timeframe: string) => void;
  addDrawing: (drawing: Omit<ChartDrawing, 'id'>) => void;
  removeDrawing: (id: string) => void;
  clearDrawings: (symbol?: string) => void;
  setOneClickTrading: (enabled: boolean) => void;
  getPrice: (symbol: string) => PriceTick | undefined;
}

export const useTradingStore = create<TradingState>((set, get) => ({
  prices: new Map(),
  instruments: [],
  positions: [],
  selectedSymbol: 'BTCUSD',
  selectedTimeframe: '1h',
  selectedTradeId: null,
  chartType: 'candles',
  activeIndicators: [],
  chartLayout: 'single',
  chartTiles: [
    { symbol: 'BTCUSD', timeframe: '15m' },
    { symbol: 'ETHUSD', timeframe: '15m' },
    { symbol: 'EURUSD', timeframe: '15m' },
    { symbol: 'XAUUSD', timeframe: '15m' },
  ],
  drawings: [],
  oneClickTrading: false,
  updatePrice: (tick) =>
    set((state) => {
      const newPrices = new Map(state.prices);
      newPrices.set(tick.symbol, tick);
      return { prices: newPrices };
    }),
  setPrices: (ticks) =>
    set(() => {
      const prices = new Map<string, PriceTick>();
      ticks.forEach((t) => prices.set(t.symbol, t));
      return { prices };
    }),
  setInstruments: (instruments) => set({ instruments }),
  setPositions: (positions) => set({ positions }),
  optimisticAddPosition: (position) => set((state) => ({ positions: [position, ...state.positions] })),
  removePosition: (id) => set((state) => ({ positions: state.positions.filter((p) => p.id !== id) })),
  setSelectedSymbol: (symbol) => set({ selectedSymbol: symbol }),
  setSelectedTimeframe: (tf) => set({ selectedTimeframe: tf }),
  setSelectedTradeId: (id) => set({ selectedTradeId: id }),
  setChartType: (type) => set({ chartType: type }),
  toggleIndicator: (indicator) => set((state) => {
    const has = state.activeIndicators.includes(indicator);
    return { activeIndicators: has ? state.activeIndicators.filter((i) => i !== indicator) : [...state.activeIndicators, indicator] };
  }),
  clearIndicators: () => set({ activeIndicators: [] }),
  setChartLayout: (chartLayout) => set({ chartLayout }),
  setTileSymbol: (index, symbol) => set((state) => {
    const next = [...state.chartTiles];
    next[index] = { ...next[index], symbol };
    return { chartTiles: next };
  }),
  setTileTimeframe: (index, timeframe) => set((state) => {
    const next = [...state.chartTiles];
    next[index] = { ...next[index], timeframe };
    return { chartTiles: next };
  }),
  addDrawing: (drawing) => set((state) => ({
    drawings: [...state.drawings, { ...drawing, id: `d-${Date.now()}-${Math.random().toString(36).slice(2, 6)}` }],
  })),
  removeDrawing: (id) => set((state) => ({ drawings: state.drawings.filter((d) => d.id !== id) })),
  clearDrawings: (symbol) => set((state) => ({
    drawings: symbol ? state.drawings.filter((d) => d.symbol !== symbol) : [],
  })),
  setOneClickTrading: (enabled) => set({ oneClickTrading: enabled }),
  getPrice: (symbol) => get().prices.get(symbol),
}));
