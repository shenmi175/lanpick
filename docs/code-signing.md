# Code signing policy

LanPick distributes **unsigned** binaries. Windows may display an unknown publisher or SmartScreen warning. Check the SHA-256 digest published with each [release](https://github.com/shenmi175/lanpick/releases).

## Responsibilities

[shenmi175](https://github.com/shenmi175) maintains the repository, reviews contributions and approves releases. The [Windows workflow](../.github/workflows/windows.yml) builds the desktop executable from the repository. A maintainer checks the build and approves each publication.

## Privacy

LanPick serves a browser page on the local network. Pairing and file transfer use unencrypted HTTP. Only use the receiver on trusted networks. The desktop stores local transfer records, including source paths for shared files. All paired browsers can download files shared by the desktop. The browser controls where downloads are saved. Checking for updates contacts GitHub on request. The sender browser uses session storage for its authorization token. LanPick has no analytics, cloud storage or automatic uploads to third-party services. The Windows desktop uses [Microsoft Edge WebView2](https://privacy.microsoft.com/privacystatement). Operating system and browser services may have their own update and diagnostic settings.
