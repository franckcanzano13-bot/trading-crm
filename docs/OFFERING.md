# TradeXLabel — Catalogue des options proposables aux brokers

Document de référence commercial/produit. Chaque ligne correspond à une capacité
réellement présente dans le code (route API, modèle Prisma ou écran). Revu le
16 décembre 2026 contre le code et les décisions de périmètre (`docs/ROADMAP.md`) :
pas de brokers régulés pour l'instant, pas de paiement sur la plateforme, pas de
Stripe, instruments forex + métaux + crypto. Les colonnes « Activation » indiquent comment l'option se
configure pour un broker (tenant).

Légende : **Inclus** = disponible pour tout tenant · **Config** = à régler par
le broker ou le superadmin · **Option** = à activer explicitement (flag, build,
plan) · **Roadmap** = pas encore livré.

---

## 1. Modèles d'exécution (choix structurant, par tenant)

| Mode | Pour qui | Ce que ça change | Activation |
|---|---|---|---|
| `A_BOOK` | **Non commercialisé** (brokers régulés reportés) | Aucun routage vers un LP n'existe : le mode garantit seulement l'absence du code dealer (image `BUILD_PROFILE=regulated`, vérifiée en CI). | — |
| `B_BOOK` | Market makers, exécution fidèle au marché | Contrepartie interne, P&L broker suivi dans le ledger `BROKER_OPERATING`. | `execution_mode` |
| `B_BOOK_DEALER` | Dealing desk actif | Tout B_BOOK + module dealer : ouverture de trades à objectif de P&L fixé, override de P&L, clôture programmée, interventions tracées. **À valider par le juriste avant toute vente** (voir ROADMAP). Les réglages slippage / requote / délai sont enregistrés mais pas appliqués. | `execution_mode` + `ENABLE_DEALER_MODULE=1` |

> Le routage réel vers un liquidity provider (A-Book) n'est pas implémenté : le
> mode A_BOOK garantit aujourd'hui l'absence du code dealer, pas la connexion LP.
> Voir Roadmap.

## 2. Trading (côté client final)

