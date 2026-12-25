# LanPick 轻收

<img src="packaging/lanpick.svg" alt="LanPick" width="72" align="right">

**Transfer photos, videos and files between a phone or desktop browser and Windows or Ubuntu over a local network.** Scan a QR code or enter a six-digit PIN. Interrupted uploads can resume after a browser or desktop restart. No sender app, account, internet connection or cloud relay is required at runtime.

**Windows 和 Ubuntu 电脑可与手机或其他电脑互传文件。** 一台电脑打开轻收，另一台设备使用浏览器。支持扫码或六位连接码配对、批量发送和断点续传。

[Download for Windows x64 and Ubuntu 24.04 amd64](https://github.com/shenmi175/lanpick/releases/latest) · [中文使用指南](README.zh-CN.md) · [Coding agent guide](AGENTS.md) · [Source index](llms.txt) · [Ubuntu test report](report/REPORT.md)

## See LanPick in action

![Ubuntu desktop showing the QR code, PIN and received files](docs/images/desktop.png)

| Pair with a six-digit PIN | Select files and check the upload queue |
| :---: | :---: |
| <img src="docs/images/pair.png" alt="Pair with a six-digit PIN" width="300"> | <img src="docs/images/upload.png" alt="Select files and check the upload queue" width="300"> |

The v1.0 desktop screenshot uses an isolated loopback receiver. The mobile views were captured in Chromium with sample files. The demo session is closed. Use the address and credentials shown on your own computer.

## Local v1.3 build

Drop files onto the sidebar shortcut or the **发送文件** drop zone to share with all paired devices. Copy the address, reveal the latest received file or withdraw all shares from the desktop.

Use **设置 → 检查更新** for an opt-in GitHub check. **下载并更新** verifies the SHA-256 digest and replaces the desktop executable in writable portable installations. Reopen after transfers finish. DEB installations open the system installer. Earlier versions need a manual upgrade first.

Publish a stable `vX.Y.Z` tag matching `package.json` and mark it latest. Upload the original `LanPick-X.Y.Z-Windows-x64.zip`, `lanpick-X.Y.Z-linux-amd64.tar.gz` and `lanpick_X.Y.Z_amd64.deb` assets. The updater requires GitHub asset digests.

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

**Scope** — Paired browsers can upload files and download files explicitly shared by the desktop. HTTP traffic is unencrypted. Keep the QR code, PIN and session token private. Do not expose the receiver to the internet. The desktop UI and browser sender are in Simplified Chinese. Ubuntu 24.04 x86-64 is the tested platform. The Windows x64 receiver has been exercised under Wine. Full native Windows regression testing is pending. macOS remains unverified.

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
2. Open the displayed address in a phone or desktop browser and enter the PIN. A phone can also pair directly by scanning the QR code. The desktop binds to the selected private IPv4 address on TCP port 8787.
3. Choose photos, videos or files. Watch the upload queue on either device. The default destination is `~/Downloads/LanPick`. Choose a local filesystem with hard-link support.
4. To send files back, open **发送文件** on the desktop and click **选择文件**. All paired browsers can download these files under **从电脑接收**. Use **撤回** to prevent new downloads. Active downloads may finish. Stopping the service clears the list.
5. Stop receiving to revoke browser sessions. Restarting the service or switching interfaces requires pairing again.

To build the Ubuntu DEB and portable archive, install `desktop-file-utils` and run `./packaging/ubuntu.sh` on Ubuntu 24.04 amd64. Files are written to `bin/ubuntu-amd64/`.

## Windows x64

On Ubuntu, install the Go and Node.js versions above, Python 3, `gcc-mingw-w64-x86-64-win32` and `binutils-mingw-w64-x86-64`. Run `npm ci` and `./build-windows.sh`. Copy `bin/windows-amd64/LanPick.exe` to Windows. The desktop app needs [Microsoft Edge WebView2 Runtime](https://developer.microsoft.com/microsoft-edge/webview2/). Choose a destination on NTFS.

For PC-to-PC transfers, start the receiver on the destination and open its displayed address in a browser on the source computer. In VMware NAT mode the Windows host can select its VMnet8 adapter in Settings.

## How resume works

The sending browser hashes each selected file in a Web Worker using 2 MiB reads. This initial pass can take time on large videos. The receiver matches the SHA-256 fingerprint, modification time, size and name. A tus HEAD request retrieves the server offset before uploading more bytes.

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
| Change sender or receiver UI | [Browser TypeScript](ui/mobile.ts), [hash worker](ui/hash.ts), [React desktop](ui/desktop.tsx), [shared styles](ui/theme.css) |
| Run automated checks | [Headless receiver](cmd/receiver/main.go), [integration suite](tests/check.py), [pairing test](tests/pair.cjs) |

## License

LanPick is licensed under the [MIT License](LICENSE). Third-party dependencies retain their respective licenses.

[Code signing policy](docs/code-signing.md)
