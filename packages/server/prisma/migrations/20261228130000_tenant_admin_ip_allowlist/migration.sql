-- White-label security (28/12/2026) — per-broker IP allowlist for the CRM
-- and admin surface. Comma-separated CIDRs; empty string (default) means
-- no restriction. Traders are never affected.

ALTER TABLE "tenants"
ADD COLUMN "admin_ip_allowlist" TEXT NOT NULL DEFAULT '';
