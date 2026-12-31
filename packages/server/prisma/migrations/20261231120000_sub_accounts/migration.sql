-- Sub-accounts (PR D.1)
--
-- Every user keeps exactly one default REAL account. Admin can add more
-- accounts of kind REAL, DEMO or ISOLATED. The partial unique index below
-- enforces "at most one default per user" at the DB level — bypassing the
-- application is not enough to break the invariant.

ALTER TABLE "accounts"
  ADD COLUMN "name"        TEXT    NOT NULL DEFAULT 'Principal',
  ADD COLUMN "kind"        TEXT    NOT NULL DEFAULT 'REAL',
  ADD COLUMN "is_default"  BOOLEAN NOT NULL DEFAULT true,
  ADD COLUMN "is_archived" BOOLEAN NOT NULL DEFAULT false;

-- Backfill: every existing account becomes the user's default REAL account.
-- The defaults already do the right thing for a fresh column, but we are
-- explicit here in case of mixed states.
UPDATE "accounts" SET "name" = 'Principal', "kind" = 'REAL', "is_default" = true, "is_archived" = false
  WHERE "name" IS NULL OR "kind" IS NULL;

CREATE INDEX "accounts_tenant_id_user_id_is_archived_idx"
  ON "accounts"("tenant_id", "user_id", "is_archived");

-- One default per (tenant, user), ignoring archived rows.
CREATE UNIQUE INDEX "accounts_one_default_per_user"
  ON "accounts"("tenant_id", "user_id")
  WHERE "is_default" = true AND "is_archived" = false;
