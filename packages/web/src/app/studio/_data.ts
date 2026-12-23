// Studio redesign — self-contained mock data (no API, no auth).
// Used only by the /studio design preview. Numbers are illustrative.

export type DeskId = 'eu' | 'latam' | 'retention' | 'vip';

export const DESKS: Record<DeskId, { name: string; color: string; soft: string }> = {
  eu: { name: 'Sales EU', color: '#f97316', soft: 'rgba(249,115,22,0.14)' },
  latam: { name: 'Sales LATAM', color: '#0d9488', soft: 'rgba(13,148,136,0.14)' },
  retention: { name: 'Retention', color: '#e11d48', soft: 'rgba(225,29,72,0.12)' },
  vip: { name: 'VIP Desk', color: '#ca8a04', soft: 'rgba(202,138,4,0.14)' },
};

export type Status = 'new' | 'interested' | 'ftd' | 'active' | 'atrisk' | 'dormant';
export const STATUS: Record<Status, { label: string; color: string; soft: string }> = {
  new: { label: 'Nouveau', color: '#64748b', soft: 'rgba(100,116,139,0.14)' },
  interested: { label: 'Intéressé', color: '#ea580c', soft: 'rgba(234,88,12,0.12)' },
  ftd: { label: 'FTD', color: '#10b981', soft: 'rgba(16,185,129,0.14)' },
  active: { label: 'Actif', color: '#22c55e', soft: 'rgba(34,197,94,0.14)' },
  atrisk: { label: 'À risque', color: '#f43f5e', soft: 'rgba(244,63,94,0.14)' },
  dormant: { label: 'Dormant', color: '#a1a1aa', soft: 'rgba(161,161,170,0.14)' },
};

export type Kyc = 'verified' | 'pending' | 'none';

export interface Agent {
  id: string; name: string; initials: string; color: string;
  desk: DeskId; online: boolean; clients: number; ftds: number; deposits: number;
}
export const AGENTS: Agent[] = [
  { id: 'a1', name: 'Maria Lopez', initials: 'ML', color: '#ea580c', desk: 'latam', online: true, clients: 42, ftds: 11, deposits: 184500 },
  { id: 'a2', name: 'James Carter', initials: 'JC', color: '#0d9488', desk: 'eu', online: true, clients: 38, ftds: 9, deposits: 152300 },
  { id: 'a3', name: 'Elena Petrou', initials: 'EP', color: '#d97706', desk: 'retention', online: false, clients: 29, ftds: 14, deposits: 221000 },
  { id: 'a4', name: 'Sofia Rossi', initials: 'SR', color: '#059669', desk: 'vip', online: true, clients: 18, ftds: 7, deposits: 309800 },
  { id: 'a5', name: 'Noah Meyer', initials: 'NM', color: '#db2777', desk: 'eu', online: false, clients: 24, ftds: 5, deposits: 73400 },
];

export interface Client {
  id: number; name: string; initials: string; cc: string; country: string;
  email: string; phone: string; desk: DeskId; agent: string;
  status: Status; balance: number; netDeposit: number; equity: number;
  kyc: Kyc; risk: number; lastSeen: string; online: boolean; labels: string[]; openPos: number;
}

