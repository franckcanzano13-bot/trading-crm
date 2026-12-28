import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import Fastify, { FastifyInstance } from 'fastify';
import jwt from '@fastify/jwt';
import rateLimit from '@fastify/rate-limit';
import bcrypt from 'bcrypt';
import { prisma } from '../src/shared/database/prisma';

/**
 * Broker team and page permissions (17 Dec 2026). Postgres-only.
 * The admin creates seller / retention accounts, chooses their pages, and
 * the CRM and back-office routes enforce them at once.
 */
describe('Broker team and page permissions', () => {
  let app: FastifyInstance;
  let tenantId: string;
  let brokerId: string;
  let adminId: string;
  let adminToken: string;
  const stamp = Date.now();
  let ip = 0;

  const call = (url: string, opts: { method?: string; token?: string; payload?: unknown } = {}) =>
    app.inject({
      method: (opts.method ?? 'GET') as 'GET',
      url,
      remoteAddress: `10.8.${Math.floor(++ip / 250)}.${ip % 250}`,
      headers: { 'x-tenant-id': tenantId, ...(opts.token ? { authorization: `Bearer ${opts.token}` } : {}) },
      payload: opts.payload as object | undefined,
    });
  const tokenFor = (id: string, role: 'admin' | 'seller' | 'retention') =>
    app.jwt.sign({ sub: id, email: `${id}@x.test`, role, brokerId, tenantId });

  beforeAll(async () => {
    process.env.NODE_ENV = 'test';
    app = Fastify({ logger: false });
    await app.register(jwt, { secret: process.env.JWT_SECRET! });
    await app.register(rateLimit, { max: 1000, timeWindow: '1 minute' });
    await app.register((await import('../src/modules/team/routes')).teamRoutes);
    await app.register((await import('../src/modules/users/routes')).adminClientRoutes);
    await app.register((await import('../src/modules/crm/routes')).crmRoutes);
    const b = await prisma.broker.create({ data: { name: 'Team Broker', slug: `team-broker-${stamp}`, admin_domain: `admin-team-${stamp}.test` } });
    brokerId = b.id;
    const t = await prisma.tenant.create({ data: { name: 'Team', domain: `team-${stamp}.test`, slug: `team-${stamp}`, broker_id: brokerId } });
    tenantId = t.id;
    const a = await prisma.brokerAdmin.create({ data: { broker_id: brokerId, email: `boss-${stamp}@x.test`, name: 'Boss', role: 'admin', password_hash: await bcrypt.hash('boss-password', 4) } });
    adminId = a.id;
    adminToken = tokenFor(adminId, 'admin');
  });

  afterAll(async () => {
    await prisma.auditLog.deleteMany({ where: { tenant_id: tenantId } }).catch(() => {});
    await prisma.brokerAdmin.deleteMany({ where: { broker_id: brokerId } }).catch(() => {});
    await prisma.tenant.delete({ where: { id: tenantId } }).catch(() => {});
    await prisma.broker.delete({ where: { id: brokerId } }).catch(() => {});
    await app.close();
  });

  let sellerId: string;
  let sellerPassword: string;

  it('the admin creates a seller: default pages, temporary password shown once, audited', async () => {
    const res = await call('/api/v1/admin/team', { method: 'POST', token: adminToken, payload: { name: 'Sam Seller', email: `Sam-${stamp}@X.test`, role: 'seller' } });
    expect(res.statusCode).toBe(201);
    const body = res.json().data;
    sellerId = body.id;
    sellerPassword = body.temporary_password;
    expect(body.email).toBe(`sam-${stamp}@x.test`);
    expect(body.permissions).toEqual(['crm.dashboard', 'crm.pipeline', 'crm.leads', 'crm.tasks']);
    expect(sellerPassword).toMatch(/^[A-Za-z0-9]{16}$/);
    expect(body.password_hash).toBeUndefined();
    const stored = await prisma.brokerAdmin.findUnique({ where: { id: sellerId } });
    expect(await bcrypt.compare(sellerPassword, stored!.password_hash)).toBe(true);
    expect(await prisma.auditLog.count({ where: { tenant_id: tenantId, action: 'STAFF_CREATED' } })).toBe(1);
  });

  it('the seller signs in with it and sees only its pages', async () => {
    const login = await call('/api/v1/admin/login', { method: 'POST', payload: { email: `sam-${stamp}@x.test`, password: sellerPassword, tenant_id: tenantId } });
    expect(login.statusCode).toBe(200);
    const token = login.json().data.token;
    const me = await call('/api/v1/admin/me', { token });
    expect(me.json().data).toMatchObject({ role: 'seller', permissions: ['crm.dashboard', 'crm.pipeline', 'crm.leads', 'crm.tasks'] });
    expect((await call('/api/v1/crm/leads', { token })).statusCode).toBe(200);
    expect((await call('/api/v1/crm/reports', { token })).statusCode).toBe(403);
    expect((await call('/api/v1/admin/clients', { token })).statusCode).toBe(403);
    expect((await call('/api/v1/admin/team', { token })).statusCode).toBe(403);
  });

  it('a page granted or removed applies at once, without signing in again', async () => {
    const token = tokenFor(sellerId, 'seller');
    const grant = await call(`/api/v1/admin/team/${sellerId}`, { method: 'PATCH', token: adminToken, payload: { permissions: ['crm.leads', 'crm.reports', 'admin.clients'] } });
    expect(grant.json()).toMatchObject({ data: { id: sellerId } });
    expect((await call('/api/v1/crm/reports', { token })).statusCode).toBe(200);
    expect((await call('/api/v1/admin/clients', { token })).statusCode).toBe(200);
    expect((await call('/api/v1/crm/dashboard', { token })).statusCode).toBe(403);
  });

  it('every page is grantable now (retention desk included); unknown keys are refused', async () => {
    // A key that is not in the catalogue is still refused, nothing is written.
    const bad = await call(`/api/v1/admin/team/${sellerId}`, { method: 'PATCH', token: adminToken, payload: { permissions: ['crm.bogus'] } });
    expect(bad.statusCode).toBe(400);
    const catalogue = await call('/api/v1/admin/team/permissions', { token: adminToken });
    const keys: string[] = catalogue.json().data.permissions.map((p: { key: string }) => p.key);
    expect(keys).toContain('crm.leads');
    // 21 Dec 2026: the retention desk and the pages that used to be admin-only are grantable.
    expect(keys).toEqual(expect.arrayContaining(['crm.retention', 'crm.config', 'admin.billing', 'admin.team', 'admin.permissions']));
  });

  it('granting the retention desk lets a seller reach the outcome-setting trades', async () => {
    // Keep crm.leads (a later test relies on it) and add the retention desk.
    await call(`/api/v1/admin/team/${sellerId}`, { method: 'PATCH', token: adminToken, payload: { permissions: ['crm.leads', 'crm.retention'] } });
    const token = tokenFor(sellerId, 'seller');
    // The permission guard lets the retention request through (400 = reached, invalid body); it is not 403.
    // (The auto-trader programs desk moved to the dealer module — its isolation is covered by dealer-isolation.test.ts.)
    expect((await call('/api/v1/crm/bulk-trade', { method: 'POST', token, payload: {} })).statusCode).not.toBe(403);
  });

  it('deactivating a member locks it out at once; reactivating restores it', async () => {
    const token = tokenFor(sellerId, 'seller');
    await call(`/api/v1/admin/team/${sellerId}`, { method: 'PATCH', token: adminToken, payload: { is_active: false } });
    const r = await call('/api/v1/crm/leads', { token });
    expect(r.statusCode).toBe(401);
    expect(r.json().code).toBe('ACCOUNT_DISABLED');
    await call(`/api/v1/admin/team/${sellerId}`, { method: 'PATCH', token: adminToken, payload: { is_active: true } });
    expect((await call('/api/v1/crm/leads', { token })).statusCode).toBe(200);
  });

  it('reset password: new temporary password, sessions revoked', async () => {
    const before = await prisma.brokerAdmin.findUnique({ where: { id: sellerId } });
    const res = await call(`/api/v1/admin/team/${sellerId}/reset-password`, { method: 'POST', token: adminToken });
    expect(res.statusCode).toBe(200);
    const after = await prisma.brokerAdmin.findUnique({ where: { id: sellerId } });
    expect(await bcrypt.compare(res.json().data.temporary_password, after!.password_hash)).toBe(true);
    expect(after!.token_version).toBe(before!.token_version + 1);
  });

  it('duplicate email and weak password are refused with a clear message', async () => {
    const dup = await call('/api/v1/admin/team', { method: 'POST', token: adminToken, payload: { name: 'Dup', email: `sam-${stamp}@x.test`, role: 'retention' } });
    expect(dup.statusCode).toBe(409);
    const weak = await call('/api/v1/admin/team', { method: 'POST', token: adminToken, payload: { name: 'W', email: `w-${stamp}@x.test`, role: 'retention', password: 'short' } });
    expect(weak.json().error).toMatch(/Password must be at least 8 characters/);
  });

  it('the admin cannot lock itself out, and the last admin stays', async () => {
    const self = await call(`/api/v1/admin/team/${adminId}`, { method: 'PATCH', token: adminToken, payload: { is_active: false } });
    expect(self.json().code).toBe('SELF_LOCKOUT');
    const second = await call('/api/v1/admin/team', { method: 'POST', token: adminToken, payload: { name: 'Second', email: `second-${stamp}@x.test`, role: 'admin', password: 'second-admin-pw' } });
    expect(second.statusCode).toBe(201);
    const secondToken = tokenFor(second.json().data.id, 'admin');
    // The second admin may demote the first, but then not itself.
    expect((await call(`/api/v1/admin/team/${adminId}`, { method: 'PATCH', token: secondToken, payload: { role: 'seller' } })).statusCode).toBe(200);
    const last = await call(`/api/v1/admin/team/${adminId}`, { method: 'PATCH', token: adminToken, payload: { role: 'admin' } });
    expect(last.statusCode).toBe(403); // the demoted admin's own token no longer passes
    const lockout = await call(`/api/v1/admin/team/${second.json().data.id}`, { method: 'PATCH', token: secondToken, payload: { is_active: false } });
    expect(lockout.json().code).toBe('SELF_LOCKOUT');
  });

});
