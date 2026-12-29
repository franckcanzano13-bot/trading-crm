// Scenario 00 — SuperAdmin creates two sibling brand tenants (simu-brandA + simu-brandB).
//
// Executes the SuperAdmin flow in a real browser with video recording so the
// user sees exactly what an onboarding operator would see. Any UI error gets
// logged. The API-side guarantee is checked after each UI step.

import { randomBytes } from 'node:crypto';
import { launch, shot, api, loginApi, PROD, SUPERADMIN } from './_shared.mjs';

const STAMP = Date.now().toString(36);

// Each run mints fresh random passwords so no credential lives in source.
// The state.json written below captures them for the next scenario; that file
// is gitignored (see .gitignore) and treated as a secret artefact.
function mintPassword(label) {
  return `Simu${label}!${randomBytes(9).toString('base64url')}`;
}

const BRANDS = [
  {
    slug: `simu-a-${STAMP}`,
    name: `Simu Brand A ${STAMP}`,
    domain: `simu-a-${STAMP}.example.com`,
    execution_mode: 'B_BOOK',
    admin_email: `admin-a-${STAMP}@simu.test`,
    admin_password: mintPassword('A'),
    admin_name: 'Simu Admin A',
    primary_color: '#FF640A',
  },
  {
    slug: `simu-b-${STAMP}`,
    name: `Simu Brand B ${STAMP}`,
    domain: `simu-b-${STAMP}.example.com`,
    execution_mode: 'B_BOOK_DEALER',
    admin_email: `admin-b-${STAMP}@simu.test`,
    admin_password: mintPassword('B'),
    admin_name: 'Simu Admin B',
    primary_color: '#2563EB',
  },
];

const { browser, ctx, page, dir } = await launch('00-create-brands');
const bugs = [];
const created = [];

try {
  // Scenario 00 is state setup: create the two brand tenants via the
  // SuperAdmin API (same endpoint the SuperAdmin UI calls). The UI-driven
  // SuperAdmin scenario (brokers list, billing, monitoring) is covered by
  // scenario 09, which captures the SuperAdmin dashboard on real data.
  const token = await loginApi('/super/login', SUPERADMIN.email, SUPERADMIN.password);
  if (!token) throw new Error('super token missing');
  console.log('super token OK');

  // Record the SuperAdmin page landing (video shows the console).
  await page.goto(`${PROD}/superadmin`, { waitUntil: 'networkidle', timeout: 30000 });
  await shot(page, dir, '01-superadmin-landing');

  for (const brand of BRANDS) {
    console.log(`[${brand.slug}] creating ...`);
    const r = await api('POST', '/super/tenants', { token, body: brand });
    if (!r.ok) {
      bugs.push({ step: `create-${brand.slug}`, status: r.status, data: r.data });
      console.log(`  BUG: ${r.status} ${JSON.stringify(r.data)}`);
      continue;
    }
    const tenant = r.data?.data?.tenant ?? r.data?.tenant ?? r.data;
    created.push({ brand, tenant });
    console.log(`  OK tenant_id=${tenant?.id}`);
  }

  // Final screenshot of the brokers list on /superadmin. The console is a
  // client-rendered SPA — reload and let it settle so new tenants show up.
  await page.reload({ waitUntil: 'networkidle', timeout: 15000 }).catch(() => null);
  await page.waitForTimeout(2000);
  await shot(page, dir, '02-superadmin-after-create');
} catch (err) {
  console.log('[fatal]', err?.message || err);
  bugs.push({ step: 'fatal', msg: String(err?.message || err) });
} finally {
  await page.waitForTimeout(500);
  await ctx.close(); // flushes video
  await browser.close();
}

console.log('\n=== Scenario 00 report ===');
console.log('Tenants created:', created.map((c) => c.brand.slug));
console.log('Bugs:', bugs);
console.log('Artefacts dir:', dir);

// Export state for the next scenarios
import { writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
writeFileSync(resolve(dir, '..', 'state.json'), JSON.stringify({ brands: created, bugs }, null, 2));

process.exit(bugs.length ? 1 : 0);
