#!/bin/bash
set -eu
source env.sh
export CHROME=${CHROME:-$(node -p "require('playwright').chromium.executablePath()")}
node tests/history.cjs
node tests/pair.cjs
python3 -u tests/check.py
