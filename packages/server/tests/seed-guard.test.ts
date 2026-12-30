import { describe, it, expect } from 'vitest';
import { isSeedAllowed } from '../src/seed-guard';

describe('seed guard', () => {
  it('allows seeding in development', () => {
    expect(isSeedAllowed({ NODE_ENV: 'development' }).allowed).toBe(true);
  });

  it('allows seeding in test', () => {
    expect(isSeedAllowed({ NODE_ENV: 'test' }).allowed).toBe(true);
  });

  it('allows seeding when NODE_ENV is unset', () => {
    expect(isSeedAllowed({}).allowed).toBe(true);
  });

  it('refuses seeding in production', () => {
    const r = isSeedAllowed({ NODE_ENV: 'production' });
    expect(r.allowed).toBe(false);
    expect(r.reason).toMatch(/NODE_ENV=production/);
    expect(r.reason).toMatch(/ALLOW_PRODUCTION_SEED/);
  });

  it('allows seeding in production when override is explicit', () => {
    expect(
      isSeedAllowed({ NODE_ENV: 'production', ALLOW_PRODUCTION_SEED: 'true' }).allowed,
    ).toBe(true);
  });

  it('keeps refusing in production if override is anything but the literal "true"', () => {
    for (const v of ['1', 'yes', 'TRUE', 'True', '']) {
      expect(
        isSeedAllowed({ NODE_ENV: 'production', ALLOW_PRODUCTION_SEED: v }).allowed,
      ).toBe(false);
    }
  });
});
