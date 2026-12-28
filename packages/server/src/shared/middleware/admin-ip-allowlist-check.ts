/**
 * Thin wrapper around admin-ip-allowlist that reads the broker's allowlist
 * from Prisma and returns either null (allowed / no restriction) or the
 * error body to send back. Split out of auth.ts to avoid a circular import
 * between auth.ts and the Prisma client's generated module.
 */
import type { FastifyRequest } from 'fastify';
import { prisma } from '../database/prisma';
import { parseAllowlist, ipMatchesCidr, clientIpOf } from './admin-ip-allowlist';

/**
 * Check whether `request.ip` is allowed to reach the admin/CRM surface for
 * the given broker. Accepts either a brokerId directly (preferred, matches
 * the broker-plane model) or a tenantId (legacy — resolves to its broker).
 * Passing neither returns null (allow).
 */
export async function ipBlocked(
  request: FastifyRequest,
  scope: { brokerId?: string; tenantId?: string } | string | undefined,
): Promise<{ error: string; code: string } | null> {
  // Back-compat: a bare tenantId string still works for the few callers that
  // haven't moved to the broker plane yet.
  const resolved = typeof scope === 'string' ? { tenantId: scope } : (scope ?? {});
  let allowlist = '';

  if (resolved.brokerId) {
    const broker = await prisma.broker.findUnique({
      where: { id: resolved.brokerId },
      select: { admin_ip_allowlist: true },
    });
    allowlist = broker?.admin_ip_allowlist ?? '';
  } else if (resolved.tenantId) {
    // Legacy path: look up broker through the tenant.
    const tenant = await prisma.tenant.findUnique({
      where: { id: resolved.tenantId },
      select: { broker: { select: { admin_ip_allowlist: true } }, admin_ip_allowlist: true },
    });
    allowlist = tenant?.broker?.admin_ip_allowlist ?? tenant?.admin_ip_allowlist ?? '';
  } else {
    return null;
  }

  const list = parseAllowlist(allowlist);
  if (list.length === 0) return null;
  const ip = clientIpOf(request);
  for (const cidr of list) {
    if (ipMatchesCidr(ip, cidr)) return null;
  }
  return {
    error: "Your IP is not allowed to reach this broker's back office",
    code: 'ADMIN_IP_NOT_ALLOWED',
  };
}
