// Audit perf sur staging.tradexlabel.com — mesure FCP / LCP / TTI / tailles bundle.
import { chromium } from 'playwright';

const URL = 'https://staging.tradexlabel.com';
const browser = await chromium.launch({
  headless: true,
  executablePath: String.raw`C:\Users\v2cloud\AppData\Local\ms-playwright\chromium-1208\chrome-win64\chrome.exe`,
});

async function measure(label, pathname) {
  const ctx = await browser.newContext({
    viewport: { width: 440, height: 956 },
    // Simule 4G lent pour être au cas pire
  });
  const page = await ctx.newPage();
  const requests = [];
  page.on('response', async (r) => {
    const req = r.request();
    const h = r.headers();
    const size = Number(h['content-length'] || 0);
    requests.push({
      url: r.url().slice(0, 100),
      status: r.status(),
      type: req.resourceType(),
      size,
    });
  });

  const t0 = Date.now();
  await page.goto(URL + pathname, { waitUntil: 'load', timeout: 60000 });
  const loadMs = Date.now() - t0;

  // Lire les Web Vitals
  const metrics = await page.evaluate(() => {
    const nav = performance.getEntriesByType('navigation')[0];
    const paint = performance.getEntriesByType('paint');
    const fcp = paint.find((p) => p.name === 'first-contentful-paint')?.startTime || 0;
    const resources = performance.getEntriesByType('resource');
    const byType = {};
    for (const r of resources) {
      const t = r.initiatorType || 'other';
      if (!byType[t]) byType[t] = { count: 0, size: 0, dur: 0 };
      byType[t].count++;
      byType[t].size += (r.transferSize || 0);
      byType[t].dur += r.duration;
    }
    return {
      navStart: nav?.startTime || 0,
      domInteractive: nav?.domInteractive || 0,
      domContentLoaded: nav?.domContentLoadedEventEnd || 0,
      loadEvent: nav?.loadEventEnd || 0,
      fcp: Math.round(fcp),
      transferSize: nav?.transferSize || 0,
      byType,
      resourceCount: resources.length,
    };
  });

  const totalBytes = requests.reduce((s, r) => s + r.size, 0);
  const byType = {};
  for (const r of requests) {
    if (!byType[r.type]) byType[r.type] = { count: 0, size: 0 };
    byType[r.type].count++;
    byType[r.type].size += r.size;
  }

  const topJs = requests
    .filter((r) => r.type === 'script')
    .sort((a, b) => b.size - a.size)
    .slice(0, 8);

  console.log(`\n═══ ${label} (${pathname}) ═══`);
  console.log(`  Navigation total:  ${loadMs} ms`);
  console.log(`  DOM interactive:   ${Math.round(metrics.domInteractive)} ms`);
  console.log(`  DOMContentLoaded:  ${Math.round(metrics.domContentLoaded)} ms`);
  console.log(`  Load event:        ${Math.round(metrics.loadEvent)} ms`);
  console.log(`  First Contentful:  ${metrics.fcp} ms`);
  console.log(`  Resources:         ${metrics.resourceCount}`);
  console.log(`  Transfer total:    ${(totalBytes / 1024).toFixed(0)} KB (headers-only sum)`);
  console.log(`  By type (content-length):`);
  for (const [t, v] of Object.entries(byType).sort((a, b) => b[1].size - a[1].size)) {
    console.log(`    ${t.padEnd(12)}  ${String(v.count).padStart(4)}×  ${(v.size / 1024).toFixed(0).padStart(6)} KB`);
  }
  console.log(`  Top JS chunks:`);
  for (const j of topJs) {
    console.log(`    ${(j.size / 1024).toFixed(0).padStart(6)} KB   ${j.url.slice(-60)}`);
  }
  await ctx.close();
}

try {
  await measure('LOGIN cold',      '/login');
  await measure('LOGIN warm',      '/login');
} catch (e) {
  console.error('ERR', e);
} finally {
  await browser.close();
}
