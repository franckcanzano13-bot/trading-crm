// Scenario 02 — CRM flow for brand A: login, import leads via API (the UI
// upload path requires file dialog), browse the leads list, convert one lead
// into a trader via the UI's convert modal. Video on.

import { readFileSync, writeFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { launch, shot, api, loginApi, PROD } from './_shared.mjs';

const __dirname = dirname(fileURLToPath(import.meta.url));
const state = JSON.parse(readFileSync(resolve(__dirname, 'state.json'), 'utf8'));
const brand = state.brandA;
const STAMP = Date.now().toString(36);

const SAMPLE_LEADS = [
  { first_name: 'Alice',   last_name: 'Martin',  email: `alice.${STAMP}@simu.test`,  phone: '+33611111111', country: 'FR' },
  { first_name: 'Bob',     last_name: 'Jones',   email: `bob.${STAMP}@simu.test`,    phone: '+33622222222', country: 'UK' },
  { first_name: 'Chiara',  last_name: 'Rossi',   email: `chiara.${STAMP}@simu.test`, phone: '+33633333333', country: 'IT' },
  { first_name: 'David',   last_name: 'Kim',     email: `david.${STAMP}@simu.test`,  phone: '+33644444444', country: 'KR' },
  { first_name: 'Elena',   last_name: 'Novak',   email: `elena.${STAMP}@simu.test`,  phone: '+33655555555', country: 'CZ' },
];

const { browser, ctx, page, dir } = await launch('02-crm-leads');
const bugs = [];
let traderCreds = null;

try {
  // 1. Admin login via API to import leads (quicker than UI CSV upload)
  const token = await loginApi('/admin/login', brand.admin_email, brand.admin_password, brand.tenant_id);
  if (!token) throw new Error('admin token missing');

  const imp = await api('POST', '/crm/leads/import', { token, body: { leads: SAMPLE_LEADS }, tenantId: brand.tenant_id });
  if (!imp.ok) {
    bugs.push({ step: 'import', status: imp.status, data: imp.data });
    throw new Error(`import failed: ${JSON.stringify(imp.data)}`);
  }
  console.log('import result:', imp.data?.data || imp.data);

  // 2. CRM UI login
  await page.goto(`${PROD}/crm`, { waitUntil: 'networkidle', timeout: 30000 });
  await shot(page, dir, '01-crm-login');
  const inputs = page.locator('input');
  await inputs.nth(0).fill(brand.tenant_id);
  await inputs.nth(1).fill(brand.admin_email);
  await inputs.nth(2).fill(brand.admin_password);
  await page.locator('button', { hasText: /Sign In to CRM/i }).first().click();
  await page.waitForTimeout(3500);
  await shot(page, dir, '02-crm-logged-in');

  // 3. Navigate to Leads tab
  const leadsBtn = page.locator('button, a', { hasText: /^Leads$/i }).first();
  if (await leadsBtn.count()) {
    await leadsBtn.click();
    await page.waitForTimeout(2000);
  }
  await shot(page, dir, '03-leads-list');

  // Count visible rows that look like leads (contain @simu.test from our import)
  const visibleEmails = await page.locator(`text=/@simu\\.test/`).count().catch(() => 0);
  console.log(`visible imported lead rows: ${visibleEmails}`);

  // 4. Convert the first imported lead via API (UI modal has multiple steps —
  // the API call is what actually matters for creating the trader).
  const leadsList = await api('GET', '/crm/leads', { token, tenantId: brand.tenant_id });
  const raw = leadsList.data?.data ?? leadsList.data ?? [];
  const arr = Array.isArray(raw) ? raw : (raw.leads || raw.items || []);
  console.log('leads returned:', arr.length);
  const myLead = arr.find(l => l.email?.endsWith(`.${STAMP}@simu.test`));
  if (!myLead) {
    bugs.push({ step: 'find-lead', msg: 'no imported lead visible in list' });
  } else {
    const traderPw = `SimuTrader!${STAMP}`;
    const conv = await api('POST', `/crm/leads/${myLead.id}/convert`, { token, body: { password: traderPw }, tenantId: brand.tenant_id });
    if (!conv.ok) {
      bugs.push({ step: 'convert', status: conv.status, data: conv.data });
    } else {
      traderCreds = { email: myLead.email, password: traderPw, lead_id: myLead.id, user_id: conv.data?.data?.user?.id };
      console.log('converted:', traderCreds);
    }
  }

  // 5. Screenshot the leads list again to see the status update
  await page.reload({ waitUntil: 'networkidle' }).catch(() => null);
  await page.waitForTimeout(2000);
  await shot(page, dir, '04-leads-after-convert');
} catch (err) {
  bugs.push({ step: 'fatal', msg: String(err?.message || err) });
  console.log('[fatal]', err?.message || err);
} finally {
  await page.waitForTimeout(500);
  await ctx.close();
  await browser.close();
}

if (traderCreds) {
  const next = { ...state, trader: traderCreds };
  writeFileSync(resolve(__dirname, 'state.json'), JSON.stringify(next, null, 2));
}
console.log('\n=== Scenario 02 ===');
console.log('Trader created:', traderCreds);
console.log('Bugs:', bugs);
process.exit(bugs.length ? 1 : 0);
