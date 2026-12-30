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
      <div className="text-sm text-muted-foreground">
        The Dealing Desk moved to the Retention tab. Redirecting…
      </div>
    </div>
  );
}
