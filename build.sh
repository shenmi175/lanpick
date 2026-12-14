#!/bin/bash
set -eu
source env.sh
node_modules/.bin/tsc
mkdir -p dist/mobile dist/desktop
for target in mobile desktop; do
 cp ui/index.html dist/$target/
 cp ui/theme.css dist/$target/
 node_modules/.bin/esbuild ui/$target.ts* --bundle --minify --jsx=automatic --outfile=dist/$target/app.js
done
node_modules/.bin/esbuild ui/hash.ts --bundle --minify --outfile=dist/mobile/hash.js
go build -trimpath -ldflags="-s -w" -o bin/receiver ./cmd/receiver
go build -trimpath -tags "desktop production webkit2_41" -ldflags="-s -w" -o bin/lanpick ./cmd/desktop
