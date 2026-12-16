package main

import (
	"golang.org/x/sys/windows"
	"os"
	"os/exec"
	"path/filepath"
)

func downloads(home string) string {
	if path, err := windows.KnownFolderPath(windows.FOLDERID_Downloads, 0); err == nil && path != "" {
		return path
	}
	return filepath.Join(home, "Downloads")
}

func openDefault(path string) error {
	file, err := windows.UTF16PtrFromString(path)
	if err != nil {
		return err
	}
	return windows.ShellExecute(0, windows.StringToUTF16Ptr("open"), file, nil, nil, windows.SW_SHOWNORMAL)
}

func showLocation(path string, selectFile bool) error {
	if !selectFile {
		return openDefault(path)
	}
	if _, err := os.Stat(path); err != nil {
		return openDefault(filepath.Dir(path))
	}
	dir, err := windows.GetWindowsDirectory()
	if err != nil {
		return err
	}
	cmd := exec.Command(filepath.Join(dir, "explorer.exe"), "/select,", path)
	if err := cmd.Start(); err != nil {
		return err
	}
	go cmd.Wait()
	return nil
}
