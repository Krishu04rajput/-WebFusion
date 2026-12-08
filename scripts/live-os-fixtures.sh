#!/usr/bin/env bash
set -euo pipefail

cd "$(dirname "$0")/.."
mkdir -p tests/fixtures
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT

curl -fsSL --retry 2 https://i.copy.sh/TinyCore-11.0.iso -o "$work/TinyCore-11.0.iso"
for ((part = 0; part < 236; part++)); do
  printf '%s\n' "$part"
done | xargs -P 8 -I '{}' bash -c '
  start=$(( $2 * 1048576 ))
  end=$(( start + 1048576 ))
  curl -fsSL --retry 2 --max-time 60 "https://i.copy.sh/android_x86_nonsse3_4.4r1_20140904/$start-$end.iso"     -o "$1/$(printf "%03d" "$2").iso.part"
' _ "$work" '{}'
cat "$work"/*.iso.part > "$work/Android-x86-4.4.iso"
(
  cd "$work"
  sha256sum --check <<'CHECKSUMS'
778fc3788d9df3de72970827968b2b195aca827401db6f6f9cbdb737d4300bda  TinyCore-11.0.iso
672e76d01387ab4eb20250f313175971d1a407dda006ed54de43ec41841c8558  Android-x86-4.4.iso
CHECKSUMS
)
mv "$work"/TinyCore-11.0.iso "$work"/Android-x86-4.4.iso tests/fixtures/
