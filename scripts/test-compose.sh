#!/bin/sh
# Each project owns its records volume. Cleanup only removes disposable test data.
set -eu
export COMPOSE_PROJECT_NAME=retainr-test-$$
recovery_project=$COMPOSE_PROJECT_NAME-recovery
temp=$(mktemp -d)
cleanup() {
  docker compose -p "$recovery_project" down -v
  docker compose down -v
  rm -rf "$temp"
}
trap cleanup EXIT
docker compose up --wait --build
curl -fsS http://127.0.0.1:8184/health
docker compose cp portal:/opt/retainr/state/owner.key "$temp/owner.key"
# Exercise the same copied key a Docker user retrieves for their first sign-in.
docker compose exec -T portal node --input-type=module -e '
  import {readFileSync} from "node:fs";
  const origin = "http://127.0.0.1:8184";
  const response = await fetch(origin+"/login", {
    method:"POST", headers:{origin}, redirect:"manual",
    body:new URLSearchParams({key:readFileSync(0,"utf8").trim()})
  });
  if(response.status !== 303) throw Error("Owner sign-in failed");
  const cookie = response.headers.get("set-cookie").split(";")[0];
  const created = await fetch(origin+"/create", {
    method:"POST", headers:{origin,cookie},
    body:new URLSearchParams({title:"Recovery rehearsal",scope:"Demo handover"})
  });
  if(created.status !== 201) throw Error("Engagement creation failed");
' < "$temp/owner.key"
docker compose down
docker compose up --wait
docker compose cp portal:/opt/retainr/state/owner.key "$temp/reopened.key"
cmp -s "$temp/reopened.key" "$temp/owner.key"

./scripts/compose-backup.sh "$temp/snapshot.sqlite"
if ./scripts/compose-backup.sh "$temp/snapshot.sqlite"; then exit 1; fi
docker compose -p "$recovery_project" build portal
./scripts/compose-restore.sh "$recovery_project" "$temp/snapshot.sqlite"
if ./scripts/compose-restore.sh "$recovery_project" "$temp/snapshot.sqlite"; then exit 1; fi
docker compose -p "$recovery_project" run --rm --no-deps -T portal node --input-type=module -e '
  import { initialize } from "./app.mjs";
  const {store} = initialize("state");
  if(store.list()[0]?.title !== "Recovery rehearsal") throw Error("Restored record missing");
  store.db.close();
'
