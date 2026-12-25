package lanpick

import (
	"embed"
	"encoding/json"
	"io/fs"
)

//go:embed dist
var assets embed.FS

func Assets(name string) fs.FS { f, _ := fs.Sub(assets, "dist/"+name); return f }

//go:embed package.json
var manifest []byte

func Version() string {
	var pkg struct{ Version string }
	if err := json.Unmarshal(manifest, &pkg); err != nil {
		panic(err)
	}
	return pkg.Version
}
