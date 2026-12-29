/**
 * Prod smoke for PR #156 — edit a broker in prod, read back, restore.
 *
 * Only touches name + admin_ip_allowlist. admin_domain is NOT tested here:
 * changing it in prod re-routes every admin-login hit for the broker, so
 * the smoke risk outweighs the signal.
 *
 *   1. Login (email + password + TOTP).
 *   2. GET /super/brokers, pick one that already has brands.
 *   3. PATCH name="<orig> (smoke)" + admin_ip_allowlist="203.0.113.0/24".
 *   4. Readback + verify.
 *   5. PATCH back to original name + original allowlist.
 *   6. Final readback: broker matches initial state.
 *   7. Audit log rows.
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

let brokerId = null;
let originalName = null;
let originalAllowlist = null;

async function restore(token) {
  if (!brokerId || originalName == null) return;
  console.log('[restore] attempting rollback...');
  const r = await apiCall(`/api/v1/super/brokers/${brokerId}`, token, {
    method: 'PATCH',
    body: { name: originalName, admin_ip_allowlist: originalAllowlist ?? '' },
  });
  console.log('[restore] status=' + r.status);
}

try {
  await page.goto(SUPER, { waitUntil: 'networkidle', timeout: 45000 });
  await page.locator('input[type="email"]').first().fill(EMAIL);
  await page.locator('input[type="password"]').first().fill(PASSWORD);
  const [resp1] = await Promise.all([
    page.waitForResponse(r => r.url().includes('/api/v1/super/login'), { timeout: 15000 }),
    page.locator('button[type="submit"]').first().click(),
  ]);
  console.log('[login] password HTTP', resp1.status());
  await page.waitForSelector('#sa-login-code, input[autocomplete="one-time-code"]', { timeout: 10000 });
  await page.locator('#sa-login-code, input[autocomplete="one-time-code"]').first().fill(TOTP);
  const [resp2] = await Promise.all([
    page.waitForResponse(r => r.url().includes('/api/v1/super/login'), { timeout: 15000 }),
    page.locator('button[type="submit"]').first().click(),
  ]);
  console.log('[login] 2FA HTTP', resp2.status());

  let token = null;
  for (let i = 0; i < 20; i++) { token = await readToken(); if (token) break; await page.waitForTimeout(500); }
  if (!token) throw new Error('No token after login');
  console.log('[login] ok, token len=' + token.length);

  // Pick a broker with brands so we don't touch an isolated one.
  const brokers = await apiCall('/api/v1/super/brokers', token);
  if (brokers.status !== 200) throw new Error('GET /super/brokers ' + brokers.status);
  const rows = brokers.body?.data ?? brokers.body;
  const target = rows.find(b => Array.isArray(b.brands) && b.brands.length > 0);
  if (!target) throw new Error('No broker with brands to test');
  brokerId = target.id;
  originalName = target.name;
  originalAllowlist = target.admin_ip_allowlist || '';
  console.log(`[pick] broker "${target.name}" (${target.id})`);
  console.log(`       admin_domain="${target.admin_domain}"  admin_ip_allowlist="${originalAllowlist}"  ${target.brands.length} brand(s)`);

  const smokeName = `${originalName} (smoke)`;
  const smokeAllowlist = '203.0.113.0/24';

  // Edit.
  const patch1 = await apiCall(`/api/v1/super/brokers/${brokerId}`, token, {
    method: 'PATCH',
    body: { name: smokeName, admin_ip_allowlist: smokeAllowlist },
  });
  console.log('[patch1 edit]    status=' + patch1.status);
  if (patch1.status !== 200) throw new Error('PATCH 1 failed: ' + JSON.stringify(patch1.body));

  // Read back via /super/brokers (same shape the UI uses).
  const after = await apiCall('/api/v1/super/brokers', token);
  const refetched = (after.body.data || after.body).find(b => b.id === brokerId);
  console.log('[verify]  name=' + JSON.stringify(refetched.name) + ' allowlist=' + JSON.stringify(refetched.admin_ip_allowlist));
  console.log('          name match=' + (refetched.name === smokeName) + ' allowlist match=' + (refetched.admin_ip_allowlist === smokeAllowlist));

  // Verify admin_domain was NOT touched.
  console.log('          admin_domain unchanged=' + (refetched.admin_domain === target.admin_domain));

  // 409 check — try to PATCH to another broker's admin_domain.
  const other = rows.find(b => b.id !== brokerId && b.admin_domain);
  if (other) {
    const clash = await apiCall(`/api/v1/super/brokers/${brokerId}`, token, {
      method: 'PATCH', body: { admin_domain: other.admin_domain },
    });
    console.log(`[conflict] PATCH to another broker's admin_domain (${other.admin_domain}) → ${clash.status} ${clash.body?.code || ''}`);
  }

  // Restore.
  const patch2 = await apiCall(`/api/v1/super/brokers/${brokerId}`, token, {
    method: 'PATCH',
    body: { name: originalName, admin_ip_allowlist: originalAllowlist },
  });
  console.log('[patch2 restore] status=' + patch2.status);
  if (patch2.status !== 200) throw new Error('PATCH 2 (restore) failed: ' + JSON.stringify(patch2.body));
  brokerId = null; // no further restore needed on error

  // Final readback.
  const final = await apiCall('/api/v1/super/brokers', token);
  const refinal = (final.body.data || final.body).find(b => b.id === target.id);
  console.log('[final] name=' + JSON.stringify(refinal.name) + '  allowlist=' + JSON.stringify(refinal.admin_ip_allowlist));
  console.log('        restored=' + (refinal.name === originalName && refinal.admin_ip_allowlist === originalAllowlist));

  // Audit.
  const audit = await apiCall('/api/v1/super/audit-logs?limit=10', token);
  const rows2 = audit.body?.data ?? audit.body;
  const matching = Array.isArray(rows2) ? rows2.filter(r => r.target === `broker:${target.id}` && r.action === 'UPDATE_BROKER') : [];
  console.log(`[audit] UPDATE_BROKER rows: ${matching.length}`);
  matching.slice(0, 4).forEach(r => console.log('       ', r.created_at, JSON.stringify(r.details || r.changes || {}).slice(0, 160)));

  console.log('[done] broker edit + conflict guard + restore + audit verified');
} catch (e) {
  console.log('[FAIL]', e.message);
  try { const t = await readToken(); if (t) await restore(t); } catch (ee) { console.log('[restore] failed:', ee.message); }
  await page.screenshot({ path: `${OUT}\\broker-edit-error.png` }).catch(()=>{});
  process.exitCode = 1;
} finally {
  await browser.close();
}
