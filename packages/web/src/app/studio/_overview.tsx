'use client';
import React from 'react';
import { Hand } from 'lucide-react';
import { Panel, Icon, fmt, Sparkline, AreaChart, Donut, Avatar, Pill, Progress, cn } from './_components';
import { KPIS, FLOW, DESK_SPLIT, DESKS, FUNNEL, ACTIVITY, AGENTS, type ActivityKind } from './_data';

const ACT: Record<ActivityKind, { icon: string; color: string }> = {
  deposit: { icon: 'dollar', color: '#10b981' }, withdraw: { icon: 'download', color: '#f59e0b' },
  login: { icon: 'login', color: '#f97316' }, ticket: { icon: 'ticket', color: '#78716c' },
  call: { icon: 'phone', color: '#0d9488' }, risk: { icon: 'flame', color: '#f43f5e' }, ftd: { icon: 'star', color: '#ca8a04' },
};

function KpiTile({ k }: { k: typeof KPIS[number] }) {
  const up = k.delta >= 0;
  return (
    <Panel className="relative overflow-hidden">
      <div className="flex items-start justify-between">
        <div>
          <p className="text-xs font-medium text-muted-foreground">{k.label}</p>
          <p className="mt-1.5 text-2xl font-bold tracking-tight tabular-nums">{k.prefix === '$' ? fmt.usd(k.value) : fmt.num(k.value)}</p>
        </div>
        <span className={cn('inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-semibold', up ? 'text-emerald-600 bg-emerald-500/10 dark:text-emerald-400' : 'text-rose-600 bg-rose-500/10 dark:text-rose-400')}>
          <Icon name={up ? 'trendup' : 'trenddown'} size={13} />{fmt.pct(k.delta)}
        </span>
      </div>
      <div className="mt-3 -mb-1 -mx-1"><Sparkline data={k.series} width={260} height={44} color={up ? '#10b981' : '#f43f5e'} /></div>
    </Panel>
  );
}

