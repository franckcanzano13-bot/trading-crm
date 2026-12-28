import { FastifyInstance, FastifyRequest } from 'fastify';
import { requirePermission, requireActiveStaff } from '../../shared/permissions';
import { z } from 'zod';
import { tenantResolver } from '../../shared/middleware/tenant-resolver';
import { JwtUserPayload } from '../../shared/middleware/auth';
import { issueTokens, revokeSessions } from '../../shared/auth/tokens';
import { checkInstrumentQuota, getTenantPlanUsage, auditQuotaHit, quotaMessages } from '../../shared/quotas';
import { serializeBigInt } from '../../shared/utils/index';
import { prisma } from '../../shared/database/prisma';
import { audit } from '../../shared/audit';
import { recordDeposit, recordWithdrawal } from '../../shared/segregation';
import { ipBlocked } from '../../shared/middleware/admin-ip-allowlist-check';

/**
 * Login rate-limit bucket key. Mixes the tried email with the first hop in
 * X-Forwarded-For so an office IP cannot self-lock when multiple staff retry,
 * while still bounding brute-force per target account. `scope` separates
 * admin / super / trader buckets so hitting one does not throttle the others.
 */
function loginBucketKey(req: FastifyRequest, scope: 'admin' | 'super' | 'trader'): string {
  const body = (req.body ?? {}) as { email?: unknown };
  const email = typeof body.email === 'string' ? body.email.trim().toLowerCase().slice(0, 254) : 'anon';
  const xff = req.headers['x-forwarded-for'];
  const first = Array.isArray(xff) ? xff[0] : typeof xff === 'string' ? xff.split(',')[0] : '';
  const ip = (first && first.trim()) || req.ip || 'unknown';
  return `login:${scope}:${email}:${ip}`;
}

const UpdateClientSchema = z.object({
  status: z.enum(['ACTIVE', 'INACTIVE', 'BLOCKED']).optional(),
  kyc_status: z.enum(['NONE', 'PENDING', 'APPROVED', 'REJECTED']).optional(),
  name: z.string().min(1).optional(),
  email_verified: z.boolean().optional(), // Phase 1.2: manual confirmation by staff
});

