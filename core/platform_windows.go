package core

import (
	"golang.org/x/sys/windows"
	"strings"
)

func freeBytes(path string) uint64 {
	p, err := windows.UTF16PtrFromString(path)
	if err != nil {
		return 0
	}
	var available uint64
	if windows.GetDiskFreeSpaceEx(p, &available, nil, nil) != nil {
		return 0
	}
	return available
}

// Win32 strips trailing spaces and periods. Reject aliases before creating a task.
func platformName(name string) bool {
	return !strings.ContainsAny(name, "<>\"|?*") && strings.TrimRight(name, " .") == name && strings.IndexFunc(name, func(c rune) bool { return c < 32 }) < 0
}
