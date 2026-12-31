-- Orders carry their target account (PR D.2)
--
-- A pending LIMIT/STOP that was created against the user's default account
-- must still fill into THAT account even after the user promotes another
-- sub-account as default. We pin the account on the order row at creation
-- time and the position-monitor fills against this column, not the user's
-- current default.

-- 1. Add the column nullable first so existing rows can be backfilled.
ALTER TABLE "orders" ADD COLUMN "account_id" TEXT;

-- 2. Backfill: every existing order inherits the user's default account.
-- At this point every user has exactly one default (sub-accounts migration
-- marked every existing account is_default=true).
UPDATE "orders" AS o
SET "account_id" = (
  SELECT a.id FROM "accounts" a
  WHERE a.tenant_id = o.tenant_id
    AND a.user_id = o.user_id
    AND a.is_default = true
    AND a.is_archived = false
  LIMIT 1
)
WHERE o."account_id" IS NULL;

-- 3. Purge any order the backfill could not resolve. In practice there
-- should be none, but we guard against stale PENDING orders whose user no
-- longer has an account rather than enforcing NOT NULL with a dangling id.
DELETE FROM "orders" WHERE "account_id" IS NULL;

-- 4. Lock the invariant.
ALTER TABLE "orders" ALTER COLUMN "account_id" SET NOT NULL;

CREATE INDEX "orders_account_id_status_idx" ON "orders"("account_id", "status");
