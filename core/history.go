package core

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
	if err = tx.Commit(); err != nil {
		return err
	}
	for id, t := range s.tasks {
		if t.finished() {
			delete(s.tasks, id)
		}
	}
	s.notify()
	return nil
}
