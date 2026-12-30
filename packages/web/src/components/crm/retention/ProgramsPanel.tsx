'use client';
/**
 * Programs panel for the Retention Desk (30 Dec 2026).
 *
 * The Dealing Desk's Auto-Trader Programs moved into Retention (one surface
 * instead of two that did the same job). It fetches its own data so the
 * parent Retention tab stays thin and the whole thing is self-contained.
 *
 * Programs steer selected clients to a final % over a period. A daily batch
 * runs on the server; the "Run today's batch now" button kicks it manually.
 */
import { useEffect, useState, type FormEvent } from 'react';
import { tr } from '@/lib/tr';
import { formatCurrency } from '@/lib/utils';

async function dealerFetch(path: string, token: string, tenantId: string, opts: RequestInit = {}) {
  const res = await fetch(`${process.env.NEXT_PUBLIC_API_URL || ''}${path}`, {
    ...opts,
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
      'X-Tenant-ID': tenantId,
      ...(opts.headers as Record<string, string>),
    },
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || 'Failed');
  return data.data;
}

export function ProgramsPanel({ token, tenantId, activeClients }: { token: string; tenantId: string; activeClients: any[] }) {
  const [programs, setPrograms] = useState<any[]>([]);
  const [showForm, setShowForm] = useState(false);
  const [name, setName] = useState('');
  const [type, setType] = useState<'CRYPTO' | 'FOREX' | 'COMMODITIES' | 'ALL'>('CRYPTO');
  const [target, setTarget] = useState('20');
  const [invest, setInvest] = useState('10');
  const [period, setPeriod] = useState<'1W' | '2W' | '1M' | '2M' | '3M'>('1M');
  const [tradesPerDay, setTradesPerDay] = useState('3');
  const [selected, setSelected] = useState<Record<string, boolean>>({});
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<{ ok: boolean; msg: string } | null>(null);

  const load = async () => {
    try { setPrograms(await dealerFetch('/api/v1/dealer/programs', token, tenantId) || []); } catch { /* ignore */ }
  };
  useEffect(() => { if (token && tenantId) load(); }, [token, tenantId]); // eslint-disable-line

  const create = async (e: FormEvent) => {
    e.preventDefault();
    const client_ids = Object.keys(selected).filter((k) => selected[k]);
    if (client_ids.length === 0) { setResult({ ok: false, msg: tr('Select at least one client') }); return; }
    setLoading(true); setResult(null);
    try {
      await dealerFetch('/api/v1/dealer/programs', token, tenantId, {
        method: 'POST',
        body: JSON.stringify({
          name: name || undefined,
          client_ids,
          instrument_type: type,
          target_pct: parseFloat(target),
          invest_pct: parseFloat(invest),
          period,
          trades_per_day: parseInt(tradesPerDay, 10),
        }),
      });
      setResult({ ok: true, msg: tr('Program created') });
      setShowForm(false); setName(''); setSelected({});
      load();
    } catch (err: any) { setResult({ ok: false, msg: err.message }); }
    setLoading(false);
  };

  const toggle = async (id: string, status: string) => {
    try { await dealerFetch(`/api/v1/dealer/programs/${id}`, token, tenantId, { method: 'PATCH', body: JSON.stringify({ status }) }); load(); } catch { /* ignore */ }
  };
  const runBatch = async () => {
    try { await dealerFetch('/api/v1/dealer/programs/execute', token, tenantId, { method: 'POST' }); load(); } catch { /* ignore */ }
  };

  const allOn = activeClients.length > 0 && activeClients.every((c) => selected[c.id]);
  const selectedCount = Object.values(selected).filter(Boolean).length;

  return (
    <div className="space-y-6">
      <div className="flex items-start justify-between flex-wrap gap-3">
        <div>
          <div className="text-[10px] font-semibold uppercase tracking-[0.22em] text-orange-600">{tr('Dealing desk')}</div>
          <h2 className="font-serif text-2xl tracking-tight text-foreground mt-0.5">{tr('Auto-Trader Programs')}</h2>
          <p className="text-sm text-muted-foreground mt-1 max-w-xl">{tr('Steer selected clients to a final % over a period. The daily batch runs automatically.')}</p>
        </div>
        <button onClick={() => setShowForm((v) => !v)} className="text-sm font-medium px-5 py-2.5 rounded-full bg-stone-950 dark:bg-white text-stone-50 dark:text-stone-950 hover:bg-stone-800 dark:hover:bg-stone-100 transition-colors inline-flex items-center gap-2">
          {showForm ? tr('Cancel') : tr('New Program')}
          {!showForm && <span aria-hidden className="text-orange-500">→</span>}
        </button>
      </div>

      {result && (
        <div className={`text-xs px-4 py-3 rounded-lg border ${result.ok ? 'bg-green-500/10 border-green-500/20 text-green-400' : 'bg-red-500/10 border-red-500/20 text-red-400'}`}>{result.msg}</div>
      )}

      {showForm && (
        <form onSubmit={create} className="bg-card rounded-xl border border-border p-6 space-y-5">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="text-xs text-muted-foreground font-semibold block mb-1.5">{tr('Program name (optional)')}</label>
              <input type="text" value={name} onChange={(e) => setName(e.target.value)} placeholder={tr('Ex: VIP Q1 push')}
                className="w-full bg-background border border-border rounded-lg text-sm px-3.5 py-2.5 text-foreground placeholder:text-muted-foreground/40 focus:outline-none focus:ring-2 focus:ring-primary/30" />
            </div>
            <div>
              <label className="text-xs text-muted-foreground font-semibold block mb-1.5">{tr('Instrument type')}</label>
              <select value={type} onChange={(e) => setType(e.target.value as any)} className="w-full bg-background border border-border rounded-lg text-sm px-3.5 py-2.5 text-foreground focus:outline-none focus:ring-2 focus:ring-primary/30">
                <option value="CRYPTO">{tr('Crypto')}</option>
                <option value="FOREX">{tr('Forex')}</option>
                <option value="COMMODITIES">{tr('Commodities')}</option>
                <option value="ALL">{tr('All')}</option>
              </select>
            </div>
          </div>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            <div>
              <label className="text-xs text-muted-foreground font-semibold block mb-1.5">{tr('Final target %')}</label>
              <input type="number" step="any" value={target} onChange={(e) => setTarget(e.target.value)} required className="w-full bg-background border border-border rounded-lg text-sm px-3.5 py-2.5 text-foreground focus:outline-none focus:ring-2 focus:ring-primary/30" />
              <p className="text-[10px] text-muted-foreground/60 mt-1">{tr('Negative = net loss')}</p>
            </div>
            <div>
              <label className="text-xs text-muted-foreground font-semibold block mb-1.5">{tr('Invest % / trade')}</label>
              <input type="number" step="any" min="1" max="50" value={invest} onChange={(e) => setInvest(e.target.value)} required className="w-full bg-background border border-border rounded-lg text-sm px-3.5 py-2.5 text-foreground focus:outline-none focus:ring-2 focus:ring-primary/30" />
            </div>
            <div>
              <label className="text-xs text-muted-foreground font-semibold block mb-1.5">{tr('Period')}</label>
              <select value={period} onChange={(e) => setPeriod(e.target.value as any)} className="w-full bg-background border border-border rounded-lg text-sm px-3.5 py-2.5 text-foreground focus:outline-none focus:ring-2 focus:ring-primary/30">
                <option value="1W">1W</option><option value="2W">2W</option><option value="1M">1M</option><option value="2M">2M</option><option value="3M">3M</option>
              </select>
            </div>
            <div>
              <label className="text-xs text-muted-foreground font-semibold block mb-1.5">{tr('Trades / day')}</label>
              <input type="number" min="1" max="10" value={tradesPerDay} onChange={(e) => setTradesPerDay(e.target.value)} required className="w-full bg-background border border-border rounded-lg text-sm px-3.5 py-2.5 text-foreground focus:outline-none focus:ring-2 focus:ring-primary/30" />
            </div>
          </div>
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label className="text-xs text-muted-foreground font-semibold">{tr('Clients')}</label>
              <button type="button" onClick={() => setSelected(allOn ? {} : Object.fromEntries(activeClients.map((c) => [c.id, true])))} className="text-[10px] text-primary font-semibold hover:underline">
                {allOn ? tr('Deselect All') : tr('Select All')}
              </button>
            </div>
            <div className="max-h-56 overflow-y-auto rounded-lg border border-border bg-background p-2 space-y-1">
              {activeClients.map((c) => (
                <label key={c.id} className="flex items-center gap-3 px-3 py-2 rounded-lg hover:bg-secondary/20 cursor-pointer">
                  <input type="checkbox" checked={!!selected[c.id]} onChange={() => setSelected((prev) => ({ ...prev, [c.id]: !prev[c.id] }))} className="w-4 h-4 rounded accent-primary cursor-pointer" />
                  <span className="text-xs font-medium flex-1">{c.name}</span>
                  <span className="text-[10px] font-mono text-muted-foreground">{formatCurrency(c.accounts?.[0]?.balance ?? 0)}</span>
                </label>
              ))}
              {activeClients.length === 0 && <div className="text-center py-6 text-muted-foreground text-xs">{tr('No active clients')}</div>}
            </div>
            <p className="text-[10px] text-muted-foreground mt-1.5">{selectedCount} {tr('selected')}</p>
          </div>
          <button type="submit" disabled={loading} className="w-full font-medium text-sm py-3.5 rounded-full transition-colors disabled:opacity-50 bg-stone-950 dark:bg-white hover:bg-stone-800 dark:hover:bg-stone-100 text-stone-50 dark:text-stone-950 inline-flex items-center justify-center gap-2">
            {loading ? tr('Creating...') : tr('Create Program')}
            <span aria-hidden className="text-orange-500">→</span>
          </button>
        </form>
      )}

      <div className="space-y-3">
        {programs.map((p: any) => {
          const clientCount = p.client_ids_parsed?.length || 0;
          const pct = p.target_pct !== 0 ? Math.min(100, Math.max(0, (p.progress_pct / p.target_pct) * 100)) : 0;
          return (
            <div key={p.id} className="bg-card border border-border rounded-xl p-5">
              <div className="flex items-center justify-between mb-3 flex-wrap gap-2">
                <div>
                  <div className="text-sm font-bold text-foreground">{p.name}</div>
                  <div className="text-[10px] text-muted-foreground">{clientCount} {tr('clients')} · {p.instrument_type} · {p.trades_per_day} {tr('trades/day')} · {p.period}</div>
                </div>
                <div className="flex items-center gap-2">
                  <span className={`text-[10px] px-2.5 py-1 rounded-lg font-bold ${p.status === 'ACTIVE' ? 'bg-green-500/10 text-green-400' : p.status === 'COMPLETED' ? 'bg-orange-500/10 text-orange-400' : 'bg-red-500/10 text-red-400'}`}>{p.status}</span>
                  {p.status === 'ACTIVE' && <button onClick={() => toggle(p.id, 'PAUSED')} className="text-[10px] px-2.5 py-1 rounded-lg bg-amber-500/10 text-amber-400 font-semibold hover:bg-amber-500/20">{tr('Pause')}</button>}
                  {p.status === 'PAUSED' && <button onClick={() => toggle(p.id, 'ACTIVE')} className="text-[10px] px-2.5 py-1 rounded-lg bg-green-500/10 text-green-400 font-semibold hover:bg-green-500/20">{tr('Resume')}</button>}
                  {(p.status === 'ACTIVE' || p.status === 'PAUSED') && (
                    <button onClick={() => { if (confirm(tr('Stop this program for good? It cannot be resumed.'))) toggle(p.id, 'CANCELLED'); }} className="text-[10px] px-2.5 py-1 rounded-lg bg-red-500/10 text-red-400 font-semibold hover:bg-red-500/20">{tr('Stop')}</button>
                  )}
                </div>
              </div>
              <div className="grid grid-cols-4 gap-3 text-center mb-3">
                <div className="bg-secondary/20 rounded-lg py-2"><div className="text-sm font-bold text-foreground">{p.target_pct}%</div><div className="text-[9px] text-muted-foreground">{tr('Target')}</div></div>
                <div className="bg-secondary/20 rounded-lg py-2"><div className={`text-sm font-bold ${p.progress_pct >= 0 ? 'text-green-400' : 'text-red-400'}`}>{p.progress_pct?.toFixed(1)}%</div><div className="text-[9px] text-muted-foreground">{tr('Progress')}</div></div>
                <div className="bg-secondary/20 rounded-lg py-2"><div className="text-sm font-bold text-foreground">{p.total_trades}</div><div className="text-[9px] text-muted-foreground">{tr('Trades')}</div></div>
                <div className="bg-secondary/20 rounded-lg py-2"><div className="text-sm font-bold text-foreground">{p.days_remaining}d</div><div className="text-[9px] text-muted-foreground">{tr('Remaining')}</div></div>
              </div>
              <div className="h-2 bg-secondary/30 rounded-full overflow-hidden">
                <div className="h-full bg-primary rounded-full transition-all" style={{ width: `${Math.max(2, pct)}%` }} />
              </div>
              <div className="text-[10px] text-muted-foreground mt-1">{pct.toFixed(0)}% {tr('of target')} · {tr('Invest')} {p.invest_pct}% / {tr('trade')}</div>
            </div>
          );
        })}
        {programs.length === 0 && !showForm && (
          <div className="text-center py-12 text-muted-foreground text-sm">{tr('No programs yet. Create one to auto-trade for your clients.')}</div>
        )}
        {programs.some((p: any) => p.status === 'ACTIVE') && (
          <button onClick={runBatch} className="text-xs font-semibold px-4 py-2.5 rounded-lg bg-primary/10 text-primary border border-primary/20 hover:bg-primary/20 transition-all">
            {tr('Run today\u2019s batch now')}
          </button>
        )}
      </div>
    </div>
  );
}
