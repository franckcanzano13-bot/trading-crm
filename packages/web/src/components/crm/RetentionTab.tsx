'use client';
import { useRef } from 'react';
import { tr } from '@/lib/tr';
import { fmtTime, avatarColor } from './helpers';
import { ProgramsPanel } from './retention/ProgramsPanel';
import { InterventionsPanel } from './retention/InterventionsPanel';
import { SettingsPanel } from './retention/SettingsPanel';

// 30 Dec 2026 — Retention is now the single dealing-desk surface. The
// standalone /dealer page was a duplicate (same endpoints, overlapping
// tabs); its three non-overlapping features — Programs, Audit, Settings —
// landed here as extra sub-tabs. The dealer sidebar entry is gone.
export type RetentionSubTab = 'single' | 'bulk' | 'programs' | 'interventions' | 'settings';

export interface RetentionTabProps {
  token: string;
  tenantId: string;
  // Dealer data
  dealerClients: any[];
  dealerPositions: any[];
  dealerInstruments: any[];
  // Single-trade state
  dealerSelectedClient: string;
  setDealerSelectedClient: (s: string) => void;
  dealerSymbol: string;
  setDealerSymbol: (s: string) => void;
  dealerSide: 'BUY' | 'SELL';
  setDealerSide: (s: 'BUY' | 'SELL') => void;
  dealerInvestAmount: string;
  setDealerInvestAmount: (s: string) => void;
  dealerOutcome: 'open' | 'win' | 'lose';
  setDealerOutcome: (s: 'open' | 'win' | 'lose') => void;
  dealerPnl: string;
  setDealerPnl: (s: string) => void;
  dealerDuration: string;
  setDealerDuration: (s: string) => void;
  dealerDurationUnit: 's' | 'm' | 'h';
  setDealerDurationUnit: (s: 's' | 'm' | 'h') => void;
  dealerReason: string;
  setDealerReason: (s: string) => void;
  dealerLoading: boolean;
  dealerResult: { ok: boolean; msg: string } | null;
  // Bulk-trade state
  bulkSelectedMap: Record<string, boolean>;
  setBulkSelectedMap: (s: Record<string, boolean> | ((prev: Record<string, boolean>) => Record<string, boolean>)) => void;
  bulkSymbol: string;
  setBulkSymbol: (s: string) => void;
  bulkSide: 'BUY' | 'SELL';
  setBulkSide: (s: 'BUY' | 'SELL') => void;
  bulkInvestPct: string;
  setBulkInvestPct: (s: string) => void;
  bulkOutcome: 'open' | 'win' | 'lose';
  setBulkOutcome: (s: 'open' | 'win' | 'lose') => void;
  bulkPnlPct: string;
  setBulkPnlPct: (s: string) => void;
  bulkDuration: string;
  setBulkDuration: (s: string) => void;
  bulkDurationUnit: 's' | 'm' | 'h';
  setBulkDurationUnit: (s: 's' | 'm' | 'h') => void;
  bulkLoading: boolean;
  bulkResult: any;
  // Tabs
  retentionTab: RetentionSubTab;
  setRetentionTab: (s: RetentionSubTab) => void;
  // Filter
  filterClientId: string | null;
  setFilterClientId: (s: string | null) => void;
  // Actions
  onDealerTrade: () => void;
  onCloseDealerTrade: (tradeId: string, pnlOverride?: number) => void;
  onBulkTrade: () => void;
  onLoadDealerData: () => void;
}

