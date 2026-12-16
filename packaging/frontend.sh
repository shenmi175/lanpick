#!/bin/bash
set -eu
node_modules/.bin/tsc
mkdir -p .cache/bundle dist/mobile dist/desktop
for target in mobile desktop; do
 cp ui/index.html dist/$target/
 cp ui/theme.css dist/$target/
 node_modules/.bin/esbuild ui/$target.ts* --bundle --minify --jsx=automatic --metafile=.cache/bundle/$target.json --outfile=dist/$target/app.js
done
node_modules/.bin/esbuild ui/hash.ts --bundle --minify --metafile=.cache/bundle/hash.json --outfile=dist/mobile/hash.js
