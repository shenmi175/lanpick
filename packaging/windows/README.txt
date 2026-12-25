轻收 LanPick · Windows x64 1.3.0

1. 将 ZIP 全部解压到本地文件夹，打开 LanPick.exe。无需管理员权限。
2. 桌面程序需要 Microsoft Edge WebView2 Runtime。若缺失，请从微软官网下载 Evergreen Runtime x64。
   https://developer.microsoft.com/microsoft-edge/webview2/
3. 仅在可信局域网或已有的可信组网内使用。若 Windows 防火墙询问，限可信专用网络，不要开放公网访问。
4. 文件默认保存在 Windows「下载」文件夹下的 LanPick 目录，可在软件里更改。建议使用 NTFS。
5. 在手机或另一台电脑的浏览器中打开接收端显示的完整 HTTP 地址，输入六位连接码。连接后，可将多个文件一起拖入浏览器页面发送，文件夹会被跳过。
6. 将文件拖入桌面程序的发送区，所有已配对设备均可下载。网页勾选「自动接收」后会尝试下载已有和新增共享文件，刷新后需重新开启。
7. 两端都使用 TCP 8787 不冲突。若跨虚拟机访问失败，在「设置」检查网卡。桥接通常选择物理网络对应地址，NAT 模式可尝试 Windows 的 VMware Network Adapter VMnet8。请使用实际显示的 IP。
8. 中断后可重新配对并选择未修改的原文件。不要手动移走临时文件。未加密 HTTP，请勿公开连接码。
9. 从「传输记录」查看收发记录。在「设置」点「检查更新」，更新后退出并重新打开轻收。

本版本未签名，Windows 可能显示未知发布者或 SmartScreen 提示。请核对官方发布页的 SHA-256。
