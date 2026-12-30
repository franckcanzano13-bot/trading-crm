'use client';
import { tr } from '@/lib/tr';
import { crmApi } from '@/lib/api';
import { fmt } from './helpers';

function StatCard({ label, value, accent }: { label: string; value: string; accent: string }) {
  return (
    <div className="relative bg-card border border-border rounded-xl p-5 pt-6 overflow-hidden">
      <div className={`absolute top-0 left-0 h-[2px] w-full ${accent}`} />
      <div className="text-[10px] uppercase tracking-[0.18em] text-muted-foreground">{label}</div>
      <div className="font-serif text-3xl tracking-tight tabular-nums mt-2">{value}</div>
    </div>
  );
}

export function ReportsTab({ reports, reportsLoading, token, tenantId, setReports, setReportsLoading, T }: {
  reports: any;
  reportsLoading: boolean;
  token: string;
  tenantId: string;
  setReports: (r: any) => void;
  setReportsLoading: (b: boolean) => void;
  T: (key: string) => string;
}) {
  if (reportsLoading || !reports) return <div className="flex items-center justify-center h-64 text-muted-foreground text-sm uppercase tracking-[0.14em]">{tr('Loading reports...')}</div>;
  const r = reports;
  const maxDailyVol = Math.max(...(r.daily_stats || []).map((d: any) => d.volume), 1);
  const maxDailyPnl = Math.max(...(r.daily_stats || []).map((d: any) => Math.abs(d.pnl)), 1);

  return (
    <div className="space-y-6">
      <div className="border-t-[2px] border-orange-600 pt-5">
        <div className="text-[10px] uppercase tracking-[0.18em] text-orange-600 mb-1.5">CRM · {tr('Reports')}</div>
        <h3 className="font-serif text-3xl tracking-tight">{tr('Reports')}</h3>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard label={T('reports.volumeToday')} value={`${r.total_volume_today?.toFixed(2) || '0'} lots`} accent="bg-orange-600/80" />
        <StatCard label={T('reports.pnlToday')} value={fmt(r.total_pnl_today || 0)} accent={r.total_pnl_today >= 0 ? 'bg-emerald-600/80' : 'bg-rose-600/80'} />
        <StatCard label={T('reports.depositsToday')} value={fmt(r.total_deposits_today || 0)} accent="bg-emerald-600/80" />
        <StatCard label={T('reports.withdrawalsToday')} value={fmt(r.total_withdrawals_today || 0)} accent="bg-amber-600/80" />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="relative bg-card border border-border rounded-xl p-6 pt-7 overflow-hidden">
          <div className="absolute top-0 left-0 h-[2px] w-full bg-orange-600/70" />
          <div className="text-[10px] uppercase tracking-[0.18em] text-orange-600 mb-1">{tr('Breakdown')}</div>
          <h4 className="font-serif text-xl tracking-tight mb-4">{T('reports.topInstruments')}</h4>
          {(r.top_instruments || []).length === 0 ? (
            <div className="text-xs uppercase tracking-[0.14em] text-muted-foreground text-center py-6">{tr('No trade data yet')}</div>
          ) : (
            <div className="space-y-3">
              {(r.top_instruments || []).map((inst: any) => {
                const maxCount = Math.max(...(r.top_instruments || []).map((x: any) => x.count), 1);
                const pct = (inst.count / maxCount) * 100;
                return (
                  <div key={inst.symbol} className="flex items-center gap-3">
                    <span className="text-[11px] font-mono w-24 shrink-0">{inst.symbol}</span>
                    <div className="flex-1 h-6 bg-muted/30 rounded overflow-hidden">
                      <div className="h-full flex items-center px-2 bg-orange-600/70" style={{ width: `${Math.max(pct, 8)}%` }}>
                        <span className="text-[9px] uppercase tracking-[0.12em] text-white font-medium">{inst.count} {tr('trades')}</span>
                      </div>
                    </div>
                    <span className="text-[10px] tabular-nums text-muted-foreground w-16 text-right">{inst.volume.toFixed(2)}L</span>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <div className="relative bg-card border border-border rounded-xl p-6 pt-7 overflow-hidden">
          <div className="absolute top-0 left-0 h-[2px] w-full bg-orange-600/70" />
          <div className="text-[10px] uppercase tracking-[0.18em] text-orange-600 mb-1">{tr('Trend')}</div>
          <h4 className="font-serif text-xl tracking-tight mb-4">{T('reports.dailyVolume')}</h4>
          {(r.daily_stats || []).length === 0 ? (
            <div className="text-xs uppercase tracking-[0.14em] text-muted-foreground text-center py-6">{tr('No data')}</div>
          ) : (
            <div className="flex items-end gap-[2px] h-40">
              {(r.daily_stats || []).map((d: any) => {
                const h = maxDailyVol > 0 ? (d.volume / maxDailyVol) * 100 : 0;
                return (
                  <div key={d.date} className="flex-1 flex flex-col items-center justify-end group relative" style={{ minWidth: 0 }}>
                    <div className="w-full rounded-t bg-orange-600/70 hover:bg-orange-600 transition-colors" style={{ height: `${Math.max(h, 2)}%` }} />
                    <div className="absolute bottom-full mb-1 hidden group-hover:block bg-card border border-border rounded-lg px-2 py-1 text-[9px] z-10 whitespace-nowrap shadow-lg">
                      <div className="font-medium">{d.date}</div>
                      <div className="tabular-nums">{d.trades} {tr('trades')} · {d.volume.toFixed(2)}L</div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      <div className="relative bg-card border border-border rounded-xl p-6 pt-7 overflow-hidden">
        <div className="absolute top-0 left-0 h-[2px] w-full bg-orange-600/70" />
        <div className="text-[10px] uppercase tracking-[0.18em] text-orange-600 mb-1">{tr('Trend')}</div>
        <h4 className="font-serif text-xl tracking-tight mb-4">{T('reports.dailyPnl')}</h4>
        {(r.daily_stats || []).length === 0 ? (
          <div className="text-xs uppercase tracking-[0.14em] text-muted-foreground text-center py-6">{tr('No data')}</div>
        ) : (
          <div className="flex items-center gap-[2px] h-32">
            {(r.daily_stats || []).map((d: any) => {
              const h = maxDailyPnl > 0 ? (Math.abs(d.pnl) / maxDailyPnl) * 50 : 0;
              const isPos = d.pnl >= 0;
              return (
                <div key={d.date} className="flex-1 flex flex-col items-center justify-center group relative" style={{ minWidth: 0, height: '100%' }}>
                  <div className="flex flex-col items-center justify-center" style={{ height: '100%', position: 'relative' }}>
                    <div
                      className={`w-full ${isPos ? 'bg-emerald-600/70' : 'bg-rose-600/70'}`}
                      style={{
                        height: `${Math.max(h, 1)}%`,
                        position: 'absolute',
                        ...(isPos ? { bottom: '50%' } : { top: '50%' }),
                      }}
                    />
                  </div>
                  <div className="absolute bottom-full mb-1 hidden group-hover:block bg-card border border-border rounded-lg px-2 py-1 text-[9px] z-10 whitespace-nowrap shadow-lg">
                    <div className="font-medium">{d.date}</div>
                    <div className={`tabular-nums ${d.pnl >= 0 ? 'text-emerald-700 dark:text-emerald-400' : 'text-rose-700 dark:text-rose-400'}`}>P&L: {fmt(d.pnl)}</div>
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
          className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full border border-border text-[11px] uppercase tracking-[0.14em] text-muted-foreground hover:bg-muted/50 transition-colors">
          {T('btn.refreshReports')}
        </button>
      </div>
    </div>
  );
}
