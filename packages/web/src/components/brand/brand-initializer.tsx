'use client';
/**
 * White-label (16 Dec 2026): finds the broker and applies its brand (name in
 * the tab title, primary colour) to the whole app. The superadmin console is
 * TradeXLabel's own and keeps the platform brand.
 */
import { useEffect } from 'react';
import { usePathname } from 'next/navigation';
import { apiFetch } from '@/lib/api';
import { useAuthStore } from '@/stores/auth-store';
import { useBrandStore, brandFromPayload, hexToHslVar } from '@/stores/brand-store';

const TENANT_KEY = 'tradexlabel-tenant';

export function BrandInitializer() {
  const pathname = usePathname() || '/';
  const isPlatformConsole = pathname.startsWith('/superadmin');
  const authTenantId = useAuthStore((s) => s.tenantId);
  const { name, primaryColor, setBrand, loadForTenant } = useBrandStore();

  // 1. Which broker? Domain first, then an explicit or remembered id.
  useEffect(() => {
    if (isPlatformConsole) return;
    let cancelled = false;
    (async () => {
      const byHost = await apiFetch<{ id: string; name: string; branding: null }>(
        `/api/v1/tenant/resolve?host=${encodeURIComponent(window.location.host)}`,
      ).catch(() => null);
      if (cancelled) return;
      if (byHost?.id) { setBrand(brandFromPayload(byHost)); return; }
      let id = authTenantId || new URLSearchParams(window.location.search).get('tenant') || '';
      if (!id) { try { id = localStorage.getItem(TENANT_KEY) || ''; } catch { /* ignore */ } }
      if (id) await loadForTenant(id);
    })();
    return () => { cancelled = true; };
  }, [isPlatformConsole, authTenantId, setBrand, loadForTenant]);

  // 2. Apply it.
  useEffect(() => {
    if (isPlatformConsole) return;
    document.title = name;
    const root = document.documentElement;
    if (primaryColor) {
      const hsl = hexToHslVar(primaryColor);
      root.style.setProperty('--primary', hsl);
      root.style.setProperty('--ring', hsl);
    } else {
      root.style.removeProperty('--primary');
      root.style.removeProperty('--ring');
    }
  }, [isPlatformConsole, name, primaryColor]);

  return null;
}
