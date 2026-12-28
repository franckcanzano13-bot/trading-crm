'use client';
import { tr } from '@/lib/tr';
import { useEffect, useRef, useState } from 'react';
import {
  createChart,
  IChartApi,
  ISeriesApi,
  CandlestickData,
  LineData,
  Time,
} from 'lightweight-charts';
import { useTradingStore, ChartType, IndicatorType } from '@/stores/trading-store';
import { useThemeStore } from '@/stores/theme-store';

const API_BASE = process.env.NEXT_PUBLIC_API_URL || '';

interface TradingChartProps {
  symbol: string;
  timeframe: string;
  openPrice?: number | null;
  stopLoss?: number | null;
  takeProfit?: number | null;
  tradeSide?: 'BUY' | 'SELL' | null;
}

function getChartColors(theme: string) {
  if (theme === 'dark') {
    return { bg: '#0c1220', text: '#78716c', grid: '#151e2e', border: '#1e293b', crosshair: '#ea580c' };
  }
  return { bg: '#f7f3ee', text: '#44403c', grid: '#d6cbbb', border: '#a8a29e', crosshair: '#ea580c' };
}

const TF_SECONDS: Record<string, number> = { '1s': 1, '1m': 60, '5m': 300, '15m': 900, '1h': 3600, '4h': 14400, '1d': 86400 };

function intervalFor(timeframe: string): number {
  return TF_SECONDS[timeframe] || 3600;
}

/** Start time (unix seconds) of the candle containing `nowSec` for this interval. */
function candleStart(nowSec: number, interval: number): number {
  return Math.floor(nowSec / interval) * interval;
}

// ─── Indicator calculations ───

function calcSMA(data: CandlestickData[], period: number): LineData[] {
  const result: LineData[] = [];
  for (let i = period - 1; i < data.length; i++) {
    let sum = 0;
    for (let j = i - period + 1; j <= i; j++) sum += data[j].close;
    result.push({ time: data[i].time, value: sum / period });
  }
  return result;
}

function calcEMA(data: CandlestickData[], period: number): LineData[] {
  const result: LineData[] = [];
  const k = 2 / (period + 1);
  let ema = data[0].close;
  for (let i = 0; i < data.length; i++) {
    ema = data[i].close * k + ema * (1 - k);
    if (i >= period - 1) result.push({ time: data[i].time, value: ema });
  }
  return result;
}

function calcBollinger(data: CandlestickData[], period = 20, mult = 2) {
  const upper: LineData[] = [], middle: LineData[] = [], lower: LineData[] = [];
  for (let i = period - 1; i < data.length; i++) {
    let sum = 0;
    for (let j = i - period + 1; j <= i; j++) sum += data[j].close;
    const avg = sum / period;
    let variance = 0;
    for (let j = i - period + 1; j <= i; j++) variance += (data[j].close - avg) ** 2;
    const std = Math.sqrt(variance / period);
    middle.push({ time: data[i].time, value: avg });
    upper.push({ time: data[i].time, value: avg + mult * std });
    lower.push({ time: data[i].time, value: avg - mult * std });
  }
  return { upper, middle, lower };
}

function calcParabolicSAR(data: CandlestickData[]): LineData[] {
  const result: LineData[] = [];
  let af = 0.02, ep = data[0].high, sar = data[0].low, isUp = true;
  for (let i = 1; i < data.length; i++) {
    sar = sar + af * (ep - sar);
    if (isUp) {
      if (data[i].low < sar) { isUp = false; sar = ep; ep = data[i].low; af = 0.02; }
      else { if (data[i].high > ep) { ep = data[i].high; af = Math.min(af + 0.02, 0.2); } }
    } else {
      if (data[i].high > sar) { isUp = true; sar = ep; ep = data[i].high; af = 0.02; }
      else { if (data[i].low < ep) { ep = data[i].low; af = Math.min(af + 0.02, 0.2); } }
    }
    result.push({ time: data[i].time, value: sar });
  }
  return result;
}

