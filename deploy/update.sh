#!/usr/bin/env bash
# Called by cron. Pulls the newest CI image; only restarts when the digest changed.
# The database, .env.runtime and access.caddy live on the host and are never touched.
set -euo pipefail
cd /opt/forma
IMAGE='ghcr.io/lunarlam/forma-demo:main'

# Optional: keep the GHCR package private by storing a read:packages token here (chmod 600).
if [ -s /opt/forma/.ghcr-token ]; then
  tr -d '\n' < /opt/forma/.ghcr-token | docker login ghcr.io -u lunarlam --password-stdin >/dev/null 2>&1 || true
fi

CURRENT=$(docker image inspect --format '{{.Id}}' forma-app:local 2>/dev/null || true)
if ! docker pull "$IMAGE" >/dev/null 2>&1; then
  echo "$(date -Is) pull failed, keeping current image"
  exit 0
fi
REMOTE=$(docker image inspect --format '{{.Id}}' "$IMAGE" 2>/dev/null || true)
if [ -z "$REMOTE" ] || [ "$REMOTE" = "$CURRENT" ]; then
  exit 0
fi

echo "$(date -Is) new image $REMOTE (was ${CURRENT:-none})"
if [ -n "$CURRENT" ]; then
  docker tag "$CURRENT" forma-app:rollback
fi
docker tag "$REMOTE" forma-app:local
docker compose up -d --no-build --force-recreate web worker >/dev/null

for _ in $(seq 1 12); do
  state=$(docker inspect --format '{{if .State.Health}}{{.State.Health.Status}}{{else}}none{{end}}' forma-web-1 2>/dev/null || true)
  if [ "$state" = 'healthy' ]; then
    echo "$(date -Is) healthy"
    exit 0
  fi
  sleep 5
done

echo "$(date -Is) health check failed, rolling back"
if [ -n "$CURRENT" ]; then
  docker tag forma-app:rollback forma-app:local
  docker compose up -d --no-build --force-recreate web worker >/dev/null
fi
exit 1
