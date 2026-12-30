/**
 * PR (30 Dec 2026) — defense in depth for the TradeXLabel platform owner's
 * surface (`requireSuperAdmin` guarded routes).
 *
 * The broker plane already has a per-broker IP allowlist stored on the
 * `brokers` row and read through `admin-ip-allowlist-check`. The
 * superadmin is global — there is no broker row to hang the CIDRs off — so
 * the allowlist lives in `process.env.SUPERADMIN_IP_ALLOWLIST` instead.
 *
 * Empty env var → no restriction (status quo). Non-empty → the caller's
 * first-hop IP must match one of the comma/space-separated CIDRs or the
 * request is refused with 403. The primitives (parse, cidr match, client
 * ip extraction) are reused from `admin-ip-allowlist` so the semantics
 * stay identical across both surfaces.
 */
import type { FastifyRequest } from 'fastify';
import { parseAllowlist, ipMatchesCidr, clientIpOf } from './admin-ip-allowlist';

export interface SuperAdminIpCheck {
  allowed: boolean;
  /** Present only when allowed is false, so it can be returned verbatim as the HTTP body. */
  error?: { error: string; code: string };
}

/**
 * Pure logic, suitable for unit tests. `rawAllowlist` is whatever
 * `process.env.SUPERADMIN_IP_ALLOWLIST` currently holds — null or ''
 * means "no restriction configured".
 */
export function checkSuperadminIp(
  rawAllowlist: string | null | undefined,
  ip: string,
): SuperAdminIpCheck {
  const list = parseAllowlist(rawAllowlist);
  if (list.length === 0) return { allowed: true };
  for (const cidr of list) {
    if (ipMatchesCidr(ip, cidr)) return { allowed: true };
  }
  return {
    allowed: false,
    error: {
      error: 'Your IP is not allowed to reach the TradeXLabel platform surface',
      code: 'SUPERADMIN_IP_NOT_ALLOWED',
    },
  };
}

/** Thin request-level wrapper that reads the env var. */
export function superadminIpBlocked(
  request: FastifyRequest,
): { error: string; code: string } | null {
  const check = checkSuperadminIp(process.env.SUPERADMIN_IP_ALLOWLIST ?? '', clientIpOf(request));
  return check.allowed ? null : check.error!;
}
