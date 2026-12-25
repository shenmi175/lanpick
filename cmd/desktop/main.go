package main

import (
	"context"
	_ "embed"
	"errors"
	"github.com/wailsapp/wails/v2"
	"github.com/wailsapp/wails/v2/pkg/options"
	"github.com/wailsapp/wails/v2/pkg/options/assetserver"
	"github.com/wailsapp/wails/v2/pkg/options/linux"
	wr "github.com/wailsapp/wails/v2/pkg/runtime"
	"lanpick"
	"lanpick/core"
	"log"
	"os"
	"path/filepath"
	"strings"
	"sync"
	"sync/atomic"
	"time"
)

type App struct {
	ctx      context.Context
	s        *core.Server
	mu       sync.Mutex
	root     string
	updating atomic.Bool
}

func (a *App) Networks() []core.NIC                 { return core.Networks() }
func (a *App) View(prev string, page int) core.View { return a.s.Page(prev, page) }
func (a *App) ClearHistory() error                  { return a.s.ClearHistory() }
func (a *App) Listen(ip string) error {
	a.mu.Lock()
	defer a.mu.Unlock()
	if ip == "off" {
		a.s.Stop()
		return nil
	}
	pref := filepath.Join(a.root, "ip")
	saved, _ := os.ReadFile(pref)
	nic, err := selectNetwork(core.Networks(), ip, string(saved))
	if err != nil {
		return err
	}
	a.s.Stop()
	if err := a.s.Start(nic.IP+":8787", lanpick.Assets("mobile")); err != nil {
		return err
	}
	return os.WriteFile(pref, []byte(networkPreference(nic)), 0600)
}

func networkPreference(n core.NIC) string {
	if n.Overlay {
		return "overlay:" + n.IP + ":" + n.Name
	}
	return n.IP
}

func selectNetwork(list []core.NIC, requested, saved string) (core.NIC, error) {
	// A remembered overlay must still match both the adapter and address.
	// Do not silently switch the listener to another network.
	var fallback core.NIC
	for _, n := range list {
		if requested != "" {
			if n.IP == requested {
				return n, nil
			}
			continue
		}
		if saved == networkPreference(n) {
			return n, nil
		}
		if !n.Overlay && fallback.IP == "" {
			fallback = n
		}
	}
	if requested != "" {
		return core.NIC{}, errors.New("网络接口不可用，请刷新后重新选择")
	}
	if strings.HasPrefix(saved, "overlay:") {
		return core.NIC{}, errors.New("上次的组网地址不可用，请连接组网客户端或在设置中选择其他网络")
	}
	if fallback.IP != "" {
		return fallback, nil
	}
	if len(list) > 0 {
		return core.NIC{}, errors.New("仅发现组网接口，请在设置中选择要使用的网络")
	}
	return core.NIC{}, errors.New("未发现可用网络，请检查局域网或组网客户端")
}
func (a *App) Action(id, op string) error     { return a.s.Control(id, op) }
func (a *App) UnshareAll()                    { a.s.UnshareAll() }
func (a *App) DropFiles(paths []string) error { return a.s.ShareFiles(paths) }
func (a *App) ShareFiles() error {
	paths, err := wr.OpenMultipleFilesDialog(a.ctx, wr.OpenDialogOptions{Title: "选择发给所有已配对设备的文件"})
	if err != nil || len(paths) == 0 {
		return err
	}
	return a.s.ShareFiles(paths)
}
func (a *App) Unshare(id string) { a.s.Unshare(id) }
func (a *App) Pick() error {
	d, e := wr.OpenDirectoryDialog(a.ctx, wr.OpenDialogOptions{Title: "选择保存位置"})
	if e != nil || d == "" {
		return e
	}
	return a.s.Directory(d)
}
func (a *App) Open(id string, folder bool) error {
	p := a.s.Path(id)
	if p == "" {
		return errors.New("找不到文件")
	}
	if folder {
		return showLocation(p, id != "")
	}
	if _, err := os.Stat(p); err != nil {
		if os.IsNotExist(err) {
			return errors.New("原文件不存在，可能已移动或改名")
		}
		return errors.New("无法访问文件，请检查保存目录和权限")
	}
	if err := openDefault(p); err != nil {
		return errors.New("无法打开文件，请检查默认应用，或点击文件夹图标查看文件")
	}
	return nil
}

//go:embed icon.png
var icon []byte

func main() {
	root, _ := os.UserConfigDir()
	root = filepath.Join(root, "LanPick")
	home, _ := os.UserHomeDir()
	s, e := core.New(root, filepath.Join(downloads(home), "LanPick"))
	if e != nil {
		log.Fatal(e)
	}
	a := &App{s: s, root: root}
	e = wails.Run(&options.App{DragAndDrop: &options.DragAndDrop{EnableFileDrop: true},
		Linux: &linux.Options{Icon: icon, ProgramName: "lanpick", WebviewGpuPolicy: linux.WebviewGpuPolicyNever}, SingleInstanceLock: &options.SingleInstanceLock{UniqueId: "org.lanpick.desktop"}, Title: "轻收 · LanPick", Width: 1000, Height: 720, MinWidth: 820, MinHeight: 630, AssetServer: &assetserver.Options{Assets: lanpick.Assets("desktop")}, OnStartup: func(ctx context.Context) {
			a.ctx = ctx
			go func() {
				for {
					select {
					case <-ctx.Done():
						return
					case <-s.Changes:
						wr.EventsEmit(ctx, "tasks")
						time.Sleep(800 * time.Millisecond)
					}
				}
			}()
		}, OnShutdown: func(context.Context) { s.Stop(); s.Close() }, Bind: []interface{}{a}})
	if e != nil {
		log.Fatal(e)
	}
}
