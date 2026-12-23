import Link from 'next/link';

/* ===== Data ===== */

const INSTRUMENTS = [
  { s: 'BTC/USDT', p: '98,421.50', d: '+1.24%', up: true },
  { s: 'ETH/USDT', p: '3,842.10', d: '+2.14%', up: true },
  { s: 'EUR/USD', p: '1.0847', d: '-0.08%', up: false },
  { s: 'XAU/USD', p: '2,681.40', d: '+0.52%', up: true },
  { s: 'GBP/USD', p: '1.2635', d: '+0.21%', up: true },
  { s: 'SOL/USDT', p: '241.85', d: '+4.70%', up: true },
  { s: 'XAG/USD', p: '30.42', d: '-0.14%', up: false },
  { s: 'USD/JPY', p: '157.24', d: '+0.09%', up: true },
];

const EXECUTION_MODES = [
  {
    code: 'A_BOOK',
    name: 'A-Book',
    tag: 'Routage LP',
    desc: 'Les ordres partent chez vos liquidity providers. Vous touchez la commission, pas la perte du client.',
    bullets: ['STP vers LP', 'Spreads bruts + markup', 'Audit réglementaire propre'],
    hue: 'from-sky-500/30 to-blue-500/10',
    ring: 'ring-sky-500/20',
  },
  {
    code: 'B_BOOK',
    name: 'B-Book',
    tag: 'Contrepartie fidèle',
    desc: 'Vous êtes la contrepartie, mais l’exécution reflète le marché à l’instant. Zéro intervention sur les prix.',
    bullets: ['Internalisation', 'Marché temps réel', 'Transparence totale'],
    hue: 'from-violet-500/30 to-fuchsia-500/10',
    ring: 'ring-violet-500/20',
  },
  {
    code: 'B_BOOK_DEALER',
    name: 'B-Book + Dealer',
    tag: 'Dealing desk intégré',
    desc: 'Même moteur, avec un desk qui peut requoter, ajuster un slippage ou fermer. Audit interne complet.',
    bullets: ['Plugin isolé', 'Trade Programs', 'Logs horodatés'],
    hue: 'from-cyan-400/40 to-emerald-400/10',
    ring: 'ring-cyan-400/40',
    featured: true,
  },
];

const PILLARS = [
  { title: 'Terminal trader', desc: 'TradingView Lightweight Charts, WebSocket, ordres marché/limit/stop, P&L temps réel.' },
  { title: 'Back-office broker', desc: 'KYC, dépôts/retraits, spreads, levier, rapports volume/P&L/exposition.' },
  { title: 'CRM intégré', desc: 'Leads, pipeline, campagnes, appels, tâches. Import LXCRM / Sirix.' },
  { title: 'Moteur de prix', desc: 'Binance + Coinbase fallback crypto. Live-Rates pour forex et métaux. Jamais de mock.' },
  { title: 'Risque et liquidation', desc: 'Marge en continu, stop-out, protection solde négatif, suspension si feed down.' },
  { title: 'Dealing desk', desc: 'Plugin isolé, chargé uniquement en B-Book + Dealer. Requote, override, auto.' },
];

const FACTS = [
  { k: '3', v: 'modes d’exécution', s: 'A-Book, B-Book, B-Book + Dealer' },
  { k: '15 s', v: 'durée max d’un prix', s: 'au-delà, ordres refusés' },
  { k: '24/7', v: 'crypto', s: 'Binance + fallback Coinbase' },
  { k: '∞', v: 'brokers', s: 'une base, isolation tenant_id' },
];

const STACK = ['Node 20', 'TypeScript', 'Fastify', 'Postgres 16', 'Redis', 'Prisma', 'BullMQ', 'Next 14', 'Tailwind', 'TradingView'];

/* ===== Custom brand logo ===== */

