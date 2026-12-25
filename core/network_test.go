package core

import (
	"net"
	"os"
	"testing"
)

func TestNetworkAddress(t *testing.T) {
	const up = net.FlagUp
	for _, tt := range []struct {
		name, ip    string
		flags       net.Flags
		ok, overlay bool
	}{
		{"eth0", "192.168.3.9", up, true, false},
		{"Tailscale", "100.64.0.1", up, true, true},
		{"tailscale0", "100.127.255.255", up, true, true},
		{"tailscale0", "100.128.0.1", up, false, false},
		{"tailscale0", "100.63.255.254", up, false, false},
		{"eth0", "100.64.0.1", up, false, false},
		{"ZeroTier One [demo]", "10.8.0.4", up, true, true},
		{"ztxyz", "172.22.0.2", up, true, true},
		{"wg0", "10.8.0.1", up, true, true},
		{"Office", "10.8.0.1", up | net.FlagPointToPoint, true, true},
		{"tun1", "203.0.113.1", up, false, false},
		{"docker0", "172.17.0.1", up, false, false},
		{"tailscale0", "fd00::1", up, false, false},
		{"wg0", "10.8.0.1", 0, false, false},
		{"lo", "10.0.0.1", up | net.FlagLoopback, false, false},
	} {
		t.Run(tt.name+"-"+tt.ip, func(t *testing.T) {
			n, ok := networkAddress(net.Interface{Name: tt.name, Flags: tt.flags}, net.ParseIP(tt.ip))
			if ok != tt.ok || n.Overlay != tt.overlay || ok && (n.Name != tt.name || n.IP != tt.ip) {
				t.Fatalf("unexpected result %+v, %v", n, ok)
			}
		})
	}
}

func TestSwitchNetworkRevokesSessionsAndShares(t *testing.T) {
	d := t.TempDir()
	s, err := New(d, d)
	if err != nil {
		t.Fatal(err)
	}
	defer s.Close()
	defer s.Stop()
	if err = s.Start("127.0.0.1:0", os.DirFS(d)); err != nil {
		t.Fatal(err)
	}
	first := s.View("")
	s.sessions["paired"] = true
	s.shares = []Share{{ID: "temporary"}}
	s.Stop()
	if err = s.Start("127.0.0.2:0", os.DirFS(d)); err != nil {
		t.Fatal(err)
	}
	second := s.View(first.URL)
	if second.QR == "" || second.PIN == first.PIN || second.URL == first.URL || s.sessions["paired"] || len(second.Shares) != 0 {
		t.Fatal("network switch must reset pairing, sessions and shares")
	}
}
