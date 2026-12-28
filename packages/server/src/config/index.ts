import { z } from 'zod';

const envSchema = z.object({
  DATABASE_URL: z.string().min(1),
  REDIS_URL: z.string().optional().default(''),
  JWT_SECRET: z.string().min(16),
  JWT_REFRESH_SECRET: z.string().min(16),
  PORT: z.coerce.number().default(5500),
  HOST: z.string().default('0.0.0.0'),
  NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
  LIVE_RATES_API_KEY: z.string().optional().default(''),
  // Sprint 2.2: CORS whitelist (comma-separated). In dev, * allows any origin.
  CORS_ALLOWED_ORIGINS: z.string().optional().default('*'),
  // Sprint 2.4: encryption key (hex 32 bytes / 64 chars) for AES-256-GCM
  ENCRYPTION_KEY: z.string().optional().default(''),
  // Sprint 4.5: bearer token to access /metrics. Empty = open in dev, denied in prod.
  METRICS_AUTH_TOKEN: z.string().optional().default(''),
  // Phase 2.2: Stripe billing (optional — without a key, invoices stay manual)
  STRIPE_SECRET_KEY: z.string().optional().default(''),
  STRIPE_WEBHOOK_SECRET: z.string().optional().default(''),
  BILLING_GRACE_DAYS: z.coerce.number().int().min(0).default(7),
  // Broker admin plane (28/12/2026). Root host used by the wizard as a
  // default suffix for new brokers' admin_domain, e.g. "tradex-ops.io" turns
  // broker slug "alphafx" into "alphafx.tradex-ops.io". The superadmin can
  // override with a custom domain per broker. Empty = the wizard requires a
  // custom admin_domain to be supplied at creation.
  BROKER_ADMIN_ROOT: z.string().optional().default(''),
});

function loadConfig() {
  const result = envSchema.safeParse(process.env);
  if (!result.success) {
    console.error('Invalid environment variables:', result.error.flatten().fieldErrors);
    process.exit(1);
  }
  return result.data;
}

export const config = loadConfig();
export type Config = z.infer<typeof envSchema>;
