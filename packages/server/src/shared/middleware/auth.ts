import { FastifyRequest, FastifyReply } from 'fastify';

export interface JwtUserPayload {
  sub: string;
  email: string;
  role: 'trader' | 'admin' | 'seller' | 'retention' | 'superadmin';
  tenantId?: string;
  /**
   * Broker admin plane (28/12/2026). Staff tokens are scoped to a broker, not
   * a single brand — the token carries brokerId and the staff member may act
   * on any brand (tenantId) whose broker_id matches. Absent on trader and
   * superadmin tokens.
   */
  brokerId?: string;
  /**
   * Scope limits what this token can do. Absent = full access.
   * 'totp_enroll' = short-lived, only passes TOTP setup/verify guards; everything
   * else must 403. Issued when SUPERADMIN_REQUIRE_2FA is on and the account
   * has no TOTP enrolled yet.
   */
  scope?: 'totp_enroll';
}

declare module 'fastify' {
  interface FastifyRequest {
    userData?: JwtUserPayload;
  }
}

/**
 * Verify the JWT's scope matches the resolved request context.
 *
 * - Trader tokens carry a tenantId and may only act on that brand.
 * - Staff tokens (admin, seller, retention) carry a brokerId and may act on
 *   any brand whose broker_id matches. Prior to the broker admin plane
 *   (28/12/2026) staff tokens also carried tenantId and were brand-scoped;
 *   those older tokens still work — if brokerId is absent we fall back to
 *   the strict tenant match.
 * - SuperAdmin bypasses this check (no tenant claim).
 */
async function checkTenantMatch(decoded: JwtUserPayload, request: FastifyRequest): Promise<string | null> {
  if (decoded.role === 'superadmin') return null;
  const resolvedTenantId = request.tenantId;
  if (!resolvedTenantId) return null; // tenantResolver hasn't run, skip
  // Staff tokens with brokerId: the resolved brand must belong to the broker.
  if (decoded.brokerId && decoded.role !== 'trader') {
    const { prisma } = await import('../database/prisma');
    const brand = await prisma.tenant.findUnique({
      where: { id: resolvedTenantId },
      select: { broker_id: true },
    });
    if (!brand) return 'Brand not found';
    if (brand.broker_id !== decoded.brokerId) return 'Broker mismatch';
    return null;
  }
  if (!decoded.tenantId) return 'JWT missing tenantId claim';
  if (decoded.tenantId !== resolvedTenantId) return 'Tenant mismatch';
  return null;
}

export async function requireAuth(request: FastifyRequest, reply: FastifyReply) {
  try {
    const decoded = await request.jwtVerify() as JwtUserPayload;
    // Trader routes act on request.userData.sub as a user id: a staff or
    // superadmin token has no business here.
    if (decoded.role !== 'trader') {
      return reply.status(403).send({ error: 'Forbidden', code: 'TRADER_REQUIRED' });
    }
    const mismatch = await checkTenantMatch(decoded, request);
    if (mismatch) return reply.status(403).send({ error: mismatch, code: 'TENANT_MISMATCH' });
    request.userData = decoded;
  } catch {
    return reply.status(401).send({ error: 'Unauthorized', code: 'AUTH_REQUIRED' });
  }
}

type StaffRole = 'admin' | 'seller' | 'retention';

/**
 * Broker staff guard restricted to the given roles. Seller and retention used
 * to pass every staff route (requireAdmin accepted all three), which let a
 * CRM agent approve withdrawals, credit deposits or change spreads.
 */
export function requireStaffRole(...roles: StaffRole[]) {
  return async function staffRoleGuard(request: FastifyRequest, reply: FastifyReply) {
    try {
      const decoded = await request.jwtVerify() as JwtUserPayload;
      if (!(roles as string[]).includes(decoded.role)) {
        return reply.status(403).send({ error: 'Forbidden', code: roles.length === 1 && roles[0] === 'admin' ? 'BROKER_ADMIN_REQUIRED' : 'ADMIN_REQUIRED' });
      }
      const mismatch = await checkTenantMatch(decoded, request);
      if (mismatch) return reply.status(403).send({ error: mismatch, code: 'TENANT_MISMATCH' });
      // White-label security (28/12/2026) — a leaked admin/seller password is
      // useless when the holder cannot reach the back office from the broker's
      // own network. Checked here so every post-auth admin + CRM route picks
      // it up without having to opt in route by route. Loaded inline from
      // Prisma; the admin surface sees nowhere near enough traffic for this
      // to need a cache. 28/12/2026 (broker admin plane): the rule hangs off
      // the broker, not the brand — check brokerId first, fall back to
      // tenantId for legacy tokens.
      const { ipBlocked } = await import('./admin-ip-allowlist-check');
      const blocked = await ipBlocked(request, { brokerId: decoded.brokerId, tenantId: decoded.tenantId });
      if (blocked) return reply.status(403).send(blocked);
      request.userData = decoded;
    } catch {
      return reply.status(401).send({ error: 'Unauthorized', code: 'AUTH_REQUIRED' });
    }
  };
}

/** Any broker staff member (admin, seller, retention): CRM and self-service routes. */
export const requireAdmin = requireStaffRole('admin', 'seller', 'retention');

/** Broker admin only: money, configuration, billing, reports, back-office. */
export const requireBrokerAdmin = requireStaffRole('admin');

export async function requireSuperAdmin(request: FastifyRequest, reply: FastifyReply) {
  try {
    const decoded = await request.jwtVerify() as JwtUserPayload;
    if (decoded.role !== 'superadmin') {
      return reply.status(403).send({ error: 'Forbidden', code: 'SUPERADMIN_REQUIRED' });
    }
    if (decoded.scope === 'totp_enroll') {
      return reply.status(403).send({ error: 'Enroll TOTP first', code: 'TOTP_ENROLLMENT_REQUIRED' });
    }
    // Defense in depth: when SUPERADMIN_IP_ALLOWLIST is set, the first-hop
    // IP must match or we refuse. Empty = no restriction, same as before.
    const { superadminIpBlocked } = await import('./superadmin-ip-allowlist');
    const blocked = superadminIpBlocked(request);
    if (blocked) return reply.status(403).send(blocked);
    request.userData = decoded;
  } catch {
    return reply.status(401).send({ error: 'Unauthorized', code: 'AUTH_REQUIRED' });
  }
}

/**
 * Like requireSuperAdmin but also accepts an enrollment-scoped token. Only the
 * TOTP setup/verify/status routes mount this guard — everything else keeps the
 * stricter requireSuperAdmin.
 */
export async function requireSuperAdminOrEnroll(request: FastifyRequest, reply: FastifyReply) {
  try {
    const decoded = await request.jwtVerify() as JwtUserPayload;
    if (decoded.role !== 'superadmin') {
      return reply.status(403).send({ error: 'Forbidden', code: 'SUPERADMIN_REQUIRED' });
    }
    // Same IP allowlist as requireSuperAdmin — an attacker on the wrong
    // network should not reach the enrollment flow either.
    const { superadminIpBlocked } = await import('./superadmin-ip-allowlist');
    const blocked = superadminIpBlocked(request);
    if (blocked) return reply.status(403).send(blocked);
    request.userData = decoded;
  } catch {
    return reply.status(401).send({ error: 'Unauthorized', code: 'AUTH_REQUIRED' });
  }
}
