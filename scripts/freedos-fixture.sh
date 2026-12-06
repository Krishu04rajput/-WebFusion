#!/usr/bin/env bash
set -euo pipefail

cd "$(dirname "$0")/.."
mkdir -p tests/fixtures
archive=$(mktemp)
image=$(mktemp tests/fixtures/.FD14LIVE.XXXXXX)
trap 'rm -f "$archive" "$image"' EXIT

curl --fail --location --retry 3 https://download.freedos.org/1.4/FD14-LiveCD.zip -o "$archive"
unzip -p "$archive" FD14LIVE.iso > "$image"
printf '%s  %s\n' c48a9dcf4b8e22f44e268a9879745f0bd88c061195ac584e6ef2deb0477f81fb "$image" | sha256sum --check
mv "$image" tests/fixtures/FD14LIVE.iso
