/**
 * UI translations by source text (17 Dec 2026), for the CRM and the client
 * space.
 *
 * The page on screen sets the language on each render (setCrmLang /
 * setUiLang) before its components render, so `tr('New Lead')` returns the
 * French text when French is chosen and the English source otherwise. Texts
 * missing from the dictionaries stay in English. Arabic keeps the CRM's
 * keyed labels (lib/i18n.ts) and falls back to English here.
 */
import type { Lang } from './i18n';
import { CRM_FR } from './crm-fr';
import { CLIENT_FR } from './client-fr';
import { ADMIN_FR } from './admin-fr';
import { SUPERADMIN_FR } from './superadmin-fr';
import { DEALER_FR } from './dealer-fr';

const FR: Record<string, string> = { ...CRM_FR, ...CLIENT_FR, ...ADMIN_FR, ...SUPERADMIN_FR, ...DEALER_FR };

let current: Lang = 'en';

export function setCrmLang(lang: Lang) {
  current = lang;
}

/** Same as setCrmLang, for the client space and the public pages. */
export const setUiLang = setCrmLang;

export function crmLang(): Lang {
  return current;
}

/** Translate an English UI text; `{name}` placeholders are filled from `vars`. */
export function tr(text: string, vars?: Record<string, string | number>): string {
  let out = current === 'fr' ? (FR[text] ?? text) : text;
  if (vars) for (const [k, v] of Object.entries(vars)) out = out.split(`{${k}}`).join(String(v));
  return out;
}

/**
 * Messages sent by the server (errors, notifications): exact texts go
 * through the dictionary; the ones carrying values are matched here.
 */
const SERVER_PATTERNS: Array<[RegExp, string]> = [
  [/^Volume must be between (\S+) and (\S+)$/, 'Volume must be between {1} and {2}'],
  [/^No live price for (\S+): trading is suspended until the market data feed recovers$/, 'No live price for {1}: trading is suspended until the market data feed recovers'],
  [/^Maximum (\d+) lots per order$/, 'Maximum {1} lots per order'],
  [/^Maximum (\d+) open positions and pending orders$/, 'Maximum {1} open positions and pending orders'],
  [/^Deposit of (\$[\d.,]+) credited$/, 'Deposit of {1} credited'],
  [/^Deposit declaration declined: ([\s\S]*)$/, 'Deposit declaration declined: {1}'],
  [/^Withdrawal of (\$[\d.,]+) approved$/, 'Withdrawal of {1} approved'],
  [/^Withdrawal request declined: ([\s\S]*)$/, 'Withdrawal request declined: {1}'],
  [/^Margin call: your margin level is ([\d.]+)%$/, 'Margin call: your margin level is {1}%'],
  [/^Stop-out: (\d+) position\(s\) liquidated$/, 'Stop-out: {1} position(s) liquidated'],
  [/^Order filled: (BUY|SELL) (\S+) (\S+)$/, 'Order filled: {1} {2} {3}'],
  [/^(Stop loss|Take profit|Trailing stop|Position closed): (BUY|SELL) (\S+) (\S+), P&L (\S+) USD$/, '{0}: {2} {3} {4}, P&L {5} USD'],
];

export function trServer(message: string): string {
  if (!message) return message;
  if (current !== 'fr') return message;
  if (FR[message]) return FR[message];
  for (const [re, key] of SERVER_PATTERNS) {
    const m = message.match(re);
    if (!m) continue;
    let out = FR[key] ?? key;
    // {0} = translated first group (a label), {n} = raw group n
    out = out.split('{0}').join(FR[m[1]] ?? m[1]);
    m.slice(1).forEach((g, i) => { out = out.split(`{${i + 1}}`).join(FR[g] ?? g); });
    return out;
  }
  return message;
}
