# Code signing policy

LanPick Windows previews are currently **unsigned**. The project plans to apply to the SignPath Foundation. No certificate has been granted. Check the SHA-256 digest published with each [release](https://github.com/shenmi175/lanpick/releases).

## Responsibilities

[shenmi175](https://github.com/shenmi175) maintains the repository, reviews contributions and approves releases. The [Windows workflow](../.github/workflows/windows.yml) builds the desktop executable from the repository. A maintainer checks the build and approves each publication. Any future signing request will require manual approval.

## Privacy

LanPick serves a browser page on the local network. Pairing and file transfer use unencrypted HTTP. Only use the receiver on trusted networks. Files, transfer records and unfinished uploads stay on the receiving computer. The sender browser uses session storage for its authorization token. LanPick has no analytics, cloud storage or automatic uploads to third-party services. The Windows desktop uses [Microsoft Edge WebView2](https://privacy.microsoft.com/privacystatement). Operating system and browser services may have their own update and diagnostic settings.
