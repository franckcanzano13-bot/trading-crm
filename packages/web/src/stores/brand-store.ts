'use client';
/**
 * White-label (16 Dec 2026): the broker's brand, shown on every client screen.
 *
 * Loaded once per broker, from the domain (GET /tenant/resolve) or, when the
 * broker is known by id (Broker ID typed at login, ?tenant=, remembered id),
 * from GET /tenant/:id/branding. Until a broker is known the neutral defaults
 * are used. Values come from the broker's configuration: they are treated as
 * text (React escapes them) and the colour / logo are validated again here.
 */
import { create } from 'zustand';
import { apiFetch } from '@/lib/api';

export type PaymentMethodId = 'card' | 'bank' | 'crypto';
export type AccountCurrency = 'USD' | 'EUR';

export interface Brand {
  tenantId: string | null;
  name: string;
  logoUrl: string;
  primaryColor: string;
  website: string;
  supportEmail: string;
  supportPhone: string;
  // Which deposit methods the broker exposes on the trader deposit page.
  // "all" = default (card + bank + crypto). "none" = hide the block.
  depositMethods: 'all' | 'none' | PaymentMethodId[];
  defaultCurrency: AccountCurrency;
}

interface BrandingPayload {
  id: string;
  name: string;
  branding: {
    company_name?: string; logo_url?: string; primary_color?: string;
    website?: string; support_email?: string; support_phone?: string;
    deposit_methods?: string; default_currency?: string;
  } | null;
}

const DEFAULT_BRAND: Brand = {
  tenantId: null,
  name: 'Trading Platform',
  logoUrl: '',
  primaryColor: '',
  website: '',
  supportEmail: '',
  supportPhone: '',
  depositMethods: 'all',
  defaultCurrency: 'USD',
};

const VALID_METHODS: PaymentMethodId[] = ['card', 'bank', 'crypto'];
function parseDepositMethods(raw: string | undefined): Brand['depositMethods'] {
  if (!raw || raw === '') return 'all';
  if (raw === 'none') return 'none';
  const list = raw.split(',').map((s) => s.trim()).filter((s): s is PaymentMethodId => VALID_METHODS.includes(s as PaymentMethodId));
  if (list.length === 0) return 'all';
  if (list.length === VALID_METHODS.length) return 'all';
  return list;
}

const HEX = /^#[0-9a-fA-F]{6}$/;
const HTTPS = /^https:\/\/[^\s"'<>]+$/i;

export function brandFromPayload(p: BrandingPayload): Brand {
  const b = p.branding ?? {};
  return {
    tenantId: p.id,
    name: (b.company_name || p.name || DEFAULT_BRAND.name).trim(),
    logoUrl: b.logo_url && HTTPS.test(b.logo_url) ? b.logo_url : '',
    primaryColor: b.primary_color && HEX.test(b.primary_color) ? b.primary_color : '',
    website: b.website && HTTPS.test(b.website) ? b.website : '',
    supportEmail: b.support_email || '',
    supportPhone: b.support_phone || '',
    depositMethods: parseDepositMethods(b.deposit_methods),
    defaultCurrency: b.default_currency === 'EUR' ? 'EUR' : 'USD',
  };
}

/** "#2563eb" → "221 83% 53%" (the format of the --primary CSS variable). */
export function hexToHslVar(hex: string): string {
  const n = parseInt(hex.slice(1), 16);
  const r = ((n >> 16) & 255) / 255, g = ((n >> 8) & 255) / 255, b = (n & 255) / 255;
  const max = Math.max(r, g, b), min = Math.min(r, g, b);
  const l = (max + min) / 2;
  let h = 0, s = 0;
  if (max !== min) {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    h = max === r ? (g - b) / d + (g < b ? 6 : 0) : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
    h *= 60;
  }
  return `${Math.round(h)} ${Math.round(s * 100)}% ${Math.round(l * 100)}%`;
}

/** Two-letter mark from the brand name, used when the broker has no logo. */
export function brandInitials(name: string): string {
  // Letters, digits and accented Latin letters; anything else separates words.
  const words = name.replace(/[^A-Za-z0-9\u00C0-\u024F ]/g, ' ').split(/\s+/).filter(Boolean);
  const letters = words.length >= 2 ? words[0][0] + words[1][0] : (words[0] || 'TP').slice(0, 2);
  return letters.toUpperCase();
}

interface BrandState extends Brand {
  setBrand: (b: Brand) => void;
  loadForTenant: (tenantId: string) => Promise<void>;
}

export const useBrandStore = create<BrandState>((set, get) => ({
  ...DEFAULT_BRAND,
  setBrand: (b) => set(b),
  loadForTenant: async (tenantId) => {
    if (!tenantId || get().tenantId === tenantId) return;
    try {
      const p = await apiFetch<BrandingPayload>(`/api/v1/tenant/${encodeURIComponent(tenantId)}/branding`);
      if (p?.id) set(brandFromPayload(p));
    } catch {
      // Unknown or inactive broker: keep the neutral defaults.
    }
  },
}));
