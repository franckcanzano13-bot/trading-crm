import Link from 'next/link';

const EXECUTION_MODES = [
  {
    code: 'A_BOOK',
    name: 'A-Book',
    tag: 'Routage LP',
    desc: 'Les ordres partent chez vos liquidity providers. Vous touchez la commission, pas la perte du client. Le module dealer n’est pas chargé.',
  },
  {
    code: 'B_BOOK',
    name: 'B-Book',
    tag: 'Contrepartie fidèle',
    desc: 'Vous êtes la contrepartie, mais l’exécution reflète le marché à l’instant. Pas d’intervention humaine sur les prix.',
  },
  {
    code: 'B_BOOK_DEALER',
    name: 'B-Book + Dealer',
    tag: 'Dealing desk intégré',
    desc: 'Même moteur que B-Book, avec un desk qui peut requoter, modifier un slippage ou fermer manuellement. Audit interne complet.',
  },
];

const PILLARS = [
  {
    title: 'Terminal trader',
    bullets: [
      'Graphiques TradingView Lightweight Charts',
      'Prix temps réel via WebSocket',
      'Ordres au marché, limit, stop, SL/TP',
      'P&L, marge et équité recalculés en direct',
    ],
  },
  {
    title: 'Back-office broker',
    bullets: [
      'KYC, dépôts et retraits',
      'Configuration spread et levier par instrument',
      'Rapports volume, P&L, exposition',
      'Comptes, soldes et transactions',
    ],
  },
  {
    title: 'CRM intégré',
    bullets: [
      'Leads, pipeline et campagnes',
      'Appels, notes et tâches par client',
      'Import LXCRM / Sirix (Leverate)',
      'Tableaux filtrables et scoring',
    ],
  },
  {
    title: 'Moteur de prix',
    bullets: [
      'Forex et métaux — Live-Rates',
      'Crypto — Binance, fallback Coinbase',
      'Markup de spread par instrument',
      'Prix obsolètes : ordres refusés, pas de mock',
    ],
  },
  {
    title: 'Risque et liquidation',
    bullets: [
      'Calcul de marge en continu',
      'Stop-out automatique',
      'Protection solde négatif',
      'Suspension si flux de prix indisponible',
    ],
  },
  {
    title: 'Dealing desk (optionnel)',
    bullets: [
      'Plugin isolé, chargé uniquement en B-Book + Dealer',
      'Requote, override P&L, slippage dirigé',
      'Trade Programs automatiques',
      'Logs d’intervention horodatés',
    ],
  },
];

const STACK = [
  'Node.js 20', 'TypeScript strict', 'Fastify', 'PostgreSQL 16', 'Redis',
  'Prisma', 'BullMQ', 'Next.js 14', 'Tailwind CSS', 'shadcn/ui', 'TradingView', 'Docker',
];

const INSTRUMENTS = [
  { label: 'Forex', sub: 'Paires majeures et mineures' },
  { label: 'Métaux', sub: 'Or, argent' },
  { label: 'Crypto', sub: 'BTC, ETH et plus — 24/7' },
];

