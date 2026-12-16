"""Collect notices for linked modules and bundled frontend code."""
import json
import os
import re
from pathlib import Path

metadata = Path(".cache/bundle")
parts = ["LanPick — Third-party software notices"]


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

(metadata / "THIRD-PARTY.txt").write_text("\n\n".join(parts), encoding="utf-8-sig")
