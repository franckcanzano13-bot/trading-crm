'use client';
import React from 'react';
import { Panel, Icon, fmt, Avatar, Pill, RiskMeter, cn } from './_components';
import { CLIENTS, DESKS, STATUS, C360_TIMELINE, C360_POSITIONS, type ActivityKind } from './_data';

const TACT: Record<string, { icon: string; color: string }> = {
  deposit: { icon: 'dollar', color: '#3b82f6' }, login: { icon: 'login', color: '#8b5cf6' },
  call: { icon: 'phone', color: '#22c55e' }, ftd: { icon: 'star', color: '#10b981' }, note: { icon: 'edit', color: '#f59e0b' },
};

const QUICK: { icon: string; label: string; hint?: string; color: string }[] = [
  { icon: 'login', label: 'Connexion Trader Room', hint: 'audité', color: '#8b5cf6' },
  { icon: 'users', label: 'Assigner agent / desk', color: '#3b82f6' },
  { icon: 'gift', label: 'Donner un bonus', color: '#ec4899' },
  { icon: 'coins', label: 'Créer compte épargne', color: '#10b981' },
  { icon: 'layers', label: 'Créer contrat ICO', color: '#f59e0b' },
  { icon: 'shieldcheck', label: 'Envoyer OTP / PIN', color: '#06b6d4' },
];

const TABS = ['Aperçu', 'Activité', 'Positions', 'Produits', 'Documents'] as const;

