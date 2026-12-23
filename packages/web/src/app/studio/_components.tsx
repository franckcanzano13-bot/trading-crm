'use client';
import React from 'react';
import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';

export function cn(...i: ClassValue[]) { return twMerge(clsx(i)); }

/* ────────────────────────── formatting ────────────────────────── */
export const fmt = {
  usd: (n: number, max = 0) => '$' + n.toLocaleString('fr-FR', { maximumFractionDigits: max }),
  num: (n: number, max = 0) => n.toLocaleString('fr-FR', { maximumFractionDigits: max }),
  compact: (n: number) => '$' + Intl.NumberFormat('fr-FR', { notation: 'compact', maximumFractionDigits: 1 }).format(n),
  pct: (n: number) => (n > 0 ? '+' : '') + n.toFixed(1) + '%',
};

/* ────────────────────────── icons ────────────────────────── */
const S = 1.75;
const ICONS: Record<string, React.ReactNode> = {
  search: <><circle cx="11" cy="11" r="7" /><path d="M21 21l-4.3-4.3" /></>,
  bell: <><path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9" /><path d="M10.3 21a1.94 1.94 0 0 0 3.4 0" /></>,
  plus: <path d="M12 5v14M5 12h14" />,
  phone: <path d="M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1 1 .4 1.9.7 2.8a2 2 0 0 1-.5 2.1L8.1 9.9a16 16 0 0 0 6 6l1.3-1.3a2 2 0 0 1 2.1-.4c.9.3 1.8.6 2.8.7a2 2 0 0 1 1.8 2z" />,
  mail: <><rect x="2" y="4" width="20" height="16" rx="2" /><path d="M22 7l-10 7L2 7" /></>,
  chat: <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />,
  grid: <><rect x="3" y="3" width="7" height="7" rx="1.5" /><rect x="14" y="3" width="7" height="7" rx="1.5" /><rect x="3" y="14" width="7" height="7" rx="1.5" /><rect x="14" y="14" width="7" height="7" rx="1.5" /></>,
  users: <><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" /><circle cx="9" cy="7" r="4" /><path d="M23 21v-2a4 4 0 0 0-3-3.9M16 3.1a4 4 0 0 1 0 7.8" /></>,
  kanban: <><rect x="3" y="4" width="5" height="16" rx="1.2" /><rect x="10" y="4" width="5" height="10" rx="1.2" /><rect x="17" y="4" width="4" height="7" rx="1.2" /></>,
  bars: <path d="M12 20V10M18 20V4M6 20v-6" />,
  gear: <><circle cx="12" cy="12" r="3" /><path d="M19.4 15a1.6 1.6 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.6 1.6 0 0 0-2.7 1.1V21a2 2 0 0 1-4 0v-.1A1.6 1.6 0 0 0 7 19.4a1.6 1.6 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.6 1.6 0 0 0-1.1-2.7H1a2 2 0 0 1 0-4h.1A1.6 1.6 0 0 0 4.6 7a1.6 1.6 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1A1.6 1.6 0 0 0 10 4.6V4a2 2 0 0 1 4 0v.1a1.6 1.6 0 0 0 2.7 1.1 1.6 1.6 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.6 1.6 0 0 0 1.1 2.7h.1a2 2 0 0 1 0 4h-.1a1.6 1.6 0 0 0-1.5 1z" /></>,
  filter: <path d="M22 3H2l8 9.5V19l4 2v-8.5z" />,
  columns: <><rect x="3" y="4" width="18" height="16" rx="2" /><path d="M12 4v16" /></>,
  down: <path d="M6 9l6 6 6-6" />,
  right: <path d="M9 6l6 6-6 6" />,
  left: <path d="M15 6l-6 6 6 6" />,
  dots: <><circle cx="5" cy="12" r="1.3" /><circle cx="12" cy="12" r="1.3" /><circle cx="19" cy="12" r="1.3" /></>,
  shield: <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />,
  shieldcheck: <><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" /><path d="M9 12l2 2 4-4" /></>,
  zap: <path d="M13 2L3 14h7l-1 8 10-12h-7z" />,
  calendar: <><rect x="3" y="4" width="18" height="18" rx="2" /><path d="M16 2v4M8 2v4M3 10h18" /></>,
  ticket: <path d="M3 7a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v3a2 2 0 0 0 0 4v3a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-3a2 2 0 0 0 0-4z" />,
  megaphone: <><path d="M3 11l15-5v12L3 13z" /><path d="M3 11v3a4 4 0 0 0 4 4" /></>,
  gift: <><rect x="3" y="8" width="18" height="4" rx="1" /><path d="M20 12v9H4v-9M12 21V8M12 8a3 3 0 1 0-3-3 3 3 0 0 0 3 3zM12 8a3 3 0 1 1 3-3 3 3 0 0 1-3 3z" /></>,
  coins: <><ellipse cx="9" cy="7" rx="6" ry="3" /><path d="M3 7v5c0 1.7 2.7 3 6 3s6-1.3 6-3V7" /><path d="M9 15c0 1.7 2.7 3 6 3s6-1.3 6-3v-5c0-1.4-1.9-2.6-4.5-2.9" /></>,
  login: <path d="M15 3h4a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-4M10 17l5-5-5-5M15 12H3" />,
  sparkles: <path d="M12 3l1.6 4.4L18 9l-4.4 1.6L12 15l-1.6-4.4L6 9l4.4-1.6zM19 14l.8 2 2 .8-2 .8-.8 2-.8-2-2-.8 2-.8z" />,
  up: <path d="M12 19V5M6 11l6-6 6 6" />,
  trendup: <><path d="M23 6l-9.5 9.5-5-5L1 18" /><path d="M17 6h6v6" /></>,
  trenddown: <><path d="M23 18l-9.5-9.5-5 5L1 6" /><path d="M17 18h6v-6" /></>,
  check: <path d="M20 6L9 17l-5-5" />,
  x: <path d="M18 6L6 18M6 6l12 12" />,
  globe: <><circle cx="12" cy="12" r="9" /><path d="M3 12h18M12 3a14 14 0 0 1 0 18 14 14 0 0 1 0-18z" /></>,
  star: <path d="M12 3l2.9 5.9 6.5.9-4.7 4.6 1.1 6.5L12 18.8 6.1 21.9l1.1-6.5L2.5 9.8l6.5-.9z" />,
  clock: <><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3.5 2" /></>,
  download: <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M7 10l5 5 5-5M12 15V3" />,
  command: <path d="M9 9V6a3 3 0 1 0-3 3h12a3 3 0 1 0-3-3v12a3 3 0 1 0 3-3H6a3 3 0 1 0 3 3z" />,
  sun: <><circle cx="12" cy="12" r="4" /><path d="M12 2v2M12 20v2M4 12H2M22 12h-2M5.6 5.6L4.2 4.2M19.8 19.8l-1.4-1.4M5.6 18.4l-1.4 1.4M19.8 4.2l-1.4 1.4" /></>,
  moon: <path d="M21 12.8A9 9 0 1 1 11.2 3 7 7 0 0 0 21 12.8z" />,
  flame: <path d="M8.5 14.5A2.5 2.5 0 0 0 11 12c0-1.4-.5-2-1-3-1-2.1-.2-4 2-6 .5 2.5 2 4.9 4 6.5s3 3.5 3 5.5a7 7 0 1 1-14 0c0-1.2.4-2.3 1-3a2.5 2.5 0 0 0 2.5 2.5z" />,
  link: <path d="M10 13a5 5 0 0 0 7 0l3-3a5 5 0 0 0-7-7l-1 1M14 11a5 5 0 0 0-7 0l-3 3a5 5 0 0 0 7 7l1-1" />,
  eye: <><path d="M1 12s4-7 11-7 11 7 11 7-4 7-11 7-11-7-11-7z" /><circle cx="12" cy="12" r="3" /></>,
  edit: <path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7M18.5 2.5a2.1 2.1 0 0 1 3 3L12 15l-4 1 1-4z" />,
  building: <><path d="M3 21h18M5 21V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v16" /><path d="M9 7h.01M15 7h.01M9 11h.01M15 11h.01M9 15h.01M15 15h.01" /></>,
  layers: <path d="M12 2L2 7l10 5 10-5zM2 17l10 5 10-5M2 12l10 5 10-5" />,
  menu: <path d="M3 6h18M3 12h18M3 18h18" />,
  send: <path d="M22 2L11 13M22 2l-7 20-4-9-9-4z" />,
  paperclip: <path d="M21.4 11L12.3 20a5 5 0 0 1-7-7l9.2-9.2a3 3 0 0 1 4.2 4.2l-9.2 9.2a1 1 0 0 1-1.4-1.4l8.5-8.5" />,
  dollar: <path d="M12 1v22M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6" />,
  pulse: <path d="M22 12h-4l-3 9L9 3l-3 9H2" />,
  whatsapp: <path d="M12 2a10 10 0 0 0-8.6 15l-1.3 4.7 4.8-1.3A10 10 0 1 0 12 2zM8 8c.3-.6.6-.6.9-.6h.6c.2 0 .5 0 .7.5l.9 2c.1.3.1.5 0 .7l-.5.6c-.2.2-.3.4-.1.7a6 6 0 0 0 2.8 2.5c.3.1.5.1.7-.1l.6-.7c.2-.3.4-.2.7-.1l1.9 1c.3.1.4.3.4.5 0 .9-.9 1.7-1.3 1.8-.4.1-1.6.3-3.7-.8A9 9 0 0 1 8 9.2c-.3-.4-.3-.9 0-1.2z" />,
  telegram: <path d="M22 3L2 11l6 2 2 6 3-4 5 4z" />,
};
export function Icon({ name, size = 18, className, strokeWidth = S }: { name: string; size?: number; className?: string; strokeWidth?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor"
      strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden>
      {ICONS[name] ?? null}
    </svg>
  );
}

