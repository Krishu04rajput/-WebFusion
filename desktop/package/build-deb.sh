#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/../.."
version=${1:?Pass a Debian package version}
output=${2:?Pass an output .deb path}
case "$version" in
  *[!0-9a-zA-Z.+~:-]*) echo "Invalid package version" >&2; exit 1 ;;
esac
root=$(mktemp -d)
trap 'rm -rf "$root"' EXIT
install -d "$root/DEBIAN" "$root/usr/bin" "$root/usr/lib/webcore" "$root/usr/share/applications" "$root/usr/share/doc/webcore"
install -m 644 desktop/webcore.py desktop/launcher.py "$root/usr/lib/webcore/"
install -m 644 LICENSE "$root/usr/share/doc/webcore/copyright"
cat > "$root/DEBIAN/control" <<CONTROL
Package: webcore
Version: $version
Section: otherosfs
Priority: optional
Architecture: all
Depends: python3 (>= 3.10), python3-tk, qemu-system-x86
Maintainer: WEBCORE contributors
Description: Local QEMU launcher and WEBCORE backup importer
CONTROL
cat > "$root/usr/bin/webcore" <<'LAUNCH'
#!/bin/sh
if [ "$#" -eq 0 ]; then
    exec python3 /usr/lib/webcore/launcher.py
fi
exec python3 /usr/lib/webcore/webcore.py "$@"
LAUNCH
chmod 755 "$root/usr/bin/webcore"
cat > "$root/usr/share/applications/webcore.desktop" <<'ENTRY'
[Desktop Entry]
Type=Application
Name=WEBCORE
Exec=webcore
Categories=System;Emulator;
Terminal=false
ENTRY
dpkg-deb --root-owner-group --build "$root" "$output"
