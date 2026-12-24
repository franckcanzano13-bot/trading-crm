'use client';
/**
 * White-label (16 Dec 2026): the broker's logo, or its initials on the
 * broker's colour when no logo is configured. Replaces the hard-coded "TX".
 */
import { useState } from 'react';
import { useBrandStore, brandInitials } from '@/stores/brand-store';

const SIZES = { sm: 'w-7 h-7 text-[11px] rounded-md', md: 'w-9 h-9 text-[15px] rounded-md', lg: 'w-11 h-11 text-[18px] rounded-md' } as const;
const DOT_SIZES = { sm: 'h-1 w-1', md: 'h-1.5 w-1.5', lg: 'h-1.5 w-1.5' } as const;

export function BrandMark({ size = 'md' }: { size?: keyof typeof SIZES }) {
  const { name, logoUrl } = useBrandStore();
  const [broken, setBroken] = useState(false);
  if (logoUrl && !broken) {
    return (
      <img src={logoUrl} alt={name} onError={() => setBroken(true)}
        className={`${SIZES[size]} object-contain bg-white shrink-0`} referrerPolicy="no-referrer" />
    );
  }
  return (
    <div aria-hidden="true" className={`${SIZES[size]} bg-stone-950 flex items-center justify-center shrink-0 relative text-stone-50`}>
      <span className="font-serif font-medium leading-none tracking-tight">{brandInitials(name)}</span>
      <span className={`${DOT_SIZES[size]} absolute -bottom-0.5 -right-0.5 rounded-full bg-orange-500`} />
    </div>
  );
}

export function BrandName({ className = '' }: { className?: string }) {
  const name = useBrandStore((s) => s.name);
  return <span className={className}>{name}</span>;
}
