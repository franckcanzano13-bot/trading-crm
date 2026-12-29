// Scenario 01 — Admin tour for brand A: login, walk through every tab,
// capture any error, screenshot each page. Pure UI with video recording.

import { readFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { launch, shot, PROD } from './_shared.mjs';

const __dirname = dirname(fileURLToPath(import.meta.url));
const state = JSON.parse(readFileSync(resolve(__dirname, 'state.json'), 'utf8'));
const brand = state.brandA;

const TABS = ['dashboard', 'clients', 'instruments', 'positions', 'transactions', 'withdrawals', 'billing', 'deposits', 'team', 'permissions'];

const { browser, ctx, page, dir } = await launch('01-admin-tour');
const bugs = [];

try {
  await page.goto(`${PROD}/admin`, { waitUntil: 'networkidle', timeout: 30000 });
  await shot(page, dir, '01-login-screen');

  const inputs = page.locator('input');
  await inputs.nth(0).fill(brand.tenant_id);
  await inputs.nth(1).fill(brand.admin_email);
  await inputs.nth(2).fill(brand.admin_password);
  await page.locator('button[type="submit"]').first().click();
  await page.waitForLoadState('networkidle', { timeout: 15000 }).catch(() => null);
  await page.waitForTimeout(2000);
  await shot(page, dir, '02-logged-in');

  // Tab tour: click each tab button by its visible text.
  for (const tab of TABS) {
    try {
      const btn = page.locator(`button`, { hasText: new RegExp(`^${tab}$`, 'i') }).first();
      if (await btn.count()) {
        await btn.click();
        await page.waitForTimeout(1500);
        await shot(page, dir, `tab-${tab}`);
        const err = page.locator('text=/Internal Server Error|Failed to|Error/i').first();
        if (await err.isVisible().catch(() => false)) {
          bugs.push({ tab, msg: await err.textContent().catch(() => 'unknown error') });
        }
      } else {
        bugs.push({ tab, msg: 'tab button not found' });
      }
    } catch (e) {
      bugs.push({ tab, msg: String(e?.message || e) });
    }
  }
} catch (err) {
  bugs.push({ step: 'fatal', msg: String(err?.message || err) });
  console.log('[fatal]', err?.message || err);
} finally {
  await page.waitForTimeout(500);
  await ctx.close();
  await browser.close();
}

console.log('\n=== Scenario 01 ===');
console.log('Bugs:', bugs);
console.log('Artefacts:', dir);
process.exit(bugs.length ? 1 : 0);
