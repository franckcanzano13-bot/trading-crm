import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import Fastify, { FastifyInstance } from 'fastify';
import jwt from '@fastify/jwt';
import bcrypt from 'bcrypt';
import { prisma } from '../src/shared/database/prisma';
import { BCRYPT_SALT_ROUNDS } from '@tradexlabel/shared';

/**
 * Follow-up to #155 (29/12/2026) — superadmin emergency broker-admin recovery.
 * Lets support seat a replacement admin on a broker whose own admins are
 * locked out. The broker's own team UI (POST /admin/team) stays the primary
 * path; this one is scoped to role=admin only.
 */
describe('Superadmin broker-admin recovery', () => {
  let app: FastifyInstance;
  let superToken: string;
  let brokerId: string;
  let seedAdminId: string;
  const stamp = Date.now();

  beforeAll(async () => {
    process.env.NODE_ENV = 'test';
    app = Fastify({ logger: false });
    await app.register(jwt, { secret: 'test-broker-admin-recovery' });
    await app.register((await import('../src/modules/tenants/routes')).tenantRoutes);
    superToken = app.jwt.sign({ sub: 'super-recov', email: 'root@recov.test', role: 'superadmin' });

    const broker = await prisma.broker.create({
      data: {
        name: 'Recovery Broker',
        slug: `recov-${stamp}`,
        admin_domain: `recov-${stamp}.test`,
        admin_ip_allowlist: '',
      },
    });
    brokerId = broker.id;
    const seed = await prisma.brokerAdmin.create({
      data: {
        broker_id: brokerId,
        email: `seed-${stamp}@recov.test`,
        password_hash: await bcrypt.hash('placeholder-only', BCRYPT_SALT_ROUNDS),
        name: 'Seed Admin',
        role: 'admin',
      },
    });
    seedAdminId = seed.id;
  });

  afterAll(async () => {
    await prisma.auditLog.deleteMany({ where: { target: { startsWith: 'broker_admin:' } } }).catch(() => {});
    await prisma.brokerAdmin.deleteMany({ where: { broker_id: brokerId } }).catch(() => {});
    await prisma.broker.delete({ where: { id: brokerId } }).catch(() => {});
    await app.close();
  });

  const listAdmins = (id: string) =>
    app.inject({ method: 'GET', url: `/api/v1/super/brokers/${id}/admins`, headers: { authorization: `Bearer ${superToken}` } });
  const createAdmin = (id: string, body: Record<string, unknown>) =>
    app.inject({ method: 'POST', url: `/api/v1/super/brokers/${id}/admins`, headers: { authorization: `Bearer ${superToken}` }, payload: body });

  describe('GET /super/brokers/:brokerId/admins', () => {
    it('lists admins of the broker', async () => {
      const res = await listAdmins(brokerId);
      expect(res.statusCode).toBe(200);
      const list = res.json().data as Array<{ id: string; email: string }>;
      expect(list.some((a) => a.id === seedAdminId)).toBe(true);
    });

    it('404 on unknown broker', async () => {
      const res = await listAdmins('00000000-0000-0000-0000-000000000000');
      expect(res.statusCode).toBe(404);
      expect(res.json().code).toBe('BROKER_NOT_FOUND');
    });
  });

  describe('POST /super/brokers/:brokerId/admins', () => {
    it('creates a new admin with a hashed password + audit row', async () => {
      const email = `recovery-${stamp}@recov.test`;
      const res = await createAdmin(brokerId, { email, password: 'SuperSecret!23', name: 'Recovery Admin' });
      expect(res.statusCode).toBe(201);
      const created = res.json().data as { id: string; email: string; role: string };
      expect(created.email).toBe(email);
      expect(created.role).toBe('admin');
      const row = await prisma.brokerAdmin.findUnique({ where: { id: created.id } });
      expect(row).not.toBeNull();
      expect(row!.password_hash).not.toBe('SuperSecret!23');
      expect(await bcrypt.compare('SuperSecret!23', row!.password_hash)).toBe(true);
      const audit = await prisma.auditLog.findFirst({ where: { action: 'CREATE_BROKER_ADMIN', target: `broker_admin:${created.id}` } });
      expect(audit).not.toBeNull();
    });

    it('409 when the email is already used by another admin of the same broker', async () => {
      const email = `dup-${stamp}@recov.test`;
      await createAdmin(brokerId, { email, password: 'SuperSecret!23', name: 'First' });
      const res = await createAdmin(brokerId, { email, password: 'SuperSecret!23', name: 'Second' });
      expect(res.statusCode).toBe(409);
      expect(res.json().code).toBe('ADMIN_EXISTS');
    });

    it('400 on short password', async () => {
      const res = await createAdmin(brokerId, { email: `short-${stamp}@recov.test`, password: 'nope', name: 'Short' });
      expect(res.statusCode).toBe(400);
      expect(res.json().code).toBe('VALIDATION_ERROR');
    });

    it('400 on invalid email', async () => {
      const res = await createAdmin(brokerId, { email: 'not-an-email', password: 'SuperSecret!23', name: 'Bad' });
      expect(res.statusCode).toBe(400);
      expect(res.json().code).toBe('VALIDATION_ERROR');
    });

    it('404 on unknown broker', async () => {
      const res = await createAdmin('00000000-0000-0000-0000-000000000000', {
        email: `ghost-${stamp}@recov.test`, password: 'SuperSecret!23', name: 'Ghost',
      });
      expect(res.statusCode).toBe(404);
      expect(res.json().code).toBe('BROKER_NOT_FOUND');
    });
  });
});
