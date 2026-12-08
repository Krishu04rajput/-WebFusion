#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
curl --fail --silent --show-error --location --retry 2 --max-time 180 \
  https://cdimage.ubuntu.com/ubuntu-base/releases/26.04/release/ubuntu-base-26.04.1-base-amd64.tar.gz \
  --output "$work/ubuntu-base-26.04.1-amd64.bin"
(cd "$work" && sha256sum --check <<< 'a496a960472ce474a59590b8987d3a1135d3cbef1991f3b1abe8cacfea8bf85a  ubuntu-base-26.04.1-amd64.bin')
mkdir -p public/emulator
bash scripts/pack-ubuntu-shell.sh "$work/ubuntu-base-26.04.1-amd64.bin" "$work/ubuntu-shell-26.04.1-amd64.bin"
sha256sum "$work/ubuntu-shell-26.04.1-amd64.bin" | cut -d " " -f 1 > "$work/ubuntu-shell.sha256"
mv "$work/ubuntu-shell.sha256" public/emulator/
mv "$work/ubuntu-shell-26.04.1-amd64.bin" public/emulator/
