-- Option C broker/brand model (28/12/2026).
-- Introduces a `brokers` parent table and a `tenants.broker_id` FK so the
-- superadmin UI can group sibling brands under one broker. For every tenant
-- that currently exists we create a 1:1 broker so nothing orphans — the
-- wizard will write grouped brokers going forward.

CREATE TABLE "brokers" (
  "id"         TEXT NOT NULL,
  "name"       TEXT NOT NULL,
  "slug"       TEXT NOT NULL,
  "config"     TEXT NOT NULL DEFAULT '{}',
  "is_active"  BOOLEAN NOT NULL DEFAULT true,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "brokers_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "brokers_slug_key" ON "brokers"("slug");

ALTER TABLE "tenants" ADD COLUMN "broker_id" TEXT;
CREATE INDEX "tenants_broker_id_idx" ON "tenants"("broker_id");

ALTER TABLE "tenants"
  ADD CONSTRAINT "tenants_broker_id_fkey"
  FOREIGN KEY ("broker_id") REFERENCES "brokers"("id")
  ON DELETE SET NULL ON UPDATE CASCADE;

-- Backfill: one broker per existing tenant, slug suffixed with '_brk' to
-- avoid colliding with the tenant's own slug. gen_random_uuid() is in the
-- pgcrypto extension that ships with Postgres 13+ and is already enabled.
INSERT INTO "brokers" ("id", "name", "slug", "config", "is_active", "created_at", "updated_at")
SELECT
  gen_random_uuid()::text,
  t."name",
  t."slug" || '_brk',
  '{}',
  t."is_active",
  t."created_at",
  t."updated_at"
FROM "tenants" t
WHERE t."broker_id" IS NULL;

UPDATE "tenants" t
SET "broker_id" = b."id"
FROM "brokers" b
WHERE b."slug" = t."slug" || '_brk' AND t."broker_id" IS NULL;
