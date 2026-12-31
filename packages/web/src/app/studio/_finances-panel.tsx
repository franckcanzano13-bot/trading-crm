'use client';
import React from 'react';
import { Panel, Icon, cn } from './_components';
import {
  listClientAccountReports,
  type StudioSession,
  type StudioAccountReportRow,
  type StudioAccountReportWindow,
} from './_api';

const KIND_STYLE: Record<StudioAccountReportRow['kind'], string> = {
  REAL: 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400',
  DEMO: 'bg-amber-500/15 text-amber-600 dark:text-amber-400',
  ISOLATED: 'bg-violet-500/15 text-violet-600 dark:text-violet-400',
};

function fmtCents(cents: string, currency: string) {
  try {
    const n = Number(BigInt(cents)) / 100;
    return n.toLocaleString(undefined, { style: 'currency', currency, maximumFractionDigits: 2 });
  } catch {
    return cents;
  }
}

function pnlClass(cents: string): string {
  const s = cents.startsWith('-') ? 'neg' : cents === '0' ? 'zero' : 'pos';
  if (s === 'pos') return 'text-emerald-600 dark:text-emerald-400 font-semibold';
  if (s === 'neg') return 'text-rose-600 dark:text-rose-400 font-semibold';
  return 'text-muted-foreground';
}

function WindowCell({ w, currency }: { w: StudioAccountReportWindow; currency: string }) {
  return (
    <div className="flex flex-col gap-0.5 leading-tight">
      <span className={pnlClass(w.pnl_cents)}>{fmtCents(w.pnl_cents, currency)}</span>
      <span className="text-[11px] text-muted-foreground">
        {w.trades} trades · vol {w.volume.toFixed(2)}
      </span>
    </div>
  );
}

export function FinancesPanel({ live, target }: { live: StudioSession; target: { user_id: string } }) {
  const [rows, setRows] = React.useState<StudioAccountReportRow[] | null>(null);
  const [err, setErr] = React.useState<string | null>(null);

  React.useEffect(() => {
    let cancelled = false;
    setRows(null);
    setErr(null);
    listClientAccountReports(live, target.user_id)
      .then((data) => {
        if (!cancelled) setRows(data);
      })
      .catch((e: unknown) => {
        if (!cancelled) setErr(e instanceof Error ? e.message : String(e));
      });
    return () => {
      cancelled = true;
    };
  }, [live, target.user_id]);

  if (err) {
    return (
      <Panel>
        <div className="flex flex-col items-center py-10 text-center text-sm text-rose-600">
          <Icon name="shield" size={28} />
          <p className="mt-2">Erreur de chargement : {err}</p>
        </div>
      </Panel>
    );
  }
  if (rows === null) {
    return (
      <Panel>
        <div className="py-10 text-center text-sm text-muted-foreground">Chargement…</div>
      </Panel>
    );
  }
  if (rows.length === 0) {
    return (
      <Panel>
        <div className="py-10 text-center text-sm text-muted-foreground">Aucun compte pour ce client.</div>
      </Panel>
    );
  }

  const totals = rows.reduce(
    (acc, r) => {
      // Totals only aggregate REAL/ISOLATED. DEMO P&L is play money and
      // would skew the "how is this client doing" read if mixed in.
      if (r.kind === 'DEMO') return acc;
      acc.pnl7 += BigInt(r.report_7d.pnl_cents);
      acc.pnl30 += BigInt(r.report_30d.pnl_cents);
      acc.vol7 += r.report_7d.volume;
      acc.vol30 += r.report_30d.volume;
      acc.trades7 += r.report_7d.trades;
      acc.trades30 += r.report_30d.trades;
      return acc;
    },
    { pnl7: 0n, pnl30: 0n, vol7: 0, vol30: 0, trades7: 0, trades30: 0 },
  );
  const currency = rows[0].currency;

  return (
    <div className="flex flex-col gap-3">
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Panel>
          <div className="text-[11px] uppercase tracking-wide text-muted-foreground">P&L 7j (réel)</div>
          <div className={cn('mt-1 text-xl', pnlClass(totals.pnl7.toString()))}>
            {fmtCents(totals.pnl7.toString(), currency)}
          </div>
          <div className="text-[11px] text-muted-foreground">{totals.trades7} trades · vol {totals.vol7.toFixed(2)}</div>
        </Panel>
        <Panel>
          <div className="text-[11px] uppercase tracking-wide text-muted-foreground">P&L 30j (réel)</div>
          <div className={cn('mt-1 text-xl', pnlClass(totals.pnl30.toString()))}>
            {fmtCents(totals.pnl30.toString(), currency)}
          </div>
          <div className="text-[11px] text-muted-foreground">{totals.trades30} trades · vol {totals.vol30.toFixed(2)}</div>
        </Panel>
        <Panel>
          <div className="text-[11px] uppercase tracking-wide text-muted-foreground">Comptes actifs</div>
          <div className="mt-1 text-xl font-semibold">{rows.filter((r) => !r.is_archived).length}</div>
          <div className="text-[11px] text-muted-foreground">{rows.length} au total</div>
        </Panel>
        <Panel>
          <div className="text-[11px] uppercase tracking-wide text-muted-foreground">Comptes DEMO</div>
          <div className="mt-1 text-xl font-semibold">{rows.filter((r) => r.kind === 'DEMO').length}</div>
          <div className="text-[11px] text-muted-foreground">exclus des totaux</div>
        </Panel>
      </div>

      <Panel pad={false}>
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-border text-left text-xs uppercase tracking-wide text-muted-foreground">
              <th className="py-2.5 pl-4">Compte</th>
              <th className="px-3">Type</th>
              <th className="px-3 text-right">Solde</th>
              <th className="px-3 text-right">Equity</th>
              <th className="px-3 text-right">7 jours</th>
              <th className="px-3 pr-4 text-right">30 jours</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.account_id} className={cn('border-b border-border/60 last:border-0', r.is_archived && 'opacity-50')}>
                <td className="py-3 pl-4">
                  <div className="font-semibold">{r.name}</div>
                  <div className="text-[11px] text-muted-foreground">
                    {r.is_default ? 'Compte par défaut' : r.is_archived ? 'Archivé' : r.currency}
                  </div>
                </td>
                <td className="px-3">
                  <span className={cn('rounded-md px-2 py-0.5 text-xs font-semibold', KIND_STYLE[r.kind])}>
                    {r.kind}
                  </span>
                </td>
                <td className="px-3 text-right tabular-nums">{fmtCents(r.balance_cents, r.currency)}</td>
                <td className="px-3 text-right tabular-nums">{fmtCents(r.equity_cents, r.currency)}</td>
                <td className="px-3 text-right tabular-nums">
                  <WindowCell w={r.report_7d} currency={r.currency} />
                </td>
                <td className="px-3 pr-4 text-right tabular-nums">
                  <WindowCell w={r.report_30d} currency={r.currency} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </Panel>
    </div>
  );
}
