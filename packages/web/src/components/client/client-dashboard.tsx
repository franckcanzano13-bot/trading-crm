'use client';
/**
 * Client dashboard — orange & white refresh (23 Dec 2026).
 * Orange hero balance card (white type), white metric tiles,
 * tabbed-feel panels for positions + recent transactions.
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
  BONUS: 'Bonus',
};
const CREDITS = new Set(['DEPOSIT', 'TRADE_PROFIT', 'BONUS']);

function greeting() {
  const h = new Date().getHours();
  return h < 12 ? tr('Good morning') : h < 18 ? tr('Good afternoon') : tr('Good evening');
}

function MetricTile({ label, value, tone, hint }: { label: string; value: string; tone?: 'buy' | 'sell' | 'primary'; hint?: string }) {
  const toneClass =
    tone === 'buy' ? 'text-buy' : tone === 'sell' ? 'text-sell' : tone === 'primary' ? 'text-primary' : '';
  const gradient =
    tone === 'buy'
      ? 'from-emerald-400/20 via-emerald-400/0 to-transparent'
      : tone === 'sell'
      ? 'from-rose-400/20 via-rose-400/0 to-transparent'
      : tone === 'primary'
      ? 'from-primary/25 via-primary/0 to-transparent'
      : 'from-stone-400/10 via-stone-400/0 to-transparent';
  return (
    <div className="relative overflow-hidden rounded-2xl border border-border bg-card p-5 shadow-[var(--shadow-xs)] hover:shadow-[var(--shadow-md)] transition-shadow">
      <div className={`absolute -top-12 -right-12 w-32 h-32 rounded-full blur-2xl bg-gradient-to-br ${gradient}`} />
      <div className="relative">
        <div className="text-[11px] uppercase tracking-[0.1em] font-semibold text-muted-foreground">{label}</div>
        <div className={`mt-2 text-2xl font-semibold tabular tracking-tight ${toneClass}`}>{value}</div>
        {hint && <div className="mt-1 text-[11px] text-muted-foreground">{hint}</div>}
      </div>
    </div>
  );
}

function EmptyRow({ text, action, onAction, icon }: { text: string; action: string; onAction: () => void; icon: React.ReactNode }) {
  return (
    <div className="px-6 py-12 text-center">
      <div className="mx-auto w-11 h-11 rounded-2xl bg-muted flex items-center justify-center text-muted-foreground mb-3">
        {icon}
      </div>
      <p className="text-sm text-muted-foreground">{text}</p>
      <button onClick={onAction} className="mt-3 inline-flex items-center gap-1 text-sm font-semibold text-primary hover:gap-1.5 transition-all">
        {action}
        <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" /></svg>
      </button>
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
  const winRate = trades.length > 0 ? `${((wins / trades.length) * 100).toFixed(0)}%` : '—';

  const pnlToday = trades
    .filter((t: any) => t.close_time && new Date(t.close_time).toDateString() === new Date().toDateString())
    .reduce((s: number, t: any) => s + Number(t.pnl ?? 0), 0);

  return (
    <div className="px-6 lg:px-10 py-8 max-w-[1240px] mx-auto space-y-8">
      {/* Greeting */}
      <div className="flex flex-wrap items-end justify-between gap-4 animate-in fade-in slide-in-from-top-2">
        <div>
          <p className="text-sm text-muted-foreground">{greeting()}</p>
          <h1 className="display text-3xl lg:text-4xl font-semibold tracking-tight mt-0.5">
            {user?.name || tr('Trader')}
            <span className="ml-1 text-primary">.</span>
          </h1>
        </div>
      </div>

      {/* Hero balance card */}
      <section className="relative overflow-hidden rounded-3xl p-7 lg:p-9 text-white gradient-hero animate-in fade-in slide-in-from-bottom-2">
        <div aria-hidden className="absolute inset-0 noise pointer-events-none" />
        {/* soft grid */}
        <div aria-hidden className="absolute -right-24 -top-24 w-[420px] h-[420px] rounded-full border border-white/20" />
        <div aria-hidden className="absolute -right-6 -top-6 w-[260px] h-[260px] rounded-full border border-white/15" />
        <svg className="absolute inset-0 w-full h-full opacity-[0.08]" aria-hidden>
          <defs>
            <pattern id="dash-grid" width="56" height="56" patternUnits="userSpaceOnUse">
              <path d="M 56 0 L 0 0 0 56" fill="none" stroke="currentColor" strokeWidth="0.5" />
            </pattern>
          </defs>
          <rect width="100%" height="100%" fill="url(#dash-grid)" />
        </svg>

        <div className="relative flex flex-col lg:flex-row lg:items-end justify-between gap-6">
          <div>
            <div className="inline-flex items-center gap-2 pill" style={{ background: 'rgba(255,255,255,0.16)', borderColor: 'rgba(255,255,255,0.28)', color: 'white' }}>
              <span className="w-1.5 h-1.5 rounded-full bg-white pulse-live" />
              {tr('Live')}
            </div>
            <div className="mt-4 text-sm font-medium text-white/80">{tr('Total balance')}</div>
            <div className="mt-1 display text-5xl lg:text-6xl font-semibold tabular tracking-tight">
              {formatCurrency(balance)}
            </div>
            {pnlToday !== 0 && (
              <div className="mt-3 inline-flex items-center gap-1.5 rounded-full bg-white/15 border border-white/25 px-3 py-1 text-sm font-semibold tabular text-white">
                <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d={pnlToday >= 0 ? 'M5 15l7-7 7 7' : 'M19 9l-7 7-7-7'} />
                </svg>
                {pnlToday >= 0 ? '+' : ''}{formatCurrency(pnlToday)} <span className="text-white/75 font-normal">{tr('today')}</span>
              </div>
            )}
          </div>

          <div className="flex flex-wrap gap-3">
            <button
              onClick={() => setPage('deposit')}
              className="group inline-flex items-center gap-2 h-12 px-6 rounded-2xl bg-white text-primary text-sm font-semibold hover:bg-white/95 hover:-translate-y-px transition-all active:scale-[0.98] shadow-[0_10px_30px_rgba(90,30,0,0.28)]"
            >
              <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" /></svg>
              {tr('Deposit Funds')}
            </button>
            <button
              onClick={() => setPage('trade')}
              className="group inline-flex items-center gap-2 h-12 px-6 rounded-2xl bg-white/15 border border-white/30 backdrop-blur text-white text-sm font-semibold hover:bg-white/25 transition-all active:scale-[0.98]"
            >
              {tr('Start Trading')}
              <svg className="w-4 h-4 transition-transform group-hover:translate-x-0.5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 7l5 5m0 0l-5 5m5-5H6" /></svg>
            </button>
          </div>
        </div>
      </section>

      {/* Metrics */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <MetricTile label={tr('Equity')} value={formatCurrency(equity)} tone="primary" />
        <MetricTile label={tr('Free Margin')} value={formatCurrency(freeMargin)} tone={freeMargin < 0 ? 'sell' : 'buy'} />
        <MetricTile label={tr('Used Margin')} value={formatCurrency(marginUsed)} />
        <MetricTile label={tr('Win Rate')} value={winRate} hint={`${trades.length} ${tr('trades')}`} />
      </section>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Open positions */}
        <div className="panel overflow-hidden">
          <div className="flex items-center justify-between px-6 py-5 border-b border-border">
            <div className="flex items-center gap-2.5">
              <h3 className="text-sm font-semibold tracking-tight">{tr('Open positions')}</h3>
              <span className="pill">{positions.length}</span>
            </div>
            <button onClick={() => setPage('trade')} className="text-xs font-semibold text-primary hover:underline underline-offset-4">
              {tr('Open the terminal')} →
            </button>
          </div>
          {positions.slice(0, 6).map((p: any) => (
            <div key={p.id} className="flex items-center justify-between px-6 py-3.5 border-b border-border last:border-0 hover:bg-accent/40 transition-colors">
              <div className="flex items-center gap-3 min-w-0">
                <span className={`pill ${p.side === 'BUY' ? 'pill-buy' : 'pill-sell'}`}>
                  {p.side === 'BUY' ? tr('BUY') : tr('SELL')}
                </span>
                <div className="min-w-0">
                  <div className="text-sm font-semibold truncate">{p.symbol || p.instrument?.symbol}</div>
                  <div className="text-[11px] text-muted-foreground tabular">{p.volume} lot</div>
                </div>
              </div>
              <div className="text-right">
                <div className="text-[10px] uppercase tracking-wider text-muted-foreground">{tr('Open Price')}</div>
                <div className="text-sm font-semibold tabular">
                  {(Number(p.open_price) / 100000).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 5 })}
                </div>
              </div>
            </div>
          ))}
          {positions.length === 0 && (
            <EmptyRow
              text={tr('No open positions')}
              action={tr('Start trading')}
              onAction={() => setPage('trade')}
              icon={<svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.75} d="M13 7h8m0 0v8m0-8l-8 8-4-4-6 6" /></svg>}
            />
          )}
        </div>

        {/* Recent transactions */}
        <div className="panel overflow-hidden">
          <div className="flex items-center justify-between px-6 py-5 border-b border-border">
            <h3 className="text-sm font-semibold tracking-tight">{tr('Recent Transactions')}</h3>
            <button onClick={() => setPage('history')} className="text-xs font-semibold text-primary hover:underline underline-offset-4">
              {tr('View all')} →
            </button>
          </div>
          {transactions.slice(0, 6).map((tx: any) => {
            const credit = CREDITS.has(tx.type);
            return (
              <div key={tx.id} className="flex items-center justify-between px-6 py-3.5 border-b border-border last:border-0 hover:bg-accent/40 transition-colors">
                <div className="flex items-center gap-3 min-w-0">
                  <div className={`shrink-0 w-9 h-9 rounded-xl flex items-center justify-center ${credit ? 'bg-buy/10 text-buy' : 'bg-sell/10 text-sell'}`}>
                    <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.75}
                            d={credit ? 'M12 4v16m8-8H4' : 'M20 12H4'} />
                    </svg>
                  </div>
                  <div className="min-w-0">
                    <div className="text-sm font-semibold">{tr(TX_LABELS[tx.type] ?? tx.type)}</div>
                    <div className="text-[11px] text-muted-foreground">{tx.created_at ? new Date(tx.created_at).toLocaleDateString() : ''}</div>
                  </div>
                </div>
                <span className={`text-sm font-semibold tabular ${credit ? 'text-buy' : 'text-foreground'}`}>
                  {credit ? '+' : '−'}{formatCurrency(tx.amount)}
                </span>
              </div>
            );
          })}
          {transactions.length === 0 && (
            <EmptyRow
              text={tr('No transactions yet')}
              action={tr('Make a deposit')}
              onAction={() => setPage('deposit')}
              icon={<svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.75} d="M12 8c-1.657 0-3 .895-3 2s1.343 2 3 2 3 .895 3 2-1.343 2-3 2m0-8c1.11 0 2.08.402 2.599 1M12 8V7m0 1v8m0 0v1m0-1c-1.11 0-2.08-.402-2.599-1M21 12a9 9 0 11-18 0 9 9 0 0118 0z" /></svg>}
            />
          )}
        </div>
      </div>
    </div>
  );
}