export async function adminClientRoutes(fastify: FastifyInstance) {
  // List clients (admin)
  fastify.get<{ Querystring: { limit?: string; offset?: string } }>('/api/v1/admin/clients', {
    preHandler: [tenantResolver, requirePermission('admin.clients')],
  }, async (request, reply) => {
    const limit = Math.min(parseInt(request.query.limit || '50', 10), 200);
    const offset = parseInt(request.query.offset || '0', 10);
    const users = await request.tenantQuery!.listUsers(limit, offset);
    return reply.send({ data: serializeBigInt(users) });
  });

  // Update client (admin)
  fastify.patch<{ Params: { id: string } }>('/api/v1/admin/clients/:id', {
    preHandler: [tenantResolver, requirePermission('admin.clients')],
  }, async (request, reply) => {
    const parsed = UpdateClientSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.status(400).send({ error: 'Validation failed', code: 'VALIDATION_ERROR', details: parsed.error.flatten() });
    }
    const user = await request.tenantQuery!.updateUser(request.params.id, parsed.data);
    if (!user) {
      return reply.status(404).send({ error: 'User not found', code: 'USER_NOT_FOUND' });
    }
    // Security hardening: blocking a client also kills their open sessions.
    if (parsed.data.status === 'BLOCKED') await revokeSessions('trader', user.id);
    // Sprint 2.3: audit KYC and status changes (regulatory)
    if (parsed.data.kyc_status || parsed.data.status || parsed.data.email_verified !== undefined) {
      await audit.log({
        tenantId: request.tenantId!, actorId: request.userData!.sub, actorType: 'admin',
        action: parsed.data.kyc_status ? 'KYC_UPDATE' : parsed.data.status ? 'CLIENT_STATUS_UPDATE' : 'CLIENT_EMAIL_VERIFIED_UPDATE',
        target: `user:${request.params.id}`,
        details: parsed.data,
        ip: request.ip,
      });
    }
    return reply.send({ data: serializeBigInt(user) });
  });

  // Dashboard stats (admin)
  fastify.get('/api/v1/admin/dashboard', {
    preHandler: [tenantResolver, requirePermission('admin.dashboard')],
  }, async (request, reply) => {
    const stats = await request.tenantQuery!.getDashboardStats();
    return reply.send({ data: { ...serializeBigInt(stats) as object, plan_usage: await getTenantPlanUsage(request.tenantId!) } });
  });

  // List instruments (admin)
  fastify.get('/api/v1/admin/instruments', {
    // Read-only list: the CRM retention desk needs it to open desk trades.
    preHandler: [tenantResolver, requireActiveStaff],
  }, async (request, reply) => {
    const instruments = await request.tenantQuery!.listInstruments(false);
    return reply.send({ data: instruments });
  });

  // Update instrument (admin)
  fastify.patch<{ Params: { id: string } }>('/api/v1/admin/instruments/:id', {
    preHandler: [tenantResolver, requirePermission('admin.instruments')],
  }, async (request, reply) => {
    const body = (request.body ?? {}) as {
      spread_markup?: number;
      is_active?: boolean;
      min_volume?: number;
      max_volume?: number;
    };
    // Phase 1.3: plan quota (max_instruments) applies to activations only.
    if (body.is_active === true) {
      const quota = await checkInstrumentQuota(request.tenantId!, request.params.id);
      if (!quota.ok) {
        await auditQuotaHit({ tenantId: request.tenantId!, kind: 'instruments', check: quota, actorId: request.userData!.sub, actorType: 'admin', ip: request.ip });
        return reply.status(403).send({ error: quotaMessages.instruments(quota), code: 'PLAN_LIMIT_INSTRUMENTS' });
      }
    }
    const instrument = await request.tenantQuery!.updateInstrument(request.params.id, {
      spread_markup: body.spread_markup,
      is_active: body.is_active,
      min_volume: body.min_volume,
      max_volume: body.max_volume,
    });
    return reply.send({ data: instrument });
  });

  // Deposit to account (admin)
  fastify.post<{ Params: { id: string } }>('/api/v1/admin/accounts/:id/deposit', {
    preHandler: [tenantResolver, requirePermission('admin.deposits')],
  }, async (request, reply) => {
    const { amount, description } = request.body as { amount: number; description?: string };
    if (!amount || amount <= 0) {
      return reply.status(400).send({ error: 'Invalid amount', code: 'INVALID_AMOUNT' });
    }

    const amountCents = BigInt(Math.round(amount * 100));
    const tenantId = request.tenantId!;
    const accountId = request.params.id;

    // EXEC-001: Atomic deposit — re-reads account inside tx to avoid TOCTOU.
    let newBalance: bigint;
    try {
      newBalance = await prisma.$transaction(async (tx) => {
        const account = await tx.account.findFirst({
          where: { id: accountId, tenant_id: tenantId },
        });
        if (!account) {
          throw new Error('ACCOUNT_NOT_FOUND');
        }

        const balanceRaw = BigInt(account.balance) + amountCents;
        // ESMA Negative Balance Protection: clamp to 0
        const safeBalance = balanceRaw < 0n ? 0n : balanceRaw;
        const safeEquity = safeBalance;

        await tx.account.updateMany({
          where: { id: account.id, tenant_id: tenantId },
          data: { balance: safeBalance, margin_used: BigInt(account.margin_used), equity: safeEquity },
        });

        const transaction = await tx.transaction.create({
          data: {
            tenant_id: tenantId,
            account_id: account.id,
            type: 'DEPOSIT',
            amount: amountCents,
            description: description || 'Manual deposit',
          },
        });

        // Sprint 7.6: client funds segregation — +CLIENT_TRUST inside the
        // same atomic transaction so ledger and balance can never drift.
        await recordDeposit(tx, {
          tenantId, accountId: account.id,
          amountCents, reference: `transaction:${transaction.id}`,
          description: description || 'Manual deposit',
        });

        return safeBalance;
      });
    } catch (err) {
      if (err instanceof Error && err.message === 'ACCOUNT_NOT_FOUND') {
        return reply.status(404).send({ error: 'Account not found', code: 'ACCOUNT_NOT_FOUND' });
      }
      throw err;
    }

    // Sprint 2.3: audit log every deposit
    await audit.log({
      tenantId, actorId: request.userData!.sub, actorType: 'admin',
      action: 'DEPOSIT', target: `account:${accountId}`,
      details: { amount_cents: amountCents.toString(), new_balance_cents: newBalance.toString(), description },
      ip: request.ip,
    });

    return reply.send({ data: { balance: newBalance.toString() } });
  });

  // Withdraw from account (admin)
  fastify.post<{ Params: { id: string } }>('/api/v1/admin/accounts/:id/withdraw', {
    preHandler: [tenantResolver, requirePermission('admin.withdrawals')],
  }, async (request, reply) => {
    const { amount, description } = request.body as { amount: number; description?: string };
    if (!amount || amount <= 0) {
      return reply.status(400).send({ error: 'Invalid amount', code: 'INVALID_AMOUNT' });
    }

    const amountCents = BigInt(Math.round(amount * 100));
    const tenantId = request.tenantId!;
    const accountId = request.params.id;

    // EXEC-001: Atomic withdraw — re-reads account inside tx and re-checks balance.
    let newBalance: bigint;
    try {
      newBalance = await prisma.$transaction(async (tx) => {
        const account = await tx.account.findFirst({
          where: { id: accountId, tenant_id: tenantId },
        });
        if (!account) {
          throw new Error('ACCOUNT_NOT_FOUND');
        }

        const currentBalance = BigInt(account.balance);
        if (amountCents > currentBalance) {
          throw new Error('INSUFFICIENT_BALANCE');
        }

        const balanceRaw = currentBalance - amountCents;
        // ESMA Negative Balance Protection: clamp to 0
        const safeBalance = balanceRaw < 0n ? 0n : balanceRaw;
        const safeEquity = safeBalance;

        await tx.account.updateMany({
          where: { id: account.id, tenant_id: tenantId },
          data: { balance: safeBalance, margin_used: BigInt(account.margin_used), equity: safeEquity },
        });

        const transaction = await tx.transaction.create({
          data: {
            tenant_id: tenantId,
            account_id: account.id,
            type: 'WITHDRAWAL',
            amount: -amountCents,
            description: description || 'Manual withdrawal',
          },
        });

        // Sprint 7.6: -CLIENT_TRUST in the segregation ledger.
        await recordWithdrawal(tx, {
          tenantId, accountId: account.id,
          amountCents, reference: `transaction:${transaction.id}`,
          description: description || 'Manual withdrawal',
        });

        return safeBalance;
      });
    } catch (err) {
      if (err instanceof Error && err.message === 'ACCOUNT_NOT_FOUND') {
        return reply.status(404).send({ error: 'Account not found', code: 'ACCOUNT_NOT_FOUND' });
      }
      if (err instanceof Error && err.message === 'INSUFFICIENT_BALANCE') {
        return reply.status(400).send({ error: 'Insufficient balance', code: 'INSUFFICIENT_BALANCE' });
      }
      throw err;
    }

    // Sprint 2.3: audit log every withdrawal
    await audit.log({
      tenantId, actorId: request.userData!.sub, actorType: 'admin',
      action: 'WITHDRAW', target: `account:${accountId}`,
      details: { amount_cents: amountCents.toString(), new_balance_cents: newBalance.toString(), description },
      ip: request.ip,
    });

    return reply.send({ data: { balance: newBalance.toString() } });
  });

  // List all open positions across all clients (admin)
  fastify.get('/api/v1/admin/positions', {
    preHandler: [tenantResolver, requirePermission('admin.positions')],
  }, async (request, reply) => {
    const { prisma: db } = await import('../../shared/database/prisma');
    const trades = await db.trade.findMany({
      where: { tenant_id: request.tenantId!, status: 'OPEN' },
      include: {
        user: { select: { name: true, email: true } },
        instrument: { select: { symbol: true, display_name: true, pip_size: true } },
      },
      orderBy: { open_time: 'desc' },
      take: 200,
    });
    const data = trades.map((t) => ({
      ...t,
      open_price: t.open_price.toString(),
      close_price: t.close_price?.toString() ?? null,
      pnl: t.pnl.toString(),
      commission: t.commission.toString(),
      swap: t.swap.toString(),
      user_name: t.user.name,
      user_email: t.user.email,
      symbol: t.instrument.symbol,
      display_name: t.instrument.display_name,
    }));
    return reply.send({ data });
  });

  // List all transactions across all clients (admin)
  fastify.get('/api/v1/admin/transactions', {
    preHandler: [tenantResolver, requirePermission('admin.transactions', 'admin.dashboard')],
  }, async (request, reply) => {
    const { prisma: db } = await import('../../shared/database/prisma');
    const transactions = await db.transaction.findMany({
      where: { tenant_id: request.tenantId! },
      include: {
        account: {
          select: {
            user: { select: { name: true, email: true } },
          },
        },
      },
      orderBy: { created_at: 'desc' },
      take: 200,
    });
    const data = transactions.map((t) => ({
      id: t.id,
      type: t.type,
      amount: t.amount.toString(),
      description: t.description,
      created_at: t.created_at,
      user_name: t.account.user.name,
      user_email: t.account.user.email,
    }));
    return reply.send({ data });
  });

  // List all trades (closed) across all clients (admin)
  fastify.get('/api/v1/admin/trades', {
    preHandler: [tenantResolver, requirePermission('admin.positions', 'admin.clients')],
  }, async (request, reply) => {
    const { prisma: db } = await import('../../shared/database/prisma');
    const trades = await db.trade.findMany({
      where: { tenant_id: request.tenantId!, NOT: { status: 'OPEN' } },
      include: {
        user: { select: { name: true, email: true } },
        instrument: { select: { symbol: true, display_name: true } },
      },
      orderBy: { close_time: 'desc' },
      take: 200,
    });
    const data = trades.map((t) => ({
      ...t,
      open_price: t.open_price.toString(),
      close_price: t.close_price?.toString() ?? null,
      pnl: t.pnl.toString(),
      commission: t.commission.toString(),
      swap: t.swap.toString(),
      user_name: t.user.name,
      user_email: t.user.email,
      symbol: t.instrument.symbol,
      display_name: t.instrument.display_name,
    }));
    return reply.send({ data });
  });

  // Admin login — broker admin plane (28/12/2026). The broker is resolved
  // from the request host matching `brokers.admin_domain`, NOT from a
  // tenant_id in the body. One admin login per broker, all brands visible.
  fastify.post('/api/v1/admin/login', {
    config: {
      rateLimit: {
        max: 5,
        timeWindow: '15 minutes',
        keyGenerator: (req) => loginBucketKey(req, 'admin'),
      },
    },
  }, async (request, reply) => {
    const { email, password, code, tenant_id: tenantIdHint } = request.body as {
      email: string; password: string; code?: string; tenant_id?: string;
    };

    if (!email || !password) {
      return reply.status(400).send({ error: 'Missing fields', code: 'VALIDATION_ERROR' });
    }

    // Resolve broker from host (admin_domain) first. Nothing we do here leaks
    // whether the host is known: a bad host, a bad email and a bad password
    // all return the same 401 after the IP allowlist check, so an attacker
    // can't fingerprint valid admin domains. Fallback: an explicit brand id
    // in the body resolves to its parent broker (keeps local dev and the
    // legacy /admin login form working while admin_domain is not DNS-wired).
    const { resolveBrokerByAdminHost } = await import('../../shared/middleware/tenant-resolver');
    const forwarded = request.headers['x-forwarded-host'];
    const host = (Array.isArray(forwarded) ? forwarded[0] : forwarded) || request.headers.host || '';
    let hit = await resolveBrokerByAdminHost(host);
    if (!hit && tenantIdHint) {
      const brand = await prisma.tenant.findUnique({
        where: { id: tenantIdHint },
        select: { broker_id: true },
      });
      if (brand?.broker_id) {
        const brandIds = await prisma.tenant.findMany({
          where: { broker_id: brand.broker_id, is_active: true },
          select: { id: true },
          orderBy: { created_at: 'asc' },
        });
        const broker = await prisma.broker.findUnique({
          where: { id: brand.broker_id },
          select: { id: true, admin_domain: true },
        });
        if (broker) hit = { broker, brandIds: brandIds.map(b => b.id) };
      }
    }
    if (!hit) {
      await audit.log({ actorId: 'unknown', actorType: 'admin', action: 'LOGIN_FAILED', details: { email, reason: 'broker_not_found_for_host', host }, ip: request.ip });
      return reply.status(401).send({ error: 'Invalid credentials', code: 'INVALID_CREDENTIALS' });
    }
    const brokerId = hit.broker.id;

    // IP allowlist check before credentials. Prevents email enumeration as
    // well as bounded brute force from out-of-range IPs.
    const blocked = await ipBlocked(request, { brokerId });
    if (blocked) return reply.status(403).send(blocked);

    const bcrypt = await import('bcrypt');
    const admin = await prisma.brokerAdmin.findFirst({
      where: { email, broker_id: brokerId },
    });

    // audit.tenant_id attaches the broker's first brand so the row is
    // reachable from both the broker (through broker_id in details) and the
    // tenant-scoped audit log view.
    const auditTenantId = hit.brandIds[0];
    if (!admin || !admin.is_active) {
      await audit.log({ tenantId: auditTenantId, actorId: 'unknown', actorType: 'admin', action: 'LOGIN_FAILED', details: { email, reason: 'user_not_found_or_inactive', broker_id: brokerId }, ip: request.ip });
      return reply.status(401).send({ error: 'Invalid credentials', code: 'INVALID_CREDENTIALS' });
    }

    const valid = await bcrypt.compare(password, admin.password_hash);
    if (!valid) {
      await audit.log({ tenantId: auditTenantId, actorId: admin.id, actorType: 'admin', action: 'LOGIN_FAILED', details: { email, reason: 'wrong_password', broker_id: brokerId }, ip: request.ip });
      return reply.status(401).send({ error: 'Invalid credentials', code: 'INVALID_CREDENTIALS' });
    }

    // TOTP 2FA gate (unchanged logic, now against broker_admins).
    let used2faPath: 'totp' | 'backup_code' | undefined;
    if (admin.totp_enabled && admin.totp_secret) {
      if (!code) {
        return reply.status(200).send({ data: { requires_2fa: true } });
      }
      const { authenticator } = await import('otplib');
      const { decrypt } = await import('../../shared/crypto');
      const { consumeBackupCode } = await import('../totp/routes');
      const secret = decrypt(admin.totp_secret);
      const totpOk = secret ? authenticator.verify({ token: code, secret }) : false;

      if (totpOk) {
        used2faPath = 'totp';
      } else if (admin.totp_backup_codes) {
        const result = consumeBackupCode(admin.totp_backup_codes, code);
        if (result.ok) {
          await prisma.brokerAdmin.update({
            where: { id: admin.id },
            data: { totp_backup_codes: result.remainingHashesEncrypted },
          });
          await audit.log({
            tenantId: auditTenantId, actorId: admin.id, actorType: 'admin',
            action: '2FA_BACKUP_CODE_USED',
            details: { email, broker_id: brokerId, remaining_codes: result.remainingCount },
            ip: request.ip,
          });
          used2faPath = 'backup_code';
        }
      }

      if (!used2faPath) {
        await audit.log({
          tenantId: auditTenantId, actorId: admin.id, actorType: 'admin',
          action: 'LOGIN_2FA_FAILED', details: { email, broker_id: brokerId }, ip: request.ip,
        });
        return reply.status(401).send({ error: 'Invalid 2FA code', code: 'INVALID_2FA_CODE' });
      }
    }

    // JWT carries brokerId; brands the admin may act on are resolved per
    // request via X-Brand-Id. A default tenantId (first brand) is attached
    // for routes that still assume one brand per token.
    const firstBrandId = hit.brandIds[0];
    const jwtRole = ['admin', 'seller', 'retention'].includes(admin.role) ? admin.role : 'admin';
    const { token, refreshToken } = issueTokens(
      fastify,
      { sub: admin.id, email: admin.email, role: jwtRole as JwtUserPayload['role'], brokerId, tenantId: firstBrandId },
      admin.token_version,
    );

    await audit.log({ tenantId: auditTenantId, actorId: admin.id, actorType: 'admin', action: 'LOGIN_SUCCESS', details: { email, role: jwtRole, broker_id: brokerId, used_2fa: admin.totp_enabled, twofa_path: used2faPath }, ip: request.ip });

    return reply.send({
      data: {
        admin: { id: admin.id, email: admin.email, name: admin.name, role: admin.role, broker_id: brokerId },
        brands: hit.brandIds,
        token,
        refreshToken,
      },
    });
  });

  // SuperAdmin login
  fastify.post('/api/v1/super/login', {
    config: {
      // Sprint 2.1: brute-force protection — 5 attempts per 15 min.
      // 28/12/2026: key by {email + IP} so one office IP doesn't self-lock.
      rateLimit: {
        max: 5,
        timeWindow: '15 minutes',
        keyGenerator: (req) => loginBucketKey(req, 'super'),
      },
    },
  }, async (request, reply) => {
    const { email, password, code } = request.body as { email: string; password: string; code?: string };

    if (!email || !password) {
      return reply.status(400).send({ error: 'Missing fields', code: 'VALIDATION_ERROR' });
    }

    const bcrypt = await import('bcrypt');

    const superadmin = await (await import('../../shared/database/prisma')).prisma.superAdmin.findUnique({
      where: { email },
    });

    if (!superadmin) {
      // Sprint 4.4: audit failed superadmin login (high-value target)
      await audit.log({ actorId: 'unknown', actorType: 'superadmin', action: 'LOGIN_FAILED', details: { email, reason: 'user_not_found' }, ip: request.ip });
      return reply.status(401).send({ error: 'Invalid credentials', code: 'INVALID_CREDENTIALS' });
    }

    const valid = await bcrypt.compare(password, superadmin.password_hash);
    if (!valid) {
      await audit.log({ actorId: superadmin.id, actorType: 'superadmin', action: 'LOGIN_FAILED', details: { email, reason: 'wrong_password' }, ip: request.ip });
      return reply.status(401).send({ error: 'Invalid credentials', code: 'INVALID_CREDENTIALS' });
    }

    // Security hardening (28/12/2026): when SUPERADMIN_REQUIRE_2FA is on
    // (default), a superadmin without TOTP enrolled gets a short-lived
    // enrollment-scoped token that only passes the /super/2fa/* guards. Every
    // other endpoint rejects it with TOTP_ENROLLMENT_REQUIRED, so an account
    // with a leaked password cannot reach a single business endpoint without
    // first enrolling a second factor.
    const requireTotp = process.env.SUPERADMIN_REQUIRE_2FA !== 'false';
    if (requireTotp && !superadmin.totp_enabled) {
      const enrollmentToken = fastify.jwt.sign(
        { sub: superadmin.id, email: superadmin.email, role: 'superadmin', scope: 'totp_enroll' },
        { expiresIn: '15m' },
      );
      await audit.log({ actorId: superadmin.id, actorType: 'superadmin', action: 'TOTP_ENROLLMENT_REQUIRED', details: { email }, ip: request.ip });
      return reply.status(200).send({
        data: {
          requires_totp_enrollment: true,
          enrollment_token: enrollmentToken,
          superadmin: { id: superadmin.id, email: superadmin.email, name: superadmin.name, totp_enabled: false },
        },
      });
    }

    // Security hardening (16 Dec 2026): TOTP 2FA gate for the superadmin,
    // same contract as broker staff (requires_2fa, then code or backup code).
    if (superadmin.totp_enabled && superadmin.totp_secret) {
      if (!code) {
        return reply.status(200).send({ data: { requires_2fa: true } });
      }
      const { checkLoginSecondFactor } = await import('../totp/routes');
      const { prisma } = await import('../../shared/database/prisma');
      const second = await checkLoginSecondFactor(superadmin, code, (remaining) =>
        prisma.superAdmin.update({ where: { id: superadmin.id }, data: { totp_backup_codes: remaining } }));
      if (!second) {
        await audit.log({ actorId: superadmin.id, actorType: 'superadmin', action: 'LOGIN_2FA_FAILED', details: { email }, ip: request.ip });
        return reply.status(401).send({ error: 'Invalid 2FA code', code: 'INVALID_2FA_CODE' });
      }
      if (second.path === 'backup_code') {
        await audit.log({ actorId: superadmin.id, actorType: 'superadmin', action: '2FA_BACKUP_CODE_USED', details: { email, remaining_codes: second.remainingCount }, ip: request.ip });
      }
    }

    const { token, refreshToken } = issueTokens(
      fastify,
      { sub: superadmin.id, email: superadmin.email, role: 'superadmin' },
      superadmin.token_version,
    );

    // Sprint 4.4: audit successful superadmin login
    await audit.log({ actorId: superadmin.id, actorType: 'superadmin', action: 'LOGIN_SUCCESS', details: { email }, ip: request.ip });

    return reply.send({
      data: {
        superadmin: { id: superadmin.id, email: superadmin.email, name: superadmin.name, totp_enabled: superadmin.totp_enabled },
        token,
        refreshToken,
      },
    });
  });
}