/* ────────────────────────── primitives ────────────────────────── */
export function Panel({ className, children, pad = true }: { className?: string; children: React.ReactNode; pad?: boolean }) {
  return <div className={cn('rounded-2xl border border-border bg-card shadow-[0_1px_2px_rgba(0,0,0,0.04)] dark:shadow-none', pad && 'p-5', className)}>{children}</div>;
}

/** `cc` is an ISO country code ("FR"), shown as a small chip: no flag emoji (Windows renders them as boxed letters). */
export function Avatar({ initials, color, cc, size = 36, online }: { initials: string; color: string; cc?: string; size?: number; online?: boolean }) {
  return (
    <span className="relative inline-flex shrink-0 items-center justify-center rounded-full font-semibold text-white"
      style={{ width: size, height: size, fontSize: size * 0.36, background: `linear-gradient(135deg, ${color}, ${color}cc)` }}>
      {initials}
      {cc && <span className="absolute -bottom-1 -right-1.5 rounded px-1 py-px font-semibold leading-none tracking-wide bg-card text-muted-foreground ring-1 ring-border" style={{ fontSize: Math.max(8, Math.round(size * 0.18)) }}>{cc}</span>}
      {online != null && <span className={cn('absolute -right-0 -top-0 h-2.5 w-2.5 rounded-full ring-2 ring-card', online ? 'bg-emerald-500' : 'bg-zinc-400')} />}
    </span>
  );
}

