/**
 * One-off migration: import a broker's existing book from Leverate (LXCRM /
 * Sirix) into TradeXLabel.
 *
 * Scope (confirmed 2026-12-22): clients + balances + KYC only. No open
 * positions, no trade history. Everything comes from an LXCRM CSV export.
 *
 * What it does, per client row:
 *   1. createUser  (tenant-scoped, random unusable password → reset later)
 *   2. createAccount with the opening balance (cents)
 *   3. if balance > 0: a DEPOSIT transaction + a CLIENT_TRUST segregation
 *      ledger row via recordDeposit(), so getPoolBalances().drift_cents stays 0
 *   4. map the LXCRM KYC status → our vocabulary (NONE|PENDING|APPROVED|REJECTED)
 *
 * It is idempotent: a client whose email already exists for the tenant is
 * skipped, so a failed run can be re-run safely.
 *
 * Passwords are NOT migratable (hashed at Leverate). Each migrated client gets
 * a random unusable hash; send them the standard reset flow afterwards
 * (POST /api/v1/auth/password/forgot { email }). The script writes the list of
 * migrated emails to an --out JSON file to drive that.
 *
 * ── Usage ──────────────────────────────────────────────────────────────────
 *   # 1. Offline check — no database, just parse/map/validate and print a plan
 *   tsx src/scripts/migrate-leverate.ts --file export.csv --tenant demo --validate-only
 *
 *   # 2. Dry run — reads the DB to flag already-existing clients, writes nothing
 *   tsx src/scripts/migrate-leverate.ts --file export.csv --tenant demo
 *
 *   # 3. For real
 *   tsx src/scripts/migrate-leverate.ts --file export.csv --tenant demo --commit
 *
 * ── Flags ──────────────────────────────────────────────────────────────────
 *   --file <path>        LXCRM CSV export (required)
 *   --tenant <slug|id>   target broker (required)
 *   --commit             write to the DB (default: dry run, no writes)
 *   --validate-only      parse/map/validate only, never touch the DB
 *   --decimal <.|,>      decimal separator in the balance column (default ".")
 *   --currency <CCY>     fallback account currency when the row has none (default "USD")
 *   --verified           mark every migrated client's email as verified now
 *   --map k=Header,...   override column mapping, e.g. --map email=Email,balance=FTD
 *   --out <path>         JSON list of migrated clients (default: <file>.migrated.json)
 */
import 'dotenv/config';
import { readFileSync, writeFileSync } from 'fs';
import { randomBytes } from 'crypto';
import bcrypt from 'bcrypt';
import { BCRYPT_SALT_ROUNDS } from '@tradexlabel/shared';
import { prisma } from '../shared/database/prisma';
import { TenantQuery } from '../shared/database/tenant-queries';
import { recordDeposit, getPoolBalances } from '../shared/segregation';

// ── CLI parsing ──────────────────────────────────────────────────────────────
function parseArgs(argv: string[]) {
  const out: Record<string, string | boolean> = {};
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (!a.startsWith('--')) continue;
    const key = a.slice(2);
    const next = argv[i + 1];
    if (next === undefined || next.startsWith('--')) {
      out[key] = true;
    } else {
      out[key] = next;
      i++;
    }
  }
  return out;
}

// ── Minimal RFC-4180 CSV parser (quotes, embedded commas/newlines, "" escape) ──
function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let inQuotes = false;
  // strip UTF-8 BOM that Excel/LXCRM exports often prepend
  if (text.charCodeAt(0) === 0xfeff) text = text.slice(1);
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (inQuotes) {
      if (c === '"') {
        if (text[i + 1] === '"') { field += '"'; i++; } else { inQuotes = false; }
      } else {
        field += c;
      }
    } else if (c === '"') {
      inQuotes = true;
    } else if (c === ',') {
      row.push(field); field = '';
    } else if (c === '\n') {
      row.push(field); field = '';
      rows.push(row); row = [];
    } else if (c === '\r') {
      // swallow; \n handles the row break
    } else {
      field += c;
    }
  }
  // last field / row (no trailing newline)
  if (field.length > 0 || row.length > 0) { row.push(field); rows.push(row); }
  // drop fully-empty trailing rows
  return rows.filter((r) => r.some((v) => v.trim() !== ''));
}

