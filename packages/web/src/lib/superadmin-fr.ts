/**
 * French texts of the TradeXLabel SuperAdmin console (21 Dec 2026), keyed by
 * the English source text (lib/tr.ts). Only strings specific to the superadmin
 * console live here; anything shared with the CRM (crm-fr.ts), the client space
 * (client-fr.ts) or the broker back-office (admin-fr.ts) is already translated
 * there and must not be duplicated.
 *
 * "broker" is kept as a loanword (as in admin-fr.ts: "Admin broker", "UUID du
 * broker"), so a few labels that read the same in French (Brokers, Mode, Slug,
 * ORM, WebSocket…) are still routed through tr() for consistency but fall back
 * to their English source.
 */
export const SUPERADMIN_FR: Record<string, string> = {
  // ─── Login screen ───
  'Platform': 'Plateforme',
  'Control Center': 'Centre de contrôle',
  'Manage brokers, monitor system health, and configure the entire platform from a single dashboard.':
    'Gérez les brokers, surveillez la santé du système et configurez toute la plateforme depuis un seul tableau de bord.',
  'Platform-level administration': 'Administration au niveau plateforme',
  '2FA code or backup code': 'Code 2FA ou code de secours',

  // ─── Navigation / tab labels ───
  'Analytics': 'Analytique',
  'Monitoring': 'Supervision',
  'Audit Log': 'Journal d’audit',
  'New Broker': 'Nouveau broker',

  // ─── Tab descriptions ───
  'All registered brokers on the platform': 'Tous les brokers enregistrés sur la plateforme',
  'System health and performance metrics': 'Santé du système et métriques de performance',
  'Register a new broker on the platform': 'Enregistrer un nouveau broker sur la plateforme',
  'Platform configuration and defaults': 'Configuration et valeurs par défaut de la plateforme',

  // ─── 2FA banner ───
  'Two-factor authentication is not enabled on this superadmin account.':
    'L’authentification à deux facteurs n’est pas activée sur ce compte superadmin.',
  'Enable it in Settings': 'Activez-la dans les Paramètres',

  // ─── Toasts / messages ───
  'Broker "{name}" enabled successfully': 'Broker « {name} » activé',
  'Broker "{name}" disabled successfully': 'Broker « {name} » désactivé',
  'Broker created successfully!': 'Broker créé avec succès !',
  'Plan assigned!': 'Offre attribuée !',
  'Invoice marked as paid': 'Facture marquée comme payée',

  // ─── Brokers tab ───
  'Total Brokers': 'Total brokers',
  '{n} active': '{n} actifs',
  'across all brokers': 'tous brokers confondus',
  'platform-wide': 'sur toute la plateforme',
  'Users': 'Utilisateurs',
  'users': 'utilisateurs',
  'Copy ID': 'Copier l’ID',
  'No brokers registered': 'Aucun broker enregistré',

  // ─── Monitoring tab ───
  'ONLINE': 'EN LIGNE',
  'Server Uptime': 'Disponibilité serveur',
  'Since Last Restart': 'Depuis le dernier redémarrage',
  'Memory Usage': 'Utilisation mémoire',
  '{used}% used - RSS: {rss} MB': '{used}% utilisé — RSS : {rss} MB',
  'CPU / External Memory': 'CPU / mémoire externe',
  '{ext} MB ext': '{ext} MB ext',
  'External memory relative to heap total': 'Mémoire externe par rapport au tas total',
  'System Information': 'Informations système',
  'Node.js Version': 'Version Node.js',
  'Environment': 'Environnement',
  'Heap Total': 'Tas total',
  'RSS Memory': 'Mémoire RSS',
  'Active Brokers ({n})': 'Brokers actifs ({n})',
  'No active brokers': 'Aucun broker actif',

  // ─── Create broker tab ───
  'Broker Details': 'Détails du broker',
  'Broker Name': 'Nom du broker',
  '(a-z, 0-9, _ or -)': '(a-z, 0-9, _ ou -)',
  '2 to 50 characters: lowercase letters, digits, _ or -': '2 à 50 caractères : minuscules, chiffres, _ ou -',
  'Domain': 'Domaine',
  '(e.g. alphafx.com)': '(ex. alphafx.com)',
  "The broker's host name, e.g. alphafx.com (https:// is removed automatically)":
    'Le nom d’hôte du broker, ex. alphafx.com (https:// est retiré automatiquement)',
  'Execution Mode': 'Mode d’exécution',
  'B-Book (Market Maker)': 'B-Book (teneur de marché)',
  'B-Book + Dealer Desk': 'B-Book + bureau de dealing',
  'Plan (optional)': 'Offre (optionnel)',
  'No plan (unlimited, sandbox)': 'Aucune offre (illimité, bac à sable)',
  '/mo': '/mois',
  'Start with a 14-day trial': 'Démarrer avec un essai de 14 jours',
  'Admin Account': 'Compte admin',
  'Admin Name': 'Nom de l’admin',
  'Admin Email': 'Email de l’admin',
  'Admin Password': 'Mot de passe admin',
  '(min. 8 characters)': '(min. 8 caractères)',
  'At least 8 characters': 'Au moins 8 caractères',
  'Create Broker': 'Créer le broker',

  // ─── Settings tab ───
  'Platform Configuration': 'Configuration de la plateforme',
  'Platform Name': 'Nom de la plateforme',
  'Default Execution Mode': 'Mode d’exécution par défaut',
  'Max Leverage': 'Levier maximum',
  'JWT Token Expiry': 'Expiration du token JWT',
  'Configured via environment variable JWT_EXPIRY': 'Configuré via la variable d’environnement JWT_EXPIRY',
  'Runtime Configuration': 'Configuration d’exécution',
  'Database': 'Base de données',
  'Queue System': 'File de jobs',
  'Auth Method': 'Méthode d’auth',
  'Logging': 'Journalisation',
  'Platform Overview': 'Vue d’ensemble de la plateforme',
  'Uptime': 'Disponibilité',

  // ─── Analytics tab ───
  'Total Revenue': 'Revenu total',
  'Total Users': 'Total utilisateurs',
  'Broker Analytics': 'Analytique par broker',
  'Plan': 'Offre',
  'Open': 'Ouvertes',
  'Closed': 'Fermées',
  'Broker P&L': 'P&L broker',

  // ─── Billing tab ───
  'Plans': 'Offres',
  'Up to {n} users': 'Jusqu’à {n} utilisateurs',
  'Up to {n} instruments': 'Jusqu’à {n} instruments',
  'Assign Plan to Broker': 'Attribuer une offre à un broker',
  'Select broker...': 'Sélectionnez un broker…',
  'Select plan...': 'Sélectionnez une offre…',
  '14-day trial': 'Essai 14 jours',
  'Assign': 'Attribuer',
  'Tenant': 'Broker',
  'Period': 'Période',
  'Mark Paid': 'Marquer payée',

  // ─── Audit tab ───
  '{n} entries': '{n} entrées',
  'Time': 'Heure',
  'Target': 'Cible',
  'Details': 'Détails',
  'No audit entries yet': 'Aucune entrée d’audit pour l’instant',

  // ─── Loanwords / technical terms kept identical in French ───
  // (wrapped in tr() for consistency; "broker" is a loanword here, see admin-fr.ts)
  'Brokers': 'Brokers',
  'Broker': 'Broker',
  'Slug': 'Slug',
  'Mode': 'Mode',
  'Action': 'Action',
  'IP': 'IP',
  'instruments': 'instruments',
  'A-Book (STP)': 'A-Book (STP)',

  // ─── Theme toggle ───
  'Light Mode': 'Mode clair',
  'Dark Mode': 'Mode sombre',

  // ─── Two-factor component ───
  'Two-factor authentication': 'Authentification à deux facteurs',
  'Enabled': 'Activée',
  'Not enabled': 'Non activée',
  'Checking…': 'Vérification…',
  'This account controls every broker on the platform. Protect it with a second factor: a 6-digit code from an authenticator app (Google Authenticator, 1Password, Authy) at each sign-in.':
    'Ce compte contrôle tous les brokers de la plateforme. Protégez-le avec un second facteur : un code à 6 chiffres d’une application d’authentification (Google Authenticator, 1Password, Authy) à chaque connexion.',
  'Set up 2FA': 'Configurer la 2FA',
  'Scan this QR code with your authenticator app, then enter the code it shows.':
    'Scannez ce QR code avec votre application d’authentification, puis saisissez le code affiché.',
  '2FA QR code': 'QR code 2FA',
  'Or enter this key manually:': 'Ou saisissez cette clé manuellement :',
  '6-digit code from your authenticator app': 'Code à 6 chiffres de votre application d’authentification',
  'Confirm and enable': 'Confirmer et activer',
  '2FA is on. Save these backup codes now: each works once if you lose your phone, and they will not be shown again.':
    'La 2FA est activée. Enregistrez ces codes de secours maintenant : chacun fonctionne une seule fois si vous perdez votre téléphone, et ils ne seront plus affichés.',
  'I have saved them': 'Je les ai enregistrés',
  'Each sign-in asks for a code from your authenticator app, or one of your backup codes.':
    'Chaque connexion demande un code de votre application d’authentification, ou l’un de vos codes de secours.',
  'Turn off 2FA': 'Désactiver la 2FA',
  'Enter a current code to turn 2FA off.': 'Saisissez un code actuel pour désactiver la 2FA.',
  'Turn off': 'Désactiver',
  'Keep it on': 'La garder activée',
};
