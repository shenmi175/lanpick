package core

import (
	"fmt"
	"os"
	"path/filepath"
	"testing"
	"testing/fstest"
	"time"
)

func TestHistoryPagesAndClear(t *testing.T) {
	dir := t.TempDir()
	s, err := New(dir, dir)
	if err != nil {
		t.Fatal(err)
	}
	defer s.Close()
	final := filepath.Join(dir, "kept.jpg")
	if err = os.WriteFile(final, []byte("keep"), 0600); err != nil {
		t.Fatal(err)
	}
	for i := 0; i < 41; i++ {
		task := &Task{ID: fmt.Sprintf("%02d", i), State: "done", Dir: dir, Final: final}
		if i == 0 {
			task.State = "cancel"
		}
		s.tasks[task.ID] = task
		if err = s.save(task); err != nil {
			t.Fatal(err)
		}
	}
	pending := &Task{ID: "pending", Dir: dir, Size: 10, State: "paused"}
	s.tasks[pending.ID] = pending
	if err = os.Mkdir(filepath.Dir(pending.temp()), 0700); err != nil {
		t.Fatal(err)
	}
	if err = os.WriteFile(pending.temp(), []byte("part"), 0600); err != nil {
		t.Fatal(err)
	}
	if err = s.save(pending); err != nil {
		t.Fatal(err)
	}
	for i, n := range []int{20, 20, 1} {
		v := s.Page("", i+1)
		if len(v.Tasks) != 1 || v.Tasks[0].ID != "pending" || v.Total != 41 || len(v.History) != n || v.Pages != 3 || v.History[0].ID != fmt.Sprintf("%02d", 40-20*i) {
			t.Fatalf("bad page %d", i+1)
		}
	}
	if err = s.ClearHistory(); err != nil {
		t.Fatal(err)
	}
	v := s.Page("", 3)
	if v.Page != 1 || v.Total != 0 || len(v.Tasks) != 1 {
		t.Fatal("clear failed")
	}
	for _, file := range []string{final, pending.temp()} {
		if st, err := os.Stat(file); err != nil || st.Size() != 4 {
			t.Fatal("file affected")
		}
	}
	var id string
	if err = s.db.QueryRow("SELECT group_concat(id) FROM tasks").Scan(&id); err != nil || id != "pending" {
		t.Fatal("wrong persisted tasks", id, err)
	}
}

func TestRestartReceiver(t *testing.T) {
	dir := t.TempDir()
	s, err := New(dir, dir)
	if err != nil {
		t.Fatal(err)
	}
	defer s.Close()
	defer s.Stop()
	start := func(addr string) {
		if err := s.Start(addr, fstest.MapFS{}); err != nil {
			t.Fatal(err)
		}
	}
	start("127.0.0.1:0")
	first := s.View("")
	s.sessions["old"] = true
	s.Stop()
	stopped := s.View(first.URL)
	if stopped.Online || stopped.Host != first.Host || stopped.PIN != first.PIN || stopped.URL != first.URL {
		t.Fatal("stopped view changed")
	}
	start(first.Host)
	resumed := s.View(first.URL)
	if !resumed.Online || resumed.PIN != first.PIN || resumed.URL != first.URL || s.sessions["old"] {
		t.Fatal("pairing did not resume safely")
	}
	s.Stop()
	s.until = time.Now().Add(-time.Second)
	start(first.Host)
	if v := s.View(first.URL); v.PIN == first.PIN || v.URL == first.URL {
		t.Fatal("expired pairing reused")
	}
}

func BenchmarkPageWithHistory(b *testing.B) {
	s := &Server{tasks: map[string]*Task{}, free: func(string) uint64 { return 0 }}
	for i := 0; i < 10000; i++ {
		id := fmt.Sprint(i)
		s.tasks[id] = &Task{ID: id, State: "done", Updated: int64(i)}
	}
	s.Page("", 1)
	b.ReportAllocs()
	b.ResetTimer()
	for i := 0; i < b.N; i++ {
		s.Page("", 1)
	}
}

func TestIndexTracksActiveAndFinished(t *testing.T) {
	d := t.TempDir()
	s, err := New(d, d)
	if err != nil {
		t.Fatal(err)
	}
	defer s.Close()
	s.Page("", 1)
	task := &Task{ID: "new", State: "wait", Dir: d, Size: 12}
	s.tasks[task.ID] = task
	if len(s.Page("", 1).Tasks) != 1 {
		t.Fatal("new task missing")
	}
	task.Offset = 7
	if v := s.Page("", 1); len(v.Tasks) != 1 || v.Tasks[0].Offset != 7 {
		t.Fatal("stale progress")
	}
	task.State = "done"
	if err = s.save(task); err != nil {
		t.Fatal(err)
	}
	if v := s.Page("", 1); len(v.Tasks) != 0 || v.Total != 1 || v.Recent == nil || v.Recent.ID != "new" {
		t.Fatal("completion missing")
	}
	s.tasks["other"] = &Task{ID: "other", State: "wait", Dir: d}
	s.Page("", 1)
	if err = s.Control("other", "cancel"); err != nil {
		t.Fatal(err)
	}
	if v := s.Page("", 1); len(v.Tasks) != 0 || v.Total != 2 || v.Recent.ID != "new" {
		t.Fatal("cancellation missing")
	}
	if err = s.ClearHistory(); err != nil {
		t.Fatal(err)
	}
	if v := s.Page("", 1); v.Total != 0 || v.Recent != nil {
		t.Fatal("stale history")
	}
}
