import { FastifyRequest, FastifyReply } from 'fastify';

export interface JwtUserPayload {
  sub: string;
  email: string;
  role: 'trader' | 'admin' | 'seller' | 'retention' | 'superadmin';
  tenantId?: string;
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
 * Verify the JWT tenant claim matches the resolved request tenant.
 * Prevents cross-tenant escalation where an admin of tenant A sends
 * X-Tenant-ID: B and accesses tenant B data.
 *
 * SuperAdmin bypasses this check (no tenantId in their JWT).
 */
function checkTenantMatch(decoded: JwtUserPayload, request: FastifyRequest): string | null {
  if (decoded.role === 'superadmin') return null;
  const resolvedTenantId = request.tenantId;
  if (!resolvedTenantId) return null; // tenantResolver hasn't run, skip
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
    const mismatch = checkTenantMatch(decoded, request);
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
      const mismatch = checkTenantMatch(decoded, request);
      if (mismatch) return reply.status(403).send({ error: mismatch, code: 'TENANT_MISMATCH' });
      // White-label security (28/12/2026) — a leaked admin/seller password is
      // useless when the holder cannot reach the back office from the broker's
      // own network. Checked here so every post-auth admin + CRM route picks
      // it up without having to opt in route by route. Loaded inline from
      // Prisma; the admin surface sees nowhere near enough traffic for this
      // to need a cache.
      const { ipBlocked } = await import('./admin-ip-allowlist-check');
      const blocked = await ipBlocked(request, decoded.tenantId);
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
    request.userData = decoded;
  } catch {
    return reply.status(401).send({ error: 'Unauthorized', code: 'AUTH_REQUIRED' });
  }
}
