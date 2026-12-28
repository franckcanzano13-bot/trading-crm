-- Broker admin plane (28/12/2026). Admin and commercial staff log in once at
-- the broker's dedicated admin_domain and see ALL brands under that broker.
-- Hoists admin_ip_allowlist from tenants to brokers (one rule per broker,
-- not per brand). Hard backfill: one broker_admin per broker from the first
-- tenant_admin of its first brand; the rest are deleted.

-- 1. New columns on brokers.
ALTER TABLE "brokers"
  ADD COLUMN "admin_domain"       TEXT NOT NULL DEFAULT '',
  ADD COLUMN "admin_ip_allowlist" TEXT NOT NULL DEFAULT '';

-- admin_domain is globally unique (per-broker host) when non-empty. Partial
-- unique index so the shared empty-string default does not collide while
-- brokers are migrated in.
CREATE UNIQUE INDEX "brokers_admin_domain_key"
  ON "brokers"("admin_domain")
  WHERE "admin_domain" <> '';

-- 2. broker_admins table.
CREATE TABLE "broker_admins" (
  "id"                TEXT NOT NULL,
  "broker_id"         TEXT NOT NULL,
  "email"             TEXT NOT NULL,
  "password_hash"     TEXT NOT NULL,
  "name"              TEXT NOT NULL,
  "role"              TEXT NOT NULL DEFAULT 'admin',
  "is_active"         BOOLEAN NOT NULL DEFAULT true,
  "totp_secret"       TEXT NOT NULL DEFAULT '',
  "totp_enabled"      BOOLEAN NOT NULL DEFAULT false,
  "totp_backup_codes" TEXT NOT NULL DEFAULT '',
  "token_version"     INTEGER NOT NULL DEFAULT 0,
  "permissions"       TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  "created_at"        TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at"        TIMESTAMP(3) NOT NULL,
  CONSTRAINT "broker_admins_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "broker_admins_broker_id_email_key"
  ON "broker_admins"("broker_id", "email");

ALTER TABLE "broker_admins"
  ADD CONSTRAINT "broker_admins_broker_id_fkey"
  FOREIGN KEY ("broker_id") REFERENCES "brokers"("id")
  ON DELETE CASCADE ON UPDATE CASCADE;

-- 3. Hoist admin_ip_allowlist from tenants to brokers. For each broker, pick
-- the first non-empty allowlist among its brands (ordered by tenant.created_at).
-- This keeps any rule the superadmin set via PR #153.
UPDATE "brokers" b
SET "admin_ip_allowlist" = COALESCE(
  (
    SELECT t."admin_ip_allowlist"
    FROM "tenants" t
    WHERE t."broker_id" = b."id"
      AND COALESCE(t."admin_ip_allowlist", '') <> ''
    ORDER BY t."created_at" ASC
    LIMIT 1
  ),
  ''
);

-- 4. Hard backfill of broker_admins: one row per broker, taken from the
-- earliest tenant_admin of the broker's earliest brand. Any other
-- tenant_admins of this broker are dropped as part of this migration — the
-- superadmin chose "hard migration" so duplicates do not survive.
INSERT INTO "broker_admins" (
  "id", "broker_id", "email", "password_hash", "name", "role", "is_active",
  "totp_secret", "totp_enabled", "totp_backup_codes", "token_version",
  "permissions", "created_at", "updated_at"
)
SELECT
  gen_random_uuid()::text,
  b."id",
  ta."email",
  ta."password_hash",
  ta."name",
  ta."role",
  ta."is_active",
  ta."totp_secret",
  ta."totp_enabled",
  ta."totp_backup_codes",
  ta."token_version",
  ta."permissions",
  ta."created_at",
  CURRENT_TIMESTAMP
FROM "brokers" b
INNER JOIN LATERAL (
  SELECT ta2.*
  FROM "tenant_admins" ta2
  INNER JOIN "tenants" t ON t."id" = ta2."tenant_id" AND t."broker_id" = b."id"
  ORDER BY t."created_at" ASC, ta2."created_at" ASC
  LIMIT 1
) ta ON TRUE
WHERE NOT EXISTS (
  SELECT 1 FROM "broker_admins" ba WHERE ba."broker_id" = b."id"
);

-- 5. Drop the now-legacy tenant_admins rows. We do NOT drop the table itself
-- so the audit trail and rollback window stay intact — a future migration
-- can archive and drop it once the broker admin plane has run a while.
DELETE FROM "tenant_admins";
