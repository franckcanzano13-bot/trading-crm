'use client';
import React from 'react';
import { Panel, Icon, fmt, cn } from './_components';
import {
  type StudioSession,
  type LiveClient,
  type StudioSubAccount,
  listClientAccounts,
  createClientAccount,
  updateClientAccount,
  transferBetweenClientAccounts,
} from './_api';

/**
 * PR D.3 — admin sub-accounts panel inside the Studio Client360.
 *
 * Lives behind a `live` StudioSession; without one (design preview), the
 * parent tab shows an inline notice instead of rendering the panel.
 */

type Kind = 'REAL' | 'DEMO' | 'ISOLATED';
const KIND_COLORS: Record<Kind, string> = {
  REAL: '#10b981',
  DEMO: '#f59e0b',
  ISOLATED: '#6366f1',
};

export function SubAccountsPanel({ live, target }: { live: StudioSession; target: LiveClient }) {
  const [accounts, setAccounts] = React.useState<StudioSubAccount[] | null>(null);
  const [includeArchived, setIncludeArchived] = React.useState(false);
  const [busy, setBusy] = React.useState(false);
  const [toast, setToast] = React.useState<{ ok: boolean; msg: string } | null>(null);
  const [modal, setModal] = React.useState<null | 'create' | 'transfer' | { kind: 'rename'; id: string; current: string }>(null);
  const [cName, setCName] = React.useState('Scalp');
  const [cKind, setCKind] = React.useState<Kind>('REAL');
  const [cOpening, setCOpening] = React.useState(0);
  const [cLeverage, setCLeverage] = React.useState(100);
  const [tFrom, setTFrom] = React.useState('');
  const [tTo, setTTo] = React.useState('');
  const [tAmount, setTAmount] = React.useState(100);
  const [tReason, setTReason] = React.useState('');
  const [rename, setRename] = React.useState('');

  const refresh = React.useCallback(async () => {
    try {
      const rows = await listClientAccounts(live, target.id, includeArchived);
      setAccounts(rows);
    } catch (e) {
      setToast({ ok: false, msg: e instanceof Error ? e.message : String(e) });
    }
  }, [live, target.id, includeArchived]);

  React.useEffect(() => {
    void refresh();
  }, [refresh]);

  React.useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 3500);
    return () => clearTimeout(t);
  }, [toast]);

  async function doCreate() {
    setBusy(true);
    try {
      await createClientAccount(live, target.id, {
        name: cName.trim(),
        kind: cKind,
        opening_balance: cKind === 'DEMO' && cOpening > 0 ? cOpening : undefined,
        leverage: cLeverage,
      });
      setToast({ ok: true, msg: `Compte « ${cName} » créé` });
      setModal(null);
      setCName('Scalp');
      setCOpening(0);
      await refresh();
    } catch (e) {
      setToast({ ok: false, msg: e instanceof Error ? e.message : String(e) });
    } finally {
      setBusy(false);
    }
  }

  async function doPromote(id: string) {
    setBusy(true);
    try {
      await updateClientAccount(live, id, { set_default: true });
      setToast({ ok: true, msg: 'Compte promu par défaut' });
      await refresh();
    } catch (e) {
      setToast({ ok: false, msg: e instanceof Error ? e.message : String(e) });
    } finally {
      setBusy(false);
    }
  }

  async function doArchive(id: string) {
    if (!confirm('Archiver ce compte ? L\'opération n\'est pas réversible via cette interface.')) return;
    setBusy(true);
    try {
      await updateClientAccount(live, id, { archive: true });
      setToast({ ok: true, msg: 'Compte archivé' });
      await refresh();
    } catch (e) {
      setToast({ ok: false, msg: e instanceof Error ? e.message : String(e) });
    } finally {
      setBusy(false);
    }
  }

  async function doRename(id: string) {
    setBusy(true);
    try {
      await updateClientAccount(live, id, { name: rename.trim() });
      setToast({ ok: true, msg: 'Nom mis à jour' });
      setModal(null);
      await refresh();
    } catch (e) {
      setToast({ ok: false, msg: e instanceof Error ? e.message : String(e) });
    } finally {
      setBusy(false);
    }
  }

  async function doTransfer() {
    if (!tFrom || !tTo || tFrom === tTo || tAmount <= 0 || tReason.trim().length < 5) {
      setToast({ ok: false, msg: 'Comptes différents + montant positif + raison ≥ 5 caractères' });
      return;
    }
    setBusy(true);
    try {
      await transferBetweenClientAccounts(live, {
        from_account_id: tFrom,
        to_account_id: tTo,
        amount: tAmount,
        reason: tReason.trim(),
      });
      setToast({ ok: true, msg: `Transfert de ${tAmount} effectué` });
      setModal(null);
      setTReason('');
      setTAmount(100);
      await refresh();
    } catch (e) {
      setToast({ ok: false, msg: e instanceof Error ? e.message : String(e) });
    } finally {
      setBusy(false);
    }
  }

  const currency = accounts?.[0]?.currency ?? 'USD';
  const centsToDollars = (c: string) => Number(c) / 100;
  const transferable = (accounts ?? []).filter((a) => !a.is_archived && (a.kind === 'REAL' || a.kind === 'ISOLATED'));

  return (
    <Panel pad={false}>
      <div className="flex items-center justify-between px-4 py-3 border-b border-border">
        <div>
          <h3 className="text-sm font-semibold">Sous-comptes de {target.name}</h3>
          <p className="text-xs text-muted-foreground mt-0.5">
            Devise figée : <span className="font-semibold">{currency}</span> · DEMO est isolé du ledger de ségrégation
          </p>
        </div>
        <div className="flex items-center gap-2">
          <label className="flex items-center gap-1.5 text-xs text-muted-foreground">
            <input
              type="checkbox"
              checked={includeArchived}
              onChange={(e) => setIncludeArchived(e.target.checked)}
              className="h-3.5 w-3.5"
            />
            archivés
          </label>
          <button
            onClick={() => setModal('transfer')}
            disabled={busy || transferable.length < 2}
            className="rounded-lg border border-border px-3 py-1.5 text-xs font-medium hover:bg-muted disabled:opacity-40"
          >
            Transférer
          </button>
          <button
            onClick={() => setModal('create')}
            disabled={busy}
            className="rounded-lg bg-primary px-3 py-1.5 text-xs font-medium text-primary-foreground hover:opacity-90 disabled:opacity-40"
          >
            + Créer un compte
          </button>
        </div>
      </div>

      {accounts === null ? (
        <div className="px-4 py-10 text-center text-sm text-muted-foreground">Chargement…</div>
      ) : accounts.length === 0 ? (
        <div className="px-4 py-10 text-center text-sm text-muted-foreground">
          Aucun compte. Créez le premier pour activer le trading.
        </div>
      ) : (
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-border text-left text-xs uppercase tracking-wide text-muted-foreground">
              <th className="py-2.5 pl-4">Nom</th>
              <th className="px-3">Type</th>
              <th className="px-3">Levier</th>
              <th className="px-3 text-right">Solde</th>
              <th className="px-3 text-right">Equity</th>
              <th className="px-3 text-right">Margin</th>
              <th className="px-3 pr-4 text-right">Actions</th>
            </tr>
          </thead>
          <tbody>
            {accounts.map((a) => (
              <tr key={a.id} className={cn('border-b border-border/60 last:border-0', a.is_archived && 'opacity-40')}>
                <td className="py-3 pl-4">
                  <div className="flex items-center gap-2">
                    <span className="h-2 w-2 rounded-full" style={{ background: KIND_COLORS[a.kind] }} />
                    <span className="font-semibold">{a.name}</span>
                    {a.is_default && (
                      <span className="rounded-md bg-primary/10 px-1.5 py-0.5 text-[10px] font-semibold uppercase text-primary">
                        Défaut
                      </span>
                    )}
                    {a.is_archived && (
                      <span className="rounded-md bg-muted px-1.5 py-0.5 text-[10px] uppercase text-muted-foreground">
                        Archivé
                      </span>
                    )}
                  </div>
                </td>
                <td className="px-3 text-xs uppercase text-muted-foreground">{a.kind}</td>
                <td className="px-3 tabular-nums text-muted-foreground">1:{a.leverage}</td>
                <td className="px-3 text-right tabular-nums font-semibold">
                  {fmt.usd(centsToDollars(a.balance_cents), 2)}
                </td>
                <td className="px-3 text-right tabular-nums">{fmt.usd(centsToDollars(a.equity_cents), 2)}</td>
                <td className="px-3 text-right tabular-nums text-muted-foreground">
                  {fmt.usd(centsToDollars(a.margin_used_cents), 2)}
                </td>
                <td className="px-3 pr-4 text-right">
                  <div className="inline-flex gap-1">
                    <button
                      onClick={() => {
                        setRename(a.name);
                        setModal({ kind: 'rename', id: a.id, current: a.name });
                      }}
                      disabled={busy || a.is_archived}
                      className="rounded-md border border-border px-2 py-1 text-[11px] hover:bg-muted disabled:opacity-30"
                    >
                      Renommer
                    </button>
                    <button
                      onClick={() => doPromote(a.id)}
                      disabled={busy || a.is_default || a.is_archived || a.kind === 'DEMO'}
                      className="rounded-md border border-border px-2 py-1 text-[11px] hover:bg-muted disabled:opacity-30"
                      title={a.kind === 'DEMO' ? 'DEMO ne peut pas être le compte par défaut' : ''}
                    >
                      Promouvoir
                    </button>
                    <button
                      onClick={() => doArchive(a.id)}
                      disabled={busy || a.is_default || a.is_archived || BigInt(a.balance_cents) !== 0n || BigInt(a.margin_used_cents) !== 0n}
                      className="rounded-md border border-border px-2 py-1 text-[11px] hover:bg-muted disabled:opacity-30"
                      title="Le compte doit être à zéro et ne pas être le défaut"
                    >
                      Archiver
                    </button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}

      {/* Create modal */}
      {modal === 'create' && (
        <Modal title="Créer un sous-compte" onClose={() => setModal(null)}>
          <Field label="Nom">
            <input value={cName} onChange={(e) => setCName(e.target.value)} className="w-full rounded-md border border-border bg-background px-2 py-1.5 text-sm" />
          </Field>
          <Field label="Type">
            <select value={cKind} onChange={(e) => setCKind(e.target.value as Kind)} className="w-full rounded-md border border-border bg-background px-2 py-1.5 text-sm">
              <option value="REAL">REAL</option>
              <option value="DEMO">DEMO</option>
              <option value="ISOLATED">ISOLATED</option>
            </select>
          </Field>
          <Field label="Levier">
            <input type="number" min={1} max={500} value={cLeverage} onChange={(e) => setCLeverage(parseInt(e.target.value) || 100)} className="w-full rounded-md border border-border bg-background px-2 py-1.5 text-sm" />
          </Field>
          {cKind === 'DEMO' && (
            <Field label="Solde initial (DEMO uniquement)">
              <input type="number" min={0} max={1000000} value={cOpening} onChange={(e) => setCOpening(parseFloat(e.target.value) || 0)} className="w-full rounded-md border border-border bg-background px-2 py-1.5 text-sm" />
            </Field>
          )}
          {cKind !== 'DEMO' && (
            <p className="text-[11px] text-muted-foreground">Les comptes REAL/ISOLATED démarrent à 0 — alimentez via dépôt pour préserver le ledger.</p>
          )}
          <div className="flex justify-end gap-2 pt-3">
            <button onClick={() => setModal(null)} className="rounded-md border border-border px-3 py-1.5 text-xs">Annuler</button>
            <button onClick={doCreate} disabled={busy || cName.trim().length === 0} className="rounded-md bg-primary px-3 py-1.5 text-xs font-medium text-primary-foreground disabled:opacity-40">
              {busy ? '…' : 'Créer'}
            </button>
          </div>
        </Modal>
      )}

      {/* Rename modal */}
      {modal && typeof modal === 'object' && modal.kind === 'rename' && (
        <Modal title={`Renommer « ${modal.current} »`} onClose={() => setModal(null)}>
          <Field label="Nouveau nom">
            <input autoFocus value={rename} onChange={(e) => setRename(e.target.value)} className="w-full rounded-md border border-border bg-background px-2 py-1.5 text-sm" />
          </Field>
          <div className="flex justify-end gap-2 pt-3">
            <button onClick={() => setModal(null)} className="rounded-md border border-border px-3 py-1.5 text-xs">Annuler</button>
            <button onClick={() => doRename(modal.id)} disabled={busy || rename.trim().length === 0} className="rounded-md bg-primary px-3 py-1.5 text-xs font-medium text-primary-foreground disabled:opacity-40">
              {busy ? '…' : 'Enregistrer'}
            </button>
          </div>
        </Modal>
      )}

      {/* Transfer modal */}
      {modal === 'transfer' && (
        <Modal title="Transfert entre sous-comptes" onClose={() => setModal(null)}>
          <Field label="Depuis">
            <select value={tFrom} onChange={(e) => setTFrom(e.target.value)} className="w-full rounded-md border border-border bg-background px-2 py-1.5 text-sm">
              <option value="">— choisir —</option>
              {transferable.map((a) => <option key={a.id} value={a.id}>{a.name} ({fmt.usd(centsToDollars(a.balance_cents), 2)})</option>)}
            </select>
          </Field>
          <Field label="Vers">
            <select value={tTo} onChange={(e) => setTTo(e.target.value)} className="w-full rounded-md border border-border bg-background px-2 py-1.5 text-sm">
              <option value="">— choisir —</option>
              {transferable.filter((a) => a.id !== tFrom).map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
            </select>
          </Field>
          <Field label="Montant (unités de devise)">
            <input type="number" min={0.01} step={0.01} value={tAmount} onChange={(e) => setTAmount(parseFloat(e.target.value) || 0)} className="w-full rounded-md border border-border bg-background px-2 py-1.5 text-sm" />
          </Field>
          <Field label="Raison (≥ 5 caractères)">
            <textarea rows={2} value={tReason} onChange={(e) => setTReason(e.target.value)} className="w-full rounded-md border border-border bg-background px-2 py-1.5 text-sm" />
          </Field>
          <p className="text-[11px] text-muted-foreground">Un transfert REAL → REAL / ISOLATED écrit une paire équilibrée dans le ledger CLIENT_TRUST. DEMO ↔ REAL est refusé.</p>
          <div className="flex justify-end gap-2 pt-3">
            <button onClick={() => setModal(null)} className="rounded-md border border-border px-3 py-1.5 text-xs">Annuler</button>
            <button onClick={doTransfer} disabled={busy} className="rounded-md bg-primary px-3 py-1.5 text-xs font-medium text-primary-foreground disabled:opacity-40">
              {busy ? '…' : 'Transférer'}
            </button>
          </div>
        </Modal>
      )}

      {toast && (
        <div className={cn('fixed bottom-6 right-6 z-50 rounded-lg border px-4 py-2 text-sm shadow-lg', toast.ok ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-300' : 'border-rose-500/40 bg-rose-500/10 text-rose-300')}>
          <span className="inline-flex items-center gap-2"><Icon name={toast.ok ? 'check' : 'x'} size={14} />{toast.msg}</span>
        </div>
      )}
    </Panel>
  );
}

function Modal({ title, onClose, children }: { title: string; onClose: () => void; children: React.ReactNode }) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-background/60 p-4">
      <div className="w-full max-w-md rounded-xl border border-border bg-card p-4 shadow-xl">
        <div className="flex items-center justify-between pb-3 border-b border-border">
          <h4 className="text-sm font-semibold">{title}</h4>
          <button onClick={onClose} className="text-muted-foreground hover:text-foreground"><Icon name="x" size={16} /></button>
        </div>
        <div className="space-y-3 pt-3">{children}</div>
      </div>
    </div>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="block space-y-1">
      <span className="text-[11px] uppercase tracking-wide text-muted-foreground">{label}</span>
      {children}
    </label>
  );
}
