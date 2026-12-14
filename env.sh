if [ -x "$PWD/.deps/pkg/mod/golang.org/toolchain@v0.0.1-go1.26.12.linux-amd64/bin/go" ]; then export PATH="$PWD/.deps/pkg/mod/golang.org/toolchain@v0.0.1-go1.26.12.linux-amd64/bin:$PATH"; fi
export GOPATH=$PWD/.deps GOCACHE=$PWD/.cache
export GOTOOLCHAIN=go1.26.12
export GOFLAGS=-buildvcs=false
