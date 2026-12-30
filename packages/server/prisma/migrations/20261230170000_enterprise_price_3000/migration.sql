-- 30 Dec 2026 — bump the Enterprise plan to $3000/mo on production.
-- Data-only migration: the schema is unchanged. Idempotent (price_cents
-- is checked against the old value), and a no-op for fresh installs
-- where the Enterprise row does not yet exist (seed.ts seeds it with
-- the new price straight away).
UPDATE "plans"
   SET "price_cents" = 300000,
       "updated_at"  = NOW()
 WHERE "name" = 'Enterprise'
   AND "price_cents" = 99900;
