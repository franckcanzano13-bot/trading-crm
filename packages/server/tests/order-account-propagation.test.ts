import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import bcrypt from 'bcrypt';
import { prisma } from '../src/shared/database/prisma';
import { TenantQuery } from '../src/shared/database/tenant-queries';
import { BCRYPT_SALT_ROUNDS } from '@tradexlabel/shared';

/**
 * PR D.2 — `findAccountForOrderPlacement` resolver used by the order
 * placement routes. Confirms:
 *   - omitted `account_id` falls back to the user's default REAL account
 *   - an explicit REAL/ISOLATED account id for the same user resolves
 *   - a DEMO account id is refused (segregation Q5=B: no real trades)
 *   - an archived account is refused
 *   - an id that belongs to another user returns null (becomes 400 upstream)
 */
describe('findAccountForOrderPlacement', () => {
  let tenantId: string;
  let brokerId: string;
  let userId: string;
  let otherUserId: string;
  let defaultId: string;
  let secondRealId: string;
  let isolatedId: string;
  let demoId: string;
  let archivedId: string;
  let otherUserDefaultId: string;
  const stamp = Date.now();

  beforeAll(async () => {
    const broker = await prisma.broker.create({
      data: {
        name: 'OAP Broker', slug: `oap-${stamp}`,
        admin_domain: `admin-oap-${stamp}.test.local`,
        admin_ip_allowlist: '',
      },
    });
    brokerId = broker.id;
    const tenant = await prisma.tenant.create({
      data: {
        name: 'OAP Tenant', slug: `oap-t-${stamp}`,
        domain: `oap-${stamp}.test.local`,
        broker_id: brokerId, execution_mode: 'B_BOOK', config: '{}',
      },
    });
    tenantId = tenant.id;
    const user = await prisma.user.create({
      data: {
        tenant_id: tenantId, email: `oap-${stamp}@test.local`,
        password_hash: await bcrypt.hash('x', BCRYPT_SALT_ROUNDS),
        name: 'OAP', status: 'ACTIVE',
      },
    });
    userId = user.id;
    const other = await prisma.user.create({
      data: {
        tenant_id: tenantId, email: `oap-other-${stamp}@test.local`,
        password_hash: await bcrypt.hash('x', BCRYPT_SALT_ROUNDS),
        name: 'OAP Other', status: 'ACTIVE',
      },
    });
    otherUserId = other.id;

    const mk = (name: string, kind: string, flags: { is_default?: boolean; is_archived?: boolean } = {}, uid = userId) =>
      prisma.account.create({
        data: {
          tenant_id: tenantId, user_id: uid, currency: 'USD',
          balance: 100_000n, equity: 100_000n, margin_used: 0n,
          name, kind,
          is_default: flags.is_default ?? false,
          is_archived: flags.is_archived ?? false,
        },
      });

    defaultId = (await mk('Principal', 'REAL', { is_default: true })).id;
    secondRealId = (await mk('Scalp', 'REAL')).id;
    isolatedId = (await mk('Isolated', 'ISOLATED')).id;
    demoId = (await mk('Demo', 'DEMO')).id;
    archivedId = (await mk('Archived', 'REAL', { is_archived: true })).id;
    otherUserDefaultId = (await mk('Alien', 'REAL', { is_default: true }, otherUserId)).id;
  });

  afterAll(async () => {
    await prisma.account.deleteMany({ where: { tenant_id: tenantId } }).catch(() => {});
    await prisma.user.deleteMany({ where: { tenant_id: tenantId } }).catch(() => {});
    await prisma.tenant.delete({ where: { id: tenantId } }).catch(() => {});
    await prisma.broker.delete({ where: { id: brokerId } }).catch(() => {});
  });

  it('falls back to the user default REAL account when account_id is omitted', async () => {
    const tq = new TenantQuery(tenantId);
    const a = await tq.findAccountForOrderPlacement(userId);
    expect(a?.id).toBe(defaultId);
  });

  it('resolves an explicit REAL account that belongs to the user', async () => {
    const tq = new TenantQuery(tenantId);
    const a = await tq.findAccountForOrderPlacement(userId, secondRealId);
    expect(a?.id).toBe(secondRealId);
  });

  it('resolves an ISOLATED account the same way as REAL', async () => {
    const tq = new TenantQuery(tenantId);
    const a = await tq.findAccountForOrderPlacement(userId, isolatedId);
    expect(a?.id).toBe(isolatedId);
  });

  it('refuses a DEMO account on the real-trading order path', async () => {
    const tq = new TenantQuery(tenantId);
    const a = await tq.findAccountForOrderPlacement(userId, demoId);
    expect(a).toBeNull();
  });

  it('refuses an archived account', async () => {
    const tq = new TenantQuery(tenantId);
    const a = await tq.findAccountForOrderPlacement(userId, archivedId);
    expect(a).toBeNull();
  });

  it('refuses an account that belongs to another user', async () => {
    const tq = new TenantQuery(tenantId);
    const a = await tq.findAccountForOrderPlacement(userId, otherUserDefaultId);
    expect(a).toBeNull();
  });
});
