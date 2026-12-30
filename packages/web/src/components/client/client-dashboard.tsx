'use client';
/**
 * Client dashboard — "premium dark" layout (17 Dec 2026): greeting and the
 * two main actions, one balance panel with the account figures, then open
 * positions and recent transactions. Flat panels, hairline borders, tabular
 * numbers; colours come from the theme (broker accent, buy / sell).
 *
 * Mobile pass (24 Dec 2026): single-column stack below md:, tightened
 * padding, numbers scaled down, CTAs full-width, positions become stacked
 * cards instead of overflowing rows.
 */
import { tr } from '@/lib/tr';
import { useEffect, useState } from 'react';
import { useAuthStore } from '@/stores/auth-store';
import { useNavigationStore } from '@/stores/navigation-store';
import { accountApi, tradingApi } from '@/lib/api';
import { formatCurrency } from '@/lib/utils';

const TX_LABELS: Record<string, string> = {
  DEPOSIT: 'Deposit',
  WITHDRAWAL: 'Withdrawal',
  TRADE_PROFIT: 'Trade profit',
  TRADE_LOSS: 'Trade loss',
  COMMISSION: 'Commission',
  SWAP: 'Swap',
  ADJUSTMENT: 'Adjustment',
};
const CREDITS = new Set(['DEPOSIT', 'TRADE_PROFIT']);

function greeting() {
  const h = new Date().getHours();
  return h < 12 ? tr('Good morning') : h < 18 ? tr('Good afternoon') : tr('Good evening');
}

function Figure({ label, value, tone }: { label: string; value: string; tone?: 'buy' | 'sell' }) {
  return (
    <div className="min-w-0">
      <div className="text-[10px] font-bold uppercase tracking-[0.2em] text-foreground/70">{label}</div>
      <div className={`mt-1 font-serif text-base md:text-lg font-medium tabular-nums tracking-tight truncate ${tone === 'buy' ? 'text-buy' : tone === 'sell' ? 'text-sell' : 'text-foreground'}`}>{value}</div>
    </div>
  );
}

function EmptyRow({ text, action, onAction }: { text: string; action: string; onAction: () => void }) {
  return (
    <div className="px-5 py-10 text-center">
      <p className="text-sm text-muted-foreground">{text}</p>
      <button onClick={onAction} className="mt-3 text-sm font-medium text-primary hover:underline">{action}</button>
    </div>
  );
}

