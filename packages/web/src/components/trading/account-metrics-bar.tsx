'use client';
import { tr } from '@/lib/tr';
import { useEffect, useState } from 'react';
import { useAuthStore } from '@/stores/auth-store';
import { useTradingStore } from '@/stores/trading-store';
import { accountApi } from '@/lib/api';

export function AccountMetricsBar() {
  const { token, tenantId } = useAuthStore();
  const [account, setAccount] = useState<any>(null);
  const positions = useTradingStore((s) => s.positions);
  const prices = useTradingStore((s) => s.prices);

  useEffect(() => {
    if (!token || !tenantId) return;
    const load = () => accountApi.getAccount(token, tenantId).then(setAccount).catch(() => {});
    load();
    const interval = setInterval(load, 5000);
    return () => clearInterval(interval);
  }, [token, tenantId]);

  if (!account) return null;

  const balance = Number(account.balance) / 100;
  const equity = Number(account.equity) / 100;
  const marginUsed = Number(account.margin_used) / 100;
  const freeMargin = equity - marginUsed;
  const marginLevel = marginUsed > 0 ? (equity / marginUsed) * 100 : 0;
  const credit = 0; // No credit system yet

  // Compute open P/L from positions
  let openPnl = 0;
  positions.forEach((pos) => {
    const price = prices.get(pos.symbol);
    if (!price) return;
    // open_price stored with precision 5 (priceToInt(price, 5))
    const openPrice = Number(pos.open_price) / 100000;
    const closePrice = pos.side === 'BUY' ? price.bid : price.ask;
    const direction = pos.side === 'BUY' ? 1 : -1;
    openPnl += (closePrice - openPrice) * pos.volume * (pos.lot_size || 1) * direction;
  });

  return (
    <div className="relative h-10 bg-card border-t border-border shrink-0 no-select text-[11px]">
      <div className="h-full flex items-center px-3 md:px-4 gap-5 md:gap-6 overflow-x-auto scrollbar-none flex-nowrap">
        <Metric label={tr('Balance')} value={`$${balance.toLocaleString('en-US', { minimumFractionDigits: 2 })}`} />
        <Metric label={tr('Equity')} value={`$${equity.toLocaleString('en-US', { minimumFractionDigits: 2 })}`} />
        <Metric label={tr('Free Margin')} value={`$${freeMargin.toLocaleString('en-US', { minimumFractionDigits: 2 })}`} highlight={freeMargin < 100} />
        <Metric label={tr('Used Margin')} value={`$${marginUsed.toLocaleString('en-US', { minimumFractionDigits: 2 })}`} warning={marginUsed > 0} />
        <Metric
          label={tr('Open P/L')}
          value={`${openPnl >= 0 ? '+' : ''}$${openPnl.toFixed(2)}`}
          positive={openPnl >= 0}
          negative={openPnl < 0}
        />
        <Metric
          label={tr('Margin Level')}
          value={marginUsed > 0 ? `${marginLevel.toFixed(1)}%` : '---'}
          warning={marginLevel > 0 && marginLevel < 150}
        />
        <Metric label={tr('Credit')} value={`$${credit.toFixed(2)}`} />

        <div className="hidden md:block flex-1" />

        <div className="shrink-0 flex items-center gap-1.5 pl-2">
          <div className="w-1.5 h-1.5 rounded-full bg-green-500" />
          <span className="font-semibold uppercase tracking-[0.2em] text-muted-foreground">{tr('Connected')}</span>
        </div>
      </div>
      {/* Scroll hint — fades the right edge on mobile only */}
      <span className="pointer-events-none absolute inset-y-0 right-0 w-6 bg-gradient-to-l from-card to-transparent md:hidden" />
    </div>
  );
}

function Metric({ label, value, highlight, warning, positive, negative }: {
  label: string;
  value: string;
  highlight?: boolean;
  warning?: boolean;
  positive?: boolean;
  negative?: boolean;
}) {
  let color = 'text-foreground/80';
  if (positive) color = 'text-buy';
  if (negative) color = 'text-sell';
  if (warning) color = 'text-amber-500';
  if (highlight) color = 'text-sell';

  return (
    <div className="shrink-0 flex items-baseline gap-1.5 whitespace-nowrap">
      <span className="text-[9px] font-semibold text-muted-foreground uppercase tracking-[0.2em]">{label}</span>
      <span className={`font-serif text-[13px] tabular-nums tracking-tight ${color}`}>{value}</span>
    </div>
  );
}
