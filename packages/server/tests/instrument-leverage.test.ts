import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import Fastify, { FastifyInstance } from 'fastify';
import jwt from '@fastify/jwt';
import bcrypt from 'bcrypt';
import { prisma } from '../src/shared/database/prisma';

/**
 * 16 Dec 2026: the order panel showed a hard-coded "1:100". The trader's
 * instrument list now carries the leverage the order engine will apply:
 * account leverage capped by the client's country × instrument category.
 * Postgres-only.
 */
describe('Instrument list carries the effective leverage', () => {
  let app: FastifyInstance;
  let tenantId: string;
  let token: string;
  const stamp = Date.now();

  beforeAll(async () => {
    app = Fastify({ logger: false });
    await app.register(jwt, { secret: process.env.JWT_SECRET! });
    await app.register((await import('../src/modules/instruments/routes')).instrumentRoutes);
    const t = await prisma.tenant.create({ data: { name: 'Lev', domain: `lev-${stamp}.test`, slug: `lev-${stamp}`, execution_mode: 'B_BOOK' } });
    tenantId = t.id;
    const u = await prisma.user.create({ data: { tenant_id: tenantId, email: `lev-${stamp}@x.test`, name: 'L', password_hash: await bcrypt.hash('x', 4), country: 'FR' } });
    await prisma.account.create({ data: { tenant_id: tenantId, user_id: u.id, leverage: 500 } });
    const inst = (symbol: string, type: string) => ({ tenant_id: tenantId, symbol, display_name: symbol, type, pip_size: 0.0001, lot_size: 100000, is_active: true });
    await prisma.instrument.createMany({ data: [inst('EURUSD', 'FOREX'), inst('XAUUSD', 'COMMODITY'), inst('BTCUSD', 'CRYPTO')] });
    token = app.jwt.sign({ sub: u.id, email: u.email, role: 'trader', tenantId });
  });

  afterAll(async () => {
    await prisma.instrument.deleteMany({ where: { tenant_id: tenantId } }).catch(() => {});
    await prisma.account.deleteMany({ where: { tenant_id: tenantId } }).catch(() => {});
    await prisma.user.deleteMany({ where: { tenant_id: tenantId } }).catch(() => {});
    await prisma.tenant.delete({ where: { id: tenantId } }).catch(() => {});
    await app.close();
  });

  it('an EU client with a 1:500 account gets the ESMA caps', async () => {
    const r = await app.inject({ method: 'GET', url: '/api/v1/instruments', headers: { 'x-tenant-id': tenantId, authorization: `Bearer ${token}` } });
    expect(r.statusCode).toBe(200);
    const lev = Object.fromEntries((r.json().data as Array<{ symbol: string; leverage: number }>).map((i) => [i.symbol, i.leverage]));
    expect(lev).toEqual({ EURUSD: 30, XAUUSD: 20, BTCUSD: 2 });
  });
});
