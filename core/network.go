package core

import (
	"crypto/rand"
	"encoding/base64"
	"fmt"
	"github.com/skip2/go-qrcode"
	"io/fs"
	"math/big"
	"net"
	"net/http"
	"os"
	"sort"
	"strings"
	"time"
)

type NIC struct{ Name, IP string }

func Networks() []NIC {
	out := []NIC{}
	ifs, _ := net.Interfaces()
	for _, i := range ifs {
		if i.Flags&net.FlagUp == 0 || i.Flags&net.FlagLoopback != 0 {
			continue
		}
		skip := false
		for _, p := range []string{"br-", "docker", "tailscale", "singbox", "tun", "virbr", "veth", "wg", "utun", "vmnet"} {
			if strings.HasPrefix(i.Name, p) {
				skip = true
			}
		}
		if skip {
			continue
		}
		aa, _ := i.Addrs()
		for _, a := range aa {
			ip, _, _ := net.ParseCIDR(a.String())
			if ip.To4() != nil && ip.IsPrivate() {
				out = append(out, NIC{i.Name, ip.String()})
			}
		}
	}
	return out
}
func (s *Server) Start(host string, assets fs.FS) error {
	l, e := net.Listen("tcp4", host)
	if e != nil {
		return e
	}
	s.mu.Lock()
	defer s.mu.Unlock()
	s.host = l.Addr().String()
	s.sessions = map[string]bool{}
	s.rotate()
	h := http.NewServeMux()
	h.Handle("/", http.FileServerFS(assets))
	h.HandleFunc("/api/", s.api)
	s.HTTP = &http.Server{Handler: http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.Host != l.Addr().String() {
			w.WriteHeader(403)
			return
		}
		w.Header().Set("Cache-Control", "no-store")
		w.Header().Set("X-Frame-Options", "DENY")
		w.Header().Set("Referrer-Policy", "no-referrer")
		h.ServeHTTP(w, r)
	}), ReadHeaderTimeout: 5 * time.Second, ReadTimeout: 3 * time.Minute, IdleTimeout: 45 * time.Second, MaxHeaderBytes: 16384}
	go s.HTTP.Serve(l)
	return nil
}
func (s *Server) Stop() {
	s.mu.Lock()
	h := s.HTTP
	s.host = ""
	s.sessions = nil
	s.mu.Unlock()
	if h != nil {
		h.Close()
	}
}
func (s *Server) rotate() {
	s.code = token()
	for {
		n, err := rand.Int(rand.Reader, big.NewInt(1000000))
		if err != nil {
			panic(err)
		}
		pin := fmt.Sprintf("%06d", n)
		if pin != s.pin {
			s.pin = pin
			break
		}
	}
	s.until = time.Now().Add(10 * time.Minute)
	s.resetAt = time.Time{}
}

type View struct {
	Dir, Host, URL, QR, PIN string
	Free                    uint64
	Tasks                   []Task
	Expires                 int64
}

func (s *Server) View(previous string) View {
	s.mu.Lock()
	defer s.mu.Unlock()
	v := View{Dir: s.dir, Host: s.host, Free: s.free(s.dir), Tasks: []Task{}}
	if s.host != "" {
		if time.Now().After(s.until) {
			s.rotate()
		}
		v.URL = "http://" + s.host + "/#" + s.code
		v.PIN = s.pin
		v.Expires = s.until.Unix()
		if previous != v.URL {
			b, _ := qrcode.Encode(v.URL, qrcode.Medium, 300)
			v.QR = "data:image/png;base64," + base64.StdEncoding.EncodeToString(b)
		}
	}
	for _, t := range s.tasks {
		c := *t
		if c.busy {
			if f, e := os.Stat(c.temp()); e == nil {
				c.Speed = float64(f.Size()-c.Offset) / time.Since(c.last).Seconds()
				c.Offset = f.Size()
			}
		}
		if time.Since(c.last) > 5*time.Second && !c.busy {
			c.Speed = 0
			if c.State == "sending" {
				c.State = "wait"
			}
		}
		v.Tasks = append(v.Tasks, c)
	}
	sort.Slice(v.Tasks, func(i, j int) bool { return v.Tasks[i].Updated > v.Tasks[j].Updated })
	return v
}