export const CLIENTS: Client[] = [
  { id: 24, name: 'Martin Gruber', initials: 'MG', cc: 'AT', country: 'Autriche', email: 'martin.gruber@example.com', phone: '+43 664 123 4517', desk: 'eu', agent: 'James Carter', status: 'interested', balance: 0, netDeposit: 0, equity: 0, kyc: 'none', risk: 12, lastSeen: 'il y a 3 j', online: false, labels: ['US tech', 'Rappel'], openPos: 0 },
  { id: 33, name: 'Valentina Rojas', initials: 'VR', cc: 'CL', country: 'Chili', email: 'valentina.rojas@example.com', phone: '+56 9 1234 5510', desk: 'latam', agent: 'Maria Lopez', status: 'ftd', balance: 1240, netDeposit: 1000, equity: 1187, kyc: 'pending', risk: 34, lastSeen: 'en ligne', online: true, labels: ['Dépôt 1k'], openPos: 2 },
  { id: 27, name: 'Isabella Torres', initials: 'IT', cc: 'AR', country: 'Argentine', email: 'isabella.torres@example.com', phone: '+54 911 1234 5520', desk: 'latam', agent: 'Maria Lopez', status: 'active', balance: 9925, netDeposit: 8000, equity: 10477, kyc: 'verified', risk: 58, lastSeen: 'il y a 12 min', online: true, labels: ['Scalper', 'Crypto'], openPos: 4 },
  { id: 31, name: 'Mia Laine', initials: 'ML', cc: 'FI', country: 'Finlande', email: 'mia.laine@example.com', phone: '+358 40 123 4524', desk: 'retention', agent: 'Elena Petrou', status: 'atrisk', balance: 420, netDeposit: 5000, equity: 318, kyc: 'verified', risk: 86, lastSeen: 'il y a 1 j', online: false, labels: ['Retrait demandé'], openPos: 1 },
  { id: 15, name: 'Ana Silva', initials: 'AS', cc: 'PT', country: 'Portugal', email: 'ana.silva@example.com', phone: '+351 912 345 508', desk: 'eu', agent: 'James Carter', status: 'active', balance: 3180, netDeposit: 2500, equity: 3244, kyc: 'verified', risk: 41, lastSeen: 'il y a 2 h', online: false, labels: [], openPos: 2 },
  { id: 9, name: 'Emma Schneider', initials: 'ES', cc: 'DE', country: 'Allemagne', email: 'emma.schneider@example.com', phone: '+49 151 234 502', desk: 'vip', agent: 'Sofia Rossi', status: 'active', balance: 48200, netDeposit: 50000, equity: 49870, kyc: 'verified', risk: 22, lastSeen: 'en ligne', online: true, labels: ['VIP', 'Indices'], openPos: 6 },
  { id: 23, name: 'Anna Kowalska', initials: 'AK', cc: 'PL', country: 'Pologne', email: 'anna.kowalska@example.com', phone: '+48 501 234 516', desk: 'eu', agent: 'Noah Meyer', status: 'new', balance: 0, netDeposit: 0, equity: 0, kyc: 'none', risk: 8, lastSeen: 'il y a 5 min', online: true, labels: ['Nouveau lead'], openPos: 0 },
  { id: 25, name: 'Ingrid Hansen', initials: 'IH', cc: 'NO', country: 'Norvège', email: 'ingrid.hansen@example.com', phone: '+47 912 345 18', desk: 'retention', agent: 'Elena Petrou', status: 'dormant', balance: 760, netDeposit: 3000, equity: 742, kyc: 'pending', risk: 63, lastSeen: 'il y a 9 j', online: false, labels: [], openPos: 0 },
  { id: 10, name: 'Oliver Bennett', initials: 'OB', cc: 'GB', country: 'Royaume-Uni', email: 'oliver.bennett@example.com', phone: '+44 7700 900 503', desk: 'eu', agent: 'James Carter', status: 'ftd', balance: 2050, netDeposit: 2000, equity: 2031, kyc: 'pending', risk: 37, lastSeen: 'il y a 40 min', online: false, labels: ['Forex'], openPos: 1 },
  { id: 19, name: 'João Pereira', initials: 'JP', cc: 'BR', country: 'Brésil', email: 'joao.pereira@example.com', phone: '+55 11 91234 5512', desk: 'retention', agent: 'Elena Petrou', status: 'interested', balance: 0, netDeposit: 0, equity: 0, kyc: 'none', risk: 19, lastSeen: 'il y a 6 h', online: false, labels: ['Callback'], openPos: 0 },
  { id: 14, name: 'Lars Johansson', initials: 'LJ', cc: 'SE', country: 'Suède', email: 'lars.johansson@example.com', phone: '+46 701 234 507', desk: 'eu', agent: 'Noah Meyer', status: 'active', balance: 6120, netDeposit: 6000, equity: 6244, kyc: 'verified', risk: 45, lastSeen: 'il y a 1 h', online: false, labels: ['Or'], openPos: 3 },
  { id: 41, name: 'Yuki Tanaka', initials: 'YT', cc: 'JP', country: 'Japon', email: 'yuki.tanaka@example.com', phone: '+81 90 1234 5533', desk: 'vip', agent: 'Sofia Rossi', status: 'active', balance: 92400, netDeposit: 90000, equity: 93120, kyc: 'verified', risk: 28, lastSeen: 'en ligne', online: true, labels: ['VIP', 'Whale'], openPos: 8 },
];

// KPI tiles for the Command Center
export const KPIS = [
  { key: 'deposits', label: 'Dépôts (ce mois)', value: 1284500, prefix: '$', delta: 12.4, series: [38, 41, 37, 44, 52, 49, 58, 61, 57, 64, 69, 74] },
  { key: 'ftd', label: 'Premiers dépôts (FTD)', value: 46, delta: 8.1, series: [2, 3, 2, 4, 3, 5, 4, 6, 5, 6, 7, 8] },
  { key: 'active', label: 'Clients actifs', value: 312, delta: 3.6, series: [280, 288, 291, 295, 299, 301, 300, 305, 307, 309, 311, 312] },
  { key: 'netrev', label: 'Revenu net broker', value: 418200, prefix: '$', delta: -2.2, series: [41, 44, 43, 46, 48, 45, 47, 44, 46, 45, 43, 42] },
];