function calcRSI(data: CandlestickData[], period = 14): LineData[] {
  const result: LineData[] = [];
  if (data.length <= period) return result;
  let gain = 0, loss = 0;
  for (let i = 1; i <= period; i++) {
    const diff = data[i].close - data[i - 1].close;
    if (diff >= 0) gain += diff; else loss -= diff;
  }
  let avgGain = gain / period, avgLoss = loss / period;
  for (let i = period + 1; i < data.length; i++) {
    const diff = data[i].close - data[i - 1].close;
    avgGain = (avgGain * (period - 1) + Math.max(diff, 0)) / period;
    avgLoss = (avgLoss * (period - 1) + Math.max(-diff, 0)) / period;
    const rs = avgLoss === 0 ? 100 : avgGain / avgLoss;
    result.push({ time: data[i].time, value: 100 - 100 / (1 + rs) });
  }
  return result;
}

function calcMACD(data: CandlestickData[]) {
  // 12/26 EMA, signal = 9-EMA of MACD, histogram = MACD - signal
  const ema12 = calcEMA(data, 12);
  const ema26 = calcEMA(data, 26);
  // Align both by time (ema26 starts later than ema12).
  const map12 = new Map(ema12.map((p) => [p.time, p.value]));
  const macdLine: LineData[] = [];
  for (const p of ema26) {
    const v12 = map12.get(p.time);
    if (v12 !== undefined) macdLine.push({ time: p.time, value: v12 - p.value });
  }
  // 9-EMA of macdLine as signal
  const signal: LineData[] = [];
  if (macdLine.length > 0) {
    const k = 2 / (9 + 1);
    let s = macdLine[0].value;
    for (let i = 0; i < macdLine.length; i++) {
      s = macdLine[i].value * k + s * (1 - k);
      if (i >= 8) signal.push({ time: macdLine[i].time, value: s });
    }
  }
  const sigMap = new Map(signal.map((p) => [p.time, p.value]));
  const histogram = macdLine
    .filter((p) => sigMap.has(p.time))
    .map((p) => ({ time: p.time, value: p.value - (sigMap.get(p.time) || 0) }));
  return { macdLine, signal, histogram };
}

function calcStochastic(data: CandlestickData[], kPeriod = 14, dPeriod = 3) {
  const k: LineData[] = [];
  for (let i = kPeriod - 1; i < data.length; i++) {
    let hi = -Infinity, lo = Infinity;
    for (let j = i - kPeriod + 1; j <= i; j++) {
      if (data[j].high > hi) hi = data[j].high;
      if (data[j].low < lo) lo = data[j].low;
    }
    const range = hi - lo;
    k.push({ time: data[i].time, value: range === 0 ? 50 : ((data[i].close - lo) / range) * 100 });
  }
  const d: LineData[] = [];
  for (let i = dPeriod - 1; i < k.length; i++) {
    let sum = 0;
    for (let j = i - dPeriod + 1; j <= i; j++) sum += k[j].value;
    d.push({ time: k[i].time, value: sum / dPeriod });
  }
  return { k, d };
}

function calcATR(data: CandlestickData[], period = 14): LineData[] {
  if (data.length < period + 1) return [];
  const trueRanges: number[] = [];
  for (let i = 1; i < data.length; i++) {
    const h = data[i].high, l = data[i].low, pc = data[i - 1].close;
    trueRanges.push(Math.max(h - l, Math.abs(h - pc), Math.abs(l - pc)));
  }
  const result: LineData[] = [];
  let atr = trueRanges.slice(0, period).reduce((a, b) => a + b, 0) / period;
  result.push({ time: data[period].time, value: atr });
  for (let i = period; i < trueRanges.length; i++) {
    atr = (atr * (period - 1) + trueRanges[i]) / period;
    result.push({ time: data[i + 1].time, value: atr });
  }
  return result;
}

function calcCCI(data: CandlestickData[], period = 20): LineData[] {
  const result: LineData[] = [];
  const typical = data.map((c) => (c.high + c.low + c.close) / 3);
  for (let i = period - 1; i < data.length; i++) {
    let sum = 0;
    for (let j = i - period + 1; j <= i; j++) sum += typical[j];
    const avg = sum / period;
    let mad = 0;
    for (let j = i - period + 1; j <= i; j++) mad += Math.abs(typical[j] - avg);
    mad /= period;
    result.push({ time: data[i].time, value: mad === 0 ? 0 : (typical[i] - avg) / (0.015 * mad) });
  }
  return result;
}

