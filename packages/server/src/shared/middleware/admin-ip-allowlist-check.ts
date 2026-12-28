/**
 * Thin wrapper around admin-ip-allowlist that reads the broker's allowlist
 * from Prisma and returns either null (allowed / no restriction) or the
 * error body to send back. Split out of auth.ts to avoid a circular import
 * between auth.ts and the Prisma client's generated module.
 */
import type { FastifyRequest } from 'fastify';
import { prisma } from '../database/prisma';
import { parseAllowlist, ipMatchesCidr, clientIpOf } from './admin-ip-allowlist';

export async function ipBlocked(
  request: FastifyRequest,
  tenantId: string | undefined,
): Promise<{ error: string; code: string } | null> {
  if (!tenantId) return null;
  const tenant = await prisma.tenant.findUnique({
    where: { id: tenantId },
    select: { admin_ip_allowlist: true },
  });
  const list = parseAllowlist(tenant?.admin_ip_allowlist);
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
