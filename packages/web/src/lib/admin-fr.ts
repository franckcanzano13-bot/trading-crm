/**
 * French texts of the broker back-office console (21 Dec 2026), keyed by the
 * English source text (lib/tr.ts). Only strings that are specific to the
 * back-office live here; anything shared with the CRM (crm-fr.ts) or the client
 * space (client-fr.ts) is already translated there and must not be duplicated.
 *
 * The permission catalogue is returned by the server in English
 * (shared/permissions.ts). Its full labels are translated here so both the
 * column headers (short label, stripped of the area prefix and the
 * parenthetical) and the tooltips (full label) follow the language toggle.
 */
export const ADMIN_FR: Record<string, string> = {
  // ─── Permission catalogue (full server labels) ───
  'CRM · Dashboard': 'CRM · Tableau de bord',
  'CRM · Pipeline': 'CRM · Pipeline',
  'CRM · Leads': 'CRM · Prospects',
  'CRM · Tasks': 'CRM · Tâches',
  'CRM · Emails': 'CRM · Emails',
  'CRM · Broker configuration & branding': 'CRM · Configuration & marque',
  'CRM · Affiliates': 'CRM · Affiliés',
  'CRM · Retention desk (outcome-setting trades)': 'CRM · Bureau rétention (trades à issue choisie)',
  'CRM · Reports': 'CRM · Rapports',
  'Back-office · Dashboard': 'Back-office · Tableau de bord',
  'Back-office · Clients (KYC, block)': 'Back-office · Clients (KYC, blocage)',
  'Back-office · Instruments (spreads)': 'Back-office · Instruments (spreads)',
  'Back-office · Positions': 'Back-office · Positions',
  'Back-office · Deposits (confirm, manual credit)': 'Back-office · Dépôts (confirmer, créditer)',
  'Back-office · Withdrawals (approve)': 'Back-office · Retraits (approuver)',
  'Back-office · Transactions': 'Back-office · Opérations',
  'Back-office · Billing (plan, Stripe)': 'Back-office · Facturation (plan, Stripe)',
  'Back-office · Team (create & manage accounts)': 'Back-office · Équipe (créer & gérer les comptes)',
  'Back-office · Permissions (grant pages)': 'Back-office · Permissions (attribuer les pages)',

  // ─── Navigation / tab labels ───
  'Clients': 'Clients',
  'Instruments': 'Instruments',
  'Positions': 'Positions',
  'Deposits': 'Dépôts',
  'Withdrawals': 'Retraits',
  'Billing': 'Facturation',
  'Team': 'Équipe',
  'Permissions': 'Permissions',

  // ─── Generic table headers / fields ───
  'Actions': 'Actions',
  'Client': 'Client',
  'Balance': 'Solde',
  'Joined': 'Inscrit le',
  'Base Spread': 'Spread de base',
  'Markup': 'Majoration',
  'Current P&L': 'P&L actuel',
  'Opened': 'Ouvert le',
  'Declared': 'Déclaré',
  'Method / reference': 'Méthode / référence',
  'Declared at': 'Déclaré le',
  'Decision': 'Décision',
  'Requested': 'Demandé le',

  // ─── States / small actions ───
  'Active': 'Actif',
  'Inactive': 'Inactif',
  'Disable': 'Désactiver',
  'Enable': 'Activer',
  'Block': 'Bloquer',
  'Unblock': 'Débloquer',
  'Click to edit': 'Cliquer pour modifier',
  'credited': 'crédité',

  // ─── Login screen ───
  'Broker Admin': 'Admin broker',
  'Manage your': 'Gérez votre',
  'brokerage': 'activité de broker',
  'Monitor clients, manage instruments, track positions, and control your trading platform.':
    'Surveillez vos clients, gérez les instruments, suivez les positions et pilotez votre plateforme de trading.',
  'Back office': 'Back-office',
  'Admin Login': 'Connexion admin',
  'Sign in to your broker admin panel': 'Connectez-vous à votre espace admin broker',
  'Broker UUID': 'UUID du broker',

  // ─── Sidebar / empty states ───
  'Sign Out': 'Déconnexion',
  'No back-office page for this account': 'Aucune page back-office pour ce compte',
  'Your pages are in the CRM. Ask your admin if you need more access.':
    'Vos pages sont dans le CRM. Demandez à votre administrateur si vous avez besoin de plus d’accès.',
  'Open the CRM': 'Ouvrir le CRM',

  // ─── Tab descriptions ───
  'Overview of your brokerage performance': 'Vue d’ensemble des performances de votre activité',
  'Manage your registered traders': 'Gérez vos traders inscrits',
  'Configure available trading instruments': 'Configurez les instruments de trading disponibles',
  'All open positions across clients': 'Toutes les positions ouvertes de vos clients',
  'Client withdrawal requests awaiting your decision': 'Demandes de retrait des clients en attente de décision',
  'Deposits declared by clients, to confirm once the money has arrived':
    'Dépôts déclarés par les clients, à confirmer une fois les fonds reçus',
  'Deposits and withdrawals history': 'Historique des dépôts et des retraits',
  'Your platform plan and invoices': 'Votre offre et vos factures',
  'Create and manage seller, retention and admin accounts': 'Créez et gérez les comptes vendeur, rétention et admin',
  'Choose the pages each team member can open': 'Choisissez les pages que chaque membre de l’équipe peut ouvrir',

  // ─── Dashboard ───
  'Total Clients': 'Total clients',
  'Total Balance': 'Solde total',
  'Open Positions': 'Positions ouvertes',
  'Closed Trades': 'Positions fermées',
  'Active Clients': 'Clients actifs',
  'Blocked Clients': 'Clients bloqués',
  'Recent Activity': 'Activité récente',

  // ─── Deposit modal ───
  'Select a client...': 'Sélectionnez un client…',
  'Deposit failed': 'Échec du dépôt',

  // ─── Clients tab ───
  'Search by name, email, or status...': 'Rechercher par nom, email ou statut…',
  'No clients found': 'Aucun client trouvé',

  // ─── Instruments tab ───
  'No instruments found': 'Aucun instrument trouvé',

  // ─── Positions tab ───
  'No open positions found': 'Aucune position ouverte',

  // ─── Deposits tab ───
  'Amount actually received (declared {amount}). Leave as is to confirm the declared amount:':
    'Montant réellement reçu (déclaré {amount}). Laissez tel quel pour confirmer le montant déclaré :',
  'Invalid amount': 'Montant invalide',
  'Reason shown to the client:': 'Motif communiqué au client :',
  'No deposit declarations': 'Aucune déclaration de dépôt',

  // ─── Withdrawals tab ───
  'Approve withdrawal of {amount}? The balance is debited immediately.':
    'Approuver le retrait de {amount} ? Le solde est débité immédiatement.',
  'No withdrawal requests': 'Aucune demande de retrait',

  // ─── Billing tab ───
  'Loading…': 'Chargement…',
  'Current plan': 'Offre actuelle',
  'No plan': 'Aucune offre',
  '/ month': '/ mois',
  'trial ends {date}': 'essai jusqu’au {date}',
  'payment failing since {date} (suspension after {days} days)':
    'paiement en échec depuis le {date} (suspension après {days} jours)',
  'Invoices are settled directly with your account manager, outside the platform.':
    'Les factures sont réglées directement avec votre gestionnaire de compte, en dehors de la plateforme.',
  'Invoices': 'Factures',
  'No invoices yet': 'Aucune facture pour l’instant',

  // ─── Transactions tab ───
  'No transactions found': 'Aucune transaction trouvée',

  // ─── Team tab ───
  'Temporary password for {who}': 'Mot de passe temporaire pour {who}',
  'Shown only once. Give it to the person through a private channel; they should change it after signing in.':
    'Affiché une seule fois. Transmettez-le à la personne via un canal privé ; elle devra le changer après connexion.',
  'Add a team member': 'Ajouter un membre',
  'Role': 'Rôle',
  'Admin (every page)': 'Admin (toutes les pages)',
  '(empty = generated)': '(vide = généré)',
  'min. 8 characters': 'min. 8 caractères',
  'An admin has every page, including billing and the team.':
    'Un admin a accès à toutes les pages, y compris la facturation et l’équipe.',
  'Starting pages: {pages}. Change them in Permissions.': 'Pages de départ : {pages}. Modifiez-les dans Permissions.',
  'Create account': 'Créer le compte',
  'Access': 'Accès',
  '(you)': '(vous)',
  'All pages': 'Toutes les pages',
  '{n} page': '{n} page',
  '{n} pages': '{n} pages',
  'Disabled': 'Désactivé',
  'Reset password': 'Réinitialiser le mot de passe',
  'No team members yet': 'Aucun membre pour l’instant',
  'Reset the password of {email}? Their current sessions end.':
    'Réinitialiser le mot de passe de {email} ? Ses sessions en cours seront fermées.',

  // ─── Permissions tab ───
  'Team member': 'Membre de l’équipe',
  'Tick the pages each seller or retention account can open. Changes apply immediately, even to people already signed in. Admins have every page. Warning: granting "Team" or "Permissions" lets this member manage accounts and grant pages in turn.':
    'Cochez les pages que chaque compte vendeur ou rétention peut ouvrir. Les changements s’appliquent immédiatement, même aux personnes déjà connectées. Les administrateurs ont accès à toutes les pages. Attention : accorder « Équipe » ou « Permissions » permet à ce membre de gérer les comptes et d’attribuer des pages à son tour.',
  'No seller or retention account yet. Add them in Team.':
    'Aucun compte vendeur ou rétention pour l’instant : ajoutez-les dans Équipe.',
  // 30 Dec 2026 — theme switch in the admin sidebar footer.
  'Light mode': 'Mode clair',
  'Dark mode': 'Mode sombre',

  // 30 Dec 2026 — premium brand design pass 2 (admin + CRM back office).
  'Live': 'En direct',
};