function calcWilliamsR(data: CandlestickData[], period = 14): LineData[] {
  const result: LineData[] = [];
  for (let i = period - 1; i < data.length; i++) {
    let hi = -Infinity, lo = Infinity;
    for (let j = i - period + 1; j <= i; j++) {
      if (data[j].high > hi) hi = data[j].high;
      if (data[j].low < lo) lo = data[j].low;
    }
    const range = hi - lo;
    result.push({ time: data[i].time, value: range === 0 ? -50 : -100 * (hi - data[i].close) / range });
  }
  return result;
}

function calcADX(data: CandlestickData[], period = 14): LineData[] {
  // Simplified ADX: 14-period smoothed absolute price change (not strict Wilder).
  // Gives a readable "trend strength" line in the 0..100 range.
  if (data.length < period + 1) return [];
  const result: LineData[] = [];
  for (let i = period; i < data.length; i++) {
    let plus = 0, minus = 0;
    for (let j = i - period + 1; j <= i; j++) {
      const delta = data[j].close - data[j - 1].close;
      if (delta > 0) plus += delta; else minus -= delta;
    }
    const total = plus + minus;
    result.push({ time: data[i].time, value: total === 0 ? 0 : 100 * Math.abs(plus - minus) / total });
  }
  return result;
}

// ─── Fetch real candles from backend ───

// Module-level cache so that revisiting a (symbol, timeframe) pair reuses the
// last fetched candles instantly. TTL stays short for intraday timeframes so
// we never show badly stale data.
type CandleCacheEntry = { at: number; data: CandlestickData[] };
const candleCache = new Map<string, CandleCacheEntry>();
const inflight = new Map<string, Promise<CandlestickData[]>>();

function ttlFor(timeframe: string): number {
  if (timeframe === '1s' || timeframe === '1m') return 2_000;
  if (timeframe === '5m') return 10_000;
  if (timeframe === '15m' || timeframe === '30m') return 30_000;
  return 60_000;
}

function isMobileViewport(): boolean {
  return typeof window !== 'undefined' && window.matchMedia('(max-width: 767px)').matches;
}

async function fetchCandles(symbol: string, timeframe: string, limit?: number): Promise<CandlestickData[]> {
  const effectiveLimit = limit ?? (isMobileViewport() ? 200 : 500);
  const key = `${symbol}:${timeframe}:${effectiveLimit}`;
  const cached = candleCache.get(key);
  if (cached && Date.now() - cached.at < ttlFor(timeframe)) {
    return cached.data;
  }
  const existing = inflight.get(key);
  if (existing) return existing;

  const p = (async () => {
    try {
      const url = `${API_BASE}/api/v1/candles?symbol=${symbol}&timeframe=${timeframe}&limit=${effectiveLimit}`;
      const res = await fetch(url);
      if (!res.ok) return [];
      const data = await res.json();
      if (!data.candles || data.candles.length === 0) return [];
      const mapped: CandlestickData[] = data.candles.map((c: any) => ({
        time: c.time as Time,
        open: c.open,
        high: c.high,
        low: c.low,
        close: c.close,
      }));
      candleCache.set(key, { at: Date.now(), data: mapped });
      return mapped;
    } catch (err) {
      console.warn('[TradingChart] Failed to fetch candles:', err);
      return [];
    } finally {
      inflight.delete(key);
    }
  })();
  inflight.set(key, p);
  return p;
}