function Logo({ size = 40 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" className="shrink-0">
      <defs>
        <linearGradient id="logoGrad" x1="0" x2="1" y1="0" y2="1">
          <stop offset="0%" stopColor="#38bdf8" />
          <stop offset="50%" stopColor="#6366f1" />
          <stop offset="100%" stopColor="#a855f7" />
        </linearGradient>
        <linearGradient id="logoStroke" x1="0" x2="1" y1="0" y2="1">
          <stop offset="0%" stopColor="#67e8f9" />
          <stop offset="100%" stopColor="#c4b5fd" />
        </linearGradient>
        <filter id="logoGlow" x="-50%" y="-50%" width="200%" height="200%">
          <feGaussianBlur stdDeviation="2" result="b" />
          <feMerge><feMergeNode in="b" /><feMergeNode in="SourceGraphic" /></feMerge>
        </filter>
      </defs>
      {/* Rotating ring */}
      <g style={{ transformOrigin: '24px 24px', animation: 'spin-slow 14s linear infinite' }}>
        <circle cx="24" cy="24" r="21" fill="none" stroke="url(#logoStroke)" strokeWidth="0.6" strokeDasharray="2 6" opacity="0.6" />
      </g>
      {/* Hex plate */}
      <path
        d="M24 3.5l17.8 10.3v20.4L24 44.5 6.2 34.2V13.8z"
        fill="url(#logoGrad)"
        opacity="0.95"
        filter="url(#logoGlow)"
      />
      {/* Inner mark: upward arrow + bar */}
      <g stroke="white" strokeLinecap="round" strokeLinejoin="round" fill="none">
        <path d="M14 30 L20 24 L25 28 L34 17" strokeWidth="2.4" />
        <path d="M30 17 L34 17 L34 21" strokeWidth="2.4" />
        <circle cx="34" cy="17" r="1.6" fill="white" />
      </g>
    </svg>
  );
}

/* ===== Terminal mockup with live-ish chart ===== */