const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, '');

// LXCRM-ish header candidates → our logical field. First match wins.
const COLUMN_CANDIDATES: Record<string, string[]> = {
  email: ['email', 'emailaddress', 'mail', 'clientemail'],
  firstName: ['firstname', 'fname', 'givenname', 'first'],
  lastName: ['lastname', 'lname', 'surname', 'familyname', 'last'],
  fullName: ['name', 'fullname', 'clientname', 'displayname'],
  phone: ['phone', 'phonenumber', 'mobile', 'mobilephone', 'telephone', 'tel', 'msisdn'],
  country: ['country', 'countrycode', 'countryname', 'countryiso'],
  kyc: ['kycstatus', 'kyc', 'kyclevel', 'kycstate', 'verificationstatus', 'verification', 'compliancestatus'],
  balance: ['balance', 'accountbalance', 'cashbalance', 'walletbalance', 'availablebalance', 'equity'],
  currency: ['currency', 'accountcurrency', 'ccy', 'curr'],
};

function resolveColumns(headers: string[], overrides: Record<string, string>) {
  const normed = headers.map(norm);
  const map: Record<string, number> = {};
  for (const [field, candidates] of Object.entries(COLUMN_CANDIDATES)) {
    if (overrides[field]) {
      const idx = normed.indexOf(norm(overrides[field]));
      if (idx === -1) throw new Error(`--map ${field}=${overrides[field]}: no such column in the CSV header`);
      map[field] = idx;
      continue;
    }
    for (const cand of candidates) {
      const idx = normed.indexOf(cand);
      if (idx !== -1) { map[field] = idx; break; }
    }
  }
  return map;
}

