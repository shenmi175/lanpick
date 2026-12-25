package main

import (
	"archive/tar"
	"archive/zip"
	"compress/gzip"
	"context"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"errors"
	"fmt"
	"go/version"
	"io"
	"net/http"
	"os"
	"path/filepath"
	"regexp"
	"runtime"
	"strings"
	"time"

	wr "github.com/wailsapp/wails/v2/pkg/runtime"
	"lanpick"
)

const releasePage = "https://github.com/shenmi175/lanpick/releases"
const latestAPI = "https://api.github.com/repos/shenmi175/lanpick/releases/latest"
const maxPackage = 128 << 20

var stableTag = regexp.MustCompile(`^v(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)$`)
var invalidPackage = errors.New("更新包不完整或校验失败，未安装")

type release struct {
	Tag               string `json:"tag_name"`
	Draft, Prerelease bool
	Assets            []asset
}
type asset struct {
	Name, Digest string
	Size         int64
}
type Update struct {
	Version, Name  string
	Size           int64
	Available, Deb bool
	digest         string
}

func selectUpdate(r release, current, platform string, deb bool) (Update, error) {
	if r.Draft || r.Prerelease || !stableTag.MatchString(r.Tag) || !stableTag.MatchString("v"+current) {
		return Update{}, errors.New("无法识别正式版本号")
	}
	v := r.Tag[1:]
	u := Update{Version: v, Deb: deb}
	if version.Compare("go"+v, "go"+current) <= 0 {
		return u, nil
	}
	switch {
	case platform == "windows":
		u.Name = "LanPick-" + v + "-Windows-x64.zip"
	case platform == "linux" && deb:
		u.Name = "lanpick_" + v + "_amd64.deb"
	case platform == "linux":
		u.Name = "lanpick-" + v + "-linux-amd64.tar.gz"
	default:
		return Update{}, errors.New("当前平台请前往发布页下载")
	}
	for _, a := range r.Assets {
		if a.Name != u.Name {
			continue
		}
		hash, err := hex.DecodeString(strings.TrimPrefix(a.Digest, "sha256:"))
		if !strings.HasPrefix(a.Digest, "sha256:") || err != nil || len(hash) != sha256.Size || a.Size <= 0 || a.Size > maxPackage {
			return Update{}, invalidPackage
		}
		u.Size, u.digest, u.Available = a.Size, hex.EncodeToString(hash), true
		return u, nil
	}
	return Update{}, errors.New("新版尚未提供对应的安装包，请稍后再试")
}

func fetch(ctx context.Context, url string, timeout time.Duration) (io.ReadCloser, error) {
	client := http.Client{Timeout: timeout, CheckRedirect: func(req *http.Request, via []*http.Request) error {
		h := req.URL.Hostname()
		if len(via) > 5 || req.URL.Scheme != "https" || (h != "github.com" && !strings.HasSuffix(h, ".githubusercontent.com")) {
			return errors.New("更新地址异常")
		}
		return nil
	}}
	req, err := http.NewRequestWithContext(ctx, "GET", url, nil)
	if err != nil {
		return nil, err
	}
	req.Header.Set("User-Agent", "LanPick/"+lanpick.Version())
	resp, err := client.Do(req)
	if err != nil {
		return nil, errors.New("无法连接 GitHub，请检查网络后重试")
	}
	if resp.StatusCode != 200 {
		resp.Body.Close()
		return nil, fmt.Errorf("GitHub 返回 %d，请稍后重试", resp.StatusCode)
	}
	return resp.Body, nil
}

func (a *App) Version() string { return lanpick.Version() }
func (a *App) Releases()       { wr.BrowserOpenURL(a.ctx, releasePage+"/latest") }
func (a *App) CheckUpdate() (Update, error) {
	if runtime.GOARCH != "amd64" {
		return Update{}, errors.New("当前架构请前往发布页下载")
	}
	exe, err := os.Executable()
	if err != nil {
		return Update{}, err
	}
	body, err := fetch(a.ctx, latestAPI, 15*time.Second)
	if err != nil {
		return Update{}, err
	}
	defer body.Close()
	var r release
	if json.NewDecoder(io.LimitReader(body, 2<<20)).Decode(&r) != nil {
		return Update{}, errors.New("无法读取 GitHub 版本信息")
	}
	return selectUpdate(r, lanpick.Version(), runtime.GOOS, exe == "/usr/bin/lanpick")
}

