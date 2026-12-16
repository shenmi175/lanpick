"""Collect notices for linked modules and bundled frontend code."""
import json
import os
import re
from pathlib import Path
from zipfile import ZIP_DEFLATED, ZipFile

out = Path("bin/windows-amd64")
metadata = Path(".cache/bundle")
parts = ["LanPick Windows Preview — Third-party software notices"]


def notices(name, folder):
    files = sorted(p for p in folder.iterdir() if p.is_file() and
                   p.name.lower().startswith(("license", "copying", "notice")))
    if not files:
        raise ValueError(f"Missing license for {name}")
    parts.extend(["=" * 65, name, *(p.read_text(errors="replace") for p in files)])


notices("Go runtime", Path(os.environ["GOROOT"]))
for line in (metadata / "modules.txt").read_text().splitlines():
    if line.strip():
        module, folder = line.split(" ", 1)
        notices(module, Path(folder))
        if module == "github.com/wailsapp/go-webview2":
            notices("WebView2 loader", Path(folder) / "webviewloader")

packages = set()
for target in ("desktop", "mobile", "hash"):
    bundle = json.loads((metadata / f"{target}.json").read_text())
    for source in bundle["inputs"]:
        if source.startswith("node_modules/"):
            segments = Path(source).parts
            index = len(segments) - segments[::-1].index("node_modules")
            end = index + (2 if segments[index].startswith("@") else 1)
            packages.add(Path(*segments[:end]))
    for output in bundle["outputs"]:
        parts.extend(re.findall(r"/\*!.*?\*/", Path(output).read_text(), re.S))
for folder in sorted(packages):
    pkg = json.loads((folder / "package.json").read_text())
    notices(f"{pkg['name']} {pkg['version']}", folder)

archive = out / "LanPick-Windows-x64-Preview2.zip"
with ZipFile(archive, "w", ZIP_DEFLATED) as z:
    z.write(out / "LanPick.exe", "LanPick.exe")
    z.write("LICENSE", "LICENSE")
    z.write("docs/code-signing.md", "code-signing.md")
    z.writestr("README.txt", Path("packaging/windows/README.txt").read_text()
               .replace("\n", "\r\n").encode("utf-8-sig"))
    z.writestr("THIRD-PARTY.txt", "\n\n".join(parts).encode("utf-8-sig"))