export function ClientDashboard() {
  const { token, tenantId, user } = useAuthStore();
  const setPage = useNavigationStore((s) => s.setPage);
  const [account, setAccount] = useState<any>(null);
  const [positions, setPositions] = useState<any[]>([]);
  const [trades, setTrades] = useState<any[]>([]);
  const [transactions, setTransactions] = useState<any[]>([]);

  useEffect(() => {
    if (!token || !tenantId) return;
    accountApi.getAccount(token, tenantId).then(setAccount).catch(() => {});
    tradingApi.getPositions(token, tenantId).then((p) => setPositions(p || [])).catch(() => {});
    tradingApi.getTradeHistory(token, tenantId).then((t) => setTrades(t || [])).catch(() => {});
    accountApi.getTransactions(token, tenantId).then((t) => setTransactions(t || [])).catch(() => {});
  }, [token, tenantId]);

  const balance = Number(account?.balance ?? 0);
  const equity = Number(account?.equity ?? balance);
  const marginUsed = Number(account?.margin_used ?? 0);
  const freeMargin = equity - marginUsed;
  const wins = trades.filter((t: any) => Number(t.pnl) > 0).length;
  const winRate = trades.length > 0 ? `${((wins / trades.length) * 100).toFixed(0)} %` : '—';

  return (
    <div className="px-3 py-4 md:px-8 md:py-8 max-w-6xl mx-auto space-y-4 md:space-y-6">
      {/* Greeting + main actions */}
      <div className="border-t-[2px] border-orange-600 pt-5 flex flex-col md:flex-row md:flex-wrap md:items-end md:justify-between gap-3 md:gap-4">
        <div className="min-w-0">
          <p className="text-[10px] uppercase tracking-[0.22em] text-orange-600">{greeting()}</p>
          <h1 className="mt-2 font-serif italic text-3xl md:text-5xl tracking-tight leading-[1] text-foreground truncate">{user?.name || tr('Trader')}</h1>
        </div>
        <div className="flex flex-col gap-2 md:flex-row md:gap-2">
          <button onClick={() => setPage('deposit')}
            className="w-full md:w-auto inline-flex items-center justify-center gap-2 rounded-full bg-stone-950 dark:bg-white px-5 py-2.5 text-[11px] uppercase tracking-[0.14em] font-medium text-stone-50 dark:text-stone-950 transition-all hover:opacity-90">
            {tr('Deposit Funds')} <span className="text-orange-500">→</span>
          </button>
          <button onClick={() => setPage('trade')}
            className="w-full md:w-auto inline-flex items-center justify-center gap-2 rounded-full border border-border bg-card px-5 py-2.5 text-[11px] uppercase tracking-[0.14em] font-medium text-foreground transition hover:bg-secondary">
            {tr('Start Trading')} <span className="text-orange-500">→</span>
          </button>
        </div>
      </div>

      {/* Balance panel */}
      <div className="panel p-4 md:p-6 relative overflow-hidden">
        <div className="absolute top-0 left-0 right-0 h-[2px] bg-orange-600/80" />
        <div className="mt-1 text-[10px] uppercase tracking-[0.22em] text-orange-600">{tr('Total balance')}</div>
        <div className="mt-2 font-serif text-4xl md:text-6xl tracking-tight tabular-nums text-foreground truncate">{formatCurrency(balance)}</div>
        <div className="mt-4 md:mt-6 pt-4 md:pt-5 border-t border-border grid grid-cols-2 md:grid-cols-4 gap-4 md:gap-5">
          <Figure label={tr('Equity')} value={formatCurrency(equity)} />
          <Figure label={tr('Free Margin')} value={formatCurrency(freeMargin)} tone={freeMargin < 0 ? 'sell' : undefined} />
          <Figure label={tr('Used Margin')} value={formatCurrency(marginUsed)} />
          <Figure label={tr('Win Rate')} value={winRate} />
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 md:gap-6">
        {/* Open positions */}
        <div className="panel overflow-hidden relative">
          <div className="absolute top-0 left-0 right-0 h-[2px] bg-orange-600/70" />
          <div className="flex items-center justify-between gap-3 px-3 md:px-5 pt-5 pb-3 md:py-4 border-b border-border min-w-0">
            <div className="min-w-0">
              <div className="text-[10px] uppercase tracking-[0.18em] text-orange-600">{tr('Live')}</div>
              <h3 className="font-serif text-xl tracking-tight truncate flex items-baseline gap-2">
                {tr('Open positions')}
                <span className="font-sans text-xs text-muted-foreground tabular-nums tracking-normal">{positions.length}</span>
              </h3>
            </div>
            <button onClick={() => setPage('trade')}
              className="shrink-0 rounded-full border border-border px-3 py-1.5 text-[10px] uppercase tracking-[0.14em] text-muted-foreground hover:text-foreground hover:bg-muted/50 transition-colors">
              {tr('Open the terminal')}
            </button>
          </div>
          {positions.slice(0, 6).map((p: any) => {
            const side = p.side === 'BUY' ? 'BUY' : 'SELL';
            const openPrice = (Number(p.open_price) / 100000).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 5 });
            return (
              <div key={p.id} className="border-b border-border last:border-0">
                {/* Mobile: stacked card */}
                <div className="md:hidden px-3 py-3 space-y-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <span className={`text-[10px] font-bold uppercase tracking-[0.18em] px-2 py-0.5 rounded-md shrink-0 ${side === 'BUY' ? 'bg-buy/10 text-buy' : 'bg-sell/10 text-sell'}`}>
                      {tr(side)}
                    </span>
                    <span className="font-serif text-base tracking-tight truncate">{p.symbol || p.instrument?.symbol}</span>
                    <span className="ml-auto shrink-0 text-[10px] font-bold uppercase tracking-[0.18em] text-foreground/70 tabular-nums">{p.volume} lot</span>
                  </div>
                  <div className="flex items-baseline justify-between gap-3">
                    <span className="text-[10px] font-bold uppercase tracking-[0.2em] text-foreground/70">{tr('Open Price')}</span>
                    <span className="font-serif text-sm tabular-nums tracking-tight">{openPrice}</span>
                  </div>
                </div>
                {/* Desktop: original row */}
                <div className="hidden md:flex items-center justify-between px-5 py-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <span className={`text-[11px] font-semibold px-2 py-0.5 rounded-md ${side === 'BUY' ? 'bg-buy/10 text-buy' : 'bg-sell/10 text-sell'}`}>
                      {tr(side)}
                    </span>
                    <div className="min-w-0">
                      <div className="text-sm font-medium truncate">{p.symbol || p.instrument?.symbol}</div>
                      <div className="text-xs text-muted-foreground tabular">{p.volume} lot</div>
                    </div>
                  </div>
                  <div className="text-right">
                    <div className="text-xs text-muted-foreground">{tr('Open Price')}</div>
                    <div className="text-sm tabular">{openPrice}</div>
                  </div>
                </div>
              </div>
            );
          })}
          {positions.length === 0 && <EmptyRow text={tr('No open positions')} action={tr('Start trading')} onAction={() => setPage('trade')} />}
        </div>

        {/* Recent transactions */}
        <div className="panel overflow-hidden relative">
          <div className="absolute top-0 left-0 right-0 h-[2px] bg-orange-600/70" />
          <div className="flex items-center justify-between gap-3 px-3 md:px-5 pt-5 pb-3 md:py-4 border-b border-border min-w-0">
            <div className="min-w-0">
              <div className="text-[10px] uppercase tracking-[0.18em] text-orange-600">{tr('Ledger')}</div>
              <h3 className="font-serif text-xl tracking-tight truncate">{tr('Recent Transactions')}</h3>
            </div>
            <button onClick={() => setPage('history')}
              className="shrink-0 rounded-full border border-border px-3 py-1.5 text-[10px] uppercase tracking-[0.14em] text-muted-foreground hover:text-foreground hover:bg-muted/50 transition-colors">
              {tr('View all')}
            </button>
          </div>
          {transactions.slice(0, 6).map((tx: any) => {
            const credit = CREDITS.has(tx.type);
            return (
              <div key={tx.id} className="flex items-center justify-between gap-3 px-3 md:px-5 py-3 border-b border-border last:border-0 min-w-0">
                <div className="min-w-0">
                  <div className="text-sm font-medium truncate">{tr(TX_LABELS[tx.type] ?? tx.type)}</div>
                  <div className="text-[11px] text-muted-foreground tabular-nums">{tx.created_at ? new Date(tx.created_at).toLocaleDateString() : ''}</div>
                </div>
                <span className={`shrink-0 font-serif text-sm font-medium tabular-nums tracking-tight ${credit ? 'text-buy' : 'text-foreground'}`}>
                  {credit ? '+' : '−'}{formatCurrency(tx.amount)}
                </span>
              </div>
            );
          })}
          {transactions.length === 0 && <EmptyRow text={tr('No transactions yet')} action={tr('Make a deposit')} onAction={() => setPage('deposit')} />}
        </div>
      </div>
    </div>
  );
}
