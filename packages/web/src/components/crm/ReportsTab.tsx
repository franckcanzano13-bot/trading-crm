'use client';
import { tr } from '@/lib/tr';
import { crmApi } from '@/lib/api';
import { ChartColumn, TrendingUp, TrendingDown, ArrowDownToLine, ArrowUpFromLine, type LucideIcon } from 'lucide-react';
import { fmt, KpiTile, type KpiTint } from './helpers';

export function ReportsTab({ reports, reportsLoading, token, tenantId, setReports, setReportsLoading, T }: {
  reports: any;
  reportsLoading: boolean;
  token: string;
  tenantId: string;
  setReports: (r: any) => void;
  setReportsLoading: (b: boolean) => void;
  T: (key: string) => string;
}) {
  if (reportsLoading || !reports) return <div className="flex items-center justify-center h-64 text-muted-foreground text-sm">{tr('Loading reports...')}</div>;
  const r = reports;
  const maxDailyVol = Math.max(...(r.daily_stats || []).map((d: any) => d.volume), 1);
  const maxDailyPnl = Math.max(...(r.daily_stats || []).map((d: any) => Math.abs(d.pnl)), 1);

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {([
          { label: T('reports.volumeToday'), value: `${r.total_volume_today?.toFixed(2) || '0'} lots`, icon: ChartColumn, tint: 'primary' },
          { label: T('reports.pnlToday'), value: fmt(r.total_pnl_today || 0), icon: r.total_pnl_today >= 0 ? TrendingUp : TrendingDown, tint: r.total_pnl_today >= 0 ? 'green' : 'red' },
          { label: T('reports.depositsToday'), value: fmt(r.total_deposits_today || 0), icon: ArrowDownToLine, tint: 'green' },
          { label: T('reports.withdrawalsToday'), value: fmt(r.total_withdrawals_today || 0), icon: ArrowUpFromLine, tint: 'red' },
        ] satisfies { label: string; value: string; icon: LucideIcon; tint: KpiTint }[]).map((card, i) => (
          <KpiTile key={i} label={card.label} value={card.value} icon={card.icon} tint={card.tint} />
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-card border border-border rounded-2xl p-6">
          <h3 className="text-sm font-bold mb-4">{T('reports.topInstruments')}</h3>
          {(r.top_instruments || []).length === 0 ? (
            <div className="text-xs text-muted-foreground text-center py-6">{tr('No trade data yet')}</div>
          ) : (
            <div className="space-y-2">
              {(r.top_instruments || []).map((inst: any) => {
                const maxCount = Math.max(...(r.top_instruments || []).map((x: any) => x.count), 1);
                const pct = (inst.count / maxCount) * 100;
                return (
                  <div key={inst.symbol} className="flex items-center gap-3">
                    <span className="text-[11px] font-mono font-semibold w-24 shrink-0">{inst.symbol}</span>
                    <div className="flex-1 h-6 bg-secondary rounded-lg overflow-hidden">
                      <div className="h-full rounded-lg flex items-center px-2 bg-primary/20" style={{ width: `${Math.max(pct, 8)}%` }}>
                        <span className="text-[9px] font-bold text-foreground/80">{inst.count} trades</span>
                      </div>
                    </div>
                    <span className="text-[10px] text-muted-foreground w-16 text-right">{inst.volume.toFixed(2)}L</span>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <div className="bg-card border border-border rounded-2xl p-6">
          <h3 className="text-sm font-bold mb-4">{T('reports.dailyVolume')}</h3>
          {(r.daily_stats || []).length === 0 ? (
            <div className="text-xs text-muted-foreground text-center py-6">{tr('No data')}</div>
          ) : (
            <div className="flex items-end gap-[2px] h-40">
              {(r.daily_stats || []).map((d: any) => {
                const h = maxDailyVol > 0 ? (d.volume / maxDailyVol) * 100 : 0;
                return (
                  <div key={d.date} className="flex-1 flex flex-col items-center justify-end group relative" style={{ minWidth: 0 }}>
                    <div className="w-full rounded-t bg-primary/60 hover:bg-primary/80 transition-colors" style={{ height: `${Math.max(h, 2)}%` }} />
                    <div className="absolute bottom-full mb-1 hidden group-hover:block bg-card border border-border rounded-lg px-2 py-1 text-[9px] z-10 whitespace-nowrap shadow-lg">
                      <div className="font-semibold">{d.date}</div>
                      <div>{d.trades} trades | {d.volume.toFixed(2)}L</div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      <div className="bg-card border border-border rounded-2xl p-6">
        <h3 className="text-sm font-bold mb-4">{T('reports.dailyPnl')}</h3>
        {(r.daily_stats || []).length === 0 ? (
          <div className="text-xs text-muted-foreground text-center py-6">{tr('No data')}</div>
        ) : (
          <div className="flex items-center gap-[2px] h-32">
            {(r.daily_stats || []).map((d: any) => {
              const h = maxDailyPnl > 0 ? (Math.abs(d.pnl) / maxDailyPnl) * 50 : 0;
              const isPos = d.pnl >= 0;
              return (
                <div key={d.date} className="flex-1 flex flex-col items-center justify-center group relative" style={{ minWidth: 0, height: '100%' }}>
                  <div className="flex flex-col items-center justify-center" style={{ height: '100%', position: 'relative' }}>
                    <div
                      className={`w-full rounded ${isPos ? 'bg-buy/60' : 'bg-sell/60'}`}
                      style={{
                        height: `${Math.max(h, 1)}%`,
                        position: 'absolute',
                        ...(isPos ? { bottom: '50%' } : { top: '50%' }),
                      }}
                    />
                  </div>
                  <div className="absolute bottom-full mb-1 hidden group-hover:block bg-card border border-border rounded-lg px-2 py-1 text-[9px] z-10 whitespace-nowrap shadow-lg">
                    <div className="font-semibold">{d.date}</div>
                    <div className={d.pnl >= 0 ? 'text-buy' : 'text-sell'}>P&L: {fmt(d.pnl)}</div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
        <div className="flex justify-center mt-1">
          <div className="w-full h-px bg-border" />
        </div>
      </div>

      <div className="flex justify-end">
        <button onClick={() => { setReports(null); setReportsLoading(true); crmApi.getReports(token, tenantId).then(r => setReports(r)).catch(() => {}).finally(() => setReportsLoading(false)); }}
          className="text-[10px] px-4 py-2 rounded-xl bg-secondary text-muted-foreground hover:text-foreground font-semibold border border-border">
          {T('btn.refreshReports')}
        </button>
      </div>
    </div>
  );
}
