package core

import (
	"encoding/json"
	"errors"
	"mime"
	"net/http"
	"os"
	"path/filepath"
	"slices"
	"strings"
)

type Share struct {
	SentCount int `json:",omitempty"`
	ID, Name  string
	Size      int64
	path      string
	info      os.FileInfo
}

func (s *Server) ShareFiles(paths []string) error {
	var batch []Share
	for _, path := range paths {
		info, err := os.Lstat(path)
		if err != nil || !info.Mode().IsRegular() || !valid(info.Name()) || !filepath.IsAbs(path) {
			return errors.New("请选择可访问的普通文件，文件名需符合传输要求")
		}
		// Capture identity from an open handle, including on Windows.
		file, err := os.Open(path)
		if err != nil {
			return errors.New("无法读取所选文件")
		}
		info, err = file.Stat()
		file.Close()
		if err != nil || !info.Mode().IsRegular() {
			return errors.New("无法读取所选文件")
		}
		batch = append(batch, Share{ID: token(), Name: info.Name(), Size: info.Size(), path: path, info: info})
	}
	s.mu.Lock()
	defer s.mu.Unlock()
	if s.sessions == nil {
		return errors.New("请先启动接收服务")
	}
	// A second drop of the same path refreshes it without adding a duplicate.
	shares := slices.Clone(s.shares)
	changed := make(map[int]bool)
	for _, item := range batch {
		index := slices.IndexFunc(shares, func(f Share) bool { return f.path == item.path })
		if index < 0 {
			changed[len(shares)] = true
			shares = append(shares, item)
			continue
		}
		old := shares[index]
		if !os.SameFile(old.info, item.info) || old.Size != item.Size || !old.info.ModTime().Equal(item.info.ModTime()) {
			changed[index] = true
			shares[index] = item
		}
	}
	if len(changed) == 0 {
		return nil
	}
	records := make([]*Task, 0, len(changed))
	for i := range shares {
		if changed[i] {
			records = append(records, outgoingRecord(shares[i], "shared"))
		}
	}
	if err := s.saveOutgoing(records); err != nil {
		return errors.New("无法保存发送记录，未共享文件，请检查磁盘空间和权限")
	}
	s.shares = shares
	return nil
}

func (s *Server) UnshareAll() {
	s.mu.Lock()
	defer s.mu.Unlock()
	s.shares = nil
	s.notify()
}

func (s *Server) Unshare(id string) {
	s.mu.Lock()
	defer s.mu.Unlock()
	s.shares = slices.DeleteFunc(s.shares, func(f Share) bool { return f.ID == id })
	s.notify()
}

// Native browser downloads can't attach the page's Authorization header.
// Scope the session cookie to downloads and keep credentials out of URLs.
func (s *Server) listShares(w http.ResponseWriter, r *http.Request) {
	auth := strings.TrimPrefix(r.Header.Get("Authorization"), "Bearer ")
	s.mu.Lock()
	if !s.sessions[auth] {
		s.mu.Unlock()
		w.WriteHeader(401)
		return
	}
	files := append([]Share{}, s.shares...)
	s.mu.Unlock()
	http.SetCookie(w, &http.Cookie{Name: "lanpick", Value: auth, Path: "/download/", HttpOnly: true, SameSite: http.SameSiteStrictMode})
	w.Header().Set("Content-Type", "application/json")
	json.NewEncoder(w).Encode(files)
}

func (s *Server) download(w http.ResponseWriter, r *http.Request) {
	cookie, err := r.Cookie("lanpick")
	s.mu.Lock()
	if err != nil || !s.sessions[cookie.Value] {
		s.mu.Unlock()
		w.WriteHeader(401)
		return
	}
	var item Share
	for _, f := range s.shares {
		if f.ID == r.PathValue("id") {
			item = f
			break
		}
	}
	s.mu.Unlock()
	if item.path == "" {
		http.Error(w, "文件已撤回", 404)
		return
	}
	if r.Method == http.MethodGet {
		response := &downloadResponse{ResponseWriter: w}
		w = response
		defer func() { s.recordDownload(item, response) }()
	}
	file, err := os.Open(item.path)
	if err != nil {
		http.Error(w, "文件已不可用", 410)
		return
	}
	defer file.Close()
	info, err := file.Stat()
	if err != nil || !os.SameFile(info, item.info) || info.Size() != item.Size || !info.ModTime().Equal(item.info.ModTime()) {
		http.Error(w, "文件已更改，请在电脑上重新选择", 410)
		return
	}
	w.Header().Set("X-Content-Type-Options", "nosniff")
	w.Header().Set("Content-Type", "application/octet-stream")
	w.Header().Set("Content-Disposition", mime.FormatMediaType("attachment", map[string]string{"filename": item.Name}))
	w.Header().Set("ETag", `"`+item.ID+`"`)
	http.ServeContent(w, r, item.Name, info.ModTime(), file)
}
