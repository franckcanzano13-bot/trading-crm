#!/usr/bin/env bash
# Phase 0.4 — Pull the requested image tag, restart the stack, run migrations,
# wait for health, run the smoke test. Idempotent; safe to re-run.
#
#   cd /opt/tradexlabel && IMAGE_TAG=main bash deploy.sh
#   IMAGE_TAG=<sha> bash deploy.sh        # roll back to an earlier image
set -euo pipefail

cd "$(dirname "$0")"
[ -f .env ] || { echo "deploy.sh: .env missing (copy .env.example)"; exit 1; }
set -a; . ./.env; set +a
export IMAGE_TAG="${IMAGE_TAG:-main}"

echo "[deploy] tag=${IMAGE_TAG} domain=${STAGING_DOMAIN}"
# Phase 1.7: Prometheus reads the bearer token from a file (never from the compose file).
mkdir -p monitoring && printf "%s" "$METRICS_AUTH_TOKEN" > monitoring/metrics_token && chmod 600 monitoring/metrics_token

# Pull with retries. The automated pipeline deploys an immutable per-commit tag
# (12-char sha); GHCR can briefly 404 it right after "Release images" publishes,
# so retry instead of silently keeping the old image (the bug that left click-to-call
# undeployed on 2026-12-22). With a sha tag `up -d` always recreates on change.
echo "[deploy] pulling images (tag=${IMAGE_TAG})..."
pulled=
for i in $(seq 1 30); do
  if docker compose pull --quiet; then pulled=1; echo "[deploy] images pulled"; break; fi
  echo "[deploy] tag ${IMAGE_TAG} not pullable yet (attempt ${i}/30) — waiting 10s (image may still be publishing)..."
  sleep 10
done
[ -n "$pulled" ] || { echo "[deploy] ERROR: images for tag=${IMAGE_TAG} never became available on GHCR"; exit 1; }

# `up` re-runs the one-shot migrate service (prisma migrate deploy) before api
# starts, thanks to service_completed_successfully.
docker compose up -d --remove-orphans

echo "[deploy] waiting for api health..."
for i in $(seq 1 60); do
  if curl -fsS "https://api.${STAGING_DOMAIN}/api/v1/health" >/dev/null 2>&1; then
    echo "[deploy] api healthy"; break
  fi
  if [ "$i" = "60" ]; then
    echo "[deploy] api not healthy after 60s"; docker compose logs --tail=50 api; exit 1
  fi
  sleep 1
done

# Demo data is seeded once from a dev machine (README section 5): the runtime
# image ships no dev tooling on purpose.

if [ -n "${SMOKE_TENANT_ID:-}" ] && [ -f smoke-api.mjs ]; then
  # The host ships no `node` on purpose, so run the smoke script in a throwaway
  # node:22 container sharing the host network (reaches https://api.${STAGING_DOMAIN}
  # exactly like the host does). Non-blocking: /api/v1/health already gated real
  # availability above, and the smoke login path is rate-limited (5 logins / 15 min
  # per IP), so two deploys inside 15 min would otherwise false-fail on 429.
  echo "[deploy] smoke test (node:22 container)"
  if docker run --rm --network host \
       -v "$PWD/smoke-api.mjs:/smoke.mjs:ro" \
       -e SMOKE_TENANT_ID="$SMOKE_TENANT_ID" \
       -e SMOKE_OTHER_TENANT_ID="${SMOKE_OTHER_TENANT_ID:-}" \
       -e SMOKE_METRICS_TOKEN="$METRICS_AUTH_TOKEN" \
       node:22-alpine node /smoke.mjs "https://api.${STAGING_DOMAIN}"; then
    echo "[deploy] smoke OK"
  else
    echo "[deploy] WARN: smoke test did not pass — api health already green, so NOT blocking the deploy."
    echo "[deploy] WARN: check the run (often the 5-logins/15-min rate limit on back-to-back deploys), then re-run smoke by hand if needed."
  fi
else
  echo "[deploy] smoke skipped (SMOKE_TENANT_ID empty or smoke-api.mjs not next to deploy.sh)"
fi

docker image prune -f >/dev/null
echo "[deploy] done: https://${STAGING_DOMAIN}  https://api.${STAGING_DOMAIN}/api/docs"
