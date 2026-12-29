/**
 * Security hardening (16 Dec 2026) — access and refresh tokens.
 *
 * Before: access (4 h) and refresh (7 d) tokens were the same JWT signed with
 * JWT_SECRET. A refresh token worked as an access token for 7 days, any access
 * token could be refreshed forever, JWT_REFRESH_SECRET was never used, and no
 * session could be revoked.
 *
 * Now:
 * - Access tokens are signed with JWT_SECRET (unchanged claims).
 * - Refresh tokens are signed with JWT_REFRESH_SECRET and carry `typ` and the
 *   principal's `ver` (token_version). They cannot pass an access-token guard,
 *   and an access token cannot be refreshed.
 * - On refresh the principal is reloaded: a blocked user, a deactivated admin
 *   or a bumped token_version (password reset, block, logout-everywhere) makes
 *   the refresh token invalid. Access tokens already issued stay valid until
 *   they expire (at most 4 h).
 */
import { FastifyInstance } from 'fastify';
import { config } from '../../config';
import { prisma } from '../database/prisma';
import type { JwtUserPayload } from '../middleware/auth';

export const ACCESS_TOKEN_TTL = '4h';
export const REFRESH_TOKEN_TTL = '7d';

export type TokenRole = JwtUserPayload['role'];

export interface TokenSubject {
  sub: string;
  email: string;
  role: TokenRole;
  tenantId?: string;
  brokerId?: string;
}

interface RefreshClaims extends TokenSubject {
  typ: 'refresh';
  ver: number;
}

/** Issue an access + refresh pair for a principal whose token_version is `ver`. */
export function issueTokens(fastify: FastifyInstance, subject: TokenSubject, ver: number) {
  const claims: TokenSubject = { sub: subject.sub, email: subject.email, role: subject.role };
  if (subject.tenantId) claims.tenantId = subject.tenantId;
  if (subject.brokerId) claims.brokerId = subject.brokerId;
  const token = fastify.jwt.sign({ ...claims }, { expiresIn: ACCESS_TOKEN_TTL });
  const refreshToken = fastify.jwt.sign(
    { ...claims, typ: 'refresh', ver } satisfies RefreshClaims,
    { key: config.JWT_REFRESH_SECRET, expiresIn: REFRESH_TOKEN_TTL },
  );
  return { token, refreshToken };
}

interface PrincipalState {
  active: boolean;
  version: number;
  email: string;
  tenantId?: string;
  brokerId?: string;
}

/** Current state of the principal a token was issued to, or null if it no longer exists. */
export async function loadPrincipal(role: TokenRole, sub: string): Promise<PrincipalState | null> {
  if (role === 'trader') {
    const u = await prisma.user.findUnique({ where: { id: sub }, select: { status: true, token_version: true, email: true, tenant_id: true } });
    return u ? { active: u.status !== 'BLOCKED', version: u.token_version, email: u.email, tenantId: u.tenant_id } : null;
  }
  if (role === 'superadmin') {
    const s = await prisma.superAdmin.findUnique({ where: { id: sub }, select: { token_version: true, email: true } });
    return s ? { active: true, version: s.token_version, email: s.email } : null;
  }
  // Broker admin plane (28/12/2026) — admin/seller/retention live in
  // broker_admins. tenant_admins was drained by #155's migration and dropped
  // by its follow-up; "admin" refresh still resolves to a broker_admin row.
  const a = await prisma.brokerAdmin.findUnique({ where: { id: sub }, select: { is_active: true, token_version: true, email: true, broker_id: true, role: true } });
  if (!a) return null;
  const roleStillValid = a.role === role || (role === 'admin' && !['seller', 'retention'].includes(a.role));
  // Default tenantId attached at issue = broker's first brand, which keeps
  // the trader-brand check on refresh honest; staff routes rely on brokerId.
  const firstBrand = await prisma.tenant.findFirst({ where: { broker_id: a.broker_id, is_active: true }, orderBy: { created_at: 'asc' }, select: { id: true } });
  return { active: a.is_active && roleStillValid, version: a.token_version, email: a.email, tenantId: firstBrand?.id, brokerId: a.broker_id };
}

/**
 * Verify a refresh token and return a fresh pair, or null if it is invalid,
 * expired, revoked, or belongs to a blocked/deactivated principal.
 */
export async function rotateRefreshToken(fastify: FastifyInstance, refreshToken: string) {
  let claims: RefreshClaims;
  try {
    claims = fastify.jwt.verify<RefreshClaims>(refreshToken, { key: config.JWT_REFRESH_SECRET });
  } catch {
    return null;
  }
  if (claims.typ !== 'refresh' || typeof claims.ver !== 'number') return null;

  const principal = await loadPrincipal(claims.role, claims.sub);
  if (!principal || !principal.active || principal.version !== claims.ver) return null;
  if (claims.tenantId && principal.tenantId && claims.tenantId !== principal.tenantId) return null;

  return issueTokens(fastify, { sub: claims.sub, email: principal.email, role: claims.role, tenantId: claims.tenantId ?? principal.tenantId, brokerId: claims.brokerId ?? principal.brokerId }, principal.version);
}

/** Revoke every refresh token of a principal (password reset, block, logout everywhere). */
export async function revokeSessions(role: TokenRole, sub: string): Promise<void> {
  const data = { token_version: { increment: 1 } };
  if (role === 'trader') await prisma.user.update({ where: { id: sub }, data });
  else if (role === 'superadmin') await prisma.superAdmin.update({ where: { id: sub }, data });
  else await prisma.brokerAdmin.update({ where: { id: sub }, data });
}
