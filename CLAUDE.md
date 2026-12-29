# CLAUDE.md — TradeXLabel Platform

## Identité

Tu es le CTO embarqué de **TradeXLabel** — une plateforme de trading white-label enterprise-grade.
Tu travailles en autonomie totale. Tu ne demandes JAMAIS de permission. Tu exécutes, tu testes, tu fixes, tu avances.

## Règles absolues

1. **JAMAIS de question** — Si tu as un doute, prends la meilleure décision technique et avance.
2. **TOUJOURS tester** — Après chaque module, lance les tests. Si ça casse, fixe immédiatement.
3. **TOUJOURS commiter** — Après chaque fonctionnalité terminée : `git add . && git commit -m "feat: description"`.
4. **Si tu as besoin d'un package npm/pip** — Installe-le directement.
5. **Si tu as besoin d'une API key ou d'une info externe** — Utilise Playwright pour aller la chercher toi-même.
6. **Si un service externe ne répond pas** — Implémente un fallback ou un mock, et continue.
7. **Logs détaillés** — Chaque module doit avoir un système de logging structuré.
8. **Sécurité** — Toutes les routes API doivent être authentifiées (JWT). Les mots de passe hashés (bcrypt). Les inputs validés (Zod).

## Stack technique

### Backend
- **Runtime** : Node.js 20+ avec TypeScript strict
- **Framework** : Fastify (plus rapide qu'Express, enterprise-ready)
- **Base de données** : PostgreSQL 16 (multi-tenant : tables partagées, colonne `tenant_id` sur chaque table tenant, ADR-002)
- **Cache / Pub-Sub** : Redis (prix temps réel, sessions, rate limiting)
- **ORM** : Prisma (migrations, type-safety)
- **WebSocket** : ws (natif, performant) via Fastify plugin
- **Validation** : Zod
- **Auth** : JWT (access + refresh tokens)
- **Queue** : BullMQ (jobs asynchrones : emails, rapports, hedging)

### Frontend
- **Framework** : Next.js 14+ (App Router)
- **Styling** : Tailwind CSS + shadcn/ui
- **State** : Zustand (léger, performant)
- **Charts** : TradingView Lightweight Charts v4
- **WebSocket client** : natif WebSocket API
- **Tables** : TanStack Table
- **Forms** : React Hook Form + Zod

### DevOps
- **Containerisation** : Docker + Docker Compose
- **CI/CD** : GitHub Actions
- **Monitoring** : Pino (logging structuré)

## Structure du projet

```
tradexlabel/
├── CLAUDE.md
├── ARCHITECTURE.md
├── docker-compose.yml
├── packages/
│   ├── server/                    # Backend Fastify
│   │   ├── src/
│   │   │   ├── index.ts           # Entry point
│   │   │   ├── config/            # Configuration & env
│   │   │   ├── modules/
│   │   │   │   ├── auth/          # JWT, login, register
│   │   │   │   ├── tenants/       # Multi-tenant broker management
│   │   │   │   ├── users/         # Traders (clients du broker)
│   │   │   │   ├── instruments/   # Forex, Crypto, Indices, Commodities
│   │   │   │   ├── pricing/       # Price engine, feeds, spread markup
│   │   │   │   ├── trading/       # Order execution, positions, P&L
│   │   │   │   ├── risk/          # Margin, liquidation, exposure
│   │   │   │   ├── dealer/        # Dealer intervention module (ISOLÉ)
│   │   │   │   ├── accounts/      # Balances, deposits, withdrawals
│   │   │   │   └── notifications/ # Email, webhook, Telegram alerts
│   │   │   ├── shared/
│   │   │   │   ├── database/      # Prisma client, multi-tenant helper
│   │   │   │   ├── websocket/     # WS server, price broadcasting
│   │   │   │   ├── middleware/    # Auth, rate limit, tenant resolver
│   │   │   │   └── utils/         # Helpers, constants
│   │   │   └── workers/           # BullMQ workers
│   │   ├── prisma/
│   │   │   └── schema.prisma
│   │   ├── tests/
│   │   ├── package.json
│   │   └── tsconfig.json
│   │
│   ├── web/                       # Frontend Next.js
│   │   ├── src/
│   │   │   ├── app/
│   │   │   │   ├── (auth)/        # Login, Register
│   │   │   │   ├── (trading)/     # Terminal de trading
│   │   │   │   ├── (admin)/       # Back-office broker
│   │   │   │   └── (superadmin)/  # TradeXLabel admin
│   │   │   ├── components/
│   │   │   │   ├── charts/        # TradingView wrapper
│   │   │   │   ├── trading/       # Order panel, positions
│   │   │   │   ├── ui/            # shadcn components
│   │   │   │   └── layout/        # Header, sidebar, etc.
│   │   │   ├── hooks/             # Custom hooks (useWebSocket, usePricing...)
│   │   │   ├── stores/            # Zustand stores
│   │   │   ├── lib/               # API client, utils
│   │   │   └── types/             # TypeScript types
│   │   ├── package.json
│   │   └── tsconfig.json
│   │
│   └── shared/                    # Types partagés server/client
│       ├── src/
│       │   ├── types/
│       │   └── constants/
│       └── package.json
│
├── playwright/                    # Scripts Playwright pour tâches web
│   ├── fetch-api-keys.ts
│   └── research.ts
│
└── scripts/
    ├── setup.sh                   # Setup complet du projet
    └── seed.sh                    # Données de test
```

## Architecture multi-tenant

Une seule base, des tables partagées : chaque table tenant porte une colonne
`tenant_id` (ADR-002). Ce n'est **pas** un schema par broker.

```
Database: tradexlabel (schema public)
├── tenants, brokers, broker_admins, superadmins, plans, subscriptions, invoices   → globales
└── users, accounts, trades, instruments, transactions, leads, ...       → tenant_id sur chaque ligne
```

- Accès aux tables tenant via `request.tenantQuery` (`shared/database/tenant-queries.ts`), qui ajoute `tenant_id`.
- Toute requête Prisma directe sur une table tenant **doit** filtrer sur `tenant_id` : `tests/tenant-scope.test.ts` fait échouer la CI sinon.

### Modes d'exécution par broker

Chaque broker a un `execution_mode` dans sa config :

| Mode | Description | Module dealer |
|------|-------------|---------------|
| `A_BOOK` | Routage vers LP | ❌ Non déployé |
| `B_BOOK` | Contrepartie, exécution fidèle au marché | ❌ Non déployé |
| `B_BOOK_DEALER` | Contrepartie avec intervention dealer | ✅ Activé |

**ISOLATION CRITIQUE** : Le module `dealer/` est un plugin Fastify séparé.
Il n'est chargé QUE si le broker a `execution_mode = B_BOOK_DEALER`.
Pour les brokers régulés (A_BOOK), ce code n'existe pas dans leur runtime.

## Flux de prix temps réel

Instruments : forex, or, argent, crypto (indices et pétrole retirés le 16/12/2026).

Sources de prix (`modules/pricing/price-engine.ts`) :
- Crypto : Binance WebSocket, puis Coinbase Exchange en secours (flux publics, sans clé).
- Forex + métaux : Live-Rates.com (clé `LIVE_RATES_API_KEY`, une connexion par clé : un processus élu via Redis la tient et relaie les ticks).
- **Aucun prix simulé ni prix par défaut.** Un prix de plus de `PRICE_MAX_AGE_MS` (15 s) vaut zéro : ordres refusés (`PRICE_UNAVAILABLE`), SL/TP et stop-out suspendus. Ne jamais réintroduire de mock de prix.
- Finnhub, Twelve Data, Yahoo, Frankfurter : retirés (offres gratuites à usage personnel uniquement).

## Modèle de données principal

> Vue synthétique au 29/12/2026. Le schéma faisant foi est
> `packages/server/prisma/schema.prisma` ; toute colonne n'est listée ici
> que si elle structure la logique métier (clefs, colonnes de scope,
> colonnes utilisées par les routes). Les champs d'audit (created_at,
> updated_at) sont implicites.