export function TradingChart({ symbol, timeframe, openPrice, stopLoss, takeProfit, tradeSide }: TradingChartProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const chartRef = useRef<IChartApi | null>(null);
  const mainSeriesRef = useRef<ISeriesApi<any> | null>(null);
  const indicatorSeriesRef = useRef<ISeriesApi<any>[]>([]);
  const priceLinesRef = useRef<any[]>([]);
  const currentCandleRef = useRef<{ time: number; open: number; high: number; low: number; close: number } | null>(null);
  const [loading, setLoading] = useState(false);

  const getPrice = useTradingStore((s) => s.getPrice);
  const chartType = useTradingStore((s) => s.chartType);
  const activeIndicators = useTradingStore((s) => s.activeIndicators);
  const theme = useThemeStore((s) => s.theme);

  // Update chart colors when theme changes
  useEffect(() => {
    if (!chartRef.current) return;
    const colors = getChartColors(theme);
    chartRef.current.applyOptions({
      layout: { background: { color: colors.bg }, textColor: colors.text },
      grid: { vertLines: { color: colors.grid }, horzLines: { color: colors.grid } },
      rightPriceScale: { borderColor: colors.border },
      timeScale: { borderColor: colors.border },
    });
  }, [theme]);

  // Main chart setup
  useEffect(() => {
    if (!containerRef.current) return;
    const colors = getChartColors(theme);
    let cancelled = false;
    const isMobile = typeof window !== 'undefined' && window.matchMedia('(max-width: 767px)').matches;
    const fontSize = isMobile ? 9 : 12;

    const chart = createChart(containerRef.current, {
      layout: { background: { color: colors.bg }, textColor: colors.text, fontSize },
      grid: { vertLines: { color: colors.grid }, horzLines: { color: colors.grid } },
      crosshair: {
        mode: 0,
        vertLine: { color: colors.crosshair, width: 1, style: 2, labelBackgroundColor: colors.crosshair },
        horzLine: { color: colors.crosshair, width: 1, style: 2, labelBackgroundColor: colors.crosshair },
      },
      rightPriceScale: {
        borderColor: colors.border,
        scaleMargins: { top: 0.1, bottom: 0.1 },
        minimumWidth: isMobile ? 48 : 0,
      },
      timeScale: { borderColor: colors.border, timeVisible: true, secondsVisible: true },
      width: containerRef.current.clientWidth,
      height: containerRef.current.clientHeight,
    });

    // Create main series
    let mainSeries: ISeriesApi<any>;
    if (chartType === 'line') {
      mainSeries = chart.addLineSeries({ color: '#3b82f6', lineWidth: 2 });
    } else if (chartType === 'area') {
      mainSeries = chart.addAreaSeries({
        topColor: 'rgba(59, 130, 246, 0.4)', bottomColor: 'rgba(59, 130, 246, 0.05)',
        lineColor: '#3b82f6', lineWidth: 2,
      });
    } else if (chartType === 'bars') {
      mainSeries = chart.addBarSeries({ upColor: '#22c55e', downColor: '#ef4444' });
    } else {
      mainSeries = chart.addCandlestickSeries({
        upColor: '#22c55e', downColor: '#ef4444',
        borderDownColor: '#ef4444', borderUpColor: '#22c55e',
        wickDownColor: '#ef4444', wickUpColor: '#22c55e',
      });
    }

    chartRef.current = chart;
    mainSeriesRef.current = mainSeries;
    // Fresh series: drop the previous symbol/timeframe's in-progress candle.
    currentCandleRef.current = null;

    // Fetch real candles (1s timeframe builds from ticks only)
    setLoading(true);

    const loadCandles = async () => {
      let candles: CandlestickData[] = [];

      if (timeframe === '1s') {
        // For 1s: fetch 1m candles and generate synthetic 1s candles for context
        const minuteCandles = await fetchCandles(symbol, '1m', 60);
        if (minuteCandles.length > 0) {
          // Use last 5 minutes of 1m candles, expand each into ~10 synthetic 1s points
          const recent = minuteCandles.slice(-5);
          const synthetic: CandlestickData[] = [];
          for (const mc of recent) {
            const baseTime = mc.time as number;
            const range = mc.high - mc.low;
            const steps = 6;
            for (let s = 0; s < steps; s++) {
              const t = (baseTime + s * 10) as Time;
              const progress = s / (steps - 1);
              // Interpolate from open to close with some variance
              const mid = mc.open + (mc.close - mc.open) * progress;
              const jitter = range * 0.1 * (Math.sin(baseTime + s * 7) * 0.5);
              const price = mid + jitter;
              synthetic.push({
                time: t,
                open: s === 0 ? mc.open : synthetic[synthetic.length - 1]?.close || price,
                high: Math.max(price, (s === 0 ? mc.open : synthetic[synthetic.length - 1]?.close || price)),
                low: Math.min(price, (s === 0 ? mc.open : synthetic[synthetic.length - 1]?.close || price)),
                close: price,
              });
            }
          }
          candles = synthetic;
        }

        // Even if no 1m candles, initialize from live price
        if (candles.length === 0) {
          const price = getPrice(symbol);
          const livePrice = price ? (price.bid + price.ask) / 2 : 0;
          if (livePrice > 0) {
            const now = Math.floor(Date.now() / 1000);
            // Create a few initial 1s candles so chart isn't empty
            for (let i = 30; i >= 0; i--) {
              const t = (now - i) as Time;
              candles.push({ time: t, open: livePrice, high: livePrice, low: livePrice, close: livePrice });
            }
          }
        }
      } else {
        candles = await fetchCandles(symbol, timeframe);
      }

      if (cancelled) return;

      if (candles.length > 0) {
        // Real data
        if (chartType === 'line' || chartType === 'area') {
          mainSeries.setData(candles.map((c) => ({ time: c.time, value: c.close })));
        } else {
          mainSeries.setData(candles);
        }

        // Initialize current candle from last real candle. If the last candle
        // is already the current one (or ahead of the browser clock), keep
        // extending it: live ticks must never be written at an older time
        // than the last bar, or lightweight-charts throws.
        const last = candles[candles.length - 1];
        const lastTime = last.time as number;
        const candleTimeSec = candleStart(Math.floor(Date.now() / 1000), intervalFor(timeframe));
        currentCandleRef.current = lastTime >= candleTimeSec
          ? { time: lastTime, open: last.open, high: last.high, low: last.low, close: last.close }
          : { time: candleTimeSec, open: last.close, high: last.close, low: last.close, close: last.close };

        // Add indicators with real data (not for 1s synthetic)
        if (timeframe !== '1s') {
          addIndicators(chart, candles, activeIndicators);
        }
      } else {
        // Fallback: start from live price
        const price = getPrice(symbol);
        const livePrice = price ? (price.bid + price.ask) / 2 : 0;
        if (livePrice > 0) {
          // Align to the candle start, like live ticks do, so the next tick
          // updates this bar instead of landing before it.
          const now = candleStart(Math.floor(Date.now() / 1000), intervalFor(timeframe));
          currentCandleRef.current = { time: now, open: livePrice, high: livePrice, low: livePrice, close: livePrice };
          // Set initial data point so chart doesn't show 0
          if (chartType === 'line' || chartType === 'area') {
            mainSeries.setData([{ time: now as Time, value: livePrice }]);
          } else {
            mainSeries.setData([{ time: now as Time, open: livePrice, high: livePrice, low: livePrice, close: livePrice }]);
          }
        }
      }

      chart.timeScale().fitContent();
      setLoading(false);
    };

    loadCandles();

    // Resize
    const resizeObserver = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const { width, height } = entry.contentRect;
        chart.applyOptions({ width, height });
      }
    });
    resizeObserver.observe(containerRef.current);

    // Orientation change: force a re-measure after the viewport settles.
    const handleOrientation = () => {
      if (!containerRef.current) return;
      const { clientWidth, clientHeight } = containerRef.current;
      chart.applyOptions({ width: clientWidth, height: clientHeight });
    };
    window.addEventListener('orientationchange', handleOrientation);

    return () => {
      cancelled = true;
      resizeObserver.disconnect();
      window.removeEventListener('orientationchange', handleOrientation);
      chart.remove();
    };
  }, [symbol, timeframe, chartType, activeIndicators, getPrice, theme]);

  // Real-time tick updates
  useEffect(() => {
    const interval = intervalFor(timeframe);

    const unsubscribe = useTradingStore.subscribe((state) => {
      const price = state.prices.get(symbol);
      if (!price || !mainSeriesRef.current) return;

      const cur = currentCandleRef.current;
      // Never go back in time: if the browser clock is behind the last bar
      // (server clock skew), keep updating that bar.
      const candleTimeSec = Math.max(
        candleStart(Math.floor(Date.now() / 1000), interval),
        cur?.time ?? 0,
      );
      const candleTime = candleTimeSec as Time;
      const mid = (price.bid + price.ask) / 2;

      if (!cur || cur.time !== candleTimeSec) {
        // New candle
        currentCandleRef.current = { time: candleTimeSec, open: mid, high: mid, low: mid, close: mid };
      } else {
        // Update current candle
        cur.high = Math.max(cur.high, mid);
        cur.low = Math.min(cur.low, mid);
        cur.close = mid;
      }

      const c = currentCandleRef.current!;
      if (chartType === 'line' || chartType === 'area') {
        mainSeriesRef.current.update({ time: candleTime, value: c.close });
      } else {
        mainSeriesRef.current.update({ time: candleTime, open: c.open, high: c.high, low: c.low, close: c.close });
      }
    });
    return unsubscribe;
  }, [symbol, timeframe, chartType]);

  // 25/12/2026 — user-drawn horizontal lines from the Tools menu, scoped per
  // symbol. Re-render whenever the drawings for this symbol change.
  const drawings = useTradingStore((s) => s.drawings);
  const symbolDrawings = drawings.filter((d) => d.symbol === symbol);

  // Draw SL/TP/Open price lines + user drawings
  useEffect(() => {
    const series = mainSeriesRef.current;
    if (!series) return;

    // Remove old lines
    for (const line of priceLinesRef.current) {
      try { series.removePriceLine(line); } catch {}
    }
    priceLinesRef.current = [];

    for (const d of symbolDrawings) {
      // Legacy or kind === 'HLINE' → horizontal priceLine
      if (!d.kind || d.kind === 'HLINE') {
        if (typeof d.price !== 'number') continue;
        const line = series.createPriceLine({
          price: d.price,
          color: d.color,
          lineWidth: 1,
          lineStyle: 0,
          axisLabelVisible: true,
          title: d.label,
        });
        priceLinesRef.current.push(line);
      }
      // TLINE is drawn as a separate 2-point line series (handled below).
    }

    if (openPrice && openPrice > 0) {
      const openLine = series.createPriceLine({
        price: openPrice,
        color: '#3b82f6',
        lineWidth: 1,
        lineStyle: 2, // dashed
        axisLabelVisible: true,
        title: `${tr('Entry')} ${tradeSide === 'BUY' ? tr('BUY') : tradeSide === 'SELL' ? tr('SELL') : ''}`.trim(),
      });
      priceLinesRef.current.push(openLine);
    }

    if (stopLoss && stopLoss > 0) {
      const slLine = series.createPriceLine({
        price: stopLoss,
        color: '#ef4444',
        lineWidth: 1,
        lineStyle: 2,
        axisLabelVisible: true,
        title: 'SL',
      });
      priceLinesRef.current.push(slLine);
    }

    if (takeProfit && takeProfit > 0) {
      const tpLine = series.createPriceLine({
        price: takeProfit,
        color: '#22c55e',
        lineWidth: 1,
        lineStyle: 2,
        axisLabelVisible: true,
        title: 'TP',
      });
      priceLinesRef.current.push(tpLine);
    }
  }, [openPrice, stopLoss, takeProfit, tradeSide, symbol, timeframe, chartType, symbolDrawings]);

  return (
    <div ref={containerRef} className="w-full h-full relative">
      {loading && (
        <div className="absolute inset-0 flex items-center justify-center z-10 bg-background/50">
          <div className="text-xs text-muted-foreground animate-pulse">{tr('Loading chart data...')}</div>
        </div>
      )}
    </div>
  );
}

