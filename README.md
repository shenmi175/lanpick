# LanPick 轻收

<img src="packaging/lanpick.svg" alt="LanPick" width="72" align="right">

**Transfer photos, videos and files from a phone or desktop browser to Windows or Ubuntu over local Wi-Fi.** Scan a QR code or enter a six-digit PIN. Interrupted uploads can resume after a browser or desktop restart. No phone app, account, internet connection or cloud relay is required at runtime.

**手机传文件到电脑，局域网离线直传。** 手机浏览器扫码或输入六位连接码，批量发送照片、视频和普通文件，支持断点续传。

[Download for Windows x64 and Ubuntu 24.04 amd64](https://github.com/shenmi175/lanpick/releases/latest) · [中文使用指南](README.zh-CN.md) · [Coding agent guide](AGENTS.md) · [Source index](llms.txt) · [Ubuntu test report](report/REPORT.md)

## See LanPick in action

![Ubuntu desktop showing the QR code, PIN and received files](docs/images/desktop.png)

| Pair with a six-digit PIN | Select files and check the upload queue |
| :---: | :---: |
| <img src="docs/images/pair.png" alt="Pair with a six-digit PIN" width="300"> | <img src="docs/images/upload.png" alt="Select files and check the upload queue" width="300"> |

The v1.0 desktop screenshot uses an isolated loopback receiver. The mobile views were captured in Chromium with sample files. The demo session is closed. Use the address and credentials shown on your own computer.

## What changed in v1.2

Windows x64 joins Ubuntu as a receiver. Desktop browsers support dropping multiple files into the paired sender page. The Windows ZIP is unsigned and may trigger SmartScreen.

## What changed in v1.1

- Finished and cancelled transfers move to **传输记录**, with 20 entries per page. **设置 → 清空记录** removes history only. Files and unfinished transfers stay on disk.
- Stopping reception keeps the layout in place and revokes browser sessions. Starting again at the same address within the original validity period reuses the QR code and PIN. Pair again to reconnect.
- On Linux, the folder button asks the file manager to reveal the received file. If the file was moved or renamed, open the original folder to locate it manually.

## When to use LanPick

| Need | Behavior |
| --- | --- |
| Move large videos off a phone | The browser streams the selected files directly to a Go HTTP server. LanPick does no transcoding or compression. |
| Connect without a QR scanner | Open the HTTP address shown on the desktop and enter the current PIN. |
| Send from another computer | Pair in a desktop browser, then drop one or more files anywhere on the page. Two files upload at a time. Folders are skipped. |
| Recover from a dropped connection | The browser retries automatically. After closing the page, reconnect and select the same original file. |
| Keep existing files | Completed files receive a numbered suffix on name collisions. |
| Test a receiver without a desktop | Run the headless binary on loopback with a disposable data directory. |

**Scope** — One-way uploads on a trusted LAN. HTTP traffic is unencrypted. Keep the QR code, PIN and session token private. Do not expose the receiver to the internet. The desktop UI and mobile page are in Simplified Chinese. Ubuntu 24.04 x86-64 is the tested platform. The Windows x64 receiver has been exercised under Wine. Native Windows desktop validation is pending. macOS remains unverified.

## Build and run on Ubuntu

Use Go 1.26.12, Node.js 22 with npm, and a C toolchain. The first build downloads dependencies. All UI assets are embedded in the resulting binaries.

```bash
sudo apt install build-essential pkg-config libgtk-3-dev libwebkit2gtk-4.1-dev
git clone https://github.com/shenmi175/lanpick.git
cd lanpick
npm ci
./build.sh
./bin/lanpick
```

1. Connect both devices to a network that allows them to reach each other. Select the correct network interface in **设置** if needed.
2. Scan the displayed QR code or type the full address shown on the desktop into a phone browser, then enter the PIN. The desktop binds to the selected private IPv4 address on TCP port 8787.
3. Choose photos, videos or files. Watch the upload queue on either device. The default destination is `~/Downloads/LanPick`. Choose a local filesystem with hard-link support.
4. Stop receiving to revoke browser sessions. Restarting the service or switching interfaces requires pairing again.

To build the Ubuntu DEB and portable archive, install `desktop-file-utils` and run `./packaging/ubuntu.sh` on Ubuntu 24.04 amd64. Files are written to `bin/ubuntu-amd64/`.

## Windows x64

On Ubuntu, install the Go and Node.js versions above, Python 3, `gcc-mingw-w64-x86-64-win32` and `binutils-mingw-w64-x86-64`. Run `npm ci` and `./build-windows.sh`. Copy `bin/windows-amd64/LanPick.exe` to Windows. The desktop app needs [Microsoft Edge WebView2 Runtime](https://developer.microsoft.com/microsoft-edge/webview2/). Choose a destination on NTFS.

For PC-to-PC transfers, start the receiver on the destination and open its displayed address in a browser on the source computer. In VMware NAT mode the Windows host can select its VMnet8 adapter in Settings.

## How resume works

The phone hashes each selected file in a Web Worker using 2 MiB reads. This initial pass can take time on large videos. The receiver matches the SHA-256 fingerprint, modification time, size and name. A tus HEAD request retrieves the server offset before uploading more bytes.

The browser sends up to two files at once in 8 MiB chunks. Go streams them into `.lanpick/` under the destination. SQLite holds task metadata. On restart, the receiver reconciles offsets with temporary file lengths. At completion it checks length and creates a hard link without overwriting existing files. The server does not independently recompute the browser digest.

## Test and inspect

After building, run from the repository root in Bash.

```bash
source env.sh
go test -tags 'desktop production webkit2_41' ./...
npx playwright install chromium
npm test
```

The integration suite uses Python 3.11+, Chromium, loopback port 18787 and about 2.1 GiB of temporary disk space. It covers PIN and QR pairing, partial requests, restart recovery, browser reselection, duplicate names and SHA-256 checks on two concurrent 1 GiB uploads.

For an interactive local smoke test, run `./bin/receiver -root "$(mktemp -d)"`. Open the printed URL on the same computer. The default listener is `127.0.0.1:8787`. Treat the terminal output as sensitive.

## Source map

| Task | Start here |
| --- | --- |
| Desktop lifecycle and network selection | [Wails entry point](cmd/desktop/main.go), [interfaces and pairing codes](core/network.go) |
| Inspect authorization and resumable uploads | [HTTP handlers and tusd](core/http.go), [SQLite and temporary files](core/store.go) |
| Change phone or desktop UI | [Mobile TypeScript](ui/mobile.ts), [hash worker](ui/hash.ts), [React desktop](ui/desktop.tsx), [shared styles](ui/theme.css) |
| Run automated checks | [Headless receiver](cmd/receiver/main.go), [integration suite](tests/check.py), [pairing test](tests/pair.cjs) |

## License

LanPick is licensed under the [MIT License](LICENSE). Third-party dependencies retain their respective licenses.

[Code signing policy](docs/code-signing.md)