function Terminal() {
  return (
    <div className="relative rounded-2xl border border-white/10 bg-gradient-to-b from-[#0b1220]/80 to-[#070a11]/90 shadow-[0_40px_120px_-20px_rgba(99,102,241,0.45)] overflow-hidden backdrop-blur-xl">
      <div className="absolute top-0 left-0 right-0 h-px bg-gradient-to-r from-transparent via-cyan-400/60 to-transparent" />

      {/* Title bar */}
      <div className="flex items-center gap-2 px-4 h-10 border-b border-white/5 bg-white/[0.02]">
        <span className="w-2.5 h-2.5 rounded-full bg-red-500/70" />
        <span className="w-2.5 h-2.5 rounded-full bg-yellow-500/70" />
        <span className="w-2.5 h-2.5 rounded-full bg-green-500/70" />
        <div className="mx-auto text-[11px] font-mono text-white/40 tracking-widest">TRADEXLABEL · TERMINAL</div>
      </div>

      {/* Toolbar */}
      <div className="flex items-center justify-between px-4 h-11 border-b border-white/5">
        <div className="flex items-center gap-3 text-[11px] font-mono">
          <span className="text-white font-bold">BTC/USDT</span>
          <span className="text-emerald-400 tabular-nums">98,421.50</span>
          <span className="text-emerald-400/70">+1.24%</span>
        </div>
        <div className="flex items-center gap-1">
          {['1m', '5m', '15m', '1H', '1D'].map((t, i) => (
            <span key={t} className={`text-[10px] px-2 py-1 rounded font-mono ${i === 0 ? 'bg-cyan-400/15 text-cyan-300 ring-1 ring-cyan-400/30' : 'text-white/40'}`}>
              {t}
            </span>
          ))}
        </div>
      </div>

      {/* Chart + orderbook + ticket */}
      <div className="relative grid grid-cols-5 h-[320px] md:h-[360px]">
        <div className="col-span-5 md:col-span-4 relative p-4 overflow-hidden">
          <svg viewBox="0 0 800 320" className="w-full h-full" preserveAspectRatio="none">
            <defs>
              <linearGradient id="chartFill" x1="0" x2="0" y1="0" y2="1">
                <stop offset="0%" stopColor="#22d3ee" stopOpacity="0.45" />
                <stop offset="100%" stopColor="#22d3ee" stopOpacity="0" />
              </linearGradient>
              <linearGradient id="chartLine" x1="0" x2="1" y1="0" y2="0">
                <stop offset="0%" stopColor="#67e8f9" />
                <stop offset="100%" stopColor="#a855f7" />
              </linearGradient>
            </defs>
            {[0, 1, 2, 3, 4, 5].map((i) => (
              <line key={`h${i}`} x1="0" x2="800" y1={53 * i} y2={53 * i} stroke="rgb(255 255 255 / 0.04)" />
            ))}
            {[0, 1, 2, 3, 4, 5, 6, 7, 8].map((i) => (
              <line key={`v${i}`} x1={100 * i} x2={100 * i} y1="0" y2="320" stroke="rgb(255 255 255 / 0.03)" />
            ))}
            <path
              d="M0,240 L50,210 L100,225 L150,180 L200,165 L250,175 L300,135 L350,155 L400,110 L450,140 L500,95 L550,115 L600,70 L650,95 L700,45 L750,70 L800,30 L800,320 L0,320 Z"
              fill="url(#chartFill)"
            />
            <path
              d="M0,240 L50,210 L100,225 L150,180 L200,165 L250,175 L300,135 L350,155 L400,110 L450,140 L500,95 L550,115 L600,70 L650,95 L700,45 L750,70 L800,30"
              fill="none"
              stroke="url(#chartLine)"
              strokeWidth="2.5"
              strokeLinecap="round"
              strokeLinejoin="round"
              style={{ strokeDasharray: 2000, strokeDashoffset: 2000, animation: 'draw 2.6s ease-out forwards' }}
            />
            <g>
              <circle cx="800" cy="30" r="12" fill="#22d3ee" opacity="0.15" style={{ animation: 'pulse-ring 1.8s ease-out infinite' }} />
              <circle cx="800" cy="30" r="5" fill="#22d3ee" />
              <circle cx="800" cy="30" r="2" fill="#fff" />
            </g>
            {['98.5k', '98.0k', '97.5k', '97.0k', '96.5k', '96.0k'].map((v, i) => (
              <text key={v} x="795" y={53 * i + 12} textAnchor="end" fill="rgb(255 255 255 / 0.25)" fontSize="9" fontFamily="monospace">
                {v}
              </text>
            ))}
            <line x1="0" x2="800" y1="30" y2="30" stroke="#22d3ee" strokeWidth="0.5" strokeDasharray="2 4" opacity="0.6" />
          </svg>

          <div className="absolute top-6 left-6 flex items-center gap-1.5 text-[10px] font-mono text-emerald-400 tracking-widest">
            <span className="relative flex w-2 h-2">
              <span className="absolute inset-0 rounded-full bg-emerald-400 animate-ping opacity-75" />
              <span className="relative inline-flex w-2 h-2 rounded-full bg-emerald-400" />
            </span>
            LIVE · WEBSOCKET
          </div>

          <div
            aria-hidden
            className="absolute inset-x-0 top-0 h-8 pointer-events-none"
            style={{ background: 'linear-gradient(180deg, rgba(34,211,238,0.15), transparent)', animation: 'scan 5s ease-in-out infinite' }}
          />
        </div>

        <div className="hidden md:flex md:col-span-1 border-l border-white/5 flex-col">
          <div className="flex-1 p-3 space-y-0.5 overflow-hidden">
            <div className="text-[9px] uppercase tracking-widest text-white/30 mb-2 font-mono">Order Book</div>
            {[
              ['98,428.10', '0.421', 42],
              ['98,427.20', '1.142', 68],
              ['98,425.50', '0.845', 50],
              ['98,424.00', '2.014', 85],
            ].map(([p, q, w], i) => (
              <div key={`s${i}`} className="relative text-[10px] font-mono flex justify-between px-1 py-0.5">
                <div className="absolute inset-y-0 right-0 bg-rose-500/10" style={{ width: `${w}%` }} />
                <span className="relative text-rose-400">{p}</span>
                <span className="relative text-white/50">{q}</span>
              </div>
            ))}
            <div className="text-[11px] font-mono font-bold text-cyan-300 my-1.5 py-1 border-y border-white/5 text-center">
              98,421.50
            </div>
            {[
              ['98,420.00', '1.420', 72],
              ['98,418.50', '0.740', 48],
              ['98,415.00', '3.108', 95],
              ['98,412.00', '0.512', 38],
            ].map(([p, q, w], i) => (
              <div key={`b${i}`} className="relative text-[10px] font-mono flex justify-between px-1 py-0.5">
                <div className="absolute inset-y-0 right-0 bg-emerald-500/10" style={{ width: `${w}%` }} />
                <span className="relative text-emerald-400">{p}</span>
                <span className="relative text-white/50">{q}</span>
              </div>
            ))}
          </div>

          <div className="border-t border-white/5 p-3">
            <div className="text-[9px] uppercase tracking-widest text-white/30 mb-2 font-mono">Order</div>
            <div className="flex gap-1.5 mb-2">
              <div className="flex-1 bg-emerald-500/25 text-emerald-300 text-[10px] font-bold text-center py-1.5 rounded ring-1 ring-emerald-500/40 shadow-[0_0_12px_rgba(16,185,129,0.3)]">BUY</div>
              <div className="flex-1 bg-rose-500/10 text-rose-400/60 text-[10px] font-bold text-center py-1.5 rounded ring-1 ring-rose-500/15">SELL</div>
            </div>
            <div className="space-y-1 text-[10px] font-mono">
              <div className="flex justify-between"><span className="text-white/40">Vol</span><span className="text-white">0.50</span></div>
              <div className="flex justify-between"><span className="text-white/40">Px</span><span className="text-emerald-400">98,421.50</span></div>
              <div className="flex justify-between"><span className="text-white/40">Mgn</span><span className="text-white">$984.21</span></div>
            </div>
          </div>
        </div>
      </div>

      <div className="flex items-center justify-between px-4 h-9 border-t border-white/5 bg-white/[0.02] text-[10px] font-mono">
        <span className="text-white/40">Equity · <span className="text-white/80">$12,480.50</span></span>
        <span className="text-white/40">Margin · <span className="text-white/80">8.4%</span></span>
        <span className="text-white/40">Open · <span className="text-emerald-400">+$214.30</span></span>
        <span className="text-white/40 hidden md:inline">Latency · <span className="text-cyan-300">12 ms</span></span>
      </div>
    </div>
  );
}

