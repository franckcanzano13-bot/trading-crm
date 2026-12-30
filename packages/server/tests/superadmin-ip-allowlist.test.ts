import { describe, it, expect } from 'vitest';
import { checkSuperadminIp } from '../src/shared/middleware/superadmin-ip-allowlist';

describe('checkSuperadminIp', () => {
  it('allows every IP when the allowlist is empty, null or undefined', () => {
    for (const raw of ['', null, undefined, '   ']) {
      const r = checkSuperadminIp(raw, '203.0.113.5');
      expect(r.allowed).toBe(true);
      expect(r.error).toBeUndefined();
    }
  });

  it('allows an IP that matches a /32 single host', () => {
    const r = checkSuperadminIp('203.0.113.5', '203.0.113.5');
    expect(r.allowed).toBe(true);
  });

  it('allows an IP inside a wider CIDR', () => {
    const r = checkSuperadminIp('203.0.113.0/24', '203.0.113.200');
    expect(r.allowed).toBe(true);
  });

  it('allows an IP that matches one of several CIDRs', () => {
    const r = checkSuperadminIp('10.0.0.0/8, 203.0.113.0/24', '203.0.113.77');
    expect(r.allowed).toBe(true);
  });

  it('refuses an IP outside every CIDR with the SUPERADMIN_IP_NOT_ALLOWED code', () => {
    const r = checkSuperadminIp('203.0.113.0/24', '198.51.100.1');
    expect(r.allowed).toBe(false);
    expect(r.error?.code).toBe('SUPERADMIN_IP_NOT_ALLOWED');
  });

  it('ignores malformed tokens instead of allowing them through', () => {
    const r = checkSuperadminIp('not-a-cidr, 203.0.113.0/24', '203.0.113.5');
    // Malformed is skipped (ipMatchesCidr returns false) — only the valid
    // 203.0.113.0/24 is honoured, so an in-range IP still passes.
    expect(r.allowed).toBe(true);

    const r2 = checkSuperadminIp('not-a-cidr', '203.0.113.5');
    // When ALL tokens are malformed, there is no matching CIDR → refuse.
    expect(r2.allowed).toBe(false);
  });
});
