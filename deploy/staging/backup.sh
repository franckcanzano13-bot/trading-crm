#!/bin/sh
# Daily pg_dump sidecar (runs inside a postgres:16-alpine container).
#
# Every BACKUP_INTERVAL_SECONDS (default 24 h):
#   1. pg_dump -Fc into /backups/db-<date>.dump (already compressed: no gzip);
#   2. checks the dump is readable (pg_restore --list);
#   3. if RCLONE_REMOTE is set, copies it off-host with rclone (installed at
#      start; the config comes from /config/rclone/rclone.conf, see README §9);
#   4. prunes local dumps older than BACKUP_KEEP_DAYS.
# Any failure is logged AND posted to ALERT_WEBHOOK_URL when set: a backup
# that fails silently is worse than none. /backups/.last-success records the
# last complete run (dump + off-host copy when configured).
#
# Restore and the quarterly drill: docs/runbooks/restore-database.md
set -u
: "${PGHOST:=postgres}" "${PGUSER:=tradexlabel}" "${PGDATABASE:=tradexlabel}"
: "${BACKUP_KEEP_DAYS:=30}" "${BACKUP_INTERVAL_SECONDS:=86400}" "${RCLONE_REMOTE:=}" "${ALERT_WEBHOOK_URL:=}"
export RCLONE_CONFIG="${RCLONE_CONFIG:-/config/rclone/rclone.conf}"

log() { echo "[backup] $(date -u +%FT%TZ) $*"; }

alert() {
  log "ALERT: $*" >&2
  [ -n "$ALERT_WEBHOOK_URL" ] || return 0
  # Plain JSON payload; Slack / Mattermost / generic webhooks accept "text".
  msg=$(printf '%s' "TradeXLabel backup on $(hostname): $*" | sed 's/"/\\"/g')
  wget -q -O /dev/null --header 'Content-Type: application/json' \
    --post-data "{\"text\":\"${msg}\"}" "$ALERT_WEBHOOK_URL" || log "alert webhook unreachable" >&2
}

offsite_ready=0
if [ -n "$RCLONE_REMOTE" ]; then
  if ! command -v rclone >/dev/null 2>&1; then
    log "installing rclone for off-host copies"
    apk add --no-cache rclone >/dev/null 2>&1 || true
  fi
  if command -v rclone >/dev/null 2>&1; then
    offsite_ready=1
  else
    alert "rclone could not be installed: dumps stay on this host only (RCLONE_REMOTE=${RCLONE_REMOTE})"
  fi
else
  log "RCLONE_REMOTE not set: dumps stay on this host only (not a real backup, see README §9)"
fi

mkdir -p /backups
while true; do
  stamp=$(date -u +%F-%H%M)
  out="/backups/db-${stamp}.dump"
  ok=1
  if pg_dump -Fc -f "$out" "$PGDATABASE" && pg_restore --list "$out" >/dev/null; then
    log "${out} ($(du -h "$out" | cut -f1))"
  else
    alert "pg_dump failed or produced an unreadable dump at ${stamp}"
    rm -f "$out"; ok=0
  fi

  if [ "$ok" = 1 ] && [ -n "$RCLONE_REMOTE" ]; then
    if [ "$offsite_ready" = 1 ] && rclone copy "$out" "$RCLONE_REMOTE"; then
      log "copied to ${RCLONE_REMOTE}"
    else
      alert "off-host copy to ${RCLONE_REMOTE} failed for ${out}"; ok=0
    fi
  fi

  [ "$ok" = 1 ] && date -u +%FT%TZ > /backups/.last-success
  # Prune local dumps (and the gzip-wrapped ones written by the previous script).
  find /backups \( -name 'db-*.dump' -o -name 'db-*.dump.gz' \) -mtime +"$BACKUP_KEEP_DAYS" -delete
  sleep "$BACKUP_INTERVAL_SECONDS"
done
