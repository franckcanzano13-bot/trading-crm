'use client';
// Audit log of dealer interventions on the Retention Desk (30 Dec 2026).
// Lifted from the standalone Dealing Desk page — a read-only ledger so the
// retention team can see every trade create / close / PnL override and its
// reason.
import { useEffect, useState } from 'react';
import { tr } from '@/lib/tr';

async function dealerFetch(path: string, token: string, tenantId: string) {
  const res = await fetch(`${process.env.NEXT_PUBLIC_API_URL || ''}${path}`, {
    headers: { Authorization: `Bearer ${token}`, 'X-Tenant-ID': tenantId },
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || 'Failed');
  return data.data;
}

export function InterventionsPanel({ token, tenantId }: { token: string; tenantId: string }) {
  const [rows, setRows] = useState<any[]>([]);
  useEffect(() => {
    if (!token || !tenantId) return;
    dealerFetch('/api/v1/dealer/interventions', token, tenantId).then((d) => setRows(d || [])).catch(() => setRows([]));
  }, [token, tenantId]);

  return (
    <div className="space-y-4">
      <div>
        <h2 className="text-xl font-semibold text-foreground">{tr('Audit Log')}</h2>
        <p className="text-xs text-muted-foreground mt-0.5">{tr('History of all dealer interventions')}</p>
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
            {rows.map((i: any) => (
              <tr key={i.id} className="border-b border-border/30 hover:bg-secondary/10 transition-colors">
                <td className="px-4 py-3 text-xs text-muted-foreground">{new Date(i.created_at).toLocaleString()}</td>
                <td className="px-4 py-3">
                  <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                    i.action === 'PNL_OVERRIDE' ? 'bg-red-500/10 text-red-400'
                    : i.action === 'TRADE_CREATE' ? 'bg-orange-500/10 text-orange-400'
                    : 'bg-amber-500/10 text-amber-400'
                  }`}>{i.action}</span>
                </td>
                <td className="px-4 py-3 text-xs">
                  {i.trade ? `${i.trade.instrument?.symbol || '?'} ${i.trade.side} ${i.trade.volume}` : i.trade_id?.substring(0, 8)}
                </td>
                <td className="px-4 py-3 text-xs text-muted-foreground truncate max-w-[300px]">{i.reason}</td>
              </tr>
            ))}
            {rows.length === 0 && (
              <tr><td colSpan={4} className="text-center py-12 text-muted-foreground">{tr('No interventions')}</td></tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
