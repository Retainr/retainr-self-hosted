#!/bin/sh
# Make a consistent snapshot while the Compose service is running.
set -eu
umask 077
destination=${1:?Supply a new snapshot filename on the host}
case "$destination" in /*) ;; *) destination=$PWD/$destination ;; esac
test ! -d "$destination"
temp=$(mktemp -d "$(dirname "$destination")/.retainr-backup.XXXXXX")
trap 'rm -rf "$temp"' EXIT
docker compose exec -T portal sh -eu -c '
  stage=$(mktemp -d state/.backup.XXXXXX)
  trap '\''rm -rf "$stage"'\'' EXIT
  node recovery.mjs backup state "$stage/snapshot"
  cat "$stage/snapshot"
' > "$temp/snapshot"
ln "$temp/snapshot" "$destination"
