'use client';
// Broker admin plane (30 Dec 2026) — resolve the broker from the admin host
// the page is served on, so the admin login form skips the "Broker ID" field
// on `<slug>.<admin-root>`. Parallel to use-resolved-tenant, which looks up a
// brand (tenant) by its public trader domain.
import { useEffect, useState } from 'react';
import { apiFetch } from '@/lib/api';

export interface ResolvedBroker {
  id: string;
  name: string;
  slug: string;
  first_brand_id: string | null;
}

export function useResolvedBroker(): { broker: ResolvedBroker | null; resolving: boolean } {
  const [broker, setBroker] = useState<ResolvedBroker | null>(null);
  const [resolving, setResolving] = useState(true);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const host = window.location.host;
        const b = await apiFetch<ResolvedBroker>(`/api/v1/broker/resolve?host=${encodeURIComponent(host)}`).catch(() => null);
        if (!cancelled && b?.id) setBroker(b);
      } catch { /* ignore */ } finally {
        if (!cancelled) setResolving(false);
      }
    })();
    return () => { cancelled = true; };
  }, []);

  return { broker, resolving };
}
