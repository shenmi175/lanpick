#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")"
source env.sh
bash packaging/frontend.sh
export PATH="$PWD/.cache/win-tools/root/usr/bin:$PATH"
export GOOS=windows GOARCH=amd64 CGO_ENABLED=1
export CC=${CC:-x86_64-w64-mingw32-gcc-win32}
export CGO_CFLAGS=${CGO_CFLAGS:--Os -g0}
command -v "$CC" >/dev/null || { echo "Install gcc-mingw-w64-x86-64-win32" >&2; exit 1; }
out=bin/windows-amd64
mkdir -p "$out"
work=$(mktemp -d)
resource="$PWD/cmd/desktop/lanpick_windows_amd64.syso"
trap 'rm -f "$resource" "$work/lanpick.ico" "$work/lanpick.manifest" "$work/app.rc"; rmdir "$work"' EXIT
cp packaging/windows/{app.rc,lanpick.manifest} "$work/"
python3 - "$work/lanpick.ico" <<'PY'
import struct,sys
from pathlib import Path
png=Path('cmd/desktop/icon.png').read_bytes()
assert struct.unpack('>II',png[16:24])==(256,256)
Path(sys.argv[1]).write_bytes(struct.pack('<HHHBBBBHHII',0,1,1,0,0,0,0,1,32,len(png),22)+png)
PY
(cd "$work"; x86_64-w64-mingw32-windres --preprocessor="$CC" --preprocessor-arg=-E --preprocessor-arg=-xc app.rc -O coff -o "$resource")
go build -trimpath -tags 'desktop production' -ldflags="-H windowsgui -s -w" -o "$out/LanPick.exe" ./cmd/desktop
go build -trimpath -ldflags="-s -w" -o "$out/receiver.exe" ./cmd/receiver
go list -deps -tags 'desktop production' -f '{{if .Module}}{{if not .Module.Main}}{{.Module.Path}} {{.Module.Dir}}{{end}}{{end}}' ./cmd/desktop | sort -u > .cache/bundle/modules.txt
GOROOT="$(go env GOROOT)" python3 packaging/notices.py
python3 packaging/windows/package.py
