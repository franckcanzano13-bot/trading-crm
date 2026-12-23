import Link from 'next/link';

const EXECUTION_MODES = [
  {
    code: 'A_BOOK',
    name: 'A-Book',
    tag: 'Routage LP',
    desc: 'Les ordres partent chez vos liquidity providers. Vous touchez la commission, pas la perte du client. Module dealer absent du runtime.',
    bullets: ['STP vers LP', 'Spreads bruts + markup', 'Audit réglementaire propre'],
  },
  {
    code: 'B_BOOK',
    name: 'B-Book',
    tag: 'Contrepartie fidèle',
    desc: 'Vous êtes la contrepartie, mais l’exécution reflète le marché à l’instant. Aucune intervention humaine sur les prix.',
    bullets: ['Internalisation', 'Marché temps réel', 'Transparence totale'],
  },
  {
    code: 'B_BOOK_DEALER',
    name: 'B-Book + Dealer',
    tag: 'Dealing desk intégré',
    desc: 'Même moteur que B-Book, avec un desk qui peut requoter, ajuster un slippage ou fermer manuellement. Audit interne complet.',
    bullets: ['Plugin isolé', 'Trade Programs', 'Logs horodatés'],
  },
];

const PILLARS = [
  {
    title: 'Terminal trader',
    desc: 'TradingView Lightweight Charts, WebSocket, ordres marché/limit/stop, P&L temps réel.',
    icon: (
      <path strokeLinecap="round" strokeLinejoin="round" d="M3 3v18h18M7 14l4-4 4 4 5-6" />
    ),
  },
  {
    title: 'Back-office broker',
    desc: 'KYC, dépôts/retraits, spreads, levier par instrument, rapports volume/P&L/exposition.',
    icon: (
      <path strokeLinecap="round" strokeLinejoin="round" d="M4 7h16M4 12h16M4 17h10" />
    ),
  },
  {
    title: 'CRM intégré',
    desc: 'Leads, pipeline, campagnes, appels, tâches. Import LXCRM / Sirix (Leverate).',
    icon: (
      <path strokeLinecap="round" strokeLinejoin="round" d="M17 20h5v-2a4 4 0 00-3-3.87M9 20H4v-2a4 4 0 013-3.87M12 4a4 4 0 110 8 4 4 0 010-8zm6 2a3 3 0 110 6M6 6a3 3 0 100 6" />
    ),
  },
  {
    title: 'Moteur de prix',
    desc: 'Binance + Coinbase fallback pour crypto. Live-Rates pour forex et métaux. Pas de mock.',
    icon: (
      <path strokeLinecap="round" strokeLinejoin="round" d="M13 10V3L4 14h7v7l9-11h-7z" />
    ),
  },
  {
    title: 'Risque et liquidation',
    desc: 'Marge en continu, stop-out automatique, protection solde négatif, suspension si feed down.',
    icon: (
      <path strokeLinecap="round" strokeLinejoin="round" d="M12 9v2m0 4h.01M4.93 4.93l14.14 14.14M12 2a10 10 0 100 20 10 10 0 000-20z" />
    ),
  },
  {
    title: 'Dealing desk',
    desc: 'Plugin isolé, chargé uniquement en B-Book + Dealer. Requote, override, Trade Programs auto.',
    icon: (
      <path strokeLinecap="round" strokeLinejoin="round" d="M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z" />
    ),
  },
];

const FACTS = [
  { k: '3', v: 'modes d’exécution', s: 'A-Book, B-Book, B-Book + Dealer' },
  { k: '15 s', v: 'durée max d’un prix', s: 'au-delà, ordres refusés' },
  { k: '24/7', v: 'marchés crypto', s: 'Binance + fallback Coinbase' },
  { k: '1 base', v: 'multi-tenant', s: 'isolation stricte par tenant_id' },
];

const STACK = [
  'Node.js 20', 'TypeScript strict', 'Fastify', 'PostgreSQL 16', 'Redis',
  'Prisma', 'BullMQ', 'Next.js 14', 'Tailwind', 'TradingView',
];

