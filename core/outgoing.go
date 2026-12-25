package core

import (
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"time"
)

// Keep source paths out of the upload namespace and browser share metadata.
func outgoingRecord(item Share, state string) *Task {
	return &Task{ID: item.ID, Outgoing: true, Name: item.Name, Final: item.path, Size: item.Size, State: state, Updated: time.Now().UnixMilli()}
}

// Caller holds s.mu. Publish a batch and its history together.
func (s *Server) saveOutgoing(records []*Task) error {
	tx, err := s.db.Begin()
	if err != nil {
		return err
	}
	defer tx.Rollback()
	for _, t := range records {
		data, err := json.Marshal(t)
		if err != nil {
			return err
		}
		if _, err = tx.Exec("REPLACE INTO outgoing VALUES(?,?)", t.ID, string(data)); err != nil {
			return err
		}
	}
	if err = tx.Commit(); err != nil {
		return err
	}
	for _, t := range records {
		s.outgoing[t.ID] = t
	}
	s.index = nil
	s.notify()
	return nil
}

// Count bytes accepted by the HTTP writer, not bytes read from disk.
// Preserve the underlying writer's streaming fast path for large files.
type downloadResponse struct {
	http.ResponseWriter
	status  int
	written int64
	failed  bool
}

func (w *downloadResponse) WriteHeader(code int) {
	w.status = code
	w.ResponseWriter.WriteHeader(code)
}
func (w *downloadResponse) Write(b []byte) (int, error) {
	n, err := w.ResponseWriter.Write(b)
	w.written += int64(n)
	w.failed = w.failed || err != nil
	return n, err
}
func (w *downloadResponse) ReadFrom(r io.Reader) (int64, error) {
	n, err := io.Copy(w.ResponseWriter, r)
	w.written += n
	w.failed = w.failed || err != nil
	return n, err
}

func (s *Server) recordDownload(item Share, w *downloadResponse) {
	state := "failed"
	switch w.status {
	case http.StatusOK:
		if !w.failed && w.written == item.Size {
			state = "sent"
		}
	case http.StatusPartialContent:
		if !w.failed && w.written > 0 {
			state = "partial"
			if w.written == item.Size && w.Header().Get("Content-Range") == fmt.Sprintf("bytes 0-%d/%d", item.Size-1, item.Size) {
				state = "sent"
			}
		}
	case http.StatusGone:
		// The shared source was removed or replaced.
		state = "unavailable"
	default:
		// Conditional requests and invalid ranges are not transfers.
		return
	}
	s.mu.Lock()
	defer s.mu.Unlock()
	t := outgoingRecord(item, state)
	if old := s.outgoing[item.ID]; old != nil {
		t.SentCount = old.SentCount
	}
	if state == "sent" {
		t.SentCount++
	}
	if err := s.saveOutgoing([]*Task{t}); err != nil {
		s.historyError = true
		s.notify()
	}
}
