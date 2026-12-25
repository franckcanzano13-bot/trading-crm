-- Broker admin controls which payment methods show up on the trader
-- deposit page, and the default account currency (USD or EUR) used when
-- a new trader signs up.
ALTER TABLE "broker_configs" ADD COLUMN "deposit_methods" TEXT NOT NULL DEFAULT '';
ALTER TABLE "broker_configs" ADD COLUMN "default_currency" TEXT NOT NULL DEFAULT 'USD';
