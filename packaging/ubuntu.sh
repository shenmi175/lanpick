#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")/.."
./build.sh
source env.sh
go list -deps -tags 'desktop production webkit2_41' -f '{{if .Module}}{{if not .Module.Main}}{{.Module.Path}} {{.Module.Dir}}{{end}}{{end}}' ./cmd/desktop ./cmd/receiver | sort -u > .cache/bundle/modules.txt
GOROOT="$(go env GOROOT)" python3 packaging/notices.py
version=$(node -p 'require("./package.json").version')
name="lanpick-$version-linux-amd64"
out="$PWD/bin/ubuntu-amd64"
src="$PWD"
mkdir -p "$out"
work=$(mktemp -d)
trap 'rm -rf -- "$work"' EXIT
cd "$work"
mkdir -p "$name" pkg/DEBIAN pkg/usr/share/doc/lanpick
install -m755 "$src"/bin/{lanpick,receiver} "$name/"
install -m644 "$src"/{.cache/bundle/THIRD-PARTY.txt,LICENSE,README.zh-CN.md,packaging/lanpick.svg} "$name/"
install -Dm755 "$src/bin/lanpick" pkg/usr/bin/lanpick
install -Dm644 "$src/packaging/lanpick.desktop" pkg/usr/share/applications/lanpick.desktop
install -Dm644 "$src/packaging/lanpick.svg" pkg/usr/share/icons/hicolor/scalable/apps/lanpick.svg
cat "$name/LICENSE" "$name/THIRD-PARTY.txt" > pkg/usr/share/doc/lanpick/copyright
desktop-file-validate pkg/usr/share/applications/lanpick.desktop
cat > pkg/DEBIAN/control <<CONTROL
Package: lanpick
Version: $version
Architecture: amd64
Section: net
Priority: optional
Maintainer: shenmi175 <shenmi175@users.noreply.github.com>
Homepage: https://github.com/shenmi175/lanpick
Depends: libc6 (>= 2.38), libgtk-3-0t64, libglib2.0-0t64, libgdk-pixbuf-2.0-0, libsoup-3.0-0, libjavascriptcoregtk-4.1-0, libwebkit2gtk-4.1-0, xdg-utils
Installed-Size: $(du -sk pkg/usr|cut -f1)
Description: Resumable browser-to-desktop file transfer over a trusted LAN
 Pair a browser with the desktop receiver using a QR code or PIN.
 Upload files directly over local Wi-Fi without a cloud server.
CONTROL
chmod 755 pkg/DEBIAN
chmod -R go-w pkg "$name"
tar --owner=0 --group=0 -czf "$out/$name.tar.gz" "$name"
dpkg-deb -Zxz -z5 --root-owner-group --build pkg "$out/lanpick_${version}_amd64.deb"