export function Presentation() {
  return (
    <main className="min-h-screen bg-background text-foreground">
      {/* Nav */}
      <header className="sticky top-0 z-30 border-b border-border/60 bg-background/80 backdrop-blur">
        <div className="max-w-6xl mx-auto px-6 h-14 flex items-center justify-between">
          <Link href="/" className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-primary flex items-center justify-center shadow-lg shadow-primary/20">
              <span className="font-black text-primary-foreground text-xs tracking-tight">TX</span>
            </div>
            <span className="font-bold tracking-tight">TradeXLabel</span>
          </Link>
          <nav className="hidden md:flex items-center gap-6 text-sm text-muted-foreground">
            <a href="#plateforme" className="hover:text-foreground transition-colors">Plateforme</a>
            <a href="#execution" className="hover:text-foreground transition-colors">Exécution</a>
            <a href="#stack" className="hover:text-foreground transition-colors">Stack</a>
            <a href="#contact" className="hover:text-foreground transition-colors">Contact</a>
          </nav>
          <Link
            href="/login"
            className="text-xs font-semibold bg-primary hover:opacity-90 text-primary-foreground px-3.5 py-2 rounded-lg transition"
          >
            Se connecter
          </Link>
        </div>
      </header>

      {/* Hero */}
      <section className="relative overflow-hidden border-b border-border/60">
        <div className="absolute inset-0 pointer-events-none">
          <div className="absolute -top-40 -right-40 w-[500px] h-[500px] rounded-full bg-blue-500/10 blur-3xl" />
          <div className="absolute -bottom-40 -left-40 w-[500px] h-[500px] rounded-full bg-blue-400/5 blur-3xl" />
        </div>
        <div className="relative max-w-6xl mx-auto px-6 py-24 md:py-32">
          <div className="inline-flex items-center gap-2 text-xs font-medium text-primary bg-primary/10 border border-primary/20 rounded-full px-3 py-1 mb-6">
            <span className="w-1.5 h-1.5 rounded-full bg-primary" />
            Plateforme white-label pour brokers
          </div>
          <h1 className="text-4xl md:text-6xl font-bold tracking-tight leading-[1.05] max-w-3xl">
            Lancez votre broker. <br />
            <span className="text-blue-400">Sans tout réécrire.</span>
          </h1>
          <p className="mt-6 text-base md:text-lg text-muted-foreground max-w-2xl leading-relaxed">
            TradeXLabel fournit le terminal de trading, le back-office, le CRM, le moteur
            d’exécution et les prix temps réel. Vous posez votre marque et vos règles — le
            code tourne déjà.
          </p>
          <div className="mt-10 flex flex-wrap gap-3">
            <a
              href="#contact"
              className="bg-primary hover:opacity-90 text-primary-foreground font-semibold text-sm px-5 py-3 rounded-xl transition shadow-lg shadow-primary/20"
            >
              Demander une démo
            </a>
            <Link
              href="/login"
              className="bg-card border border-border hover:border-primary/40 font-semibold text-sm px-5 py-3 rounded-xl transition"
            >
              Se connecter
            </Link>
          </div>

          {/* Instruments strip */}
          <div className="mt-16 grid grid-cols-3 gap-4 max-w-xl">
            {INSTRUMENTS.map((i) => (
              <div key={i.label} className="bg-card/60 border border-border rounded-xl px-4 py-3">
                <div className="text-lg font-bold text-foreground">{i.label}</div>
                <div className="text-[11px] text-muted-foreground mt-0.5">{i.sub}</div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Plateforme */}
      <section id="plateforme" className="border-b border-border/60">
        <div className="max-w-6xl mx-auto px-6 py-20">
          <div className="max-w-2xl">
            <div className="text-xs font-semibold text-primary uppercase tracking-wider">La plateforme</div>
            <h2 className="mt-2 text-3xl md:text-4xl font-bold tracking-tight">
              Tout ce qu’un broker opère, déjà construit.
            </h2>
            <p className="mt-4 text-muted-foreground leading-relaxed">
              Six modules indépendants qui parlent une seule base de données multi-tenant.
              Chaque broker est isolé par <code className="text-xs bg-card border border-border rounded px-1.5 py-0.5">tenant_id</code>,
              avec son branding, sa config et ses règles d’exécution.
            </p>
          </div>

          <div className="mt-12 grid md:grid-cols-2 lg:grid-cols-3 gap-4">
            {PILLARS.map((p) => (
              <div key={p.title} className="bg-card/60 border border-border rounded-2xl p-6 hover:border-primary/40 transition">
                <h3 className="font-semibold text-base">{p.title}</h3>
                <ul className="mt-4 space-y-2">
                  {p.bullets.map((b) => (
                    <li key={b} className="flex items-start gap-2 text-sm text-muted-foreground leading-relaxed">
                      <svg className="w-4 h-4 mt-0.5 shrink-0 text-primary" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
                        <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
                      </svg>
                      <span>{b}</span>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Exécution */}
      <section id="execution" className="border-b border-border/60 bg-card/20">
        <div className="max-w-6xl mx-auto px-6 py-20">
          <div className="max-w-2xl">
            <div className="text-xs font-semibold text-primary uppercase tracking-wider">Modes d’exécution</div>
            <h2 className="mt-2 text-3xl md:text-4xl font-bold tracking-tight">
              Trois modèles. Un seul moteur.
            </h2>
            <p className="mt-4 text-muted-foreground leading-relaxed">
              Vous choisissez le mode par broker. Le dealing desk est un plugin isolé —
              il n’est jamais chargé pour un broker régulé qui ne l’active pas.
            </p>
          </div>

          <div className="mt-12 grid md:grid-cols-3 gap-4">
            {EXECUTION_MODES.map((m) => (
              <div key={m.code} className="bg-background border border-border rounded-2xl p-6">
                <div className="flex items-center justify-between">
                  <div className="text-lg font-bold">{m.name}</div>
                  <code className="text-[10px] font-mono text-muted-foreground bg-card border border-border rounded px-1.5 py-0.5">
                    {m.code}
                  </code>
                </div>
                <div className="mt-1 text-xs text-primary font-medium">{m.tag}</div>
                <p className="mt-4 text-sm text-muted-foreground leading-relaxed">{m.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Stack */}
      <section id="stack" className="border-b border-border/60">
        <div className="max-w-6xl mx-auto px-6 py-20">
          <div className="grid md:grid-cols-2 gap-12 items-start">
            <div>
              <div className="text-xs font-semibold text-primary uppercase tracking-wider">Stack technique</div>
              <h2 className="mt-2 text-3xl md:text-4xl font-bold tracking-tight">
                Construit pour durer.
              </h2>
              <p className="mt-4 text-muted-foreground leading-relaxed">
                TypeScript strict de bout en bout, Postgres comme source de vérité, Redis
                pour le temps réel, Prisma pour les migrations. Containerisé, déployable
                sur n’importe quel cloud.
              </p>
              <div className="mt-6 flex flex-wrap gap-2">
                {STACK.map((t) => (
                  <span key={t} className="text-xs bg-card border border-border rounded-md px-2.5 py-1 text-muted-foreground">
                    {t}
                  </span>
                ))}
              </div>
            </div>

            <div className="bg-card/60 border border-border rounded-2xl p-6 space-y-4">
              <div className="flex items-start gap-3">
                <div className="w-8 h-8 rounded-lg bg-primary/10 border border-primary/20 flex items-center justify-center shrink-0">
                  <svg className="w-4 h-4 text-primary" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                    <path strokeLinecap="round" strokeLinejoin="round" d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z" />
                  </svg>
                </div>
                <div>
                  <div className="text-sm font-semibold">Isolation multi-tenant</div>
                  <p className="text-xs text-muted-foreground mt-1 leading-relaxed">
                    Chaque table tenant filtre sur <code className="bg-background border border-border rounded px-1">tenant_id</code>.
                    Un test CI fait échouer tout accès non filtré.
                  </p>
                </div>
              </div>
              <div className="flex items-start gap-3">
                <div className="w-8 h-8 rounded-lg bg-primary/10 border border-primary/20 flex items-center justify-center shrink-0">
                  <svg className="w-4 h-4 text-primary" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                    <path strokeLinecap="round" strokeLinejoin="round" d="M13 10V3L4 14h7v7l9-11h-7z" />
                  </svg>
                </div>
                <div>
                  <div className="text-sm font-semibold">Prix temps réel, sans mock</div>
                  <p className="text-xs text-muted-foreground mt-1 leading-relaxed">
                    Un prix de plus de 15 s vaut zéro : les ordres sont refusés
                    plutôt que exécutés sur un chiffre inventé.
                  </p>
                </div>
              </div>
              <div className="flex items-start gap-3">
                <div className="w-8 h-8 rounded-lg bg-primary/10 border border-primary/20 flex items-center justify-center shrink-0">
                  <svg className="w-4 h-4 text-primary" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                    <path strokeLinecap="round" strokeLinejoin="round" d="M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z" />
                  </svg>
                </div>
                <div>
                  <div className="text-sm font-semibold">Sécurité par défaut</div>
                  <p className="text-xs text-muted-foreground mt-1 leading-relaxed">
                    JWT access + refresh, mots de passe bcrypt, validation Zod à l’entrée,
                    logs structurés via Pino.
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* CTA / Contact */}
      <section id="contact" className="border-b border-border/60">
        <div className="max-w-6xl mx-auto px-6 py-24 text-center">
          <h2 className="text-3xl md:text-4xl font-bold tracking-tight max-w-2xl mx-auto">
            Prêt à déployer votre broker sous votre marque ?
          </h2>
          <p className="mt-4 text-muted-foreground max-w-xl mx-auto leading-relaxed">
            Démo privée, intégration guidée, migration depuis votre CRM existant
            (Leverate LXCRM / Sirix supportés).
          </p>
          <div className="mt-8 flex flex-wrap gap-3 justify-center">
            <a
              href="mailto:contact@tradexlabel.com"
              className="bg-primary hover:opacity-90 text-primary-foreground font-semibold text-sm px-5 py-3 rounded-xl transition shadow-lg shadow-primary/20"
            >
              contact@tradexlabel.com
            </a>
            <Link
              href="/login"
              className="bg-card border border-border hover:border-primary/40 font-semibold text-sm px-5 py-3 rounded-xl transition"
            >
              Se connecter
            </Link>
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer className="py-10">
        <div className="max-w-6xl mx-auto px-6 flex flex-col md:flex-row items-start md:items-center justify-between gap-4 text-xs text-muted-foreground">
          <div className="flex items-center gap-2.5">
            <div className="w-6 h-6 rounded-md bg-primary flex items-center justify-center">
              <span className="font-black text-primary-foreground text-[9px]">TX</span>
            </div>
            <span>© {new Date().getFullYear()} TradeXLabel. Tous droits réservés.</span>
          </div>
          <div className="flex items-center gap-5">
            <Link href="/legal/terms" className="hover:text-foreground transition-colors">Conditions</Link>
            <Link href="/legal/privacy" className="hover:text-foreground transition-colors">Confidentialité</Link>
          </div>
        </div>
        <p className="max-w-6xl mx-auto px-6 mt-6 text-[10px] text-muted-foreground/60 leading-relaxed">
          Avertissement : le trading de produits à effet de levier comporte un risque de perte
          significatif. TradeXLabel fournit la technologie ; chaque broker opère sous sa propre
          licence et porte la responsabilité réglementaire envers ses clients.
        </p>
      </footer>
    </main>
  );
}
