import { FastifyInstance, FastifyRequest } from 'fastify';
import { getTradingSettings } from '../../shared/trading-settings';
import { prisma } from '../../shared/database/prisma';
import bcrypt from 'bcrypt';
import { RegisterSchema, LoginSchema, BCRYPT_SALT_ROUNDS, TERMS_VERSION } from '@tradexlabel/shared';
import { tenantResolver } from '../../shared/middleware/tenant-resolver';
import { requireAuth, JwtUserPayload } from '../../shared/middleware/auth';
import { issueTokens, rotateRefreshToken, revokeSessions } from '../../shared/auth/tokens';
import { audit } from '../../shared/audit';
import { serializeBigInt, logger } from '../../shared/utils/index';
import { checkUserQuota, auditQuotaHit, quotaMessages } from '../../shared/quotas';
import { issueEmailVerification, tenantRequiresEmailVerification } from './email-verification';

export async function authRoutes(fastify: FastifyInstance) {
  // Register
  fastify.post('/api/v1/auth/register', {
    preHandler: [tenantResolver],
    config: {
      // Phase 1.2: registration was unlimited — 5 accounts / hour / IP.
      rateLimit: { max: 5, timeWindow: '1 hour' },
    },
  }, async (request, reply) => {
    const parsed = RegisterSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.status(400).send({ error: 'Validation failed', code: 'VALIDATION_ERROR', details: parsed.error.flatten() });
    }

    const { email, password, name } = parsed.data;
    const tq = request.tenantQuery!;

    const existing = await tq.findUserByEmail(email);
    if (existing) {
      return reply.status(409).send({ error: 'Email already registered', code: 'EMAIL_EXISTS' });
    }

    // Phase 1.3: plan quota (max_users). No subscription → unlimited.
    const quota = await checkUserQuota(request.tenantId!);
    if (!quota.ok) {
      await auditQuotaHit({ tenantId: request.tenantId!, kind: 'users', check: quota, ip: request.ip });
      return reply.status(403).send({ error: quotaMessages.users(quota), code: 'PLAN_LIMIT_USERS' });
    }

    const passwordHash = await bcrypt.hash(password, BCRYPT_SALT_ROUNDS);
    // Phase 1.13: the schema already refused the request without accept_terms === true.
    const user = await tq.createUser({ email, password_hash: passwordHash, name, terms_accepted_at: new Date(), terms_version: TERMS_VERSION });

    // Create default trading account. Broker admin can preset the default
    // account currency (USD or EUR) on broker_configs.default_currency.
    const settings = await getTradingSettings(request.tenantId!);
    const brokerConfig = await prisma.brokerConfig.findUnique({
      where: { tenant_id: request.tenantId! },
      select: { default_currency: true },
    });
    const currency = brokerConfig?.default_currency === 'EUR' ? 'EUR' : 'USD';
    const account = await tq.createAccount(user.id, { leverage: settings.default_leverage, currency });

    // Phase 1.2: confirmation email (24 h link), only for brokers that turned
    // it on in tenant.config (off by default since 17 Dec 2026). Trading
    // stays locked until the address is confirmed.
    const verificationRequired = tenantRequiresEmailVerification(request.tenantConfig);
    if (verificationRequired) {
      await issueEmailVerification({ tenantId: request.tenantId!, userId: user.id, email: user.email, name: user.name, ip: request.ip });
    }

    const { token, refreshToken } = issueTokens(
      fastify,
      { sub: user.id, email: user.email, role: 'trader', tenantId: request.tenantId },
      user.token_version,
    );

    logger.info({ userId: user.id, tenant: request.tenantSlug }, 'User registered');

    return reply.status(201).send({
      data: {
        user: { id: user.id, email: user.email, name: user.name },
        account: serializeBigInt(account),
        token,
        refreshToken,
        email_verification_required: verificationRequired,
      },
    });
  });

  // Login
  fastify.post('/api/v1/auth/login', {
    preHandler: [tenantResolver],
    config: {
      // Sprint 2.1: brute-force protection — 5 attempts per 15 min.
      // 28/12/2026: key by {email + IP} so one shared IP can't self-lock.
      rateLimit: {
        max: 5,
        timeWindow: '15 minutes',
        keyGenerator: (req: FastifyRequest) => {
          const body = (req.body ?? {}) as { email?: unknown };
          const email = typeof body.email === 'string' ? body.email.trim().toLowerCase().slice(0, 254) : 'anon';
          const xff = req.headers['x-forwarded-for'];
          const first = Array.isArray(xff) ? xff[0] : typeof xff === 'string' ? xff.split(',')[0] : '';
          const ip = (first && first.trim()) || req.ip || 'unknown';
          return `login:trader:${email}:${ip}`;
        },
      },
    },
  }, async (request, reply) => {
    const parsed = LoginSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.status(400).send({ error: 'Validation failed', code: 'VALIDATION_ERROR', details: parsed.error.flatten() });
    }

    const { email, password } = parsed.data;
    const tq = request.tenantQuery!;

    const user = await tq.findUserByEmail(email);
    if (!user) {
      return reply.status(401).send({ error: 'Invalid credentials', code: 'INVALID_CREDENTIALS' });
    }

    if (user.status === 'BLOCKED') {
      return reply.status(403).send({ error: 'Account blocked', code: 'ACCOUNT_BLOCKED' });
    }

    const valid = await bcrypt.compare(password, user.password_hash);
    if (!valid) {
      return reply.status(401).send({ error: 'Invalid credentials', code: 'INVALID_CREDENTIALS' });
    }

    const { token, refreshToken } = issueTokens(
      fastify,
      { sub: user.id, email: user.email, role: 'trader', tenantId: request.tenantId },
      user.token_version,
    );

    logger.info({ userId: user.id, tenant: request.tenantSlug }, 'User logged in');

    return reply.send({
      data: {
        user: { id: user.id, email: user.email, name: user.name },
        token,
        refreshToken,
        execution_mode: request.tenantExecutionMode || 'B_BOOK',
      },
    });
  });

  // Refresh token — security hardening: only a refresh token (separate secret,
  // carries token_version) can be exchanged, and only while the principal is
  // still active and has not revoked its sessions. Accepted in the body
  // ({ refreshToken }) or, for existing clients, as the Bearer token.
  fastify.post('/api/v1/auth/refresh', async (request, reply) => {
    const body = (request.body ?? {}) as { refreshToken?: unknown };
    const header = request.headers.authorization ?? '';
    const presented = typeof body.refreshToken === 'string' && body.refreshToken
      ? body.refreshToken
      : header.startsWith('Bearer ') ? header.slice(7) : '';
    const pair = presented ? await rotateRefreshToken(fastify, presented) : null;
    if (!pair) {
      return reply.status(401).send({ error: 'Invalid refresh token', code: 'INVALID_TOKEN' });
    }
    return reply.send({ data: pair });
  });

  // Logout everywhere — revokes every refresh token of the caller (trader,
  // broker staff or superadmin). Access tokens expire on their own (≤ 4 h).
  fastify.post('/api/v1/auth/logout-everywhere', async (request, reply) => {
    let decoded: JwtUserPayload;
    try {
      decoded = await request.jwtVerify() as JwtUserPayload;
    } catch {
      return reply.status(401).send({ error: 'Unauthorized', code: 'AUTH_REQUIRED' });
    }
    await revokeSessions(decoded.role, decoded.sub);
    await audit.log({
      tenantId: decoded.tenantId, actorId: decoded.sub,
      actorType: decoded.role,
      action: 'SESSIONS_REVOKED', target: `${decoded.role}:${decoded.sub}`, ip: request.ip,
    });
    return reply.send({ data: { revoked: true } });
  });

  // Get current user
  fastify.get('/api/v1/auth/me', {
    preHandler: [tenantResolver, requireAuth],
  }, async (request, reply) => {
    const tq = request.tenantQuery!;
    const user = await tq.findUserById(request.userData!.sub);
    if (!user) {
      return reply.status(404).send({ error: 'User not found', code: 'USER_NOT_FOUND' });
    }

    const account = await tq.findAccountByUserId(user.id);

    return reply.send({
      data: {
        email_verified: !!user.email_verified_at, // Phase 1.2
        user: { id: user.id, email: user.email, name: user.name, status: user.status, kyc_status: user.kyc_status, phone: user.phone, country: user.country, created_at: user.created_at },
        account: serializeBigInt(account),
        execution_mode: request.tenantExecutionMode || 'B_BOOK',
      },
    });
  });
}
