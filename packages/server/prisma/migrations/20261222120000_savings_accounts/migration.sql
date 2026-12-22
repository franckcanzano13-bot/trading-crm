-- Studio redesign (22 Dec 2026) — savings products a broker offers a client.
-- v1 is a record only: it does not move money or touch the segregation ledger.
CREATE TABLE "savings_accounts" (
    "id" TEXT NOT NULL,
    "tenant_id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "account_id" TEXT,
    "name" TEXT NOT NULL DEFAULT '',
    "principal_cents" BIGINT NOT NULL DEFAULT 0,
    "interest_rate" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "term_days" INTEGER,
    "status" TEXT NOT NULL DEFAULT 'ACTIVE',
    "note" TEXT NOT NULL DEFAULT '',
    "start_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "end_at" TIMESTAMP(3),
    "created_by" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "closed_at" TIMESTAMP(3),

    CONSTRAINT "savings_accounts_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "savings_accounts_tenant_id_user_id_idx" ON "savings_accounts"("tenant_id", "user_id");
CREATE INDEX "savings_accounts_tenant_id_status_idx" ON "savings_accounts"("tenant_id", "status");
