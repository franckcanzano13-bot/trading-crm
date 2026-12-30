'use client';
import { STATUS_CONFIG } from './helpers';
import { tr } from '@/lib/tr';
import type { Lang } from '@/lib/i18n';
import { fmt, AVATAR_COLORS } from './helpers';

export function DashboardTab({ dashboard, T }: {
  dashboard: any;
  T: (key: string) => string;
}) {
  if (!dashboard) return <div className="flex items-center justify-center h-64 text-muted-foreground">{tr('Loading dashboard...')}</div>;
  const d = dashboard;
  return (
    <div className="space-y-6">
      {/* Design refresh (30/12/2026) — editorial stat cards, same shape as
          the public presentation's StatMini: thin orange top-rule, uppercase
          tracked label, big serif figure. No emoji, no gradients. */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {[
          { label: T('header.totalLeads'), value: String(d.total_leads ?? 0), accent: 'orange' },
          { label: T('header.myLeads'), value: String(d.my_leads ?? 0), accent: 'orange' },
          { label: T('header.ftdVolume'), value: fmt(d.total_ftd_amount ?? 0), accent: 'emerald' },
          { label: 'FTDs', value: String(d.total_ftd_count ?? 0), accent: 'emerald' },
          { label: T('header.todayCalls'), value: String(d.today_calls ?? 0), accent: 'orange' },
          { label: T('header.todayTasks'), value: String(d.today_tasks ?? 0), accent: 'orange' },
          { label: T('header.overdue'), value: String(d.overdue_tasks ?? 0), accent: 'rose' },
          { label: tr('Affiliates'), value: String(d.total_affiliates ?? 0), accent: 'orange' },
        ].map((card, i) => {
          const ruleColor = card.accent === 'emerald' ? 'bg-emerald-600/80' : card.accent === 'rose' ? 'bg-rose-600/80' : 'bg-orange-600/80';
          return (
            <div key={i} className="relative bg-card border border-border rounded-xl p-5 pt-6">
              <span aria-hidden className={`absolute left-5 right-5 top-0 h-[2px] ${ruleColor}`} />
              <div className="text-[10px] font-semibold uppercase tracking-[0.18em] text-muted-foreground">{card.label}</div>
              <div className="font-serif text-4xl tracking-tight tabular-nums mt-2 text-foreground">{card.value}</div>
            </div>
          );
        })}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Pipeline funnel */}
        <div className="bg-card border border-border rounded-2xl p-6">
          <div className="text-[10px] font-semibold uppercase tracking-[0.22em] text-orange-600 mb-1">{tr('CRM')}</div>
          <h3 className="font-serif text-xl tracking-tight mb-5">{T('header.conversionPipeline')}</h3>
          <div className="space-y-2">
            {(Array.isArray(d.pipeline) ? d.pipeline : []).map((stage: any, i: number) => {
              const max = Math.max(...(d.pipeline || []).map((s: any) => s.count), 1);
              const pct = (stage.count / max) * 100;
              return (
                <div key={stage.stage} className="flex items-center gap-3">
                  <span className="text-[10px] font-medium w-20 text-muted-foreground">{STATUS_CONFIG[stage.stage]?.label ?? stage.stage}</span>
                  <div className="flex-1 h-7 bg-secondary/10 rounded-lg overflow-hidden">
                    <div className="h-full rounded-lg flex items-center px-3 transition-all duration-500" style={{ width: `${Math.max(pct, 8)}%`, backgroundColor: stage.color }}>
                      <span className="text-[10px] font-bold text-white">{stage.count}</span>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Leaderboard */}
        <div className="bg-card border border-border rounded-2xl p-6">
          <div className="text-[10px] font-semibold uppercase tracking-[0.22em] text-orange-600 mb-1">{tr('Team')}</div>
          <h3 className="font-serif text-xl tracking-tight mb-5">{T('header.agentLeaderboard')}</h3>
          <div className="divide-y divide-border/60">
            {(Array.isArray(d.leaderboard) ? d.leaderboard : []).slice(0, 6).map((a: any, i: number) => (
              <div key={a.agent_id} className="flex items-center gap-3 py-2.5">
                <span className="font-serif text-lg tracking-tight tabular-nums w-6 text-right text-muted-foreground">{i + 1}</span>
                <div className={`w-8 h-8 rounded-full ${AVATAR_COLORS[i % AVATAR_COLORS.length]} flex items-center justify-center text-white text-[10px] font-bold`}>{String(a.name || '?').split(' ').map((n: string) => n[0]).join('')}</div>
                <div className="flex-1 min-w-0">
                  <div className="text-sm font-medium truncate">{a.name}</div>
                  <div className="text-[10px] text-muted-foreground truncate">{a.email}</div>
                </div>
                <div className="text-right">
                  <div className="font-serif text-lg tracking-tight tabular-nums">{a.leads}</div>
                  <div className="text-[9px] font-semibold uppercase tracking-[0.18em] text-muted-foreground">{tr('leads')}</div>
                </div>
              </div>
            ))}
            {(!d.leaderboard || d.leaderboard.length === 0) && <div className="text-xs text-muted-foreground text-center py-6">{tr('No agents assigned yet')}</div>}
          </div>
        </div>
      </div>
    </div>
  );
}
