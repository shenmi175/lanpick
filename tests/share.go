//go:build ignore

// Defaults to loopback. An explicit interface enables a same-host overlay smoke test.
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
	host := "127.0.0.1"
	if name := os.Getenv("LANPICK_TEST_OVERLAY"); name != "" {
		for _, n := range core.Networks() {
			if n.Overlay && n.Name == name {
				host = n.IP
				break
			}
		}
		if host == "127.0.0.1" {
			panic("selected overlay unavailable")
		}
	}
	check(s.Start(host+":0", lanpick.Assets("mobile")))
	defer s.Stop()
	name := filepath.Join(dir, "测试 文件.txt")
	check(os.WriteFile(name, []byte("LanPick"), 0600))
	check(s.ShareFiles([]string{name}))
	view := s.View("")
	fmt.Println(view.URL)
	os.Stdin.Read(make([]byte, 1))
	if os.Getenv("LANPICK_TEST_OVERLAY") != "" {
		data, err := os.ReadFile(filepath.Join(dir, "overlay-test.txt"))
		check(err)
		if string(data) != "LanPick upload" {
			panic("upload mismatch")
		}
		fmt.Println("upload verified")
	}
	s.Unshare(view.Shares[0].ID)
	for _, base := range []string{"自动.txt", "手动.txt"} {
		if _, err := os.Stdin.Read(make([]byte, 1)); err != nil {
			return
		}
		path := filepath.Join(dir, base)
		check(os.WriteFile(path, []byte(base), 0600))
		check(s.ShareFiles([]string{path}))
	}
	if _, err := os.Stdin.Read(make([]byte, 1)); err != nil {
		return
	}
	sent := 0
	for _, task := range s.View("").History {
		if task.Outgoing && task.State == "sent" && task.SentCount == 1 {
			sent++
		}
	}
	if sent != 3 {
		panic("unexpected desktop send history")
	}
	fmt.Println("history verified")
}
