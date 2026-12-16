from pathlib import Path
from zipfile import ZIP_DEFLATED, ZipFile
import json

out = Path("bin/windows-amd64")
version = json.loads(Path("package.json").read_text())["version"]
archive = out / f"LanPick-{version}-Windows-x64.zip"
with ZipFile(archive, "w", ZIP_DEFLATED) as z:
    z.write(out / "LanPick.exe", "LanPick.exe")
    z.write("LICENSE", "LICENSE")
    z.write("docs/code-signing.md", "code-signing.md")
    z.writestr("README.txt", Path("packaging/windows/README.txt").read_text()
               .replace("\n", "\r\n").encode("utf-8-sig"))
    z.write(".cache/bundle/THIRD-PARTY.txt", "THIRD-PARTY.txt")