function TerminalMock() {
  // Hero "trading terminal" mockup: pure SVG, no runtime cost, looks alive.
  return (
    <div className="relative rounded-2xl border border-white/10 bg-gradient-to-b from-[#0d1218] to-[#0a0e13] shadow-[0_30px_80px_-20px_rgba(0,80,255,0.35)] overflow-hidden">
      {/* Title bar */}
      <div className="flex items-center gap-2 px-4 h-9 border-b border-white/5 bg-white/[0.02]">
        <span className="w-2.5 h-2.5 rounded-full bg-red-500/70" />
        <span className="w-2.5 h-2.5 rounded-full bg-yellow-500/70" />
        <span className="w-2.5 h-2.5 rounded-full bg-green-500/70" />
        <div className="mx-auto text-[11px] font-mono text-white/40">BTC/USDT · 1m · TradeXLabel Terminal</div>
      </div>
      {/* Toolbar */}
      <div className="flex items-center justify-between px-4 h-10 border-b border-white/5 bg-white/[0.015]">
        <div className="flex items-center gap-4 text-[11px] font-mono text-white/60">
          <span className="text-white font-semibold">BTC/USDT</span>
          <span className="text-emerald-400">98,421.50</span>
          <span className="text-emerald-400/70">+1.24%</span>
        </div>
        <div className="flex items-center gap-1.5">
          {['1m', '5m', '1H', '1D'].map((t, i) => (
            <span key={t} className={`text-[10px] px-2 py-1 rounded ${i === 0 ? 'bg-primary/20 text-primary' : 'text-white/40'}`}>{t}</span>
          ))}
        </div>
      </div>
      {/* Chart */}
      <div className="relative h-[280px] md:h-[340px] p-4">
        <svg viewBox="0 0 800 300" className="w-full h-full" preserveAspectRatio="none">
          <defs>
            <linearGradient id="chartFill" x1="0" x2="0" y1="0" y2="1">
              <stop offset="0%" stopColor="rgb(59 130 246)" stopOpacity="0.35" />
              <stop offset="100%" stopColor="rgb(59 130 246)" stopOpacity="0" />
            </linearGradient>
            <linearGradient id="chartLine" x1="0" x2="1" y1="0" y2="0">
              <stop offset="0%" stopColor="rgb(96 165 250)" />
              <stop offset="100%" stopColor="rgb(34 211 238)" />
            </linearGradient>
          </defs>
          {/* Grid */}
          {[0, 1, 2, 3, 4].map((i) => (
            <line key={i} x1="0" x2="800" y1={60 * i} y2={60 * i} stroke="rgb(255 255 255 / 0.05)" />
          ))}
          {/* Area */}
          <path
            d="M0,220 L50,180 L100,200 L150,160 L200,140 L250,150 L300,110 L350,135 L400,95 L450,120 L500,80 L550,100 L600,65 L650,90 L700,50 L750,70 L800,40 L800,300 L0,300 Z"
            fill="url(#chartFill)"
          />
          <path
            d="M0,220 L50,180 L100,200 L150,160 L200,140 L250,150 L300,110 L350,135 L400,95 L450,120 L500,80 L550,100 L600,65 L650,90 L700,50 L750,70 L800,40"
            fill="none"
            stroke="url(#chartLine)"
            strokeWidth="2.5"
          />
          {/* Last point */}
          <circle cx="800" cy="40" r="4" fill="rgb(34 211 238)">
            <animate attributeName="r" values="4;8;4" dur="2s" repeatCount="indefinite" />
            <animate attributeName="opacity" values="1;0.4;1" dur="2s" repeatCount="indefinite" />
          </circle>
          {/* Y-axis labels */}
          {['98.5k', '98.0k', '97.5k', '97.0k', '96.5k'].map((v, i) => (
            <text key={v} x="795" y={60 * i + 10} textAnchor="end" fill="rgb(255 255 255 / 0.3)" fontSize="9" fontFamily="monospace">{v}</text>
          ))}
        </svg>
        {/* Order ticket overlay */}
        <div className="absolute top-6 right-6 w-44 rounded-xl border border-white/10 bg-background/80 backdrop-blur p-3 shadow-xl">
          <div className="text-[10px] font-mono text-white/40 mb-2">Place order</div>
          <div className="flex gap-1.5 mb-2">
            <div className="flex-1 bg-emerald-500/20 text-emerald-400 text-[10px] font-semibold text-center py-1.5 rounded border border-emerald-500/30">BUY</div>
            <div className="flex-1 bg-rose-500/10 text-rose-400/60 text-[10px] font-semibold text-center py-1.5 rounded border border-rose-500/10">SELL</div>
          </div>
          <div className="space-y-1 text-[10px] font-mono">
            <div className="flex justify-between"><span className="text-white/40">Volume</span><span className="text-white">0.50</span></div>
            <div className="flex justify-between"><span className="text-white/40">Market</span><span className="text-emerald-400">98,421.50</span></div>
            <div className="flex justify-between"><span className="text-white/40">Margin</span><span className="text-white">$984.21</span></div>
          </div>
        </div>
        {/* Live tag */}
        <div className="absolute top-6 left-6 flex items-center gap-1.5 text-[10px] font-mono text-emerald-400">
          <span className="relative flex w-2 h-2">
            <span className="absolute inset-0 rounded-full bg-emerald-400 animate-ping opacity-60" />
            <span className="relative inline-flex w-2 h-2 rounded-full bg-emerald-400" />
          </span>
          LIVE · WebSocket
        </div>
      </div>
      {/* Status bar */}
      <div className="flex items-center justify-between px-4 h-8 border-t border-white/5 bg-white/[0.02] text-[10px] font-mono text-white/40">
        <span>Equity: <span className="text-white/70">$12,480.50</span></span>
        <span>Margin: <span className="text-white/70">8.4%</span></span>
        <span>Open: <span className="text-emerald-400">+$214.30</span></span>
      </div>
    </div>
  );
}

