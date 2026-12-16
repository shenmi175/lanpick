package core

import (
	"crypto/subtle"
	"github.com/tus/tusd/v2/pkg/filestore"
	tus "github.com/tus/tusd/v2/pkg/handler"
	"net"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"regexp"
	"strconv"
	"strings"
	"time"
	"unicode/utf8"
)

// Hold the small tus response until the file and SQLite commit succeed.
// Unwrap lets http.ResponseController extend deadlines on the real socket.
type pendingResponse struct {
	*httptest.ResponseRecorder
	socket http.ResponseWriter
}

func (r *pendingResponse) Unwrap() http.ResponseWriter { return r.socket }

var keyPattern = regexp.MustCompile("^[a-f0-9]{64}-[0-9]{1,16}$")

func valid(n string) bool {
	return platformName(n) && utf8.ValidString(n) && len(n) > 0 && len(n) <= 230 && !strings.HasPrefix(n, ".") && filepath.IsLocal(n) && !strings.ContainsAny(n, "/\\:\x00\r\n")
}
func (s *Server) api(w http.ResponseWriter, r *http.Request) {
	s.mu.Lock()
	defer s.mu.Unlock()
	auth := strings.TrimPrefix(r.Header.Get("Authorization"), "Bearer ")
	p := strings.TrimPrefix(r.URL.Path, "/api/")
	if (p == "login" || p == "pair") && r.Method == "POST" {
		now := time.Now()
		if s.sessions == nil || !now.Before(s.until) {
			w.WriteHeader(401)
			return
		}
		if p == "pair" {
			if !now.Before(s.resetAt) {
				s.attempts = map[string]int{}
				s.failures = 0
				s.resetAt = now.Add(time.Minute)
			}
			ip, _, _ := net.SplitHostPort(r.RemoteAddr)
			if s.attempts[ip] >= 5 || s.failures >= 20 {
				w.WriteHeader(429)
				return
			}
			if len(auth) != 6 || subtle.ConstantTimeCompare([]byte(auth), []byte(s.pin)) != 1 {
				s.attempts[ip]++
				s.failures++
				w.WriteHeader(401)
				return
			}
		} else if auth != s.code {
			w.WriteHeader(401)
			return
		}
		session := token()
		s.sessions[session] = true
		w.Write([]byte(session))
		return
	}
	if !s.sessions[auth] {
		w.WriteHeader(401)
		return
	}
	if p == "session" && r.Method == "GET" {
		w.WriteHeader(204)
		return
	}
	key := r.Header.Get("X-Key")
	if !keyPattern.MatchString(key) {
		w.WriteHeader(400)
		return
	}
	if p == "find" && r.Method == "GET" {
		for _, t := range s.tasks {
			if t.Key == key && t.State != "cancel" && t.State != "done" && t.Name == r.URL.Query().Get("name") && strconv.FormatInt(t.Size, 10) == r.URL.Query().Get("size") {
				w.Write([]byte(t.ID))
				return
			}
		}
		return
	}
	if strings.HasPrefix(p, "action/") && r.Method == "POST" {
		t := s.tasks[strings.TrimPrefix(p, "action/")]
		if t == nil || t.Key != key || s.control(t, r.URL.Query().Get("op")) != nil {
			w.WriteHeader(409)
		}
		return
	}
	if !strings.HasPrefix(p, "files/") || r.Header.Get("Tus-Resumable") != "1.0.0" || r.Header.Get("Upload-Concat")+r.Header.Get("X-HTTP-Method-Override")+r.Header.Get("Upload-Defer-Length") != "" {
		w.WriteHeader(400)
		return
	}
	id := strings.TrimPrefix(p, "files/")
	t := s.tasks[id]
	dir := s.dir
	create := id == "" && r.Method == "POST"
	if create {
		name := tus.ParseMetadataHeader(r.Header.Get("Upload-Metadata"))["name"]
		size, e := strconv.ParseInt(r.Header.Get("Upload-Length"), 10, 64)
		if e != nil || size < 0 || !valid(name) || r.ContentLength != 0 || r.Header.Get("Content-Type") != "" {
			w.WriteHeader(400)
			return
		}
		for _, v := range s.tasks {
			if v.Key == key && v.Size == size && v.Name == name && v.State != "cancel" && v.State != "done" {
				w.WriteHeader(409)
				return
			}
		}
		t = &Task{ID: token(), Dir: dir, Key: key, Size: size, Name: name, State: "wait"}
		d := filepath.Dir(t.temp())
		os.Mkdir(d, 0700)
		if f, e := os.Lstat(d); e != nil || !f.IsDir() {
			w.WriteHeader(507)
			return
		}
	} else {
		if t == nil || t.Key != key {
			w.WriteHeader(404)
			return
		}
		dir = t.Dir
		if t.State == "cancel" {
			w.WriteHeader(410)
			return
		}
		if t.busy {
			w.WriteHeader(423)
			return
		}
		if t.State == "done" {
			if r.Method != "HEAD" {
				w.WriteHeader(409)
				return
			}
			n := strconv.FormatInt(t.Size, 10)
			w.Header().Set("Upload-Length", n)
			w.Header().Set("Upload-Offset", n)
			w.Header().Set("Tus-Resumable", "1.0.0")
			return
		}
		if t.State == "paused" {
			w.WriteHeader(423)
			return
		}
		if r.Method == "PATCH" {
			if r.ContentLength < 0 || r.ContentLength > 8<<20 {
				w.WriteHeader(413)
				return
			}
			if s.free(dir) < uint64(r.ContentLength)+(1<<20) {
				t.State = "space"
				s.save(t)
				w.WriteHeader(507)
				return
			}
		} else if r.Method != "HEAD" {
			w.WriteHeader(405)
			return
		}
	}
	composer := tus.NewStoreComposer()
	store := filestore.New(filepath.Join(dir, ".lanpick"))
	store.UseIn(composer)
	h, e := tus.NewUnroutedHandler(tus.Config{StoreComposer: composer, BasePath: "/api/files/", DisableDownload: true, PreUploadCreateCallback: func(tus.HookEvent) (tus.HTTPResponse, tus.FileInfoChanges, error) {
		return tus.HTTPResponse{}, tus.FileInfoChanges{ID: t.ID}, nil
	}})
	if e != nil {
		w.WriteHeader(500)
		return
	}
	r.URL.Path = "/" + id
	rec := &pendingResponse{httptest.NewRecorder(), w}
	method := h.PostFile
	if !create {
		method = h.HeadFile
	}
	if r.Method == "PATCH" {
		select {
		case s.slots <- struct{}{}:
			defer func() { <-s.slots }()
		default:
			w.WriteHeader(429)
			return
		}
		method = h.PatchFile
		t.busy = true
		t.State = "sending"
		t.last = time.Now()
		s.notify()
		start := time.Now()
		prev := t.Offset
		s.mu.Unlock()
		func() {
			defer func() { s.mu.Lock(); t.busy = false }()
			h.Middleware(http.HandlerFunc(method)).ServeHTTP(rec, r)
		}()
		if t.State == "cancel" {
			t.clean()
			w.WriteHeader(410)
			return
		}
		if f, err := os.Stat(t.temp()); err == nil {

			t.Speed = float64(f.Size()-prev) / time.Since(start).Seconds()
			t.last = time.Now()
		}
	} else {
		h.Middleware(http.HandlerFunc(method)).ServeHTTP(rec, r)
	}
	if create {
		if rec.Code != 201 {
			t.clean()
			w.WriteHeader(rec.Code)
			return
		}
		s.tasks[t.ID] = t
	}
	if e = s.syncFile(t); e != nil {
		w.WriteHeader(507)
		return
	}
	for k, v := range rec.Header() {
		w.Header()[k] = v
	}
	w.WriteHeader(rec.Code)
	w.Write(rec.Body.Bytes())
}
