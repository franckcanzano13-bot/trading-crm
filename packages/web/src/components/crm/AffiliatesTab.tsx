'use client';
import { tr } from '@/lib/tr';
import type { Affiliate } from './types';
import { fmt, avatarColor } from './helpers';

export function AffiliatesTab({ affiliates, onShowNewAffiliate }: {
  affiliates: Affiliate[];
  onShowNewAffiliate: () => void;
}) {
  return (
    <div className="space-y-5">
      <div className="border-t-[2px] border-orange-600 pt-5">
        <div className="flex items-start justify-between">
          <div>
            <div className="text-[10px] uppercase tracking-[0.18em] text-orange-600 mb-1.5">CRM · {tr('Partners')}</div>
            <h3 className="font-serif text-3xl tracking-tight">{tr('Affiliates & Partners')}</h3>
          </div>
          <button onClick={onShowNewAffiliate} className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-stone-950 dark:bg-white text-stone-50 dark:text-stone-950 text-[11px] uppercase tracking-[0.14em] font-medium transition-all hover:opacity-90">
            {tr('New Affiliate')} <span className="text-orange-500">→</span>
          </button>
        </div>
      </div>
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {affiliates.map(a => (
          <div key={a.id} className="relative bg-card border border-border rounded-xl p-5 pt-6 hover:border-foreground/20 transition-colors overflow-hidden">
            <div className="absolute top-0 left-0 h-[2px] w-full bg-orange-600/70" />
            <div className="flex items-center gap-3 mb-4">
              <div className={`w-10 h-10 rounded-lg ${avatarColor(a.id)} flex items-center justify-center text-white font-serif text-lg`}>{a.name[0]}</div>
              <div className="flex-1 min-w-0">
                <div className="font-serif text-lg tracking-tight truncate">{a.name}</div>
                <div className="text-[10px] uppercase tracking-[0.12em] text-muted-foreground truncate">{a.company || a.email}</div>
              </div>
              <span className={`text-[10px] px-2 py-1 rounded border uppercase tracking-[0.12em] font-medium ${a.status === 'ACTIVE' ? 'border-emerald-600/30 text-emerald-700 dark:text-emerald-300 bg-emerald-500/5' : 'border-rose-600/30 text-rose-700 dark:text-rose-300 bg-rose-500/5'}`}>{a.status}</span>
            </div>
            <dl className="grid grid-cols-4 gap-4 border-t border-border pt-4">
              <div><dd className="font-serif text-xl tracking-tight tabular-nums">{String(a.total_leads ?? 0)}</dd><dt className="text-[9px] uppercase tracking-[0.14em] text-muted-foreground mt-0.5">{tr('Leads')}</dt></div>
              <div><dd className="font-serif text-xl tracking-tight tabular-nums text-emerald-700 dark:text-emerald-400">{String(a.total_ftds ?? 0)}</dd><dt className="text-[9px] uppercase tracking-[0.14em] text-muted-foreground mt-0.5">FTDs</dt></div>
              <div><dd className="font-serif text-lg tracking-tight tabular-nums">{fmt(a.total_commission)}</dd><dt className="text-[9px] uppercase tracking-[0.14em] text-muted-foreground mt-0.5">{tr('Earned')}</dt></div>
              <div><dd className="font-serif text-lg tracking-tight tabular-nums">{fmt(a.total_paid)}</dd><dt className="text-[9px] uppercase tracking-[0.14em] text-muted-foreground mt-0.5">{tr('Paid')}</dt></div>
            </dl>
            <div className="mt-4 flex items-center gap-2 text-[10px]">
              <span className="px-2 py-0.5 rounded border border-border uppercase tracking-[0.12em] font-medium">{a.commission_type}</span>
              <span className="text-muted-foreground font-mono">{a.tracking_code}</span>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