export function Overview() {
  const funMax = FUNNEL[0].value;
  return (
    <div className="space-y-5">
      {/* Hero */}
      <div className="relative overflow-hidden rounded-2xl border border-border p-6"
        style={{ background: 'linear-gradient(120deg, hsl(var(--primary)/0.18), hsl(38 95% 55% / 0.10) 45%, transparent 75%)' }}>
        <div className="absolute -right-10 -top-16 h-56 w-56 rounded-full blur-3xl" style={{ background: 'hsl(var(--primary)/0.25)' }} />
        <div className="relative flex flex-wrap items-center justify-between gap-4">
          <div>
            <p className="text-xs font-medium uppercase tracking-wider text-primary">Command Center</p>
            <h1 className="mt-1 flex items-center gap-2 text-2xl font-bold tracking-tight">Bonjour Julien <Hand className="h-6 w-6 text-primary" aria-hidden /></h1>
            <p className="mt-1 text-sm text-muted-foreground">22 déc. 2026 · 312 clients actifs · 46 FTD ce mois · exposition nette contrôlée</p>
          </div>
          <button className="group inline-flex items-center gap-2 rounded-xl border border-primary/30 bg-primary/10 px-4 py-2.5 text-sm font-medium text-primary transition-colors hover:bg-primary/15">
            <Icon name="sparkles" size={16} /> Demander au copilote IA
          </button>
        </div>
      </div>

      {/* KPIs */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {KPIS.map((k) => <KpiTile key={k.key} k={k} />)}
      </div>

      {/* Flow + desk split */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <Panel className="lg:col-span-2">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h2 className="text-sm font-semibold">Flux de trésorerie</h2>
              <p className="text-xs text-muted-foreground">14 derniers jours</p>
            </div>
            <div className="flex items-center gap-4 text-xs">
              <span className="inline-flex items-center gap-1.5"><span className="h-2 w-2 rounded-full bg-primary" />Dépôts</span>
              <span className="inline-flex items-center gap-1.5"><span className="h-2 w-2 rounded-full bg-rose-500" />Retraits</span>
            </div>
          </div>
          <AreaChart a={FLOW.deposits} b={FLOW.withdrawals} labels={FLOW.labels} height={230} />
        </Panel>

        <Panel>
          <h2 className="text-sm font-semibold">Dépôts par desk</h2>
          <p className="text-xs text-muted-foreground">Part du net déposé</p>
          <div className="mt-3 flex items-center justify-center">
            <div className="relative">
              <Donut data={DESK_SPLIT.map((d) => ({ value: d.value, color: DESKS[d.id].color }))} size={180} />
              <div className="absolute inset-0 flex flex-col items-center justify-center">
                <span className="text-2xl font-bold tabular-nums">$1.28M</span>
                <span className="text-xs text-muted-foreground">net ce mois</span>
              </div>
            </div>
          </div>
          <div className="mt-3 space-y-2">
            {DESK_SPLIT.map((d) => (
              <div key={d.id} className="flex items-center justify-between text-sm">
                <span className="inline-flex items-center gap-2"><span className="h-2.5 w-2.5 rounded-full" style={{ background: DESKS[d.id].color }} />{DESKS[d.id].name}</span>
                <span className="font-semibold tabular-nums text-muted-foreground">{d.value}%</span>
              </div>
            ))}
          </div>
        </Panel>
      </div>

      {/* Funnel + leaderboard + activity */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <Panel>
          <h2 className="text-sm font-semibold">Entonnoir de conversion</h2>
          <p className="text-xs text-muted-foreground">30 derniers jours</p>
          <div className="mt-4 space-y-2.5">
            {FUNNEL.map((f, i) => (
              <div key={f.label}>
                <div className="mb-1 flex items-center justify-between text-xs">
                  <span className="font-medium">{f.label}</span>
                  <span className="tabular-nums text-muted-foreground">{fmt.num(f.value)}{i > 0 && <span className="ml-1 text-[10px]">({Math.round((f.value / FUNNEL[i - 1].value) * 100)}%)</span>}</span>
                </div>
                <div className="h-7 overflow-hidden rounded-lg bg-muted">
                  <div className="flex h-full items-center rounded-lg px-2 text-[10px] font-semibold text-white transition-all" style={{ width: `${(f.value / funMax) * 100}%`, background: f.color }} />
                </div>
              </div>
            ))}
          </div>
        </Panel>

        <Panel>
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold">Classement des agents</h2>
            <Icon name="star" size={15} className="text-amber-400" />
          </div>
          <div className="mt-3 space-y-3">
            {[...AGENTS].sort((a, b) => b.deposits - a.deposits).slice(0, 5).map((a, i) => (
              <div key={a.id} className="flex items-center gap-3">
                <span className={cn('w-4 text-center text-xs font-bold', i === 0 ? 'text-amber-400' : 'text-muted-foreground')}>{i + 1}</span>
                <Avatar initials={a.initials} color={a.color} size={32} online={a.online} />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium">{a.name}</p>
                  <div className="mt-1"><Progress value={(a.deposits / 309800) * 100} color={DESKS[a.desk].color} /></div>
                </div>
                <div className="text-right">
                  <p className="text-sm font-semibold tabular-nums">{fmt.compact(a.deposits)}</p>
                  <p className="text-[10px] text-muted-foreground">{a.ftds} FTD</p>
                </div>
              </div>
            ))}
          </div>
        </Panel>

        <Panel>
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold">Activité en direct</h2>
            <span className="inline-flex items-center gap-1.5 text-xs text-emerald-500"><span className="h-1.5 w-1.5 rounded-full bg-emerald-500 pulse-live" />Live</span>
          </div>
          <div className="mt-3 space-y-3">
            {ACTIVITY.map((a, i) => {
              const m = ACT[a.kind];
              return (
                <div key={i} className="flex items-start gap-3">
                  <span className="mt-0.5 inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg" style={{ background: m.color + '1f', color: m.color }}><Icon name={m.icon} size={14} /></span>
                  <div className="min-w-0 flex-1">
                    <p className="text-sm leading-snug">{a.text}</p>
                    <p className="text-[11px] text-muted-foreground">{a.who} · {a.time}</p>
                  </div>
                </div>
              );
            })}
          </div>
        </Panel>
      </div>
    </div>
  );
}
