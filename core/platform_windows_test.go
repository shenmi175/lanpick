package core

import "testing"

func TestWindowsStorage(t *testing.T) {
	if freeBytes(t.TempDir()) == 0 {
		t.Fatal("cannot read free disk space")
	}
	for _, name := range []string{"a?b", "video.mp4.", "a ", "x|y", "x:y", "a*b", "COM1.txt", "AUX", "NUL", "CON", "a\x01b", "C:\\file"} {
		if valid(name) {
			t.Errorf("accepted %q", name)
		}
	}
	if !valid("旅行 相册 (1).mp4") {
		t.Fatal("unicode filename rejected")
	}
}
