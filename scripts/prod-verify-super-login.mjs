// Prod smoke for the superadmin password step (step 1 of 2 — this does NOT
// handle the TOTP prompt). Fails fast with the login HTTP status so a stale
// password or a service outage surfaces immediately. For a full logged-in
// smoke that includes TOTP + a write, see prod-verify-brand-edit.mjs.
import { chromium } from 'playwright';

const URL = process.env.SUPER_URL || 'https://tradexlabel.com/superadmin';
const EMAIL = process.env.SUPER_EMAIL;
const PASSWORD = process.env.SUPER_PASSWORD;
const OUT = process.env.SMOKE_OUT_DIR || String.raw`C:\Users\v2cloud\AppData\Local\Temp\claude\s\983594605555\scratchpad`;

if (!EMAIL || !PASSWORD) {
  console.error('Set SUPER_EMAIL and SUPER_PASSWORD env vars and re-run.');
  process.exit(2);
}

const browser = await chromium.launch({
  headless: true,
  executablePath: String.raw`C:\Users\v2cloud\AppData\Local\ms-playwright\chromium-1208\chrome-win64\chrome.exe`,
});
const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
const page = await ctx.newPage();
page.on('pageerror', e => console.log('[pageerror]', e.message));

try {
  await page.goto(URL, { waitUntil: 'networkidle', timeout: 45000 });
  await page.waitForTimeout(1200);
  await page.screenshot({ path: `${OUT}\\super-before.png` });

  const email = page.locator('input[type="email"], input[name*="email" i]').first();
  const pass = page.locator('input[type="password"]').first();
  await email.fill(EMAIL);
  await pass.fill(PASSWORD);

  const [resp] = await Promise.all([
    page.waitForResponse(r => r.url().includes('/api/v1/super/login'), { timeout: 20000 }),
    page.locator('button[type="submit"], button:has-text("Sign In"), button:has-text("Connexion")').first().click(),
  ]);
  console.log('login HTTP', resp.status());
  await page.waitForTimeout(3000);
  console.log('url after=', page.url());
  await page.screenshot({ path: `${OUT}\\super-after.png`, fullPage: false });
} catch (e) {
  console.log('FAIL', e.message);
  await page.screenshot({ path: `${OUT}\\super-error.png` }).catch(()=>{});
  process.exitCode = 1;
} finally {
  await browser.close();
}
