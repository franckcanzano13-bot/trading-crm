-- Segregation drift reconciliation.
--
-- Two root causes needed fixing before this script runs:
--   1. Concurrent-close lost-update race in position-monitor / margin-engine
--      (fixed in this PR via SELECT ... FOR UPDATE).
--   2. seed-clients.ts setting account.balance directly without a matching
--      recordDeposit() entry (pre-existing; see follow-up).
--
-- This script brings each account's balance in line with the sum of its
-- CLIENT_TRUST ledger entries, logs a corrective transaction row, and is
-- idempotent — re-running it after balances match is a no-op.
--
-- Target accounts observed on 2026-12-28 after /ship #145 deploy:
--   demo tenant   - account d834dc5f-12fb-4646-a3a3-367a866f1755: +3811 cents
--   surexo tenant - every seeded client account: negative drift totalling -835248 cents
--
-- Both are reconciled generically by the single UPDATE below.

BEGIN;

-- For each account whose balance disagrees with its CLIENT_TRUST ledger,
-- compute the delta we need to apply and log a corrective transaction row
-- tied to the ledger (type = 'ADJUSTMENT').
WITH ledger_totals AS (
    SELECT account_id, tenant_id, COALESCE(SUM(amount_cents), 0) AS trust_total
    FROM client_funds_ledger
    WHERE pool = 'CLIENT_TRUST' AND account_id IS NOT NULL
    GROUP BY account_id, tenant_id
),
drift AS (
    SELECT
        a.id           AS account_id,
        a.tenant_id    AS tenant_id,
        a.balance      AS balance_before,
        lt.trust_total AS trust_total,
        (lt.trust_total - a.balance) AS delta_cents
    FROM accounts a
    JOIN ledger_totals lt
      ON lt.account_id = a.id AND lt.tenant_id = a.tenant_id
    WHERE lt.trust_total <> a.balance
)
INSERT INTO transactions (id, tenant_id, account_id, type, amount, description, created_at)
SELECT
    gen_random_uuid(),
    tenant_id,
    account_id,
    'ADJUSTMENT',
    delta_cents,
    'Segregation reconciliation: align balance with CLIENT_TRUST ledger (drift fix)',
    NOW()
FROM drift;

-- Apply the delta to each account's balance and equity. margin_used is
-- untouched - it's a separate, orphan bug tracked in the PR follow-ups.
UPDATE accounts a
SET
    balance = a.balance + d.delta_cents,
    equity  = a.equity  + d.delta_cents,
    updated_at = NOW()
FROM (
    SELECT
        a2.id        AS account_id,
        a2.tenant_id AS tenant_id,
        (lt.trust_total - a2.balance) AS delta_cents
    FROM accounts a2
    JOIN (
        SELECT account_id, tenant_id, COALESCE(SUM(amount_cents), 0) AS trust_total
        FROM client_funds_ledger
        WHERE pool = 'CLIENT_TRUST' AND account_id IS NOT NULL
        GROUP BY account_id, tenant_id
    ) lt ON lt.account_id = a2.id AND lt.tenant_id = a2.tenant_id
    WHERE lt.trust_total <> a2.balance
) d
WHERE a.id = d.account_id AND a.tenant_id = d.tenant_id;

-- Verify: every account should now have drift = 0.
SELECT
    t.slug AS tenant,
    COUNT(*) FILTER (WHERE lt.trust_total <> a.balance) AS accounts_still_drifting,
    COALESCE(SUM(lt.trust_total - a.balance), 0)::text  AS total_drift_cents
FROM accounts a
JOIN tenants t ON t.id = a.tenant_id
LEFT JOIN (
    SELECT account_id, tenant_id, COALESCE(SUM(amount_cents), 0) AS trust_total
    FROM client_funds_ledger
    WHERE pool = 'CLIENT_TRUST' AND account_id IS NOT NULL
    GROUP BY account_id, tenant_id
) lt ON lt.account_id = a.id AND lt.tenant_id = a.tenant_id
GROUP BY t.slug
ORDER BY t.slug;

COMMIT;
