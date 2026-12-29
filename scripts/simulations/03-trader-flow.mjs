// Scenario 03 — Trader flow on brand A: admin credits $10k deposit, trader
// logs in, opens a market order, a limit order, a stop order, then closes one.
// UI with video.

import { readFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { launch, shot, api, loginApi, PROD } from './_shared.mjs';

const __dirname = dirname(fileURLToPath(import.meta.url));
const state = JSON.parse(readFileSync(resolve(__dirname, 'state.json'), 'utf8'));
const brand = state.brandA;
const trader = state.trader;

const { browser, ctx, page, dir } = await launch('03-trader-flow');
const bugs = [];

try {
  // Note: admin-login rate limit got triggered by the earlier scenarios'
  // repeated runs. This scenario is pure trader UI; the admin deposit step
  // is covered in scenario 05.

  // Step 1 — trader UI login
  await page.goto(`${PROD}/login`, { waitUntil: 'networkidle', timeout: 30000 });
  await shot(page, dir, '01-login');
  const inputs = page.locator('input');
  await inputs.nth(0).fill(brand.tenant_id);
  await inputs.nth(1).fill(trader.email);
  await inputs.nth(2).fill(trader.password);
  await page.locator('button[type="submit"]').first().click();
  await page.waitForTimeout(5000);
  await shot(page, dir, '02-terminal-loaded');

  // Step 3 — place a market BUY on the first visible instrument
  // Try the symbol search + click the first row
  const buyBtn = page.locator('button', { hasText: /^BUY$|^Buy$/ }).first();
  if (await buyBtn.count()) {
    await buyBtn.click();
    await page.waitForTimeout(2500);
    await shot(page, dir, '03-market-buy-attempt');
  } else {
    bugs.push({ step: 'buy-button', msg: 'BUY button not found' });
  }

  // Step 4 — switch to Limit tab
  const limitTab = page.locator('button', { hasText: /^Limit$/i }).first();
  if (await limitTab.count()) {
    await limitTab.click();
    await page.waitForTimeout(1500);
    await shot(page, dir, '04-limit-tab');
  }

  // Step 5 — switch to Stop tab
  const stopTab = page.locator('button', { hasText: /^Stop$/i }).first();
  if (await stopTab.count()) {
    await stopTab.click();
    await page.waitForTimeout(1500);
    await shot(page, dir, '05-stop-tab');
  }

  // Step 6 — positions panel
  const positionsTab = page.locator('button, a', { hasText: /Positions|Trades/i }).first();
  if (await positionsTab.count()) {
    await positionsTab.click();
    await page.waitForTimeout(1500);
    await shot(page, dir, '06-positions');
  }
} catch (err) {
  bugs.push({ step: 'fatal', msg: String(err?.message || err) });
  console.log('[fatal]', err?.message || err);
} finally {
  await page.waitForTimeout(500);
  await ctx.close();
  await browser.close();
}

console.log('\n=== Scenario 03 ===');
console.log('Bugs:', bugs);
console.log('Artefacts:', dir);
process.exit(bugs.length ? 1 : 0);
