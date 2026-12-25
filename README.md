# LanPick 轻收

<img src="packaging/lanpick.svg" alt="LanPick" width="72" align="right">

**Transfer photos, videos and files between a phone or desktop browser and Windows or Ubuntu over a local network.** Scan a QR code or enter a six-digit PIN. Interrupted uploads can resume after a browser or desktop restart. Local transfers require no sender app, account, internet connection or cloud relay.

**Windows 和 Ubuntu 电脑可与手机或其他电脑互传文件。** 一台电脑打开轻收，另一台设备使用浏览器。支持扫码或六位连接码配对、批量发送和断点续传。

[Download for Windows x64 and Ubuntu 24.04 amd64](https://github.com/shenmi175/lanpick/releases/latest) · [中文使用指南](README.zh-CN.md) · [Coding agent guide](AGENTS.md) · [Source index](llms.txt) · [Test coverage](docs/testing.md)

## Download v1.3.0

| Platform | Package | Start LanPick |
| --- | --- | --- |
| Windows x64 | [Portable ZIP](https://github.com/shenmi175/lanpick/releases/download/v1.3.0/LanPick-1.3.0-Windows-x64.zip) | Extract all files and run `LanPick.exe`. Requires WebView2. The executable is unsigned. |
| Ubuntu 24.04 amd64 | [DEB](https://github.com/shenmi175/lanpick/releases/download/v1.3.0/lanpick_1.3.0_amd64.deb) | Install the package and open LanPick from the applications menu. |
| Ubuntu 24.04 amd64 | [Portable tar.gz](https://github.com/shenmi175/lanpick/releases/download/v1.3.0/lanpick-1.3.0-linux-amd64.tar.gz) | Extract the archive and run `./lanpick`. |

[SHA-256 checksums](https://github.com/shenmi175/lanpick/releases/download/v1.3.0/SHA256SUMS) · [Changelog](CHANGELOG.md)

Users of v1.2 and earlier should finish transfers, exit and install this release manually. Starting with v1.3, use **设置 → 检查更新** to check GitHub for stable releases. **下载并更新** verifies the SHA-256 digest and replaces the desktop executable in writable portable installations. Reopen the app to finish. DEB installations open the system installer.

## Pair once and transfer both ways

![LanPick desktop with QR pairing, drag and drop, and two transfer queues](docs/images/desktop.png)

| Pair with a six-digit PIN | Receive from or send to the computer |
| :---: | :---: |
| <img src="docs/images/pair.png" alt="Enter the PIN" width="280"> | <img src="docs/images/upload.png" alt="Auto receive, manual download and file selection" width="280"> |

The screenshots use demo data. Use the QR code or address and PIN shown on your own computer.

- **Browser to desktop** — Scan the QR code or enter the PIN. Select files in the browser. To resume an interrupted upload, reselect the original file.
- **Desktop to browser** — Enable **自动接收** in the paired browser, then drop files into the dashed box on the desktop. Manual downloads remain available. All paired devices can download shared files.
- **History** — **传输记录** lists both directions by time. Each share counts complete HTTP responses written by the desktop. Partial ranges and interrupted responses do not count. This cannot confirm that a device saved a file. Clearing history leaves files, active shares and unfinished tasks intact.
- **Across networks** — Select an address from an [existing trusted overlay](#use-an-existing-overlay-network) in **设置 → 网络接口**.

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
2. Open the displayed address in a phone or desktop browser and enter the PIN. A phone can also pair directly by scanning the QR code. The desktop binds to the selected IPv4 address on TCP port 8787.
3. Choose photos, videos or files. Watch the upload queue on either device. The default destination is `~/Downloads/LanPick`. Choose a local filesystem with hard-link support.
4. To send files back, drag files into the dashed box under **收发文件** or click **选择文件**. Enable **自动接收** on the paired page to request current and new downloads until the page reloads. Browsers may prompt for multiple downloads. All paired browsers can download these files under **从电脑接收**. Use **撤回** to prevent new downloads. Active downloads may finish. Stopping the service clears the list.
5. Stop receiving to revoke browser sessions. Restarting the service or switching interfaces requires pairing again.

To build the Ubuntu DEB and portable archive, install `desktop-file-utils` and run `./packaging/ubuntu.sh` on Ubuntu 24.04 amd64. Files are written to `bin/ubuntu-amd64/`.

## Use an existing overlay network

Connect both devices to an existing trusted network such as Tailscale, ZeroTier or WireGuard. In **设置 → 网络接口**, refresh the list and select the address shown by the overlay client. Open the new URL in the other device’s browser and pair as usual. The network policy and host firewall must allow the intended devices to reach TCP 8787. Keep the port off the public internet.

The desktop listens on one address at a time. It accepts private IPv4 and, on recognized overlay or tunnel interfaces, `100.64.0.0/10`. Interface grouping is based on names and flags. Check the address for custom adapter names. A saved overlay must match both the adapter name and IP at startup or the service stays stopped. Switching networks revokes sessions and clears shares. The external client provides routing and encryption. LanPick uses HTTP and does not manage the overlay.

For an optional same-host test, run `source env.sh` and `LANPICK_TEST_OVERLAY=tailscale0 node tests/share.cjs` after building. This temporarily listens on the named interface at a random port, pairs Chromium and checks upload and download contents. Test peer connectivity separately.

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
| Inspect sharing and history | [Downloads](core/share.go), [send records](core/outgoing.go), [combined history](core/history.go) |
| Inspect authorization and resumable uploads | [HTTP handlers and tusd](core/http.go), [SQLite and temporary files](core/store.go) |
| Change sender or receiver UI | [Browser TypeScript](ui/mobile.ts), [hash worker](ui/hash.ts), [React desktop](ui/desktop.tsx), [shared styles](ui/theme.css) |
| Run automated checks | [Headless receiver](cmd/receiver/main.go), [integration suite](tests/check.py), [pairing test](tests/pair.cjs) |

## License

LanPick is licensed under the [MIT License](LICENSE). Third-party dependencies retain their respective licenses.

[Code signing policy](docs/code-signing.md)
