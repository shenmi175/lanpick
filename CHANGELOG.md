# LanPick 轻收更新日志

## [v1.3.0](https://github.com/shenmi175/lanpick/releases/tag/v1.3.0) · 双向互传与自动接收

### 新功能

- **双向互传**　一次配对即可互传。电脑端将文件拖入虚线框或点「选择文件」，手机或另一台电脑就能在网页下载。所有已配对设备均可下载当前共享文件。
- **自动接收**　在接收网页勾选「自动接收」，当前和后续共享文件会自动请求下载，刷新后需重新开启。浏览器可能要求确认多文件下载，也可以逐个点「下载」。
- **统一收发记录**　按时间查看两个方向的记录。每份共享文件累计完整发送次数。部分请求和传输中断不计入完整次数。记录无法确认对方是否已保存文件。撤回共享可阻止新下载，清空记录会保留文件和当前共享。
- **已有组网**　可在「设置 → 网络接口」选择已连接的 Tailscale、ZeroTier、WireGuard 等组网地址。轻收使用系统已有的网络连接。切换网卡后需重新配对。
- **应用更新**　可从「设置 → 检查更新」手动检查 GitHub 正式版并校验下载包。便携版支持替换程序，DEB 版通过系统安装器完成更新。

### 界面与修复

- 合并收发页面，固定双队列布局。点击连接码即可复制，二维码可放大，最近收到的文件可直接定位。
- 修复图片拖到发送区外导致主界面被替换的问题。统一浅色和深色模式下的卡片、图标及下拉菜单，优化小窗口的进度显示。

### 安装与升级

| 系统 | 下载 |
| --- | --- |
| Windows x64 | [免安装 ZIP](https://github.com/shenmi175/lanpick/releases/download/v1.3.0/LanPick-1.3.0-Windows-x64.zip) |
| Ubuntu 24.04 amd64 | [DEB 安装包](https://github.com/shenmi175/lanpick/releases/download/v1.3.0/lanpick_1.3.0_amd64.deb) · [免安装 tar.gz](https://github.com/shenmi175/lanpick/releases/download/v1.3.0/lanpick-1.3.0-linux-amd64.tar.gz) |

从 v1.2 或更早版本升级时，完成当前传输，退出旧版并手动安装。旧版未记录的发送历史无法补回。Windows 版未签名，需要 WebView2。可使用 [SHA256SUMS](https://github.com/shenmi175/lanpick/releases/download/v1.3.0/SHA256SUMS) 核对下载包。

轻收使用明文 HTTP，仅在可信局域网或可信加密组网内使用。请勿将端口暴露到公网。

### English

Pair once to transfer files both ways. This release adds opt-in automatic downloads, combined transfer history, support for existing overlay networks and manual GitHub update checks. It also fixes image drops replacing the desktop UI. Users of v1.2 and earlier need to upgrade manually. Windows packages are unsigned and require WebView2.

[使用指南](https://github.com/shenmi175/lanpick/blob/v1.3.0/README.zh-CN.md) · [English guide](https://github.com/shenmi175/lanpick/blob/v1.3.0/README.md) · [完整变更](https://github.com/shenmi175/lanpick/compare/v1.2.0...v1.3.0)

## [v1.2.0](https://github.com/shenmi175/lanpick/releases/tag/v1.2.0)

新增 Windows x64 版和浏览器多文件拖放。

## [v1.1.0](https://github.com/shenmi175/lanpick/releases/tag/v1.1.0)

新增接收记录分页、清空记录和文件定位。

## [v1.0.0](https://github.com/shenmi175/lanpick/releases/tag/v1.0.0)

首个 Ubuntu 正式版，支持扫码配对、浏览器批量上传和断点续传。
