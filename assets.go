package lanpick

import (
	"embed"
	"io/fs"
)

//go:embed dist
var assets embed.FS

func Assets(name string) fs.FS { f, _ := fs.Sub(assets, "dist/"+name); return f }
