'use client';
import { Users, Target, Wallet, CircleCheck, Phone, ClipboardList, TriangleAlert, Handshake, type LucideIcon } from 'lucide-react';
import { STATUS_CONFIG, KpiTile, type KpiTint } from './helpers';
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
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {([
          { label: T('header.totalLeads'), value: String(d.total_leads ?? 0), icon: Users, tint: 'primary' },
          { label: T('header.myLeads'), value: String(d.my_leads ?? 0), icon: Target, tint: 'primary' },
          { label: T('header.ftdVolume'), value: fmt(d.total_ftd_amount ?? 0), icon: Wallet, tint: 'green' },
          { label: 'FTDs', value: String(d.total_ftd_count ?? 0), icon: CircleCheck, tint: 'green' },
          { label: T('header.todayCalls'), value: String(d.today_calls ?? 0), icon: Phone, tint: 'primary' },
          { label: T('header.todayTasks'), value: String(d.today_tasks ?? 0), icon: ClipboardList, tint: 'amber' },
          { label: T('header.overdue'), value: String(d.overdue_tasks ?? 0), icon: TriangleAlert, tint: 'red' },
          { label: tr('Affiliates'), value: String(d.total_affiliates ?? 0), icon: Handshake, tint: 'primary' },
        ] satisfies { label: string; value: string; icon: LucideIcon; tint: KpiTint }[]).map((card, i) => (
          <KpiTile key={i} label={card.label} value={card.value} icon={card.icon} tint={card.tint} />
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Pipeline funnel */}
        <div className="bg-card border border-border rounded-2xl p-6">
          <h3 className="text-sm font-bold mb-4">{T('header.conversionPipeline')}</h3>
          <div className="space-y-2">
            {(Array.isArray(d.pipeline) ? d.pipeline : []).map((stage: any, i: number) => {
              const max = Math.max(...(d.pipeline || []).map((s: any) => s.count), 1);
              const pct = (stage.count / max) * 100;
              return (
                <div key={stage.stage} className="flex items-center gap-3">
                  <span className="text-[10px] font-medium w-20 text-muted-foreground">{STATUS_CONFIG[stage.stage]?.label ?? stage.stage}</span>
                  <div className="flex-1 h-7 bg-secondary rounded-lg overflow-hidden">
                    {/* Stage colour from the shared palette; the server colour is the fallback. */}
                    <div className={`h-full rounded-lg flex items-center px-3 transition-all duration-500 ${STATUS_CONFIG[stage.stage]?.dot ?? ''}`} style={{ width: `${Math.max(pct, 8)}%`, ...(STATUS_CONFIG[stage.stage] ? {} : { backgroundColor: stage.color }) }}>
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
          <h3 className="text-sm font-bold mb-4">{T('header.agentLeaderboard')}</h3>
          <div className="space-y-3">
            {(Array.isArray(d.leaderboard) ? d.leaderboard : []).slice(0, 6).map((a: any, i: number) => (
              <div key={a.agent_id} className="flex items-center gap-3">
                <span className={`w-7 h-7 rounded-full flex items-center justify-center text-[10px] font-bold ${i === 0 ? 'bg-amber-400/20 text-amber-700 dark:text-amber-300' : i === 1 ? 'bg-stone-400/20 text-stone-600 dark:text-stone-300' : i === 2 ? 'bg-orange-500/15 text-orange-700 dark:text-orange-400' : 'bg-secondary text-muted-foreground'}`}>{i + 1}</span>
                <div className={`w-8 h-8 rounded-lg ${AVATAR_COLORS[i % AVATAR_COLORS.length]} flex items-center justify-center text-white text-[10px] font-bold`}>{String(a.name || '?').split(' ').map((n: string) => n[0]).join('')}</div>
                <div className="flex-1">
                  <div className="text-xs font-semibold">{a.name}</div>
                  <div className="text-[10px] text-muted-foreground">{a.email}</div>
                </div>
                <div className="text-right">
                  <div className="text-sm font-bold">{a.leads}</div>
                  <div className="text-[9px] text-muted-foreground">{tr('leads')}</div>
                </div>
              </div>
            ))}
            {(!d.leaderboard || d.leaderboard.length === 0) && <div className="text-xs text-muted-foreground text-center py-4">{tr('No agents assigned yet')}</div>}
          </div>
        </div>
      </div>
    </div>
  );
}
