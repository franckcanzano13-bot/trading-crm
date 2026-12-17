-- Staff permissions (17 Dec 2026): the pages a seller or retention account
-- may open, chosen by the broker admin. Role "admin" ignores this column.
ALTER TABLE "tenant_admins" ADD COLUMN "permissions" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[];

-- Existing seller and retention accounts keep the CRM pages they had.
UPDATE "tenant_admins"
SET "permissions" = ARRAY['crm.dashboard','crm.pipeline','crm.leads','crm.tasks','crm.emails','crm.affiliates','crm.reports']
WHERE "role" IN ('seller', 'retention');
