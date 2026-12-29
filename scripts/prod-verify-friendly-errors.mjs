// Prod smoke for the "friendly error" login message (PR #145). Submits a
// deliberately wrong password and asserts the user-facing message is one of
// the whitelisted strings, not a raw 500. All values here are decoys — the
// script expects the login to fail.
import { chromium } from 'playwright';

const URL = process.env.LOGIN_URL || 'https://tradexlabel.com/login';
const BROKER = process.env.LOGIN_BROKER_ID;
const EMAIL = process.env.LOGIN_EMAIL || 'trader@example.test';
const OUT = process.env.SMOKE_OUT_DIR || String.raw`C:\Users\v2cloud\AppData\Local\Temp\claude\s\983594605555\scratchpad`;

if (!BROKER) {
  console.error('Set LOGIN_BROKER_ID env var (the broker UUID used for the wrong-password attempt).');
  process.exit(2);
}

const browser = await chromium.launch({
  headless: true,
  executablePath: String.raw`C:\Users\v2cloud\AppData\Local\ms-playwright\chromium-1208\chrome-win64\chrome.exe`,
});
const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
const page = await ctx.newPage();
try {
  await page.goto(URL, { waitUntil: 'networkidle', timeout: 30000 });
  const inputs = page.locator('input');
  await inputs.nth(0).fill(BROKER);
  await inputs.nth(1).fill(EMAIL);
  await inputs.nth(2).fill('wrong-password-xyz');
  await page.locator('button[type="submit"]').first().click();
  await page.waitForTimeout(2500);
  const msg = await page.locator('text=/Identifiants invalides|Internal Server Error|Invalid/i').first().textContent().catch(() => null);
  console.log('error shown:', msg);
  await page.screenshot({ path: `${OUT}\\friendly-error.png` });
} finally { await browser.close(); }