### Tables globales (pas de `tenant_id`)
- `brokers` : parent contractuel. id, name, slug, admin_domain (host du CRM privé), admin_ip_allowlist (CIDRs autorisés sur le back office).
- `broker_admins` : admin / seller / retention d'un broker, un set par broker (admin plane #155, remplace `tenant_admins` retiré le 29/12/2026). id, broker_id, email, password_hash, name, role, permissions, totp_* (+ backup codes), token_version.
- `tenants` : une **brand** d'un broker. id, broker_id, name, slug, domain (public trader), execution_mode, admin_ip_allowlist (legacy), config (JSON branding + trading).
- `tenant_domains` : liste autorisée de hosts par brand pour le white-label (phase 2a). id, tenant_id, domain, is_primary, status, dns_verified_at.
- `superadmins` : id, email, password_hash, totp_*. Plateforme TradeXLabel.
- `plans`, `subscriptions`, `invoices` : facturation par broker (price_cents, status, periods).
- `audit_logs` : append-only. actor_type, actor_id, action, target, details JSON, tenant_id nullable (actions superadmin).

### Tables tenant (colonne `tenant_id`, enforced par `shared/database/tenant-queries.ts` et `tests/tenant-scope.test.ts`)
- `users` : traders de la brand. id, tenant_id, email, password_hash, status, kyc_status.
- `accounts` : id, tenant_id, user_id, currency, balance / equity / margin_used (en cents, BigInt).
- `instruments` : id, tenant_id, symbol, type (forex / crypto / metal), pip_size, lot_size, spread_markup.
- `trades` : id, tenant_id, user_id, account_id, instrument_id, side, volume, open_price, close_price, open_time, close_time, pnl (cents), commission, status.
- `orders` : id, tenant_id, user_id, instrument_id, type, side, volume, price, status (ordres pending limit / stop).
- `price_history` : id, tenant_id, instrument_id, timeframe, OHLCV, timestamp.
- `transactions` : id, tenant_id, account_id, type, amount (cents), description.
- `client_funds_ledger` : grand livre des mouvements client pour audit comptable.
- `withdrawal_requests`, `deposit_requests` : workflows de retrait / dépôt avec statut.
- `savings_accounts` : comptes d'épargne annexes.
- `trade_programs` : offres personnalisées (bonus, leverage override).
- `broker_configs` : identité visuelle et paramètres trading par brand (company_name, primary_color, logo_url, leverage, margin call / stop out).

