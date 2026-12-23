'use client';
import { useState, useEffect, useMemo } from 'react';
import { useResolvedTenant } from '@/hooks/use-resolved-tenant';
import { useConsoleSession } from '@/hooks/use-console-session';
import { formatCurrency, formatTimeAgo } from '@/lib/utils';
import { tr } from '@/lib/tr';
import { useClientLanguage, LanguageSwitch } from '@/stores/language-store';

const API = process.env.NEXT_PUBLIC_API_URL || '';

type TabKey = 'desk' | 'create' | 'positions' | 'programs' | 'interventions' | 'settings';

async function dealerFetch(path: string, token: string, tenantId: string, opts: RequestInit = {}) {
  const res = await fetch(`${API}${path}`, {
    ...opts,
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
      'X-Tenant-ID': tenantId,
      ...(opts.headers as Record<string, string>),
    },
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || 'Request failed');
  return data.data;
}

export default function DealerPage() {
  useClientLanguage(); // EN / FR toggle, applied to tr() for this render
  const [token, setToken] = useState('');
  const [isLoggedIn, setIsLoggedIn] = useState(false);
  const { tenantId, setTenantId, tenant: resolvedTenant } = useResolvedTenant(); // Phase 1.4
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loginError, setLoginError] = useState('');
  // A page refresh keeps the staff session (until the token expires).
  const session = useConsoleSession('dealer', (s) => {
    setToken(s.token);
    if (s.tenantId) setTenantId(s.tenantId);
    setIsLoggedIn(true);
  });

  // Load saved tenant_id from localStorage on mount
  useEffect(() => {
    const saved = localStorage.getItem('dealer_tenant_id');
    if (saved) setTenantId(saved);
  }, []);

  const [tab, setTab] = useState<TabKey>('desk');
  const [clients, setClients] = useState<any[]>([]);
  const [positions, setPositions] = useState<any[]>([]);
  const [interventions, setInterventions] = useState<any[]>([]);
  const [instruments, setInstruments] = useState<any[]>([]);
  const [settings, setSettings] = useState<any>(null);
  const [programs, setPrograms] = useState<any[]>([]);

  // Create-program (auto-trader) form state
  const [showProgramForm, setShowProgramForm] = useState(false);
  const [progName, setProgName] = useState('');
  const [progType, setProgType] = useState<'CRYPTO' | 'FOREX' | 'COMMODITIES' | 'ALL'>('CRYPTO');
  const [progTarget, setProgTarget] = useState('20');
  const [progInvest, setProgInvest] = useState('10');
  const [progPeriod, setProgPeriod] = useState<'1W' | '2W' | '1M' | '2M' | '3M'>('1M');
  const [progTradesPerDay, setProgTradesPerDay] = useState('3');
  const [progClients, setProgClients] = useState<Record<string, boolean>>({});
  const [progLoading, setProgLoading] = useState(false);
  const [progResult, setProgResult] = useState<{ ok: boolean; msg: string } | null>(null);

  // Create trade state
  const [selectedClient, setSelectedClient] = useState('');
  const [selectedSymbol, setSelectedSymbol] = useState('');
  const [tradeSide, setTradeSide] = useState<'BUY' | 'SELL'>('BUY');
  const [tradeVolume, setTradeVolume] = useState('0.1');
  const [tradePrice, setTradePrice] = useState('');
  const [investAmount, setInvestAmount] = useState('');
  const [tradeOutcome, setTradeOutcome] = useState<'open' | 'win' | 'lose'>('open');
  const [tradePnl, setTradePnl] = useState('');
  const [tradeDuration, setTradeDuration] = useState(''); // seconds before auto-close
  const [tradeDurationUnit, setTradeDurationUnit] = useState<'s' | 'm' | 'h'>('m');
  const [tradeReason, setTradeReason] = useState('');
  const [createLoading, setCreateLoading] = useState(false);
  const [createResult, setCreateResult] = useState<{ ok: boolean; msg: string } | null>(null);

  // Close trade state
  const [closingTrade, setClosingTrade] = useState<any>(null);
  const [closePnl, setClosePnl] = useState('');
  const [closeReason, setCloseReason] = useState('');
  const [closeLoading, setCloseLoading] = useState(false);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoginError('');
    if (!tenantId.trim()) { setLoginError(tr('Tenant ID required')); return; }
    try {
      const data = await dealerFetch('/api/v1/admin/login', '', tenantId, {
        method: 'POST',
        body: JSON.stringify({ email, password, tenant_id: tenantId }),
        headers: {},
      });
      setToken(data.token);
      setIsLoggedIn(true);
      localStorage.setItem('dealer_tenant_id', tenantId);
      session.save({ token: data.token, tenantId });
    } catch (err: any) {
      setLoginError(err.message);
    }
  };

  const loadData = () => {
    if (!isLoggedIn) return;
    dealerFetch('/api/v1/dealer/clients', token, tenantId).then(setClients).catch(() => {});
    dealerFetch('/api/v1/dealer/positions', token, tenantId).then(setPositions).catch(() => {});
    dealerFetch('/api/v1/dealer/interventions', token, tenantId).then(setInterventions).catch(() => {});
    dealerFetch('/api/v1/admin/instruments', token, tenantId).then(setInstruments).catch(() => {});
    dealerFetch('/api/v1/dealer/settings', token, tenantId).then(setSettings).catch(() => {});
    dealerFetch('/api/v1/dealer/programs', token, tenantId).then(setPrograms).catch(() => {});
  };

  useEffect(() => { loadData(); }, [isLoggedIn, token]);

  // Auto-refresh the live data so dealer-scheduled closes (and any change to a
  // client's balance / open positions) appear without a manual page refresh.
  // The desk has no WebSocket; a light poll of the things that actually change
  // is enough. Instruments and settings are left to loadData (login only).
  // Paused while the tab is hidden so a backgrounded desk makes no requests.
  useEffect(() => {
    if (!isLoggedIn) return;
    const tick = () => {
      if (typeof document !== 'undefined' && document.hidden) return;
      dealerFetch('/api/v1/dealer/clients', token, tenantId).then(setClients).catch(() => {});
      dealerFetch('/api/v1/dealer/positions', token, tenantId).then(setPositions).catch(() => {});
      dealerFetch('/api/v1/dealer/interventions', token, tenantId).then(setInterventions).catch(() => {});
      dealerFetch('/api/v1/dealer/programs', token, tenantId).then(setPrograms).catch(() => {});
    };
    const id = setInterval(tick, 4000);
    return () => clearInterval(id);
  }, [isLoggedIn, token, tenantId]);

  // ─── Create Trade ───
  const handleCreateTrade = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreateLoading(true);
    setCreateResult(null);
    try {
      const pnlCents = tradeOutcome === 'win'
        ? Math.abs(parseFloat(tradePnl || '0')) * 100
        : tradeOutcome === 'lose'
          ? -Math.abs(parseFloat(tradePnl || '0')) * 100
          : undefined;

      // Calculate close delay in seconds
      let closeAfterSeconds: number | undefined;
      if (pnlCents !== undefined && tradeDuration) {
        const dur = parseFloat(tradeDuration);
        if (dur > 0) {
          closeAfterSeconds = tradeDurationUnit === 'h' ? dur * 3600
            : tradeDurationUnit === 'm' ? dur * 60
            : dur;
        }
      }

      await dealerFetch('/api/v1/dealer/create-trade', token, tenantId, {
        method: 'POST',
        body: JSON.stringify({
          user_id: selectedClient,
          symbol: selectedSymbol,
          side: tradeSide,
          volume: parseFloat(tradeVolume),
          open_price: tradePrice ? parseFloat(tradePrice) : undefined,
          invest_amount: investAmount ? parseFloat(investAmount) * 100 : undefined,
          pnl_target: pnlCents,
          close_after_seconds: closeAfterSeconds,
          reason: tradeReason || 'Dealer intervention',
        }),
      });

      const clientName = clients.find(c => c.id === selectedClient)?.name || tr('Client');
      const investStr = investAmount ? tr(' — Investment: ${amount}', { amount: investAmount }) : '';
      const durationStr = closeAfterSeconds ? tr(' — Closes in {dur}{unit}', { dur: tradeDuration, unit: tradeDurationUnit }) : '';
      const outcome = tradeOutcome === 'win' ? tr('WINNING +${pnl}', { pnl: tradePnl })
        : tradeOutcome === 'lose' ? tr('LOSING -${pnl}', { pnl: tradePnl })
        : tr('OPEN');
      setCreateResult({ ok: true, msg: tr('Trade {side} {vol} lot {symbol} for {client} — {outcome}', { side: tradeSide, vol: tradeVolume, symbol: selectedSymbol, client: clientName, outcome }) + investStr + durationStr });

      // Reset form
      setSelectedClient('');
      setSelectedSymbol('');
      setTradeVolume('0.1');
      setTradePrice('');
      setInvestAmount('');
      setTradePnl('');
      setTradeDuration('');
      setTradeReason('');
      setTradeOutcome('open');
      loadData();
    } catch (err: any) {
      setCreateResult({ ok: false, msg: err.message });
    }
    setCreateLoading(false);
  };

  // ─── Close Trade ───
  const handleCloseTrade = async () => {
    if (!closingTrade) return;
    setCloseLoading(true);
    try {
      const pnlCents = parseFloat(closePnl) * 100;
      await dealerFetch(`/api/v1/dealer/close-trade/${closingTrade.id}`, token, tenantId, {
        method: 'POST',
        body: JSON.stringify({ pnl: pnlCents, reason: closeReason || 'Dealer close' }),
      });
      setClosingTrade(null);
      setClosePnl('');
      setCloseReason('');
      loadData();
    } catch (err: any) {
      alert(err.message);
    }
    setCloseLoading(false);
  };

  // ─── Auto-Trader Programs ───
  const handleCreateProgram = async (e: React.FormEvent) => {
    e.preventDefault();
    const client_ids = Object.keys(progClients).filter(k => progClients[k]);
    if (client_ids.length === 0) { setProgResult({ ok: false, msg: tr('Select at least one client') }); return; }
    setProgLoading(true);
    setProgResult(null);
    try {
      await dealerFetch('/api/v1/dealer/programs', token, tenantId, {
        method: 'POST',
        body: JSON.stringify({
          name: progName || undefined,
          client_ids,
          instrument_type: progType,
          target_pct: parseFloat(progTarget),
          invest_pct: parseFloat(progInvest),
          period: progPeriod,
          trades_per_day: parseInt(progTradesPerDay, 10),
        }),
      });
      setProgResult({ ok: true, msg: tr('Program created') });
      setShowProgramForm(false);
      setProgName('');
      setProgClients({});
      loadData();
    } catch (err: any) {
      setProgResult({ ok: false, msg: err.message });
    }
    setProgLoading(false);
  };

  const handleToggleProgram = async (id: string, status: string) => {
    try {
      await dealerFetch(`/api/v1/dealer/programs/${id}`, token, tenantId, { method: 'PATCH', body: JSON.stringify({ status }) });
      loadData();
    } catch { /* ignore */ }
  };

  const handleRunPrograms = async () => {
    try {
      await dealerFetch('/api/v1/dealer/programs/execute', token, tenantId, { method: 'POST' });
      loadData();
    } catch { /* ignore */ }
  };

  const activeClients = clients.filter(c => c.status === 'ACTIVE');
  const totalExposure = positions.reduce((acc: number, p: any) => acc + (p.volume || 0), 0);

  // ─── LOGIN SCREEN ───
  if (!isLoggedIn) {
    return (
      <div className="min-h-screen flex bg-background">
        <div className="relative hidden overflow-hidden lg:flex lg:w-[480px] xl:w-[540px] bg-stone-950">
          <div className="absolute inset-0 overflow-hidden pointer-events-none">
            <div className="absolute -top-24 -right-24 h-64 w-64 rounded-full bg-red-900/40 blur-3xl" />
            <div className="absolute -bottom-24 -left-24 h-64 w-64 rounded-full bg-red-900/30 blur-3xl" />
          </div>
          <div className="relative z-10 flex w-full flex-col justify-between p-10 text-stone-50">
            <div>
              <div className="flex items-center gap-3">
                <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-red-900/60 ring-1 ring-red-500/40">
                  <span className="text-sm font-black text-red-200">DX</span>
                </div>
                <div>
                  <span className="block font-serif text-xl tracking-tight">{tr('Dealing Desk')}</span>
                  <span className="text-[11px] uppercase tracking-[0.2em] text-stone-400">{tr('Internal console')}</span>
                </div>
              </div>
            </div>
            <div className="space-y-5">
              <h2 className="font-serif text-4xl leading-[1.05] tracking-tight xl:text-5xl">
                {tr('Control your')}
                <br />
                <span className="italic text-red-400">{tr('execution')}</span>.
              </h2>
              <p className="max-w-sm text-sm leading-relaxed text-stone-300">
                {tr('Create trades for clients, decide P&L outcomes, manage positions and interventions.')}
              </p>
            </div>
            <p className="text-[10px] uppercase tracking-[0.25em] text-stone-500">{tr('Dealer desk — confidential')}</p>
          </div>
        </div>

        <div className="flex-1 flex items-center justify-center p-6">
          <div className="w-full max-w-sm">
            <div className="flex justify-end mb-4">
              <LanguageSwitch />
            </div>
            <h1 className="font-serif text-4xl leading-tight tracking-tight text-foreground">{tr('Dealer Login')}</h1>
            <p className="mb-10 mt-2 text-sm text-muted-foreground">{tr('Access the dealing desk')}</p>
            <form onSubmit={handleLogin} className="space-y-4">
              <div>
                <label className="text-xs text-muted-foreground font-medium block mb-1.5">{tr('Tenant ID')}</label>
                <input type="text" value={tenantId} onChange={e => setTenantId(e.target.value)} required
                  placeholder={tr('Broker tenant UUID')}
                  className="w-full bg-card border border-border rounded-lg text-sm px-3.5 py-2.5 text-foreground font-mono focus:outline-none focus:ring-2 focus:ring-red-500/30 transition" />
              </div>
              <div>
                <label className="text-xs text-muted-foreground font-medium block mb-1.5">{tr('Email')}</label>
                <input type="email" value={email} onChange={e => setEmail(e.target.value)} required
                  className="w-full bg-card border border-border rounded-lg text-sm px-3.5 py-2.5 text-foreground focus:outline-none focus:ring-2 focus:ring-red-500/30 transition" />
              </div>
              <div>
                <label className="text-xs text-muted-foreground font-medium block mb-1.5">{tr('Password')}</label>
                <input type="password" value={password} onChange={e => setPassword(e.target.value)} required
                  className="w-full bg-card border border-border rounded-lg text-sm px-3.5 py-2.5 text-foreground focus:outline-none focus:ring-2 focus:ring-red-500/30 transition" />
              </div>
              {loginError && <div className="text-xs text-red-400 bg-red-500/10 border border-red-500/20 rounded-lg px-3.5 py-2.5">{loginError}</div>}
              <button type="submit"
                className="w-full rounded-full bg-red-700 px-6 py-3 text-sm font-semibold text-white transition hover:bg-red-800 active:scale-[0.98]">
                {tr('Access Dealing Desk')}
              </button>
            </form>
          </div>
        </div>
      </div>
    );
  }

  const TABS: { key: TabKey; label: string }[] = [
    { key: 'desk', label: tr('Dealing Desk') },
    { key: 'create', label: tr('Create Trade') },
    { key: 'positions', label: tr('Open Positions') },
    { key: 'programs', label: tr('Auto-Trader') },
    { key: 'interventions', label: tr('Audit Log') },
    { key: 'settings', label: tr('Settings') },
  ];

  return (
    <div className="min-h-screen flex bg-background">
      {/* Sidebar */}
      <div className="w-[220px] flex flex-col shrink-0" style={{ background: 'var(--sidebar-bg, #0d0d0d)', borderRight: '1px solid rgba(255,255,255,0.06)' }}>
        <div className="px-5 py-5 border-b border-white/5">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-red-500 to-red-700 flex items-center justify-center shadow-lg shadow-red-500/20">
              <span className="text-[10px] font-black text-white">DX</span>
            </div>
            <div>
              <span className="text-sm font-bold text-white block leading-tight">{tr('Dealing Desk')}</span>
              <span className="text-[9px] text-red-400/60">B_BOOK_DEALER</span>
            </div>
          </div>
        </div>

        <nav className="flex-1 py-4 px-3 space-y-1">
          {TABS.map(t => (
            <button key={t.key} onClick={() => setTab(t.key)}
              className={`w-full flex items-center gap-2.5 px-3 py-2.5 rounded-lg text-[13px] font-medium transition-all ${
                tab === t.key ? 'bg-red-500/15 text-red-400' : 'text-white/40 hover:text-white/70 hover:bg-white/5'
              }`}>
              {t.label}
            </button>
          ))}
        </nav>

        {/* Stats */}
        <div className="px-4 py-4 border-t border-white/5 space-y-3">
          <div>
            <div className="text-[10px] text-white/30 uppercase tracking-wider">{tr('Active Clients')}</div>
            <div className="text-lg font-bold text-white">{activeClients.length}</div>
          </div>
          <div>
            <div className="text-[10px] text-white/30 uppercase tracking-wider">{tr('Open Positions')}</div>
            <div className="text-lg font-bold text-red-400">{positions.length}</div>
          </div>
          <div>
            <div className="text-[10px] text-white/30 uppercase tracking-wider">{tr('Total Exposure')}</div>
            <div className="text-lg font-bold text-amber-400">{totalExposure.toFixed(2)} lots</div>
          </div>
        </div>

        <div className="px-3 py-3 border-t border-white/5 space-y-2">
          <div className="flex justify-center">
            <LanguageSwitch />
          </div>
          <button onClick={() => { session.clear(); setToken(''); setIsLoggedIn(false); }}
            className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-[11px] text-red-400/70 hover:text-red-400 hover:bg-red-500/10 transition-colors">
            {tr('Sign Out')}
          </button>
        </div>
      </div>

      {/* Main Content */}
      <main className="flex-1 overflow-y-auto">
        <div className="p-8 max-w-6xl">

          {/* ═══ DEALING DESK ═══ */}
          {tab === 'desk' && (
            <div className="space-y-6">
              <div>
                <h1 className="font-serif text-3xl tracking-tight text-foreground">{tr('Dealing Desk')}</h1>
                <p className="text-sm text-muted-foreground mt-1">{tr('Overview of positions and clients')}</p>
              </div>

              {/* Quick stats */}
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                <DealerStat label={tr('Active Clients')} value={String(activeClients.length)} color="blue" />
                <DealerStat label={tr('Open Positions')} value={String(positions.length)} color="red" />
                <DealerStat label={tr('Interventions')} value={String(interventions.length)} color="amber" />
                <DealerStat label={tr('Total Exposure')} value={`${totalExposure.toFixed(2)} lots`} color="purple" />
              </div>

              {/* Clients with balances */}
              <div className="bg-card rounded-xl border border-border overflow-hidden">
                <div className="px-5 py-3 border-b border-border bg-secondary/20">
                  <h3 className="text-sm font-semibold text-foreground">{tr('Clients')}</h3>
                </div>
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-border bg-secondary/10">
                      <th className="text-left px-4 py-2.5 text-xs font-semibold text-muted-foreground uppercase">{tr('Name')}</th>
                      <th className="text-left px-4 py-2.5 text-xs font-semibold text-muted-foreground uppercase">{tr('Email')}</th>
                      <th className="text-right px-4 py-2.5 text-xs font-semibold text-muted-foreground uppercase">{tr('Balance')}</th>
                      <th className="text-left px-4 py-2.5 text-xs font-semibold text-muted-foreground uppercase">{tr('Status')}</th>
                      <th className="text-right px-4 py-2.5 text-xs font-semibold text-muted-foreground uppercase">{tr('Action')}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {clients.map((c: any) => {
                      const bal = c.accounts?.[0]?.balance ?? 0;
                      return (
                        <tr key={c.id} className="border-b border-border/30 hover:bg-secondary/10 transition-colors">
                          <td className="px-4 py-2.5 font-medium">{c.name}</td>
                          <td className="px-4 py-2.5 text-muted-foreground text-xs">{c.email}</td>
                          <td className="px-4 py-2.5 text-right font-mono text-xs">{formatCurrency(bal)}</td>
                          <td className="px-4 py-2.5">
                            <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                              c.status === 'ACTIVE' ? 'bg-green-500/10 text-green-500' : 'bg-red-500/10 text-red-500'
                            }`}>{c.status}</span>
                          </td>
                          <td className="px-4 py-2.5 text-right">
                            <button onClick={() => { setTab('create'); setSelectedClient(c.id); }}
                              className="text-[10px] font-semibold px-3 py-1.5 rounded-lg bg-red-500/10 text-red-400 hover:bg-red-500/20 transition-all">
                              {tr('+ Trade')}
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* ═══ CREATE TRADE ═══ */}
          {tab === 'create' && (() => {
            const clientData = clients.find(c => c.id === selectedClient);
            const clientBalance = clientData?.accounts?.[0]?.balance ? Number(clientData.accounts[0].balance) : 0;
            const clientEquity = clientData?.accounts?.[0]?.equity ? Number(clientData.accounts[0].equity) : 0;
            const clientMargin = clientData?.accounts?.[0]?.margin_used ? Number(clientData.accounts[0].margin_used) : 0;
            const clientLeverage = clientData?.accounts?.[0]?.leverage ?? 100;
            const availableBalance = clientBalance - clientMargin;
            const investAmountNum = parseFloat(investAmount || '0') * 100; // convert to cents
            const investPercent = availableBalance > 0 ? Math.min((investAmountNum / availableBalance) * 100, 100) : 0;

            return (
            <div className="space-y-6">
              <div>
                <h1 className="font-serif text-3xl tracking-tight text-foreground">{tr('Create a Trade')}</h1>
                <p className="text-sm text-muted-foreground mt-1">{tr('Open a position for a client and choose the outcome')}</p>
              </div>

              <form onSubmit={handleCreateTrade} className="bg-card rounded-xl border border-border p-6 space-y-5 max-w-2xl">
                {/* Client */}
                <div>
                  <label className="text-xs text-muted-foreground font-semibold block mb-1.5">{tr('Client')}</label>
                  <select value={selectedClient} onChange={e => { setSelectedClient(e.target.value); setInvestAmount(''); }} required
                    className="w-full bg-background border border-border rounded-lg text-sm px-3.5 py-2.5 text-foreground focus:outline-none focus:ring-2 focus:ring-red-500/30">
                    <option value="">{tr('Select a client...')}</option>
                    {activeClients.map(c => (
                      <option key={c.id} value={c.id}>{c.name} — {formatCurrency(c.accounts?.[0]?.balance ?? 0)}</option>
                    ))}
                  </select>
                </div>

                {/* Client Balance Card */}
                {selectedClient && clientData && (
                  <div className="rounded-xl border border-border/50 bg-secondary/20 p-4">
                    <div className="flex items-center justify-between mb-3">
                      <div className="text-xs font-semibold text-foreground">{clientData.name}</div>
                      <div className="text-[10px] text-muted-foreground">{tr('Leverage: 1:{n}', { n: clientLeverage })}</div>
                    </div>
                    <div className="grid grid-cols-3 gap-3">
                      <div>
                        <div className="text-[10px] text-muted-foreground">{tr('Balance')}</div>
                        <div className="text-sm font-bold text-foreground">{formatCurrency(clientBalance)}</div>
                      </div>
                      <div>
                        <div className="text-[10px] text-muted-foreground">{tr('Margin used')}</div>
                        <div className="text-sm font-bold text-amber-400">{formatCurrency(clientMargin)}</div>
                      </div>
                      <div>
                        <div className="text-[10px] text-muted-foreground">{tr('Available')}</div>
                        <div className="text-sm font-bold text-green-400">{formatCurrency(availableBalance)}</div>
                      </div>
                    </div>
                  </div>
                )}

                {/* Instrument */}
                <div>
                  <label className="text-xs text-muted-foreground font-semibold block mb-1.5">{tr('Instrument')}</label>
                  <select value={selectedSymbol} onChange={e => setSelectedSymbol(e.target.value)} required
                    className="w-full bg-background border border-border rounded-lg text-sm px-3.5 py-2.5 text-foreground focus:outline-none focus:ring-2 focus:ring-red-500/30">
                    <option value="">{tr('Select an instrument...')}</option>
                    {instruments.filter((i: any) => i.is_active).map((i: any) => (
                      <option key={i.id} value={i.symbol}>{i.display_name} ({i.symbol})</option>
                    ))}
                  </select>
                </div>

                {/* Investment Amount */}
                <div>
                  <label className="text-xs text-muted-foreground font-semibold block mb-1.5">{tr('Amount to invest (USD)')}</label>
                  <div className="relative">
                    <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-sm text-muted-foreground">$</span>
                    <input type="number" step="0.01" min="0" value={investAmount} onChange={e => setInvestAmount(e.target.value)}
                      placeholder={availableBalance > 0 ? tr('Max: {max}', { max: (availableBalance / 100).toFixed(2) }) : '0.00'}
                      className="w-full bg-background border border-border rounded-lg text-sm pl-8 pr-3.5 py-2.5 text-foreground placeholder:text-muted-foreground/40 focus:outline-none focus:ring-2 focus:ring-red-500/30" />
                  </div>
                  {/* Quick amount buttons */}
                  {selectedClient && availableBalance > 0 && (
                    <div className="flex gap-2 mt-2">
                      {[10, 25, 50, 75, 100].map(pct => (
                        <button key={pct} type="button"
                          onClick={() => setInvestAmount(((availableBalance / 100) * pct / 100).toFixed(2))}
                          className={`flex-1 py-1.5 rounded-lg text-[10px] font-bold transition-all border ${
                            Math.abs(investPercent - pct) < 1
                              ? 'border-red-500 bg-red-500/10 text-red-400'
                              : 'border-border bg-secondary/30 text-muted-foreground hover:bg-secondary/50'
                          }`}>
                          {pct}%
                        </button>
                      ))}
                    </div>
                  )}
                  {/* Progress bar */}
                  {investAmountNum > 0 && availableBalance > 0 && (
                    <div className="mt-2">
                      <div className="h-1.5 rounded-full bg-secondary overflow-hidden">
                        <div className={`h-full rounded-full transition-all ${
                          investPercent > 80 ? 'bg-red-500' : investPercent > 50 ? 'bg-amber-500' : 'bg-green-500'
                        }`} style={{ width: `${Math.min(investPercent, 100)}%` }} />
                      </div>
                      <div className="flex justify-between mt-1">
                        <span className="text-[10px] text-muted-foreground">{tr('{pct}% of available', { pct: investPercent.toFixed(1) })}</span>
                        <span className="text-[10px] text-muted-foreground">{tr('Left: {amount}', { amount: formatCurrency(Math.max(availableBalance - investAmountNum, 0)) })}</span>
                      </div>
                    </div>
                  )}
                </div>

                {/* Side + Volume + Price */}
                <div className="grid grid-cols-3 gap-4">
                  <div>
                    <label className="text-xs text-muted-foreground font-semibold block mb-1.5">{tr('Direction')}</label>
                    <div className="flex gap-2">
                      <button type="button" onClick={() => setTradeSide('BUY')}
                        className={`flex-1 py-2.5 rounded-lg text-xs font-bold transition-all ${
                          tradeSide === 'BUY' ? 'bg-green-500 text-white shadow-lg shadow-green-500/25' : 'bg-secondary text-muted-foreground'
                        }`}>BUY</button>
                      <button type="button" onClick={() => setTradeSide('SELL')}
                        className={`flex-1 py-2.5 rounded-lg text-xs font-bold transition-all ${
                          tradeSide === 'SELL' ? 'bg-red-500 text-white shadow-lg shadow-red-500/25' : 'bg-secondary text-muted-foreground'
                        }`}>SELL</button>
                    </div>
                  </div>
                  <div>
                    <label className="text-xs text-muted-foreground font-semibold block mb-1.5">{tr('Volume (lots)')}</label>
                    <input type="number" step="0.01" min="0.01" value={tradeVolume} onChange={e => setTradeVolume(e.target.value)} required
                      className="w-full bg-background border border-border rounded-lg text-sm px-3.5 py-2.5 text-foreground focus:outline-none focus:ring-2 focus:ring-red-500/30" />
                  </div>
                  <div>
                    <label className="text-xs text-muted-foreground font-semibold block mb-1.5">{tr('Open Price')}</label>
                    <input type="number" step="any" value={tradePrice} onChange={e => setTradePrice(e.target.value)} placeholder="Auto"
                      className="w-full bg-background border border-border rounded-lg text-sm px-3.5 py-2.5 text-foreground placeholder:text-muted-foreground/40 focus:outline-none focus:ring-2 focus:ring-red-500/30" />
                  </div>
                </div>

                {/* Outcome selector */}
                <div>
                  <label className="text-xs text-muted-foreground font-semibold block mb-2">{tr('Trade outcome')}</label>
                  <div className="grid grid-cols-3 gap-3">
                    <button type="button" onClick={() => setTradeOutcome('open')}
                      className={`py-3 rounded-xl text-xs font-bold border-2 transition-all ${
                        tradeOutcome === 'open' ? 'border-orange-500 bg-orange-500/10 text-orange-400' : 'border-border bg-secondary/30 text-muted-foreground'
                      }`}>
                      <div className="text-lg mb-1">&#8644;</div>
                      {tr('Leave open')}
                    </button>
                    <button type="button" onClick={() => setTradeOutcome('win')}
                      className={`py-3 rounded-xl text-xs font-bold border-2 transition-all ${
                        tradeOutcome === 'win' ? 'border-green-500 bg-green-500/10 text-green-400' : 'border-border bg-secondary/30 text-muted-foreground'
                      }`}>
                      <div className="text-lg mb-1">&#x2191;</div>
                      {tr('Client WINS')}
                    </button>
                    <button type="button" onClick={() => setTradeOutcome('lose')}
                      className={`py-3 rounded-xl text-xs font-bold border-2 transition-all ${
                        tradeOutcome === 'lose' ? 'border-red-500 bg-red-500/10 text-red-400' : 'border-border bg-secondary/30 text-muted-foreground'
                      }`}>
                      <div className="text-lg mb-1">&#x2193;</div>
                      {tr('Client LOSES')}
                    </button>
                  </div>
                </div>

                {/* P&L amount (only if win/lose) */}
                {tradeOutcome !== 'open' && (
                  <div>
                    <label className="text-xs text-muted-foreground font-semibold block mb-1.5">
                      {tr('P&L amount (USD) — {kind}', { kind: tradeOutcome === 'win' ? tr('profit for the client') : tr('loss for the client') })}
                    </label>
                    <div className="relative">
                      <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-sm text-muted-foreground">$</span>
                      <input type="number" step="0.01" min="0.01" value={tradePnl} onChange={e => setTradePnl(e.target.value)} required
                        placeholder={tradeOutcome === 'win' ? '500.00' : '300.00'}
                        className="w-full bg-background border border-border rounded-lg text-sm pl-8 pr-3.5 py-2.5 text-foreground placeholder:text-muted-foreground/40 focus:outline-none focus:ring-2 focus:ring-red-500/30" />
                    </div>
                  </div>
                )}

                {/* Duration before close (only if win/lose) */}
                {tradeOutcome !== 'open' && (
                  <div>
                    <label className="text-xs text-muted-foreground font-semibold block mb-1.5">
                      {tr('Duration before close')}
                    </label>
                    <p className="text-[10px] text-muted-foreground/60 mb-2">
                      {tr('The trade opens, P&L fluctuates in real time, then closes automatically at the chosen outcome.')}
                    </p>
                    <div className="flex gap-2">
                      <div className="relative flex-1">
                        <input type="number" step="1" min="1" value={tradeDuration} onChange={e => setTradeDuration(e.target.value)}
                          placeholder={tr('Ex: 5')}
                          className="w-full bg-background border border-border rounded-lg text-sm px-3.5 py-2.5 text-foreground placeholder:text-muted-foreground/40 focus:outline-none focus:ring-2 focus:ring-red-500/30" />
                      </div>
                      <div className="flex rounded-lg border border-border overflow-hidden">
                        {([['s', 'Sec'], ['m', 'Min'], ['h', 'Hour']] as const).map(([val, label]) => (
                          <button key={val} type="button" onClick={() => setTradeDurationUnit(val as any)}
                            className={`px-3 py-2 text-[11px] font-medium transition-colors ${
                              tradeDurationUnit === val
                                ? 'bg-red-500/20 text-red-400'
                                : 'bg-background text-muted-foreground hover:bg-secondary/20'
                            }`}>
                            {tr(label)}
                          </button>
                        ))}
                      </div>
                    </div>
                    {/* Quick duration presets */}
                    <div className="flex gap-1.5 mt-2">
                      {[
                        { label: '30s', s: 30 },
                        { label: '1min', s: 60 },
                        { label: '5min', s: 300 },
                        { label: '15min', s: 900 },
                        { label: '30min', s: 1800 },
                        { label: '1h', s: 3600 },
                        { label: '4h', s: 14400 },
                      ].map(p => {
                        const currentSec = tradeDuration
                          ? parseFloat(tradeDuration) * (tradeDurationUnit === 'h' ? 3600 : tradeDurationUnit === 'm' ? 60 : 1)
                          : 0;
                        const isActive = Math.abs(currentSec - p.s) < 1;
                        return (
                          <button key={p.label} type="button" onClick={() => {
                            if (p.s >= 3600) { setTradeDuration(String(p.s / 3600)); setTradeDurationUnit('h'); }
                            else if (p.s >= 60) { setTradeDuration(String(p.s / 60)); setTradeDurationUnit('m'); }
                            else { setTradeDuration(String(p.s)); setTradeDurationUnit('s'); }
                          }}
                            className={`flex-1 text-[10px] py-1.5 rounded-md font-semibold transition-all ${
                              isActive
                                ? 'bg-red-500/20 text-red-400 ring-1 ring-red-500/30'
                                : 'bg-secondary/20 text-muted-foreground hover:bg-secondary/40'
                            }`}>
                            {p.label}
                          </button>
                        );
                      })}
                    </div>
                    {!tradeDuration && (
                      <p className="text-[10px] text-amber-400/80 mt-1.5">
                        {tr('Without a duration, the trade will be closed instantly.')}
                      </p>
                    )}
                  </div>
                )}

                {/* Reason */}
                <div>
                  <label className="text-xs text-muted-foreground font-semibold block mb-1.5">{tr('Reason (audit)')}</label>
                  <input type="text" value={tradeReason} onChange={e => setTradeReason(e.target.value)}
                    placeholder={tr('Ex: VIP client, welcome bonus...')}
                    className="w-full bg-background border border-border rounded-lg text-sm px-3.5 py-2.5 text-foreground placeholder:text-muted-foreground/40 focus:outline-none focus:ring-2 focus:ring-red-500/30" />
                </div>

                {/* Result message */}
                {createResult && (
                  <div className={`text-xs px-4 py-3 rounded-lg border ${
                    createResult.ok ? 'bg-green-500/10 border-green-500/20 text-green-400' : 'bg-red-500/10 border-red-500/20 text-red-400'
                  }`}>{createResult.msg}</div>
                )}

                {/* Trade Summary */}
                {selectedClient && selectedSymbol && (
                  <div className="rounded-xl border border-border/50 bg-secondary/10 p-4 space-y-1.5">
                    <div className="text-[10px] font-semibold text-muted-foreground uppercase tracking-wider mb-2">{tr('Trade summary')}</div>
                    <div className="flex justify-between text-xs">
                      <span className="text-muted-foreground">{tr('Client')}</span>
                      <span className="font-medium text-foreground">{clientData?.name}</span>
                    </div>
                    <div className="flex justify-between text-xs">
                      <span className="text-muted-foreground">{tr('Instrument')}</span>
                      <span className="font-medium text-foreground">{selectedSymbol} — {tradeSide} {tradeVolume} lot</span>
                    </div>
                    {investAmount && (
                      <div className="flex justify-between text-xs">
                        <span className="text-muted-foreground">{tr('Investment')}</span>
                        <span className="font-bold text-foreground">${investAmount} ({investPercent.toFixed(1)}%)</span>
                      </div>
                    )}
                    <div className="flex justify-between text-xs">
                      <span className="text-muted-foreground">{tr('Outcome')}</span>
                      <span className={`font-bold ${tradeOutcome === 'win' ? 'text-green-400' : tradeOutcome === 'lose' ? 'text-red-400' : 'text-orange-400'}`}>
                        {tradeOutcome === 'win' ? tr('WINNING +${pnl}', { pnl: tradePnl || '0' }) : tradeOutcome === 'lose' ? tr('LOSING -${pnl}', { pnl: tradePnl || '0' }) : tr('Open position')}
                      </span>
                    </div>
                    {tradeOutcome !== 'open' && tradeDuration && (
                      <div className="flex justify-between text-xs">
                        <span className="text-muted-foreground">{tr('Closes in')}</span>
                        <span className="font-bold text-amber-400">{tradeDuration} {tradeDurationUnit === 'h' ? tr('hour(s)') : tradeDurationUnit === 'm' ? tr('minute(s)') : tr('second(s)')}</span>
                      </div>
                    )}
                    {tradeOutcome !== 'open' && !tradeDuration && (
                      <div className="flex justify-between text-xs">
                        <span className="text-muted-foreground">{tr('Closing')}</span>
                        <span className="font-bold text-muted-foreground">{tr('Instant')}</span>
                      </div>
                    )}
                  </div>
                )}

                {/* Submit */}
                <button type="submit" disabled={createLoading}
                  className={`w-full font-semibold text-sm py-3 rounded-lg transition-all shadow-lg active:scale-[0.98] disabled:opacity-50 ${
                    tradeOutcome === 'win'
                      ? 'bg-gradient-to-r from-green-500 to-green-600 hover:from-green-600 hover:to-green-700 text-white shadow-green-500/25'
                      : tradeOutcome === 'lose'
                        ? 'bg-gradient-to-r from-red-500 to-red-600 hover:from-red-600 hover:to-red-700 text-white shadow-red-500/25'
                        : 'bg-gradient-to-r from-orange-500 to-orange-600 hover:from-orange-600 hover:to-orange-700 text-white shadow-orange-500/25'
                  }`}>
                  {createLoading ? tr('Creating...') :
                    tradeOutcome === 'win'
                      ? (tradeDuration ? tr('Open Trade — WINNING in {dur}{unit}', { dur: tradeDuration, unit: tradeDurationUnit }) : tr('Create WINNING Trade (+${pnl})', { pnl: tradePnl || '0' }))
                      : tradeOutcome === 'lose'
                        ? (tradeDuration ? tr('Open Trade — LOSING in {dur}{unit}', { dur: tradeDuration, unit: tradeDurationUnit }) : tr('Create LOSING Trade (-${pnl})', { pnl: tradePnl || '0' }))
                        : investAmount ? tr('Invest ${amount} — Open Trade', { amount: investAmount }) : tr('Create Open Trade')}
                </button>
              </form>
            </div>
            );
          })()}

          {/* ═══ OPEN POSITIONS ═══ */}
          {tab === 'positions' && (
            <div className="space-y-6">
              <div>
                <h1 className="font-serif text-3xl tracking-tight text-foreground">{tr('Open Positions')}</h1>
                <p className="text-sm text-muted-foreground mt-1">{tr('Click "Close" to choose the P&L')}</p>
              </div>

              <div className="bg-card rounded-xl border border-border overflow-hidden">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-border bg-secondary/20">
                      <th className="text-left px-4 py-3 text-xs font-semibold text-muted-foreground uppercase">{tr('Client')}</th>
                      <th className="text-left px-4 py-3 text-xs font-semibold text-muted-foreground uppercase">{tr('Instrument')}</th>
                      <th className="text-left px-4 py-3 text-xs font-semibold text-muted-foreground uppercase">{tr('Side')}</th>
                      <th className="text-right px-4 py-3 text-xs font-semibold text-muted-foreground uppercase">{tr('Volume')}</th>
                      <th className="text-left px-4 py-3 text-xs font-semibold text-muted-foreground uppercase">{tr('Opened')}</th>
                      <th className="text-right px-4 py-3 text-xs font-semibold text-muted-foreground uppercase">{tr('Action')}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {positions.map((p: any) => {
                      const userName = clients.find(c => c.id === p.user_id)?.name || p.user_id?.substring(0, 8);
                      return (
                        <tr key={p.id} className="border-b border-border/30 hover:bg-secondary/10 transition-colors">
                          <td className="px-4 py-3 font-medium">{userName}</td>
                          <td className="px-4 py-3 font-semibold">{p.display_name || p.symbol}</td>
                          <td className="px-4 py-3">
                            <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                              p.side === 'BUY' ? 'bg-green-500/10 text-green-500' : 'bg-red-500/10 text-red-500'
                            }`}>{p.side}</span>
                          </td>
                          <td className="px-4 py-3 text-right font-mono">{p.volume}</td>
                          <td className="px-4 py-3 text-xs text-muted-foreground">{p.open_time ? new Date(p.open_time).toLocaleString() : '-'}</td>
                          <td className="px-4 py-3 text-right">
                            <div className="flex items-center justify-end gap-1.5">
                              <button onClick={() => { setClosingTrade(p); setClosePnl('500'); setCloseReason(''); }}
                                className="text-[10px] font-semibold px-2.5 py-1.5 rounded-lg bg-green-500/10 text-green-400 hover:bg-green-500/20 transition-all">
                                {tr('Win')}
                              </button>
                              <button onClick={() => { setClosingTrade(p); setClosePnl('-300'); setCloseReason(''); }}
                                className="text-[10px] font-semibold px-2.5 py-1.5 rounded-lg bg-red-500/10 text-red-400 hover:bg-red-500/20 transition-all">
                                {tr('Lose')}
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                    {positions.length === 0 && (
                      <tr><td colSpan={6} className="text-center py-12 text-muted-foreground">{tr('No open positions')}</td></tr>
                    )}
                  </tbody>
                </table>
              </div>

              {/* Close Trade Modal */}
              {closingTrade && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm" onClick={() => setClosingTrade(null)}>
                  <div className="bg-card border border-border rounded-xl w-full max-w-md p-6 shadow-2xl" onClick={e => e.stopPropagation()}>
                    <h3 className="text-lg font-bold text-foreground mb-1">{tr('Close the position')}</h3>
                    <p className="text-xs text-muted-foreground mb-4">
                      {closingTrade.display_name || closingTrade.symbol} — {closingTrade.side} {closingTrade.volume} lot
                    </p>
                    <div className="space-y-4">
                      <div>
                        <label className="text-xs text-muted-foreground font-semibold block mb-1.5">{tr('P&L (USD) — positive = client wins, negative = client loses')}</label>
                        <div className="relative">
                          <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-sm text-muted-foreground">$</span>
                          <input type="number" step="0.01" value={closePnl} onChange={e => setClosePnl(e.target.value)}
                            className="w-full bg-background border border-border rounded-lg text-sm pl-8 pr-3.5 py-2.5 text-foreground focus:outline-none focus:ring-2 focus:ring-red-500/30" />
                        </div>
                      </div>
                      <div>
                        <label className="text-xs text-muted-foreground font-semibold block mb-1.5">{tr('Reason')}</label>
                        <input type="text" value={closeReason} onChange={e => setCloseReason(e.target.value)} placeholder={tr('Market correction...')}
                          className="w-full bg-background border border-border rounded-lg text-sm px-3.5 py-2.5 text-foreground placeholder:text-muted-foreground/40 focus:outline-none focus:ring-2 focus:ring-red-500/30" />
                      </div>
                      <div className="flex gap-3">
                        <button onClick={() => setClosingTrade(null)}
                          className="flex-1 bg-secondary text-foreground font-semibold text-sm py-2.5 rounded-lg transition-all hover:bg-secondary/80">
                          {tr('Cancel')}
                        </button>
                        <button onClick={handleCloseTrade} disabled={closeLoading}
                          className={`flex-1 font-semibold text-sm py-2.5 rounded-lg transition-all shadow-lg disabled:opacity-50 ${
                            parseFloat(closePnl) >= 0
                              ? 'bg-gradient-to-r from-green-500 to-green-600 text-white shadow-green-500/25'
                              : 'bg-gradient-to-r from-red-500 to-red-600 text-white shadow-red-500/25'
                          }`}>
                          {closeLoading ? '...' : parseFloat(closePnl) >= 0 ? tr('Close +${pnl}', { pnl: closePnl }) : tr('Close -${pnl}', { pnl: Math.abs(parseFloat(closePnl)) })}
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* ═══ AUTO-TRADER PROGRAMS ═══ */}
          {tab === 'programs' && (
            <div className="space-y-6">
              <div className="flex items-start justify-between">
                <div>
                  <h1 className="font-serif text-3xl tracking-tight text-foreground">{tr('Auto-Trader Programs')}</h1>
                  <p className="text-sm text-muted-foreground mt-1">{tr('Steer selected clients to a final % over a period. The daily batch runs automatically.')}</p>
                </div>
                <button onClick={() => setShowProgramForm(v => !v)}
                  className="text-xs font-semibold px-4 py-2.5 rounded-lg bg-gradient-to-r from-red-500 to-red-600 text-white shadow-lg shadow-red-500/25 hover:from-red-600 hover:to-red-700 transition-all">
                  {showProgramForm ? tr('Cancel') : tr('+ New Program')}
                </button>
              </div>

              {progResult && (
                <div className={`text-xs px-4 py-3 rounded-lg border ${progResult.ok ? 'bg-green-500/10 border-green-500/20 text-green-400' : 'bg-red-500/10 border-red-500/20 text-red-400'}`}>{progResult.msg}</div>
              )}

              {/* Create form */}
              {showProgramForm && (
                <form onSubmit={handleCreateProgram} className="bg-card rounded-xl border border-border p-6 space-y-5 max-w-3xl">
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div>
                      <label className="text-xs text-muted-foreground font-semibold block mb-1.5">{tr('Program name (optional)')}</label>
                      <input type="text" value={progName} onChange={e => setProgName(e.target.value)}
                        placeholder={tr('Ex: VIP Q1 push')}
                        className="w-full bg-background border border-border rounded-lg text-sm px-3.5 py-2.5 text-foreground placeholder:text-muted-foreground/40 focus:outline-none focus:ring-2 focus:ring-red-500/30" />
                    </div>
                    <div>
                      <label className="text-xs text-muted-foreground font-semibold block mb-1.5">{tr('Instrument type')}</label>
                      <select value={progType} onChange={e => setProgType(e.target.value as any)}
                        className="w-full bg-background border border-border rounded-lg text-sm px-3.5 py-2.5 text-foreground focus:outline-none focus:ring-2 focus:ring-red-500/30">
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
                      <input type="number" step="any" value={progTarget} onChange={e => setProgTarget(e.target.value)} required
                        className="w-full bg-background border border-border rounded-lg text-sm px-3.5 py-2.5 text-foreground focus:outline-none focus:ring-2 focus:ring-red-500/30" />
                      <p className="text-[10px] text-muted-foreground/60 mt-1">{tr('Negative = net loss')}</p>
                    </div>
                    <div>
                      <label className="text-xs text-muted-foreground font-semibold block mb-1.5">{tr('Invest % / trade')}</label>
                      <input type="number" step="any" min="1" max="50" value={progInvest} onChange={e => setProgInvest(e.target.value)} required
                        className="w-full bg-background border border-border rounded-lg text-sm px-3.5 py-2.5 text-foreground focus:outline-none focus:ring-2 focus:ring-red-500/30" />
                    </div>
                    <div>
                      <label className="text-xs text-muted-foreground font-semibold block mb-1.5">{tr('Period')}</label>
                      <select value={progPeriod} onChange={e => setProgPeriod(e.target.value as any)}
                        className="w-full bg-background border border-border rounded-lg text-sm px-3.5 py-2.5 text-foreground focus:outline-none focus:ring-2 focus:ring-red-500/30">
                        <option value="1W">1W</option>
                        <option value="2W">2W</option>
                        <option value="1M">1M</option>
                        <option value="2M">2M</option>
                        <option value="3M">3M</option>
                      </select>
                    </div>
                    <div>
                      <label className="text-xs text-muted-foreground font-semibold block mb-1.5">{tr('Trades / day')}</label>
                      <input type="number" min="1" max="10" value={progTradesPerDay} onChange={e => setProgTradesPerDay(e.target.value)} required
                        className="w-full bg-background border border-border rounded-lg text-sm px-3.5 py-2.5 text-foreground focus:outline-none focus:ring-2 focus:ring-red-500/30" />
                    </div>
                  </div>

                  {/* Client selection */}
                  <div>
                    <div className="flex items-center justify-between mb-1.5">
                      <label className="text-xs text-muted-foreground font-semibold">{tr('Clients')}</label>
                      <button type="button" onClick={() => {
                        const allOn = activeClients.length > 0 && activeClients.every(c => progClients[c.id]);
                        setProgClients(allOn ? {} : Object.fromEntries(activeClients.map(c => [c.id, true])));
                      }} className="text-[10px] text-red-400 font-semibold hover:underline">
                        {activeClients.length > 0 && activeClients.every(c => progClients[c.id]) ? tr('Deselect All') : tr('Select All')}
                      </button>
                    </div>
                    <div className="max-h-56 overflow-y-auto rounded-lg border border-border bg-background p-2 space-y-1">
                      {activeClients.map(c => (
                        <label key={c.id} className="flex items-center gap-3 px-3 py-2 rounded-lg hover:bg-secondary/20 cursor-pointer">
                          <input type="checkbox" checked={!!progClients[c.id]}
                            onChange={() => setProgClients(prev => ({ ...prev, [c.id]: !prev[c.id] }))}
                            className="w-4 h-4 rounded accent-red-500 cursor-pointer" />
                          <span className="text-xs font-medium flex-1">{c.name}</span>
                          <span className="text-[10px] font-mono text-muted-foreground">{formatCurrency(c.accounts?.[0]?.balance ?? 0)}</span>
                        </label>
                      ))}
                      {activeClients.length === 0 && <div className="text-center py-6 text-muted-foreground text-xs">{tr('No active clients')}</div>}
                    </div>
                    <p className="text-[10px] text-muted-foreground mt-1.5">{Object.values(progClients).filter(Boolean).length} {tr('selected')}</p>
                  </div>

                  <button type="submit" disabled={progLoading}
                    className="w-full font-semibold text-sm py-3 rounded-lg transition-all shadow-lg active:scale-[0.98] disabled:opacity-50 bg-gradient-to-r from-red-500 to-red-600 hover:from-red-600 hover:to-red-700 text-white shadow-red-500/25">
                    {progLoading ? tr('Creating...') : tr('Create Program')}
                  </button>
                </form>
              )}

              {/* Program list */}
              <div className="space-y-3">
                {programs.map((p: any) => {
                  const clientCount = p.client_ids_parsed?.length || 0;
                  const pct = p.target_pct !== 0 ? Math.min(100, Math.max(0, (p.progress_pct / p.target_pct) * 100)) : 0;
                  return (
                    <div key={p.id} className="bg-card border border-border rounded-xl p-5">
                      <div className="flex items-center justify-between mb-3">
                        <div>
                          <div className="text-sm font-bold text-foreground">{p.name}</div>
                          <div className="text-[10px] text-muted-foreground">{clientCount} {tr('clients')} · {p.instrument_type} · {p.trades_per_day} {tr('trades/day')} · {p.period}</div>
                        </div>
                        <div className="flex items-center gap-2">
                          <span className={`text-[10px] px-2.5 py-1 rounded-lg font-bold ${p.status === 'ACTIVE' ? 'bg-green-500/10 text-green-400' : p.status === 'COMPLETED' ? 'bg-orange-500/10 text-orange-400' : 'bg-red-500/10 text-red-400'}`}>{p.status}</span>
                          {p.status === 'ACTIVE' && (
                            <button onClick={() => handleToggleProgram(p.id, 'PAUSED')} className="text-[10px] px-2.5 py-1 rounded-lg bg-amber-500/10 text-amber-400 font-semibold hover:bg-amber-500/20">{tr('Pause')}</button>
                          )}
                          {p.status === 'PAUSED' && (
                            <button onClick={() => handleToggleProgram(p.id, 'ACTIVE')} className="text-[10px] px-2.5 py-1 rounded-lg bg-green-500/10 text-green-400 font-semibold hover:bg-green-500/20">{tr('Resume')}</button>
                          )}
                          {(p.status === 'ACTIVE' || p.status === 'PAUSED') && (
                            <button onClick={() => { if (confirm(tr('Stop this program for good? It cannot be resumed.'))) handleToggleProgram(p.id, 'CANCELLED'); }}
                              className="text-[10px] px-2.5 py-1 rounded-lg bg-red-500/10 text-red-400 font-semibold hover:bg-red-500/20">{tr('Stop')}</button>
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
                        <div className="h-full bg-gradient-to-r from-red-500 to-red-600 rounded-full transition-all" style={{ width: `${Math.max(2, pct)}%` }} />
                      </div>
                      <div className="text-[10px] text-muted-foreground mt-1">{pct.toFixed(0)}% {tr('of target')} · {tr('Invest')} {p.invest_pct}% / {tr('trade')}</div>
                    </div>
                  );
                })}
                {programs.length === 0 && !showProgramForm && (
                  <div className="text-center py-12 text-muted-foreground text-sm">{tr('No programs yet. Create one to auto-trade for your clients.')}</div>
                )}
                {programs.some((p: any) => p.status === 'ACTIVE') && (
                  <button onClick={handleRunPrograms}
                    className="text-xs font-semibold px-4 py-2.5 rounded-lg bg-red-500/10 text-red-400 border border-red-500/20 hover:bg-red-500/20 transition-all">
                    {tr('Run today\u2019s batch now')}
                  </button>
                )}
              </div>
            </div>
          )}

          {/* ═══ INTERVENTIONS / AUDIT LOG ═══ */}
          {tab === 'interventions' && (
            <div className="space-y-6">
              <div>
                <h1 className="font-serif text-3xl tracking-tight text-foreground">{tr('Audit Log')}</h1>
                <p className="text-sm text-muted-foreground mt-1">{tr('History of all dealer interventions')}</p>
              </div>

              <div className="bg-card rounded-xl border border-border overflow-hidden">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-border bg-secondary/20">
                      <th className="text-left px-4 py-3 text-xs font-semibold text-muted-foreground uppercase">{tr('Date')}</th>
                      <th className="text-left px-4 py-3 text-xs font-semibold text-muted-foreground uppercase">{tr('Action')}</th>
                      <th className="text-left px-4 py-3 text-xs font-semibold text-muted-foreground uppercase">Trade</th>
                      <th className="text-left px-4 py-3 text-xs font-semibold text-muted-foreground uppercase">{tr('Reason')}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {interventions.map((i: any) => (
                      <tr key={i.id} className="border-b border-border/30 hover:bg-secondary/10 transition-colors">
                        <td className="px-4 py-3 text-xs text-muted-foreground">{new Date(i.created_at).toLocaleString()}</td>
                        <td className="px-4 py-3">
                          <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                            i.action === 'PNL_OVERRIDE' ? 'bg-red-500/10 text-red-400' :
                            i.action === 'TRADE_CREATE' ? 'bg-orange-500/10 text-orange-400' :
                            'bg-amber-500/10 text-amber-400'
                          }`}>{i.action}</span>
                        </td>
                        <td className="px-4 py-3 text-xs">
                          {i.trade ? `${i.trade.instrument?.symbol || '?'} ${i.trade.side} ${i.trade.volume}` : i.trade_id?.substring(0, 8)}
                        </td>
                        <td className="px-4 py-3 text-xs text-muted-foreground truncate max-w-[300px]">{i.reason}</td>
                      </tr>
                    ))}
                    {interventions.length === 0 && (
                      <tr><td colSpan={4} className="text-center py-12 text-muted-foreground">{tr('No interventions')}</td></tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* ═══ SETTINGS ═══ */}
          {tab === 'settings' && (
            <div className="space-y-6">
              <div>
                <h1 className="font-serif text-3xl tracking-tight text-foreground">{tr('Dealer Settings')}</h1>
                <p className="text-sm text-muted-foreground mt-1">{tr('Dealer module configuration')}</p>
              </div>

              <div className="bg-card rounded-xl border border-border p-6 max-w-lg space-y-4">
                <div>
                  <label className="text-xs text-muted-foreground font-semibold block mb-1.5">{tr('Max Slippage (pips)')}</label>
                  <input type="number" defaultValue={settings?.max_slippage ?? 3}
                    className="w-full bg-background border border-border rounded-lg text-sm px-3.5 py-2.5 text-foreground focus:outline-none focus:ring-2 focus:ring-red-500/30" />
                </div>
                <div className="flex items-center justify-between">
                  <label className="text-xs text-muted-foreground font-semibold">{tr('Requote Enabled')}</label>
                  <div className={`w-10 h-5 rounded-full cursor-pointer transition-colors ${settings?.requote_enabled ? 'bg-red-500' : 'bg-secondary'}`}>
                    <div className={`w-4 h-4 rounded-full bg-white mt-0.5 transition-transform ${settings?.requote_enabled ? 'translate-x-5' : 'translate-x-0.5'}`} />
                  </div>
                </div>
                <div>
                  <label className="text-xs text-muted-foreground font-semibold block mb-1.5">{tr('Spread Multiplier')}</label>
                  <input type="number" step="0.1" defaultValue={settings?.spread_multiplier ?? 1.0}
                    className="w-full bg-background border border-border rounded-lg text-sm px-3.5 py-2.5 text-foreground focus:outline-none focus:ring-2 focus:ring-red-500/30" />
                </div>
                <div>
                  <label className="text-xs text-muted-foreground font-semibold block mb-1.5">{tr('Auto Delay (ms)')}</label>
                  <input type="number" defaultValue={settings?.auto_delay_ms ?? 0}
                    className="w-full bg-background border border-border rounded-lg text-sm px-3.5 py-2.5 text-foreground focus:outline-none focus:ring-2 focus:ring-red-500/30" />
                </div>
              </div>
            </div>
          )}
        </div>
      </main>
    </div>
  );
}

function DealerStat({ label, value, color }: { label: string; value: string; color: string }) {
  const colorMap: Record<string, string> = {
    blue: 'bg-orange-500/10 text-orange-500 border-orange-500/20',
    red: 'bg-red-500/10 text-red-500 border-red-500/20',
    amber: 'bg-amber-500/10 text-amber-500 border-amber-500/20',
    purple: 'bg-amber-500/10 text-amber-500 border-amber-500/20',
    green: 'bg-green-500/10 text-green-500 border-green-500/20',
  };
  return (
    <div className={`rounded-xl border p-4 ${colorMap[color] || colorMap.blue}`}>
      <div className="text-2xl font-bold">{value}</div>
      <div className="text-[10px] opacity-70 mt-1">{label}</div>
    </div>
  );
}
