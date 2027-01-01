# Automated Deploy & Rollback Script (Linux / CI)
# Verifies health endpoint after deploy; automatically rolls back on failure.
set -eu

HEALTH_URL="${HEALTH_URL:-http://127.0.0.1:8080/api/v1/health}"
PREV_TAG="${PREV_TAG:-previous}"
NEW_TAG="${1:-latest}"

echo "[Deploy] Deploying EsportsIQ India image tag: ${NEW_TAG}"
docker compose pull || true
IMAGE_TAG="${NEW_TAG}" docker compose up -d --build

echo "[Deploy] Waiting for health check at ${HEALTH_URL}..."
for i in $(seq 1 10); do
  if curl -fsS --max-time 3 "${HEALTH_URL}" | grep -q '"status":"ok"'; then
    echo "[Deploy] Health check PASSED on attempt ${i}."
    exit 0
  fi
  sleep 2
done

echo "[Deploy] Health check FAILED! Triggering automatic rollback to ${PREV_TAG}..."
IMAGE_TAG="${PREV_TAG}" docker compose up -d --no-build
echo "[Deploy] Rollback completed. Inspect logs with: docker compose logs --tail=100"
exit 1
