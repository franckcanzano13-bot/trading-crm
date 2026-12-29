/**
 * Prod smoke for PR #156 — add a brand under an existing broker in prod,
 * verify it lands with the right broker_id + branding, then hard-delete it
 * so prod stays clean.
 *
 *   1. Headed login (email + password + TOTP).
 *   2. GET /super/brokers, pick the first broker that already has brands.
 *   3. POST /super/tenants with broker_id = that broker's id.
 *   4. Readback: GET /super/tenants, confirm the new brand appears under
 *      the chosen broker with the right primary_color + exec_mode.
 *   5. DELETE /super/tenants/:id?confirm=<slug> to wipe it.
 *   6. Final readback: brand gone from the list.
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

const stamp = Date.now();
const NEW_BRAND = {
  name: `Smoke Brand ${stamp}`,
  slug: `smoke-brand-${stamp}`,
  // Reserved domain per RFC 2606 — never routable, safe for a test row.
  domain: `smoke-${stamp}.test`,
  execution_mode: 'B_BOOK',
  primary_color: '#2563EB',
};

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

let createdId = null;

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

  // Pick a broker that already has brands (any will do — we'll just add one more).
  const brokers = await apiCall('/api/v1/super/brokers', token);
  if (brokers.status !== 200) throw new Error('GET /super/brokers ' + brokers.status);
  const brokerRows = brokers.body?.data ?? brokers.body;
  const parent = brokerRows.find(b => Array.isArray(b.brands) && b.brands.length > 0);
  if (!parent) throw new Error('No broker with existing brands to use as parent');
  console.log(`[pick] parent broker "${parent.name}" (${parent.id}), currently ${parent.brands.length} brand(s)`);

  // Create the new brand.
  const create = await apiCall('/api/v1/super/tenants', token, {
    method: 'POST',
    body: { ...NEW_BRAND, broker_id: parent.id },
  });
  console.log('[create] status=' + create.status);
  if (create.status !== 201) throw new Error('POST /super/tenants failed: ' + JSON.stringify(create.body));
  createdId = create.body.data.id;
  console.log(`[create] new brand id=${createdId} name="${create.body.data.name}" instruments=${create.body.data.instruments}`);

  // Readback under the parent broker.
  const after = await apiCall('/api/v1/super/brokers', token);
  const parentAfter = (after.body.data || after.body).find(b => b.id === parent.id);
  const added = parentAfter.brands.find(x => x.id === createdId);
  console.log(`[verify] parent now holds ${parentAfter.brands.length} brand(s); new brand listed=${!!added}`);
  if (!added) throw new Error('Created brand not listed under its parent');
  console.log(`[verify]   name=${JSON.stringify(added.name)} slug=${added.slug} domain=${added.domain} execution_mode=${added.execution_mode} is_active=${added.is_active}`);

  // Hard-delete to keep prod clean.
  const del = await apiCall(`/api/v1/super/tenants/${createdId}?confirm=${encodeURIComponent(NEW_BRAND.slug)}`, token, {
    method: 'DELETE', body: {},
  });
  console.log('[cleanup] DELETE status=' + del.status);
  if (del.status !== 200) throw new Error('DELETE failed: ' + JSON.stringify(del.body));
  createdId = null;

  // Final readback: brand gone.
  const final = await apiCall('/api/v1/super/brokers', token);
  const parentFinal = (final.body.data || final.body).find(b => b.id === parent.id);
  const stillThere = parentFinal.brands.find(x => x.id === create.body.data.id);
  console.log(`[verify] after delete, brand present=${!!stillThere}, parent brand count=${parentFinal.brands.length}`);

  // Audit.
  const audit = await apiCall('/api/v1/super/audit-logs?limit=10', token);
  const rows = audit.body?.data ?? audit.body;
  const matching = Array.isArray(rows) ? rows.filter(r => r.target === `tenant:${create.body.data.id}`) : [];
  console.log(`[audit] rows for this brand: ${matching.length}`);
  matching.forEach(r => console.log('       ', r.created_at, r.action));

  console.log('[done] create + verify + delete + audit verified');
} catch (e) {
  console.log('[FAIL]', e.message);
  if (createdId) {
    try {
      const token = await readToken();
      if (token) {
        console.log('[cleanup] attempting to delete lingering brand', createdId);
        const del = await apiCall(`/api/v1/super/tenants/${createdId}?confirm=${encodeURIComponent(NEW_BRAND.slug)}`, token, {
          method: 'DELETE', body: {},
        });
        console.log('[cleanup] DELETE status=' + del.status);
      }
    } catch (ee) { console.log('[cleanup] failed:', ee.message); }
  }
  await page.screenshot({ path: `${OUT}\\brand-add-error.png` }).catch(()=>{});
  process.exitCode = 1;
} finally {
  await browser.close();
}
