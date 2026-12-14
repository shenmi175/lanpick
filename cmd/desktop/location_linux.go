package main

import (
	"context"
	"errors"
	"net/url"
	"os"
	"os/exec"
	"path/filepath"
	"time"

	"github.com/godbus/dbus/v5"
)

const manager = "org.freedesktop.FileManager1"

func locationRequest(path string, selectFile bool) (string, string) {
	method := "ShowFolders"
	if selectFile {
		method = "ShowItems"
	}
	uri := url.URL{Scheme: "file", Path: path}
	return manager + "." + method, uri.String()
}

// Ask the file manager directly. The directory MIME handler may be an editor.
func showLocation(path string, selectFile bool) error {
	path, err := filepath.Abs(path)
	if err != nil {
		return err
	}
	if selectFile {
		if _, err := os.Stat(path); os.IsNotExist(err) {
			path = filepath.Dir(path)
			selectFile = false
		}
	}
	method, uri := locationRequest(path, selectFile)
	if bus, err := dbus.ConnectSessionBus(); err == nil {
		defer bus.Close()
		ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
		defer cancel()
		obj := bus.Object(manager, "/org/freedesktop/FileManager1")
		if obj.CallWithContext(ctx, method, 0, []string{uri}, "").Err == nil {
			return nil
		}
	}
	for _, name := range []string{"nautilus", "nemo", "dolphin", "thunar", "pcmanfm"} {
		bin, err := exec.LookPath(name)
		if err != nil {
			continue
		}
		args := []string{path}
		if selectFile {
			switch name {
			case "nautilus", "dolphin":
				args = []string{"--select", path}
			default:
				args = []string{filepath.Dir(path)}
			}
		}
		cmd := exec.Command(bin, args...)
		if cmd.Start() == nil {
			go cmd.Wait()
			return nil
		}
	}
	return errors.New("无法打开文件管理器，请检查桌面会话或文件管理器安装情况")
}
