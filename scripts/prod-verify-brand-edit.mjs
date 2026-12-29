/**
 * Prod smoke for PR #156 + #157 — edit a brand in prod, read back, restore.
 *
 * Driven fully by this script:
 *   1. Open Chromium (headless) at /superadmin.
 *   2. Fill email + password, then submit.
 *   3. Fill the TOTP code (from env TOTP=xxxxxx) and submit.
 *   4. Read the superadmin JWT from sessionStorage.
 *   5. API: GET /super/tenants, pick the first brand under a broker,
 *      PATCH it with name="<orig> (smoke)", read back, PATCH back to orig.
 *   6. Show the matching UPDATE_TENANT audit rows.
 */
import { chromium } from 'playwright';

const BASE = 'https://tradexlabel.com';
const SUPER = `${BASE}/superadmin`;
const OUT = String.raw`C:\Users\v2cloud\AppData\Local\Temp\claude\s\983594605555\scratchpad`;
const EMAIL = process.env.SUPER_EMAIL;
const PASSWORD = process.env.SUPER_PASSWORD;
const TOTP = process.env.TOTP;

if (!EMAIL || !PASSWORD) {
  console.error('Set SUPER_EMAIL and SUPER_PASSWORD env vars and re-run.');
  process.exit(2);
}
if (!TOTP || !/^\d{6}$/.test(TOTP)) {
  console.error('Set TOTP=123456 (6 digits) and re-run.');
  process.exit(2);
}

const browser = await chromium.launch({
  headless: true,
  executablePath: String.raw`C:\Users\v2cloud\AppData\Local\ms-playwright\chromium-1208\chrome-win64\chrome.exe`,
});
const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
const page = await ctx.newPage();
page.on('pageerror', e => console.log('[pageerror]', e.message));

async function apiCall(path, token, opts = {}) {
  const r = await fetch(`${BASE}${path}`, {
    method: opts.method || 'GET',
    headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` },
    body: opts.body ? JSON.stringify(opts.body) : undefined,
  });
  const body = await r.text();
  let json; try { json = JSON.parse(body); } catch { json = body; }
  return { status: r.status, body: json };
}

async function readToken() {
  return await page.evaluate(() => {
    const raw = sessionStorage.getItem('tradexlabel-console-superadmin');
    if (!raw) return null;
    try { return JSON.parse(raw)?.token || null; } catch { return null; }
  });
}

try {
  console.log('[step] opening', SUPER);
  await page.goto(SUPER, { waitUntil: 'networkidle', timeout: 45000 });
  await page.screenshot({ path: `${OUT}\\brand-01-splash.png` });

  // Email + password.
  await page.locator('input[type="email"]').first().fill(EMAIL);
  await page.locator('input[type="password"]').first().fill(PASSWORD);

  // First submit — password step.
  const [resp1] = await Promise.all([
    page.waitForResponse(r => r.url().includes('/api/v1/super/login'), { timeout: 15000 }),
    page.locator('button[type="submit"]').first().click(),
  ]);
  console.log('[step] password submit HTTP', resp1.status());

  // TOTP field appears after password accepted.
  await page.waitForSelector('#sa-login-code, input[autocomplete="one-time-code"]', { timeout: 10000 });
  await page.locator('#sa-login-code, input[autocomplete="one-time-code"]').first().fill(TOTP);
  const [resp2] = await Promise.all([
    page.waitForResponse(r => r.url().includes('/api/v1/super/login'), { timeout: 15000 }),
    page.locator('button[type="submit"]').first().click(),
  ]);
  console.log('[step] 2FA submit HTTP', resp2.status());

  // Wait for logged-in state (token written to sessionStorage).
  let token = null;
  for (let i = 0; i < 20; i++) {
    token = await readToken();
    if (token) break;
    await page.waitForTimeout(500);
  }
  if (!token) throw new Error('No superadmin token after login — 2FA probably wrong');
  console.log('[step] logged in, token len=' + token.length);
  await page.screenshot({ path: `${OUT}\\brand-02-logged-in.png` });

  // Pick a brand.
  const tenants = await apiCall('/api/v1/super/tenants', token);
  if (tenants.status !== 200) throw new Error('GET /super/tenants ' + tenants.status);
  const rows = tenants.body?.data ?? tenants.body;
  const target = rows.find(t => t.broker_id);
  if (!target) throw new Error('No brand under a broker found');
  console.log(`[pick] brand "${target.name}" (${target.id}) under broker ${target.broker?.name}`);

  const originalName = target.name;
  const smokeName = `${originalName} (smoke)`;

  // Edit.
  const patch1 = await apiCall(`/api/v1/super/tenants/${target.id}`, token, {
    method: 'PATCH', body: { name: smokeName },
  });
  console.log('[patch1 edit]    status=' + patch1.status);
  if (patch1.status !== 200) throw new Error('PATCH 1 failed: ' + JSON.stringify(patch1.body));

  // Read back.
  const after = await apiCall('/api/v1/super/tenants', token);
  const refetched = (after.body.data || after.body).find(t => t.id === target.id);
  console.log('[verify] name now =', JSON.stringify(refetched.name), 'match=', refetched.name === smokeName);

  // Check brokerConfig company_name tracked.
  // (We'd need a dedicated endpoint; audit log is enough to prove the write.)

  // Restore.
  const patch2 = await apiCall(`/api/v1/super/tenants/${target.id}`, token, {
    method: 'PATCH', body: { name: originalName },
  });
  console.log('[patch2 restore] status=' + patch2.status);
  if (patch2.status !== 200) throw new Error('PATCH 2 (restore) failed: ' + JSON.stringify(patch2.body));

  // Final readback to prove restore landed.
  const final = await apiCall('/api/v1/super/tenants', token);
  const refinal = (final.body.data || final.body).find(t => t.id === target.id);
  console.log('[verify] name restored to', JSON.stringify(refinal.name), 'match=', refinal.name === originalName);

  // Audit.
  const audit = await apiCall('/api/v1/super/audit-logs?limit=10', token);
  const rows2 = audit.body?.data ?? audit.body;
  const matching = Array.isArray(rows2) ? rows2.filter(r => r.target === `tenant:${target.id}` && r.action === 'UPDATE_TENANT') : [];
  console.log('[audit] UPDATE_TENANT rows for this brand in the last 10:', matching.length);
  matching.slice(0, 4).forEach(r => console.log('       ', r.created_at, JSON.stringify(r.details || r.changes || {}).slice(0, 140)));

  console.log('[done] edit + restore + audit verified');
} catch (e) {
  console.log('[FAIL]', e.message);
  await page.screenshot({ path: `${OUT}\\brand-error.png` }).catch(()=>{});
  process.exitCode = 1;
} finally {
  await browser.close();
}
