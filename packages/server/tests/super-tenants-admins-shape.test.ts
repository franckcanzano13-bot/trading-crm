import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import Fastify, { FastifyInstance } from 'fastify';
import jwt from '@fastify/jwt';
import bcrypt from 'bcrypt';
import { prisma } from '../src/shared/database/prisma';

/**
 * Follow-up to #155 (29/12/2026) — tenant_admins is retired.
 *
 * The superadmin tenants listing used to include `tenant.admins[]` (a drained
 * per-brand table). The payload now surfaces the same people under
 * `tenant.broker.admins[]`, read from broker_admins. This test pins the shape
 * so the front end's reliance on it does not silently break.
 */
describe('Super tenants payload — admins live under broker.admins', () => {
  let app: FastifyInstance;
  let superToken: string;
  let brokerId: string;
  let brandId: string;
  const stamp = Date.now();

  beforeAll(async () => {
    process.env.NODE_ENV = 'test';
    app = Fastify({ logger: false });
    await app.register(jwt, { secret: 'test-super-admins-shape' });
    await app.register((await import('../src/modules/tenants/routes')).tenantRoutes);
    superToken = app.jwt.sign({ sub: 'super-shape', email: 'root@shape.test', role: 'superadmin' });

    const broker = await prisma.broker.create({
      data: { name: 'Shape Broker', slug: `shape-${stamp}`, admin_domain: `shape-${stamp}.test`, admin_ip_allowlist: '' },
    });
    brokerId = broker.id;
    const brand = await prisma.tenant.create({
      data: { name: 'Shape Brand', domain: `shape-brand-${stamp}.test`, slug: `shape-brand-${stamp}`, broker_id: brokerId, execution_mode: 'B_BOOK', config: '{}' },
    });
    brandId = brand.id;
    await prisma.brokerAdmin.create({
      data: {
        broker_id: brokerId, email: `admin-${stamp}@shape.test`, name: 'Shape Admin',
        role: 'admin', password_hash: await bcrypt.hash('pass-pass', 4),
      },
    });
  });

  afterAll(async () => {
    await prisma.brokerAdmin.deleteMany({ where: { broker_id: brokerId } }).catch(() => {});
    await prisma.tenant.delete({ where: { id: brandId } }).catch(() => {});
    await prisma.broker.delete({ where: { id: brokerId } }).catch(() => {});
    await app.close();
  });

  it('GET /super/tenants exposes the broker\u2019s admins under broker.admins, not tenant.admins', async () => {
    const res = await app.inject({
      method: 'GET', url: '/api/v1/super/tenants',
      headers: { authorization: `Bearer ${superToken}` },
    });
    expect(res.statusCode).toBe(200);
    const list = res.json().data as Array<{
      id: string;
      admins?: unknown;
      broker: { id: string; admins: Array<{ email: string; name: string; role: string }> };
    }>;
    const row = list.find((t) => t.id === brandId);
    expect(row).toBeDefined();
    expect(row!.admins).toBeUndefined();
    expect(row!.broker).toBeDefined();
    expect(row!.broker.id).toBe(brokerId);
    expect(row!.broker.admins.length).toBeGreaterThan(0);
    const admin = row!.broker.admins.find((a) => a.email === `admin-${stamp}@shape.test`);
    expect(admin).toBeDefined();
    expect(admin!.name).toBe('Shape Admin');
    expect(admin!.role).toBe('admin');
  });
});
