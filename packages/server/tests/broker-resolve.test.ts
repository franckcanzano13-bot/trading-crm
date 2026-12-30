import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import Fastify, { FastifyInstance } from 'fastify';
import rateLimit from '@fastify/rate-limit';
import { prisma } from '../src/shared/database/prisma';

/**
 * Broker admin plane (30 Dec 2026) — `GET /api/v1/broker/resolve` returns
 * the broker a given admin host belongs to, so the /admin login page can hide
 * the "Broker ID" field when the superadmin domain already identifies it.
 */
describe('GET /api/v1/broker/resolve', () => {
  let app: FastifyInstance;
  const stamp = Date.now();
  const adminDomain = `ul-group-${stamp}.brokrstack.test`;
  let brokerId = '';
  let brandId = '';

  beforeAll(async () => {
    app = Fastify({ logger: false });
    await app.register(rateLimit, { max: 1000, timeWindow: '1 minute' });
    await app.register((await import('../src/modules/tenants/routes')).tenantRoutes);
    const broker = await prisma.broker.create({
      data: { name: `UL Group ${stamp}`, slug: `ul-group-${stamp}`, admin_domain: adminDomain },
    });
    brokerId = broker.id;
    const brand = await prisma.tenant.create({
      data: { name: `UL Brand ${stamp}`, slug: `ul-brand-${stamp}`, domain: `ul-brand-${stamp}.test`, execution_mode: 'B_BOOK', broker_id: brokerId },
    });
    brandId = brand.id;
  });

  afterAll(async () => {
    await prisma.tenant.deleteMany({ where: { broker_id: brokerId } }).catch(() => {});
    await prisma.broker.delete({ where: { id: brokerId } }).catch(() => {});
    await app.close();
  });

  it('resolves broker by admin host (?host query)', async () => {
    const r = await app.inject({ method: 'GET', url: `/api/v1/broker/resolve?host=${encodeURIComponent(adminDomain)}` });
    expect(r.statusCode).toBe(200);
    const data = r.json().data;
    expect(data.id).toBe(brokerId);
    expect(data.name).toBe(`UL Group ${stamp}`);
    expect(data.slug).toBe(`ul-group-${stamp}`);
    expect(data.first_brand_id).toBe(brandId);
  });

  it('resolves broker by Host header (no query)', async () => {
    const r = await app.inject({ method: 'GET', url: '/api/v1/broker/resolve', headers: { host: adminDomain } });
    expect(r.statusCode).toBe(200);
    expect(r.json().data.id).toBe(brokerId);
  });

  it('X-Forwarded-Host beats Host (reverse proxy scenario)', async () => {
    const r = await app.inject({ method: 'GET', url: '/api/v1/broker/resolve', headers: { host: 'internal-lb:5500', 'x-forwarded-host': adminDomain } });
    expect(r.statusCode).toBe(200);
    expect(r.json().data.id).toBe(brokerId);
  });

  it('unknown host → 404 BROKER_NOT_FOUND', async () => {
    const r = await app.inject({ method: 'GET', url: `/api/v1/broker/resolve?host=nobody-${stamp}.example.org` });
    expect(r.statusCode).toBe(404);
    expect(r.json().code).toBe('BROKER_NOT_FOUND');
  });

  it('never leaks admin_ip_allowlist or admin_domain', async () => {
    const r = await app.inject({ method: 'GET', url: `/api/v1/broker/resolve?host=${encodeURIComponent(adminDomain)}` });
    expect(r.statusCode).toBe(200);
    const data = r.json().data;
    expect(data).not.toHaveProperty('admin_domain');
    expect(data).not.toHaveProperty('admin_ip_allowlist');
  });
});
