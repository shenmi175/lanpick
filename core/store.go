package core

import (
	"crypto/rand"
	"database/sql"
	"encoding/hex"
	"encoding/json"
	"errors"
	"fmt"
	_ "github.com/mattn/go-sqlite3"
	"net"
	"net/http"
	"os"
	"path/filepath"
	"strings"
	"sync"
	"time"
)

type Task struct {
	Outgoing                         bool `json:",omitempty"`
	SentCount                        int  `json:",omitempty"`
	ID, Name, Key, Dir, State, Final string
	Size, Offset, Updated            int64
	Speed                            float64
	busy                             bool
	last                             time.Time
}
type Server struct {
	pin             string
	attempts        map[string]int
	failures        int
	resetAt         time.Time
	mu              sync.Mutex
	db              *sql.DB
	tasks           map[string]*Task
	outgoing        map[string]*Task
	historyError    bool
	index           *taskIndex
	dir, host, code string
	until           time.Time
	sessions        map[string]bool
	shares          []Share
	slots           chan struct{}
	free            func(string) uint64
	HTTP            *http.Server
	listener        net.Listener
	Changes         chan struct{}
}

func token() string {
	b := make([]byte, 24)
	if _, e := rand.Read(b); e != nil {
		panic(e)
	}
	return hex.EncodeToString(b)
}
func New(root, dir string) (*Server, error) {
	if e := os.MkdirAll(root, 0700); e != nil {
		return nil, e
	}
	db, e := sql.Open("sqlite3", filepath.Join(root, "state.db")+"?_busy_timeout=3000")
	if e != nil {
		return nil, e
	}
	db.SetMaxOpenConns(1)
	s := &Server{Changes: make(chan struct{}, 1), db: db, tasks: map[string]*Task{}, outgoing: map[string]*Task{}, dir: dir, slots: make(chan struct{}, 2), free: freeBytes}
	_, e = db.Exec("CREATE TABLE IF NOT EXISTS tasks(id TEXT PRIMARY KEY,data TEXT); CREATE TABLE IF NOT EXISTS outgoing(id TEXT PRIMARY KEY,data TEXT); CREATE TABLE IF NOT EXISTS config(k TEXT PRIMARY KEY,v TEXT)")
	if e != nil {
		return nil, e
	}
	db.QueryRow("SELECT v FROM config WHERE k='dir'").Scan(&s.dir)
	if e = os.MkdirAll(s.dir, 0755); e != nil {
		return nil, e
	}
	rows, e := db.Query("SELECT data FROM tasks UNION ALL SELECT data FROM outgoing")
	if e != nil {
		return nil, e
	}
	defer rows.Close()
	for rows.Next() {
		var b []byte
		var t Task
		if e = rows.Scan(&b); e != nil {
			return nil, e
		}
		if e = json.Unmarshal(b, &t); e != nil {
			return nil, e
		}
		if t.Outgoing {
			s.outgoing[t.ID] = &t
		} else {
			s.tasks[t.ID] = &t
		}
	}
	if e = rows.Err(); e != nil {
		return nil, e
	}
	for _, t := range s.tasks {
		if t.State == "done" || t.State == "cancel" {
			t.clean()
			continue
		}
		if t.State != "paused" {
			t.State = "wait"
		}
		s.syncFile(t)
	}
	return s, nil
}
func (s *Server) Close() { s.db.Close() }
func (s *Server) Directory(d string) error {
	s.mu.Lock()
	defer s.mu.Unlock()
	_, e := s.db.Exec("REPLACE INTO config VALUES('dir',?)", d)
	if e == nil {
		s.dir = d
	}
	return e
}
func (s *Server) notify() {
	select {
	case s.Changes <- struct{}{}:
	default:
	}
}
func (s *Server) save(t *Task) error {
	defer s.notify()
	if t.finished() {
		s.index = nil
	}
	t.Updated = time.Now().UnixMilli()
	b, e := json.Marshal(t)
	if e != nil {
		return e
	}
	_, e = s.db.Exec("REPLACE INTO tasks VALUES(?,?)", t.ID, string(b))
	return e
}
func (t *Task) temp() string { return filepath.Join(t.Dir, ".lanpick", t.ID) }
func (t *Task) clean()       { os.Remove(t.temp()); os.Remove(t.temp() + ".info") }
func (s *Server) syncFile(t *Task) error {
	f, e := os.Lstat(t.temp())
	if e != nil || !f.Mode().IsRegular() {
		t.State = "error"
		return errors.New("临时文件不可用")
	}
	t.Offset = f.Size()
	if t.Offset != t.Size {
		return s.save(t)
	}
	ext := filepath.Ext(t.Name)
	for i := 0; ; i++ {
		name := t.Name
		if i > 0 {
			name = fmt.Sprintf("%s (%d)%s", strings.TrimSuffix(name, ext), i, ext)
		}
		path := filepath.Join(t.Dir, name)
		if old, err := os.Lstat(path); err == nil && os.SameFile(f, old) {
			t.Final = path
			break
		}
		if e = os.Link(t.temp(), path); os.IsExist(e) {
			continue
		}
		if e != nil {
			t.State = "error"
			return e
		}
		t.Final = path
		break
	}
	t.State = "done"
	t.Speed = 0
	if e = s.save(t); e != nil {
		t.State = "error"
		return e
	}
	t.clean()
	return nil
}
func (s *Server) Control(id, op string) error {
	s.mu.Lock()
	defer s.mu.Unlock()
	return s.control(s.tasks[id], op)
}
func (s *Server) control(t *Task, op string) error {
	if t == nil || t.State == "done" || t.State == "cancel" {
		return errors.New("任务已结束")
	}
	switch op {
	case "pause":
		t.State = "paused"
	case "resume":
		t.State = "wait"
		if !t.busy {
			return s.syncFile(t)
		}
	case "cancel":
		t.State = "cancel"
	default:
		return errors.New("未知操作")
	}
	t.Speed = 0
	e := s.save(t)
	if e == nil && op == "cancel" && !t.busy {
		t.clean()
	}
	return e
}
func (s *Server) Path(id string) string {
	s.mu.Lock()
	defer s.mu.Unlock()
	if id == "" {
		return s.dir
	}
	if t := s.outgoing[id]; t != nil {
		return t.Final
	}
	if t := s.tasks[id]; t != nil && t.State == "done" {
		return t.Final
	}
	return ""
}
