import Link from 'next/link';
import type { ReactNode } from 'react';
import {
  ArrowUpRight,
  Check,
  Minus,
  Plus,
  TrendingUp,
  TrendingDown,
} from 'lucide-react';

/* ============================================================
   TradeXLabel — Presentation page
   Editorial / asymmetric layout. Orange accent on warm neutral.
   ============================================================ */

function Nav() {
  return (
    <header className="sticky top-0 z-50 border-b border-stone-200 bg-stone-50/80 backdrop-blur">
      <div className="mx-auto flex h-16 max-w-[1400px] items-center justify-between px-6">
        <Link href="/" className="flex items-center gap-2.5">
          <span className="relative inline-flex h-7 w-7 items-center justify-center rounded-md bg-stone-950 text-stone-50">
            <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2.5">
              <path d="M4 18L10 10L14 14L20 6" strokeLinecap="round" strokeLinejoin="round" />
              <circle cx="20" cy="6" r="1.5" fill="#ea580c" stroke="#ea580c" />
            </svg>
          </span>
          <span className="text-[15px] font-semibold tracking-tight text-stone-950">
            TradeXLabel
          </span>
        </Link>

        <nav className="hidden items-center gap-8 text-sm text-stone-600 md:flex">
          <a href="#product" className="hover:text-stone-950">Produit</a>
          <a href="#platform" className="hover:text-stone-950">Plateforme</a>
          <a href="#numbers" className="hover:text-stone-950">Chiffres</a>
          <a href="#faq" className="hover:text-stone-950">FAQ</a>
        </nav>

        <div className="flex items-center gap-3">
          <Link
            href="/login"
            className="hidden text-sm font-medium text-stone-700 hover:text-stone-950 sm:block"
          >
            Se connecter
          </Link>
          <Link
            href="/login"
            className="inline-flex items-center gap-1.5 rounded-full bg-stone-950 px-4 py-2 text-sm font-medium text-stone-50 transition hover:bg-stone-800"
          >
            Demander un accès
            <ArrowUpRight className="h-3.5 w-3.5" />
          </Link>
        </div>
      </div>
    </header>
  );
}

function Hero() {
  return (
    <section className="relative overflow-hidden">
      <div
        aria-hidden
        className="pointer-events-none absolute -right-40 -top-40 h-[600px] w-[600px] rounded-full opacity-[0.07]"
        style={{
          background:
            'radial-gradient(closest-side, #ea580c 0%, transparent 70%)',
        }}
      />

      <div className="mx-auto max-w-[1400px] px-6 pb-20 pt-16 md:pt-24">
        <div className="grid items-end gap-10 md:grid-cols-12 md:gap-14">
          <div className="md:col-span-7">
            <div className="mb-8 inline-flex items-center gap-2 rounded-full border border-stone-300 bg-white/70 py-1 pl-1.5 pr-3.5 text-xs text-stone-700">
              <span className="rounded-full bg-orange-600 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-white">
                v2.0
              </span>
              <span>Nouvelle génération — disponible 2026</span>
            </div>

            <h1 className="font-serif text-[clamp(44px,7vw,92px)] font-normal leading-[0.95] tracking-[-0.03em] text-stone-950">
              L&rsquo;infrastructure
              <br />
              des courtiers
              <br />
              <span className="italic text-orange-600">modernes</span>.
            </h1>

            <p className="mt-8 max-w-xl text-lg leading-relaxed text-stone-600">
              Une plateforme complète pour lancer, exploiter et faire croître un
              broker white-label. Trading temps réel, CRM, conformité, back-office —
              dans un seul produit, pensé comme un seul produit.
            </p>

            <div className="mt-10 flex flex-wrap items-center gap-4">
              <Link
                href="/login"
                className="inline-flex items-center gap-2 rounded-full bg-orange-600 px-6 py-3 text-[15px] font-medium text-white transition hover:bg-orange-700"
              >
                Démarrer l&rsquo;essai
                <ArrowUpRight className="h-4 w-4" />
              </Link>
              <a
                href="#product"
                className="inline-flex items-center gap-2 text-[15px] font-medium text-stone-900 hover:text-orange-600"
              >
                Voir la plateforme
                <span className="text-orange-600">→</span>
              </a>
            </div>

            <div className="mt-14 grid grid-cols-3 gap-6 border-t border-stone-200 pt-8 text-sm">
              <StatMini k="Latence" v="12 ms" sub="p99 ordre→exec" />
              <StatMini k="Instruments" v="180+" sub="FX · métaux · crypto" />
              <StatMini k="Uptime" v="99.99%" sub="moteur de prix" />
            </div>
          </div>

          <div className="relative md:col-span-5">
            <HeroCrmCard />
          </div>
        </div>
      </div>
    </section>
  );
}