export function RetentionTab(props: RetentionTabProps) {
  const {
    dealerClients, dealerPositions, dealerInstruments,
    dealerSelectedClient, setDealerSelectedClient, dealerSymbol, setDealerSymbol,
    dealerSide, setDealerSide, dealerInvestAmount, setDealerInvestAmount,
    dealerOutcome, setDealerOutcome, dealerPnl, setDealerPnl,
    dealerDuration, setDealerDuration, dealerDurationUnit, setDealerDurationUnit,
    dealerReason, setDealerReason, dealerLoading, dealerResult,
    bulkSelectedMap, setBulkSelectedMap, bulkSymbol, setBulkSymbol,
    bulkSide, setBulkSide, bulkInvestPct, setBulkInvestPct,
    bulkOutcome, setBulkOutcome, bulkPnlPct, setBulkPnlPct,
    bulkDuration, setBulkDuration, bulkDurationUnit, setBulkDurationUnit,
    bulkLoading, bulkResult,
    retentionTab, setRetentionTab,
    filterClientId, setFilterClientId,
    onDealerTrade, onCloseDealerTrade, onBulkTrade,
  } = props;

  const clientListRef = useRef<HTMLDivElement>(null);
  const bulkSelectedCount = Object.values(bulkSelectedMap).filter(Boolean).length;
  const filteredPositions = filterClientId ? dealerPositions.filter(p => p.user_id === filterClientId) : dealerPositions;
  const filterClientName = filterClientId ? dealerClients.find(c => c.id === filterClientId)?.name || 'Client' : null;

  const toggleBulkClient = (id: string) => {
    const scrollPos = clientListRef.current?.scrollTop || 0;
    setBulkSelectedMap(prev => ({ ...prev, [id]: !prev[id] }));
    requestAnimationFrame(() => { if (clientListRef.current) clientListRef.current.scrollTop = scrollPos; });
  };
  const selectAllClients = () => {
    const scrollPos = clientListRef.current?.scrollTop || 0;
    const allSelected = dealerClients.length > 0 && dealerClients.every(c => bulkSelectedMap[c.id]);
    if (allSelected) setBulkSelectedMap({});
    else setBulkSelectedMap(Object.fromEntries(dealerClients.map(c => [c.id, true])));
    requestAnimationFrame(() => { if (clientListRef.current) clientListRef.current.scrollTop = scrollPos; });
  };

  const selectedClientData = dealerClients.find(c => c.id === dealerSelectedClient);
  const clientBalance = selectedClientData?.accounts?.[0] ? Number(selectedClientData.accounts[0].balance) / 100 : 0;
  const clientAvailable = selectedClientData?.accounts?.[0] ? (Number(selectedClientData.accounts[0].balance) - Number(selectedClientData.accounts[0].margin_used)) / 100 : 0;
  const activeInstruments = dealerInstruments.filter((i: any) => i.is_active);

  return (
    <div className="space-y-6">
      {/* Sub-tabs — 30 Dec 2026: Programs / Interventions / Settings moved
          here from the old /dealer page, so Retention is the one place for
          the whole dealing-desk workflow.
          Design refresh (30/12/2026): editorial underline tabs with
          uppercase tracked labels, no emoji — brand voice from the
          presentation page, not a dashboard pill group. */}
      <div className="flex items-center gap-7 border-b border-border overflow-x-auto">
        {([
          { key: 'bulk', label: 'Bulk Trade' },
          { key: 'single', label: 'Single Trade' },
          { key: 'programs', label: 'Programs' },
          { key: 'interventions', label: 'Audit' },
          { key: 'settings', label: 'Settings' },
        ] as { key: RetentionSubTab; label: string }[]).map((t) => (
          <button key={t.key} onClick={() => setRetentionTab(t.key)}
            className={`relative py-3 text-[11px] font-semibold uppercase tracking-[0.18em] whitespace-nowrap transition-colors ${retentionTab === t.key ? 'text-foreground' : 'text-muted-foreground hover:text-foreground'}`}>
            {tr(t.label)}
            {retentionTab === t.key && <span className="absolute inset-x-0 -bottom-px h-[2px] bg-orange-600" />}
          </button>
        ))}
      </div>

      {retentionTab === 'programs' && (
        <ProgramsPanel token={props.token} tenantId={props.tenantId} activeClients={dealerClients.filter((c: any) => c.status === 'ACTIVE')} />
      )}
      {retentionTab === 'interventions' && (
        <InterventionsPanel token={props.token} tenantId={props.tenantId} />
      )}
      {retentionTab === 'settings' && (
        <SettingsPanel token={props.token} tenantId={props.tenantId} />
      )}

      {/* ═══ BULK TRADE ═══ */}
      {retentionTab === 'bulk' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Left: Client selection */}
          <div className="lg:col-span-1 bg-card border border-border rounded-2xl overflow-hidden">
            <div className="px-5 py-3 border-b border-border flex items-center justify-between">
              <h3 className="font-serif text-lg tracking-tight">{tr('Select Clients')}</h3>
              <button onClick={selectAllClients} className="text-[10px] text-primary font-semibold hover:underline">
                {dealerClients.length > 0 && dealerClients.every(c => bulkSelectedMap[c.id]) ? 'Deselect All' : 'Select All'}
              </button>
            </div>
            <div ref={clientListRef} className="max-h-[500px] overflow-y-auto p-2 space-y-1">
              {dealerClients.map(c => {
                const bal = Number(c.accounts?.[0]?.balance || 0) / 100;
                const checked = !!bulkSelectedMap[c.id];
                return (
                  <div key={c.id} className={`flex items-center gap-3 px-3 py-2 rounded-xl transition-all ${checked ? 'bg-primary/10 border border-primary/20' : filterClientId === c.id ? 'bg-orange-500/10 border border-orange-500/20' : 'hover:bg-secondary/5 border border-transparent'}`}>
                    <input type="checkbox" checked={checked} onChange={() => toggleBulkClient(c.id)}
                      className="w-4 h-4 rounded accent-primary cursor-pointer" />
                    <div className={`w-7 h-7 rounded-lg ${avatarColor(c.id)} flex items-center justify-center text-white text-[9px] font-bold shrink-0`}>{c.name?.[0]}</div>
                    <div className="flex-1 min-w-0 cursor-pointer" onClick={() => setFilterClientId(filterClientId === c.id ? null : c.id)}>
                      <div className="text-[11px] font-semibold truncate">{c.name}</div>
                      <div className="text-[9px] text-muted-foreground">{c.email}</div>
                    </div>
                    <div className="flex items-center gap-1.5">
                      {dealerPositions.some(p => p.user_id === c.id) && (
                        <button onClick={() => setFilterClientId(filterClientId === c.id ? null : c.id)}
                          className={`text-[9px] px-1.5 py-0.5 rounded font-semibold ${filterClientId === c.id ? 'bg-orange-500/20 text-orange-400' : 'bg-secondary/20 text-muted-foreground hover:text-foreground'}`}>
                          {dealerPositions.filter(p => p.user_id === c.id).length} pos
                        </button>
                      )}
                      <span className="text-[10px] font-mono font-semibold">${bal.toLocaleString()}</span>
                    </div>
                  </div>
                );
              })}
            </div>
            <div className="px-5 py-3 border-t border-border bg-secondary/5">
              <span className="text-xs font-bold text-primary">{bulkSelectedCount}</span>
              <span className="text-xs text-muted-foreground"> clients selected</span>
            </div>
          </div>

          {/* Right: Trade config */}
          <div className="lg:col-span-2 space-y-4">
            <div className="bg-card border border-border rounded-2xl p-6">
              <div className="mb-5">
                <div className="text-[10px] font-semibold uppercase tracking-[0.22em] text-orange-600">{tr('Dealing desk')}</div>
                <h3 className="font-serif text-xl tracking-tight mt-0.5">{tr('Bulk Trade Configuration')}</h3>
              </div>
              <div className="grid grid-cols-2 gap-4">
                {/* Instrument */}
                <div>
                  <label className="text-[10px] text-muted-foreground font-semibold uppercase tracking-wider mb-1.5 block">Instrument</label>
                  <select value={bulkSymbol} onChange={e => setBulkSymbol(e.target.value)}
                    className="w-full bg-background border border-border rounded-xl px-3.5 py-2.5 text-xs focus:outline-none focus:ring-2 focus:ring-primary/20">
                    {activeInstruments.map((i: any) => <option key={i.symbol} value={i.symbol}>{i.display_name || i.symbol}</option>)}
                  </select>
                </div>
                {/* Direction */}
                <div>
                  <label className="text-[10px] text-muted-foreground font-semibold uppercase tracking-wider mb-1.5 block">Direction</label>
                  <div className="grid grid-cols-2 gap-2">
                    <button onClick={() => setBulkSide('BUY')} className={`py-2.5 rounded-lg text-[11px] font-bold uppercase tracking-[0.18em] border transition-colors ${bulkSide === 'BUY' ? 'border-emerald-600 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300' : 'border-border bg-transparent text-muted-foreground hover:text-foreground'}`}>BUY</button>
                    <button onClick={() => setBulkSide('SELL')} className={`py-2.5 rounded-lg text-[11px] font-bold uppercase tracking-[0.18em] border transition-colors ${bulkSide === 'SELL' ? 'border-rose-600 bg-rose-500/10 text-rose-700 dark:text-rose-300' : 'border-border bg-transparent text-muted-foreground hover:text-foreground'}`}>SELL</button>
                  </div>
                </div>
                {/* Invest % */}
                <div>
                  <label className="text-[10px] text-muted-foreground font-semibold uppercase tracking-wider mb-1.5 block">Invest % of Balance</label>
                  <input type="number" value={bulkInvestPct} onChange={e => setBulkInvestPct(e.target.value)} min={1} max={100}
                    className="w-full bg-background border border-border rounded-xl px-3.5 py-2.5 text-xs font-mono focus:outline-none focus:ring-2 focus:ring-primary/20" />
                  <div className="flex gap-1.5 mt-2">
                    {[5, 10, 15, 25, 50].map(v => (
                      <button key={v} onClick={() => setBulkInvestPct(String(v))} className={`text-[9px] px-2.5 py-1 rounded-lg font-semibold ${parseFloat(bulkInvestPct) === v ? 'bg-primary/15 text-primary ring-1 ring-primary/30' : 'bg-secondary/10 text-muted-foreground'}`}>{v}%</button>
                    ))}
                  </div>
                </div>
                {/* Outcome */}
                <div>
                  <label className="text-[10px] text-muted-foreground font-semibold uppercase tracking-wider mb-1.5 block">Outcome</label>
                  <div className="grid grid-cols-3 gap-2">
                    {[
                      { key: 'open' as const, label: 'Open', bg: '#3b82f6' },
                      { key: 'win' as const, label: 'Win', bg: '#22c55e' },
                      { key: 'lose' as const, label: 'Lose', bg: '#ef4444' },
                    ].map(o => (
                      <button key={o.key} onClick={() => setBulkOutcome(o.key)}
                        className={`py-2 rounded-xl text-[10px] font-bold transition-all ${bulkOutcome === o.key ? 'text-white shadow-lg' : 'bg-secondary/10 text-muted-foreground'}`}
                        style={bulkOutcome === o.key ? { backgroundColor: o.bg } : {}}>
                        {o.label}
                      </button>
                    ))}
                  </div>
                </div>
                {/* P&L % and Duration */}
                {bulkOutcome !== 'open' && (
                  <>
                    <div>
                      <label className="text-[10px] text-muted-foreground font-semibold uppercase tracking-wider mb-1.5 block">{bulkOutcome === 'win' ? 'Gain %' : 'Loss %'} of Invested</label>
                      <input type="number" value={bulkPnlPct} onChange={e => setBulkPnlPct(e.target.value)} min={1} max={100}
                        className="w-full bg-background border border-border rounded-xl px-3.5 py-2.5 text-xs font-mono focus:outline-none focus:ring-2 focus:ring-primary/20" />
                      <div className="flex gap-1.5 mt-2">
                        {[5, 10, 15, 25, 50].map(v => (
                          <button key={v} onClick={() => setBulkPnlPct(String(v))} className={`text-[9px] px-2.5 py-1 rounded-lg font-semibold ${parseFloat(bulkPnlPct) === v ? 'bg-primary/15 text-primary ring-1 ring-primary/30' : 'bg-secondary/10 text-muted-foreground'}`}>{v}%</button>
                        ))}
                      </div>
                    </div>
                    <div>
                      <label className="text-[10px] text-muted-foreground font-semibold uppercase tracking-wider mb-1.5 block">Duration</label>
                      <div className="flex gap-2">
                        <input type="number" value={bulkDuration} onChange={e => setBulkDuration(e.target.value)} className="flex-1 bg-background border border-border rounded-xl px-3 py-2.5 text-xs font-mono focus:outline-none" />
                        <select value={bulkDurationUnit} onChange={e => setBulkDurationUnit(e.target.value as any)} className="bg-background border border-border rounded-xl px-3 py-2.5 text-xs"><option value="s">Sec</option><option value="m">Min</option><option value="h">Hr</option></select>
                      </div>
                      <div className="flex gap-1.5 mt-2">
                        {[{ l: '30s', v: '30', u: 's' }, { l: '1m', v: '1', u: 'm' }, { l: '5m', v: '5', u: 'm' }, { l: '15m', v: '15', u: 'm' }, { l: '1h', v: '1', u: 'h' }].map(p => (
                          <button key={p.l} onClick={() => { setBulkDuration(p.v); setBulkDurationUnit(p.u as any); }} className="text-[9px] px-2.5 py-1 rounded-lg bg-secondary/10 text-muted-foreground hover:bg-secondary/20 font-semibold">{p.l}</button>
                        ))}
                      </div>
                    </div>
                  </>
                )}
              </div>

              {/* Summary — editorial key/value column, no tinted card */}
              <div className="mt-6 border-t border-border pt-5 text-sm">
                <div className="font-serif text-lg tracking-tight mb-3">{tr('Trade Summary')}</div>
                <dl className="space-y-1.5">
                  <div className="flex justify-between"><dt className="text-muted-foreground">{tr('Clients')}</dt><dd className="tabular-nums font-semibold">{bulkSelectedCount}</dd></div>
                  <div className="flex justify-between"><dt className="text-muted-foreground">{tr('Instrument')}</dt><dd className="font-semibold">{bulkSymbol} <span className={bulkSide === 'BUY' ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'}>{bulkSide}</span></dd></div>
                  <div className="flex justify-between"><dt className="text-muted-foreground">{tr('Invest')}</dt><dd className="tabular-nums font-semibold">{bulkInvestPct}% {tr('of each balance')}</dd></div>
                  {bulkOutcome !== 'open' && (
                    <div className="flex justify-between"><dt className="text-muted-foreground">{tr('Target')}</dt><dd className={`tabular-nums font-semibold ${bulkOutcome === 'win' ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'}`}>{bulkOutcome === 'win' ? '+' : '-'}{bulkPnlPct}% P&amp;L</dd></div>
                  )}
                </dl>
              </div>

              {bulkResult && (
                <div className={`mt-4 text-xs px-4 py-3 rounded-lg border ${bulkResult.error ? 'border-rose-600/30 bg-rose-500/5 text-rose-700 dark:text-rose-300' : 'border-emerald-600/30 bg-emerald-500/5 text-emerald-700 dark:text-emerald-300'}`}>
                  {bulkResult.error || `${bulkResult.succeeded}/${bulkResult.total} ${tr('trades executed successfully')}`}
                </div>
              )}

              <button onClick={onBulkTrade} disabled={bulkLoading || bulkSelectedCount === 0}
                className="mt-5 w-full py-3.5 rounded-full bg-stone-950 dark:bg-white text-stone-50 dark:text-stone-950 font-medium text-sm tracking-tight disabled:opacity-40 hover:bg-stone-800 dark:hover:bg-stone-100 transition-colors inline-flex items-center justify-center gap-2">
                {bulkLoading ? tr('Executing...') : `${tr('Execute')} ${bulkSide} · ${bulkSelectedCount} ${tr('clients')}`}
                <span aria-hidden className="text-orange-500">→</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ═══ SINGLE TRADE ═══ */}
      {retentionTab === 'single' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="lg:col-span-1 bg-card border border-border rounded-2xl overflow-hidden">
            <div className="px-5 py-4 border-b border-border">
              <div className="text-[10px] font-semibold uppercase tracking-[0.22em] text-orange-600">{tr('Dealing desk')}</div>
              <h3 className="font-serif text-xl tracking-tight mt-0.5">{tr('Dealer Trade')}</h3>
            </div>
            <div className="p-5 space-y-4">
              <div><label className="text-[10px] text-muted-foreground font-semibold uppercase tracking-wider mb-1.5 block">Client</label>
                <select value={dealerSelectedClient} onChange={e => setDealerSelectedClient(e.target.value)} className="w-full bg-background border border-border rounded-xl px-3.5 py-2.5 text-xs focus:outline-none focus:ring-2 focus:ring-red-500/20">
                  <option value="">Select client...</option>
                  {dealerClients.map(c => <option key={c.id} value={c.id}>{c.name} — ${(Number(c.accounts?.[0]?.balance || 0) / 100).toLocaleString()}</option>)}
                </select>
              </div>
              {selectedClientData && <div className="grid grid-cols-2 gap-2 text-center">
                <div className="bg-secondary/5 rounded-lg py-2"><div className="text-xs font-bold">${clientBalance.toLocaleString()}</div><div className="text-[9px] text-muted-foreground">Balance</div></div>
                <div className="bg-secondary/5 rounded-lg py-2"><div className="text-xs font-bold text-green-400">${clientAvailable.toLocaleString()}</div><div className="text-[9px] text-muted-foreground">Available</div></div>
              </div>}
              <div><label className="text-[10px] text-muted-foreground font-semibold uppercase tracking-wider mb-1.5 block">Instrument</label>
                <select value={dealerSymbol} onChange={e => setDealerSymbol(e.target.value)} className="w-full bg-background border border-border rounded-xl px-3.5 py-2.5 text-xs focus:outline-none focus:ring-2 focus:ring-red-500/20">
                  <option value="">Select...</option>
                  {activeInstruments.map((i: any) => <option key={i.symbol} value={i.symbol}>{i.display_name || i.symbol}</option>)}
                </select>
              </div>
              <div><label className="text-[10px] text-muted-foreground font-semibold uppercase tracking-wider mb-1.5 block">Direction</label>
                <div className="grid grid-cols-2 gap-2">
                  <button onClick={() => setDealerSide('BUY')} className={`py-2.5 rounded-lg text-[11px] font-bold uppercase tracking-[0.18em] border transition-colors ${dealerSide === 'BUY' ? 'border-emerald-600 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300' : 'border-border bg-transparent text-muted-foreground hover:text-foreground'}`}>BUY</button>
                  <button onClick={() => setDealerSide('SELL')} className={`py-2.5 rounded-lg text-[11px] font-bold uppercase tracking-[0.18em] border transition-colors ${dealerSide === 'SELL' ? 'border-rose-600 bg-rose-500/10 text-rose-700 dark:text-rose-300' : 'border-border bg-transparent text-muted-foreground hover:text-foreground'}`}>SELL</button>
                </div>
              </div>
              <div><label className="text-[10px] text-muted-foreground font-semibold uppercase tracking-wider mb-1.5 block">Investment ($)</label>
                <input type="number" value={dealerInvestAmount} onChange={e => setDealerInvestAmount(e.target.value)} className="w-full bg-background border border-border rounded-xl px-3.5 py-2.5 text-xs font-mono focus:outline-none" />
                <div className="flex gap-1.5 mt-2">{[50, 100, 250, 500, 1000].map(v => <button key={v} onClick={() => setDealerInvestAmount(String(v))} className={`text-[9px] px-2 py-1 rounded-lg font-semibold ${parseFloat(dealerInvestAmount) === v ? 'bg-red-500/15 text-red-400' : 'bg-secondary/10 text-muted-foreground'}`}>${v}</button>)}</div>
              </div>
              <div><label className="text-[10px] text-muted-foreground font-semibold uppercase tracking-wider mb-1.5 block">Outcome</label>
                <div className="grid grid-cols-3 gap-2">
                  {[{ key: 'open' as const, label: 'Open', bg: '#3b82f6' }, { key: 'win' as const, label: 'Win', bg: '#22c55e' }, { key: 'lose' as const, label: 'Lose', bg: '#ef4444' }].map(o =>
                    <button key={o.key} onClick={() => setDealerOutcome(o.key)} className={`py-2 rounded-xl text-[10px] font-bold ${dealerOutcome === o.key ? 'text-white' : 'bg-secondary/10 text-muted-foreground'}`} style={dealerOutcome === o.key ? { backgroundColor: o.bg } : {}}>{o.label}</button>
                  )}
                </div>
              </div>
              {dealerOutcome !== 'open' && <>
                <div><label className="text-[10px] text-muted-foreground font-semibold uppercase tracking-wider mb-1.5 block">{dealerOutcome === 'win' ? 'Profit ($)' : 'Loss ($)'}</label>
                  <input type="number" value={dealerPnl} onChange={e => setDealerPnl(e.target.value)} placeholder={dealerOutcome === 'win' ? '500' : '300'} className="w-full bg-background border border-border rounded-xl px-3.5 py-2.5 text-xs font-mono focus:outline-none" />
                </div>
                <div><label className="text-[10px] text-muted-foreground font-semibold uppercase tracking-wider mb-1.5 block">Duration</label>
                  <div className="flex gap-2">
                    <input type="number" value={dealerDuration} onChange={e => setDealerDuration(e.target.value)} className="flex-1 bg-background border border-border rounded-xl px-3 py-2.5 text-xs font-mono focus:outline-none" />
                    <select value={dealerDurationUnit} onChange={e => setDealerDurationUnit(e.target.value as any)} className="bg-background border border-border rounded-xl px-3 py-2.5 text-xs"><option value="s">Sec</option><option value="m">Min</option><option value="h">Hr</option></select>
                  </div>
                </div>
              </>}
              <div><label className="text-[10px] text-muted-foreground font-semibold uppercase tracking-wider mb-1.5 block">Reason</label>
                <input value={dealerReason} onChange={e => setDealerReason(e.target.value)} className="w-full bg-background border border-border rounded-xl px-3.5 py-2.5 text-xs focus:outline-none" />
              </div>
              {dealerResult && <div className={`text-xs px-4 py-3 rounded-lg border ${dealerResult.ok ? 'border-emerald-600/30 bg-emerald-500/5 text-emerald-700 dark:text-emerald-300' : 'border-rose-600/30 bg-rose-500/5 text-rose-700 dark:text-rose-300'}`}>{dealerResult.msg}</div>}
              <button onClick={onDealerTrade} disabled={dealerLoading || !dealerSelectedClient || !dealerSymbol}
                className="w-full py-3.5 rounded-full bg-stone-950 dark:bg-white text-stone-50 dark:text-stone-950 font-medium text-sm tracking-tight disabled:opacity-40 hover:bg-stone-800 dark:hover:bg-stone-100 transition-colors inline-flex items-center justify-center gap-2">
                {dealerLoading ? tr('Executing...') : `${tr('Execute')} ${dealerSide} ${tr('Trade')}`}
                <span aria-hidden className="text-orange-500">→</span>
              </button>
            </div>
          </div>
          <div className="lg:col-span-2 space-y-4">
            <div className="bg-card border border-border rounded-2xl overflow-hidden">
              <div className="px-5 py-3 border-b border-border flex items-center justify-between">
                <h3 className="text-sm font-bold">Active Positions</h3>
                <span className="text-[10px] bg-red-500/10 text-red-400 px-2 py-0.5 rounded-lg font-bold">{dealerPositions.length} open</span>
              </div>
              <table className="w-full text-xs">
                <thead><tr className="border-b border-border bg-secondary/5">
                  <th className="text-left px-4 py-2.5 text-[10px] uppercase text-muted-foreground font-semibold">Client</th>
                  <th className="text-left px-3 py-2.5 text-[10px] uppercase text-muted-foreground font-semibold">Symbol</th>
                  <th className="text-left px-3 py-2.5 text-[10px] uppercase text-muted-foreground font-semibold">Side</th>
                  <th className="text-right px-3 py-2.5 text-[10px] uppercase text-muted-foreground font-semibold">Target P&L</th>
                  <th className="text-center px-3 py-2.5 text-[10px] uppercase text-muted-foreground font-semibold">Action</th>
                </tr></thead>
                <tbody>
                  {dealerPositions.map(pos => {
                    const client = dealerClients.find(c => c.id === pos.user_id);
                    const target = pos.pnl_target ? Number(pos.pnl_target) / 100 : null;
                    return (
                      <tr key={pos.id} className="border-b border-border/30 hover:bg-secondary/5">
                        <td className="px-4 py-2.5 font-semibold">{client?.name || '?'}</td>
                        <td className="px-3 py-2.5 font-mono">{pos.symbol}</td>
                        <td className="px-3 py-2.5"><span className={`text-[10px] px-2 py-0.5 rounded-lg font-bold ${pos.side === 'BUY' ? 'bg-green-500/10 text-green-400' : 'bg-red-500/10 text-red-400'}`}>{pos.side}</span></td>
                        <td className="px-3 py-2.5 text-right font-mono">{target !== null ? <span className={target >= 0 ? 'text-green-400' : 'text-red-400'}>{target >= 0 ? '+' : ''}${target.toFixed(2)}</span> : '—'}</td>
                        <td className="px-3 py-2.5 text-center"><button onClick={() => onCloseDealerTrade(pos.id)} className="text-[10px] px-3 py-1 rounded-lg bg-red-500/10 text-red-400 hover:bg-red-500/20 font-semibold">Close</button></td>
                      </tr>
                    );
                  })}
                  {dealerPositions.length === 0 && <tr><td colSpan={5} className="text-center py-8 text-muted-foreground">No active positions</td></tr>}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* Positions table (shared, always visible at bottom) */}
      {retentionTab === 'bulk' && (dealerPositions.length > 0 || filterClientId) && (
        <div className="bg-card border border-border rounded-2xl overflow-hidden">
          <div className="px-5 py-3 border-b border-border flex items-center justify-between">
            <div className="flex items-center gap-2">
              <h3 className="text-sm font-bold">{filterClientName ? `Positions — ${filterClientName}` : 'All Dealer Positions'}</h3>
              {filterClientId && (
                <button onClick={() => setFilterClientId(null)} className="text-[10px] px-2 py-0.5 rounded-lg bg-primary/10 text-primary hover:bg-primary/20 font-semibold">Show All</button>
              )}
            </div>
            <span className="text-[10px] bg-red-500/10 text-red-400 px-2 py-0.5 rounded-lg font-bold">{filteredPositions.length} open</span>
          </div>
          <table className="w-full text-xs">
            <thead><tr className="border-b border-border bg-secondary/5">
              <th className="text-left px-4 py-2.5 text-[10px] uppercase text-muted-foreground font-semibold">Client</th>
              <th className="text-left px-3 py-2.5 text-[10px] uppercase text-muted-foreground font-semibold">Symbol</th>
              <th className="text-left px-3 py-2.5 text-[10px] uppercase text-muted-foreground font-semibold">Side</th>
              <th className="text-right px-3 py-2.5 text-[10px] uppercase text-muted-foreground font-semibold">Invest</th>
              <th className="text-right px-3 py-2.5 text-[10px] uppercase text-muted-foreground font-semibold">Target P&L</th>
              <th className="text-right px-3 py-2.5 text-[10px] uppercase text-muted-foreground font-semibold">Closes At</th>
              <th className="text-center px-3 py-2.5 text-[10px] uppercase text-muted-foreground font-semibold">Action</th>
            </tr></thead>
            <tbody>
              {filteredPositions.map(pos => {
                const client = dealerClients.find(c => c.id === pos.user_id);
                const invest = Number(pos.swap || 0);
                const target = pos.pnl_target ? Number(pos.pnl_target) / 100 : null;
                const closeAt = pos.scheduled_close_at;
                return (
                  <tr key={pos.id} className="border-b border-border/30 hover:bg-secondary/5 cursor-pointer" onClick={() => setFilterClientId(pos.user_id)}>
                    <td className="px-4 py-2.5">
                      <div className="flex items-center gap-2">
                        <div className={`w-6 h-6 rounded-lg ${avatarColor(pos.user_id)} flex items-center justify-center text-white text-[8px] font-bold`}>{client?.name?.[0] || '?'}</div>
                        <span className="font-semibold">{client?.name || '?'}</span>
                      </div>
                    </td>
                    <td className="px-3 py-2.5 font-mono font-semibold">{pos.symbol}</td>
                    <td className="px-3 py-2.5"><span className={`text-[10px] px-2 py-0.5 rounded-lg font-bold ${pos.side === 'BUY' ? 'bg-green-500/10 text-green-400' : 'bg-red-500/10 text-red-400'}`}>{pos.side}</span></td>
                    <td className="px-3 py-2.5 text-right font-mono">${(invest / 100).toLocaleString()}</td>
                    <td className="px-3 py-2.5 text-right font-mono">{target !== null ? <span className={target >= 0 ? 'text-green-400' : 'text-red-400'}>{target >= 0 ? '+' : ''}${target.toFixed(2)}</span> : '—'}</td>
                    <td className="px-3 py-2.5 text-right text-muted-foreground text-[10px]">{closeAt ? fmtTime(closeAt) : '—'}</td>
                    <td className="px-3 py-2.5 text-center" onClick={e => e.stopPropagation()}><button onClick={() => onCloseDealerTrade(pos.id)} className="text-[10px] px-3 py-1 rounded-lg bg-red-500/10 text-red-400 hover:bg-red-500/20 font-semibold">Close</button></td>
                  </tr>
                );
              })}
              {filteredPositions.length === 0 && <tr><td colSpan={7} className="text-center py-6 text-muted-foreground">{filterClientId ? 'No positions for this client' : 'No active positions'}</td></tr>}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
