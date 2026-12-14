package main

import "testing"

func TestLocationRequest(t *testing.T) {
	for _, c := range []struct {
		path        string
		selectFile  bool
		method, uri string
	}{
		{"/tmp/LanPick", false, "ShowFolders", "file:///tmp/LanPick"},
		{"/tmp/图 1#2%.jpg", true, "ShowItems", "file:///tmp/%E5%9B%BE%201%232%25.jpg"},
	} {
		method, uri := locationRequest(c.path, c.selectFile)
		if method != "org.freedesktop.FileManager1."+c.method || uri != c.uri {
			t.Errorf("got %s %s", method, uri)
		}
	}
}
