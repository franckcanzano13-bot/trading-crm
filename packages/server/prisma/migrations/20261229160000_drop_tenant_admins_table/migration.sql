-- Drop tenant_admins (29/12/2026) — follow-up to the broker admin plane (#155,
-- 20261228150000_broker_admin_plane).
--
-- That migration moved every admin/seller/retention row to broker_admins and
-- then did a `DELETE FROM tenant_admins`, leaving the table in place only as
-- a rollback window. The table has stayed empty in prod since then, no code
-- reads or writes it, so this migration retires the table for good.
--
-- Rollback path if ever needed: restore from the backup snapshot taken on the
-- day the broker admin plane shipped, see docs/runbooks/rollback.md.

-- Guard: refuse to drop the table if any row somehow reappeared. The broker
-- admin plane drained it; rows here would signal a data regression that must
-- be investigated before we lose the content.
DO $$
DECLARE
  remaining BIGINT;
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.tables
    WHERE table_schema = 'public' AND table_name = 'tenant_admins'
  ) THEN
    SELECT COUNT(*) INTO remaining FROM "tenant_admins";
    IF remaining > 0 THEN
      RAISE EXCEPTION
        'tenant_admins still holds % row(s); investigate before dropping',
        remaining;
    END IF;
  END IF;
END
$$;

DROP TABLE IF EXISTS "tenant_admins";
