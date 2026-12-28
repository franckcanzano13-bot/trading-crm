import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import Fastify, { FastifyInstance } from 'fastify';
import jwt from '@fastify/jwt';
import { ALL_INSTRUMENTS } from '@tradexlabel/shared';
import { prisma } from '../src/shared/database/prisma';

/**
 * Phase 2.1 — Self-serve tenant creation is one atomic unit: tenant,
 * broker config, instruments and (optionally) the plan subscription either
 * all exist or none do. Admin creation moved to POST /super/brokers
 * (broker admin plane, 28/12/2026), so this test attaches each brand to a
 * pre-created parent broker. Postgres-only.
 */
describe('Phase 2.1 — atomic tenant creation', () => {
  let app: FastifyInstance;
  let superToken: string;
  let planId: string;
  let brokerId: string;
  const stamp = Date.now();
  const created: string[] = [];

  beforeAll(async () => {
    process.env.NODE_ENV = 'test';
    app = Fastify({ logger: false });
    await app.register(jwt, { secret: 'test-tenant-create' });
    await app.register((await import('../src/modules/tenants/routes')).tenantRoutes);
    superToken = app.jwt.sign({ sub: 'super-tc', email: 'root@tc.test', role: 'superadmin' });
    const plan = await prisma.plan.create({ data: { name: `Onboard-${stamp}`, price_cents: 9900, max_users: 50, max_instruments: 30 } });
    planId = plan.id;
    const broker = await prisma.broker.create({ data: { name: 'Acme Parent', slug: `acme-broker-${stamp}`, admin_domain: `admin-acme-${stamp}.test` } });
    brokerId = broker.id;
  });

  afterAll(async () => {
    for (const id of created) {
      await prisma.subscription.deleteMany({ where: { tenant_id: id } }).catch(() => {});
      await prisma.instrument.deleteMany({ where: { tenant_id: id } }).catch(() => {});
      await prisma.brokerConfig.deleteMany({ where: { tenant_id: id } }).catch(() => {});
      await prisma.tenantDomain.deleteMany({ where: { tenant_id: id } }).catch(() => {});
      await prisma.auditLog.deleteMany({ where: { target: `tenant:${id}` } }).catch(() => {});
      await prisma.tenant.delete({ where: { id } }).catch(() => {});
    }
    await prisma.broker.delete({ where: { id: brokerId } }).catch(() => {});
    await prisma.plan.delete({ where: { id: planId } }).catch(() => {});
    await app.close();
  });

  const create = (body: Record<string, unknown>) => app.inject({
    method: 'POST', url: '/api/v1/super/tenants', headers: { authorization: `Bearer ${superToken}` }, payload: body,
  });
  const base = () => ({ name: 'Acme Markets', domain: `acme-${stamp}.test`, slug: `acme${stamp}`, execution_mode: 'B_BOOK', broker_id: brokerId });

  it('creates tenant + broker config + instruments + trial subscription in one go', async () => {
    const res = await create({ ...base(), plan_id: planId, trial: true });
    expect(res.statusCode).toBe(201);
    const d = res.json().data;
    created.push(d.id);
    expect(d.instruments).toBe(ALL_INSTRUMENTS.length);
    expect(d.subscription.status).toBe('TRIAL');
    expect(d.subscription.plan_name).toBe(`Onboard-${stamp}`);

    const cfg = await prisma.brokerConfig.findUnique({ where: { tenant_id: d.id } });
    expect(cfg!.company_name).toBe('Acme Markets');
    expect(await prisma.instrument.count({ where: { tenant_id: d.id, is_active: true } })).toBe(ALL_INSTRUMENTS.length);
    const sub = await prisma.subscription.findFirst({ where: { tenant_id: d.id } });
    expect(sub!.status).toBe('TRIAL');
    expect(sub!.trial_ends_at).not.toBeNull();
    const a = await prisma.auditLog.findFirst({ where: { action: 'CREATE_TENANT', target: `tenant:${d.id}` } });
    expect(a).not.toBeNull();
  });

  it('duplicate slug/domain → 409, nothing created', async () => {
    const before = await prisma.tenant.count();
    const res = await create(base());
    expect(res.statusCode).toBe(409);
    expect(await prisma.tenant.count()).toBe(before);
  });

  it('missing broker_id → 400 BROKER_REQUIRED', async () => {
    const { broker_id: _ignored, ...withoutBroker } = base();
    void _ignored;
    const res = await create({ ...withoutBroker, slug: `orphan${stamp}`, domain: `orphan-${stamp}.test` });
    expect(res.statusCode).toBe(400);
    expect(res.json().code).toBe('BROKER_REQUIRED');
  });

  it('unknown plan → 404 and no partial tenant left behind (atomic)', async () => {
    const slug = `ghost${stamp}`;
    const res = await create({ ...base(), slug, domain: `ghost-${stamp}.test`, plan_id: '00000000-0000-4000-8000-000000000000' });
    expect(res.statusCode).toBe(404);
    expect(res.json().code).toBe('PLAN_NOT_FOUND');
    expect(await prisma.tenant.findFirst({ where: { slug } })).toBeNull();
  });

  it('without a plan: no subscription, tenant unlimited', async () => {
    const res = await create({ ...base(), slug: `free${stamp}`, domain: `free-${stamp}.test` });
    expect(res.statusCode).toBe(201);
    created.push(res.json().data.id);
    expect(res.json().data.subscription).toBeNull();
  });
  // 17 Dec 2026: the console only said "Validation failed".
  it('normalizes the slug and domain typed in the console', async () => {
    const res = await create({ ...base(), name: 'Alpha FX', slug: `Alpha-FX ${stamp}`, domain: `https://WWW.Alpha-${stamp}.test/` });
    expect(res.statusCode).toBe(201);
    created.push(res.json().data.id);
    const t = await prisma.tenant.findUnique({ where: { id: res.json().data.id } });
    expect(t!.slug).toBe(`alpha-fx_${stamp}`);
    expect(t!.domain).toBe(`www.alpha-${stamp}.test`);
  });

  it('a refused form names the fields at fault', async () => {
    const res = await create({ ...base(), slug: 'a', domain: 'not a domain' });
    expect(res.statusCode).toBe(400);
    const error: string = res.json().error;
    expect(error).toMatch(/^Validation failed: /);
    expect(error).toMatch(/Slug must be at least 2 characters/);
    expect(error).toMatch(/Domain must be a host name/);
  });

  it('the brokers list carries each broker\'s client count and total balance', async () => {
    const res = await create({ ...base(), slug: `count${stamp}`, domain: `count-${stamp}.test` });
    const id = res.json().data.id as string;
    created.push(id);
    const u1 = await prisma.user.create({ data: { tenant_id: id, email: `c1-${stamp}@x.test`, name: 'C1', password_hash: 'x' } });
    const u2 = await prisma.user.create({ data: { tenant_id: id, email: `c2-${stamp}@x.test`, name: 'C2', password_hash: 'x' } });
    await prisma.account.create({ data: { tenant_id: id, user_id: u1.id, balance: 1_000_000n } });
    await prisma.account.create({ data: { tenant_id: id, user_id: u2.id, balance: 250_050n } });
    try {
      const list = await app.inject({ method: 'GET', url: '/api/v1/super/tenants', headers: { authorization: `Bearer ${superToken}` } });
      const row = list.json().data.find((t: { id: string }) => t.id === id);
      expect(row.user_count).toBe(2);
      expect(row.total_balance).toBe(1_250_050);
    } finally {
      await prisma.account.deleteMany({ where: { tenant_id: id } });
      await prisma.user.deleteMany({ where: { tenant_id: id } });
    }
  });
});
