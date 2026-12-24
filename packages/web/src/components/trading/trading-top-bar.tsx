'use client';
/**
 * Terminal top bar (17 Dec 2026): instrument search and the live-feed status.
 * The account figures live in the account bar at the bottom (updated with
 * live prices); the theme and language switches are in the navigation rail.
 */
import { tr } from '@/lib/tr';
import { useState } from 'react';
import { useTradingStore } from '@/stores/trading-store';

export function TradingTopBar() {
  const [search, setSearch] = useState('');
  const instruments = useTradingStore((s) => s.instruments);
  const setSelectedSymbol = useTradingStore((s) => s.setSelectedSymbol);

  const searchResults = search.length > 0
    ? instruments.filter(
        (i) => i.symbol.toLowerCase().includes(search.toLowerCase()) || i.display_name.toLowerCase().includes(search.toLowerCase())
      ).slice(0, 6)
    : [];

  return (
    <div className="h-12 md:h-16 surface-topbar border-b border-border flex items-center px-2 md:px-4 shrink-0 no-select gap-2 md:gap-4">
      <div className="relative w-full max-w-[220px] md:w-72 md:max-w-none">
        <svg className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" fill="none" viewBox="0 0 24 24" stroke="currentColor">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
        </svg>
        <input
          type="text"
          placeholder={tr('Search instruments...')}
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          onBlur={() => setTimeout(() => setSearch(''), 200)}
          className="w-full bg-secondary/40 rounded-md text-sm pl-9 pr-3 py-1.5 text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-1 focus:ring-orange-500/50 focus:border-orange-500/40 border border-border transition-colors"
        />
        {searchResults.length > 0 && (
          <div className="absolute top-full left-0 right-0 mt-1 bg-card border border-border rounded-md z-50 overflow-hidden shadow-sm">
            {searchResults.map((inst) => (
              <button
                key={inst.symbol}
                onMouseDown={() => {
                  setSelectedSymbol(inst.symbol);
                  setSearch('');
                }}
                className="w-full flex items-center justify-between gap-2 px-3 py-2 hover:bg-secondary transition-colors text-left"
              >
                <span className="font-serif text-[15px] tracking-tight">{inst.display_name}</span>
                <span className="text-[10px] font-semibold uppercase tracking-[0.18em] text-muted-foreground">{inst.symbol}</span>
              </button>
            ))}
          </div>
        )}
      </div>

      <div className="flex-1" />

      <div className="flex items-center gap-2 text-[10px] font-semibold uppercase tracking-[0.22em] text-muted-foreground shrink-0" title={tr('Live prices')}>
        <span className="w-1.5 h-1.5 rounded-full bg-buy pulse-live" />
        <span className="hidden md:inline">{tr('Live prices')}</span>
      </div>
    </div>
  );
}
