# Migration d'un book Leverate (LXCRM / Sirix) vers TradeXLabel

Procédure pour reprendre le portefeuille d'un broker déjà hébergé chez **Leverate**
(CRM **LXCRM** + plateforme **Sirix**) : **clients + soldes + KYC uniquement**,
sans positions ouvertes ni historique de trades.

> ⚠️ **Fenêtre d'accès.** Leverate n'aide pas un broker qui part. Exportez le CRM
> **pendant que le broker a encore son accès admin LXCRM**, et vérifiez la clause
> de portabilité des données du contrat avant de résilier.

## 1. Extraire l'export LXCRM

Dans LXCRM, sortir un **export CSV des clients** (module Clients / Rapports).
Colonnes nécessaires, au minimum : email, nom (ou prénom + nom), solde, devise,
statut KYC. Optionnel : téléphone, pays.

Le script reconnaît automatiquement les en-têtes courants (insensible à la casse
et à la ponctuation) :

| Champ logique | En-têtes reconnus (exemples) |
|---|---|
| `email` | Email, Email Address, Mail |
| `firstName` / `lastName` | First Name, Last Name, Surname |
| `fullName` | Name, Full Name, Client Name |
| `phone` | Phone, Mobile, Telephone, MSISDN |
| `country` | Country, Country Code |
| `kyc` | KYC Status, KYC, Verification Status, Compliance Status |
| `balance` | Balance, Account Balance, Wallet Balance, Equity |
| `currency` | Currency, Account Currency, CCY |

Si un en-tête ne colle pas, surchargez-le : `--map balance=FTD,email=Login Email`.

Un **gabarit** est fourni : [`packages/server/src/scripts/leverate-sample.csv`](../packages/server/src/scripts/leverate-sample.csv).

## 2. Mapping des données

- **Solde** → crédité comme **solde d'ouverture** via le **ledger de ségrégation**
  (`recordDeposit`), donc `drift_cents` reste à 0. Montants en cents (entiers).
  Séparateur décimal : `.` par défaut, `--decimal ,` pour un export européen
  (`1 234,56`).
- **KYC** → mappé vers notre vocabulaire `NONE | PENDING | APPROVED | REJECTED` :
  - `Approved / Verified / Completed / Full / Accepted` → **APPROVED**
  - `Pending / In Progress / Submitted / Sent / Partial` → **PENDING**
  - `Rejected / Declined / Failed` → **REJECTED**
  - vide / inconnu → **NONE**
- **Mot de passe** → **non migrable** (hashé chez Leverate). Chaque client reçoit
  un hash aléatoire inutilisable ; déclenchez ensuite le flux de réinitialisation
  (voir §4).
- **Email vérifié** → `null` par défaut (le client vérifie en réinitialisant).
  `--verified` pour marquer tout le monde comme vérifié tout de suite.
- **Solde négatif** (dette de marge) → ligne refusée, à traiter manuellement.

## 3. Lancer la migration

Depuis `packages/server/` :

```bash
# 1. Contrôle hors-ligne — aucune base, juste parse/mapping/validation + plan
tsx src/scripts/migrate-leverate.ts --file export.csv --tenant <slug> --validate-only

# 2. Dry run — lit la base pour repérer les clients déjà présents, n'écrit rien
tsx src/scripts/migrate-leverate.ts --file export.csv --tenant <slug>

# 3. Pour de vrai
tsx src/scripts/migrate-leverate.ts --file export.csv --tenant <slug> --commit
```

- **Idempotent** : un client dont l'email existe déjà pour ce tenant est ignoré →
  un run interrompu se relance sans risque de doublon.
- **Une transaction par client** : une ligne qui casse n'annule pas les autres.
- En fin de `--commit`, le script vérifie `getPoolBalances().drift_cents` : doit
  être **0**. Sinon, enquêter avant d'aller plus loin.
- La liste des clients migrés est écrite dans `<export.csv>.migrated.json`.

## 4. Après la migration : réinitialisation des mots de passe

Les clients ne peuvent pas se connecter tant qu'ils n'ont pas défini un mot de
passe. Pour chaque email de `*.migrated.json`, déclencher :

```
POST /api/v1/auth/password/forgot   { "email": "<client>" }
```

(réponse toujours 200, envoie le mail de réinitialisation). À scripter en batch,
avec un throttle, ou à intégrer à un email de bienvenue « votre compte a été
transféré, définissez votre mot de passe ».

## 5. Ce qui n'est PAS repris

- **Positions ouvertes** : aucune (confirmé pour ce book).
- **Historique de trades** : hors périmètre. Si un jour nécessaire, il vient de
  Sirix (export LXCRM) et se mappe sur la table `trades` — autre script.
- **Documents KYC** (fichiers) : seul le *statut* est migré, pas les PDF. À
  récupérer séparément depuis LXCRM si l'audit l'exige.
- **Réseau IB / affiliés** : à mapper sur le module Affiliés
  ([affiliate-integration.md](affiliate-integration.md)) dans un second temps.
