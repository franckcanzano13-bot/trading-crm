'use client';
/**
 * White-label (16 Dec 2026): the broker's logo, or its initials on the
 * broker's colour when no logo is configured. Replaces the hard-coded "TX".
 */
import { useState } from 'react';
import { useBrandStore, brandInitials } from '@/stores/brand-store';

const SIZES = { sm: 'w-7 h-7 text-[10px] rounded-lg', md: 'w-9 h-9 text-xs rounded-xl', lg: 'w-11 h-11 text-sm rounded-xl' } as const;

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
    <div aria-hidden="true" className={`${SIZES[size]} bg-primary flex items-center justify-center shrink-0 shadow-lg shadow-primary/20`}>
      <span className="font-black text-primary-foreground tracking-tight">{brandInitials(name)}</span>
    </div>
  );
}

export function BrandName({ className = '' }: { className?: string }) {
  const name = useBrandStore((s) => s.name);
  return <span className={className}>{name}</span>;
}
