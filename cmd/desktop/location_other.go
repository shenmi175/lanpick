//go:build !linux

package main

import "path/filepath"

func showLocation(path string, selectFile bool) error {
	if selectFile {
		path = filepath.Dir(path)
	}
	return openDefault(path)
}
