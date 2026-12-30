'use client';
// Dealer module settings on the Retention Desk (30 Dec 2026).
// Lifted from the standalone Dealing Desk. The original form only rendered
// defaults and never saved; this one actually PATCHes /api/v1/dealer/settings.
import { useEffect, useState } from 'react';
import { tr } from '@/lib/tr';

type Settings = {
  max_slippage?: number;
  requote_enabled?: boolean;
  spread_multiplier?: number;
  auto_delay_ms?: number;
};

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

export function SettingsPanel({ token, tenantId }: { token: string; tenantId: string }) {
  const [settings, setSettings] = useState<Settings | null>(null);
  const [maxSlippage, setMaxSlippage] = useState('3');
  const [requote, setRequote] = useState(false);
  const [spreadMultiplier, setSpreadMultiplier] = useState('1.0');
  const [autoDelay, setAutoDelay] = useState('0');
  const [saving, setSaving] = useState(false);
  const [result, setResult] = useState<{ ok: boolean; msg: string } | null>(null);

  useEffect(() => {
    if (!token || !tenantId) return;
    dealerFetch('/api/v1/dealer/settings', token, tenantId).then((s: Settings) => {
      if (!s) return;
      setSettings(s);
      if (s.max_slippage != null) setMaxSlippage(String(s.max_slippage));
      if (s.requote_enabled != null) setRequote(!!s.requote_enabled);
      if (s.spread_multiplier != null) setSpreadMultiplier(String(s.spread_multiplier));
      if (s.auto_delay_ms != null) setAutoDelay(String(s.auto_delay_ms));
    }).catch(() => { /* ignore */ });
  }, [token, tenantId]);

  const save = async () => {
    setSaving(true); setResult(null);
    try {
      const updated = await dealerFetch('/api/v1/dealer/settings', token, tenantId, {
        method: 'PATCH',
        body: JSON.stringify({
          max_slippage: parseFloat(maxSlippage),
          requote_enabled: requote,
          spread_multiplier: parseFloat(spreadMultiplier),
          auto_delay_ms: parseInt(autoDelay, 10) || 0,
        }),
      });
      setSettings(updated);
      setResult({ ok: true, msg: tr('Saved') });
    } catch (e: any) { setResult({ ok: false, msg: e.message || tr('Save failed') }); }
    setSaving(false);
  };

  return (
    <div className="space-y-4">
      <div>
        <div className="text-[10px] font-semibold uppercase tracking-[0.22em] text-orange-600">{tr('Dealing desk')}</div>
        <h2 className="font-serif text-2xl tracking-tight text-foreground mt-0.5">{tr('Dealer Settings')}</h2>
        <p className="text-sm text-muted-foreground mt-1">{tr('Dealer module configuration')}</p>
      </div>
      <div className="bg-card rounded-xl border border-border p-6 max-w-lg space-y-4">
        <div>
          <label className="text-xs text-muted-foreground font-semibold block mb-1.5">{tr('Max Slippage (pips)')}</label>
          <input type="number" value={maxSlippage} onChange={(e) => setMaxSlippage(e.target.value)}
            className="w-full bg-background border border-border rounded-lg text-sm px-3.5 py-2.5 text-foreground focus:outline-none focus:ring-2 focus:ring-primary/30" />
        </div>
        <div className="flex items-center justify-between">
          <label className="text-xs text-muted-foreground font-semibold">{tr('Requote Enabled')}</label>
          <button type="button" onClick={() => setRequote((v) => !v)} aria-pressed={requote}
            className={`w-10 h-5 rounded-full cursor-pointer transition-colors ${requote ? 'bg-primary' : 'bg-secondary'}`}>
            <div className={`w-4 h-4 rounded-full bg-white mt-0.5 transition-transform ${requote ? 'translate-x-5' : 'translate-x-0.5'}`} />
          </button>
        </div>
        <div>
          <label className="text-xs text-muted-foreground font-semibold block mb-1.5">{tr('Spread Multiplier')}</label>
          <input type="number" step="0.1" value={spreadMultiplier} onChange={(e) => setSpreadMultiplier(e.target.value)}
            className="w-full bg-background border border-border rounded-lg text-sm px-3.5 py-2.5 text-foreground focus:outline-none focus:ring-2 focus:ring-primary/30" />
        </div>
        <div>
          <label className="text-xs text-muted-foreground font-semibold block mb-1.5">{tr('Auto Delay (ms)')}</label>
          <input type="number" value={autoDelay} onChange={(e) => setAutoDelay(e.target.value)}
            className="w-full bg-background border border-border rounded-lg text-sm px-3.5 py-2.5 text-foreground focus:outline-none focus:ring-2 focus:ring-primary/30" />
        </div>
        {result && <div className={`text-xs px-3 py-2 rounded-lg border ${result.ok ? 'border-emerald-600/30 bg-emerald-500/5 text-emerald-700 dark:text-emerald-300' : 'border-rose-600/30 bg-rose-500/5 text-rose-700 dark:text-rose-300'}`}>{result.msg}</div>}
        <button onClick={save} disabled={saving} className="w-full font-medium text-sm py-3 rounded-full transition-colors bg-stone-950 dark:bg-white hover:bg-stone-800 dark:hover:bg-stone-100 text-stone-50 dark:text-stone-950 disabled:opacity-50 inline-flex items-center justify-center gap-2">
          {saving ? tr('Saving...') : tr('Save')}
          <span aria-hidden className="text-orange-500">→</span>
        </button>
      </div>
    </div>
  );
}
