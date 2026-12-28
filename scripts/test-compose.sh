#!/bin/sh
# Run with a dedicated Compose project so test cleanup affects only test data.
export COMPOSE_PROJECT_NAME=retainr-test-$$
set -eu
trap 'docker compose down -v' EXIT
docker compose up --wait --build
curl -fsS http://localhost:8184/health
before=$(docker compose exec -T portal sha256sum state/owner.key)
docker compose down
docker compose up --wait
after=$(docker compose exec -T portal sha256sum state/owner.key)
test "$after" = "$before"
