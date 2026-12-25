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

func TestOutgoingHistory(t *testing.T) {
	d := t.TempDir()
	open := func() *Server {
		s, err := New(d, d)
		if err != nil {
			t.Fatal(err)
		}
		t.Cleanup(s.Close)
		return s
	}
	s := open()
	if err := s.Start("127.0.0.1:0", os.DirFS(d)); err != nil {
		t.Fatal(err)
	}
	defer s.Stop()
	name := filepath.Join(d, "shared.txt")
	if err := os.WriteFile(name, []byte("abc"), 0600); err != nil {
		t.Fatal(err)
	}
	share := func() {
		if err := s.ShareFiles([]string{name, name}); err != nil {
			t.Fatal(err)
		}
	}
	share()
	share()
	v := s.View("")
	id := v.Shares[0].ID
	expect := func(state string, count int) {
		t.Helper()
		page := s.View(v.URL)
		if page.Total != 1 || len(page.Tasks) != 0 || page.Recent != nil {
			t.Fatal("wrong task grouping")
		}
		task := page.History[0]
		if !task.Outgoing || task.State != state || task.SentCount != count || s.Path(task.ID) != name {
			t.Fatalf("want %s %d, got %s %d", state, count, task.State, task.SentCount)
		}
	}
	expect("shared", 0)
	if s.Control(id, "cancel") == nil {
		t.Fatal("upload control accepted a send ID")
	}
	s.sessions["test"] = true
	get := func(method, rng string, auth bool, code int) {
		t.Helper()
		r := httptest.NewRequest(method, "http://"+v.Host+"/download/"+id, nil)
		if auth {
			r.AddCookie(&http.Cookie{Name: "lanpick", Value: "test"})
		}
		if rng != "" {
			r.Header.Set("Range", rng)
		}
		w := httptest.NewRecorder()
		s.HTTP.Handler.ServeHTTP(w, r)
		if w.Code != code {
			t.Fatalf("status %d", w.Code)
		}
	}
	get("HEAD", "", true, 200)
	get("GET", "", false, 401)
	get("GET", "bytes=4-", true, 416)
	expect("shared", 0)
	get("GET", "bytes=1-", true, 206)
	expect("partial", 0)
	get("GET", "bytes=0-", true, 206)
	get("GET", "", true, 200)
	expect("sent", 2)
	if s.View(v.URL).Shares[0].SentCount != 2 {
		t.Fatal("missing live count")
	}
	if err := s.ClearHistory(); err != nil {
		t.Fatal(err)
	}
	if s.View(v.URL).Total != 0 || s.Path(id) != "" {
		t.Fatal("history not cleared")
	}
	get("GET", "", true, 200)
	expect("sent", 1)
	s.Unshare(id)
	expect("sent", 1)
	share()
	s.Stop()
	s.Close()
	s = open()
	v = s.View("")
	if v.Total != 2 || len(v.Tasks) != 0 || len(v.Shares) != 0 || v.Recent != nil {
		t.Fatal("restart restored shares or lost history")
	}
	for _, row := range v.History {
		if row.ID == id && row.State != "sent" || row.ID != id && row.State != "ended" {
			t.Fatal("wrong state on restart")
		}
	}
	if err := s.ClearHistory(); err != nil {
		t.Fatal(err)
	}
	s.Close()
	if open().View("").Total != 0 {
		t.Fatal("cleared history restored")
	}
	if data, err := os.ReadFile(name); err != nil || string(data) != "abc" {
		t.Fatal("source changed")
	}
}

func TestMixedHistoryAndInterruptedSend(t *testing.T) {
	d := t.TempDir()
	s, err := New(d, d)
	if err != nil {
		t.Fatal(err)
	}
	defer s.Close()
	received := &Task{ID: "received", Name: "received.txt", State: "done", Final: filepath.Join(d, "received.txt")}
	s.tasks[received.ID] = received
	if err := s.save(received); err != nil {
		t.Fatal(err)
	}
	item := Share{ID: "out", Name: "out.txt", Size: 15, path: filepath.Join(d, "out.txt")}
	s.recordDownload(item, &downloadResponse{status: 200, written: 7, failed: true})
	v := s.View("")
	if v.Total != 2 || v.Recent == nil || v.Recent.ID != received.ID {
		t.Fatal("send replaced recent receipt")
	}
	if tsk := s.outgoing[item.ID]; tsk.State != "failed" || tsk.SentCount != 0 {
		t.Fatal("interruption counted as a successful send")
	}
	if _, err := s.db.Exec("CREATE TRIGGER reject_clear BEFORE DELETE ON outgoing BEGIN SELECT RAISE(ABORT,'test'); END"); err != nil {
		t.Fatal(err)
	}
	if s.ClearHistory() == nil || s.View("").Total != 2 {
		t.Fatal("failed clear lost in-memory records")
	}
	var n int
	if err := s.db.QueryRow("SELECT count(*) FROM tasks").Scan(&n); err != nil || n != 1 {
		t.Fatal("failed clear removed incoming record")
	}
}
