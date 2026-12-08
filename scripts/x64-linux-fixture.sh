#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
base=https://ktock.github.io/container2wasm-demo/containers/amd64-debian-wasi-container
for chunk in 00 01 02 03 04; do
  curl --fail --silent --show-error --location --retry 2 --max-time 180 \
    "${base}${chunk}.wasm" --output "$work/$chunk" &
done
for job in $(jobs -p); do wait "$job"; done
cat "$work"/0[0-4] > "$work/x64-debian.wasm"
(cd "$work" && sha256sum --check <<< '80a76590890838884536f3d294f475767c52d223c6aa6c20f568a814e9567e18  x64-debian.wasm')
mkdir -p public/emulator
mv "$work/x64-debian.wasm" public/emulator/
