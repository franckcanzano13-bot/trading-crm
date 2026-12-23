'use client';
/**
 * Client dashboard — "premium dark" layout (17 Dec 2026): greeting and the
 * two main actions, one balance panel with the account figures, then open
 * positions and recent transactions. Flat panels, hairline borders, tabular
 * numbers; colours come from the theme (broker accent, buy / sell).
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
      <div className="text-xs text-muted-foreground">{label}</div>
      <div className={`mt-1 text-base font-semibold tabular truncate ${tone === 'buy' ? 'text-buy' : tone === 'sell' ? 'text-sell' : ''}`}>{value}</div>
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
    <div className="px-8 py-8 max-w-6xl mx-auto space-y-6">
      {/* Greeting + main actions */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-sm text-muted-foreground">{greeting()}</p>
          <h1 className="mt-0.5 font-serif text-3xl tracking-tight text-foreground">{user?.name || tr('Trader')}</h1>
        </div>
        <div className="flex gap-2">
          <button onClick={() => setPage('deposit')}
            className="rounded-full bg-primary px-5 py-2.5 text-sm font-semibold text-primary-foreground transition hover:opacity-90">
            {tr('Deposit Funds')}
          </button>
          <button onClick={() => setPage('trade')}
            className="rounded-full border border-border bg-card px-5 py-2.5 text-sm font-semibold text-foreground transition hover:bg-secondary">
            {tr('Start Trading')}
          </button>
        </div>
      </div>

      {/* Balance panel */}
      <div className="panel p-6">
        <div className="text-sm text-muted-foreground">{tr('Total balance')}</div>
        <div className="mt-1 font-serif text-5xl tracking-tight tabular text-foreground">{formatCurrency(balance)}</div>
        <div className="mt-6 pt-5 border-t border-border grid grid-cols-2 md:grid-cols-4 gap-5">
          <Figure label={tr('Equity')} value={formatCurrency(equity)} />
          <Figure label={tr('Free Margin')} value={formatCurrency(freeMargin)} tone={freeMargin < 0 ? 'sell' : undefined} />
          <Figure label={tr('Used Margin')} value={formatCurrency(marginUsed)} />
          <Figure label={tr('Win Rate')} value={winRate} />
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Open positions */}
        <div className="panel overflow-hidden">
          <div className="flex items-center justify-between px-5 py-4 border-b border-border">
            <h3 className="text-sm font-semibold">{tr('Open positions')}<span className="ml-2 text-muted-foreground font-normal">{positions.length}</span></h3>
            <button onClick={() => setPage('trade')} className="text-xs font-medium text-primary hover:underline">{tr('Open the terminal')}</button>
          </div>
          {positions.slice(0, 6).map((p: any) => (
            <div key={p.id} className="flex items-center justify-between px-5 py-3 border-b border-border last:border-0">
              <div className="flex items-center gap-3 min-w-0">
                <span className={`text-[11px] font-semibold px-2 py-0.5 rounded-md ${p.side === 'BUY' ? 'bg-buy/10 text-buy' : 'bg-sell/10 text-sell'}`}>
                  {p.side === 'BUY' ? tr('BUY') : tr('SELL')}
                </span>
                <div className="min-w-0">
                  <div className="text-sm font-medium truncate">{p.symbol || p.instrument?.symbol}</div>
                  <div className="text-xs text-muted-foreground tabular">{p.volume} lot</div>
                </div>
              </div>
              <div className="text-right">
                <div className="text-xs text-muted-foreground">{tr('Open Price')}</div>
                <div className="text-sm tabular">{(Number(p.open_price) / 100000).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 5 })}</div>
              </div>
            </div>
          ))}
          {positions.length === 0 && <EmptyRow text={tr('No open positions')} action={tr('Start trading')} onAction={() => setPage('trade')} />}
        </div>

        {/* Recent transactions */}
        <div className="panel overflow-hidden">
          <div className="flex items-center justify-between px-5 py-4 border-b border-border">
            <h3 className="text-sm font-semibold">{tr('Recent Transactions')}</h3>
            <button onClick={() => setPage('history')} className="text-xs font-medium text-primary hover:underline">{tr('View all')}</button>
          </div>
          {transactions.slice(0, 6).map((tx: any) => {
            const credit = CREDITS.has(tx.type);
            return (
              <div key={tx.id} className="flex items-center justify-between px-5 py-3 border-b border-border last:border-0">
                <div className="min-w-0">
                  <div className="text-sm font-medium">{tr(TX_LABELS[tx.type] ?? tx.type)}</div>
                  <div className="text-xs text-muted-foreground">{tx.created_at ? new Date(tx.created_at).toLocaleDateString() : ''}</div>
                </div>
                <span className={`text-sm font-semibold tabular ${credit ? 'text-buy' : 'text-foreground'}`}>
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
