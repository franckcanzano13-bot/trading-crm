'use client';
import React from 'react';
import { Icon, fmt, Avatar, Pill, RiskMeter, Segmented, cn } from './_components';
import { CLIENTS, DESKS, STATUS, type Kyc, type Status } from './_data';

function KycBadge({ k }: { k: Kyc }) {
  const map = { verified: ['Vérifié', '#10b981', 'check'], pending: ['En attente', '#f59e0b', 'clock'], none: ['Aucun', '#94a3b8', 'x'] } as const;
  const [label, color, icon] = map[k];
  return <span className="inline-flex items-center gap-1 text-xs font-medium" style={{ color }}><Icon name={icon} size={13} />{label}</span>;
}

const COLS = ['ID', 'Client', 'Desk', 'Agent', 'Statut', 'KYC', 'Solde', 'Risque', 'Vu', ''];

export function Clients({ onOpen }: { onOpen: (id: number) => void }) {
  const [tab, setTab] = React.useState<'all' | 'mine' | 'risk' | 'ftd'>('all');
  const [q, setQ] = React.useState('');
  const [sel, setSel] = React.useState<Set<number>>(new Set());

  const rows = CLIENTS.filter((c) => {
    if (tab === 'risk' && c.risk < 75) return false;
    if (tab === 'ftd' && c.status !== 'ftd') return false;
    if (tab === 'mine' && c.agent !== 'Maria Lopez') return false;
    if (q && !(`${c.name} ${c.email} ${c.phone} ${c.id}`.toLowerCase().includes(q.toLowerCase()))) return false;
    return true;
  });
  const online = CLIENTS.filter((c) => c.online).length;
  const toggle = (id: number) => setSel((s) => { const n = new Set(s); n.has(id) ? n.delete(id) : n.add(id); return n; });
  const allSel = rows.length > 0 && rows.every((r) => sel.has(r.id));

  return (
    <div className="space-y-4">
      {/* header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <h1 className="text-xl font-bold tracking-tight">Clients</h1>
          <span className="rounded-full bg-muted px-2.5 py-1 text-xs font-medium text-muted-foreground">{CLIENTS.length} clients</span>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/10 px-2.5 py-1 text-xs font-medium text-emerald-500"><span className="h-1.5 w-1.5 rounded-full bg-emerald-500 pulse-live" />{online} en ligne</span>
        </div>
        <div className="flex items-center gap-2">
          <Segmented value={tab} onChange={setTab} options={[{ v: 'all', label: 'Tous' }, { v: 'mine', label: 'Mes clients' }, { v: 'ftd', label: 'FTD' }, { v: 'risk', label: 'À risque' }]} />
          <button className="inline-flex items-center gap-1.5 rounded-xl bg-primary px-3.5 py-2 text-sm font-semibold text-primary-foreground shadow-sm transition-transform active:scale-95"><Icon name="plus" size={16} />Ajouter</button>
        </div>
      </div>

      {/* toolbar */}
      <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-border bg-card p-2.5">
        <div className="relative flex-1 min-w-[220px]">
          <Icon name="search" size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Rechercher un client, email, téléphone…"
            className="h-9 w-full rounded-xl bg-muted/60 pl-9 pr-3 text-sm outline-none ring-primary/30 placeholder:text-muted-foreground/60 focus:ring-2" />
        </div>
        {[['filter', 'Filtres'], ['building', 'Desk'], ['shield', 'KYC'], ['columns', 'Colonnes']].map(([ic, l]) => (
          <button key={l} className="inline-flex items-center gap-1.5 rounded-xl border border-border bg-background px-3 py-2 text-xs font-medium text-muted-foreground transition-colors hover:text-foreground">
            <Icon name={ic} size={14} />{l}<Icon name="down" size={12} />
          </button>
        ))}
        <button className="inline-flex items-center gap-1.5 rounded-xl border border-border bg-background px-3 py-2 text-xs font-medium text-muted-foreground transition-colors hover:text-foreground"><Icon name="zap" size={14} className="text-amber-400" />Actions</button>
      </div>

      {/* bulk bar */}
      {sel.size > 0 && (
        <div className="flex items-center justify-between rounded-2xl border border-primary/30 bg-primary/5 px-4 py-2.5 text-sm">
          <span className="font-medium text-primary">{sel.size} sélectionné(s)</span>
          <div className="flex items-center gap-2 text-xs">
            {[['users', 'Assigner agent'], ['building', 'Changer de desk'], ['megaphone', 'Annonce'], ['mail', 'Email']].map(([ic, l]) => (
              <button key={l} className="inline-flex items-center gap-1.5 rounded-lg bg-card px-2.5 py-1.5 font-medium transition-colors hover:bg-muted"><Icon name={ic} size={13} />{l}</button>
            ))}
            <button onClick={() => setSel(new Set())} className="rounded-lg p-1.5 text-muted-foreground hover:text-foreground"><Icon name="x" size={14} /></button>
          </div>
        </div>
      )}

      {/* table */}
      <div className="overflow-hidden rounded-2xl border border-border bg-card">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-border text-left text-xs uppercase tracking-wide text-muted-foreground">
              <th className="w-10 py-3 pl-4"><input type="checkbox" checked={allSel} onChange={() => setSel(allSel ? new Set() : new Set(rows.map((r) => r.id)))} className="h-4 w-4 rounded border-border accent-[hsl(var(--primary))]" /></th>
              {COLS.map((c) => <th key={c} className="px-3 py-3 font-medium">{c}</th>)}
            </tr>
          </thead>
          <tbody>
            {rows.map((c) => (
              <tr key={c.id} onClick={() => onOpen(c.id)} className="group cursor-pointer border-b border-border/60 transition-colors last:border-0 hover:bg-muted/40">
                <td className="py-3 pl-4" onClick={(e) => e.stopPropagation()}><input type="checkbox" checked={sel.has(c.id)} onChange={() => toggle(c.id)} className="h-4 w-4 rounded border-border accent-[hsl(var(--primary))]" /></td>
                <td className="px-3 py-3 font-mono text-xs text-muted-foreground">{c.id}</td>
                <td className="px-3 py-3">
                  <div className="flex items-center gap-3">
                    <Avatar initials={c.initials} color={DESKS[c.desk].color} flag={c.flag} size={38} online={c.online} />
                    <div className="min-w-0">
                      <p className="flex items-center gap-1.5 font-medium">{c.name}
                        {c.labels.slice(0, 1).map((l) => <span key={l} className="rounded bg-muted px-1.5 py-0.5 text-[10px] text-muted-foreground">{l}</span>)}
                      </p>
                      <p className="truncate text-xs text-muted-foreground">{c.email}</p>
                    </div>
                  </div>
                </td>
                <td className="px-3 py-3"><Pill label={DESKS[c.desk].name} color={DESKS[c.desk].color} soft={DESKS[c.desk].soft} dot /></td>
                <td className="px-3 py-3 text-xs text-muted-foreground">{c.agent}</td>
                <td className="px-3 py-3"><Pill label={STATUS[c.status].label} color={STATUS[c.status].color} soft={STATUS[c.status].soft} /></td>
                <td className="px-3 py-3"><KycBadge k={c.kyc} /></td>
                <td className="px-3 py-3"><span className="font-semibold tabular-nums">{fmt.usd(c.balance)}</span><br /><span className="text-[11px] text-muted-foreground">net {fmt.usd(c.netDeposit)}</span></td>
                <td className="px-3 py-3"><RiskMeter value={c.risk} size={40} /></td>
                <td className="px-3 py-3 text-xs text-muted-foreground">{c.lastSeen}</td>
                <td className="px-3 py-3" onClick={(e) => e.stopPropagation()}>
                  <div className="flex items-center gap-0.5 opacity-60 transition-opacity group-hover:opacity-100">
                    {[['phone', '#22c55e'], ['mail', '#3b82f6'], ['chat', '#8b5cf6'], ['login', '#f59e0b']].map(([ic, col]) => (
                      <button key={ic} title={ic} className="rounded-lg p-1.5 transition-colors hover:bg-muted" style={{ color: col }}><Icon name={ic} size={15} /></button>
                    ))}
                    <button className="rounded-lg p-1.5 text-muted-foreground transition-colors hover:bg-muted"><Icon name="dots" size={15} /></button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