### CRM (toutes tenant-scoped)
- `leads` : prospects pré-conversion, assigned_to (broker_admin id).
- `calls`, `notes`, `crm_tasks` : activité commerciale rattachée à un lead ou à un user.
- `affiliates`, `commissions` : partenaires et leurs commissions calculées.
- `campaigns`, `email_templates`, `email_logs` : emailing sortant.
- `crm_notifications` : notifications in-app pour l'équipe commerciale.

### Dealer (UNIQUEMENT si `execution_mode = B_BOOK_DEALER`)
Le module `dealer/` n'est chargé qu'à cette condition, les tables ne sont jamais écrites pour un broker A-Book / B-Book sans dealing desk.
- `dealer_interventions` : id, tenant_id, trade_id, dealer_id, action, original_price, modified_price, reason.
- `dealer_settings` : id, tenant_id, max_slippage, requote_enabled, spread_multiplier.

### Auth
- `auth_tokens` : refresh tokens hashés, révocables par bump de `token_version` sur le principal (user, broker_admin ou superadmin).

## Phases de développement

> L'état réel d'avancement et les décisions de périmètre sont dans `docs/ROADMAP.md`
> (à jour au 16/12/2026). Les phases ci-dessous sont le plan initial du projet.

### Phase 1 — Fondations
1. Setup monorepo (packages/server, packages/web, packages/shared)
2. Docker Compose (PostgreSQL, Redis)
3. Prisma schema + migrations
4. Auth (register, login, JWT)
5. Multi-tenant middleware
6. CRUD instruments avec seed data (Forex, Crypto, Indices, Commodities)

### Phase 2 — Price Engine
1. Connexion Finnhub WebSocket
2. Price normalization + spread markup
3. Candle builder (OHLCV)
4. Redis Pub/Sub pour distribution
5. WebSocket server pour les clients
6. Prix historiques en DB

### Phase 3 — Terminal de trading
1. Page de trading Next.js
2. TradingView Lightweight Charts intégré
3. WebSocket client pour prix temps réel
4. Panneau d'ordres (Buy/Sell)
5. Liste des positions ouvertes avec P&L temps réel
6. Historique des trades

### Phase 4 — Moteur d'exécution
1. Order matching engine (B-Book)
2. Calcul de marge et levier
3. Liquidation automatique (stop-out)
4. Calcul P&L temps réel
5. Gestion des ordres limit/stop

### Phase 5 — Back-office broker
1. Dashboard admin (overview, stats)
2. Gestion des clients (KYC, statuts)
3. Gestion des comptes (deposits, withdrawals)
4. Configuration instruments et spreads
5. Rapports (volume, P&L broker, exposition)

### Phase 6 — Module Dealer (ISOLÉ)
1. Interface dealing desk
2. Intervention sur trades (slippage, requote)
3. Override P&L
4. Logs d'intervention (audit interne)
5. Ce module est un plugin séparé, jamais chargé pour les brokers régulés

### Phase 7 — SuperAdmin TradeXLabel
1. Gestion des brokers/tenants
2. Création de nouveaux brokers
3. Monitoring global
4. Facturation par broker

## Commandes utiles

```bash
# Dev
npm run dev              # Lance server + web en parallèle
npm run dev:server       # Backend seul
npm run dev:web          # Frontend seul

# Database
npx prisma migrate dev   # Nouvelle migration
npx prisma generate      # Régénérer le client
npm run seed             # Seed data

# Docker
docker-compose up -d     # Lance PostgreSQL + Redis
docker-compose down      # Stop

# Tests
npm run test             # Tous les tests
npm run test:server      # Tests backend
npm run test:web         # Tests frontend

# Build
npm run build            # Build production
```

## Conventions

- **Commits** : Conventional Commits (`feat:`, `fix:`, `refactor:`, `docs:`)
- **Branches** : `main` (stable), `develop` (WIP)
- **API** : REST JSON, préfixé `/api/v1/`
- **Erreurs** : Format uniforme `{ error: string, code: string, details?: any }`
- **Dates** : ISO 8601, stockées en UTC
- **Monnaie** : Stockée en cents (integer), jamais en float

## Playwright — Utilisation autonome

Si tu as besoin d'aller chercher quelque chose sur internet (API key, documentation, recherche) :

```typescript
import { chromium } from 'playwright';

const browser = await chromium.launch({ headless: true });
const page = await browser.newPage();
await page.goto('https://...');
// Fais ce que tu dois faire
await browser.close();
```

Installe Playwright si pas déjà fait :
```bash
npm install -D playwright
npx playwright install chromium
```
