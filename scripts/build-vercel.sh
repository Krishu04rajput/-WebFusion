#!/usr/bin/env bash
set -euo pipefail
bash scripts/x64-linux-fixture.sh
bash scripts/x64-ubuntu-fixture.sh
npm run build
split -b 50000000 -d --additional-suffix=.wasm dist/emulator/x64-debian.wasm dist/emulator/x64-debian-
rm dist/emulator/x64-debian.wasm
