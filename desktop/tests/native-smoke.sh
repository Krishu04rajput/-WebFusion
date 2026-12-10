#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/../.."
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
mkdir "$work/machine"
as --32 desktop/tests/boot.S -o "$work/boot.o"
ld -m elf_i386 -Ttext 0x7c00 --oformat binary "$work/boot.o" -o "$work/machine/disk.img"
truncate -s 1M "$work/machine/disk.img"
set +e
timeout 15 python3 desktop/webcore.py start "$work/machine" --architecture x64 --ram 32 --accelerator software --headless > "$work/serial.log" 2>&1
status=$?
set -e
cat "$work/serial.log"
if [ "$status" -ne 0 ] && [ "$status" -ne 124 ]; then exit "$status"; fi
grep -q 'WEBCORE NATIVE BIOS BOOT OK' "$work/serial.log"
