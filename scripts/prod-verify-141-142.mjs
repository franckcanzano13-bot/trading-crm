// Prod verification for PR #141 + #142 — seeds JWT into localStorage so we skip
// the rate-limited login endpoint (shared edge-proxy bucket).
import { chromium } from 'playwright';

const URL = process.env.TXL_URL || 'https://tradexlabel.com';
const BROKER = process.env.TXL_BROKER_ID;
const TOKEN = process.env.TXL_TOKEN;
const REFRESH = process.env.TXL_REFRESH;
const USER_ID = process.env.TXL_USER_ID;
const USER_EMAIL = process.env.TXL_USER_EMAIL || 'trader@example.test';
const USER_NAME = process.env.TXL_USER_NAME || 'Demo Trader';
const OUT = process.env.SMOKE_OUT_DIR || String.raw`C:\Users\v2cloud\AppData\Local\Temp\claude\s\983594605555\scratchpad`;

if (!TOKEN || !BROKER || !USER_ID) {
  console.error('Set TXL_TOKEN, TXL_BROKER_ID, TXL_USER_ID env vars and re-run.');
  process.exit(2);
}

const authPayload = {
  state: {
    token: TOKEN,
    refreshToken: REFRESH || '',
    user: { id: USER_ID, email: USER_EMAIL, name: USER_NAME, role: 'trader' },
    tenantId: BROKER,
    executionMode: 'B_BOOK',
    isAuthenticated: true,
    accountMode: 'real',
    demoBalance: 10000000,
    isDealerManaged: false,
  },
  version: 0,
};

const browser = await chromium.launch({
  headless: true,
  executablePath: String.raw`C:\Users\v2cloud\AppData\Local\ms-playwright\chromium-1208\chrome-win64\chrome.exe`,
});
const ctx = await browser.newContext({
  viewport: { width: 1440, height: 900 },
  deviceScaleFactor: 1,
});
await ctx.addInitScript((payload) => {
  try {
    localStorage.setItem('tradexlabel-auth', JSON.stringify(payload));
  } catch {}
}, authPayload);

const page = await ctx.newPage();
page.on('pageerror', e => console.log('[pageerror]', e.message));

async function shot(name) {
  await page.screenshot({ path: `${OUT}\\prod-${name}.png`, fullPage: false });
  console.log('   →', name);
}

try {
  console.log('→ opening app with seeded auth');
  await page.goto(URL, { waitUntil: 'networkidle', timeout: 45000 });
  await page.waitForTimeout(2500);
  console.log('   url=', page.url());

  // Force light mode if we are in dark
  const lightBtn = page.locator('button:has-text("Light Mode"), button:has-text("Mode clair")').first();
  if (await lightBtn.count()) { await lightBtn.click(); await page.waitForTimeout(800); }

  await page.waitForTimeout(1500);
  await shot('01-dashboard-light');

  // Historique tab
  const histBtn = page.getByRole('button', { name: /^Historique$|^History$/i }).first();
  if (await histBtn.count()) {
    await histBtn.click();
    await page.waitForTimeout(2000);
    await shot('02-history-positions');

    // Second sub-tab (Operations / Transactions)
    const txTab = page.locator('button:has-text("Op"), button:has-text("Transactions")').first();
    if (await txTab.count()) {
      await txTab.click();
      await page.waitForTimeout(1200);
      await shot('03-history-transactions');
    }
  }

  // Trading terminal
  const tradeBtn = page.getByRole('button', { name: /^Trade$|^Trader$|Terminal/i }).first();
  if (await tradeBtn.count()) {
    await tradeBtn.click();
    await page.waitForTimeout(3500);
  }
  await shot('04-terminal');

  // Indicators dropdown
  const indBtn = page.locator('button:has-text("Indicateurs"), button:has-text("Indicators")').first();
  if (await indBtn.count()) {
    await indBtn.click();
    await page.waitForTimeout(600);
    await shot('05-indicators-dropdown');
    await page.keyboard.press('Escape');
    await page.waitForTimeout(300);
  }

  // Multiscreen → quad
  const multiBtn = page.locator('button:has-text("Multi")').first();
  if (await multiBtn.count()) {
    await multiBtn.click();
    await page.waitForTimeout(500);
    await shot('06-multiscreen-dropdown');
    const quad = page.locator('button:has-text("Quad"), button:has-text("4 charts"), button:has-text("Grille")').first();
    if (await quad.count()) {
      await quad.click();
      await page.waitForTimeout(3000);
      await shot('07-multiscreen-quad');
    }
  }

  // Back to single
  const multiBtn2 = page.locator('button:has-text("Multi")').first();
  if (await multiBtn2.count()) {
    await multiBtn2.click();
    await page.waitForTimeout(400);
    const single = page.locator('button:has-text("Single"), button:has-text("Un seul"), button:has-text("Chart unique")').first();
    if (await single.count()) {
      await single.click();
      await page.waitForTimeout(1500);
    } else {
      await page.keyboard.press('Escape');
    }
  }

  // Tools dropdown
  const toolsBtn = page.locator('button:has-text("Outils"), button:has-text("Tools")').first();
  if (await toolsBtn.count()) {
    await toolsBtn.click();
    await page.waitForTimeout(500);
    await shot('08-tools-dropdown');
    await page.keyboard.press('Escape');
  }

  // 1-Click toggle
  const oneClick = page.locator('button:has-text("1-Click")').first();
  if (await oneClick.count()) {
    await oneClick.click();
    await page.waitForTimeout(800);
    await shot('09-one-click-on');
    await oneClick.click();
    await page.waitForTimeout(400);
  }

  console.log('OK');
} catch (e) {
  console.log('FAIL', e.message);
  await shot('ZZ-error');
  process.exitCode = 1;
} finally {
  await browser.close();
}
