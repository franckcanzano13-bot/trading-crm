// Mobile layout check for the trading terminal on staging.tradexlabel.com.
import { chromium, devices } from 'playwright';

const URL = 'https://staging.tradexlabel.com';
const EMAIL  = 'trader@demo.com';
const PASS   = 'trader123';
const BROKER = '035d4c25-acf5-4894-8157-89dd620b4049';
const OUT = String.raw`C:\Users\v2cloud\AppData\Local\Temp\claude\s\983594605555\scratchpad`;

const browser = await chromium.launch({
  headless: true,
  executablePath: String.raw`C:\Users\v2cloud\AppData\Local\ms-playwright\chromium-1208\chrome-win64\chrome.exe`,
});
const ctx = await browser.newContext({
  ...devices['iPhone 13 Pro Max'],   // 428x926, close to iPhone 16 PM
  viewport: { width: 440, height: 956 },
  deviceScaleFactor: 3,
});
const page = await ctx.newPage();

try {
  console.log('→ opening login');
  await page.goto(`${URL}/login`, { waitUntil: 'networkidle', timeout: 45000 });
  await page.screenshot({ path: `${OUT}\\mobile-01-login.png`, fullPage: false });

  // Login form — Broker UUID + email + password.
  const broker = page.locator('input[placeholder*="broker" i], input[placeholder*="UUID" i]').first();
  const email  = page.locator('input[type="email"], input[name="email"]').first();
  const pass   = page.locator('input[type="password"]').first();
  if (await broker.count()) await broker.fill(BROKER);
  await email.fill(EMAIL);
  await pass.fill(PASS);
  await Promise.all([
    page.waitForURL(u => !u.toString().includes('/login'), { timeout: 30000 }).catch(() => {}),
    page.locator('button[type="submit"], button:has-text("Login"), button:has-text("Se connecter")').first().click(),
  ]);
  await page.waitForLoadState('networkidle', { timeout: 30000 }).catch(() => {});
  console.log('→ after login, url =', page.url());

  // If we land somewhere other than the terminal, try common terminal paths.
  const paths = ['', '/trading', '/dashboard', '/app', '/terminal'];
  for (const p of paths) {
    const target = URL + p;
    if (page.url().replace(/\/$/, '') === target.replace(/\/$/, '')) break;
  }

  await page.waitForTimeout(3000);
  // Switch to light mode via the app's own toggle (sidebar has "Light Mode" button).
  const lightBtn = page.locator('button:has-text("Light Mode"), button:has-text("Mode clair")').first();
  if (await lightBtn.count()) {
    await lightBtn.click();
    await page.waitForTimeout(1200);
    console.log('→ switched to light mode');
  } else {
    console.log('! Light Mode toggle not found');
  }
  await page.screenshot({ path: `${OUT}\\mobile-02-dashboard.png`, fullPage: true });

  // Navigate to the trading terminal via the nav (it's state-based, not URL).
  const tradeBtn = page.getByRole('button', { name: /^Trade$|^Trader$/i }).first();
  if (await tradeBtn.count()) {
    await tradeBtn.click();
  } else {
    // Fallback: click any element with text "Trade" or "Trader".
    await page.locator('text=/^Trade$|^Trader$/i').first().click();
  }
  await page.waitForTimeout(4000);
  await page.screenshot({ path: `${OUT}\\mobile-03-terminal-chart.png`, fullPage: false });

  // Try the mobile pane switcher pills.
  for (const [label, file] of [
    ['Marchés|Markets', 'mobile-04-markets.png'],
    ['Ordre|Order',     'mobile-05-order.png'],
  ]) {
    const btn = page.getByRole('button', { name: new RegExp(label, 'i') }).first();
    if (await btn.count()) {
      await btn.click();
      await page.waitForTimeout(800);
      await page.screenshot({ path: `${OUT}\\${file}`, fullPage: false });
      console.log(`→ clicked ${label}`);
    } else {
      console.log(`! tab "${label}" not found`);
    }
  }

  // Scroll down to catch metrics + positions + bottom nav.
  await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
  await page.waitForTimeout(500);
  await page.screenshot({ path: `${OUT}\\mobile-05-bottom.png`, fullPage: true });

  console.log('OK');
} catch (e) {
  console.error('ERR', e.message);
  await page.screenshot({ path: `${OUT}\\mobile-ERR.png`, fullPage: true }).catch(() => {});
} finally {
  await browser.close();
}
