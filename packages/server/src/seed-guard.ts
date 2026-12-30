export function isSeedAllowed(env: NodeJS.ProcessEnv = process.env): {
  allowed: boolean;
  reason?: string;
} {
  if (env.NODE_ENV === 'production' && env.ALLOW_PRODUCTION_SEED !== 'true') {
    return {
      allowed: false,
      reason:
        'Refusing to seed: NODE_ENV=production. This seed plants weak demo ' +
        'credentials (admin@demo.com/admin123, admin@dealer.com/dealer123, ' +
        'trader@demo.com/trader123) and would overwrite any rotated passwords. ' +
        'Set ALLOW_PRODUCTION_SEED=true to override (strongly discouraged).',
    };
  }
  return { allowed: true };
}