| Option | Détail | Activation |
|---|---|---|
| Terminal web | Next.js, TradingView Lightweight Charts, prix temps réel WebSocket, thème clair/sombre. **Desktop uniquement** (non adapté au mobile) | Inclus |
| Classes d'actifs | Forex (8 paires), or, argent, crypto (6) — 16 instruments. Indices et pétrole retirés (pas de flux sous licence) | Config (admin instruments) |
| Types d'ordres | Terminal : Market avec Stop-Loss / Take-Profit modifiables. API : aussi Limit, Stop, OCO, Trailing stop (pas encore dans l'interface) | Inclus |
| Levier | Par compte (défaut 1:100), plafonné par pays du client × instrument (grilles ESMA / FCA / ASIC), affiché au client tel qu'appliqué | Config |
| Protection solde négatif | Clamp ESMA : solde et equity jamais négatifs | Inclus |
| Marge & liquidation | Calcul de marge décimal (decimal.js), stop-out en cascade à 50 % de niveau de marge (fixe : le réglage broker n'est pas encore appliqué), worker de surveillance isolé ; aucun stop-out sur prix périmé | Inclus |
| Timeframes graphiques | 1s, 1m, 5m, 15m, 1h, 4h, 1d. Historique crypto via Binance/Coinbase ; historique forex construit à partir des ticks (repart à vide après redémarrage) | Inclus |
| Sources de prix | Crypto : Binance, Coinbase en secours. Forex et métaux : Live-Rates (licence d'affichage). Aucun prix simulé : sans prix frais le trading est suspendu sur l'instrument ; détection de spikes | Config (clé Live-Rates) |
| Spread markup | Par instrument et par tenant | Config |
| Historique & P&L | Positions ouvertes avec P&L temps réel, historique des trades, transactions | Inclus |
| Comptes | Multi-devises (champ `currency`), **déclarations de dépôt client confirmées par le staff** (montant reçu, référence, ledger), **demandes de retrait client validées par le staff** (KYC approuvé requis, solde libre re-vérifié à l'approbation, ledger de ségrégation) | Inclus |
| Notifications trader | Décision sur un dépôt ou un retrait. Margin call, stop-out et ordre exécuté : **pas encore envoyés** | Inclus |

## 3. Back-office broker

| Option | Détail | Activation |
|---|---|---|
| Dashboard | Vue d'ensemble, stats, positions ouvertes globales | Inclus |
| Gestion clients | Statuts, KYC, comptes, dépôts manuels audités, file des demandes de retrait (approuver / refuser avec motif), confirmation d'email manuelle | Inclus |
| Instruments | Activation, spreads, pip/lot size par tenant | Inclus |
| Rôles staff | Admin (argent, configuration, back-office), Seller (CRM), Retention (CRM + desk) ; droits vérifiés côté serveur | Inclus |
| 2FA staff | TOTP + codes de secours, reset par le superadmin. Côté serveur uniquement : l'écran d'activation et le champ code de la connexion `/admin` restent à faire. Superadmin : 2FA complète (écran inclus) | Inclus (staff : API) |
| Mot de passe oublié | Traders et staff, lien signé 30 min à usage unique, email aux couleurs du broker, audité | Inclus |
| Vérification d'email | Inscription trader confirmée par email (24 h), trading bloqué tant que non confirmée, désactivable par broker | Config |
| Domaine white-label | Le broker est reconnu à partir de son domaine (`trade.broker.com`, `api.` / `www.`) ; les clients ne saisissent jamais d'identifiant | Config (CNAME) |
| IP whitelist | Liste d'IP autorisées pour le CRM/back-office | Config |
| Branding | Nom société, logo, couleur primaire, site, contacts support affichés sur tous les écrans client ; emails aux couleurs du broker | Config (admin) |
| SMTP dédié | Serveur SMTP du broker (mot de passe chiffré AES-256-GCM) | Config |
| Rapports | Rapport de ségrégation des fonds clients ; export MiFIR/EMIR (fichier, pas de transmission à un régulateur) | Inclus |
| Audit | Journal append-only (immutabilité au niveau Postgres) de toutes les opérations financières et administratives | Inclus |

## 4. CRM intégré (vente & rétention)

| Option | Détail | Activation |
|---|---|---|
| Pipeline leads | Kanban, statuts NEW → CONVERTED/LOST, priorités (LOW→VIP), départements Seller/Retention, assignation, bulk assign, import/export | Inclus |
| Conversion 1 clic | Lead → client + compte + premier dépôt (FTD), le tout atomique et tracé dans le ledger | Inclus |
| Appels | Click-to-call SIP (Zoiper), journal d'appels, notes, tâches, relances | Config (domaine SIP) |
| KYC | Envoi/relance/statut/approbation/rejet via un backend KYC externe | Config (`KYC_API_URL`, `KYC_API_KEY`) |
| Emails | Templates par broker, logs d'envoi, notifications internes | Inclus |
| Affiliés | Programmes CPA et CPL avec commissions automatiques sur FTD ; campagnes et UTM ; endpoint public d'injection de leads. Revenue share : enregistré mais **pas calculé** | Inclus |
| Géolocalisation & météo | Enrichissement IP du lead | Inclus |
| Multi-langue | CRM en FR / EN / AR (RTL). Terminal client et back-office en anglais uniquement | Inclus (CRM) |
| Auto-trader programs | Trades à issue fixée sur un panier de clients, exécutés à la demande (pas de planificateur). Même réserve juridique que le module dealer | Option (B_BOOK_DEALER) |
| Bulk trade | Ouvrir un même trade sur plusieurs clients en une opération | Option (B_BOOK_DEALER) |

## 5. Dealing desk (uniquement `B_BOOK_DEALER`)

| Option | Détail |
|---|---|
| Interventions | Slippage, requote, override de prix ou de P&L, clôture instantanée ou programmée |
| Paramètres | `max_slippage`, `requote_enabled`, `spread_multiplier`, `auto_delay_ms` : enregistrés, **pas appliqués** à l'exécution |
| Traçabilité | Table `dealer_interventions` + audit log + ledger de ségrégation |
| Isolation | Plugin séparé, absent du build regulated, absent du routeur si flag désactivé |

## 6. Plateforme & conformité

| Capacité | Détail |
|---|---|
| Multi-tenant | Isolation par `tenant_id` sur chaque requête, tests d'escalade inter-tenant |
| Ségrégation des fonds | Ledger `CLIENT_TRUST` / `BROKER_OPERATING`, dérive calculée en continu, table append-only (MiFID II / FCA CASS / ASIC) |
| Reporting réglementaire | Export MiFIR/EMIR, LEI validé (mod-97) |
| Sécurité | JWT access + refresh (secret séparé, sessions révocables), bcrypt, Zod, CORS whitelist, CSP/Helmet, rate-limit login (partagé via Redis), 2FA superadmin, audit npm bloquant en CI |
| Observabilité | Logs structurés Pino, `/metrics` Prometheus protégé, healthcheck, OpenAPI/Swagger |
| Déploiement | Images Docker api (full / regulated) et web, docker-compose, migrations versionnées, worker séparé, CI qui construit et démarre les images |

## 7. Plans SuperAdmin (facturation TradeXLabel → broker)

Plans seedés, modifiables via `/api/v1/super/plans` :

| Plan | Prix/mois | Max users | Max instruments | Features |
|---|---|---|---|---|
| Starter | 99 $ | 50 | 30 | support email |
| Professional | 299 $ | 500 | 80 | support prioritaire, API |
| Enterprise | 999 $ | 10 000 | 200 | support 24/7, API, white-label complet, domaine custom |

Souscriptions et factures sont gérées côté superadmin (`/super/subscriptions`, `/super/invoices`). **Facturation hors plateforme** (décision du 16/12/2026) : le superadmin marque les factures payées ; un broker qui ne paye pas est désactivé à la main. L'intégration Stripe existe dans le code mais n'est pas activée, donc pas de suspension automatique.

Les plafonds `max_users` / `max_instruments` sont **appliqués** : refus à
l'inscription et à la conversion CRM au-delà du nombre de clients, refus
d'activation d'instrument au-delà du nombre autorisé, chaque refus audité
(`PLAN_LIMIT_HIT`) et l'usage exposé sur le tableau de bord du broker. Un
tenant sans abonnement actif n'a pas de plafond (sandbox, démo).

## 8. Roadmap (non livré, à ne pas vendre comme disponible)

- Connexion réelle à un liquidity provider (A-Book STP), hedging automatique — reporté avec les brokers régulés.
- 2FA pour les traders (uniquement staff aujourd'hui).
- Passkeys / WebAuthn pour le staff.
- Version mobile du terminal client.
- Notifications trader (margin call, stop-out, ordre exécuté) et application des réglages broker (stop-out, levier max, positions max).
- Écran 2FA du staff dans `/admin` et `/dealer`.
- Historique de bougies forex persistant.
- Provisioning automatique DNS/TLS des domaines personnalisés (la résolution par domaine fonctionne, le certificat et le CNAME restent manuels).
- Application mobile.
- Copy trading, fil social, alertes de prix (maquettes retirées des écrans client le 16/12/2026).
- Réconciliation bancaire externe du ledger de ségrégation.
