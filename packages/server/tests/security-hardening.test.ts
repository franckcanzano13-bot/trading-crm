import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import Fastify, { FastifyInstance } from 'fastify';
import jwt from '@fastify/jwt';
import rateLimit from '@fastify/rate-limit';
import bcrypt from 'bcrypt';
import { authenticator } from 'otplib';
import { prisma } from '../src/shared/database/prisma';

/**
 * Security hardening (16 Dec 2026). Postgres-only.
 * 1. Seller / retention no longer pass broker-admin routes (money, config).
 *    Since 17 Dec 2026 they need a page permission granted by the admin
 *    (shared/permissions.ts), checked against their account in the database.
 * 2. Refresh tokens: own secret, not usable as access tokens, revocable.
 * 3. Superadmin TOTP 2FA at login.
 * 4. CRM conversion no longer gives every client 'Welcome123!'.
 */
describe('Security hardening — 16 Dec 2026', () => {
  let app: FastifyInstance;
  let tenantId: string;
  let brokerId: string;
  let userId: string;
  let accountId: string;
  let superId: string;
  let ip = 0;
  const stamp = Date.now();
  const traderEmail = `sec-${stamp}@x.test`;
  const superEmail = `root-${stamp}@x.test`;
  const pass = 'correct horse battery';

  // A fresh source IP per call keeps the 5-per-15-min login limiter out of the way.
  const call = (url: string, opts: { method?: string; token?: string; payload?: unknown; tenant?: boolean } = {}) =>
    app.inject({
      method: (opts.method ?? 'GET') as 'GET',
      url,
      remoteAddress: `10.9.${Math.floor(++ip / 250)}.${ip % 250}`,
      headers: {
        ...(opts.tenant === false ? {} : { 'x-tenant-id': tenantId }),
        ...(opts.token ? { authorization: `Bearer ${opts.token}` } : {}),
      },
      payload: opts.payload as object | undefined,
    });

  // Seller and retention are real accounts with the default CRM pages.
  const staffIds: Record<string, string> = {};
  const staffToken = (role: 'admin' | 'seller' | 'retention') =>
    app.jwt.sign({ sub: staffIds[role] ?? `${role}-${stamp}`, email: `${role}@x.test`, role, brokerId, tenantId });

  beforeAll(async () => {
    process.env.NODE_ENV = 'test';
    app = Fastify({ logger: false });
    await app.register(jwt, { secret: process.env.JWT_SECRET! });
    await app.register(rateLimit, { max: 1000, timeWindow: '1 minute' });
    await app.register((await import('../src/modules/auth/routes')).authRoutes);
    await app.register((await import('../src/modules/users/routes')).adminClientRoutes);
    await app.register((await import('../src/modules/totp/routes')).totpRoutes);
    await app.register((await import('../src/modules/accounts/withdrawals')).withdrawalRoutes);
    await app.register((await import('../src/modules/crm/routes')).crmRoutes);
    await app.register((await import('../src/modules/dealer/routes')).dealerRoutes);
    await app.register((await import('../src/modules/tenants/routes')).tenantRoutes);

    const b = await prisma.broker.create({ data: { name: 'Sec Broker', slug: `sec-broker-${stamp}`, admin_domain: `admin-sec-${stamp}.test` } });
    brokerId = b.id;
    const t = await prisma.tenant.create({ data: { name: 'Sec', domain: `sec-${stamp}.test`, slug: `sec-${stamp}`, broker_id: brokerId, execution_mode: 'B_BOOK' } });
    tenantId = t.id;
    const { DEFAULT_PERMISSIONS } = await import('../src/shared/permissions');
    for (const role of ['seller', 'retention'] as const) {
      const st = await prisma.brokerAdmin.create({ data: { broker_id: brokerId, email: `${role}-${stamp}@x.test`, name: role, role, password_hash: 'x', permissions: DEFAULT_PERMISSIONS[role] } });
      staffIds[role] = st.id;
    }
    const u = await prisma.user.create({ data: { tenant_id: tenantId, email: traderEmail, name: 'Trader', password_hash: await bcrypt.hash(pass, 4), email_verified_at: new Date() } });
    userId = u.id;
    const a = await prisma.account.create({ data: { tenant_id: tenantId, user_id: userId, balance: 100_000n, equity: 100_000n } });
    accountId = a.id;
    const s = await prisma.superAdmin.create({ data: { email: superEmail, name: 'Root', password_hash: await bcrypt.hash(pass, 4) } });
    superId = s.id;
  });

  afterAll(async () => {
    for (const m of ['withdrawalRequest', 'clientFundsLedger', 'transaction', 'auditLog', 'emailLog', 'account', 'user', 'lead'] as const) {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      await (prisma[m] as any).deleteMany({ where: { tenant_id: tenantId } }).catch(() => {});
    }
    await prisma.brokerAdmin.deleteMany({ where: { broker_id: brokerId } }).catch(() => {});
    await prisma.auditLog.deleteMany({ where: { actor_id: superId } }).catch(() => {});
    await prisma.superAdmin.delete({ where: { id: superId } }).catch(() => {});
    await prisma.tenant.delete({ where: { id: tenantId } }).catch(() => {});
    await prisma.broker.delete({ where: { id: brokerId } }).catch(() => {});
    await app.close();
  });

  describe('1. staff roles', () => {
    it('seller and retention are refused on money and configuration routes', async () => {
      for (const role of ['seller', 'retention'] as const) {
        const token = staffToken(role);
        const checks = [
          call('/api/v1/admin/withdrawals/x/approve', { method: 'POST', token }),
          call(`/api/v1/admin/accounts/${accountId}/deposit`, { method: 'POST', token, payload: { amount: 100 } }),
          call('/api/v1/admin/instruments/x', { method: 'PATCH', token, payload: { spread_markup: 1 } }),
          call(`/api/v1/admin/clients/${userId}`, { method: 'PATCH', token, payload: { kyc_status: 'APPROVED' } }),
          call('/api/v1/admin/clients', { token }),
          call('/api/v1/crm/commissions/x', { method: 'PATCH', token, payload: { status: 'PAID' } }),
        ];
        const results = await Promise.all(checks);
        for (const r of results) expect(r.statusCode).toBe(403);
        // Back-office pages: not granted. Affiliate payouts: never grantable.
        expect(results.slice(0, -1).every((r) => r.json().code === 'PERMISSION_REQUIRED')).toBe(true);
        expect(results[results.length - 1].json().code).toBe('BROKER_ADMIN_REQUIRED');
      }
      // Nothing was credited.
      const acct = await prisma.account.findUnique({ where: { id: accountId } });
      expect(acct!.balance).toBe(100_000n);
    });

    it('staff keep what their job needs: instrument list and their CRM pages', async () => {
      for (const role of ['seller', 'retention'] as const) {
        expect((await call('/api/v1/admin/instruments', { token: staffToken(role) })).statusCode).toBe(200);
        expect((await call('/api/v1/crm/leads', { token: staffToken(role) })).statusCode).toBe(200);
      }
    });

    it('outcome-setting trades (bulk trades, desk) are off by default but grantable', async () => {
      // Off by default: default seller / retention cannot reach them.
      // (The auto-trader programs desk moved to the dealer module — its isolation
      // is covered by dealer-isolation.test.ts; this tenant is B_BOOK, not dealer.)
      for (const role of ['seller', 'retention'] as const) {
        const token = staffToken(role);
        for (const r of await Promise.all([
          call('/api/v1/crm/bulk-trade', { method: 'POST', token, payload: {} }),
          call('/api/v1/dealer/create-trade', { method: 'POST', token, payload: {} }),
        ])) {
          expect(r.statusCode).toBe(403);
        }
      }
      // 21 Dec 2026: granting the retention desk (crm.retention) opens the CRM
      // routes for it. (Dealer routes also need the tenant in dealer mode.)
      const { DEFAULT_PERMISSIONS } = await import('../src/shared/permissions');
      await prisma.brokerAdmin.update({ where: { id: staffIds.seller }, data: { permissions: { set: ['crm.retention'] } } });
      try {
        const token = staffToken('seller');
        expect((await call('/api/v1/crm/bulk-trade', { method: 'POST', token, payload: {} })).statusCode).not.toBe(403);
      } finally {
        await prisma.brokerAdmin.update({ where: { id: staffIds.seller }, data: { permissions: { set: DEFAULT_PERMISSIONS.seller } } });
      }
    });

    it('the broker admin still passes', async () => {
      expect((await call('/api/v1/admin/clients', { token: staffToken('admin') })).statusCode).toBe(200);
    });

    it('a staff token cannot use trader routes', async () => {
      const r = await call('/api/v1/withdrawals', { token: staffToken('admin') });
      expect(r.statusCode).toBe(403);
      expect(r.json().code).toBe('TRADER_REQUIRED');
    });
  });

  describe('2. access and refresh tokens', () => {
    let token: string;
    let refreshToken: string;

    it('login returns a pair; the refresh token is not an access token', async () => {
      const r = await call('/api/v1/auth/login', { method: 'POST', payload: { email: traderEmail, password: pass } });
      expect(r.statusCode).toBe(200);
      ({ token, refreshToken } = r.json().data);
      expect((await call('/api/v1/withdrawals', { token })).statusCode).toBe(200);
      expect((await call('/api/v1/withdrawals', { token: refreshToken })).statusCode).toBe(401);
    });

    it('an access token cannot be refreshed', async () => {
      const r = await call('/api/v1/auth/refresh', { method: 'POST', token });
      expect(r.statusCode).toBe(401);
    });

    it('a refresh token is exchanged, as Bearer (existing web client) or in the body', async () => {
      const viaHeader = await call('/api/v1/auth/refresh', { method: 'POST', token: refreshToken });
      expect(viaHeader.statusCode).toBe(200);
      expect((await call('/api/v1/withdrawals', { token: viaHeader.json().data.token })).statusCode).toBe(200);
      const viaBody = await call('/api/v1/auth/refresh', { method: 'POST', payload: { refreshToken: viaHeader.json().data.refreshToken } });
      expect(viaBody.statusCode).toBe(200);
    });

    it('logout-everywhere revokes every refresh token', async () => {
      const r = await call('/api/v1/auth/logout-everywhere', { method: 'POST', token });
      expect(r.statusCode).toBe(200);
      expect((await call('/api/v1/auth/refresh', { method: 'POST', token: refreshToken })).statusCode).toBe(401);
      const audit = await prisma.auditLog.findFirst({ where: { tenant_id: tenantId, action: 'SESSIONS_REVOKED' } });
      expect(audit).not.toBeNull();
    });

    it('a blocked client cannot refresh, and blocking revokes their sessions', async () => {
      const login = await call('/api/v1/auth/login', { method: 'POST', payload: { email: traderEmail, password: pass } });
      const fresh = login.json().data.refreshToken;
      const block = await call(`/api/v1/admin/clients/${userId}`, { method: 'PATCH', token: staffToken('admin'), payload: { status: 'BLOCKED' } });
      expect(block.statusCode).toBe(200);
      expect((await call('/api/v1/auth/refresh', { method: 'POST', token: fresh })).statusCode).toBe(401);
      await prisma.user.update({ where: { id: userId }, data: { status: 'ACTIVE' } });
    });
  });

  describe('3. superadmin 2FA', () => {
    let superToken: string;
    let secret: string;
    let backupCodes: string[];
    const login = (payload: Record<string, string>) => call('/api/v1/super/login', { method: 'POST', tenant: false, payload: { email: superEmail, password: pass, ...payload } });

    it('without TOTP the login refuses a full token and returns an enrollment-scoped one', async () => {
      const r = await login({});
      expect(r.statusCode).toBe(200);
      const d = r.json().data;
      expect(d.requires_totp_enrollment).toBe(true);
      expect(d.enrollment_token).toBeTruthy();
      expect(d.token).toBeUndefined();
      superToken = d.enrollment_token;
    });

    it('the enrollment token cannot reach any non-2FA endpoint', async () => {
      // 28/12/2026: scope='totp_enroll' is only trusted by /super/2fa/*.
      // Every other superadmin guard must answer TOTP_ENROLLMENT_REQUIRED.
      const r = await call('/api/v1/super/tenants', { token: superToken, tenant: false });
      expect(r.statusCode).toBe(403);
      expect(r.json().code).toBe('TOTP_ENROLLMENT_REQUIRED');
    });

    it('enrols through /api/v1/super/2fa (setup → verify), backup codes shown once', async () => {
      const setup = await call('/api/v1/super/2fa/setup', { method: 'POST', token: superToken, tenant: false, payload: {} });
      expect(setup.statusCode).toBe(200);
      secret = setup.json().data.secret;
      expect((await call('/api/v1/super/2fa/verify', { method: 'POST', token: superToken, tenant: false, payload: { code: '000000' } })).statusCode).toBe(401);
      const verify = await call('/api/v1/super/2fa/verify', { method: 'POST', token: superToken, tenant: false, payload: { code: authenticator.generate(secret) } });
      expect(verify.statusCode).toBe(200);
      backupCodes = verify.json().data.backup_codes;
      expect(backupCodes).toHaveLength(8);
      const status = await call('/api/v1/super/2fa/status', { token: superToken, tenant: false });
      expect(status.json().data.enabled).toBe(true);
      const row = await prisma.superAdmin.findUnique({ where: { id: superId } });
      expect(row!.totp_secret).not.toBe(secret); // stored encrypted
    });

    it('login now asks for a code, refuses a wrong one, accepts TOTP', async () => {
      const step1 = await login({});
      expect(step1.statusCode).toBe(200);
      expect(step1.json().data).toEqual({ requires_2fa: true });
      const wrong = await login({ code: '123456' });
      expect(wrong.statusCode).toBe(401);
      expect(wrong.json().code).toBe('INVALID_2FA_CODE');
      const ok = await login({ code: authenticator.generate(secret) });
      expect(ok.statusCode).toBe(200);
      expect(ok.json().data.token).toBeTruthy();
      superToken = ok.json().data.token; // full-scope token for later checks
    });

    it('a backup code works exactly once', async () => {
      expect((await login({ code: backupCodes[0] })).statusCode).toBe(200);
      expect((await login({ code: backupCodes[0] })).statusCode).toBe(401);
    });

    it('superadmin and broker-staff 2FA endpoints stay separate', async () => {
      expect((await call('/api/v1/admin/2fa/status', { token: superToken, tenant: false })).statusCode).toBe(403);
      expect((await call('/api/v1/super/2fa/status', { token: staffToken('admin') })).statusCode).toBe(403);
    });
  });

  describe('4. CRM conversion password', () => {
    const newLead = () => prisma.lead.create({ data: { tenant_id: tenantId, email: `lead-${Date.now()}-${Math.random()}@x.test`, first_name: 'Ada', last_name: 'L' } });

    it('without a password: random temporary password returned once, never Welcome123!', async () => {
      const lead = await newLead();
      const r = await call(`/api/v1/crm/leads/${lead.id}/convert`, { method: 'POST', token: staffToken('seller'), payload: {} });
      expect(r.statusCode).toBe(200);
      const temp = r.json().data.temporary_password as string;
      expect(temp).toMatch(/^[A-Za-z2-9]{16}$/);
      const user = await prisma.user.findFirst({ where: { tenant_id: tenantId, email: lead.email } });
      expect(await bcrypt.compare(temp, user!.password_hash)).toBe(true);
      expect(await bcrypt.compare('Welcome123!', user!.password_hash)).toBe(false);
    });

    it('a staff-chosen password must be at least 8 characters, and is not echoed back', async () => {
      const lead = await newLead();
      const weak = await call(`/api/v1/crm/leads/${lead.id}/convert`, { method: 'POST', token: staffToken('seller'), payload: { password: 'short' } });
      expect(weak.statusCode).toBe(400);
      expect(weak.json().code).toBe('WEAK_PASSWORD');
      const ok = await call(`/api/v1/crm/leads/${lead.id}/convert`, { method: 'POST', token: staffToken('seller'), payload: { password: 'long enough pw' } });
      expect(ok.statusCode).toBe(200);
      expect(ok.json().data.temporary_password).toBeUndefined();
    });
  });
});
