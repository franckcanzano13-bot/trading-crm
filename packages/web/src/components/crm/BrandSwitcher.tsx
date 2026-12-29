'use client';
/**
 * CRM top-bar brand switcher (follow-up to #155).
 *
 * A broker can run several brands. The admin console (CRM) is shared across
 * them: this dropdown lets the operator switch which brand's data they are
 * looking at. It calls GET /api/v1/admin/brands, hides itself when the broker
 * has only one brand, and stays inert for legacy accounts whose JWT has no
 * brokerId (the endpoint returns just the current tenant then).
 *
 * The selected brand id is handed back to the parent via `onSelect`. The
 * parent owns persistence (localStorage key `crm_brand_id`) and sets the new
 * tenantId on every subsequent API call.
 */
import { useEffect, useState } from 'react';
import { adminApi } from '@/lib/api';
import { tr } from '@/lib/tr';

type Brand = {
  id: string; name: string; slug: string; domain: string;
  execution_mode: string; is_active: boolean;
};

export function BrandSwitcher({
  token, tenantId, onSelect,
}: {
  token: string;
  tenantId: string;
  onSelect: (brandId: string) => void;
}) {
  const [brands, setBrands] = useState<Brand[] | null>(null);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    let cancelled = false;
    adminApi.listBrands(token, tenantId).then(
      (rows) => { if (!cancelled) setBrands(rows); },
      () => { if (!cancelled) setBrands([]); },
    );
    return () => { cancelled = true; };
  }, [token, tenantId]);

  // Hide while loading or when the broker has a single brand — one-brand
  // operators do not need a switcher cluttering their top bar.
  if (brands === null || brands.length < 2) return null;

  const current = brands.find((b) => b.id === tenantId) ?? brands[0];

  return (
    <div className="relative">
      <button
        onClick={() => setOpen((v) => !v)}
        className="flex items-center gap-2 px-2.5 py-1.5 rounded-xl bg-secondary/30 hover:bg-secondary/50 border border-border transition-colors text-xs"
        title={tr('Switch brand')}
      >
        <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
          <path strokeLinecap="round" strokeLinejoin="round" d="M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16m14 0h2m-2 0h-5m-9 0H3m2 0h5M9 7h1m-1 4h1m4-4h1m-1 4h1m-5 10v-5a1 1 0 011-1h2a1 1 0 011 1v5m-4 0h4" />
        </svg>
        <span className="font-semibold truncate max-w-[140px]">{current.name}</span>
        <svg className={`w-3 h-3 transition-transform ${open ? 'rotate-180' : ''}`} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2">
          <path strokeLinecap="round" strokeLinejoin="round" d="M19 9l-7 7-7-7" />
        </svg>
      </button>

      {open && (
        <>
          <div className="fixed inset-0 z-10" onClick={() => setOpen(false)} />
          <div className="absolute right-0 mt-1 w-64 bg-card border border-border rounded-xl shadow-2xl z-20 overflow-hidden">
            <div className="px-3 py-2 border-b border-border text-[10px] uppercase tracking-wider text-muted-foreground font-semibold">
              {tr('Brands')} · {brands.length}
            </div>
            <div className="max-h-[320px] overflow-y-auto">
              {brands.map((b) => (
                <button
                  key={b.id}
                  onClick={() => { onSelect(b.id); setOpen(false); }}
                  className={`w-full text-left px-3 py-2 text-xs hover:bg-secondary/40 transition-colors ${
                    b.id === current.id ? 'bg-orange-500/10' : ''
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-foreground truncate">{b.name}</span>
                    {b.id === current.id && (
                      <svg className="w-3 h-3 text-orange-500 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="3">
                        <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
                      </svg>
                    )}
                  </div>
                  <div className="text-[10px] text-muted-foreground font-mono mt-0.5 truncate">{b.domain}</div>
                  <div className="text-[9px] text-muted-foreground uppercase tracking-wide mt-0.5">{b.execution_mode}</div>
                </button>
              ))}
            </div>
          </div>
        </>
      )}
    </div>
  );
}
