'use client';
// /dealer is retired (30 Dec 2026). The dealing-desk workflow lives on the
// Retention tab inside the admin console now — one surface, one menu, no
// duplicated features (Bulk & Single Trade, Programs, Audit, Settings are
// all there). Any bookmark landing here goes straight to the Retention tab.
import { useEffect } from 'react';

export default function DealerRedirect() {
  useEffect(() => {
    if (typeof window !== 'undefined') {
      window.location.replace('/admin?tab=crm-retention');
    }
  }, []);
  return (
    <div className="min-h-screen flex items-center justify-center bg-background">
      <div className="text-center max-w-md px-6">
        <div className="h-[2px] w-16 mx-auto bg-orange-600 mb-6" />
        <div className="text-[10px] uppercase tracking-[0.22em] text-orange-600 mb-3">Dealing desk</div>
        <div className="font-serif text-2xl tracking-tight text-foreground">The Dealing Desk moved to the Retention tab.</div>
        <div className="text-[11px] uppercase tracking-[0.14em] text-muted-foreground mt-4">Redirecting…</div>
      </div>
    </div>
  );
}