function StatMini({ k, v, sub }: { k: string; v: string; sub: string }) {
  return (
    <div>
      <div className="text-xs uppercase tracking-wider text-stone-500">{k}</div>
      <div className="mt-1.5 font-serif text-3xl tracking-tight text-stone-950">
        {v}
      </div>
      <div className="mt-0.5 text-xs text-stone-500">{sub}</div>
    </div>
  );
}

function HeroCrmCard() {
  return (
    <div className="relative">
      <div className="absolute -top-8 left-6 z-20 flex items-center gap-2 rounded-xl border border-stone-200 bg-white px-3 py-2 shadow-[0_8px_24px_-12px_rgba(0,0,0,0.15)]">
        <span className="relative flex h-2 w-2">
          <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-75" />
          <span className="relative inline-flex h-2 w-2 rounded-full bg-emerald-500" />
        </span>
        <span className="text-xs font-medium text-stone-700">42 clients en ligne</span>
      </div>

      <div className="relative overflow-hidden rounded-2xl border border-stone-200 bg-white shadow-[0_30px_60px_-30px_rgba(0,0,0,0.25)]">
        <div className="flex items-center justify-between border-b border-stone-200 bg-stone-50 px-4 py-3">
          <div className="flex gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-stone-300" />
            <span className="h-2.5 w-2.5 rounded-full bg-stone-300" />
            <span className="h-2.5 w-2.5 rounded-full bg-stone-300" />
          </div>
          <div className="text-[11px] font-mono text-stone-500">
            crm.tradexlabel.com
          </div>
          <div className="h-2.5 w-2.5" />
        </div>

        <div className="border-b border-stone-200 px-5 py-4">
          <div className="flex items-center justify-between">
            <div>
              <div className="text-xs text-stone-500">Portefeuille agent</div>
              <div className="font-serif text-2xl tracking-tight text-stone-950">
                €4,281,540
              </div>
            </div>
            <div className="rounded-full bg-orange-50 px-2.5 py-1 text-xs font-medium text-orange-700">
              +12.4% mois
            </div>
          </div>

          <svg viewBox="0 0 320 60" className="mt-3 h-14 w-full">
            <defs>
              <linearGradient id="grad1" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#ea580c" stopOpacity="0.25" />
                <stop offset="100%" stopColor="#ea580c" stopOpacity="0" />
              </linearGradient>
            </defs>
            <path
              d="M0,45 L20,42 L40,44 L60,38 L80,40 L100,32 L120,34 L140,28 L160,30 L180,22 L200,24 L220,18 L240,20 L260,12 L280,14 L300,8 L320,10 L320,60 L0,60 Z"
              fill="url(#grad1)"
            />
            <path
              d="M0,45 L20,42 L40,44 L60,38 L80,40 L100,32 L120,34 L140,28 L160,30 L180,22 L200,24 L220,18 L240,20 L260,12 L280,14 L300,8 L320,10"
              fill="none"
              stroke="#ea580c"
              strokeWidth="2"
              strokeLinejoin="round"
            />
          </svg>
        </div>

        <div className="divide-y divide-stone-200">
          {[
            { n: 'Sophie Laurent', s: 'Négociation', a: '€85k', t: 'hot' },
            { n: 'Marco Bellini', s: 'Deposit', a: '€24k', t: 'warm' },
            { n: 'Anya Petrova', s: 'KYC validé', a: '€142k', t: 'hot' },
          ].map((r) => (
            <div key={r.n} className="flex items-center justify-between px-5 py-3">
              <div className="flex items-center gap-3">
                <div className={`h-8 w-8 rounded-full ${r.t === 'hot' ? 'bg-orange-100 text-orange-700' : 'bg-stone-100 text-stone-600'} flex items-center justify-center text-xs font-semibold`}>
                  {r.n.split(' ').map((x) => x[0]).join('')}
                </div>
                <div>
                  <div className="text-sm font-medium text-stone-900">{r.n}</div>
                  <div className="text-xs text-stone-500">{r.s}</div>
                </div>
              </div>
              <div className="text-sm font-semibold tabular-nums text-stone-900">
                {r.a}
              </div>
            </div>
          ))}
        </div>
      </div>

      <div className="absolute -bottom-6 -right-2 z-20 flex items-center gap-3 rounded-xl border border-stone-200 bg-white px-4 py-2.5 shadow-[0_8px_24px_-12px_rgba(0,0,0,0.15)]">
        <div className="text-xs">
          <div className="font-mono font-semibold tracking-tight text-stone-950">BTC/USDT</div>
          <div className="font-mono text-stone-500">98,421.50</div>
        </div>
        <div className="flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-1 text-[11px] font-medium text-emerald-700">
          <TrendingUp className="h-3 w-3" />
          +1.24%
        </div>
      </div>
    </div>
  );
}

