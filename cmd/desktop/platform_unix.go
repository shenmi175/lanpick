//go:build !windows

package main

import (
	"os/exec"
	"path/filepath"
	"runtime"
)

func downloads(home string) string { return filepath.Join(home, "Downloads") }

func openDefault(p string) error {
	cmd := "xdg-open"
	if runtime.GOOS == "darwin" {
		cmd = "open"
	}
	return exec.Command(cmd, p).Run()
}
