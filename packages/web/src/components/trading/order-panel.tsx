'use client';
import { tr, trServer } from '@/lib/tr';
import { useState, useMemo } from 'react';
import { useTradingStore } from '@/stores/trading-store';
import { useAuthStore } from '@/stores/auth-store';
import { useAccountStore } from '@/stores/account-store';
import { tradingApi } from '@/lib/api';
import { formatPrice } from '@/lib/utils';

const QUICK_VOLUMES = [0.01, 0.05, 0.1, 0.5, 1.0, 5.0];
const QUICK_AMOUNTS = [50, 100, 250, 500, 1000, 5000];


interface OrderPanelProps {
  onClose?: () => void;
}

export function OrderPanel({ onClose }: OrderPanelProps) {
  const [volume, setVolume] = useState('0.10');
  const [investAmount, setInvestAmount] = useState('100');
  const [stopLoss, setStopLoss] = useState('');
  const [takeProfit, setTakeProfit] = useState('');
  const [side, setSide] = useState<'BUY' | 'SELL'>('BUY');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [showSL, setShowSL] = useState(false);
  const [showTP, setShowTP] = useState(false);
  const [slMode, setSlMode] = useState<'price' | 'amount'>('amount');
  const [tpMode, setTpMode] = useState<'price' | 'amount'>('amount');
  const [slAmount, setSlAmount] = useState('');
  const [tpAmount, setTpAmount] = useState('');
  const [orderType, setOrderType] = useState<'MARKET' | 'LIMIT' | 'STOP'>('MARKET');
  const [limitPrice, setLimitPrice] = useState('');

  const selectedSymbol = useTradingStore((s) => s.selectedSymbol);
  const getPrice = useTradingStore((s) => s.getPrice);
  const instruments = useTradingStore((s) => s.instruments);
  const positions = useTradingStore((s) => s.positions);
  const oneClickTrading = useTradingStore((s) => s.oneClickTrading);
  const { token, tenantId, isDealerManaged } = useAuthStore();

  const price = getPrice(selectedSymbol);
  const instrument = instruments.find((i) => i.symbol === selectedSymbol);
  const bid = price?.bid || 0;
  const ask = price?.ask || 0;
  const decimals = selectedSymbol.includes('JPY') ? 3 : selectedSymbol.startsWith('BTC') ? 2 : 5;
  const displaySymbol = selectedSymbol.replace(/([A-Z]{3})([A-Z]{3,})/, '$1/$2');

  const lotSize = instrument?.lot_size || 100000;
  // Effective leverage for this client and instrument, from the server
  // (account leverage capped by country × instrument). No fallback guess.
  const leverage = instrument?.leverage ?? 0;
  const base = selectedSymbol.slice(0, 3);
  const quote = selectedSymbol.slice(-3);
  const mid = (bid + ask) / 2;
  const amt = parseFloat(investAmount) || 0;

  // Regular (non-dealer) mode: trader enters a $ amount (margin they want to
  // commit); derive the lot volume from that so we keep the backend contract
  // unchanged (volume in lots). Dealer mode keeps its own invest_amount path.
  const computedLots = !isDealerManaged && leverage > 0 && mid > 0 && lotSize > 0
    ? Math.max(0.01, Math.round((amt * leverage) / (lotSize * mid) * 100) / 100)
    : 0;
  const vol = isDealerManaged ? parseFloat(volume) || 0 : computedLots;

  const marginEstimate = leverage > 0 ? vol * lotSize * mid / leverage : 0;
  const pipValueQuote = vol * lotSize * (instrument?.pip_size || 0.0001);
  const pipValueUsd = quote === 'USD' ? pipValueQuote : base === 'USD' && mid > 0 ? pipValueQuote / mid : null;
  const fmtSmall = (v: number) => v.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: v !== 0 && Math.abs(v) < 0.01 ? 4 : 2 });
  const pipValueText = pipValueUsd !== null ? `$${fmtSmall(pipValueUsd)}` : `${fmtSmall(pipValueQuote)} ${quote}`;

  // Convert between amount ($) and price for SL/TP
  const entryPrice = side === 'BUY' ? ask : bid;
  const positionSize = isDealerManaged ? (amt / 100) : (vol * lotSize); // dealer: invest in dollars, regular: computed volume * lotSize

  const amountToPrice = (amount: number, isSL: boolean): number => {
    if (positionSize <= 0 || entryPrice <= 0) return 0;
    const priceDelta = amount / positionSize;
    if (isSL) return side === 'BUY' ? entryPrice - priceDelta : entryPrice + priceDelta;
    return side === 'BUY' ? entryPrice + priceDelta : entryPrice - priceDelta;
  };

  const priceToAmount = (targetPrice: number, isSL: boolean): number => {
    if (positionSize <= 0 || entryPrice <= 0) return 0;
    const priceDelta = Math.abs(targetPrice - entryPrice);
    return priceDelta * positionSize;
  };

  // Sync amount → price
  const handleSlAmountChange = (val: string) => {
    setSlAmount(val);
    const a = parseFloat(val);
    if (!isNaN(a) && a > 0) {
      setStopLoss(formatPrice(amountToPrice(a, true), decimals));
    }
  };
  const handleTpAmountChange = (val: string) => {
    setTpAmount(val);
    const a = parseFloat(val);
    if (!isNaN(a) && a > 0) {
      setTakeProfit(formatPrice(amountToPrice(a, false), decimals));
    }
  };
  // Sync price → amount
  const handleSlPriceChange = (val: string) => {
    setStopLoss(val);
    const p = parseFloat(val);
    if (!isNaN(p) && p > 0) {
      setSlAmount(priceToAmount(p, true).toFixed(2));
    }
  };
  const handleTpPriceChange = (val: string) => {
    setTakeProfit(val);
    const p = parseFloat(val);
    if (!isNaN(p) && p > 0) {
      setTpAmount(priceToAmount(p, false).toFixed(2));
    }
  };

  // SL/TP validation
  const slError = useMemo(() => {
    if (!showSL || !stopLoss) return '';
    const sl = parseFloat(stopLoss);
    if (isNaN(sl)) return '';
    const refPrice = side === 'BUY' ? bid : ask;
    if (refPrice <= 0) return '';
    if (side === 'BUY' && sl >= refPrice) return 'SL must be below current price for BUY';
    if (side === 'SELL' && sl <= refPrice) return 'SL must be above current price for SELL';
    return '';
  }, [showSL, stopLoss, side, bid, ask]);

  const tpError = useMemo(() => {
    if (!showTP || !takeProfit) return '';
    const tp = parseFloat(takeProfit);
    if (isNaN(tp)) return '';
    const refPrice = side === 'BUY' ? ask : bid;
    if (refPrice <= 0) return '';
    if (side === 'BUY' && tp <= refPrice) return 'TP must be above current price for BUY';
    if (side === 'SELL' && tp >= refPrice) return 'TP must be below current price for SELL';
    return '';
  }, [showTP, takeProfit, side, bid, ask]);

  const handleOrder = async () => {
    if (!token || !tenantId) return;
    if (slError || tpError) { setError(slError || tpError); return; }
    setLoading(true);
    setError('');
    setSuccess('');

    // 25/12/2026 — optimistic insert: show the position immediately so the
    // trader never waits on the server round-trip. The id starts with
    // "pending-"; getPositions() replaces it with the real row on the next poll.
    const execPrice = side === 'BUY' ? ask : bid;
    const openPriceInt = Math.round(execPrice * 100000);
    const pendingId = `pending-${Date.now()}`;
    const optimistic = {
      id: pendingId,
      symbol: selectedSymbol,
      display_name: instrument?.display_name || selectedSymbol,
      side,
      volume: isDealerManaged ? 0.01 : computedLots,
      open_price: String(openPriceInt),
      pnl: '0',
      swap: isDealerManaged ? String(Math.round(amt * 100)) : '0',
      pnl_target: null,
      scheduled_close_at: null,
      open_time: new Date().toISOString(),
      status: 'OPEN',
      pip_size: instrument?.pip_size || 0.00001,
      lot_size: lotSize,
      stop_loss: stopLoss ? parseFloat(stopLoss) : null,
      take_profit: takeProfit ? parseFloat(takeProfit) : null,
    };
    useTradingStore.getState().optimisticAddPosition(optimistic);
    const removeOptimistic = () => useTradingStore.getState().removePosition(pendingId);

    // PR D.3: route the order to the active sub-account. Omit `account_id`
    // when nothing has been selected yet; the server then falls back to the
    // user's default account.
    const activeAccountId = useAccountStore.getState().currentAccountId;
    try {
      await tradingApi.placeOrder(token, tenantId, {
        symbol: selectedSymbol,
        side,
        type: orderType,
        volume: isDealerManaged ? 0.01 : computedLots,
        // LIMIT/STOP need a trigger price; MARKET ignores it server-side.
        ...(orderType !== 'MARKET' && limitPrice ? { price: parseFloat(limitPrice) } : {}),
        // 1-Click mode skips SL/TP for the fastest possible entry.
        stop_loss: (!oneClickTrading && stopLoss) ? parseFloat(stopLoss) : undefined,
        take_profit: (!oneClickTrading && takeProfit) ? parseFloat(takeProfit) : undefined,
        ...(isDealerManaged ? { invest_amount: Math.round(amt * 100) } : {}),
        ...(activeAccountId ? { account_id: activeAccountId } : {}),
      });
      setSuccess(`${side} $${amt} ${displaySymbol}`);
      setTimeout(() => setSuccess(''), 3000);
      // Pull the real list right away so the pending row is replaced without
      // waiting the next 1.5 s poll tick.
      tradingApi.getPositions(token, tenantId)
        .then((data: any) => {
          removeOptimistic();
          useTradingStore.getState().setPositions(data);
        })
        .catch(() => {});
    } catch (err: any) {
      removeOptimistic();
      setError(trServer(err.message));
      setTimeout(() => setError(''), 5000);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex flex-col h-full w-full min-w-0 no-select">
      {/* Header with close */}
      <div className="relative flex items-center justify-between px-3 md:px-4 py-3 border-b border-border/50">
        <span className="absolute inset-x-0 top-0 h-[2px] bg-orange-600" />
        <div className="flex flex-col gap-0.5">
          <span className="text-[10px] font-semibold uppercase tracking-[0.22em] text-muted-foreground">{tr('Order ticket')}</span>
          <div className="flex items-baseline gap-2">
            <span className="font-serif text-lg leading-none tracking-tight">{displaySymbol}</span>
            {instrument?.display_name && <span className="text-[10px] font-bold uppercase tracking-[0.22em] text-muted-foreground">{instrument.display_name}</span>}
          </div>
        </div>
        {onClose && (
          <button onClick={onClose} className="w-7 h-7 flex items-center justify-center rounded-lg hover:bg-secondary/50 text-muted-foreground hover:text-foreground transition-colors">
            <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        )}
      </div>

      <div className="flex-1 overflow-y-auto">
        <div className="px-3 md:px-4 py-4 space-y-5">
          {/* Buy / Sell toggle */}
          <div className="grid grid-cols-2 gap-2">
            <button
              onClick={() => setSide('SELL')}
              aria-pressed={side === 'SELL'}
              className={`rounded-md border px-3 py-2.5 text-left transition-colors ${
                side === 'SELL' ? 'border-sell bg-sell/10' : 'border-border hover:border-sell/50'
              }`}
            >
              <div className={`text-[10px] font-bold uppercase tracking-[0.22em] ${side === 'SELL' ? 'text-sell' : 'text-muted-foreground'}`}>{tr('Sell')}</div>
              <div className="mt-0.5 font-serif text-base md:text-[18px] leading-none tabular-nums text-sell">{price ? formatPrice(bid, decimals) : '—'}</div>
            </button>
            <button
              onClick={() => setSide('BUY')}
              aria-pressed={side === 'BUY'}
              className={`rounded-md border px-3 py-2.5 text-right transition-colors ${
                side === 'BUY' ? 'border-buy bg-buy/10' : 'border-border hover:border-buy/50'
              }`}
            >
              <div className={`text-[10px] font-bold uppercase tracking-[0.22em] ${side === 'BUY' ? 'text-buy' : 'text-muted-foreground'}`}>{tr('Buy')}</div>
              <div className="mt-0.5 font-serif text-base md:text-[18px] leading-none tabular-nums text-buy">{price ? formatPrice(ask, decimals) : '—'}</div>
            </button>
          </div>

          {isDealerManaged ? (
            /* ── Investment Amount mode (dealer-managed clients) ── */
            <>
              <div className="text-center">
                <div className="flex items-center justify-center gap-3">
                  <button
                    onClick={() => setInvestAmount(String(Math.max(10, amt - 50)))}
                    className="w-9 h-9 md:w-10 md:h-10 flex items-center justify-center rounded-md bg-secondary/30 hover:bg-secondary/50 text-base font-medium transition-colors"
                  >
                    −
                  </button>
                  <div className="flex items-baseline">
                    <span className="font-serif text-xl text-muted-foreground mr-1">$</span>
                    <input
                      type="number"
                      step="10"
                      min="10"
                      max="100000"
                      value={investAmount}
                      onChange={(e) => setInvestAmount(e.target.value)}
                      className="w-24 md:w-28 bg-transparent font-serif text-2xl md:text-3xl leading-none tracking-tight text-center tabular text-foreground focus:outline-none"
                    />
                  </div>
                  <button
                    onClick={() => setInvestAmount(String(Math.min(100000, amt + 50)))}
                    className="w-9 h-9 md:w-10 md:h-10 flex items-center justify-center rounded-md bg-secondary/30 hover:bg-secondary/50 text-base font-medium transition-colors"
                  >
                    +
                  </button>
                </div>
                <span className="mt-2 block text-[10px] font-bold uppercase tracking-[0.2em] text-muted-foreground">{tr('Investment Amount')}</span>
              </div>

              {/* Quick amounts */}
              <div className="flex md:justify-center gap-2 flex-nowrap overflow-x-auto scrollbar-none -mx-3 px-3 md:mx-0 md:px-0 md:flex-wrap md:gap-1.5">
                {QUICK_AMOUNTS.map((a) => (
                  <button
                    key={a}
                    onClick={() => setInvestAmount(String(a))}
                    className={`shrink-0 text-[10px] px-2.5 py-1 rounded-full font-medium transition-all ${
                      amt === a
                        ? 'bg-orange-600/15 text-orange-600 ring-1 ring-orange-600/30'
                        : 'bg-secondary/20 text-muted-foreground hover:text-foreground'
                    }`}
                  >
                    ${a.toLocaleString()}
                  </button>
                ))}
              </div>

              {/* Trade info */}
              <div className="space-y-2 py-2 border-y border-border/30">
                <InfoRow label={tr('Investment')} value={`$${amt.toLocaleString()}`} />
                <InfoRow label={tr('Instrument')} value={displaySymbol} />
              </div>
            </>
          ) : (
            /* ── Amount ($) mode (regular clients) — the trader picks how much
               to put up, we convert to lots behind the scenes. ── */
            <>
              <div className="text-center">
                <div className="flex items-center justify-center gap-3">
                  <button
                    onClick={() => setInvestAmount(String(Math.max(10, amt - 50)))}
                    className="w-9 h-9 md:w-10 md:h-10 flex items-center justify-center rounded-md bg-secondary/30 hover:bg-secondary/50 text-base font-medium transition-colors"
                  >
                    −
                  </button>
                  <div className="flex items-baseline">
                    <span className="font-serif text-xl text-muted-foreground mr-1">$</span>
                    <input
                      type="number"
                      step="10"
                      min="10"
                      max="100000"
                      value={investAmount}
                      onChange={(e) => setInvestAmount(e.target.value)}
                      className="w-24 md:w-28 bg-transparent font-serif text-2xl md:text-3xl leading-none tracking-tight text-center tabular text-foreground focus:outline-none"
                    />
                  </div>
                  <button
                    onClick={() => setInvestAmount(String(Math.min(100000, amt + 50)))}
                    className="w-9 h-9 md:w-10 md:h-10 flex items-center justify-center rounded-md bg-secondary/30 hover:bg-secondary/50 text-base font-medium transition-colors"
                  >
                    +
                  </button>
                </div>
                <span className="mt-2 block text-[10px] font-bold uppercase tracking-[0.2em] text-muted-foreground">{tr('Investment Amount')}</span>
              </div>

              {/* Quick amounts */}
              <div className="flex md:justify-center gap-2 flex-nowrap overflow-x-auto scrollbar-none -mx-3 px-3 md:mx-0 md:px-0 md:flex-wrap md:gap-1.5">
                {QUICK_AMOUNTS.map((a) => (
                  <button
                    key={a}
                    onClick={() => setInvestAmount(String(a))}
                    className={`shrink-0 text-[10px] px-2.5 py-1 rounded-full font-medium transition-all ${
                      amt === a
                        ? 'bg-orange-600/15 text-orange-600 ring-1 ring-orange-600/30'
                        : 'bg-secondary/20 text-muted-foreground hover:text-foreground'
                    }`}
                  >
                    ${a.toLocaleString()}
                  </button>
                ))}
              </div>

              {/* Trade info — computed position size derived from amount */}
              <div className="space-y-2 py-2 border-y border-border/30">
                <InfoRow label={tr('Position Size')} value={computedLots > 0 ? `${computedLots.toFixed(2)} ${tr('lot')}` : '—'} />
                <InfoRow label={tr('Pip Value')} value={pipValueText} />
                <InfoRow label={tr('Leverage')} value={leverage > 0 ? `1:${leverage}` : '—'} />
              </div>
            </>
          )}

          {/* Order type selector — Market / Limit / Stop */}
          <div className="grid grid-cols-3 gap-1 rounded-md bg-secondary/20 p-1">
            {(['MARKET', 'LIMIT', 'STOP'] as const).map((t) => (
              <button
                key={t}
                onClick={() => {
                  setOrderType(t);
                  if (t !== 'MARKET' && !limitPrice) {
                    setLimitPrice(formatPrice(side === 'BUY' ? ask : bid, decimals));
                  }
                }}
                className={`py-2 rounded text-[10px] font-bold uppercase tracking-[0.18em] transition-colors ${
                  orderType === t
                    ? 'bg-primary text-primary-foreground'
                    : 'text-muted-foreground hover:text-foreground'
                }`}
              >
                {tr(t === 'MARKET' ? 'Market' : t === 'LIMIT' ? 'Limit' : 'Stop')}
              </button>
            ))}
          </div>

          {orderType !== 'MARKET' && (
            <div className="space-y-1">
              <label className="text-[10px] uppercase tracking-[0.18em] text-muted-foreground">
                {orderType === 'LIMIT' ? tr('Limit price') : tr('Trigger price')}
              </label>
              <input
                type="number"
                step={10 ** -decimals}
                value={limitPrice}
                onChange={(e) => setLimitPrice(e.target.value)}
                placeholder={formatPrice(side === 'BUY' ? ask : bid, decimals)}
                className="w-full bg-secondary/30 rounded-md px-3 py-2 text-sm font-mono focus:outline-none focus:ring-1 focus:ring-primary/50"
              />
              <p className="text-[9px] text-muted-foreground">
                {orderType === 'LIMIT'
                  ? tr('Order fires only if the market trades at your price or better.')
                  : tr('Order becomes a market order once the price is reached.')}
              </p>
            </div>
          )}

          {/* SL / TP buttons — stacked on mobile, side-by-side on desktop.
              Hidden when the trader turned on 1-Click (fast entry mode). */}
          {!oneClickTrading && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
            <button
              onClick={() => {
                setShowSL(!showSL);
                if (!showSL && !stopLoss) {
                  setStopLoss(formatPrice(side === 'BUY' ? bid * 0.99 : ask * 1.01, decimals));
                }
              }}
              className={`flex-1 py-2.5 rounded-md text-[10px] font-bold uppercase tracking-[0.18em] transition-colors border ${
                showSL
                  ? 'bg-sell text-white border-sell'
                  : 'bg-sell/10 text-sell border-sell/30 hover:bg-sell/20'
              }`}
            >
              {tr('Stop Loss')}
            </button>
            <button
              onClick={() => {
                setShowTP(!showTP);
                if (!showTP && !takeProfit) {
                  setTakeProfit(formatPrice(side === 'BUY' ? ask * 1.01 : bid * 0.99, decimals));
                }
              }}
              className={`flex-1 py-2.5 rounded-md text-[10px] font-bold uppercase tracking-[0.18em] transition-colors border ${
                showTP
                  ? 'bg-buy text-white border-buy'
                  : 'bg-buy/10 text-buy border-buy/30 hover:bg-buy/20'
              }`}
            >
              {tr('Take Profit')}
            </button>
          </div>
          )}
          {oneClickTrading && (
            <div className="rounded-md surface-brand px-3 py-2 text-[10px] font-bold uppercase tracking-[0.2em] text-center">
              {tr('1-Click mode: SL / TP skipped')}
            </div>
          )}

          {/* SL input (shown when SL active) */}
          {!oneClickTrading && showSL && (
            <div className="space-y-2">
              {/* Mode toggle */}
              <div className="flex justify-center">
                <div className="inline-flex bg-secondary/20 rounded-lg p-0.5 text-[10px]">
                  <button onClick={() => setSlMode('amount')} className={`px-3 py-1 rounded-md font-semibold transition-all ${slMode === 'amount' ? 'bg-sell/20 text-sell' : 'text-muted-foreground'}`}>
                    {tr('$ Amount')}
                  </button>
                  <button onClick={() => setSlMode('price')} className={`px-3 py-1 rounded-md font-semibold transition-all ${slMode === 'price' ? 'bg-sell/20 text-sell' : 'text-muted-foreground'}`}>
                    {tr('Price')}
                  </button>
                </div>
              </div>
              {slMode === 'amount' ? (
                <div className="flex items-center justify-center gap-3">
                  <button
                    onClick={() => { const v = parseFloat(slAmount) || 50; handleSlAmountChange(String(Math.max(1, v - 10))); }}
                    className="w-8 h-8 flex items-center justify-center rounded-lg bg-sell/10 hover:bg-sell/20 text-sell font-bold transition-colors"
                  >−</button>
                  <div className="flex items-center">
                    <span className="text-lg font-bold text-sell mr-1">-$</span>
                    <input
                      type="number"
                      step="10"
                      min="1"
                      value={slAmount}
                      onChange={(e) => handleSlAmountChange(e.target.value)}
                      placeholder="50"
                      className="w-24 bg-transparent text-lg font-mono font-bold text-center text-foreground focus:outline-none placeholder:text-muted-foreground/30"
                    />
                  </div>
                  <button
                    onClick={() => { const v = parseFloat(slAmount) || 50; handleSlAmountChange(String(v + 10)); }}
                    className="w-8 h-8 flex items-center justify-center rounded-lg bg-sell/10 hover:bg-sell/20 text-sell font-bold transition-colors"
                  >+</button>
                </div>
              ) : (
                <div className="flex items-center justify-center gap-3">
                  <button
                    onClick={() => { const v = parseFloat(stopLoss) || (side === 'BUY' ? bid - 0.001 : ask + 0.001); handleSlPriceChange((v - 0.0001).toFixed(decimals)); }}
                    className="w-8 h-8 flex items-center justify-center rounded-lg bg-sell/10 hover:bg-sell/20 text-sell font-bold transition-colors"
                  >−</button>
                  <input
                    type="number"
                    step="0.00001"
                    value={stopLoss}
                    onChange={(e) => handleSlPriceChange(e.target.value)}
                    placeholder={formatPrice(side === 'BUY' ? bid * 0.99 : ask * 1.01, decimals)}
                    className="w-32 bg-transparent text-lg font-mono font-bold text-center text-foreground focus:outline-none placeholder:text-muted-foreground/30"
                  />
                  <button
                    onClick={() => { const v = parseFloat(stopLoss) || (side === 'BUY' ? bid - 0.001 : ask + 0.001); handleSlPriceChange((v + 0.0001).toFixed(decimals)); }}
                    className="w-8 h-8 flex items-center justify-center rounded-lg bg-sell/10 hover:bg-sell/20 text-sell font-bold transition-colors"
                  >+</button>
                </div>
              )}
              {stopLoss && !slError && (
                <div className="text-[10px] text-center text-muted-foreground">
                  Close at {stopLoss} · Loss: -${slAmount || '0'}
                </div>
              )}
              {slError && <div className="text-[10px] text-center text-sell font-medium">{slError}</div>}
            </div>
          )}

          {/* TP input (shown when TP active) */}
          {!oneClickTrading && showTP && (
            <div className="space-y-2">
              {/* Mode toggle */}
              <div className="flex justify-center">
                <div className="inline-flex bg-secondary/20 rounded-lg p-0.5 text-[10px]">
                  <button onClick={() => setTpMode('amount')} className={`px-3 py-1 rounded-md font-semibold transition-all ${tpMode === 'amount' ? 'bg-buy/20 text-buy' : 'text-muted-foreground'}`}>
                    {tr('$ Amount')}
                  </button>
                  <button onClick={() => setTpMode('price')} className={`px-3 py-1 rounded-md font-semibold transition-all ${tpMode === 'price' ? 'bg-buy/20 text-buy' : 'text-muted-foreground'}`}>
                    {tr('Price')}
                  </button>
                </div>
              </div>
              {tpMode === 'amount' ? (
                <div className="flex items-center justify-center gap-3">
                  <button
                    onClick={() => { const v = parseFloat(tpAmount) || 100; handleTpAmountChange(String(Math.max(1, v - 10))); }}
                    className="w-8 h-8 flex items-center justify-center rounded-lg bg-buy/10 hover:bg-buy/20 text-buy font-bold transition-colors"
                  >−</button>
                  <div className="flex items-center">
                    <span className="text-lg font-bold text-buy mr-1">+$</span>
                    <input
                      type="number"
                      step="10"
                      min="1"
                      value={tpAmount}
                      onChange={(e) => handleTpAmountChange(e.target.value)}
                      placeholder="100"
                      className="w-24 bg-transparent text-lg font-mono font-bold text-center text-foreground focus:outline-none placeholder:text-muted-foreground/30"
                    />
                  </div>
                  <button
                    onClick={() => { const v = parseFloat(tpAmount) || 100; handleTpAmountChange(String(v + 10)); }}
                    className="w-8 h-8 flex items-center justify-center rounded-lg bg-buy/10 hover:bg-buy/20 text-buy font-bold transition-colors"
                  >+</button>
                </div>
              ) : (
                <div className="flex items-center justify-center gap-3">
                  <button
                    onClick={() => { const v = parseFloat(takeProfit) || (side === 'BUY' ? ask + 0.001 : bid - 0.001); handleTpPriceChange((v - 0.0001).toFixed(decimals)); }}
                    className="w-8 h-8 flex items-center justify-center rounded-lg bg-buy/10 hover:bg-buy/20 text-buy font-bold transition-colors"
                  >−</button>
                  <input
                    type="number"
                    step="0.00001"
                    value={takeProfit}
                    onChange={(e) => handleTpPriceChange(e.target.value)}
                    placeholder={formatPrice(side === 'BUY' ? ask * 1.01 : bid * 0.99, decimals)}
                    className="w-32 bg-transparent text-lg font-mono font-bold text-center text-foreground focus:outline-none placeholder:text-muted-foreground/30"
                  />
                  <button
                    onClick={() => { const v = parseFloat(takeProfit) || (side === 'BUY' ? ask + 0.001 : bid - 0.001); handleTpPriceChange((v + 0.0001).toFixed(decimals)); }}
                    className="w-8 h-8 flex items-center justify-center rounded-lg bg-buy/10 hover:bg-buy/20 text-buy font-bold transition-colors"
                  >+</button>
                </div>
              )}
              {takeProfit && !tpError && (
                <div className="text-[10px] text-center text-muted-foreground">
                  Close at {takeProfit} · Profit: +${tpAmount || '0'}
                </div>
              )}
              {tpError && <div className="text-[10px] text-center text-sell font-medium">{tpError}</div>}
            </div>
          )}

          {/* Feedback */}
          {success && (
            <div className="text-[11px] text-buy bg-buy/10 rounded-xl px-3 py-2 text-center font-medium">
              {success}
            </div>
          )}
          {error && (
            <div className="text-[11px] text-sell bg-sell/10 rounded-xl px-3 py-2 text-center font-medium">
              {error}
            </div>
          )}
        </div>
      </div>

      {/* Bottom: Execute button — always visible */}
      <div className="px-3 md:px-4 py-3 border-t border-border/50">
        <button
          onClick={handleOrder}
          disabled={loading || (side === 'BUY' ? ask === 0 : bid === 0) || !!slError || !!tpError}
          className={`w-full py-2.5 md:py-3 rounded-full text-white font-medium text-[13px] uppercase tracking-[0.18em] transition-all disabled:opacity-40 active:scale-[0.98] ${
            side === 'BUY'
              ? 'bg-buy hover:bg-buy/90'
              : 'bg-sell hover:bg-sell/90'
          }`}
        >
          {loading ? tr('Executing...') : `${side === 'BUY' ? tr('Buy') : tr('Sell')} $${amt} ${displaySymbol}`}
        </button>
      </div>
    </div>
  );
}

function InfoRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between text-[11px]">
      <span className="text-muted-foreground">{label}</span>
      <span className="font-mono font-medium">{value}</span>
    </div>
  );
}

function ToggleSection({ label, enabled, onToggle, children }: {
  label: string; enabled: boolean; onToggle: () => void; children: React.ReactNode;
}) {
  return (
    <div>
      <button onClick={onToggle} className="flex items-center justify-between w-full">
        <span className="text-xs font-medium text-foreground">{label}</span>
        <div className={`w-9 h-5 rounded-full transition-colors flex items-center px-0.5 ${
          enabled ? 'bg-primary' : 'bg-secondary/50'
        }`}>
          <div className={`w-4 h-4 rounded-full bg-white shadow-sm transition-transform ${
            enabled ? 'translate-x-4' : 'translate-x-0'
          }`} />
        </div>
      </button>
      {enabled && children}
    </div>
  );
}

