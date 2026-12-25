package core

import (
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"strings"
	"testing"
)

func TestDesktopShare(t *testing.T) {
	dir := t.TempDir()
	s, err := New(dir, dir)
	if err != nil {
		t.Fatal(err)
	}
	defer s.Close()
	if err = s.Start("127.0.0.1:0", os.DirFS(dir)); err != nil {
		t.Fatal(err)
	}
	defer s.Stop()
	name := filepath.Join(dir, "测试.txt")
	if err = os.WriteFile(name, []byte("abcdef"), 0600); err != nil {
		t.Fatal(err)
	}
	if err = s.ShareFiles([]string{name}); err != nil {
		t.Fatal(err)
	}
	view := s.View("")
	handler := s.HTTP.Handler
	request := func(path, auth string, cookie *http.Cookie, status int) *httptest.ResponseRecorder {
		r := httptest.NewRequest("GET", "http://"+view.Host+path, nil)
		if auth != "" {
			r.Header.Set("Authorization", "Bearer "+auth)
		}
		if cookie != nil {
			r.AddCookie(cookie)
		}
		r.Header.Set("Range", "bytes=1-3")
		w := httptest.NewRecorder()
		handler.ServeHTTP(w, r)
		if w.Code != status {
			t.Fatalf("got %d want %d", w.Code, status)
		}
		return w
	}
	request("/api/shares", "", nil, 401)
	pair := httptest.NewRequest("POST", "/api/pair", nil)
	pair.Header.Set("Authorization", "Bearer "+view.PIN)
	w := httptest.NewRecorder()
	s.api(w, pair)
	list := request("/api/shares", w.Body.String(), nil, 200)
	if strings.Contains(list.Body.String(), dir) || !strings.Contains(list.Body.String(), "测试.txt") {
		t.Fatal("unexpected metadata")
	}
	cookie := list.Result().Cookies()[0]
	id := view.Shares[0].ID
	path := "/download/" + id
	request(path, "", nil, 401)
	got := request(path, "", cookie, 206)
	if got.Body.String() != "bcd" || !strings.HasPrefix(got.Header().Get("Content-Disposition"), "attachment") {
		t.Fatal("range or disposition")
	}
	if err = os.Rename(name, name+".old"); err != nil {
		t.Fatal(err)
	}
	if err = os.WriteFile(name, []byte("secret"), 0600); err != nil {
		t.Fatal(err)
	}
	request(path, "", cookie, 410)
	s.Unshare(id)
	request(path, "", cookie, 404)
	if err = s.ShareFiles([]string{name}); err != nil {
		t.Fatal(err)
	}
	s.Stop()
	request(path, "", cookie, 401)
	if len(s.View("").Shares) != 0 {
		t.Fatal("shares survived stop")
	}
}
