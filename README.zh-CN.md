# 轻收 LanPick · 局域网手机传文件到电脑

[下载 Windows x64 和 Ubuntu 24.04 版本](https://github.com/shenmi175/lanpick/releases/latest) · [English](README.md) · [AI 助手开发指南](AGENTS.md) · [测试报告](report/REPORT.md)

轻收在电脑上开启接收服务。手机用浏览器批量发送照片、视频或普通文件，无需安装 App、注册账号或连接互联网。目前验证过的平台为 Ubuntu 24.04 x86-64。Windows x64 提供未签名的免安装包，尚未完成 Windows 原生桌面验收。macOS 尚未打包验证。

## 界面预览

![Ubuntu 桌面接收页、二维码、连接码及接收结果](docs/images/desktop.png)

| 输入六位连接码 | 选择文件并查看上传结果 |
| :---: | :---: |
| <img src="docs/images/pair.png" alt="输入六位连接码" width="300"> | <img src="docs/images/upload.png" alt="选择文件并查看上传结果" width="300"> |

v1.0 桌面截图使用独立的本机回环服务，手机页面截自 Chromium 窄屏窗口，文件为演示数据。演示会话已关闭，实际连接时请使用自己电脑上显示的地址和凭证。

## v1.2 更新

新增 Windows x64 接收端。电脑浏览器配对后可以一次拖入多个文件发送。Windows 程序未签名，可能出现未知发布者或 SmartScreen 提示。

## v1.1 更新

- 首页只显示未完成的任务。已完成和已取消的任务进入「传输记录」，每页 20 条。「设置 → 清空记录」保留本地文件和未完成任务。
- 停止接收时保留布局并撤销手机会话。同一地址重新启动接收时，仍在有效期内的二维码和连接码可以继续用于配对。
- Linux 上点击文件夹图标会调用文件管理器定位文件。如果文件已移动或改名，可以打开原目录自行查找。

## Windows x64

解压后运行 `LanPick.exe`。需要 [Microsoft Edge WebView2 Runtime](https://developer.microsoft.com/microsoft-edge/webview2/) 和支持硬链接的接收目录，推荐 NTFS。详情见 [Windows 使用说明](packaging/windows/README.txt)。

Windows 和 Ubuntu 可互为接收端。接收端启动桌面程序，发送端用浏览器打开对方显示的 HTTP 地址，输入连接码。配对后可将多个文件一起拖入浏览器页面，松开即开始发送，同时上传两个文件，文件夹会被跳过。两端可同时使用 8787 端口。VMware 桥接时优先选择与对端互通的物理网络，NAT 时可在 Windows「设置」中切换到 VMnet8 网卡。

从 Ubuntu 交叉构建需要 Node.js 22、Go 1.26.12、Python 3 以及 `gcc-mingw-w64-x86-64-win32` 和 `binutils-mingw-w64-x86-64`。在仓库根目录执行 `npm ci` 和 `./build-windows.sh`，输出位于 `bin/windows-amd64/`。接收核心已在 Wine 下测试。

## 构建与启动

准备 Go 1.26.12、Node.js 22 和 npm。首次构建需要联网下载依赖。

```bash
sudo apt install build-essential pkg-config libgtk-3-dev libwebkit2gtk-4.1-dev
git clone https://github.com/shenmi175/lanpick.git
cd lanpick
npm ci
./build.sh
./bin/lanpick
```

编译后直接运行桌面程序即可，前端资源已经内嵌。运行机器需要 GTK 3 和 WebKitGTK 4.1。

在 Ubuntu 24.04 amd64 上安装构建依赖和 `desktop-file-utils` 后，运行 `./packaging/ubuntu.sh` 可生成 DEB 和免安装包，输出至 `bin/ubuntu-amd64/`。

## 手机如何连接

1. 手机和电脑连接到可以互访的可信局域网。打开电脑端「接收文件」，核对保存位置和网卡。
2. 扫描二维码，或在手机浏览器中输入电脑窗口显示的完整 HTTP 地址，再输入六位连接码。
3. 选择相册或普通文件。手机先分段计算文件摘要，再开始上传。轻收不会主动压缩或转码。手机相册可能在导出时转换格式。
4. 在电脑端查看进度、速度和历史。默认保存到 `~/Downloads/LanPick`，可更改到支持硬链接的本地目录。重名自动加序号。

**仅在可信局域网使用。** HTTP 明文传输。不要公开二维码、连接码或带令牌的网址。当前连接码和二维码有效期为十分钟，已授权的传输可继续。停止接收会撤销会话。不要把端口映射到公网。

## 如何断点续传

短时断网后浏览器会重试。关闭页面、电脑重启或切换网卡后，重新配对并选择同一份原文件。浏览器无法自动找回文件读取权限。文件名、大小、修改时间或 SHA-256 发生变化时会新建任务。

电脑暂停在分块边界生效。手机主动暂停后请在手机上继续。空间不足时释放空间后点重试。请保留保存目录下的 `.lanpick/` 临时文件，确定放弃时再从设置中清理。

## 常见问题

- **地址打不开**　检查电脑是否选择了正确的网卡、设备间是否允许互访、防火墙是否允许手机访问 TCP 8787。虚拟机还需检查桥接网络。切换网络后按电脑新地址重新配对。
- **没有扫码工具**　用浏览器直接输入地址和六位码。同一来源一分钟内输错五次会暂时限制配对，全局上限为每分钟二十次错误。
- **传输慢**　先看手机显示的是识别文件还是上传。大视频计算摘要要读取一遍原件。两份文件并发时会共享带宽。本机回环测试速度无法代表手机 Wi-Fi 速度。

## 真机验收

用多张照片、两个视频和普通文件验证批量上传。分别尝试暂停、断开 Wi-Fi、息屏、关闭页面以及重启电脑端，重新选择原件后观察恢复位置。验证重名及取消，核对大小、格式和播放情况。有相同源文件时可用 `sha256sum` 对比摘要。自动化测试命令见 [README](README.md#test-and-inspect)。

## 开源许可

轻收采用 [MIT 许可证](LICENSE)。第三方依赖沿用各自的许可证。

[Code signing policy](docs/code-signing.md)
