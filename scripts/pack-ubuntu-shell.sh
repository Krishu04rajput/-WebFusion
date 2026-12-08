#!/usr/bin/env bash
set -euo pipefail
# Package a small shell from the verified upstream root filesystem for serial transfer.
root=$(mktemp -d)
trap 'rm -rf "$root"' EXIT
tar -xzf "$1" -C "$root" --no-same-owner
archive=$(realpath -m "$2")
cd "$root"
tar --format=gnu --mtime=@0 --owner=0 --group=0 --numeric-owner -cf - \
  bin lib lib64 etc/os-release etc/passwd etc/group usr/lib/os-release \
  usr/bin/{bash,dpkg,grep,cat,ls,uname,id,env,mkdir} \
  usr/lib/cargo/bin/coreutils/{cat,ls,uname,id,env,mkdir} \
  usr/lib64/ld-linux-x86-64.so.2 \
  usr/lib/x86_64-linux-gnu/{ld-linux-x86-64.so.2,libc.so.6,libm.so.6,libgcc_s.so.1,libtinfo.so.6*,libmd.so.0*,libselinux.so.1,libpcre2-8.so.0*} |
  gzip -n > "$archive"
