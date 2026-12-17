/**
 * CRM translations by source text (17 Dec 2026).
 *
 * The CRM page sets the language on each render (setCrmLang) before its
 * screens render, so `tr('New Lead')` returns the French text when French is
 * chosen in the CRM menu and the English source otherwise. Strings missing
 * from the dictionary stay in English. Arabic keeps the existing keyed labels
 * (lib/i18n.ts) and falls back to English here.
 */
import type { Lang } from './i18n';
import { CRM_FR } from './crm-fr';

let current: Lang = 'en';

export function setCrmLang(lang: Lang) {
  current = lang;
}

export function crmLang(): Lang {
  return current;
}

/** Translate an English UI text; `{name}` placeholders are filled from `vars`. */
export function tr(text: string, vars?: Record<string, string | number>): string {
  let out = current === 'fr' ? (CRM_FR[text] ?? text) : text;
  if (vars) for (const [k, v] of Object.entries(vars)) out = out.split(`{${k}}`).join(String(v));
  return out;
}
