/**
 * French texts of the dealer (dealing-desk) console (21 Dec 2026), keyed by the
 * English source text (lib/tr.ts). The page previously hardcoded a mix of
 * English and un-accented French; it now routes everything through tr(), so
 * both labels follow the EN / FR toggle. Only strings specific to the dealer
 * console live here; anything shared with the CRM (crm-fr.ts), the client space
 * (client-fr.ts), the broker back-office (admin-fr.ts) or the superadmin
 * console (superadmin-fr.ts) is already translated there and is reused, not
 * duplicated. "dealer" / "broker" / "trade" / "slippage" / "spread" / "requote"
 * are kept as loanwords, as elsewhere in the product.
 */
export const DEALER_FR: Record<string, string> = {
  // ─── Login screen ───
  'Dealing Desk': 'Bureau de dealing',
  'B-Book Dealer Mode': 'Mode B-Book Dealer',
  'Control your': 'Contrôlez votre',
  'execution': 'exécution',
  'Create trades for clients, decide P&L outcomes, manage positions and interventions.':
    'Créez des trades pour les clients, décidez des résultats P&L, gérez les positions et les interventions.',
  'Dealer desk — confidential': 'Bureau dealer — confidentiel',
  'Dealer Login': 'Connexion Dealer',
  'Access the dealing desk': 'Accès au bureau de dealing',
  'Tenant ID': 'ID du broker',
  'Broker tenant UUID': 'UUID du broker',
  'Access Dealing Desk': 'Accéder au bureau de dealing',
  'Tenant ID required': 'ID du broker requis',

  // ─── Navigation / sidebar ───
  'Create Trade': 'Créer un trade',
  'Active Clients': 'Clients actifs',
  'Total Exposure': 'Exposition totale',

  // ─── Dealing desk tab ───
  'Overview of positions and clients': 'Vue d’ensemble des positions et clients',
  'Clients': 'Clients',
  'Interventions': 'Interventions',
  '+ Trade': '+ Trade',

  // ─── Create trade tab ───
  'Create a Trade': 'Créer un trade',
  'Open a position for a client and choose the outcome':
    'Ouvrir une position pour un client et choisir le résultat',
  'Select an instrument...': 'Sélectionnez un instrument…',
  'Leverage: 1:{n}': 'Levier : 1:{n}',
  'Margin used': 'Marge utilisée',
  'Amount to invest (USD)': 'Montant à investir (USD)',
  'Max: {max}': 'Max : {max}',
  '{pct}% of available': '{pct} % du disponible',
  'Left: {amount}': 'Reste : {amount}',
  'Direction': 'Sens',
  'Volume (lots)': 'Volume (lots)',
  'Trade outcome': 'Résultat du trade',
  'Leave open': 'Laisser ouvert',
  'Client WINS': 'Client GAGNE',
  'Client LOSES': 'Client PERD',
  'P&L amount (USD) — {kind}': 'Montant P&L (USD) — {kind}',
  'profit for the client': 'profit pour le client',
  'loss for the client': 'perte pour le client',
  'Duration before close': 'Durée avant fermeture',
  'The trade opens, P&L fluctuates in real time, then closes automatically at the chosen outcome.':
    'Le trade s’ouvre, le P&L fluctue en temps réel, puis se ferme automatiquement au résultat choisi.',
  'Ex: 5': 'Ex : 5',
  'Sec': 'Sec',
  'Min': 'Min',
  'Hour': 'Heure',
  'Without a duration, the trade will be closed instantly.':
    'Sans durée, le trade sera fermé instantanément.',
  'Reason (audit)': 'Raison (audit)',
  'Ex: VIP client, welcome bonus...': 'Ex : Client VIP, bonus de bienvenue…',
  'Trade summary': 'Résumé du trade',
  'Investment': 'Investissement',
  'Outcome': 'Résultat',
  'WINNING +${pnl}': 'GAGNANT +${pnl}',
  'LOSING -${pnl}': 'PERDANT -${pnl}',
  'Open position': 'Position ouverte',
  'Closes in': 'Fermeture dans',
  'hour(s)': 'heure(s)',
  'minute(s)': 'minute(s)',
  'second(s)': 'seconde(s)',
  'Closing': 'Fermeture',
  'Instant': 'Instantanée',
  'Creating...': 'Création en cours…',
  'Create WINNING Trade (+${pnl})': 'Créer trade GAGNANT (+${pnl})',
  'Open Trade — WINNING in {dur}{unit}': 'Ouvrir le trade — GAGNANT dans {dur}{unit}',
  'Create LOSING Trade (-${pnl})': 'Créer trade PERDANT (-${pnl})',
  'Open Trade — LOSING in {dur}{unit}': 'Ouvrir le trade — PERDANT dans {dur}{unit}',
  'Invest ${amount} — Open Trade': 'Investir ${amount} — trade ouvert',
  'Create Open Trade': 'Créer un trade ouvert',

  // ─── Create-trade confirmation toast ───
  ' — Investment: ${amount}': ' — Investissement : ${amount}',
  ' — Closes in {dur}{unit}': ' — Fermeture dans {dur}{unit}',
  'OPEN': 'OUVERT',
  'Trade {side} {vol} lot {symbol} for {client} — {outcome}':
    'Trade {side} {vol} lot {symbol} pour {client} — {outcome}',

  // ─── Open positions tab ───
  'Click "Close" to choose the P&L': 'Cliquez sur « Fermer » pour choisir le P&L',
  'Win': 'Gagnant',
  'Lose': 'Perdant',
  'No open positions': 'Aucune position ouverte',
  'Close the position': 'Fermer la position',
  'P&L (USD) — positive = client wins, negative = client loses':
    'P&L (USD) — positif = le client gagne, négatif = le client perd',
  'Reason': 'Raison',
  'Market correction...': 'Correction du marché…',
  'Close +${pnl}': 'Fermer +${pnl}',
  'Close -${pnl}': 'Fermer -${pnl}',

  // ─── Audit log tab ───
  'History of all dealer interventions': 'Historique de toutes les interventions dealer',
  'No interventions': 'Aucune intervention',

  // ─── Settings tab ───
  'Dealer Settings': 'Paramètres dealer',
  'Dealer module configuration': 'Configuration du module dealer',
  'Max Slippage (pips)': 'Slippage max (pips)',
  'Requote Enabled': 'Requote activé',
  'Spread Multiplier': 'Multiplicateur de spread',
  'Auto Delay (ms)': 'Délai auto (ms)',
};