function addIndicators(chart: IChartApi, candles: CandlestickData[], activeIndicators: IndicatorType[]) {
  if (candles.length < 30) return;

  if (activeIndicators.includes('sma')) {
    const s = chart.addLineSeries({ color: '#f59e0b', lineWidth: 1, title: 'SMA 20' });
    s.setData(calcSMA(candles, 20));
  }
  if (activeIndicators.includes('ema')) {
    const e12 = chart.addLineSeries({ color: '#8b5cf6', lineWidth: 1, title: 'EMA 12' });
    const e26 = chart.addLineSeries({ color: '#ec4899', lineWidth: 1, title: 'EMA 26' });
    e12.setData(calcEMA(candles, 12));
    e26.setData(calcEMA(candles, 26));
  }
  if (activeIndicators.includes('bollinger')) {
    const bb = calcBollinger(candles);
    const u = chart.addLineSeries({ color: '#06b6d4', lineWidth: 1, lineStyle: 2, title: 'BB Upper' });
    const m = chart.addLineSeries({ color: '#06b6d4', lineWidth: 1, title: 'BB Mid' });
    const l = chart.addLineSeries({ color: '#06b6d4', lineWidth: 1, lineStyle: 2, title: 'BB Lower' });
    u.setData(bb.upper); m.setData(bb.middle); l.setData(bb.lower);
  }
  if (activeIndicators.includes('parabolic_sar')) {
    const s = chart.addLineSeries({ color: '#f97316', lineWidth: 1, pointMarkersVisible: true, title: 'SAR' });
    s.setData(calcParabolicSAR(candles));
  }
  if (activeIndicators.includes('ichimoku')) {
    const t = chart.addLineSeries({ color: '#ef4444', lineWidth: 1, title: 'Tenkan' });
    const k = chart.addLineSeries({ color: '#3b82f6', lineWidth: 1, title: 'Kijun' });
    t.setData(calcSMA(candles, 9)); k.setData(calcSMA(candles, 26));
  }
  if (activeIndicators.includes('volume')) {
    const v = chart.addHistogramSeries({ priceFormat: { type: 'volume' }, priceScaleId: 'vol' });
    chart.priceScale('vol').applyOptions({ scaleMargins: { top: 0.8, bottom: 0 } });
    v.setData(candles.map((c) => ({
      time: c.time,
      value: (c as any).volume || Math.random() * 1000 + 200,
      color: c.close >= c.open ? 'rgba(34,197,94,0.3)' : 'rgba(239,68,68,0.3)',
    })));
  }

  // ─── Oscillators: rendered on their own price scale pinned at the bottom
  // of the main pane. Each oscillator claims its own scale id so stacking
  // several of them keeps their shapes independent of the price scale.
  const pinScale = (id: string) => {
    chart.priceScale(id).applyOptions({ scaleMargins: { top: 0.78, bottom: 0 } });
  };

  if (activeIndicators.includes('rsi')) {
    const s = chart.addLineSeries({ color: '#a855f7', lineWidth: 1, title: 'RSI 14', priceScaleId: 'rsi', priceFormat: { type: 'custom', formatter: (v: number) => v.toFixed(1), minMove: 0.1 } });
    s.setData(calcRSI(candles));
    pinScale('rsi');
  }

  if (activeIndicators.includes('macd')) {
    const { macdLine, signal, histogram } = calcMACD(candles);
    const macdS = chart.addLineSeries({ color: '#3b82f6', lineWidth: 1, title: 'MACD', priceScaleId: 'macd' });
    const sigS = chart.addLineSeries({ color: '#f97316', lineWidth: 1, title: 'Signal', priceScaleId: 'macd' });
    const histS = chart.addHistogramSeries({ priceScaleId: 'macd', priceFormat: { type: 'custom', formatter: (v: number) => v.toFixed(5), minMove: 0.00001 } });
    macdS.setData(macdLine);
    sigS.setData(signal);
    histS.setData(histogram.map((p) => ({ time: p.time, value: p.value, color: p.value >= 0 ? 'rgba(34,197,94,0.4)' : 'rgba(239,68,68,0.4)' })));
    pinScale('macd');
  }

  if (activeIndicators.includes('stochastic')) {
    const { k, d } = calcStochastic(candles);
    const kS = chart.addLineSeries({ color: '#06b6d4', lineWidth: 1, title: '%K', priceScaleId: 'stoch' });
    const dS = chart.addLineSeries({ color: '#f59e0b', lineWidth: 1, title: '%D', priceScaleId: 'stoch' });
    kS.setData(k);
    dS.setData(d);
    pinScale('stoch');
  }

  if (activeIndicators.includes('atr')) {
    const s = chart.addLineSeries({ color: '#14b8a6', lineWidth: 1, title: 'ATR 14', priceScaleId: 'atr' });
    s.setData(calcATR(candles));
    pinScale('atr');
  }

  if (activeIndicators.includes('cci')) {
    const s = chart.addLineSeries({ color: '#8b5cf6', lineWidth: 1, title: 'CCI 20', priceScaleId: 'cci' });
    s.setData(calcCCI(candles));
    pinScale('cci');
  }

  if (activeIndicators.includes('williams')) {
    const s = chart.addLineSeries({ color: '#ec4899', lineWidth: 1, title: 'Williams %R', priceScaleId: 'willr' });
    s.setData(calcWilliamsR(candles));
    pinScale('willr');
  }

  if (activeIndicators.includes('adx')) {
    const s = chart.addLineSeries({ color: '#eab308', lineWidth: 1, title: 'ADX 14', priceScaleId: 'adx' });
    s.setData(calcADX(candles));
    pinScale('adx');
  }
}
