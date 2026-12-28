/**
 * White-label security (28/12/2026) — enforce `tenants.admin_ip_allowlist` on
 * the broker-staff surface (admin login, CRM, admin APIs). Traders are never
 * affected; this middleware runs only on routes that a broker's own staff
 * uses, so a leaked admin password from outside the office is useless.
 *
 * Empty allowlist → no restriction (every broker starts this way until the
 * SuperAdmin fills it in). Non-empty → the request's first-hop IP must match
 * one of the listed CIDRs or the request is refused with 403.
 */
import type { FastifyRequest, FastifyReply } from 'fastify';

/** "192.168.1.5" → 3232235781, or null if the input isn't a valid IPv4. */
function ipv4ToNum(ip: string): number | null {
  const parts = ip.split('.');
  if (parts.length !== 4) return null;
  let n = 0;
  for (const p of parts) {
    const x = Number(p);
    if (!Number.isInteger(x) || x < 0 || x > 255 || String(x) !== p) return null;
    n = n * 256 + x;
  }
  return n >>> 0;
}

/** True when `ip` is in the CIDR block. Bare IP → implicit /32. IPv4 only. */
export function ipMatchesCidr(ip: string, cidr: string): boolean {
  const trimmed = cidr.trim();
  if (!trimmed) return false;
  const [netAddr, bitsStr] = trimmed.split('/');
  const bits = bitsStr === undefined ? 32 : Number(bitsStr);
  if (!Number.isInteger(bits) || bits < 0 || bits > 32) return false;
  const a = ipv4ToNum(ip);
  const b = ipv4ToNum(netAddr);
  if (a === null || b === null) return false;
  if (bits === 0) return true;
  const mask = (~0 << (32 - bits)) >>> 0;
  return (a & mask) === (b & mask);
}

/** Space / comma separated CIDR list → trimmed non-empty tokens. */
export function parseAllowlist(raw: string | null | undefined): string[] {
  if (!raw) return [];
  return raw.split(/[,\s]+/).map((s) => s.trim()).filter(Boolean);
}

/** True when every token in `raw` looks like a valid IPv4 CIDR. */
export function isValidAllowlist(raw: string): boolean {
  const list = parseAllowlist(raw);
  for (const c of list) {
    const [addr, bitsStr] = c.split('/');
    if (!ipv4ToNum(addr)) return false;
    if (bitsStr !== undefined) {
      const bits = Number(bitsStr);
      if (!Number.isInteger(bits) || bits < 0 || bits > 32) return false;
    }
  }
  return true;
}

/**
 * Extract the caller's real IP. Behind Traefik, `request.ip` is the
 * edge-proxy container; the real client address sits at the head of
 * `X-Forwarded-For` (CLAUDE.md rule: trust only the first hop).
 */
export function clientIpOf(request: FastifyRequest): string {
  const xff = request.headers['x-forwarded-for'];
  const header = Array.isArray(xff) ? xff[0] : xff;
  if (typeof header === 'string' && header.length > 0) {
    return header.split(',')[0].trim();
  }
  return request.ip || '';
}

/**
 * Route-level pre-handler. Looks up the tenant that `request` resolves to and
 * refuses the call when the caller's IP sits outside the admin allowlist.
 * The tenant is identified via (a) `request.tenantId` populated by the
 * tenantResolver or (b) an explicit tenant id in the body for pre-auth flows
 * such as `/admin/login`.
 */
export function enforceAdminIpAllowlist(getAllowlist: (req: FastifyRequest) => Promise<string | null>) {
  return async function (request: FastifyRequest, reply: FastifyReply) {
    const raw = await getAllowlist(request);
    const list = parseAllowlist(raw);
    if (list.length === 0) return;
    const ip = clientIpOf(request);
    for (const cidr of list) {
      if (ipMatchesCidr(ip, cidr)) return;
    }
    return reply.status(403).send({
      error: 'Your IP is not allowed to reach this broker\'s back office',
      code: 'ADMIN_IP_NOT_ALLOWED',
    });
  };
}
