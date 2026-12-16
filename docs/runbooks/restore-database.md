# Back up and restore PostgreSQL

Money lives in this database. A backup that was never restored is not a backup:
the restore drill below is run once a quarter and recorded.

## Daily backup (automatic)

The `backup` sidecar of the staging/production compose does it: every 24 h a
`pg_dump -Fc` to `$BACKUP_DIR/db-<date>.dump`, a readability check
(`pg_restore --list`), an off-host copy with rclone to `RCLONE_REMOTE`
(encrypted remote, see `deploy/staging/README.md` §9) and local pruning after
`BACKUP_KEEP_DAYS`. Any failure is posted to `ALERT_WEBHOOK_URL`.
`$BACKUP_DIR/.last-success` holds the time of the last complete run.

Check it is alive: `cat /var/backups/tradexlabel/.last-success` (less than
24 h old) and `docker compose logs --tail 20 backup`. Dumps written before
16 Dec 2026 are gzip-wrapped (`db-<date>.dump.gz`): prefix the restore
commands below with `gunzip -c <file> |` for those.

To restore an off-host copy, fetch it first:
`docker run --rm -v /opt/tradexlabel/rclone:/config/rclone -v /var/backups/tradexlabel:/data rclone/rclone copy "$RCLONE_REMOTE/db-<date>.dump" /data`.

## Restore (full)

1. Stop writers: `docker compose stop api position-monitor web`. Brokers see the maintenance page (Traefik 502); tell them.
2. Take a safety dump of the current state even if it is corrupt: `docker compose exec -T postgres pg_dump -U tradexlabel -Fc tradexlabel > /var/backups/tradexlabel/pre-restore-$(date +%F-%H%M).dump`.
3. Recreate the database:
   ```bash
   docker compose exec -T postgres psql -U tradexlabel -d postgres -c "DROP DATABASE tradexlabel;" -c "CREATE DATABASE tradexlabel OWNER tradexlabel;"
   docker compose exec -T postgres pg_restore -U tradexlabel -d tradexlabel --no-owner --exit-on-error < /var/backups/tradexlabel/db-<date>.dump
   ```
4. Migrations: the dump contains `_prisma_migrations`. If the code deployed is newer than the dump, run `docker compose run --rm migrate` to apply what is missing.
5. Start: `docker compose up -d`. Wait for `/api/v1/health`.
6. **Check the money**: `GET /api/v1/admin/reports/segregation` for each active tenant must say `drift_status: OK`. If not, follow incident-segregation-drift.md before reopening.
7. Tell brokers which window of activity was lost (dump time → incident time). Trades in that window are gone from the platform; their P&L must be reconciled manually with the audit log export if one exists off-host.

## Restore drill (quarterly, 5 minutes)

On the host, from the deploy directory:

```bash
BACKUP_DIR=/var/backups/tradexlabel ./restore-drill.sh          # latest dump
BACKUP_DIR=/var/backups/tradexlabel ./restore-drill.sh <file>   # a given one
```

It restores into a throwaway `postgres:16-alpine` container (never the live
database), prints row counts, the client-funds ledger per pool and the last
migration, then removes the container. Drill an **off-host** copy at least
once a year (fetch it as above): that is the one you need when the server is
gone. Record: date, dump, size, restore time, row counts, who ran it.

## Point-in-time (production, managed Postgres)

Use the provider's PITR to the minute before the incident, then steps 4 to 7 above against the restored instance's `DATABASE_URL`.
