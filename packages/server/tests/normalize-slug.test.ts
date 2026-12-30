import { describe, it, expect } from 'vitest';
import { normalizeSlug } from '../src/modules/tenants/routes';

/**
 * Slugs land in hostnames (`<slug>.${BROKER_ADMIN_ROOT}`) since 30/12/2026.
 * `_` is not a valid DNS label char, so the generator must produce kebab-case
 * only. This file pins the behaviour against the UL Group regression
 * (name "UL Group" → "ul_group" → unresolvable host → Traefik 404).
 */
describe('normalizeSlug — DNS-safe kebab-case', () => {
  it('replaces whitespace with hyphen', () => {
    expect(normalizeSlug('UL Group')).toBe('ul-group');
    expect(normalizeSlug('Alpha  FX')).toBe('alpha-fx');
  });

  it('does not produce underscores', () => {
    expect(normalizeSlug('Alpha FX')).not.toContain('_');
    expect(normalizeSlug('A_B_C')).toBe('a-b-c');
  });

  it('strips non-ascii-alphanumeric and extra punctuation', () => {
    expect(normalizeSlug('Acme & Co.')).toBe('acme-co');
    expect(normalizeSlug('café paris')).toBe('caf-paris');
    expect(normalizeSlug('x/y\\z')).toBe('x-y-z');
  });

  it('collapses runs and trims boundary hyphens', () => {
    expect(normalizeSlug('   Acme   ')).toBe('acme');
    expect(normalizeSlug('--Acme--')).toBe('acme');
    expect(normalizeSlug('a---b')).toBe('a-b');
  });

  it('preserves alphanumerics and lowercases', () => {
    expect(normalizeSlug('HD-Group26')).toBe('hd-group26');
    expect(normalizeSlug('fx42')).toBe('fx42');
  });

  it('produces a value that passes the hostname label regex', () => {
    const hostnameLabel = /^[a-z0-9]([a-z0-9-]*[a-z0-9])?$/;
    for (const name of ['UL Group', 'Acme & Co.', 'HD-Group 26', 'alpha_fx']) {
      expect(normalizeSlug(name)).toMatch(hostnameLabel);
    }
  });
});