export function Pill({ label, color, soft, dot, className }: { label: string; color: string; soft: string; dot?: boolean; className?: string }) {
  return (
    <span className={cn('inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium', className)} style={{ color, background: soft }}>
      {dot && <span className="h-1.5 w-1.5 rounded-full" style={{ background: color }} />}
      {label}
    </span>
  );
}

export function Segmented<T extends string>({ value, onChange, options }: { value: T; onChange: (v: T) => void; options: { v: T; label: string }[] }) {
  return (
    <div className="inline-flex rounded-xl bg-muted p-1 text-xs font-medium">
      {options.map((o) => (
        <button key={o.v} onClick={() => onChange(o.v)}
          className={cn('rounded-lg px-3 py-1.5 transition-colors', value === o.v ? 'bg-card text-foreground shadow-sm' : 'text-muted-foreground hover:text-foreground')}>
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function RiskMeter({ value, size = 44 }: { value: number; size?: number }) {
  const color = value >= 75 ? '#f43f5e' : value >= 50 ? '#f59e0b' : '#10b981';
  const r = size / 2 - 4, c = 2 * Math.PI * r, off = c * (1 - value / 100);
  return (
    <span className="relative inline-flex items-center justify-center" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90">
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="hsl(var(--muted))" strokeWidth="4" />
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={color} strokeWidth="4" strokeLinecap="round" strokeDasharray={c} strokeDashoffset={off} />
      </svg>
      <span className="absolute text-[11px] font-bold tabular-nums" style={{ color }}>{value}</span>
    </span>
  );
}

export function Progress({ value, color = 'hsl(var(--primary))', track }: { value: number; color?: string; track?: string }) {
  return (
    <div className="h-1.5 w-full overflow-hidden rounded-full" style={{ background: track ?? 'hsl(var(--muted))' }}>
      <div className="h-full rounded-full transition-all" style={{ width: `${Math.min(100, value)}%`, background: color }} />
    </div>
  );
}

/* ────────────────────────── charts (pure SVG) ────────────────────────── */
export function Sparkline({ data, color = 'hsl(var(--primary))', width = 120, height = 36, fill = true }: { data: number[]; color?: string; width?: number; height?: number; fill?: boolean }) {
  const min = Math.min(...data), max = Math.max(...data), span = max - min || 1;
  const pts = data.map((d, i) => [(i / (data.length - 1)) * width, height - 3 - ((d - min) / span) * (height - 6)]);
  const line = pts.map((p, i) => (i ? 'L' : 'M') + p[0].toFixed(1) + ' ' + p[1].toFixed(1)).join(' ');
  const id = React.useId();
  return (
    <svg width={width} height={height} className="overflow-visible">
      {fill && <>
        <defs><linearGradient id={id} x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor={color} stopOpacity="0.28" /><stop offset="100%" stopColor={color} stopOpacity="0" /></linearGradient></defs>
        <path d={`${line} L ${width} ${height} L 0 ${height} Z`} fill={`url(#${id})`} />
      </>}
      <path d={line} fill="none" stroke={color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function AreaChart({ a, b, labels, height = 220 }: { a: number[]; b: number[]; labels: string[]; height?: number }) {
  const W = 680, H = height, padB = 26, padL = 4;
  const all = [...a, ...b]; const max = Math.max(...all) * 1.15, min = 0, span = max - min || 1;
  const x = (i: number) => padL + (i / (a.length - 1)) * (W - padL * 2);
  const y = (v: number) => H - padB - ((v - min) / span) * (H - padB - 10);
  const path = (d: number[]) => d.map((v, i) => (i ? 'L' : 'M') + x(i).toFixed(1) + ' ' + y(v).toFixed(1)).join(' ');
  const area = (d: number[]) => `${path(d)} L ${x(d.length - 1)} ${H - padB} L ${x(0)} ${H - padB} Z`;
  const ia = React.useId(), ib = React.useId();
  const ticks = [0, 0.25, 0.5, 0.75, 1].map((t) => min + t * span);
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="w-full" style={{ height }}>
      <defs>
        <linearGradient id={ia} x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="hsl(var(--primary))" stopOpacity="0.30" /><stop offset="100%" stopColor="hsl(var(--primary))" stopOpacity="0" /></linearGradient>
        <linearGradient id={ib} x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#f43f5e" stopOpacity="0.18" /><stop offset="100%" stopColor="#f43f5e" stopOpacity="0" /></linearGradient>
      </defs>
      {ticks.map((t, i) => <line key={i} x1={padL} x2={W - padL} y1={y(t)} y2={y(t)} stroke="hsl(var(--border))" strokeWidth="1" strokeDasharray="3 5" />)}
      <path d={area(b)} fill={`url(#${ib})`} /><path d={area(a)} fill={`url(#${ia})`} />
      <path d={path(b)} fill="none" stroke="#f43f5e" strokeWidth="2" strokeLinecap="round" />
      <path d={path(a)} fill="none" stroke="hsl(var(--primary))" strokeWidth="2.5" strokeLinecap="round" />
      {a.map((v, i) => i % 2 === 0 && <text key={i} x={x(i)} y={H - 8} textAnchor="middle" className="fill-muted-foreground" style={{ fontSize: 10 }}>{labels[i]}</text>)}
    </svg>
  );
}

export function Donut({ data, size = 170 }: { data: { value: number; color: string; label?: string }[]; size?: number }) {
  const total = data.reduce((s, d) => s + d.value, 0) || 1;
  const r = size / 2 - 14, c = 2 * Math.PI * r; let acc = 0;
  return (
    <svg width={size} height={size} className="-rotate-90">
      <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="hsl(var(--muted))" strokeWidth="14" />
      {data.map((d, i) => {
        const len = (d.value / total) * c, dash = `${len} ${c - len}`, off = -acc; acc += len;
        return <circle key={i} cx={size / 2} cy={size / 2} r={r} fill="none" stroke={d.color} strokeWidth="14" strokeDasharray={dash} strokeDashoffset={off} strokeLinecap="butt" />;
      })}
    </svg>
  );
}

export function Bars({ data, height = 120 }: { data: { label: string; value: number; color: string }[]; height?: number }) {
  const max = Math.max(...data.map((d) => d.value)) || 1;
  return (
    <div className="flex items-end gap-2" style={{ height }}>
      {data.map((d, i) => (
        <div key={i} className="flex flex-1 flex-col items-center gap-2">
          <div className="flex w-full flex-1 items-end"><div className="w-full rounded-t-md transition-all" style={{ height: `${(d.value / max) * 100}%`, background: d.color }} /></div>
          <span className="text-[10px] text-muted-foreground">{d.label}</span>
        </div>
      ))}
    </div>
  );
}
