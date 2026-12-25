package main

import (
	"archive/tar"
	"archive/zip"
	"bytes"
	"compress/gzip"
	"context"
	"encoding/json"
	"io"
	"os"
	"path/filepath"
	"strings"
	"testing"
	"time"
)

func TestReleaseSelection(t *testing.T) {
	for _, tc := range []struct {
		goos string
		deb  bool
		name string
	}{
		{"linux", false, "lanpick-1.10.0-linux-amd64.tar.gz"},
		{"linux", true, "lanpick_1.10.0_amd64.deb"},
		{"windows", false, "LanPick-1.10.0-Windows-x64.zip"},
	} {
		r := release{Tag: "v1.10.0", Assets: []asset{{Name: tc.name, Size: 3, Digest: "sha256:ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad"}}}
		u, err := selectUpdate(r, "1.9.9", tc.goos, tc.deb)
		if err != nil || !u.Available || u.Name != tc.name {
			t.Fatal(u, err)
		}
		for _, data := range []string{"abc", "bad", "ab", "abcd"} {
			if (verifyDownload(io.Discard, strings.NewReader(data), u) == nil) != (data == "abc") {
				t.Fatal(data)
			}
		}
		for _, v := range []string{"1.10.0", "2.0.0"} {
			if next, err := selectUpdate(r, v, tc.goos, tc.deb); err != nil || next.Available {
				t.Fatal("downgrade")
			}
		}
		r.Assets[0].Digest = ""
		if _, err = selectUpdate(r, "1.0.0", tc.goos, tc.deb); err == nil {
			t.Fatal("missing digest")
		}
	}
}

func TestReplaceDesktop(t *testing.T) {
	for _, win := range []bool{false, true} {
		d := t.TempDir()
		exe := filepath.Join(d, "app")
		if err := os.WriteFile(exe, []byte("old"), 0755); err != nil {
			t.Fatal(err)
		}
		pkg, err := os.CreateTemp(d, "test")
		if err != nil {
			t.Fatal(err)
		}
		defer pkg.Close()
		u := Update{Name: "lanpick-1.3.0-linux-amd64.tar.gz"}
		if err = replaceDesktop(exe, pkg, u); err == nil {
			t.Fatal("empty archive")
		}
		if b, _ := os.ReadFile(exe); string(b) != "old" {
			t.Fatal("changed original")
		}
		if win {
			u.Name = "LanPick-1.3.0-Windows-x64.zip"
			z := zip.NewWriter(pkg)
			for _, name := range []string{"../unsafe", "LanPick.exe"} {
				w, err := z.Create(name)
				if err != nil {
					t.Fatal(err)
				}
				io.WriteString(w, "new")
			}
			if err = z.Close(); err != nil {
				t.Fatal(err)
			}
		} else {
			gz := gzip.NewWriter(pkg)
			tr := tar.NewWriter(gz)
			if err = tr.WriteHeader(&tar.Header{Name: "lanpick-1.3.0-linux-amd64/lanpick", Mode: 0755, Size: 3}); err != nil {
				t.Fatal(err)
			}
			io.WriteString(tr, "new")
			tr.Close()
			gz.Close()
		}
		info, err := pkg.Stat()
		if err != nil {
			t.Fatal(err)
		}
		u.Size = info.Size()
		if err = replaceDesktop(exe, pkg, u); err != nil {
			t.Fatal(err)
		}
		if b, _ := os.ReadFile(exe); !bytes.Equal(b, []byte("new")) {
			t.Fatal("wrong executable")
		}
	}
}

// Opt in to exercise the actual public release metadata and packages.
// Only unpack into a temporary directory. Never launch the downloaded binaries.
func TestPublishedPackages(t *testing.T) {
	if os.Getenv("LANPICK_TEST_RELEASE") != "1" {
		t.Skip("requires GitHub access")
	}
	ctx := context.Background()
	body, err := fetch(ctx, latestAPI, 15*time.Second)
	if err != nil {
		t.Fatal(err)
	}
	defer body.Close()
	var r release
	if err = json.NewDecoder(body).Decode(&r); err != nil {
		t.Fatal(err)
	}
	for _, platform := range []string{"linux", "windows"} {
		u, err := selectUpdate(r, "0.0.0", platform, false)
		if err != nil {
			t.Fatal(err)
		}
		t.Run(u.Name, func(t *testing.T) {
			src, err := fetch(ctx, releasePage+"/download/"+r.Tag+"/"+u.Name, time.Minute)
			if err != nil {
				t.Fatal(err)
			}
			defer src.Close()
			pkg, err := os.CreateTemp(t.TempDir(), "package")
			if err != nil {
				t.Fatal(err)
			}
			defer pkg.Close()
			if err = verifyDownload(pkg, src, u); err != nil {
				t.Fatal(err)
			}
			if err = unpack(pkg, u, io.Discard); err != nil {
				t.Fatal(err)
			}
		})
	}
}
