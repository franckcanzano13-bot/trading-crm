'use client';
import { tr } from '@/lib/tr';
import { useEffect, useState, useMemo } from 'react';
import { useAuthStore } from '@/stores/auth-store';
import { accountApi, tradingApi } from '@/lib/api';
import { formatCurrency, formatPnl } from '@/lib/utils';

type Tab = 'trades' | 'transactions';

export function ClientHistory() {
  const { token, tenantId } = useAuthStore();
  const [tab, setTab] = useState<Tab>('trades');
  const [trades, setTrades] = useState<any[]>([]);
  const [transactions, setTransactions] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!token || !tenantId) return;
    setLoading(true);
    Promise.allSettled([
      tradingApi.getTradeHistory(token, tenantId).then(setTrades),
      accountApi.getTransactions(token, tenantId).then(setTransactions),
    ]).finally(() => setLoading(false));
  }, [token, tenantId]);

  const totalPnl = useMemo(
    () => trades.reduce((sum: number, t: any) => sum + (parseFloat(t.pnl) || 0), 0),
    [trades],
  );
  const totalPnlFmt = formatPnl(totalPnl);

  const deposits = useMemo(
    () => transactions.filter((t: any) => t.type === 'DEPOSIT'),
    [transactions],
  );
  const withdrawals = useMemo(
    () => transactions.filter((t: any) => t.type === 'WITHDRAWAL'),
    [transactions],
  );

  const totalDeposits = useMemo(
    () => deposits.reduce((sum: number, t: any) => sum + (parseFloat(t.amount) || 0), 0),
    [deposits],
  );
  const totalWithdrawals = useMemo(
    () => withdrawals.reduce((sum: number, t: any) => sum + (parseFloat(t.amount) || 0), 0),
    [withdrawals],
  );

  return (
    <div className="p-8 max-w-6xl mx-auto space-y-8">
      {/* Editorial header */}
      <header className="border-t-[2px] border-orange-600 pt-5">
        <div className="flex items-center gap-3 text-[11px] uppercase tracking-[0.22em] text-muted-foreground">
          <span>{tr('Archive')}</span>
          <span className="text-orange-600">·</span>
          <span>{tr('Trading log')}</span>
        </div>
        <h1 className="mt-3 font-serif italic text-5xl leading-[1] tracking-tight text-foreground">{tr('History')}</h1>
        <p className="mt-2 text-sm text-muted-foreground max-w-xl">
          {tr('Review your past trades and account transactions')}
        </p>
      </header>

      {/* Summary Cards — colored surfaces */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-5">
        {/* Total P&L */}
        <div className={`rounded-2xl card-modern p-5 ${totalPnl >= 0 ? 'surface-success' : 'surface-danger'}`}>
          <div className="flex items-center gap-3 mb-3">
            <div className={`w-10 h-10 rounded-2xl flex items-center justify-center ${
              totalPnl >= 0 ? 'bg-emerald-500/20 text-emerald-700 dark:text-emerald-300' : 'bg-rose-500/20 text-rose-700 dark:text-rose-300'
            }`}>
              <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.75} d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z" />
              </svg>
            </div>
            <span className="text-[10px] font-bold uppercase tracking-[0.2em]">{tr('Total P&L')}</span>
          </div>
          <div className="text-2xl font-bold price-value">
            {loading ? '---' : totalPnlFmt.text}
          </div>
          <p className="text-xs opacity-80 mt-1.5">
            {tr(trades.length === 1 ? '{n} closed trade' : '{n} closed trades', { n: trades.length })}
          </p>
        </div>

        {/* Total Deposits */}
        <div className="rounded-2xl card-modern p-5 surface-info">
          <div className="flex items-center gap-3 mb-3">
            <div className="w-10 h-10 rounded-2xl bg-sky-500/20 text-sky-700 dark:text-sky-300 flex items-center justify-center">
              <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.75} d="M12 6v12m0-12l-4 4m4-4l4 4" />
              </svg>
            </div>
            <span className="text-[10px] font-bold uppercase tracking-[0.2em]">{tr('Total Deposits')}</span>
          </div>
          <div className="text-2xl font-bold price-value">
            {loading ? '---' : formatCurrency(totalDeposits)}
          </div>
          <p className="text-xs opacity-80 mt-1.5">
            {tr(deposits.length === 1 ? '{n} deposit' : '{n} deposits', { n: deposits.length })}
          </p>
        </div>

        {/* Total Withdrawals */}
        <div className="rounded-2xl card-modern p-5 surface-warn">
          <div className="flex items-center gap-3 mb-3">
            <div className="w-10 h-10 rounded-2xl bg-amber-500/20 text-amber-700 dark:text-amber-300 flex items-center justify-center">
              <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.75} d="M12 18V6m0 12l-4-4m4 4l4-4" />
              </svg>
            </div>
            <span className="text-[10px] font-bold uppercase tracking-[0.2em]">{tr('Total Withdrawals')}</span>
          </div>
          <div className="text-2xl font-bold price-value">
            {loading ? '---' : formatCurrency(totalWithdrawals)}
          </div>
          <p className="text-xs opacity-80 mt-1.5">
            {tr(withdrawals.length === 1 ? '{n} withdrawal' : '{n} withdrawals', { n: withdrawals.length })}
          </p>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex gap-1 border-b border-border">
        <button
          onClick={() => setTab('trades')}
          className={`relative px-5 py-2.5 text-sm font-medium transition-colors ${
            tab === 'trades' ? 'text-foreground' : 'text-muted-foreground hover:text-foreground'
          }`}
        >
          <span className="flex items-center gap-2">
            <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M13 7h8m0 0v8m0-8l-8 8-4-4-6 6" />
            </svg>
            {tr('Trade History')}
            <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-primary/10 text-primary font-semibold tabular-nums">
              {trades.length}
            </span>
          </span>
          {tab === 'trades' && (
            <div className="absolute bottom-0 left-0 right-0 h-0.5 bg-primary rounded-full" />
          )}
        </button>
        <button
          onClick={() => setTab('transactions')}
          className={`relative px-5 py-2.5 text-sm font-medium transition-colors ${
            tab === 'transactions' ? 'text-foreground' : 'text-muted-foreground hover:text-foreground'
          }`}
        >
          <span className="flex items-center gap-2">
            <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M12 8c-1.657 0-3 .895-3 2s1.343 2 3 2 3 .895 3 2-1.343 2-3 2m0-8V7m0 10v1M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
            </svg>
            {tr('Transactions')}
            <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-primary/10 text-primary font-semibold tabular-nums">
              {transactions.length}
            </span>
          </span>
          {tab === 'transactions' && (
            <div className="absolute bottom-0 left-0 right-0 h-0.5 bg-primary rounded-full" />
          )}
        </button>
      </div>

      {/* Trades Tab */}
      {tab === 'trades' && (
        <>
          {loading ? (
            <div className="bg-card rounded-2xl card-modern p-10">
              <div className="flex flex-col items-center gap-3">
                <div className="w-8 h-8 border-2 border-primary/30 border-t-primary rounded-full animate-spin" />
                <p className="text-sm text-muted-foreground">{tr('Loading trades...')}</p>
              </div>
            </div>
          ) : trades.length === 0 ? (
            <div className="bg-card rounded-2xl card-modern p-10">
              <div className="flex flex-col items-center gap-4">
                <div className="w-16 h-16 rounded-2xl bg-secondary/50 flex items-center justify-center">
                  <svg className="w-8 h-8 text-muted-foreground/30" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1} d="M13 7h8m0 0v8m0-8l-8 8-4-4-6 6" />
                  </svg>
                </div>
                <div className="text-center">
                  <p className="text-sm font-medium text-muted-foreground">{tr('No trades yet')}</p>
                  <p className="text-xs text-muted-foreground/70 mt-1">
                    {tr('Your closed trades will appear here once you start trading.')}
                  </p>
                </div>
              </div>
            </div>
          ) : (
            <div className="bg-card rounded-2xl card-modern overflow-hidden">
              {/* Mobile card list */}
              <ul className="md:hidden divide-y divide-border/40">
                {trades.map((t: any) => {
                  const pnl = formatPnl(t.pnl);
                  const d = t.close_time || t.open_time;
                  return (
                    <li key={t.id} className="relative px-4 py-3 flex items-center gap-3">
                      <span className={`absolute left-0 top-2 bottom-2 w-1 rounded-r ${t.side === 'BUY' ? 'bg-buy' : 'bg-sell'}`} />
                      <div className="flex-1 min-w-0">
                        <div className="flex items-baseline gap-2">
                          <span className="font-serif text-base leading-none">{t.symbol}</span>
                          <span className={`chip ${t.side === 'BUY' ? 'chip-buy' : 'chip-sell'}`}>{t.side}</span>
                        </div>
                        <div className="mt-1 text-[11px] text-muted-foreground flex items-center gap-2">
                          <span className="tabular-nums">{t.volume} lots</span>
                          <span>·</span>
                          <span className="tabular-nums">{(Number(t.open_price) / 100000).toFixed(5)} → {t.close_price ? (Number(t.close_price) / 100000).toFixed(5) : '---'}</span>
                        </div>
                      </div>
                      <div className="text-right">
                        <div className={`font-mono font-bold text-sm tabular-nums ${pnl.color}`}>{pnl.text}</div>
                        <div className="text-[10px] text-muted-foreground mt-0.5 tabular-nums">
                          {d ? new Date(d).toLocaleDateString(undefined, { day: '2-digit', month: 'short' }) : ''}
                        </div>
                      </div>
                    </li>
                  );
                })}
              </ul>
              {/* Desktop table */}
              <div className="hidden md:block overflow-x-auto">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="surface-brand text-[10px] uppercase tracking-[0.18em] font-bold border-b border-border/50">
                      <th className="text-left px-5 py-3">{tr('Symbol')}</th>
                      <th className="text-left px-3 py-3">{tr('Side')}</th>
                      <th className="text-right px-3 py-3">{tr('Volume')}</th>
                      <th className="text-right px-3 py-3">{tr('Open Price')}</th>
                      <th className="text-right px-3 py-3">{tr('Close Price')}</th>
                      <th className="text-right px-3 py-3">P&L</th>
                      <th className="text-center px-3 py-3">{tr('Status')}</th>
                      <th className="text-right px-5 py-3">{tr('Date')}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border/30">
                    {trades.map((t: any, idx: number) => {
                      const pnl = formatPnl(t.pnl);
                      return (
                        <tr key={t.id} className={`transition-colors ${idx % 2 === 0 ? 'bg-transparent' : 'bg-secondary/30'} hover:bg-accent/40`}>
                          <td className="px-5 py-3">
                            <div className="flex items-center gap-2">
                              <span className={`w-1 h-5 rounded ${t.side === 'BUY' ? 'bg-buy' : 'bg-sell'}`} />
                              <span className="font-serif text-sm">{t.symbol}</span>
                            </div>
                          </td>
                          <td className="px-3 py-3">
                            <span className={`chip ${t.side === 'BUY' ? 'chip-buy' : 'chip-sell'}`}>{t.side}</span>
                          </td>
                          <td className="px-3 py-3 text-right font-mono tabular-nums">{t.volume}</td>
                          <td className="px-3 py-3 text-right font-mono tabular-nums">
                            {(Number(t.open_price) / 100000).toFixed(5)}
                          </td>
                          <td className="px-3 py-3 text-right font-mono tabular-nums">
                            {t.close_price ? (Number(t.close_price) / 100000).toFixed(5) : '---'}
                          </td>
                          <td className={`px-3 py-3 text-right font-mono font-semibold tabular-nums ${pnl.color}`}>
                            {pnl.text}
                          </td>
                          <td className="px-3 py-3 text-center">
                            <span className={`chip ${
                              t.status === 'CLOSED' ? 'chip-info'
                              : t.status === 'OPEN' ? 'chip-brand'
                              : 'chip-warn'
                            }`}>{t.status}</span>
                          </td>
                          <td className="px-5 py-3 text-right text-muted-foreground whitespace-nowrap tabular-nums">
                            {t.close_time
                              ? new Date(t.close_time).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })
                              : t.open_time
                                ? new Date(t.open_time).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })
                                : '---'}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
              {/* Footer summary row */}
              <div className="flex items-center justify-between px-5 py-3 surface-brand border-t border-border/50 text-xs">
                <span className="font-bold uppercase tracking-[0.18em]">{trades.length} trade{trades.length !== 1 ? 's' : ''} total</span>
                <span className={`font-semibold font-mono ${totalPnlFmt.color}`}>
                  Net P&L: {totalPnlFmt.text}
                </span>
              </div>
            </div>
          )}
        </>
      )}

      {/* Transactions Tab */}
      {tab === 'transactions' && (
        <>
          {loading ? (
            <div className="bg-card rounded-2xl card-modern p-10">
              <div className="flex flex-col items-center gap-3">
                <div className="w-8 h-8 border-2 border-primary/30 border-t-primary rounded-full animate-spin" />
                <p className="text-sm text-muted-foreground">{tr('Loading transactions...')}</p>
              </div>
            </div>
          ) : transactions.length === 0 ? (
            <div className="bg-card rounded-2xl card-modern p-10">
              <div className="flex flex-col items-center gap-4">
                <div className="w-16 h-16 rounded-2xl bg-secondary/50 flex items-center justify-center">
                  <svg className="w-8 h-8 text-muted-foreground/30" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1} d="M12 8c-1.657 0-3 .895-3 2s1.343 2 3 2 3 .895 3 2-1.343 2-3 2m0-8V7m0 10v1" />
                  </svg>
                </div>
                <div className="text-center">
                  <p className="text-sm font-medium text-muted-foreground">{tr('No transactions yet')}</p>
                  <p className="text-xs text-muted-foreground/70 mt-1">
                    {tr('Deposits and withdrawals will be listed here.')}
                  </p>
                </div>
              </div>
            </div>
          ) : (
            <div className="bg-card rounded-2xl card-modern overflow-hidden">
              {/* Mobile card list */}
              <ul className="md:hidden divide-y divide-border/40">
                {transactions.map((tx: any) => {
                  const isIn = tx.type === 'DEPOSIT';
                  return (
                    <li key={tx.id} className="px-4 py-3 flex items-center gap-3">
                      <div className={`w-9 h-9 rounded-full flex items-center justify-center flex-shrink-0 ${
                        isIn ? 'surface-success' : 'surface-warn'
                      }`}>
                        <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
                            d={isIn ? 'M5 10l7-7m0 0l7 7m-7-7v18' : 'M19 14l-7 7m0 0l-7-7m7 7V3'} />
                        </svg>
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="text-[11px] font-bold uppercase tracking-[0.18em]">{tx.type}</div>
                        <div className="text-[11px] text-muted-foreground truncate">{tx.description || '—'}</div>
                      </div>
                      <div className="text-right">
                        <div className={`font-mono font-bold text-sm tabular-nums ${isIn ? 'text-buy' : 'text-sell'}`}>
                          {isIn ? '+' : '−'}{formatCurrency(tx.amount)}
                        </div>
                        <div className="text-[10px] text-muted-foreground mt-0.5 tabular-nums">
                          {tx.created_at ? new Date(tx.created_at).toLocaleDateString(undefined, { day: '2-digit', month: 'short' }) : ''}
                        </div>
                      </div>
                    </li>
                  );
                })}
              </ul>
              {/* Desktop table */}
              <div className="hidden md:block overflow-x-auto">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="surface-brand text-[10px] uppercase tracking-[0.18em] font-bold border-b border-border/50">
                      <th className="text-left px-5 py-3">{tr('Type')}</th>
                      <th className="text-left px-3 py-3">{tr('Description')}</th>
                      <th className="text-right px-3 py-3">{tr('Amount')}</th>
                      <th className="text-right px-5 py-3">{tr('Date')}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border/30">
                    {transactions.map((tx: any, idx: number) => (
                      <tr key={tx.id} className={`transition-colors ${idx % 2 === 0 ? 'bg-transparent' : 'bg-secondary/30'} hover:bg-accent/40`}>
                        <td className="px-5 py-3">
                          <span className={`chip ${
                            tx.type === 'DEPOSIT' ? 'chip-success'
                            : tx.type === 'WITHDRAWAL' ? 'chip-warn'
                            : 'chip-info'
                          }`}>
                            {tx.type === 'DEPOSIT' ? (
                              <svg className="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 10l7-7m0 0l7 7m-7-7v18" />
                              </svg>
                            ) : tx.type === 'WITHDRAWAL' ? (
                              <svg className="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 14l-7 7m0 0l-7-7m7 7V3" />
                              </svg>
                            ) : null}
                            {tx.type}
                          </span>
                        </td>
                        <td className="px-3 py-3 text-muted-foreground">
                          {tx.description || '---'}
                        </td>
                        <td className={`px-3 py-3 text-right font-mono font-semibold tabular-nums ${
                          tx.type === 'DEPOSIT' ? 'text-buy' : 'text-sell'
                        }`}>
                          {tx.type === 'DEPOSIT' ? '+' : '−'}{formatCurrency(tx.amount)}
                        </td>
                        <td className="px-5 py-3 text-right text-muted-foreground whitespace-nowrap tabular-nums">
                          {tx.created_at
                            ? new Date(tx.created_at).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })
                            : '---'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              {/* Footer summary */}
              <div className="flex items-center justify-between px-5 py-3 surface-brand border-t border-border/50 text-xs">
                <span className="font-bold uppercase tracking-[0.18em]">
                  {transactions.length} transaction{transactions.length !== 1 ? 's' : ''} total
                </span>
                <div className="flex items-center gap-4">
                  <span className="text-buy font-semibold font-mono tabular-nums">↑ {formatCurrency(totalDeposits)}</span>
                  <span className="text-sell font-semibold font-mono tabular-nums">↓ {formatCurrency(totalWithdrawals)}</span>
                </div>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}
