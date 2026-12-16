# TradeXLabel — Feuille de route vers la commercialisation

**Date** : 22 septembre 2026
**Point de départ** : 50 commits, 155 tests verts sur PostgreSQL, images Docker construites en CI, audit npm vert, smoke de bout en bout 21/21. Catalogue des options dans [OFFERING.md](OFFERING.md).
**Objectif** : premier broker payant en production dans 8 semaines, deuxième segment (régulés) dans 6 mois.

Chaque phase a une **porte de sortie** : on ne passe pas à la suivante tant que les critères ne sont pas cochés. Les estimations sont en jours-personne pour un développeur senior à plein temps, hors imprévus.

---

## Décisions du 16 décembre 2026 — périmètre resserré

Pour la première mise en production, cinq décisions réduisent le périmètre :

| Décision | Conséquence sur la roadmap |
|----------|----------------------------|
| **Pas de brokers régulés pour l'instant** (MiFID / FCA / ASIC). Cible : brokers non régulés en `B_BOOK` ou `B_BOOK_DEALER`. | **Phase 3 reportée** dans son ensemble (bridge LP / A-Book, hedging, réconciliation bancaire et CASS, reporting MiFIR/EMIR vers un ARM, SOC 2, multi-région). Le profil d'image `api-regulated` reste construit en CI mais n'est pas déployé. |
| **Pas de moyen de paiement sur la plateforme.** | **2.5b abandonné** (PSP carte, rail USDT). Les fonds transitent hors plateforme, sous la responsabilité du broker : le client déclare son dépôt, le staff confirme le montant reçu et le ledger est crédité (2.5a, livré) ; les retraits suivent le workflow demande → validation (1.5, livré). Les CGU et le contrat broker doivent le dire explicitement (voir 1.13). |
| **Pas d'environnement de démo.** | **2.3 abandonné.** |
| **Pas de Stripe : facturation des brokers hors plateforme.** | **2.2 non activé** : le code reste en place mais sans clé Stripe. TradeXLabel facture ses brokers en dehors de la plateforme ; le superadmin marque les factures payées à la main (comportement actuel sans clé Stripe : les pages de facturation affichent « not enabled »). **La suspension automatique après le délai de grâce ne s'applique plus** (elle dépend du webhook Stripe `invoice.payment_failed`) : un broker qui ne paye pas se désactive à la main depuis le superadmin (`is_active`). |
| **Instruments : forex, or, argent et crypto. Plus d'indices ni de pétrole.** | Prix sous licence d'affichage : forex et métaux via **Live-Rates.com** (offre payante, environ 30 €/mois en annuel, conditions autorisant l'affichage aux utilisateurs finaux ; clé `LIVE_RATES_API_KEY`), crypto via **Binance** avec **Coinbase** en secours (flux publics gratuits). Finnhub, Twelve Data, Yahoo et Frankfurter retirés (offres gratuites à usage personnel, ou taux journalier bruité). **Plus aucun prix simulé ni prix par défaut** : un prix de plus de 15 s suspend le trading sur l'instrument. Indices et pétrole désactivés chez les brokers existants. Voir le [runbook flux de prix](runbooks/price-feed-outage.md). |

**Ce qui reste avant le premier broker en production** — plus aucun développement bloquant :
1. **Hôte** : un VPS, deux enregistrements DNS, trois secrets GitHub, puis le déploiement selon le [runbook staging](../deploy/staging/README.md). C'est aussi la première fois que la stack complète (api, web, position-monitor, supervision, sauvegardes) tournera sur un vrai hôte.
2. **Relecture juridique** de `docs/legal/` (1.13), en couvrant le fait que la plateforme ne détient ni ne transfère les fonds.
3. **Pentest externe** (1.11), recommandé : la plateforme tient les soldes clients et isole plusieurs brokers.
4. **Abonnement Live-Rates** et confirmation écrite de l'usage en marque blanche, après l'essai gratuit de 7 jours. Sans clé, le forex et les métaux ne sont pas négociables (la crypto fonctionne sans clé). Licence des flux crypto publics (Binance, Coinbase) à faire valider par le juriste.

Non bloquant, à traiter quand le premier broker demandera des évolutions : 2.6, split des pages `/admin`, `/dealer`, `/superadmin` et de `crm/routes.ts`.

**Remis en état le même jour (CI) :**
- Audit npm de nouveau vert : Next.js 16.3.5 → 16.4.6 (faille critique RCE dans `next/og`), sharp, ws, source-map-js et zod 3 → 4 (PR 74).
- Job E2E réparé : `ubuntu-latest` est passé à Ubuntu 26.04, non supporté par Playwright 1.58 ; Playwright 1.66 (PR 80), 17 tests verts.
- Correctif du graphique temps réel, qui plantait quand l'API ne renvoyait pas d'historique (PR 73).

---

## Phase 0 — Débloquer (semaine 1) — ~3 j

Ce qui empêche physiquement de livrer aujourd'hui.

| # | Action | Pourquoi | Effort |
|---|--------|----------|--------|
| 0.1 | Pousser les 14 commits locaux sur `main` depuis un poste avec les bons credentials GitHub (le compte configuré ici, juliengpt, n'a pas les droits sur le dépôt). Activer la protection de branche : CI verte obligatoire, pas de push direct. | Le travail des sprints 8 et 9 n'existe que sur cette VM. | 0.5 j |
| 0.2 | Faire passer le job CI `docker-images` une première fois. Corriger ce qu'il remonte. | Le Dockerfile web n'a jamais été construit par un daemon Docker. | 0.5 j |
| 0.3 | Activer Dependabot (npm, GitHub Actions, Docker). | L'audit était rouge depuis des mois sans que personne ne le voie. | 0.5 j |
| 0.4 | Choisir l'hébergement et créer l'environnement **staging** : Postgres managé, Redis managé, 2 conteneurs api + 1 position-monitor + 1 web, TLS, domaine `*.staging.tradexlabel.com`. | Il n'existe aucun environnement en dehors des postes de dev. | 1.5 j |

**Porte de sortie** : `main` protégée, CI complète verte sur GitHub, staging accessible en HTTPS avec les données de seed.

**État au 23 septembre 2026 — Phase 0 terminée.**
- 0.1 : commits poussés, `main` protégée (PR obligatoire, trois checks CI requis, branche à jour, administrateurs inclus). Chaque changement passe désormais par une PR.
- 0.2 : le job CI Docker a tourné. Il a révélé et fait corriger trois problèmes : le paquet `shared` n'était jamais construit avant le typecheck (la CI était rouge depuis mai sans que personne ne le voie), l'image regulated ne compilait pas (import statique du module dealer), et **l'API mourait au démarrage dès que Binance répondait HTTP 451** (blocage géographique) — un broker hébergé dans une zone bloquée aurait eu le même crash en boucle. Les trois images se construisent, démarrent et répondent au healthcheck.
- 0.3 : Dependabot actif avec alertes de sécurité ; premières PR de dépendances ouvertes ; les majors Prisma / Next / React sont exclus des bumps hebdomadaires (Prisma 7 est une migration planifiée).
- 0.4 : images publiées sur GHCR après chaque CI verte (`api`, `api-regulated`, `web`) ; le déploiement staging est en attente d'un VPS, de deux enregistrements DNS et de trois secrets GitHub ([runbook](../deploy/staging/README.md)).

---

## Phase 1 — Prêt pour la production (semaines 2 à 4) — ~18 j

Ce qu'un premier client remarquerait le premier jour. Classé par risque.

### 1A. Trous fonctionnels bloquants (~6 j)

| # | Action | Constat | Effort |
|---|--------|---------|--------|
| 1.1 | **Mot de passe oublié** pour traders et staff : token signé à durée limitée, email via le SMTP du broker, audit. | Aucune route de reset n'existe. Un client qui oublie son mot de passe est bloqué. | 1.5 j |
| 1.2 | **Vérification d'email** à l'inscription trader + rate-limit sur `/auth/register`. | L'inscription est ouverte sans limite ni vérification : spam de comptes, KYC pollué. | 1 j |
| 1.3 | **Application des quotas de plan** (`max_users`, `max_instruments`) à la création, avec message clair et audit. | Stockés en base, jamais lus. On vend des plafonds qui n'existent pas. | 1 j |
| 1.4 | **Résolution du tenant par domaine complet**, pas seulement par sous-domaine. Documenter le CNAME à poser côté broker. | Le champ `domain` existe, le middleware ne regarde que le premier segment du host. Sans ça, pas de vrai white-label. | 1 j |
| 1.5 | **Retraits avec workflow** : demande client → validation admin → exécution, statuts et audit. | Aujourd'hui le retrait est un acte admin sans demande client. | 1.5 j |

### 1B. Exploitation (~7 j)

| # | Action | Constat | Effort |
|---|--------|---------|--------|
| 1.6 | **Sauvegardes** Postgres quotidiennes + PITR, et un **test de restauration** documenté et joué une fois. | Rien n'est écrit sur les sauvegardes. | 1 j |
| 1.7 | **Supervision** : Prometheus + Grafana branchés sur `/metrics`, alertes sur latence, erreurs 5xx, worker position-monitor arrêté, et **dérive de ségrégation ≠ 0**. | Le canari existe, personne ne le regarde. | 2 j |
| 1.8 | **Logs centralisés** (Loki ou équivalent) avec `tenant_id` et `request_id` en champs indexés. | Pino écrit sur stdout, c'est tout. | 1 j |
| 1.9 | **Runbooks** : rotation de `ENCRYPTION_KEY` et des secrets JWT, restauration, montée de version avec migration, incident « dérive de ségrégation », reset 2FA. | ADR-005 exige le runbook de rotation ; il n'existe pas. | 1.5 j |
| 1.10 | **Playwright en CI** contre le docker-compose : login des 4 rôles, un trade, une conversion CRM. | Le dossier `e2e/` existe, il ne tourne nulle part. | 1.5 j |

### 1C. Sécurité et conformité de base (~5 j)

| # | Action | Effort |
|---|--------|--------|
| 1.11 | **Pentest externe** (boîte noire + revue du multi-tenant). Budget prestataire à prévoir, correctifs inclus dans l'estimation. | 3 j |
| 1.12 | Règle ESLint ou test automatique « toute requête Prisma sur une table tenant porte un `tenant_id` » (ADR-002). | 1 j |
| 1.13 | Documents juridiques : CGU plateforme, politique de confidentialité, **DPA** broker ↔ TradeXLabel, durée de rétention des données et des logs d'audit, mentions RGPD dans le CRM (leads = données personnelles). Rédaction par un juriste, intégration côté produit. | 1 j (intégration) |

**Porte de sortie** : un compte trader peut naître, perdre son mot de passe et retirer ses fonds sans intervention manuelle ; un broker peut être servi sur son propre domaine ; une panne à 3 h du matin déclenche une alerte et un runbook.

**État au 23 septembre 2026 (soir) — Phase 1 livrée sauf le pentest et la relecture juridique.**
- 1.1 mot de passe oublié, 1.2 vérification d'email + rate-limit inscription, 1.3 quotas de plan, 1.4 domaine white-label, 1.5 demandes de retrait : **fusionnés**.
- 1.6 sauvegardes (sidecar pg_dump), 1.7 supervision (Prometheus, Grafana, Alertmanager, dérive de ségrégation en métrique et en alerte), 1.8 logs (Loki, Promtail), 1.9 runbooks (6), 1.10 Playwright en CI, 1.12 scan statique tenant_id (8 requêtes corrigées), 1.13 acceptation des CGU + pages légales + brouillons pour le juriste : **fusionnés**.
- 1.11 pentest externe : **à commander** (prestataire).
- 1.13 relecture juridique : **à faire par le juriste** sur `docs/legal/`.
- Reste à exercer sur un vrai hôte : la stack staging complète (Docker, monitoring, sauvegardes) — bloquée par l'absence de VPS.

---

## Phase 2 — Premier broker payant (semaines 5 à 8) — ~15 j

Cible : **un broker B_BOOK ou B_BOOK_DEALER non soumis à MiFID** (offshore, ou marché où le broker porte lui-même la licence). C'est le segment où le produit est complet aujourd'hui et où le cycle de vente est le plus court.

### 2A. Onboarding et facturation (~7 j)

| # | Action | Effort |
|---|--------|--------|
| 2.1 | **Création de tenant en libre-service** depuis le superadmin : nom, slug, mode d'exécution, admin initial, instruments par défaut, branding, en une transaction. Aujourd'hui c'est une route API. | 2 j |
| 2.2 | **Paiement des plans** via Stripe : abonnement mensuel, webhook qui passe la facture en PAID, suspension automatique du tenant après X jours d'impayé. Le passage en PAID est manuel aujourd'hui. | 3 j |
| 2.3 | **Environnement de démo permanent** avec données réalistes et remise à zéro nocturne, pour les rendez-vous commerciaux. | 1 j |
| 2.4 | **Kit d'intégration broker** : guide DNS, guide SMTP, guide KYC, guide affiliés, export des données. | 1 j |

### 2B. Ce que le pilote va demander (~8 j)

| # | Action | Effort |
|---|--------|--------|
| 2.5 | **Passerelle de dépôt** : au moins un PSP carte + un rail crypto (USDT), via webhook vers le ledger de ségrégation. Sans ça le broker encaisse hors plateforme et la ségrégation ne vaut rien. | 4 j |
| 2.6 | **Split des pages** `/admin`, `/dealer`, `/superadmin` en composants, et de `crm/routes.ts` en modules. Condition pour livrer vite les demandes du pilote. | 3 j |
| 2.7 | **Lint web** en CI (Next 16 a supprimé `next lint`). | 0.5 j |
| 2.8 | **SLA écrit** (disponibilité, délai de réponse support, fenêtre de maintenance) et canal de support (email + astreinte). | 0.5 j |

**Porte de sortie** : un broker a signé, paye par carte, a ses clients qui déposent, tradent et retirent sur son domaine, et n'a eu besoin d'aucune intervention en base de données pendant deux semaines.

**État au 23 septembre 2026 — Phase 2 en cours.**
- 2.1 création de broker atomique avec plan et essai 14 jours (formulaire superadmin) : PR 32.
- 2.2 facturation Stripe (Checkout, portail, webhook signé et idempotent, factures miroir, suspension après 7 jours d'impayé, réactivation au paiement) : PR 34. Pour l'activer : produits/prix Stripe, `stripe_price_id` sur chaque plan, endpoint webhook, deux secrets.
- 2.4 kit d'intégration broker : `docs/broker-integration-kit.md`.
- 2.5 dépôts : moitié indépendante du prestataire livrée (déclaration client, confirmation staff avec montant reçu, ledger) : PR 35. Le rail PSP/crypto (2.5b) branchera la même confirmation.
- 2.7 lint web en CI : PR 31.
- 2.8 SLA : `docs/SLA.md` (brouillon pour les contrats).
- Restent : 2.3 environnement de démo (besoin d'un hôte), 2.5b rails de paiement, 2.6 split des pages monolithiques.

**Mise à jour du 16 décembre 2026** : 2.3 et 2.5b sont **abandonnés** (voir « Décisions du 16 décembre 2026 » en tête de document). 2.2 Stripe : livré mais non activé, facturation des brokers hors plateforme. Reste 2.6, non bloquant. La porte de sortie devient : un broker a signé, ses clients déposent (confirmation staff), tradent et retirent sur son domaine, sans intervention en base pendant deux semaines.


---

## Phase 3 — Brokers régulés et montée en charge (mois 3 à 6) — ~45 j

> **Reportée (décision du 16 décembre 2026)** : pas de brokers régulés pour l'instant. Le contenu ci-dessous est conservé pour le jour où ce segment sera rouvert.

Ce qui ouvre le segment MiFID / FCA / ASIC et justifie le plan Enterprise.

| # | Action | Pourquoi | Effort |
|---|--------|----------|--------|
| 3.1 | **Connexion à un liquidity provider** (A-Book réel) : bridge FIX ou API d'un agrégateur, routage, confirmation d'exécution, réconciliation. Le mode A_BOOK ne garantit aujourd'hui que l'absence du code dealer. | Sans ça, impossible de vendre à un régulé. | 15 j |
| 3.2 | **Hedging automatique** B-Book → LP au-delà d'un seuil d'exposition par instrument. | Gestion du risque broker, argument de vente majeur. | 5 j |
| 3.3 | **Réconciliation bancaire du ledger** : import des relevés du compte ségrégué, rapprochement avec `CLIENT_TRUST`, rapport CASS quotidien. | Exigence réglementaire réelle, pas seulement un ledger interne. | 5 j |
| 3.4 | **2FA traders** et **passkeys** pour le staff. | Attendu par les régulateurs et les assureurs. | 4 j |
| 3.5 | **Reporting réglementaire automatisé** : envoi MiFIR/EMIR vers un ARM, pas seulement un export. | Le format existe, le canal non. | 5 j |
| 3.6 | **Multi-région / haute disponibilité** : api sans état déjà prêt, ajouter réplica Postgres, failover Redis, run du position-monitor en actif/passif (leader election déjà en place). | SLA Enterprise. | 4 j |
| 3.7 | **Parcours SOC 2 Type I** : politiques, contrôle d'accès, revue des logs d'audit. | Demandé dans les appels d'offres. | 5 j + auditeur |
| 3.8 | **PWA mobile** du terminal (avant une app native). | Attente client, coût faible. | 2 j |

**Porte de sortie** : un broker régulé peut passer un audit interne avec la plateforme comme preuve, et le plan Enterprise a un SLA tenu.

---

## Phase 4 — Différenciation (mois 6 et plus)

À lancer selon ce que les premiers clients demandent réellement, pas avant.

- Copy trading et signaux.
- Application mobile native.
- Marketplace d'intégrations (KYC alternatifs, PSP, CRM externes, webhooks sortants).
- API publique documentée pour les brokers (la spec OpenAPI existe déjà).
- Facturation à l'usage (volume tradé) en plus de l'abonnement.

---

## Go-to-market en parallèle du développement

| Quand | Action |
|-------|--------|
| Semaine 1 | Positionnement : « plateforme de trading white-label avec CRM intégré, déployable en une semaine ». Cible initiale : brokers en création et IB qui veulent leur propre marque. Fixer les prix publics (Starter 99 $, Professional 299 $, Enterprise 999 $ sont seedés, à valider contre le marché). |
| Semaine 2 | Site vitrine + demande de démo. Deck de 10 slides construit sur OFFERING.md, avec la ségrégation des fonds et l'isolation du module dealer comme arguments de confiance. |
| Semaine 3 | Démo scénarisée : lead → conversion → dépôt → trade → rapport de ségrégation, en 12 minutes. *(16/12/2026 : pas d'environnement de démo dédié, 2.3 abandonné.)* |
| Semaines 4 à 6 | Prospection : 30 conversations, objectif 3 pilotes signés à tarif réduit contre étude de cas. |
| Semaine 8 | Premier broker payant en production. Étude de cas rédigée. |
| Mois 3 | ~~Ouverture du segment régulé quand 3.1 et 3.3 sont livrés. Partenariats LP et PSP annoncés.~~ Reporté (16/12/2026 : pas de brokers régulés, pas de moyen de paiement). |

## Indicateurs à suivre dès la phase 2

- Brokers actifs, MRR, churn.
- Par broker : traders actifs, volume, dépôts nets, temps de première valeur (création du tenant → premier trade réel).
- Technique : disponibilité api, p95 latence ordres, dérive de ségrégation (doit rester à zéro), tickets support par broker et par semaine.

## Risques et parades

| Risque | Parade |
|--------|--------|
| Un broker B_BOOK_DEALER utilise le module dealer de façon abusive et expose TradeXLabel. | Contrat : le broker est responsable de l'exécution ; toutes les interventions sont tracées et exportables ; possibilité de couper le flag à distance. |
| Une seule personne connaît le code. | Runbooks (1.9), ADR à jour, second développeur à recruter avant la phase 3. |
| Dépendance à des flux de prix gratuits. | Contrats Finnhub / TwelveData payants dès le premier client ; alerte si une source tombe. |
| Dette front (pages monolithiques). | Traitée en 2.6 avant que le pilote ne génère des demandes d'évolution. |

## Total indicatif

| Phase | Effort dev | Calendrier |
|-------|-----------|------------|
| 0 | 3 j | semaine 1 |
| 1 | 18 j | semaines 2 à 4 |
| 2 | 15 j, ramené à ~3 j restants (2.6) après abandon de 2.3 et 2.5b | semaines 5 à 8 |
| 3 | 45 j | reportée (16/12/2026) |

Un développeur senior seul tient les phases 0 à 2. La phase 3 demande deux personnes ou un partenaire pour le bridge LP.