export function Client360({ id, onBack }: { id: number; onBack: () => void }) {
  const c = CLIENTS.find((x) => x.id === id) ?? CLIENTS[2];
  const [tab, setTab] = React.useState<typeof TABS[number]>('Aperçu');
  const d = DESKS[c.desk], st = STATUS[c.status];
  const kpis = [
    ['Solde CRM', fmt.usd(c.balance)], ['Équité', fmt.usd(c.equity)], ['Net déposé', fmt.usd(c.netDeposit)],
    ['FTD', c.status === 'new' || c.status === 'interested' ? '—' : '✓'], ['Agent', c.agent], ['KYC', c.kyc === 'verified' ? 'Vérifié' : c.kyc === 'pending' ? 'En attente' : 'Aucun'],
  ];

  return (
    <div className="space-y-4">
      <button onClick={onBack} className="inline-flex items-center gap-1.5 text-sm text-muted-foreground transition-colors hover:text-foreground"><Icon name="left" size={15} />Clients <span className="text-foreground/40">/</span> <span className="text-foreground">{c.name}</span></button>

      {/* header */}
      <Panel>
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex items-center gap-4">
            <Avatar initials={c.initials} color={d.color} flag={c.flag} size={64} online={c.online} />
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-xl font-bold tracking-tight">{c.name}</h1>
                <Pill label={st.label} color={st.color} soft={st.soft} dot />
              </div>
              <p className="mt-1 flex items-center gap-2 text-sm text-muted-foreground">
                <Icon name="globe" size={14} />{c.country} · #{c.id} · {c.phone}
              </p>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {c.labels.map((l) => <span key={l} className="rounded-md bg-muted px-2 py-0.5 text-[11px] text-muted-foreground">{l}</span>)}
                <button className="rounded-md border border-dashed border-border px-2 py-0.5 text-[11px] text-muted-foreground hover:text-foreground">+ label</button>
              </div>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <div className="mr-1 flex flex-col items-center"><RiskMeter value={c.risk} size={52} /><span className="mt-1 text-[10px] text-muted-foreground">risque</span></div>
            {[['phone', 'Appeler', '#22c55e'], ['mail', 'Email', '#3b82f6'], ['chat', 'Chat', '#8b5cf6']].map(([ic, l, col]) => (
              <button key={l} className="inline-flex items-center gap-1.5 rounded-xl border border-border bg-background px-3 py-2 text-sm font-medium transition-colors hover:bg-muted" style={{ color: col as string }}><Icon name={ic} size={15} />{l}</button>
            ))}
            <button className="inline-flex items-center gap-1.5 rounded-xl bg-primary px-3.5 py-2 text-sm font-semibold text-primary-foreground shadow-sm transition-transform active:scale-95"><Icon name="dots" size={16} />Actions</button>
          </div>
        </div>
        {/* kpi strip */}
        <div className="mt-5 grid grid-cols-2 gap-px overflow-hidden rounded-xl border border-border bg-border sm:grid-cols-3 lg:grid-cols-6">
          {kpis.map(([l, v]) => (
            <div key={l} className="bg-card p-3"><p className="text-[11px] text-muted-foreground">{l}</p><p className="mt-0.5 truncate text-sm font-semibold tabular-nums">{v}</p></div>
          ))}
        </div>
      </Panel>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        {/* main */}
        <div className="space-y-4 lg:col-span-2">
          <div className="flex items-center gap-1 rounded-xl border border-border bg-card p-1 text-sm">
            {TABS.map((t) => (
              <button key={t} onClick={() => setTab(t)} className={cn('rounded-lg px-3 py-1.5 font-medium transition-colors', tab === t ? 'bg-primary/10 text-primary' : 'text-muted-foreground hover:text-foreground')}>{t}</button>
            ))}
          </div>

          {tab === 'Aperçu' && (
            <>
              <Panel className="border-primary/25 bg-primary/5">
                <div className="flex items-start gap-3">
                  <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-primary/15 text-primary"><Icon name="sparkles" size={18} /></span>
                  <div>
                    <p className="text-sm font-semibold text-primary">Analyse IA</p>
                    <p className="mt-1 text-sm leading-relaxed text-foreground/90">{c.name.split(' ')[0]} est un <b>compte à fort potentiel</b> ({c.openPos} positions ouvertes, risque {c.risk}). Dépôt crypto <b>$4 000 en attente</b> depuis 10:40 — relancer pour la validation KYC avant exécution. Historique : intérêt marqué pour les actions US&nbsp;tech et la crypto. Meilleur créneau d'appel : 16&nbsp;h–18&nbsp;h.</p>
                    <div className="mt-2 flex gap-2">
                      <button className="rounded-lg bg-primary px-2.5 py-1 text-xs font-medium text-primary-foreground">Générer un script d'appel</button>
                      <button className="rounded-lg border border-border px-2.5 py-1 text-xs font-medium text-muted-foreground hover:text-foreground">Suggérer une action</button>
                    </div>
                  </div>
                </div>
              </Panel>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <Panel>
                  <h3 className="text-sm font-semibold">Détails</h3>
                  <dl className="mt-3 space-y-2 text-sm">
                    {[['Email', c.email], ['Téléphone', c.phone], ['Pays', c.country], ['Fuseau', 'Europe/… (UTC+2)'], ['Dernière IP', '127.0.0.1'], ['Créé le', '30 nov. 2026']].map(([k, v]) => (
                      <div key={k} className="flex justify-between gap-3"><dt className="text-muted-foreground">{k}</dt><dd className="truncate font-medium">{v}</dd></div>
                    ))}
                  </dl>
                </Panel>
                <Panel>
                  <h3 className="text-sm font-semibold">Affectation</h3>
                  <div className="mt-3 space-y-3 text-sm">
                    <div className="flex items-center justify-between"><span className="text-muted-foreground">Desk</span><Pill label={d.name} color={d.color} soft={d.soft} dot /></div>
                    <div className="flex items-center justify-between"><span className="text-muted-foreground">Agent</span><span className="font-medium">{c.agent}</span></div>
                    <div className="flex items-center justify-between"><span className="text-muted-foreground">Trader Room</span><span className="inline-flex items-center gap-1 text-emerald-500"><Icon name="check" size={14} />Connecté</span></div>
                    <div className="flex items-center justify-between"><span className="text-muted-foreground">Champs perso</span><button className="text-primary hover:underline">Modifier</button></div>
                  </div>
                </Panel>
              </div>
            </>
          )}

          {tab === 'Positions' && (
            <Panel pad={false}>
              <table className="w-full text-sm">
                <thead><tr className="border-b border-border text-left text-xs uppercase tracking-wide text-muted-foreground"><th className="py-2.5 pl-4">Symbole</th><th className="px-3">Sens</th><th className="px-3">Unités</th><th className="px-3">Entrée</th><th className="px-3">Marché</th><th className="px-3">Levier</th><th className="px-3 pr-4 text-right">P&L</th></tr></thead>
                <tbody>
                  {C360_POSITIONS.map((p, i) => (
                    <tr key={i} className="border-b border-border/60 last:border-0">
                      <td className="py-3 pl-4 font-semibold">{p.sym}</td>
                      <td className="px-3"><span className={cn('rounded-md px-2 py-0.5 text-xs font-semibold', p.side === 'buy' ? 'bg-buy/15 text-buy' : 'bg-sell/15 text-sell')}>{p.side === 'buy' ? 'ACHAT' : 'VENTE'}</span></td>
                      <td className="px-3 tabular-nums">{p.units}</td>
                      <td className="px-3 tabular-nums text-muted-foreground">{fmt.num(p.entry, 2)}</td>
                      <td className="px-3 tabular-nums">{fmt.num(p.market, 2)}</td>
                      <td className="px-3 tabular-nums text-muted-foreground">1:{p.lev}</td>
                      <td className={cn('px-3 pr-4 text-right font-semibold tabular-nums', p.pnl >= 0 ? 'text-buy' : 'text-sell')}>{p.pnl >= 0 ? '+' : ''}{fmt.usd(p.pnl, 2)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </Panel>
          )}

          {(tab === 'Activité' || tab === 'Aperçu') && (
            <Panel>
              <h3 className="text-sm font-semibold">Historique & timeline</h3>
              <div className="relative mt-4 space-y-4 before:absolute before:left-[15px] before:top-1 before:h-full before:w-px before:bg-border before:content-['']">
                {C360_TIMELINE.map((t, i) => {
                  const m = TACT[t.kind] ?? TACT.note;
                  return (
                    <div key={i} className="relative flex gap-3 pl-0">
                      <span className="relative z-10 inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full ring-4 ring-card" style={{ background: m.color + '1f', color: m.color }}><Icon name={m.icon} size={14} /></span>
                      <div className="pt-0.5"><p className="text-sm">{t.text}</p><p className="text-[11px] text-muted-foreground">{t.who} · {t.time}</p></div>
                    </div>
                  );
                })}
              </div>
            </Panel>
          )}

          {tab === 'Produits' && (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              {[['coins', 'Épargne', 'Compte à intérêts', '#10b981'], ['layers', 'ICO / Token', 'Contrat d\'investissement', '#f59e0b'], ['gift', 'Bonus / Crédit', 'Package promotionnel', '#ec4899']].map(([ic, t, s, col]) => (
                <Panel key={t} className="flex flex-col items-start">
                  <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl" style={{ background: (col as string) + '1f', color: col as string }}><Icon name={ic} size={20} /></span>
                  <p className="mt-3 text-sm font-semibold">{t}</p><p className="text-xs text-muted-foreground">{s}</p>
                  <button className="mt-3 w-full rounded-lg border border-border py-1.5 text-xs font-medium transition-colors hover:bg-muted">+ Créer</button>
                </Panel>
              ))}
            </div>
          )}

          {tab === 'Documents' && (
            <Panel><div className="flex flex-col items-center justify-center py-10 text-center text-muted-foreground"><Icon name="shield" size={28} /><p className="mt-2 text-sm">Aucun document KYC pour l'instant</p><button className="mt-3 rounded-lg bg-primary px-3 py-1.5 text-xs font-medium text-primary-foreground">Demander les documents</button></div></Panel>
          )}
        </div>

        {/* right rail */}
        <div className="space-y-4">
          <Panel>
            <h3 className="text-sm font-semibold">Actions rapides</h3>
            <div className="mt-3 space-y-1.5">
              {QUICK.map((a) => (
                <button key={a.label} className="flex w-full items-center gap-3 rounded-xl px-2.5 py-2 text-left text-sm transition-colors hover:bg-muted">
                  <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg" style={{ background: a.color + '1f', color: a.color }}><Icon name={a.icon} size={16} /></span>
                  <span className="flex-1 font-medium">{a.label}</span>
                  {a.hint && <span className="rounded bg-muted px-1.5 py-0.5 text-[10px] text-muted-foreground">{a.hint}</span>}
                  <Icon name="right" size={14} className="text-muted-foreground" />
                </button>
              ))}
            </div>
          </Panel>
          <Panel>
            <div className="flex items-center justify-between"><h3 className="text-sm font-semibold">Commentaires</h3><Icon name="chat" size={15} className="text-muted-foreground" /></div>
            <div className="mt-3 space-y-3">
              {[['Maria Lopez', 'Veut voir le démo 2 semaines avant de décider.', '22 déc.'], ['James Carter', 'Intéressée par NVDA et TSLA.', '21 déc.']].map(([who, txt, when]) => (
                <div key={txt} className="rounded-xl bg-muted/50 p-3"><p className="text-sm">{txt}</p><p className="mt-1 text-[11px] text-muted-foreground">{who} · {when}</p></div>
              ))}
            </div>
            <div className="mt-3 flex items-center gap-2">
              <input placeholder="Ajouter un commentaire…" className="h-9 flex-1 rounded-xl bg-muted/60 px-3 text-sm outline-none ring-primary/30 focus:ring-2" />
              <button className="inline-flex h-9 w-9 items-center justify-center rounded-xl bg-primary text-primary-foreground"><Icon name="send" size={15} /></button>
            </div>
          </Panel>
        </div>
      </div>
    </div>
  );
}
