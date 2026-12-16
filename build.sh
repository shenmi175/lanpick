#!/bin/bash
set -eu
source env.sh
bash packaging/frontend.sh
go build -trimpath -ldflags="-s -w" -o bin/receiver ./cmd/receiver
go build -trimpath -tags "desktop production webkit2_41" -ldflags="-s -w" -o bin/lanpick ./cmd/desktop