function Logos() {
  return (
    <section className="border-y border-stone-200 bg-white">
      <div className="mx-auto max-w-[1400px] px-6 py-10">
        <p className="mb-6 text-center text-xs uppercase tracking-[0.2em] text-stone-500">
          Choisi par les brokers de nouvelle génération
        </p>
        <div className="grid grid-cols-3 items-center gap-6 md:grid-cols-6">
          {['NORDFX', 'CAPITALIS', 'ALTAÏR', 'VEGA PRIME', 'MERIDIAN', 'EQUINOX'].map((name) => (
            <div
              key={name}
              className="text-center font-serif text-xl tracking-tight text-stone-400 transition hover:text-stone-700"
            >
              {name}
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

function Product() {
  return (
    <section id="product" className="relative py-28">
      <div className="mx-auto max-w-[1400px] px-6">
        <div className="mb-16 grid gap-6 md:grid-cols-12">
          <div className="md:col-span-5">
            <div className="text-xs font-semibold uppercase tracking-[0.2em] text-orange-600">
              La plateforme
            </div>
            <h2 className="mt-3 font-serif text-5xl tracking-tight text-stone-950 md:text-6xl">
              Un produit.
              <br />
              <span className="italic">Pas une suite.</span>
            </h2>
          </div>
          <div className="md:col-span-6 md:col-start-7">
            <p className="text-lg leading-relaxed text-stone-600">
              Trading, CRM, conformité et back-office partagent le même modèle
              de données, la même authentification et la même interface. Rien à
              brancher. Rien à synchroniser. Tout communique nativement.
            </p>
          </div>
        </div>

        <div className="group relative overflow-hidden rounded-3xl border border-stone-200 bg-stone-950 shadow-[0_40px_80px_-30px_rgba(234,88,12,0.35)]">
          <div className="flex items-center justify-between border-b border-stone-800 px-5 py-3.5">
            <div className="flex items-center gap-2 text-sm font-medium text-stone-100">
              <span className="h-2 w-2 rounded-full bg-orange-500" />
              Terminal
            </div>
            <div className="hidden items-center gap-5 text-xs text-stone-400 md:flex">
              <span>Marché</span>
              <span>Watchlist</span>
              <span>Historique</span>
            </div>
            <div className="font-mono text-xs text-stone-500">v2.0.14</div>
          </div>

          <div className="grid grid-cols-12 gap-0">
            <div className="col-span-3 hidden border-r border-stone-800 py-3 md:block">
              {[
                { s: 'BTC/USDT', p: '98,421.50', up: true, d: '+1.24%' },
                { s: 'ETH/USDT', p: '3,842.10', up: true, d: '+2.14%' },
                { s: 'EUR/USD', p: '1.0847', up: false, d: '-0.08%' },
                { s: 'XAU/USD', p: '2,681.40', up: true, d: '+0.52%' },
                { s: 'SOL/USDT', p: '241.85', up: true, d: '+4.70%' },
                { s: 'GBP/USD', p: '1.2635', up: true, d: '+0.21%' },
                { s: 'XAG/USD', p: '30.42', up: false, d: '-0.14%' },
              ].map((r, i) => (
                <div
                  key={r.s}
                  className={`flex items-center justify-between px-4 py-2 text-xs ${i === 0 ? 'bg-stone-900' : ''}`}
                >
                  <div>
                    <div className="font-mono font-semibold text-stone-100">{r.s}</div>
                    <div className="font-mono text-stone-500">{r.p}</div>
                  </div>
                  <div className={`font-mono text-[11px] ${r.up ? 'text-emerald-400' : 'text-rose-400'}`}>
                    {r.d}
                  </div>
                </div>
              ))}
            </div>

            <div className="col-span-12 md:col-span-6 md:border-r md:border-stone-800">
              <div className="flex items-baseline justify-between px-6 pt-5">
                <div>
                  <div className="text-xs text-stone-400">BTC/USDT</div>
                  <div className="mt-1 font-mono text-3xl font-semibold text-stone-50">
                    98,421.50
                  </div>
                </div>
                <div className="flex items-center gap-1.5 rounded-md bg-emerald-500/15 px-2 py-1 text-xs font-medium text-emerald-400">
                  <TrendingUp className="h-3.5 w-3.5" />
                  +1.24%
                </div>
              </div>

              <svg viewBox="0 0 600 220" className="mt-4 h-[260px] w-full">
                <defs>
                  <linearGradient id="chartGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#ea580c" stopOpacity="0.4" />
                    <stop offset="100%" stopColor="#ea580c" stopOpacity="0" />
                  </linearGradient>
                </defs>
                {[0, 1, 2, 3, 4].map((i) => (
                  <line
                    key={i}
                    x1="0"
                    x2="600"
                    y1={44 * i + 20}
                    y2={44 * i + 20}
                    stroke="#292524"
                    strokeDasharray="3 5"
                  />
                ))}
                <path
                  d="M0,160 C40,150 60,170 100,140 C140,110 180,130 220,100 C260,70 300,90 340,70 C380,50 420,65 460,40 C500,15 540,45 600,25 L600,220 L0,220 Z"
                  fill="url(#chartGrad)"
                />
                <path
                  d="M0,160 C40,150 60,170 100,140 C140,110 180,130 220,100 C260,70 300,90 340,70 C380,50 420,65 460,40 C500,15 540,45 600,25"
                  fill="none"
                  stroke="#f97316"
                  strokeWidth="2.5"
                  strokeLinejoin="round"
                />
                <circle cx="600" cy="25" r="5" fill="#ea580c" stroke="#fafaf9" strokeWidth="2" />
              </svg>

              <div className="flex items-center gap-1 px-6 pb-5">
                {['1m', '5m', '15m', '1H', '4H', '1D'].map((t) => (
                  <span
                    key={t}
                    className={`rounded px-2.5 py-1 text-xs font-medium ${t === '15m' ? 'bg-orange-600 text-white' : 'text-stone-400'}`}
                  >
                    {t}
                  </span>
                ))}
              </div>
            </div>

            <div className="col-span-12 border-t border-stone-800 p-6 md:col-span-3 md:border-t-0">
              <div className="mb-4 grid grid-cols-2 gap-2 rounded-lg bg-stone-900 p-1">
                <button className="rounded-md bg-emerald-500 py-2 text-sm font-semibold text-white">
                  Buy
                </button>
                <button className="rounded-md py-2 text-sm font-semibold text-stone-400">
                  Sell
                </button>
              </div>
              <div className="space-y-3 text-xs">
                <OrderField label="Volume" value="0.25" />
                <OrderField label="Prix" value="98,421.50" mono />
                <OrderField label="SL" value="97,000.00" mono />
                <OrderField label="TP" value="101,500.00" mono />
                <div className="my-4 h-px bg-stone-800" />
                <div className="flex justify-between text-stone-400">
                  <span>Marge requise</span>
                  <span className="font-mono text-stone-100">€2,460.54</span>
                </div>
                <div className="flex justify-between text-stone-400">
                  <span>Levier</span>
                  <span className="font-mono text-stone-100">1:100</span>
                </div>
              </div>
              <button className="mt-5 w-full rounded-lg bg-orange-600 py-3 text-sm font-semibold text-white hover:bg-orange-700">
                Placer l&rsquo;ordre
              </button>
            </div>
          </div>
        </div>

        <div className="mt-6 grid gap-6 md:grid-cols-2">
          <AdminMockCard />
          <DealerMockCard />
        </div>
      </div>
    </section>
  );
}

function OrderField({ label, value, mono }: { label: string; value: string; mono?: boolean }) {
  return (
    <div className="rounded-lg border border-stone-800 bg-stone-900 px-3 py-2">
      <div className="text-[10px] uppercase tracking-wider text-stone-500">{label}</div>
      <div className={`text-sm text-stone-100 ${mono ? 'font-mono' : ''}`}>{value}</div>
    </div>
  );
}

function AdminMockCard() {
  return (
    <div className="overflow-hidden rounded-2xl border border-stone-200 bg-white p-6 shadow-sm">
      <div className="mb-5 flex items-center justify-between">
        <div>
          <div className="text-xs font-semibold uppercase tracking-wider text-orange-600">
            Back-office
          </div>
          <h3 className="mt-1 font-serif text-2xl text-stone-950">Vue direction</h3>
        </div>
        <div className="font-mono text-xs text-stone-400">Aujourd&rsquo;hui</div>
      </div>

      <div className="grid grid-cols-2 gap-3">
        <KpiTile k="Dépôts" v="€184,250" trend="+8.2%" up />
        <KpiTile k="Retraits" v="€42,110" trend="-3.1%" />
        <KpiTile k="Volume" v="€18.4M" trend="+12.4%" up />
        <KpiTile k="Exposition nette" v="€2.1M" trend="+1.8%" up />
      </div>

      <div className="mt-5 flex h-20 items-end gap-1.5">
        {[42, 68, 55, 78, 62, 85, 72, 90, 68, 82, 95, 78].map((h, i) => (
          <div
            key={i}
            className="flex-1 rounded-sm bg-gradient-to-t from-orange-300 to-orange-600"
            style={{ height: `${h}%` }}
          />
        ))}
      </div>
    </div>
  );
}

function KpiTile({ k, v, trend, up }: { k: string; v: string; trend: string; up?: boolean }) {
  return (
    <div className="rounded-xl border border-stone-200 p-3.5">
      <div className="text-[11px] uppercase tracking-wider text-stone-500">{k}</div>
      <div className="mt-1.5 font-mono text-lg font-semibold text-stone-950">{v}</div>
      <div className={`mt-0.5 flex items-center gap-1 text-xs ${up ? 'text-emerald-600' : 'text-rose-600'}`}>
        {up ? <TrendingUp className="h-3 w-3" /> : <TrendingDown className="h-3 w-3" />}
        {trend}
      </div>
    </div>
  );
}

function DealerMockCard() {
  return (
    <div className="overflow-hidden rounded-2xl border border-stone-200 bg-white p-6 shadow-sm">
      <div className="mb-5 flex items-center justify-between">
        <div>
          <div className="text-xs font-semibold uppercase tracking-wider text-orange-600">
            Dealing desk
          </div>
          <h3 className="mt-1 font-serif text-2xl text-stone-950">File d&rsquo;exécution</h3>
        </div>
        <div className="flex items-center gap-1.5 rounded-full bg-orange-50 px-2.5 py-1 text-xs font-medium text-orange-700">
          <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-orange-500" />
          3 en attente
        </div>
      </div>

      <div className="space-y-2.5">
        {[
          { c: 'A. Martinez', i: 'XAU/USD', v: '1.2 lot', d: 'Marché' },
          { c: 'L. Nakamura', i: 'EUR/USD', v: '5.0 lot', d: 'Limit 1.0842' },
          { c: 'R. Okonkwo', i: 'BTC/USDT', v: '0.5 lot', d: 'Marché' },
        ].map((o) => (
          <div
            key={o.c}
            className="flex items-center justify-between rounded-lg border border-stone-200 bg-stone-50 px-3.5 py-2.5 text-xs"
          >
            <div className="flex-1">
              <div className="font-medium text-stone-900">{o.c}</div>
              <div className="text-stone-500">{o.d}</div>
            </div>
            <div className="hidden text-center sm:block">
              <div className="font-mono font-semibold text-stone-900">{o.i}</div>
              <div className="font-mono text-stone-500">{o.v}</div>
            </div>
            <div className="flex gap-1">
              <button className="rounded-md bg-emerald-500 p-1.5 text-white">
                <Check className="h-3.5 w-3.5" />
              </button>
              <button className="rounded-md bg-stone-200 p-1.5 text-stone-700">
                <Minus className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

function Numbers() {
  return (
    <section id="numbers" className="bg-stone-950 py-28 text-stone-50">
      <div className="mx-auto max-w-[1400px] px-6">
        <div className="max-w-2xl">
          <div className="text-xs font-semibold uppercase tracking-[0.2em] text-orange-400">
            Performance
          </div>
          <h2 className="mt-3 font-serif text-5xl tracking-tight md:text-6xl">
            Conçue pour tenir
            <br />
            <span className="italic text-orange-400">la charge réelle</span>.
          </h2>
        </div>

        <div className="mt-16 grid gap-10 md:grid-cols-4">
          <BigNum n="12" unit="ms" l="Latence p99 ordre → exécution" />
          <BigNum n="99.99" unit="%" l="Disponibilité moteur de prix (12 mois)" />
          <BigNum n="180" unit="+" l="Instruments natifs — FX, métaux, crypto" />
          <BigNum n="3" unit="" l={'Modes d\u2019exécution A-Book, B-Book, Dealer'} />
        </div>
      </div>
    </section>
  );
}

function BigNum({ n, unit, l }: { n: string; unit: string; l: string }) {
  return (
    <div className="border-l border-stone-800 pl-5">
      <div className="font-serif text-6xl tracking-tight md:text-7xl">
        {n}
        <span className="text-orange-400">{unit}</span>
      </div>
      <div className="mt-3 text-sm leading-relaxed text-stone-400">{l}</div>
    </div>
  );
}

function Platform() {
  const features = [
    {
      k: '01',
      t: 'Moteur de prix temps réel',
      d: 'Flux Binance, Coinbase et Live-Rates agrégés, markup par instrument, broadcast WebSocket. Zéro prix simulé.',
    },
    {
      k: '02',
      t: 'Multi-tenant natif',
      d: 'Isolation par tenant_id au niveau base. Un broker ne voit jamais les données d\u2019un autre. Validé par CI.',
    },
    {
      k: '03',
      t: 'Trois modes d\u2019exécution',
      d: 'A-Book, B-Book et B-Book + Dealer. Le module dealer est un plugin isolé — inexistant chez les brokers régulés.',
    },
    {
      k: '04',
      t: 'CRM intégré',
      d: 'Leads, pipeline, affiliés, retention, emails — même authentification, même base, même temps réel.',
    },
    {
      k: '05',
      t: 'Conformité intégrée',
      d: 'KYC, AML, journaux d\u2019audit, politique de rétention, exports réglementaires. GDPR natif.',
    },
    {
      k: '06',
      t: 'Observabilité',
      d: 'Logs structurés Pino, métriques exposées, traces distribuées. Jamais aveugle en production.',
    },
  ];

  return (
    <section id="platform" className="py-28">
      <div className="mx-auto max-w-[1400px] px-6">
        <div className="mb-16 flex items-end justify-between">
          <div>
            <div className="text-xs font-semibold uppercase tracking-[0.2em] text-orange-600">
              Ce qu&rsquo;il y a dedans
            </div>
            <h2 className="mt-3 font-serif text-5xl tracking-tight text-stone-950 md:text-6xl">
              Six fondations.
            </h2>
          </div>
          <div className="hidden text-sm text-stone-500 md:block">
            Tout est inclus. Rien n&rsquo;est optionnel.
          </div>
        </div>

        <div className="grid gap-px overflow-hidden rounded-2xl border border-stone-200 bg-stone-200 md:grid-cols-3">
          {features.map((f) => (
            <div key={f.k} className="group bg-white p-8 transition hover:bg-orange-50">
              <div className="flex items-start justify-between">
                <span className="font-mono text-xs text-stone-400">{f.k}</span>
                <Plus className="h-4 w-4 text-stone-400 transition group-hover:rotate-45 group-hover:text-orange-600" />
              </div>
              <h3 className="mt-16 font-serif text-2xl text-stone-950">{f.t}</h3>
              <p className="mt-3 text-sm leading-relaxed text-stone-600">{f.d}</p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

function Quote() {
  return (
    <section className="border-y border-stone-200 bg-white py-28">
      <div className="mx-auto max-w-4xl px-6 text-center">
        <svg viewBox="0 0 48 32" className="mx-auto h-8 w-12 text-orange-600">
          <path d="M0 32V16Q0 8 4 4T16 0v8q-4 0-6 2t-2 6h8v16H0zm24 0V16q0-8 4-12T40 0v8q-4 0-6 2t-2 6h8v16H24z" fill="currentColor" />
        </svg>
        <blockquote className="mt-8 font-serif text-3xl leading-tight tracking-tight text-stone-950 md:text-4xl">
          «&nbsp;La différence avec les suites éclatées qu&rsquo;on a utilisées avant, c&rsquo;est que{' '}
          <span className="italic text-orange-600">
            tout se parle sans que personne ne l&rsquo;ait branché
          </span>
          . Un client ouvert au CRM existe immédiatement côté trading. Ça change le métier.&nbsp;»
        </blockquote>
        <div className="mt-8 flex items-center justify-center gap-3">
          <div className="h-10 w-10 rounded-full bg-gradient-to-br from-orange-400 to-orange-700" />
          <div className="text-left">
            <div className="text-sm font-semibold text-stone-950">Elena Marchetti</div>
            <div className="text-xs text-stone-500">COO — Capitalis Markets</div>
          </div>
        </div>
      </div>
    </section>
  );
}

function Compliance() {
  const badges = ['ISO 27001', 'SOC 2 Type II', 'GDPR', 'PSD2', 'PCI DSS'];
  return (
    <section className="py-16">
      <div className="mx-auto max-w-[1400px] px-6">
        <div className="flex flex-col items-center gap-6 md:flex-row md:justify-between">
          <p className="text-sm text-stone-600">
            Sécurité et conformité — par défaut, pas en option.
          </p>
          <div className="flex flex-wrap items-center justify-center gap-x-8 gap-y-3">
            {badges.map((b) => (
              <span
                key={b}
                className="font-mono text-xs font-semibold tracking-wide text-stone-500"
              >
                {b}
              </span>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}

function Faq() {
  const items = [
    {
      q: 'Combien de temps pour lancer un broker ?',
      a: 'Un tenant complet (trading + CRM + back-office + domaine) est provisionné en quelques jours. La personnalisation marque, instruments et spreads est incluse.',
    },
    {
      q: 'Comment est géré le multi-tenant ?',
      a: 'Base unique, tables partagées, colonne tenant_id sur chaque ligne de données broker. L\u2019isolation est vérifiée par la CI à chaque PR.',
    },
    {
      q: 'Que se passe-t-il si un flux de prix tombe ?',
      a: 'Bascule automatique sur la source secondaire. Au-delà de 15 secondes de prix indisponible, les ordres sont refusés avec le code PRICE_UNAVAILABLE. Jamais de prix simulé.',
    },
    {
      q: 'Peut-on rester A-Book pur ?',
      a: 'Oui. Le module dealer est un plugin séparé, chargé uniquement si execution_mode = B_BOOK_DEALER. Pour un broker régulé A-Book, ce code n\u2019existe pas dans le runtime.',
    },
  ];
  return (
    <section id="faq" className="py-28">
      <div className="mx-auto max-w-4xl px-6">
        <h2 className="font-serif text-5xl tracking-tight text-stone-950 md:text-6xl">
          Questions.
        </h2>
        <div className="mt-12 divide-y divide-stone-200 border-t border-stone-200">
          {items.map((it) => (
            <details key={it.q} className="group py-6">
              <summary className="flex cursor-pointer list-none items-center justify-between gap-6">
                <span className="text-lg font-medium text-stone-950">{it.q}</span>
                <Plus className="h-5 w-5 shrink-0 text-stone-400 transition group-open:rotate-45 group-open:text-orange-600" />
              </summary>
              <p className="mt-4 max-w-2xl text-base leading-relaxed text-stone-600">
                {it.a}
              </p>
            </details>
          ))}
        </div>
      </div>
    </section>
  );
}

function Cta() {
  return (
    <section className="relative overflow-hidden bg-orange-600 py-28 text-white">
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 opacity-20"
        style={{
          backgroundImage:
            'radial-gradient(ellipse at top right, rgba(255,255,255,0.4), transparent 60%)',
        }}
      />
      <div className="relative mx-auto max-w-[1400px] px-6">
        <div className="grid items-end gap-10 md:grid-cols-12">
          <div className="md:col-span-7">
            <h2 className="font-serif text-6xl leading-[0.95] tracking-tight md:text-7xl">
              Lancez votre
              <br />
              broker en 2026.
            </h2>
            <p className="mt-6 max-w-xl text-lg text-orange-50">
              Démo guidée, environnement de test, et estimation projet sous 48 heures.
            </p>
          </div>
          <div className="flex flex-wrap gap-3 md:col-span-5 md:justify-end">
            <Link
              href="/login"
              className="inline-flex items-center gap-2 rounded-full bg-white px-6 py-3.5 text-[15px] font-semibold text-orange-700 transition hover:bg-stone-100"
            >
              Demander une démo
              <ArrowUpRight className="h-4 w-4" />
            </Link>
            <Link
              href="/login"
              className="inline-flex items-center gap-2 rounded-full border border-white/40 px-6 py-3.5 text-[15px] font-semibold text-white transition hover:bg-white/10"
            >
              Se connecter
            </Link>
          </div>
        </div>
      </div>
    </section>
  );
}

function Footer() {
  const cols = [
    { t: 'Produit', l: ['Terminal', 'CRM', 'Back-office', 'Dealer desk', 'API'] },
    { t: 'Plateforme', l: ['Infrastructure', 'Sécurité', 'Multi-tenant', 'Conformité'] },
    { t: 'Ressources', l: ['Documentation', 'Changelog', 'Statut', 'Contact'] },
    { t: 'Société', l: ['À propos', 'Mentions légales', 'Confidentialité', 'Cookies'] },
  ];
  return (
    <footer className="border-t border-stone-200 bg-stone-50 py-16">
      <div className="mx-auto max-w-[1400px] px-6">
        <div className="grid gap-10 md:grid-cols-12">
          <div className="md:col-span-4">
            <div className="flex items-center gap-2.5">
              <span className="relative inline-flex h-7 w-7 items-center justify-center rounded-md bg-stone-950 text-stone-50">
                <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2.5">
                  <path d="M4 18L10 10L14 14L20 6" strokeLinecap="round" strokeLinejoin="round" />
                  <circle cx="20" cy="6" r="1.5" fill="#ea580c" stroke="#ea580c" />
                </svg>
              </span>
              <span className="text-[15px] font-semibold tracking-tight text-stone-950">
                TradeXLabel
              </span>
            </div>
            <p className="mt-4 max-w-xs text-sm leading-relaxed text-stone-600">
              L&rsquo;infrastructure complète pour lancer, exploiter et faire croître un
              broker de nouvelle génération.
            </p>
          </div>
          {cols.map((c) => (
            <div key={c.t} className="md:col-span-2">
              <div className="text-xs font-semibold uppercase tracking-wider text-stone-500">
                {c.t}
              </div>
              <ul className="mt-4 space-y-2.5 text-sm text-stone-700">
                {c.l.map((l) => (
                  <li key={l}>
                    <a href="#" className="hover:text-orange-600">
                      {l}
                    </a>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
        <div className="mt-14 flex flex-col items-start justify-between gap-4 border-t border-stone-200 pt-6 text-xs text-stone-500 md:flex-row md:items-center">
          <div>© 2026 TradeXLabel. Tous droits réservés.</div>
          <div className="flex items-center gap-2">
            <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-emerald-500" />
            Plateforme opérationnelle · 99.99%
          </div>
        </div>
      </div>
    </footer>
  );
}

export function Presentation(): ReactNode {
  return (
    <div className="min-h-screen bg-stone-50 text-stone-950 antialiased">
      <Nav />
      <Hero />
      <Logos />
      <Product />
      <Numbers />
      <Platform />
      <Quote />
      <Compliance />
      <Faq />
      <Cta />
      <Footer />
    </div>
  );
}
export default Presentation;