// Deposits vs withdrawals area chart (last 14 days, $k)
export const FLOW = {
  labels: ['09', '10', '11', '12', '13', '14', '15', '16', '17', '18', '19', '20', '21', '22'],
  deposits: [42, 51, 47, 63, 58, 70, 66, 74, 69, 81, 77, 88, 84, 96],
  withdrawals: [18, 22, 15, 24, 20, 28, 19, 31, 22, 26, 24, 33, 21, 29],
};

// Desk split donut (share of net deposits)
export const DESK_SPLIT: { id: DeskId; value: number }[] = [
  { id: 'eu', value: 38 }, { id: 'latam', value: 24 }, { id: 'retention', value: 21 }, { id: 'vip', value: 17 },
];

// Conversion funnel
export const FUNNEL = [
  { label: 'Leads', value: 2140, color: '#78716c' },
  { label: 'Contactés', value: 1460, color: '#fdba74' },
  { label: 'Intéressés', value: 820, color: '#fb923c' },
  { label: 'FTD', value: 312, color: '#f97316' },
  { label: 'Actifs', value: 198, color: '#10b981' },
];

export type ActivityKind = 'deposit' | 'login' | 'ticket' | 'call' | 'risk' | 'ftd' | 'withdraw';
export const ACTIVITY: { kind: ActivityKind; text: string; who: string; time: string }[] = [
  { kind: 'ftd', text: 'FTD de $1 000 — Valentina Rojas', who: 'Maria Lopez', time: 'il y a 2 min' },
  { kind: 'risk', text: 'Marge faible détectée — Mia Laine (86)', who: 'Moteur de risque', time: 'il y a 6 min' },
  { kind: 'login', text: 'Connexion au terminal — Yuki Tanaka', who: 'Trader Room', time: 'il y a 9 min' },
  { kind: 'deposit', text: 'Dépôt crypto $4 000 à valider — Isabella Torres', who: 'En attente', time: 'il y a 14 min' },
  { kind: 'call', text: 'Appel 4 min 12 s — Oliver Bennett', who: 'James Carter', time: 'il y a 21 min' },
  { kind: 'ticket', text: 'Nouveau ticket #2184 « Retrait »', who: 'Support', time: 'il y a 32 min' },
  { kind: 'withdraw', text: 'Retrait $600 approuvé — Lars Johansson', who: 'Back-office', time: 'il y a 48 min' },
];

// Client 360 — activity timeline + positions + comments for Isabella Torres (#27)
export const C360_TIMELINE: { kind: ActivityKind | 'note'; text: string; who: string; time: string }[] = [
  { kind: 'login', text: 'Connexion au terminal web (staff, audité)', who: 'James Carter', time: '22 déc. 11:18' },
  { kind: 'note', text: 'Veut voir des résultats sur le démo 2 semaines avant de décider', who: 'Maria Lopez', time: '22 déc. 11:21' },
  { kind: 'deposit', text: 'Dépôt crypto $4 000 — en attente de validation', who: 'Système', time: '22 déc. 10:40' },
  { kind: 'call', text: 'Appel sortant 6 min 02 s — intéressée par US tech', who: 'Maria Lopez', time: '21 déc. 16:33' },
  { kind: 'ftd', text: 'Premier dépôt $1 000 confirmé', who: 'Système', time: '16 déc. 01:33' },
];

export const C360_POSITIONS = [
  { sym: 'BTC-USD', side: 'buy', units: 0.05, entry: 52438.43, market: 58017.22, pnl: 508.23, lev: 100 },
  { sym: 'AAPL', side: 'buy', units: 15, entry: 313.02, market: 312.49, pnl: -7.95, lev: 100 },
  { sym: 'XAUUSD', side: 'sell', units: 2, entry: 3107.9, market: 2185.45, pnl: 46.12, lev: 100 },
  { sym: 'ETH-USD', side: 'buy', units: 1.2, entry: 3310.0, market: 3122.22, pnl: -225.3, lev: 50 },
];

export const INBOX = [
  { id: 1, name: 'Valentina Rojas', initials: 'VR', cc: 'CL', channel: 'chat', last: 'Hello, I need to deposit 1k', time: '11:16', unread: 2, online: true },
  { id: 2, name: 'Yuki Tanaka', initials: 'YT', cc: 'JP', channel: 'whatsapp', last: 'Can you raise my leverage?', time: '10:58', unread: 0, online: true },
  { id: 3, name: 'Oliver Bennett', initials: 'OB', cc: 'GB', channel: 'email', last: 'Re: verification documents', time: '10:41', unread: 1, online: false },
  { id: 4, name: 'Mia Laine', initials: 'ML', cc: 'FI', channel: 'chat', last: 'Where is my withdrawal?', time: '09:22', unread: 3, online: false },
  { id: 5, name: 'Emma Schneider', initials: 'ES', cc: 'DE', channel: 'telegram', last: 'Thanks, received', time: 'Hier', unread: 0, online: true },
];
