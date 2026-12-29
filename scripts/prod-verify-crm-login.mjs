// Prod smoke for the CRM admin login path (/crm). Fills the tenant hint,
// the admin email, and the admin password; reports the login HTTP status
// and whether an error banner surfaced. Pure login check — no mutation.
import { chromium } from 'playwright';

const URL = process.env.CRM_URL || 'https://tradexlabel.com/crm';
const BROKER = process.env.CRM_BROKER_ID;
const EMAIL = process.env.CRM_EMAIL;
const PASSWORD = process.env.CRM_PASSWORD;
const OUT = process.env.SMOKE_OUT_DIR || String.raw`C:\Users\v2cloud\AppData\Local\Temp\claude\s\983594605555\scratchpad`;

if (!BROKER || !EMAIL || !PASSWORD) {
  console.error('Set CRM_BROKER_ID, CRM_EMAIL, CRM_PASSWORD env vars and re-run.');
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

  const tenant = page.locator('input').nth(0);
  const email = page.locator('input[type="email"], input').nth(1);
  const pass = page.locator('input[type="password"]');
  await tenant.fill(BROKER);
  await email.fill(EMAIL);
  await pass.fill(PASSWORD);

  await page.screenshot({ path: `${OUT}\\crm-before.png` });

  const [resp] = await Promise.all([
    page.waitForResponse(r => r.url().includes('/api/v1/admin/login'), { timeout: 20000 }),
    page.locator('button:has-text("Sign In"), button:has-text("Connexion"), button[type="submit"]').first().click(),
  ]);
  console.log('login HTTP', resp.status());
  await page.waitForTimeout(3000);
  console.log('url after=', page.url());
  await page.screenshot({ path: `${OUT}\\crm-after.png` });

  const errText = await page.locator('text=/Internal Server Error|Invalid|Request failed/i').first().textContent().catch(() => null);
  console.log('err=', errText);
} catch (e) {
  console.log('FAIL', e.message);
  process.exitCode = 1;
} finally {
  await browser.close();
}
