'use client';
/**
 * White-label (16 Dec 2026): finds the broker and applies its brand (name in
 * the tab title, primary colour) to the whole app. The superadmin console is
 * TradeXLabel's own and keeps the platform brand.
 *
 * White-label Phase 1 (28/12/2026): also swaps the browser-tab favicon for
 * the broker's logo. Without this, traders see our icon in their tab even
 * though everything else is branded.
 */
import { useEffect } from 'react';
import { usePathname } from 'next/navigation';
import { apiFetch } from '@/lib/api';
import { useAuthStore } from '@/stores/auth-store';
import { useBrandStore, brandFromPayload, hexToHslVar } from '@/stores/brand-store';

const TENANT_KEY = 'tradexlabel-tenant';
const FAVICON_ID = 'brand-favicon';

export function BrandInitializer() {
  const pathname = usePathname() || '/';
  const isPlatformConsole = pathname.startsWith('/superadmin');
  const authTenantId = useAuthStore((s) => s.tenantId);
  const { name, logoUrl, primaryColor, setBrand, loadForTenant } = useBrandStore();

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

  // 3. Dynamic favicon. We inject or remove our own <link rel="icon"> by id,
  // leaving the baked-in <head> links alone when no broker logo is known.
  useEffect(() => {
    if (isPlatformConsole) return;
    const head = document.head;
    const existing = head.querySelector<HTMLLinkElement>(`#${FAVICON_ID}`);
    if (!logoUrl) {
      if (existing) existing.remove();
      return;
    }
    const link = existing ?? document.createElement('link');
    link.id = FAVICON_ID;
    link.rel = 'icon';
    link.href = logoUrl;
    link.type = /\.svg(\?|$)/i.test(logoUrl) ? 'image/svg+xml'
      : /\.png(\?|$)/i.test(logoUrl) ? 'image/png'
      : /\.ico(\?|$)/i.test(logoUrl) ? 'image/x-icon'
      : /\.(jpe?g)(\?|$)/i.test(logoUrl) ? 'image/jpeg'
      : /\.webp(\?|$)/i.test(logoUrl) ? 'image/webp'
      : '';
    if (!existing) head.appendChild(link);
  }, [isPlatformConsole, logoUrl]);

  return null;
}
