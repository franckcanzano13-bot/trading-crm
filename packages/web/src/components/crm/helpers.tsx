import { tr } from '@/lib/tr';
import type { LucideIcon } from 'lucide-react';
import { COUNTRY_BY_CODE } from './countries';
// ════════════════════════════════════════════
// CRM HELPERS & ICONS
// ════════════════════════════════════════════
export const fmt = (n: number | string) =>
  `$${(Number(n) / 100).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

export const fmtDate = (d: string | null) =>
  d ? new Date(d).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }) : '—';

export const fmtTime = (d: string | null) =>
  d ? new Date(d).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' }) : '—';

export const ago = (d: string) => {
  const ms = Date.now() - new Date(d).getTime();
  const m = Math.floor(ms / 60000);
  if (m < 1) return tr('Just now');
  if (m < 60) return tr('{n}m ago', { n: m });
  const h = Math.floor(m / 60);
  if (h < 24) return tr('{n}h ago', { n: h });
  const days = Math.floor(h / 24);
  return days === 1 ? tr('Yesterday') : tr('{n}d ago', { n: days });
};

export const initials = (fn: string, ln: string) =>
  `${fn[0] || ''}${ln[0] || ''}`.toUpperCase();

// Warm palette (orange & white brand, 23 Dec 2026): deep enough for white initials.
export const AVATAR_COLORS = [
  'bg-orange-500', 'bg-amber-600', 'bg-emerald-600', 'bg-rose-500', 'bg-teal-600',
  'bg-lime-600', 'bg-stone-500', 'bg-pink-500', 'bg-red-500', 'bg-yellow-600',
];

export const avatarColor = (id: string) => AVATAR_COLORS[id.charCodeAt(0) % AVATAR_COLORS.length];

// Lead stages run warm -> green as a lead progresses; each stays distinct.
// Text is dark on white and the -400 tone in dark mode.
export const STATUS_CONFIG: Record<string, { label: string; color: string; bg: string; dot: string }> = {
  NEW: { get label() { return tr('New'); }, color: 'text-primary', bg: 'bg-primary/10 border-primary/25', dot: 'bg-primary' },
  CONTACTED: { get label() { return tr('Contacted'); }, color: 'text-amber-700 dark:text-amber-400', bg: 'bg-amber-500/10 border-amber-500/25', dot: 'bg-amber-500' },
  INTERESTED: { get label() { return tr('Interested'); }, color: 'text-lime-700 dark:text-lime-400', bg: 'bg-lime-500/10 border-lime-500/25', dot: 'bg-lime-600' },
  DEMO: { get label() { return tr('Demo'); }, color: 'text-teal-700 dark:text-teal-400', bg: 'bg-teal-500/10 border-teal-500/25', dot: 'bg-teal-600' },
  FTD: { get label() { return tr('FTD'); }, color: 'text-emerald-700 dark:text-emerald-400', bg: 'bg-emerald-500/10 border-emerald-500/25', dot: 'bg-emerald-600' },
  CONVERTED: { get label() { return tr('Converted'); }, color: 'text-green-700 dark:text-green-400', bg: 'bg-green-500/10 border-green-500/25', dot: 'bg-green-600' },
  LOST: { get label() { return tr('Lost'); }, color: 'text-rose-600 dark:text-rose-400', bg: 'bg-rose-500/10 border-rose-500/25', dot: 'bg-rose-600' },
  DO_NOT_CALL: { get label() { return tr('DNC'); }, color: 'text-stone-600 dark:text-stone-400', bg: 'bg-stone-500/10 border-stone-500/25', dot: 'bg-stone-500' },
};

export const PRIORITY_CONFIG: Record<string, { label: string; color: string; bg: string }> = {
  LOW: { get label() { return tr('Low'); }, color: 'text-stone-600 dark:text-stone-400', bg: 'bg-stone-500/10' },
  MEDIUM: { get label() { return tr('Medium'); }, color: 'text-teal-700 dark:text-teal-400', bg: 'bg-teal-500/10' },
  HIGH: { get label() { return tr('High'); }, color: 'text-orange-700 dark:text-orange-400', bg: 'bg-orange-500/10' },
  VIP: { get label() { return tr('VIP'); }, color: 'text-yellow-700 dark:text-yellow-300', bg: 'bg-yellow-500/15' },
};

/** True when `code` is a known ISO-3166-1 alpha-2 code (or the "UK" alias). */
export const hasCountry = (code?: string | null): code is string => !!code && !!COUNTRY_BY_CODE[code];

// Country shown as a neutral ISO-code chip ("FR"), never as a flag emoji:
// Windows renders flag emojis as boxed letter pairs.
export const CountryCode = ({ code, className = '' }: { code?: string | null; className?: string }) =>
  hasCountry(code) ? (
    <span title={COUNTRY_BY_CODE[code].name}
      className={`inline-flex items-center px-1.5 py-0.5 rounded-md bg-secondary text-[10px] font-semibold leading-none text-muted-foreground tracking-wide ${className}`}>
      {code}
    </span>
  ) : null;

// KPI tile: white card, icon in a tinted chip. Orange by default; green for
// money in / success, amber for pending, red for overdue / money out.
const KPI_TINTS = {
  primary: 'bg-primary/10 text-primary',
  green: 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400',
  amber: 'bg-amber-500/10 text-amber-600 dark:text-amber-400',
  red: 'bg-red-500/10 text-red-600 dark:text-red-400',
} as const;
export type KpiTint = keyof typeof KPI_TINTS;

export const KpiTile = ({ label, value, icon: KpiIcon, tint = 'primary' }: { label: string; value: string; icon: LucideIcon; tint?: KpiTint }) => (
  <div className="card-modern px-5 py-4">
    <div className="flex items-center justify-between gap-2">
      <span className="text-[10px] text-muted-foreground font-semibold uppercase tracking-wider">{label}</span>
      <span className={`w-9 h-9 shrink-0 rounded-xl flex items-center justify-center ${KPI_TINTS[tint]}`}>
        <KpiIcon className="w-4 h-4" aria-hidden />
      </span>
    </div>
    <div className="text-2xl font-bold mt-2 tabular">{value}</div>
  </div>
);

// Icons as inline SVG components
export const Icon = ({ d, size = 16 }: { d: string; size?: number }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round"><path d={d} /></svg>
);
export const PhoneIcon = () => <Icon d="M22 16.92v3a2 2 0 01-2.18 2 19.79 19.79 0 01-8.63-3.07 19.5 19.5 0 01-6-6 19.79 19.79 0 01-3.07-8.67A2 2 0 014.11 2h3a2 2 0 012 1.72c.127.96.361 1.903.7 2.81a2 2 0 01-.45 2.11L8.09 9.91a16 16 0 006 6l1.27-1.27a2 2 0 012.11-.45c.907.339 1.85.573 2.81.7A2 2 0 0122 16.92z" />;
export const MailIcon = () => <Icon d="M4 4h16c1.1 0 2 .9 2 2v12c0 1.1-.9 2-2 2H4c-1.1 0-2-.9-2-2V6c0-1.1.9-2 2-2zM22 6l-10 7L2 6" />;
export const CloseIcon = () => <Icon d="M18 6L6 18M6 6l12 12" />;
export const SearchIcon = () => <Icon d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />;
export const PlusIcon = () => <Icon d="M12 5v14M5 12h14" />;
