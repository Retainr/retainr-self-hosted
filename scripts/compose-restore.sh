#!/bin/sh
# Restore to an empty records volume in an explicitly selected Compose project.
set -eu
project=${1:?Supply a separate Compose project name}
snapshot=${2:?Supply the host snapshot filename}
test -f "$snapshot"
docker compose -p "$project" run --rm --no-deps -T portal sh -eu -c '
  umask 077
  if [ -n "$(ls -A state)" ]; then
    echo "Restore needs an empty records volume." >&2
    exit 1
  fi
  stage=$(mktemp -d state/.restore.XXXXXX)
  trap '\''rm -rf "$stage"'\'' EXIT
  cat > "$stage/snapshot"
  node recovery.mjs restore "$stage/snapshot" "$stage/verified"
  ln "$stage/verified/portal.sqlite" state/portal.sqlite
' < "$snapshot"
