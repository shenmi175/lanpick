package core

import "sort"

const historyPageSize = 20

func (t *Task) finished() bool { return t.State == "done" || t.State == "cancel" }

// Remove only terminal task metadata. A failed transaction leaves the queue intact.
func (s *Server) ClearHistory() error {
	s.mu.Lock()
	defer s.mu.Unlock()
	tx, err := s.db.Begin()
	if err != nil {
		return err
	}
	defer tx.Rollback()
	for id, t := range s.tasks {
		if t.finished() {
			if _, err = tx.Exec("DELETE FROM tasks WHERE id=?", id); err != nil {
				return err
			}
		}
	}
	if _, err = tx.Exec("DELETE FROM outgoing"); err != nil {
		return err
	}
	if err = tx.Commit(); err != nil {
		return err
	}
	for id, t := range s.tasks {
		if t.finished() {
			delete(s.tasks, id)
		}
	}
	clear(s.outgoing)
	s.historyError = false
	s.index = nil
	s.notify()
	return nil
}

// taskIndex groups tasks for the desktop while s.mu is held. Progress changes
// update the active tasks in place. New tasks change the map length, and
// completion, cancellation and clearing history invalidate the index.
type taskIndex struct {
	active, history []*Task
	recent          *Task
}

func (s *Server) indexedTasks() *taskIndex {
	if idx := s.index; idx != nil && len(idx.active)+len(idx.history) == len(s.tasks)+len(s.outgoing) {
		return idx
	}
	idx := &taskIndex{}
	for _, t := range s.tasks {
		if t.finished() {
			idx.history = append(idx.history, t)
		} else {
			idx.active = append(idx.active, t)
		}
	}
	for _, t := range s.outgoing {
		idx.history = append(idx.history, t)
	}
	sort.Slice(idx.history, func(i, j int) bool {
		a, b := idx.history[i], idx.history[j]
		if a.Updated == b.Updated {
			return a.ID > b.ID
		}
		return a.Updated > b.Updated
	})
	for _, t := range idx.history {
		if !t.Outgoing && t.State == "done" {
			idx.recent = t
			break
		}
	}
	s.index = idx
	return idx
}
