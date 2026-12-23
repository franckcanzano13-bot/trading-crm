-- Trade Programs auto-trader scheduler: track the last day a program's daily
-- batch ran, so the background scheduler fires it at most once per UTC day
-- (idempotent across ticks and replicas).
ALTER TABLE "trade_programs" ADD COLUMN "last_run_at" TIMESTAMP(3);
