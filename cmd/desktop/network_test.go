package main

import (
	"lanpick/core"
	"testing"
)

func TestSelectNetwork(t *testing.T) {
	lan := core.NIC{Name: "Wi-Fi", IP: "192.168.1.5"}
	mesh := core.NIC{Name: "tailscale0", IP: "100.80.0.1", Overlay: true}
	saved := networkPreference(mesh)
	both := []core.NIC{mesh, lan}
	for _, tc := range []struct {
		name                string
		list                []core.NIC
		request, preference string
		want                core.NIC
	}{
		{"default", both, "", "", lan},
		{"manual", both, mesh.IP, "", mesh},
		{"restore", both, "", saved, mesh},
		{"explicit LAN", both, lan.IP, saved, lan},
		{"no auto overlay", both[:1], "", "", core.NIC{}},
		{"overlay offline", both[1:], "", saved, core.NIC{}},
		{"unknown address", both, "0.0.0.0", "", core.NIC{}},
		{"changed interface", both, "", saved + "-new", core.NIC{}},
	} {
		t.Run(tc.name, func(t *testing.T) {
			got, err := selectNetwork(tc.list, tc.request, tc.preference)
			if got != tc.want || (err != nil) != (tc.want.IP == "") {
				t.Fatalf("got %+v err %v", got, err)
			}
		})
	}
}