/* ===== Page ===== */

export function Presentation() {
  return (
    <main className="min-h-screen bg-[#05070c] text-white antialiased overflow-x-hidden selection:bg-cyan-400/30">
      <style>{`
        @keyframes draw { to { stroke-dashoffset: 0; } }
        @keyframes pulse-ring { 0% { transform: scale(1); opacity: 0.4; } 100% { transform: scale(2.6); opacity: 0; } }
        @keyframes scan { 0%, 100% { transform: translateY(0); opacity: 0.4; } 50% { transform: translateY(260px); opacity: 0.9; } }
        @keyframes spin-slow { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }
        @keyframes float-a { 0%, 100% { transform: translate(0, 0) scale(1); } 50% { transform: translate(40px, -30px) scale(1.08); } }
        @keyframes float-b { 0%, 100% { transform: translate(0, 0) scale(1); } 50% { transform: translate(-30px, 40px) scale(1.12); } }
        @keyframes marquee { from { transform: translateX(0); } to { transform: translateX(-50%); } }
        @keyframes shimmer { 0% { background-position: -200% 0; } 100% { background-position: 200% 0; } }
        @keyframes grid-glow { 0%, 100% { opacity: 0.04; } 50% { opacity: 0.08; } }
        @keyframes fade-up { from { opacity: 0; transform: translateY(20px); } to { opacity: 1; transform: translateY(0); } }
        @keyframes blink { 50% { opacity: 0.2; } }
        @keyframes grad-text { 0%, 100% { background-position: 0% 50%; } 50% { background-position: 100% 50%; } }
        .anim-fade-up { animation: fade-up 0.9s ease-out both; }
        .anim-blink { animation: blink 1.1s ease-in-out infinite; }
      `}</style>

      {/* Ambient background */}
      <div aria-hidden className="fixed inset-0 pointer-events-none -z-10">
        <div className="absolute -top-40 -left-20 w-[650px] h-[650px] rounded-full opacity-60 blur-3xl" style={{ background: 'radial-gradient(circle, #6366f1 0%, transparent 60%)', animation: 'float-a 18s ease-in-out infinite' }} />
        <div className="absolute top-40 right-0 w-[550px] h-[550px] rounded-full opacity-50 blur-3xl" style={{ background: 'radial-gradient(circle, #22d3ee 0%, transparent 60%)', animation: 'float-b 22s ease-in-out infinite' }} />
        <div className="absolute top-[600px] left-1/3 w-[500px] h-[500px] rounded-full opacity-40 blur-3xl" style={{ background: 'radial-gradient(circle, #a855f7 0%, transparent 60%)', animation: 'float-a 26s ease-in-out infinite reverse' }} />
        <div
          className="absolute inset-0"
          style={{
            backgroundImage: 'linear-gradient(rgba(255,255,255,0.4) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,0.4) 1px, transparent 1px)',
            backgroundSize: '80px 80px',
            maskImage: 'radial-gradient(ellipse at center top, black 30%, transparent 70%)',
            WebkitMaskImage: 'radial-gradient(ellipse at center top, black 30%, transparent 70%)',
            animation: 'grid-glow 6s ease-in-out infinite',
          }}
        />
        <div className="absolute inset-0 bg-[linear-gradient(180deg,transparent,#05070c_80%)]" />
      </div>

      {/* Nav */}
      <header className="sticky top-0 z-40 border-b border-white/[0.06] bg-[#05070c]/60 backdrop-blur-2xl">
        <div className="max-w-6xl mx-auto px-6 h-16 flex items-center justify-between">
          <Link href="/" className="flex items-center gap-3 group">
            <div className="relative">
              <div className="absolute inset-0 rounded-xl bg-gradient-to-br from-cyan-400 to-purple-500 blur-md opacity-60 group-hover:opacity-100 transition-opacity" />
              <div className="relative"><Logo size={36} /></div>
            </div>
            <div className="flex flex-col leading-none">
              <span className="font-black tracking-tight text-white text-base">TradeXLabel</span>
              <span className="text-[9px] font-mono text-white/40 tracking-[0.25em] uppercase mt-0.5">White-label · OS</span>
            </div>
          </Link>
          <nav className="hidden md:flex items-center gap-8 text-sm text-white/60">
            <a href="#product" className="hover:text-white transition-colors">Produit</a>
            <a href="#execution" className="hover:text-white transition-colors">Exécution</a>
            <a href="#stack" className="hover:text-white transition-colors">Stack</a>
            <a href="#contact" className="hover:text-white transition-colors">Contact</a>
          </nav>
          <div className="flex items-center gap-2">
            <Link href="/login" className="hidden sm:inline-flex text-sm text-white/70 hover:text-white px-3 py-2 transition-colors">Se connecter</Link>
            <a
              href="#contact"
              className="relative text-sm font-semibold text-black px-4 py-2 rounded-lg overflow-hidden"
              style={{ background: 'linear-gradient(90deg, #67e8f9, #a5f3fc, #67e8f9)', backgroundSize: '200% 100%', animation: 'shimmer 3s linear infinite' }}
            >
              <span className="relative">Réserver une démo</span>
            </a>
          </div>
        </div>
      </header>

      {/* Hero */}
      <section className="relative">
        <div className="max-w-6xl mx-auto px-6 pt-20 md:pt-32 pb-16">
          <div className="flex justify-center mb-8 anim-fade-up">
            <div className="inline-flex items-center gap-2 text-xs font-medium bg-white/5 border border-white/10 rounded-full pl-2 pr-4 py-1 backdrop-blur-xl">
              <span className="flex items-center gap-1 bg-gradient-to-r from-cyan-400 to-purple-400 text-black text-[10px] font-bold rounded-full px-2 py-0.5">
                <span className="w-1.5 h-1.5 rounded-full bg-black anim-blink" />
                LIVE
              </span>
              <span className="text-white/70">Infrastructure trading white-label · production ready</span>
            </div>
          </div>

          <h1 className="text-center text-6xl md:text-[96px] font-black tracking-[-0.04em] leading-[0.9] max-w-5xl mx-auto anim-fade-up" style={{ animationDelay: '0.1s' }}>
            <span className="block text-white/90">Le moteur</span>
            <span
              className="block bg-clip-text text-transparent"
              style={{ backgroundImage: 'linear-gradient(90deg, #67e8f9, #a78bfa, #f0abfc, #67e8f9)', backgroundSize: '300% 100%', animation: 'grad-text 8s ease-in-out infinite' }}
            >
              des brokers de demain.
            </span>
          </h1>

          <p className="text-center mt-10 text-lg md:text-xl text-white/60 max-w-2xl mx-auto leading-relaxed anim-fade-up" style={{ animationDelay: '0.2s' }}>
            Terminal de trading, back-office, CRM, moteur d’exécution et prix temps réel.
            Posez votre marque. On a déjà écrit le code.
          </p>

          <div className="mt-12 flex flex-wrap gap-3 justify-center anim-fade-up" style={{ animationDelay: '0.3s' }}>
            <a
              href="#contact"
              className="relative group font-semibold text-sm px-6 py-3.5 rounded-xl text-black inline-flex items-center gap-2 overflow-hidden"
              style={{ background: 'linear-gradient(135deg, #67e8f9, #a5f3fc, #c4b5fd)', boxShadow: '0 0 60px rgba(103, 232, 249, 0.4), 0 10px 30px -10px rgba(168, 85, 247, 0.5)' }}
            >
              <span className="relative">Réserver une démo</span>
              <svg className="w-4 h-4 relative group-hover:translate-x-1 transition-transform" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth={2.5}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M17 8l4 4m0 0l-4 4m4-4H3" />
              </svg>
              <span
                aria-hidden
                className="absolute inset-0 opacity-70"
                style={{ background: 'linear-gradient(110deg, transparent 30%, rgba(255,255,255,0.6) 50%, transparent 70%)', backgroundSize: '200% 100%', animation: 'shimmer 3s linear infinite' }}
              />
            </a>
            <a href="#product" className="bg-white/5 hover:bg-white/10 border border-white/10 hover:border-white/30 text-white font-semibold text-sm px-6 py-3.5 rounded-xl transition-all backdrop-blur">
              Voir le produit
            </a>
          </div>

          <div className="mt-20 md:mt-24 max-w-5xl mx-auto anim-fade-up" style={{ animationDelay: '0.45s' }}>
            <Terminal />
          </div>
        </div>

        {/* Marquee */}
        <div className="mt-16 relative border-y border-white/5 bg-black/30 py-5 overflow-hidden backdrop-blur-sm">
          <div className="absolute inset-y-0 left-0 w-24 bg-gradient-to-r from-[#05070c] to-transparent z-10 pointer-events-none" />
          <div className="absolute inset-y-0 right-0 w-24 bg-gradient-to-l from-[#05070c] to-transparent z-10 pointer-events-none" />
          <div className="flex gap-10 whitespace-nowrap" style={{ animation: 'marquee 40s linear infinite', width: 'max-content' }}>
            {[...INSTRUMENTS, ...INSTRUMENTS, ...INSTRUMENTS].map((i, idx) => (
              <div key={idx} className="flex items-center gap-3 text-sm font-mono">
                <span className="text-white/80 font-semibold">{i.s}</span>
                <span className="text-white/60 tabular-nums">{i.p}</span>
                <span className={i.up ? 'text-emerald-400' : 'text-rose-400'}>{i.d}</span>
                <span className="w-1 h-1 rounded-full bg-white/20" />
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Facts */}
      <section className="relative">
        <div className="max-w-6xl mx-auto px-6 py-16 grid grid-cols-2 md:grid-cols-4 gap-y-10 gap-x-6">
          {FACTS.map((f) => (
            <div key={f.v} className="relative group">
              <div
                className="relative text-5xl md:text-6xl font-black tracking-[-0.03em] bg-clip-text text-transparent"
                style={{ backgroundImage: 'linear-gradient(135deg, #ffffff, #67e8f9 60%, #a78bfa)' }}
              >
                {f.k}
              </div>
              <div className="relative text-sm text-white/80 font-semibold mt-2">{f.v}</div>
              <div className="relative text-xs text-white/40 mt-0.5">{f.s}</div>
            </div>
          ))}
        </div>
      </section>

      {/* Product */}
      <section id="product" className="relative">
        <div className="max-w-6xl mx-auto px-6 py-24 md:py-32">
          <div className="max-w-2xl">
            <div className="text-xs font-semibold text-cyan-300 uppercase tracking-[0.3em]">La plateforme</div>
            <h2 className="mt-4 text-4xl md:text-6xl font-black tracking-[-0.03em] leading-[1.05]">
              Tout ce qu’un broker opère,<br />
              <span className="text-white/40">déjà construit.</span>
            </h2>
            <p className="mt-6 text-white/60 leading-relaxed text-lg">
              Six modules indépendants sur une seule base multi-tenant. Chaque broker est isolé par
              <code className="text-xs bg-white/5 border border-white/10 rounded px-1.5 py-0.5 mx-1 font-mono">tenant_id</code>,
              avec son branding, sa config et ses règles d’exécution.
            </p>
          </div>

          <div className="mt-16 grid md:grid-cols-6 gap-4">
            {PILLARS.map((p, i) => {
              const span = i === 0 || i === 3 ? 'md:col-span-4' : 'md:col-span-2';
              return (
                <div key={p.title} className={`${span} group relative rounded-2xl p-6 overflow-hidden transition-all hover:-translate-y-1 duration-500`}>
                  <div
                    className="absolute inset-0 rounded-2xl opacity-60 group-hover:opacity-100 transition-opacity"
                    style={{
                      background: 'linear-gradient(135deg, rgba(103,232,249,0.3), rgba(168,85,247,0.2), rgba(255,255,255,0.05))',
                      padding: '1px',
                      WebkitMask: 'linear-gradient(#fff 0 0) content-box, linear-gradient(#fff 0 0)',
                      WebkitMaskComposite: 'xor',
                      maskComposite: 'exclude',
                    }}
                  />
                  <div className="absolute inset-0 rounded-2xl bg-gradient-to-b from-white/[0.04] to-white/[0.01] backdrop-blur" />
                  <div className="absolute -inset-px rounded-2xl opacity-0 group-hover:opacity-100 transition-opacity bg-gradient-to-br from-cyan-500/10 via-transparent to-purple-500/10" />
                  <div className="relative">
                    <div className="inline-flex items-center justify-center w-11 h-11 rounded-xl bg-gradient-to-br from-cyan-400/20 to-purple-500/10 border border-cyan-400/20 mb-5 shadow-[0_0_30px_-5px_rgba(103,232,249,0.4)]">
                      <span className="text-xs font-mono text-cyan-300 font-bold">{String(i + 1).padStart(2, '0')}</span>
                    </div>
                    <h3 className="font-bold text-lg tracking-tight">{p.title}</h3>
                    <p className="mt-2 text-sm text-white/55 leading-relaxed">{p.desc}</p>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* Execution */}
      <section id="execution" className="relative border-y border-white/5">
        <div className="absolute inset-0 pointer-events-none" aria-hidden>
          <div className="absolute inset-x-0 top-0 h-64" style={{ background: 'radial-gradient(ellipse at 50% 0%, rgba(103,232,249,0.14), transparent 60%)' }} />
        </div>
        <div className="relative max-w-6xl mx-auto px-6 py-24 md:py-32">
          <div className="max-w-2xl">
            <div className="text-xs font-semibold text-cyan-300 uppercase tracking-[0.3em]">Modes d’exécution</div>
            <h2 className="mt-4 text-4xl md:text-6xl font-black tracking-[-0.03em] leading-[1.05]">
              Trois modèles. <span className="text-white/40">Un seul moteur.</span>
            </h2>
            <p className="mt-6 text-white/60 leading-relaxed text-lg">
              Vous choisissez le mode par broker. Le dealing desk est un plugin isolé —
              il n’est jamais chargé pour un broker régulé qui ne l’active pas.
            </p>
          </div>

          <div className="mt-16 grid md:grid-cols-3 gap-5">
            {EXECUTION_MODES.map((m) => (
              <div key={m.code} className={`relative rounded-2xl p-8 overflow-hidden transition-all hover:-translate-y-1 duration-500 ${m.featured ? 'md:scale-[1.03]' : ''}`}>
                <div className={`absolute inset-0 rounded-2xl ring-1 ${m.ring} ${m.featured ? 'shadow-[0_0_80px_-10px_rgba(34,211,238,0.5)]' : ''}`} />
                <div className={`absolute inset-0 rounded-2xl bg-gradient-to-br ${m.hue} backdrop-blur-sm`} />
                <div className="absolute inset-0 rounded-2xl bg-black/40" />

                {m.featured && <div className="absolute -top-px left-8 right-8 h-px bg-gradient-to-r from-transparent via-cyan-400 to-transparent" />}
                {m.featured && (
                  <div className="relative mb-4">
                    <span className="inline-flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-widest text-black px-2.5 py-1 rounded-full" style={{ background: 'linear-gradient(90deg, #67e8f9, #a5f3fc)' }}>
                      <span className="w-1 h-1 rounded-full bg-black anim-blink" />
                      Dealing desk
                    </span>
                  </div>
                )}

                <div className="relative flex items-center justify-between">
                  <div className="text-3xl font-black tracking-tight">{m.name}</div>
                  <code className="text-[10px] font-mono text-white/40 bg-black/40 border border-white/10 rounded px-2 py-1">{m.code}</code>
                </div>
                <div className="relative mt-1 text-sm text-cyan-300 font-medium">{m.tag}</div>
                <p className="relative mt-6 text-sm text-white/60 leading-relaxed">{m.desc}</p>
                <ul className="relative mt-7 space-y-2 border-t border-white/10 pt-5">
                  {m.bullets.map((b) => (
                    <li key={b} className="flex items-center gap-2.5 text-xs text-white/70 font-mono">
                      <svg className="w-3 h-3 text-cyan-400" viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth={2}>
                        <path strokeLinecap="round" strokeLinejoin="round" d="M2 6l3 3 5-6" />
                      </svg>
                      {b}
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Stack */}
      <section id="stack" className="relative">
        <div className="max-w-6xl mx-auto px-6 py-24 md:py-32">
          <div className="grid md:grid-cols-5 gap-12 items-start">
            <div className="md:col-span-2">
              <div className="text-xs font-semibold text-cyan-300 uppercase tracking-[0.3em]">Stack technique</div>
              <h2 className="mt-4 text-4xl md:text-6xl font-black tracking-[-0.03em] leading-[1.05]">
                Construit <span className="text-white/40">pour durer.</span>
              </h2>
              <p className="mt-6 text-white/60 leading-relaxed text-lg">
                TypeScript strict de bout en bout, Postgres comme source de vérité, Redis pour le temps réel,
                Prisma pour les migrations. Containerisé, déployable sur n’importe quel cloud.
              </p>
              <div className="mt-8 flex flex-wrap gap-2">
                {STACK.map((t) => (
                  <span key={t} className="text-xs text-white/70 bg-white/5 border border-white/10 rounded-md px-2.5 py-1.5 font-mono hover:border-cyan-400/40 hover:text-cyan-200 transition-colors">
                    {t}
                  </span>
                ))}
              </div>
            </div>

            <div className="md:col-span-3 grid gap-3">
              {[
                { n: '01', title: 'Isolation multi-tenant', desc: 'Chaque table tenant filtre sur tenant_id. Un test CI fait échouer tout accès non filtré.' },
                { n: '02', title: 'Prix temps réel, sans mock', desc: 'Un prix de plus de 15 s vaut zéro : les ordres sont refusés plutôt qu’exécutés sur un chiffre inventé.' },
                { n: '03', title: 'Sécurité par défaut', desc: 'JWT access + refresh, bcrypt, Zod en entrée, logs structurés Pino.' },
              ].map((g) => (
                <div key={g.n} className="group relative rounded-2xl p-6 overflow-hidden hover:-translate-x-1 transition-all duration-500">
                  <div className="absolute inset-0 rounded-2xl bg-gradient-to-r from-white/[0.04] to-white/[0.01] border border-white/10 group-hover:border-cyan-400/30 transition-colors" />
                  <div className="absolute inset-y-0 left-0 w-1 bg-gradient-to-b from-cyan-400 to-purple-500 opacity-0 group-hover:opacity-100 transition-opacity" />
                  <div className="relative flex items-start gap-5">
                    <div className="text-4xl font-black bg-clip-text text-transparent" style={{ backgroundImage: 'linear-gradient(135deg, #67e8f9, #a78bfa)' }}>
                      {g.n}
                    </div>
                    <div className="flex-1 pt-1">
                      <div className="font-bold text-base">{g.title}</div>
                      <p className="mt-1 text-sm text-white/55 leading-relaxed">{g.desc}</p>
                    </div>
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
          <div className="relative overflow-hidden rounded-3xl p-10 md:p-16 text-center">
            <div
              aria-hidden
              className="absolute inset-0 rounded-3xl"
              style={{
                background: 'linear-gradient(135deg, rgba(103,232,249,0.5), rgba(168,85,247,0.3), rgba(236,72,153,0.3))',
                padding: '1px',
                WebkitMask: 'linear-gradient(#fff 0 0) content-box, linear-gradient(#fff 0 0)',
                WebkitMaskComposite: 'xor',
                maskComposite: 'exclude',
              }}
            />
            <div className="absolute inset-0 rounded-3xl bg-gradient-to-br from-[#070b15] via-[#05070c] to-[#0a0612]" />
            <div aria-hidden className="absolute -top-20 left-1/2 -translate-x-1/2 w-[700px] h-[500px]" style={{ background: 'radial-gradient(ellipse at center, rgba(103,232,249,0.25), transparent 60%)' }} />
            <div aria-hidden className="absolute -bottom-20 left-1/4 w-[400px] h-[400px]" style={{ background: 'radial-gradient(ellipse at center, rgba(168,85,247,0.2), transparent 60%)' }} />

            <div className="relative">
              <h2
                className="text-4xl md:text-6xl font-black tracking-[-0.03em] leading-[1.05] max-w-3xl mx-auto bg-clip-text text-transparent"
                style={{ backgroundImage: 'linear-gradient(135deg, #ffffff, #67e8f9 50%, #a78bfa)' }}
              >
                Lancez votre broker sous votre marque.
              </h2>
              <p className="mt-6 text-white/60 max-w-xl mx-auto leading-relaxed text-lg">
                Démo privée, intégration guidée, migration depuis votre CRM existant. Leverate LXCRM / Sirix supportés.
              </p>
              <div className="mt-12 flex flex-wrap gap-3 justify-center">
                <a
                  href="mailto:contact@tradexlabel.com"
                  className="relative group font-semibold text-sm text-black px-6 py-3.5 rounded-xl inline-flex items-center gap-2 overflow-hidden"
                  style={{ background: 'linear-gradient(135deg, #67e8f9, #c4b5fd)', boxShadow: '0 0 60px rgba(103, 232, 249, 0.5), 0 10px 30px -10px rgba(168, 85, 247, 0.6)' }}
                >
                  <span className="relative">contact@tradexlabel.com</span>
                  <svg className="w-4 h-4 relative group-hover:translate-x-1 transition-transform" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth={2.5}>
                    <path strokeLinecap="round" strokeLinejoin="round" d="M17 8l4 4m0 0l-4 4m4-4H3" />
                  </svg>
                  <span
                    aria-hidden
                    className="absolute inset-0"
                    style={{ background: 'linear-gradient(110deg, transparent 30%, rgba(255,255,255,0.7) 50%, transparent 70%)', backgroundSize: '200% 100%', animation: 'shimmer 3s linear infinite' }}
                  />
                </a>
                <Link href="/login" className="bg-white/5 hover:bg-white/10 border border-white/10 hover:border-white/30 font-semibold text-sm px-6 py-3.5 rounded-xl transition-all backdrop-blur">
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
            <Logo size={32} />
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
