package core

import (
	"net/http/httptest"
	"os"
	"path/filepath"
	"strings"
	"testing"
	"time"
)

func TestSpaceAndExpiry(t *testing.T) {
	d := t.TempDir()
	s, e := New(d, d)
	if e != nil {
		t.Fatal(e)
	}
	defer s.Close()
	s.sessions = map[string]bool{"accepted": true}
	s.until = time.Now().Add(-time.Minute)
	call := func(method, path, body string, want int) string {
		r := httptest.NewRequest(method, path, strings.NewReader(body))
		r.Header.Set("Authorization", "Bearer accepted")
		r.Header.Set("X-Key", strings.Repeat("a", 64)+"-1")
		r.Header.Set("Tus-Resumable", "1.0.0")
		if method == "POST" {
			r.Header.Set("Upload-Metadata", "name YQ==")
			r.Header.Set("Upload-Length", "4")
		} else {
			r.Header.Set("Upload-Offset", "0")
			r.Header.Set("Content-Type", "application/offset+octet-stream")
		}
		w := httptest.NewRecorder()
		s.api(w, r)
		if w.Code != want {
			t.Fatalf("%s %d %s", path, w.Code, w.Body.String())
		}
		return w.Header().Get("Location")
	}
	path := call("POST", "/api/files/", "", 201)
	free := s.free
	s.free = func(string) uint64 { return 0 }
	call("PATCH", path, "test", 507)
	s.free = free
	call("PATCH", path, "test", 204)
	b, _ := os.ReadFile(filepath.Join(d, "a"))
	if string(b) != "test" {
		t.Fatal("resume")
	}
}

func TestIdentityAndAuthorization(t *testing.T) {
	d := t.TempDir()
	s, e := New(d, d)
	if e != nil {
		t.Fatal(e)
	}
	defer s.Close()
	key := strings.Repeat("a", 64) + "-1"
	s.sessions = map[string]bool{"accepted": true}
	s.code = "old"
	s.until = time.Now().Add(-time.Second)
	s.tasks["ticket"] = &Task{ID: "ticket", Name: "sample", Key: key, Size: 50, State: "wait"}
	for _, test := range []struct {
		method, path, auth, fingerprint string
		code                            int
		response                        string
	}{
		{"POST", "/api/login", "old", "", 401, ""},
		{"GET", "/api/find?name=sample&size=50", "accepted", key, 200, "ticket"},
		{"GET", "/api/find?name=sample&size=51", "accepted", key, 200, ""},
		{"GET", "/api/find?name=sample&size=50", "accepted", strings.Repeat("b", 64) + "-1", 200, ""},
		{"GET", "/api/find?name=sample&size=50", "accepted", strings.Repeat("a", 64) + "-2", 200, ""},
		{"GET", "/api/files/ticket", "accepted", key, 405, ""},
		{"POST", "/api/action/ticket?op=cancel", "bad", key, 401, ""},
		{"HEAD", "/api/files/ticket", "bad", key, 401, ""},
	} {
		r := httptest.NewRequest(test.method, test.path, nil)
		r.Header.Set("Authorization", "Bearer "+test.auth)
		r.Header.Set("X-Key", test.fingerprint)
		r.Header.Set("Tus-Resumable", "1.0.0")
		w := httptest.NewRecorder()
		s.api(w, r)
		if w.Code != test.code || w.Body.String() != test.response {
			t.Errorf("%s %d %q", test.path, w.Code, w.Body.String())
		}
	}
}

func TestPairing(t *testing.T) {
	s := Server{sessions: map[string]bool{}}
	s.rotate()
	if len(s.pin) != 6 {
		t.Fatal("invalid PIN length")
	}
	s.pin = "001234"
	request := func(route, proof string, status int) string {
		method := "POST"
		if route == "session" {
			method = "GET"
		}
		r := httptest.NewRequest(method, "/api/"+route, nil)
		r.Header.Set("Authorization", "Bearer "+proof)
		w := httptest.NewRecorder()
		s.api(w, r)
		if w.Code != status {
			t.Fatalf("%s got %d, want %d", route, w.Code, status)
		}
		return w.Body.String()
	}
	request("session", s.pin, 401)
	request("login", s.pin, 401)
	session := request("pair", s.pin, 200)
	for i := 0; i < 5; i++ {
		request("pair", "999999", 401)
	}
	request("pair", s.pin, 429)
	request("login", s.code, 200)
	s.resetAt = time.Now().Add(-time.Second)
	request("pair", s.pin, 200)
	s.until = time.Now().Add(-time.Second)
	request("pair", s.pin, 401)
	s.rotate()
	request("pair", "001234", 401)
	request("session", session, 204)
	s.Stop()
	request("session", session, 401)
}
