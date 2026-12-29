// Shared helpers for the A-to-Z production simulation suite.
//
// Every scenario records a .webm video via Playwright's built-in recorder and
// drops screenshots at each major step. Outputs land in the scratchpad so they
// survive the session without polluting the repo.

import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';

export const CHROMIUM_PATH = String.raw`C:\Users\v2cloud\AppData\Local\ms-playwright\chromium-1208\chrome-win64\chrome.exe`;
export const PROD = 'https://tradexlabel.com';
export const API = 'https://tradexlabel.com/api/v1';

// Superadmin creds come from env. The simulation suite writes directly to the
// prod superadmin API, so credentials must never live in source.
//   SUPER_EMAIL=... SUPER_PASSWORD=... node scripts/simulations/00-create-brands.mjs
export const SUPERADMIN = {
  get email() {
    const v = process.env.SUPER_EMAIL;
    if (!v) throw new Error('SUPER_EMAIL env var is required (simulation suite)');
    return v;
  },
  get password() {
    const v = process.env.SUPER_PASSWORD;
    if (!v) throw new Error('SUPER_PASSWORD env var is required (simulation suite)');
    return v;
  },
};

export const OUTPUT_ROOT = String.raw`C:\Users\v2cloud\AppData\Local\Temp\claude\s\983594605555\scratchpad\simu-videos`;

/**
 * Launch a browser with video recording enabled.
 * Returns { browser, ctx, page, dir } — dir is the folder every artefact lands in.
 */
export async function launch(scenarioName, viewport = { width: 1440, height: 900 }) {
  const dir = resolve(OUTPUT_ROOT, scenarioName);
  mkdirSync(dir, { recursive: true });
  const browser = await chromium.launch({ headless: true, executablePath: CHROMIUM_PATH });
  const ctx = await browser.newContext({
    viewport,
    recordVideo: { dir, size: viewport },
  });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => console.log(`[pageerror] ${e.message}`));
  page.on('console', (m) => {
    if (m.type() === 'error') console.log(`[console.error] ${m.text()}`);
  });
  return { browser, ctx, page, dir };
}

export async function shot(page, dir, name) {
  await page.screenshot({ path: resolve(dir, `${name}.png`), fullPage: true });
}

/** REST helper that uses the session's JWT. */
export async function api(method, path, { token, body, tenantId } = {}) {
  const r = await fetch(`${API}${path}`, {
    method,
    headers: {
      'content-type': 'application/json',
      ...(token ? { authorization: `Bearer ${token}` } : {}),
      ...(tenantId ? { 'x-tenant-id': tenantId } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await r.text();
  let data = null;
  try { data = text ? JSON.parse(text) : null; } catch { data = { raw: text }; }
  return { status: r.status, data, ok: r.ok };
}

/** Log in via /super/login, /admin/login, or /auth/login and return the access token. */
export async function loginApi(route, email, password, tenantId) {
  const body = tenantId ? { email, password, tenant_id: tenantId } : { email, password };
  const r = await api('POST', route, { body });
  if (!r.ok) throw new Error(`login ${route} failed: ${r.status} ${JSON.stringify(r.data)}`);
  return r.data.data?.token || r.data.data?.access_token || r.data.token || r.data.access_token;
}
