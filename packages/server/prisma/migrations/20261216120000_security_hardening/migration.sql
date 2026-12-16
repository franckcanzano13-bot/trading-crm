-- Security hardening (16 Dec 2026)
-- 1. token_version on every principal: refresh tokens carry it, and bumping it
--    revokes all of a principal's sessions (password reset, block, logout).
-- 2. TOTP 2FA for superadmins, same columns as tenant_admins.
ALTER TABLE "users" ADD COLUMN "token_version" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "tenant_admins" ADD COLUMN "token_version" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "superadmins" ADD COLUMN "token_version" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "superadmins" ADD COLUMN "totp_secret" TEXT NOT NULL DEFAULT '';
ALTER TABLE "superadmins" ADD COLUMN "totp_enabled" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "superadmins" ADD COLUMN "totp_backup_codes" TEXT NOT NULL DEFAULT '';
