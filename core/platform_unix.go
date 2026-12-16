//go:build !windows

package core

import "github.com/ricochet2200/go-disk-usage/du"

func freeBytes(path string) uint64 { return du.NewDiskUsage(path).Available() }
func platformName(string) bool     { return true }
