//go:build ignore

// Loopback fixture for native browser downloads.
package main

import (
	"fmt"
	"lanpick"
	"lanpick/core"
	"os"
	"path/filepath"
)

func check(err error) {
	if err != nil {
		panic(err)
	}
}

func main() {
	dir, err := os.MkdirTemp("", "lanpick-share-")
	check(err)
	defer os.RemoveAll(dir)
	s, err := core.New(dir, dir)
	check(err)
	defer s.Close()
	check(s.Start("127.0.0.1:0", lanpick.Assets("mobile")))
	defer s.Stop()
	name := filepath.Join(dir, "测试 文件.txt")
	check(os.WriteFile(name, []byte("LanPick"), 0600))
	check(s.ShareFiles([]string{name}))
	view := s.View("")
	fmt.Println(view.URL)
	os.Stdin.Read(make([]byte, 1))
	s.Unshare(view.Shares[0].ID)
	os.Stdin.Read(make([]byte, 1))
}
