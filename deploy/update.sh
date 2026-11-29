#!/usr/bin/env bash
# Called by cron. Rebuilds the production image from the pushed source when main moves.
# CI also archives an image to GHCR, but pulling it from this CN host is too slow
# (~34 KB/s), so the same commit is built locally here instead.
# Private host files (.env.runtime, data/, access.caddy) are never in Git.
set -euo pipefail
cd /opt/forma

REMOTE=''
for _ in 1 2 3; do
  REMOTE=$(timeout 120 git ls-remote https://github.com/Lunarlam/-Demo.git refs/heads/main 2>/dev/null | cut -f1 || true)
  if [ -n "$REMOTE" ]; then break; fi
  sleep 3
done
if [ -z "$REMOTE" ]; then
  echo "$(date -Is) cannot reach GitHub, keeping current image"
  exit 0
fi
DEPLOYED=$(cat /opt/forma/data/.deployed-sha 2>/dev/null || true)
if [ "$REMOTE" = "$DEPLOYED" ]; then exit 0; fi

echo "$(date -Is) new commit $REMOTE (was ${DEPLOYED:-none})"
if ! timeout 180 git fetch --depth 1 origin main >/dev/null 2>&1; then
  echo "$(date -Is) fetch failed"
  exit 0
fi
git reset --hard FETCH_HEAD >/dev/null

CURRENT=$(docker image inspect --format '{{.Id}}' forma-app:local 2>/dev/null || true)
if [ -n "$CURRENT" ]; then
  docker tag "$CURRENT" forma-app:rollback
fi
if ! timeout 600 docker compose build web >/dev/null 2>&1; then
  echo "$(date -Is) build failed, keeping current image"
  exit 1
fi
docker compose up -d --no-build --force-recreate web worker >/dev/null

for _ in $(seq 1 20); do
  state=$(docker inspect --format '{{if .State.Health}}{{.State.Health.Status}}{{else}}none{{end}}' forma-web-1 2>/dev/null || true)
  if [ "$state" = 'healthy' ]; then
    echo "$REMOTE" > /opt/forma/data/.deployed-sha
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
