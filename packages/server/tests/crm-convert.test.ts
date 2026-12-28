import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { prisma } from '../src/shared/database/prisma';

/**
 * Sprint 8.3 — Lead → client conversion uses the typed TenantQuery API.
 *
 * Before this sprint, POST /crm/leads/:id/convert cast request.tenantQuery to
 * a loosely-typed shape and called createAccount with an object, while the
 * real method took (userId, leverage). At runtime Prisma received
 * `user_id: { user_id, currency, balance, equity }`, so the conversion path
 * could never have produced a funded account. This test pins the contract:
 * the user carries the lead's phone/country/lead_id, and the account is
 * created with the requested initial deposit.
 *
 * Postgres-only (needs buildServer + real tables).
 */
describe('Sprint 8.3 — CRM lead conversion contract', () => {
  let fastify: any;
  let tenantId: string;
  let brokerId: string;
  let token: string;

  beforeAll(async () => {
    const mod = await import('../src/index');
    fastify = await mod.buildServer();
    const stamp = Date.now();
    const broker = await prisma.broker.create({ data: { name: 'Convert Parent', slug: `cv-broker-${stamp}`, admin_domain: `admin-cv-${stamp}.test` } });
    brokerId = broker.id;
    const tenant = await prisma.tenant.create({
      data: { name: 'Convert T', domain: `cv-${stamp}.test`, slug: `cv-${stamp}`, broker_id: brokerId, execution_mode: 'B_BOOK' },
    });
    tenantId = tenant.id;
    token = fastify.jwt.sign({ sub: 'admin-cv', email: 'admin@cv.test', role: 'admin', brokerId, tenantId });
  });

  afterAll(async () => {
    await prisma.clientFundsLedger.deleteMany({ where: { tenant_id: tenantId } }).catch(() => {});
    await prisma.transaction.deleteMany({ where: { tenant_id: tenantId } }).catch(() => {});
    await prisma.account.deleteMany({ where: { tenant_id: tenantId } }).catch(() => {});
    await prisma.user.deleteMany({ where: { tenant_id: tenantId } }).catch(() => {});
    await prisma.lead.deleteMany({ where: { tenant_id: tenantId } }).catch(() => {});
    await prisma.brokerAdmin.deleteMany({ where: { broker_id: brokerId } }).catch(() => {});
    await prisma.tenant.delete({ where: { id: tenantId } }).catch(() => {});
    await prisma.broker.delete({ where: { id: brokerId } }).catch(() => {});
    await fastify.close();
  });

  it('creates a user carrying lead data and an account funded with the deposit', async () => {
    const lead = await prisma.lead.create({
      data: {
        tenant_id: tenantId, email: `lead-${Date.now()}@cv.test`, first_name: 'Ada', last_name: 'Lovelace',
        phone: '+33600000000', country: 'FR',
      },
    });

    const res = await fastify.inject({
      method: 'POST',
      url: `/api/v1/crm/leads/${lead.id}/convert`,
      headers: { authorization: `Bearer ${token}`, 'x-tenant-id': tenantId },
      payload: { password: 'Secret123!', deposit_amount: 250 },
    });
    if (res.statusCode !== 200) console.error('convert failed:', res.body);
    expect(res.statusCode).toBe(200);

    const user = await prisma.user.findFirst({ where: { tenant_id: tenantId, email: lead.email } });
    expect(user).not.toBeNull();
    expect(user!.phone).toBe('+33600000000');
    expect(user!.country).toBe('FR');
    expect(user!.lead_id).toBe(lead.id);
    expect(user!.status).toBe('ACTIVE');

    const account = await prisma.account.findFirst({ where: { tenant_id: tenantId, user_id: user!.id } });
    expect(account).not.toBeNull();
    expect(account!.currency).toBe('USD');
    expect(account!.balance).toBe(BigInt(25000));
    expect(account!.equity).toBe(BigInt(25000));

    const tx = await prisma.transaction.findFirst({ where: { tenant_id: tenantId, account_id: account!.id } });
    expect(tx?.type).toBe('DEPOSIT');
    expect(tx?.amount).toBe(BigInt(25000));

    // Sprint 8.4: the FTD must be mirrored in the client funds segregation ledger.
    const ledger = await prisma.clientFundsLedger.findMany({ where: { tenant_id: tenantId, account_id: account!.id } });
    expect(ledger).toHaveLength(1);
    expect(ledger[0].pool).toBe('CLIENT_TRUST');
    expect(ledger[0].kind).toBe('DEPOSIT');
    expect(ledger[0].amount_cents).toBe(BigInt(25000));
    expect(ledger[0].reference).toBe(`transaction:${tx!.id}`);

    const updatedLead = await prisma.lead.findUnique({ where: { id: lead.id } });
    expect(updatedLead!.status).toBe('CONVERTED');
    expect(updatedLead!.converted_user_id).toBe(user!.id);
    expect(updatedLead!.ftd_amount).toBe(BigInt(25000));
  });

  it('converts without a deposit: zero balance, no transaction, no ledger row', async () => {
    const lead = await prisma.lead.create({
      data: { tenant_id: tenantId, email: `nodep-${Date.now()}@cv.test`, first_name: 'N', last_name: 'D' },
    });
    const res = await fastify.inject({
      method: 'POST', url: `/api/v1/crm/leads/${lead.id}/convert`,
      headers: { authorization: `Bearer ${token}`, 'x-tenant-id': tenantId }, payload: {},
    });
    expect(res.statusCode).toBe(200);
    const account = await prisma.account.findFirst({ where: { tenant_id: tenantId, id: res.json().data.account_id } });
    expect(account!.balance).toBe(BigInt(0));
    expect(await prisma.transaction.count({ where: { account_id: account!.id } })).toBe(0);
    expect(await prisma.clientFundsLedger.count({ where: { account_id: account!.id } })).toBe(0);
  });

  it('refuses to convert the same lead twice', async () => {
    const lead = await prisma.lead.create({
      data: { tenant_id: tenantId, email: `twice-${Date.now()}@cv.test`, first_name: 'B', last_name: 'C' },
    });
    const headers = { authorization: `Bearer ${token}`, 'x-tenant-id': tenantId };
    const first = await fastify.inject({ method: 'POST', url: `/api/v1/crm/leads/${lead.id}/convert`, headers, payload: {} });
    expect(first.statusCode).toBe(200);
    const second = await fastify.inject({ method: 'POST', url: `/api/v1/crm/leads/${lead.id}/convert`, headers, payload: {} });
    expect(second.statusCode).toBe(400);
    expect(second.json().code).toBe('ALREADY_CONVERTED');
  });
  // 17 Dec 2026: the CRM "Create client account" button.
  it('a seller with Leads converts without a deposit and gets a one-time password', async () => {
    const stamp = Date.now();
    const seller = await prisma.brokerAdmin.create({ data: { broker_id: brokerId, email: `seller-${stamp}@cv.test`, name: 'S', role: 'seller', password_hash: 'x', permissions: ['crm.leads'] } });
    const sellerToken = fastify.jwt.sign({ sub: seller.id, email: seller.email, role: 'seller', brokerId, tenantId });
    const headers = { authorization: `Bearer ${sellerToken}`, 'x-tenant-id': tenantId };
    try {
      const lead = await prisma.lead.create({ data: { tenant_id: tenantId, email: `btn-${stamp}@cv.test`, first_name: 'D', last_name: 'E' } });
      const ok = await fastify.inject({ method: 'POST', url: `/api/v1/crm/leads/${lead.id}/convert`, headers, payload: {} });
      expect(ok.statusCode).toBe(200);
      expect(ok.json().data.temporary_password).toMatch(/^[A-Za-z0-9]{16}$/);

      // Crediting an initial deposit needs the Deposits page.
      const lead2 = await prisma.lead.create({ data: { tenant_id: tenantId, email: `ftd-${stamp}@cv.test`, first_name: 'F', last_name: 'G' } });
      const refused = await fastify.inject({ method: 'POST', url: `/api/v1/crm/leads/${lead2.id}/convert`, headers, payload: { deposit_amount: 500 } });
      expect(refused.statusCode).toBe(403);
      expect(refused.json().code).toBe('PERMISSION_REQUIRED');
      expect(await prisma.user.count({ where: { tenant_id: tenantId, email: lead2.email } })).toBe(0);
    } finally {
      await prisma.brokerAdmin.delete({ where: { id: seller.id } }).catch(() => {});
    }
  });

  it('a lead whose email already has a client account gets a clear 409', async () => {
    const email = `dup-${Date.now()}@cv.test`;
    await prisma.user.create({ data: { tenant_id: tenantId, email, name: 'Existing', password_hash: 'x' } });
    const lead = await prisma.lead.create({ data: { tenant_id: tenantId, email, first_name: 'H', last_name: 'I' } });
    const res = await fastify.inject({ method: 'POST', url: `/api/v1/crm/leads/${lead.id}/convert`, headers: { authorization: `Bearer ${token}`, 'x-tenant-id': tenantId }, payload: {} });
    expect(res.statusCode).toBe(409);
    expect(res.json().error).toContain(email);
  });
});
