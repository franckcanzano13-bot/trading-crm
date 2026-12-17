#!/bin/sh
# Quarterly restore drill — proves the latest backup can actually be restored.
# Run on the host (needs docker), from the deploy directory:
#
#   ./restore-drill.sh                       # latest dump in $BACKUP_DIR
#   ./restore-drill.sh /path/db-<date>.dump  # a specific dump (.dump or legacy .dump.gz)
#
# Restores into a throwaway postgres:16-alpine container (never the live
# database), prints row counts and the client-funds ledger per pool, then
# removes the container. Paste the output into the incident / ops log.
set -eu
BACKUP_DIR="${BACKUP_DIR:-/var/backups/tradexlabel}"
DUMP="${1:-$(ls -1t "$BACKUP_DIR"/db-*.dump "$BACKUP_DIR"/db-*.dump.gz 2>/dev/null | head -n 1 || true)}"
[ -n "$DUMP" ] && [ -f "$DUMP" ] || { echo "No dump found (BACKUP_DIR=$BACKUP_DIR)" >&2; exit 1; }

NAME="restore-drill-$$"
cleanup() { docker rm -f "$NAME" >/dev/null 2>&1 || true; }
trap cleanup EXIT

echo "Dump:      $DUMP ($(du -h "$DUMP" | cut -f1), $(date -r "$DUMP" -u +%FT%TZ 2>/dev/null || stat -c %y "$DUMP"))"
docker run -d --name "$NAME" -e POSTGRES_USER=tradexlabel -e POSTGRES_PASSWORD=drill -e POSTGRES_DB=tradexlabel postgres:16-alpine >/dev/null
i=0; until docker exec "$NAME" pg_isready -U tradexlabel >/dev/null 2>&1; do i=$((i+1)); [ $i -gt 60 ] && { echo "postgres did not start" >&2; exit 1; }; sleep 1; done
sleep 2

start=$(date +%s)
case "$DUMP" in
  *.gz) gunzip -c "$DUMP" | docker exec -i "$NAME" pg_restore -U tradexlabel -d tradexlabel --no-owner --exit-on-error ;;
  *)    docker exec -i "$NAME" pg_restore -U tradexlabel -d tradexlabel --no-owner --exit-on-error < "$DUMP" ;;
esac
echo "Restored in $(( $(date +%s) - start )) s"

docker exec "$NAME" psql -U tradexlabel -d tradexlabel -v ON_ERROR_STOP=1 -c "
  select 'tenants' as table, count(*) from tenants
  union all select 'users', count(*) from users
  union all select 'accounts', count(*) from accounts
  union all select 'trades', count(*) from trades
  union all select 'transactions', count(*) from transactions
  union all select 'audit_logs', count(*) from audit_logs;" \
  -c "select pool, sum(amount_cents) as amount_cents from client_funds_ledger group by pool order by pool;" \
  -c "select max(finished_at) as last_migration from _prisma_migrations;"
echo "Drill OK — record: date, dump, size, restore time, row counts, who ran it."