export function Presentation() {
  return (
    <main className="min-h-screen bg-[#0a0d12] text-white antialiased overflow-x-hidden">
      {/* Ambient background glow */}
      <div aria-hidden className="fixed inset-0 pointer-events-none -z-10">
        <div className="absolute top-0 left-1/2 -translate-x-1/2 w-[1200px] h-[800px] bg-[radial-gradient(ellipse_at_center,rgba(59,130,246,0.18),transparent_60%)]" />
        <div className="absolute inset-0 bg-[linear-gradient(to_bottom,transparent,#0a0d12_80%)]" />
        <div
          className="absolute inset-0 opacity-[0.03]"
          style={{
            backgroundImage: 'linear-gradient(white 1px, transparent 1px), linear-gradient(90deg, white 1px, transparent 1px)',
            backgroundSize: '60px 60px',
          }}
        />
      </div>

      {/* Nav */}
      <header className="sticky top-0 z-40 border-b border-white/[0.06] bg-[#0a0d12]/70 backdrop-blur-xl">
        <div className="max-w-6xl mx-auto px-6 h-16 flex items-center justify-between">
          <Link href="/" className="flex items-center gap-2.5 group">
            <div className="relative w-9 h-9 rounded-xl bg-gradient-to-br from-blue-500 to-cyan-400 flex items-center justify-center shadow-[0_0_30px_rgba(59,130,246,0.4)] group-hover:shadow-[0_0_40px_rgba(59,130,246,0.6)] transition-shadow">
              <span className="font-black text-white text-xs tracking-tight">TX</span>
            </div>
            <span className="font-bold tracking-tight text-white">TradeXLabel</span>
          </Link>
          <nav className="hidden md:flex items-center gap-8 text-sm text-white/60">
            <a href="#product" className="hover:text-white transition-colors">Produit</a>
            <a href="#execution" className="hover:text-white transition-colors">Exécution</a>
            <a href="#stack" className="hover:text-white transition-colors">Stack</a>
            <a href="#contact" className="hover:text-white transition-colors">Contact</a>
          </nav>
          <div className="flex items-center gap-2">
            <Link href="/login" className="hidden sm:inline-flex text-sm text-white/70 hover:text-white px-3 py-2 transition-colors">Se connecter</Link>
            <a href="#contact" className="text-sm font-semibold bg-white text-black px-4 py-2 rounded-lg hover:bg-white/90 transition-colors">
              Demander une démo
            </a>
          </div>
        </div>
      </header>

      {/* Hero */}
      <section className="relative">
        <div className="max-w-6xl mx-auto px-6 pt-20 md:pt-32 pb-20">
          <div className="flex justify-center mb-8">
            <div className="inline-flex items-center gap-2 text-xs font-medium bg-white/5 border border-white/10 rounded-full pl-2 pr-4 py-1 backdrop-blur">
              <span className="bg-emerald-500/20 text-emerald-400 text-[10px] font-semibold rounded-full px-2 py-0.5">Live</span>
              <span className="text-white/70">Infrastructure trading white-label — production ready</span>
            </div>
          </div>

          <h1 className="text-center text-5xl md:text-7xl font-bold tracking-[-0.03em] leading-[0.95] max-w-4xl mx-auto">
            Le moteur<br />
            <span className="bg-gradient-to-r from-blue-400 via-cyan-300 to-blue-400 bg-clip-text text-transparent">
              des brokers de demain.
            </span>
          </h1>

          <p className="text-center mt-8 text-lg text-white/60 max-w-2xl mx-auto leading-relaxed">
            Terminal de trading, back-office, CRM, moteur d’exécution et prix temps réel.
            Posez votre marque. On a déjà écrit le code.
          </p>

          <div className="mt-10 flex flex-wrap gap-3 justify-center">
            <a
              href="#contact"
              className="group bg-white text-black font-semibold text-sm px-6 py-3.5 rounded-xl hover:bg-white/90 transition-all inline-flex items-center gap-2 shadow-[0_0_40px_rgba(255,255,255,0.15)]"
            >
              Réserver une démo
              <svg className="w-4 h-4 group-hover:translate-x-0.5 transition-transform" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth={2.5}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M17 8l4 4m0 0l-4 4m4-4H3" />
              </svg>
            </a>
            <a
              href="#product"
              className="bg-white/5 hover:bg-white/10 border border-white/10 hover:border-white/20 text-white font-semibold text-sm px-6 py-3.5 rounded-xl transition-all"
            >
              Voir le produit
            </a>
          </div>

          {/* Terminal mockup */}
          <div className="mt-16 md:mt-20 max-w-5xl mx-auto px-2">
            <TerminalMock />
          </div>
        </div>
      </section>

      {/* Facts strip */}
      <section className="border-y border-white/5 bg-white/[0.015]">
        <div className="max-w-6xl mx-auto px-6 py-10 grid grid-cols-2 md:grid-cols-4 gap-y-8 gap-x-6">
          {FACTS.map((f) => (
            <div key={f.v}>
              <div className="text-3xl md:text-4xl font-bold tracking-tight bg-gradient-to-r from-white to-white/70 bg-clip-text text-transparent">{f.k}</div>
              <div className="text-sm text-white/80 font-medium mt-1">{f.v}</div>
              <div className="text-xs text-white/40 mt-0.5">{f.s}</div>
            </div>
          ))}
        </div>
      </section>

      {/* Product — bento grid */}
      <section id="product" className="relative">
        <div className="max-w-6xl mx-auto px-6 py-24 md:py-32">
          <div className="max-w-2xl">
            <div className="text-xs font-semibold text-blue-400 uppercase tracking-widest">La plateforme</div>
            <h2 className="mt-3 text-4xl md:text-5xl font-bold tracking-[-0.02em] leading-tight">
              Tout ce qu’un broker opère,<br />
              <span className="text-white/50">déjà construit.</span>
            </h2>
            <p className="mt-5 text-white/60 leading-relaxed">
              Six modules indépendants sur une seule base multi-tenant. Chaque broker isolé par
              <code className="text-xs bg-white/5 border border-white/10 rounded px-1.5 py-0.5 mx-1">tenant_id</code>,
              avec son branding, sa config et ses règles d’exécution.
            </p>
          </div>

          <div className="mt-14 grid md:grid-cols-6 gap-4">
            {PILLARS.map((p, i) => {
              // First two cards span wider for bento rhythm.
              const span = i === 0 || i === 3 ? 'md:col-span-4' : 'md:col-span-2';
              return (
                <div
                  key={p.title}
                  className={`${span} group relative bg-gradient-to-b from-white/[0.04] to-white/[0.01] border border-white/10 rounded-2xl p-6 hover:border-white/20 hover:from-white/[0.06] transition-all`}
                >
                  <div className="relative w-10 h-10 rounded-xl bg-gradient-to-br from-blue-500/20 to-cyan-500/10 border border-blue-400/20 flex items-center justify-center mb-5">
                    <svg className="w-5 h-5 text-blue-300" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}>
                      {p.icon}
                    </svg>
                  </div>
                  <h3 className="font-semibold text-base tracking-tight">{p.title}</h3>
                  <p className="mt-2 text-sm text-white/55 leading-relaxed">{p.desc}</p>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* Execution modes */}
      <section id="execution" className="relative border-y border-white/5">
        <div
          aria-hidden
          className="absolute inset-0 opacity-[0.3] pointer-events-none"
          style={{ background: 'radial-gradient(ellipse at 50% 0%, rgba(59,130,246,0.15), transparent 50%)' }}
        />
        <div className="relative max-w-6xl mx-auto px-6 py-24 md:py-32">
          <div className="max-w-2xl">
            <div className="text-xs font-semibold text-blue-400 uppercase tracking-widest">Modes d’exécution</div>
            <h2 className="mt-3 text-4xl md:text-5xl font-bold tracking-[-0.02em] leading-tight">
              Trois modèles. <span className="text-white/50">Un seul moteur.</span>
            </h2>
            <p className="mt-5 text-white/60 leading-relaxed">
              Vous choisissez le mode par broker. Le dealing desk est un plugin isolé —
              il n’est jamais chargé pour un broker régulé qui ne l’active pas.
            </p>
          </div>

          <div className="mt-14 grid md:grid-cols-3 gap-4">
            {EXECUTION_MODES.map((m, i) => (
              <div
                key={m.code}
                className={`relative bg-gradient-to-b from-white/[0.04] to-white/[0.01] border border-white/10 rounded-2xl p-7 hover:border-white/20 transition-all ${i === 2 ? 'md:ring-1 md:ring-blue-500/30 md:shadow-[0_0_60px_-20px_rgba(59,130,246,0.6)]' : ''}`}
              >
                {i === 2 && (
                  <div className="absolute -top-3 left-7 bg-gradient-to-r from-blue-500 to-cyan-400 text-black text-[10px] font-bold uppercase tracking-wider rounded-full px-2.5 py-1">
                    Dealing desk
                  </div>
                )}
                <div className="flex items-center justify-between">
                  <div className="text-2xl font-bold tracking-tight">{m.name}</div>
                  <code className="text-[10px] font-mono text-white/40 bg-white/5 border border-white/10 rounded px-2 py-1">{m.code}</code>
                </div>
                <div className="mt-1 text-xs text-blue-300 font-medium">{m.tag}</div>
                <p className="mt-5 text-sm text-white/60 leading-relaxed">{m.desc}</p>
                <ul className="mt-6 space-y-2 border-t border-white/5 pt-5">
                  {m.bullets.map((b) => (
                    <li key={b} className="flex items-center gap-2.5 text-xs text-white/70">
                      <span className="w-1 h-1 rounded-full bg-blue-400" />
                      {b}
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Stack / guarantees */}
      <section id="stack" className="relative">
        <div className="max-w-6xl mx-auto px-6 py-24 md:py-32">
          <div className="grid md:grid-cols-5 gap-10 items-start">
            <div className="md:col-span-2">
              <div className="text-xs font-semibold text-blue-400 uppercase tracking-widest">Stack technique</div>
              <h2 className="mt-3 text-4xl md:text-5xl font-bold tracking-[-0.02em] leading-tight">
                Construit <span className="text-white/50">pour durer.</span>
              </h2>
              <p className="mt-5 text-white/60 leading-relaxed">
                TypeScript strict de bout en bout, Postgres comme source de vérité, Redis pour le
                temps réel, Prisma pour les migrations. Containerisé, déployable sur n’importe quel cloud.
              </p>
              <div className="mt-8 flex flex-wrap gap-2">
                {STACK.map((t) => (
                  <span
                    key={t}
                    className="text-xs text-white/70 bg-white/5 border border-white/10 rounded-md px-2.5 py-1.5 font-mono"
                  >
                    {t}
                  </span>
                ))}
              </div>
            </div>

            <div className="md:col-span-3 grid gap-3">
              {[
                {
                  title: 'Isolation multi-tenant',
                  desc: 'Chaque table tenant filtre sur tenant_id. Un test CI fait échouer tout accès non filtré.',
                  icon: 'M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z',
                },
                {
                  title: 'Prix temps réel, sans mock',
                  desc: 'Un prix de plus de 15 s vaut zéro : les ordres sont refusés plutôt qu’exécutés sur un chiffre inventé.',
                  icon: 'M13 10V3L4 14h7v7l9-11h-7z',
                },
                {
                  title: 'Sécurité par défaut',
                  desc: 'JWT access + refresh, mots de passe bcrypt, validation Zod à l’entrée, logs structurés via Pino.',
                  icon: 'M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z',
                },
              ].map((g) => (
                <div key={g.title} className="group flex items-start gap-4 bg-gradient-to-b from-white/[0.03] to-transparent border border-white/10 rounded-2xl p-5 hover:border-white/20 transition-all">
                  <div className="shrink-0 w-10 h-10 rounded-xl bg-gradient-to-br from-blue-500/20 to-cyan-500/10 border border-blue-400/20 flex items-center justify-center">
                    <svg className="w-5 h-5 text-blue-300" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}>
                      <path strokeLinecap="round" strokeLinejoin="round" d={g.icon} />
                    </svg>
                  </div>
                  <div className="flex-1 pt-0.5">
                    <div className="font-semibold text-sm">{g.title}</div>
                    <p className="mt-1 text-sm text-white/55 leading-relaxed">{g.desc}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* CTA */}
      <section id="contact" className="relative">
        <div className="max-w-6xl mx-auto px-6 py-24 md:py-32">
          <div className="relative overflow-hidden rounded-3xl border border-white/10 bg-gradient-to-br from-[#0d1826] via-[#0a0d12] to-[#0a0d12] p-10 md:p-16 text-center">
            <div
              aria-hidden
              className="absolute -top-40 left-1/2 -translate-x-1/2 w-[800px] h-[500px] bg-[radial-gradient(ellipse_at_center,rgba(59,130,246,0.25),transparent_60%)]"
            />
            <div className="relative">
              <h2 className="text-4xl md:text-5xl font-bold tracking-[-0.02em] leading-tight max-w-2xl mx-auto">
                Lancez votre broker sous votre marque.
              </h2>
              <p className="mt-5 text-white/60 max-w-xl mx-auto leading-relaxed">
                Démo privée, intégration guidée, migration depuis votre CRM existant.
                Leverate LXCRM / Sirix supportés.
              </p>
              <div className="mt-10 flex flex-wrap gap-3 justify-center">
                <a
                  href="mailto:contact@tradexlabel.com"
                  className="bg-white text-black font-semibold text-sm px-6 py-3.5 rounded-xl hover:bg-white/90 transition-colors inline-flex items-center gap-2 shadow-[0_0_40px_rgba(255,255,255,0.15)]"
                >
                  contact@tradexlabel.com
                  <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth={2.5}>
                    <path strokeLinecap="round" strokeLinejoin="round" d="M17 8l4 4m0 0l-4 4m4-4H3" />
                  </svg>
                </a>
                <Link
                  href="/login"
                  className="bg-white/5 hover:bg-white/10 border border-white/10 hover:border-white/20 font-semibold text-sm px-6 py-3.5 rounded-xl transition-all"
                >
                  Se connecter
                </Link>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer className="border-t border-white/5">
        <div className="max-w-6xl mx-auto px-6 py-12 flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-blue-500 to-cyan-400 flex items-center justify-center">
              <span className="font-black text-white text-[10px]">TX</span>
            </div>
            <div className="text-sm">
              <div className="font-semibold">TradeXLabel</div>
              <div className="text-xs text-white/40">© {new Date().getFullYear()} · Tous droits réservés</div>
            </div>
          </div>
          <div className="flex items-center gap-6 text-sm text-white/50">
            <Link href="/legal/terms" className="hover:text-white transition-colors">Conditions</Link>
            <Link href="/legal/privacy" className="hover:text-white transition-colors">Confidentialité</Link>
            <a href="mailto:contact@tradexlabel.com" className="hover:text-white transition-colors">Contact</a>
          </div>
        </div>
        <div className="max-w-6xl mx-auto px-6 pb-10">
          <p className="text-[10px] text-white/30 leading-relaxed max-w-3xl">
            Avertissement : le trading de produits à effet de levier comporte un risque de perte
            significatif. TradeXLabel fournit la technologie ; chaque broker opère sous sa propre
            licence et porte la responsabilité réglementaire envers ses clients.
          </p>
        </div>
      </footer>
    </main>
  );
}
