#!/bin/sh
# Build from committed files only, preserving local client state outside the release.
set -eu
umask 077
cd "$(git rev-parse --show-toplevel)"
commit=$(git rev-parse --verify "${1:-HEAD}^{commit}")
dest=${2:?Supply a new release directory}
mkdir "$dest"
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
version=$(git show "$commit:package.json" | node --input-type=commonjs -e "process.stdout.write(JSON.parse(require('fs').readFileSync(0,'utf8')).version)")
case "$version" in *[!a-zA-Z0-9.-]*|'') exit 1;; esac
name=retainr-self-hosted-$version
git archive --prefix="$name/" --format=zip --output="$work/$name.zip" "$commit"
unzip -q "$work/$name.zip" -d "$work/test"
gitleaks git --redact --log-opts="--all $commit" .
gitleaks dir --redact "$work/test"
(cd "$work/test/$name" && node --test)
(cd "$work" && shasum -a 256 "$name.zip" > SHA256SUMS)
cp "$work/$name.zip" "$work/SHA256SUMS" "$dest/"
