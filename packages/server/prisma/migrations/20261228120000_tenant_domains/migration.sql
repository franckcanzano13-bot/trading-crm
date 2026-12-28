-- Phase 2a white-label (28/12/2026) — custom domains per broker.
-- Each broker may serve its platform on any number of its own domains.
-- Tenant.domain remains as the primary domain for backward compatibility;
-- tenant_domains is the authoritative list used by host->tenant resolution
-- and dynamic CORS. Every existing tenant gets its current domain seeded as
-- a primary + active row so the resolver keeps matching after this ships.

CREATE TABLE "tenant_domains" (
    "id"              TEXT NOT NULL,
    "tenant_id"       TEXT NOT NULL,
    "domain"          TEXT NOT NULL,
    "is_primary"      BOOLEAN NOT NULL DEFAULT false,
    "status"          TEXT NOT NULL DEFAULT 'pending',
    "dns_verified_at" TIMESTAMP(3),
    "created_at"      TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "tenant_domains_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "tenant_domains_domain_key" ON "tenant_domains"("domain");
CREATE INDEX "tenant_domains_tenant_id_idx" ON "tenant_domains"("tenant_id");
CREATE INDEX "tenant_domains_status_idx" ON "tenant_domains"("status");

ALTER TABLE "tenant_domains"
    ADD CONSTRAINT "tenant_domains_tenant_id_fkey"
    FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Seed one row per existing tenant with its current primary domain, already
-- active (DNS is obviously working since they are already serving traffic).
INSERT INTO "tenant_domains" ("id", "tenant_id", "domain", "is_primary", "status", "dns_verified_at")
SELECT gen_random_uuid()::text, id, domain, true, 'active', CURRENT_TIMESTAMP
FROM "tenants"
WHERE domain IS NOT NULL AND domain <> '';
