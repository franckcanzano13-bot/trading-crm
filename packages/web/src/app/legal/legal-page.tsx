'use client';
// Phase 1.13 — Minimal renderer for the legal texts. The source of truth is
// docs/legal/*.md (drafts until counsel signs off); these pages embed the
// same text so the links in the registration form always resolve.
// White-label Phase 1 (28/12/2026): top back-link now shows the broker's own
// brand name (useBrandStore) instead of a hard-coded "TradeXLabel".
import type { ReactNode } from 'react';
import Link from 'next/link';
import { useBrandStore } from '@/stores/brand-store';

function renderMarkdown(md: string): ReactNode[] {
  const out: ReactNode[] = [];
  const lines = md.split('\n');
  let para: string[] = [];
  const flush = (key: number) => {
    if (para.length) {
      out.push(
        <p key={`p${key}`} className="text-[15px] leading-relaxed text-stone-700">
          {para.join(' ')}
        </p>,
      );
      para = [];
    }
  };
  lines.forEach((line, i) => {
    if (line.startsWith('# ')) {
      flush(i);
      out.push(
        <h1
          key={i}
          className="mb-6 font-serif text-4xl leading-tight tracking-tight text-stone-950 md:text-5xl"
        >
          {line.slice(2)}
        </h1>,
      );
    } else if (line.startsWith('## ')) {
      flush(i);
      out.push(
        <h2
          key={i}
          className="mb-3 mt-10 font-serif text-xl tracking-tight text-stone-950"
        >
          {line.slice(3)}
        </h2>,
      );
    } else if (line.startsWith('- ')) {
      flush(i);
      out.push(
        <li
          key={i}
          className="ml-5 list-disc text-[15px] leading-relaxed text-stone-700"
        >
          {line.slice(2)}
        </li>,
      );
    } else if (line.trim() === '') flush(i);
    else para.push(line);
  });
  flush(lines.length);
  return out;
}

export function LegalPage({ markdown }: { markdown: string }) {
  const brandName = useBrandStore((s) => s.name);
  const isDraft = /DRAFT/.test(markdown);
  return (
    <main className="min-h-screen bg-stone-50 px-4 py-16 text-stone-950 antialiased">
      <article className="mx-auto max-w-2xl">
        <div className="mb-8">
          <Link
            href="/"
            className="text-xs font-semibold uppercase tracking-[0.25em] text-orange-600 hover:text-orange-700"
          >
            ← {brandName}
          </Link>
        </div>
        {isDraft && (
          <div className="mb-10 rounded-lg border border-orange-200 bg-orange-50 px-4 py-3 text-xs text-orange-900">
            Draft text pending legal review. Not yet binding.
          </div>
        )}
        <div className="space-y-3">
          {renderMarkdown(markdown.replace(/\[\[LAWYER:[^\]]*\]\]/g, ''))}
        </div>
        <div className="mt-12 border-t border-stone-200 pt-6">
          <Link
            href="/"
            className="text-xs font-semibold text-orange-600 hover:text-orange-700"
          >
            ← Back
          </Link>
        </div>
      </article>
    </main>
  );
}