func verifyDownload(dst io.Writer, src io.Reader, u Update) error {
	hash := sha256.New()
	n, err := io.Copy(io.MultiWriter(dst, hash), io.LimitReader(src, u.Size+1))
	if err != nil || n != u.Size || hex.EncodeToString(hash.Sum(nil)) != u.digest {
		return invalidPackage
	}
	return nil
}

// Read only the expected desktop binary. Never extract archive paths to disk.
func unpack(pkg *os.File, u Update, dst io.Writer) error {
	copyBinary := func(r io.Reader, size int64) error {
		if size <= 0 || size > maxPackage {
			return invalidPackage
		}
		n, err := io.Copy(dst, io.LimitReader(r, size+1))
		if err != nil || n != size {
			return invalidPackage
		}
		return nil
	}
	if strings.HasSuffix(u.Name, ".zip") {
		z, err := zip.NewReader(pkg, u.Size)
		if err != nil {
			return invalidPackage
		}
		for _, f := range z.File {
			if f.Name != "LanPick.exe" || !f.Mode().IsRegular() {
				continue
			}
			r, err := f.Open()
			if err != nil {
				return invalidPackage
			}
			defer r.Close()
			return copyBinary(r, int64(f.UncompressedSize64))
		}
	} else {
		if _, err := pkg.Seek(0, 0); err != nil {
			return err
		}
		gz, err := gzip.NewReader(pkg)
		if err != nil {
			return invalidPackage
		}
		defer gz.Close()
		tr := tar.NewReader(io.LimitReader(gz, maxPackage))
		for {
			h, err := tr.Next()
			if err != nil {
				break
			}
			if h.Name == strings.TrimSuffix(u.Name, ".tar.gz")+"/lanpick" && h.Typeflag == tar.TypeReg {
				return copyBinary(tr, h.Size)
			}
		}
	}
	return invalidPackage
}

func replaceDesktop(exe string, pkg *os.File, u Update) error {
	next, err := os.CreateTemp(filepath.Dir(exe), ".lanpick-update-*")
	if err != nil {
		return errors.New("程序目录不可写，请前往发布页手动更新")
	}
	defer os.Remove(next.Name())
	err = unpack(pkg, u, next)
	if err == nil {
		err = next.Chmod(0755)
	}
	if err == nil {
		err = next.Sync()
	}
	closeErr := next.Close()
	if err != nil {
		return err
	}
	if closeErr != nil {
		return closeErr
	}
	if runtime.GOOS != "windows" {
		return os.Rename(next.Name(), exe)
	}
	// Windows cannot overwrite a running executable. Move it aside first.
	backup := next.Name() + ".old"
	if err = os.Rename(exe, backup); err != nil {
		return errors.New("无法替换运行中的程序，请前往发布页手动更新")
	}
	if err = os.Rename(next.Name(), exe); err != nil {
		if os.Rename(backup, exe) != nil {
			return fmt.Errorf("请手动还原旧版文件 %s", backup)
		}
		return err
	}
	return nil
}

func (a *App) InstallUpdate(want string) (string, error) {
	if !a.updating.CompareAndSwap(false, true) {
		return "", errors.New("正在更新，请勿重复操作")
	}
	defer a.updating.Store(false)
	u, err := a.CheckUpdate()
	if err != nil {
		return "", err
	}
	if !u.Available || u.Version != want {
		return "", errors.New("发布版本已变化，请重新检查")
	}
	exe, err := os.Executable()
	if err != nil {
		return "", err
	}
	body, err := fetch(a.ctx, releasePage+"/download/v"+u.Version+"/"+u.Name, 5*time.Minute)
	if err != nil {
		return "", err
	}
	defer body.Close()
	dir, err := os.MkdirTemp("", "lanpick-update-")
	if err != nil {
		return "", err
	}
	keep := false
	defer func() {
		if !keep {
			os.RemoveAll(dir)
		}
	}()
	pkg, err := os.OpenFile(filepath.Join(dir, u.Name), os.O_CREATE|os.O_EXCL|os.O_RDWR, 0600)
	if err != nil {
		return "", err
	}
	defer pkg.Close()
	if err = verifyDownload(pkg, body, u); err != nil {
		return "", err
	}
	if u.Deb {
		if err = pkg.Close(); err != nil {
			return "", err
		}
		keep = true
		if openDefault(pkg.Name()) != nil {
			_ = showLocation(pkg.Name(), true)
			return "请使用系统安装器打开 " + pkg.Name(), nil
		}
		return "请在系统安装器中完成更新，然后重新打开轻收", nil
	}
	if err = replaceDesktop(exe, pkg, u); err != nil {
		return "", err
	}
	return "已更新至 v" + u.Version + "，传输结束后请退出并重新打开轻收", nil
}