// ── Value normalization ──────────────────────────────────────────────────────
function mapKyc(raw: string): 'NONE' | 'PENDING' | 'APPROVED' | 'REJECTED' {
  const v = norm(raw);
  if (!v) return 'NONE';
  if (/(approved|verified|complete|completed|full|done|accepted|level3|passed)/.test(v)) return 'APPROVED';
  if (/(rejected|declined|failed|denied|refused)/.test(v)) return 'REJECTED';
  if (/(pending|inprogress|inreview|review|submitted|sent|processing|partial|awaiting|level1|level2)/.test(v)) return 'PENDING';
  return 'NONE';
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** "1 234,56" / "$1,234.56" / "1234.5" → cents (BigInt). null on unparseable. */
function parseBalanceCents(raw: string, decimal: string): bigint | null {
  let s = (raw || '').trim();
  if (!s) return 0n;
  s = s.replace(/[^\d.,-]/g, ''); // drop currency symbols, spaces, NBSP
  if (!s || s === '-') return 0n;
  if (decimal === ',') {
    s = s.replace(/\./g, '').replace(',', '.'); // European: . thousands, , decimal
  } else {
    s = s.replace(/,/g, ''); // US: , thousands
  }
  const n = Number(s);
  if (!Number.isFinite(n)) return null;
  return BigInt(Math.round(n * 100));
}

interface PlannedClient {
  rowNum: number;
  email: string;
  name: string;
  phone: string;
  country: string;
  kyc: 'NONE' | 'PENDING' | 'APPROVED' | 'REJECTED';
  currency: string;
  balanceCents: bigint;
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const file = args.file as string;
  const tenantRef = args.tenant as string;
  const commit = args.commit === true;
  const validateOnly = args['validate-only'] === true;
  const decimal = (args.decimal as string) === ',' ? ',' : '.';
  const fallbackCurrency = ((args.currency as string) || 'USD').toUpperCase();
  const markVerified = args.verified === true;
  const outPath = (args.out as string) || (file ? `${file}.migrated.json` : '');

  if (!file || !tenantRef) {
    console.error('Usage: tsx src/scripts/migrate-leverate.ts --file <csv> --tenant <slug|id> [--commit] [--validate-only]');
    process.exit(2);
  }

  const overrides: Record<string, string> = {};
  if (typeof args.map === 'string') {
    for (const pair of args.map.split(',')) {
      const [k, ...rest] = pair.split('=');
      if (k && rest.length) overrides[k.trim()] = rest.join('=').trim();
    }
  }

  // ── Parse CSV ──
  const text = readFileSync(file, 'utf8');
  const rows = parseCsv(text);
  if (rows.length < 2) { console.error('CSV has no data rows.'); process.exit(1); }
  const headers = rows[0];
  const cols = resolveColumns(headers, overrides);

  if (cols.email === undefined) {
    console.error(`Could not find an email column. Headers seen: ${headers.join(', ')}`);
    console.error('Override it with e.g. --map email=YourEmailHeader');
    process.exit(1);
  }
  if (cols.balance === undefined) {
    console.warn('No balance column detected — every client will be imported with a 0 balance. Override with --map balance=YourHeader if that is wrong.');
  }

  console.log('Column mapping:');
  for (const field of Object.keys(COLUMN_CANDIDATES)) {
    console.log(`  ${field.padEnd(10)} -> ${cols[field] !== undefined ? headers[cols[field]] : '(none)'}`);
  }
  console.log('');

  // ── Build the plan ──
  const planned: PlannedClient[] = [];
  const errors: string[] = [];
  const seenEmails = new Set<string>();
  const cell = (r: string[], idx?: number) => (idx === undefined ? '' : (r[idx] ?? '').trim());

  for (let i = 1; i < rows.length; i++) {
    const r = rows[i];
    const rowNum = i + 1; // 1-based incl. header, matches a spreadsheet
    const email = cell(r, cols.email).toLowerCase();
    if (!email) { errors.push(`row ${rowNum}: missing email — skipped`); continue; }
    if (!EMAIL_RE.test(email)) { errors.push(`row ${rowNum}: invalid email "${email}" — skipped`); continue; }
    if (seenEmails.has(email)) { errors.push(`row ${rowNum}: duplicate email "${email}" within the file — skipped`); continue; }
    seenEmails.add(email);

    const name =
      cell(r, cols.fullName) ||
      [cell(r, cols.firstName), cell(r, cols.lastName)].filter(Boolean).join(' ').trim() ||
      email.split('@')[0];

    const balanceCents = cols.balance !== undefined ? parseBalanceCents(cell(r, cols.balance), decimal) : 0n;
    if (balanceCents === null) { errors.push(`row ${rowNum} (${email}): unparseable balance "${cell(r, cols.balance)}" — skipped`); continue; }
    if (balanceCents < 0n) { errors.push(`row ${rowNum} (${email}): negative balance "${cell(r, cols.balance)}" (margin debt?) — needs manual handling, skipped`); continue; }

    planned.push({
      rowNum,
      email,
      name,
      phone: cell(r, cols.phone),
      country: cell(r, cols.country).toUpperCase().slice(0, 2),
      kyc: mapKyc(cell(r, cols.kyc)),
      currency: (cell(r, cols.currency) || fallbackCurrency).toUpperCase().slice(0, 3),
      balanceCents,
    });
  }

  const totalCents = planned.reduce((s, p) => s + p.balanceCents, 0n);
  const kycCounts = planned.reduce<Record<string, number>>((acc, p) => { acc[p.kyc] = (acc[p.kyc] || 0) + 1; return acc; }, {});

  console.log('── Parse / validate ───────────────────────────────────────────');
  console.log(`  data rows:          ${rows.length - 1}`);
  console.log(`  valid clients:      ${planned.length}`);
  console.log(`  row errors:         ${errors.length}`);
  console.log(`  total balance:      ${(Number(totalCents) / 100).toLocaleString('en-US', { minimumFractionDigits: 2 })} (sum of all currencies, raw)`);
  console.log(`  KYC breakdown:      ${Object.entries(kycCounts).map(([k, n]) => `${k}=${n}`).join('  ') || '(none)'}`);
  if (errors.length) {
    console.log('\n  First errors:');
    for (const e of errors.slice(0, 25)) console.log(`    - ${e}`);
    if (errors.length > 25) console.log(`    ... and ${errors.length - 25} more`);
  }
  console.log('');

  if (validateOnly) {
    console.log('--validate-only: no database touched. Review the mapping + errors above, then re-run without it for a dry run.');
    return;
  }

  // ── Resolve tenant ──
  const tenant =
    (await prisma.tenant.findUnique({ where: { slug: tenantRef } })) ||
    (await prisma.tenant.findUnique({ where: { id: tenantRef } }));
  if (!tenant) { console.error(`Tenant "${tenantRef}" not found (by slug or id).`); process.exit(1); }
  console.log(`Target tenant: ${tenant.name} (slug=${tenant.slug}, id=${tenant.id}, execution_mode=${tenant.execution_mode})\n`);

  const tq = new TenantQuery(tenant.id);

  // ── Existence check ──
  let toCreate: PlannedClient[] = [];
  let alreadyExist = 0;
  for (const p of planned) {
    const existing = await tq.findUserByEmail(p.email);
    if (existing) { alreadyExist++; } else { toCreate.push(p); }
  }

  console.log('── Against the database ───────────────────────────────────────');
  console.log(`  already exist (skip): ${alreadyExist}`);
  console.log(`  to create:            ${toCreate.length}`);
  console.log('');

  if (!commit) {
    console.log('DRY RUN — nothing was written. Re-run with --commit to apply.');
    await prisma.$disconnect();
    return;
  }

  // ── Commit: one transaction per client (resumable, isolates bad rows) ──
  const verifiedAt = markVerified ? new Date() : null;
  const migrated: { email: string; name: string; user_id: string; account_id: string; balance_cents: string; kyc: string }[] = [];
  let created = 0;
  let failed = 0;

  for (const p of toCreate) {
    try {
      const randomPw = await bcrypt.hash(randomBytes(24).toString('base64url'), BCRYPT_SALT_ROUNDS);
      const result = await prisma.$transaction(async (tx) => {
        const txq = tq.withTx(tx);
        const user = await txq.createUser({
          email: p.email,
          password_hash: randomPw,
          name: p.name,
          phone: p.phone,
          country: p.country,
          status: 'ACTIVE',
          kyc_status: p.kyc,
          email_verified_at: verifiedAt,
        });
        const account = await txq.createAccount(user.id, { currency: p.currency, balance: p.balanceCents });
        if (p.balanceCents > 0n) {
          const transaction = await txq.createTransaction({
            account_id: account.id,
            type: 'DEPOSIT',
            amount: p.balanceCents,
            description: 'Opening balance migrated from Leverate (LXCRM)',
          });
          await recordDeposit(tx, {
            tenantId: tenant.id,
            accountId: account.id,
            amountCents: p.balanceCents,
            reference: `transaction:${transaction.id}`,
            description: 'Leverate migration opening balance',
          });
        }
        return { user, account };
      });
      created++;
      migrated.push({
        email: p.email,
        name: p.name,
        user_id: result.user.id,
        account_id: result.account.id,
        balance_cents: p.balanceCents.toString(),
        kyc: p.kyc,
      });
    } catch (err) {
      failed++;
      console.error(`  FAILED row ${p.rowNum} (${p.email}): ${err instanceof Error ? err.message : String(err)}`);
    }
  }

  // ── Segregation sanity check ──
  const pools = await getPoolBalances(tenant.id);
  console.log('\n── Result ─────────────────────────────────────────────────────');
  console.log(`  created:            ${created}`);
  console.log(`  failed:             ${failed}`);
  console.log(`  segregation drift:  ${pools.drift_cents.toString()} cents  ${pools.drift_cents === 0n ? '✓ (must be 0)' : '✗ INVESTIGATE'}`);

  if (outPath && migrated.length) {
    writeFileSync(outPath, JSON.stringify(migrated, null, 2), 'utf8');
    console.log(`\n  Migrated client list written to: ${outPath}`);
    console.log('  Next: trigger a password reset per client — POST /api/v1/auth/password/forgot { email }');
  }

  await prisma.$disconnect();
}

main().catch(async (err) => {
  console.error(err);
  try { await prisma.$disconnect(); } catch { /* ignore */ }
  process.exit(1);
});
