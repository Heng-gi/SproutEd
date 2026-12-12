"""Build the portable Windows x64 distribution after npm ci and npm run build."""
from pathlib import Path
import subprocess
import sys
from zipfile import ZipFile, ZIP_DEFLATED

runtime, license_path = map(Path, sys.argv[1:])
win = Path("scripts/windows")
bundle = Path("release/SproutEd-Windows-x64.zip")
bundle.parent.mkdir(exist_ok=True)
with ZipFile(bundle, "w", ZIP_DEFLATED, compresslevel=5) as archive:
    def add(source, name):
        archive.write(source, "SproutEd/" + str(name))

    add(runtime, "app/node.exe")
    add(license_path, "NODE-LICENSE.txt")
    add("LICENSE", "LICENSE")
    add("package.json", "app/package.json")
    add(win / "README.txt", "README.txt")
    bat = (win / "Start-SproutEd.bat").read_text().replace("\n", "\r\n")
    archive.writestr("SproutEd/Start-SproutEd.bat", bat)
    for script in ("database.mjs", "office.mjs", "launch.mjs"):
        add(win / script, "app/" + str(win / script))
    for item in subprocess.check_output(["git", "ls-files", "-z", "server", "src", "db"]).decode().split("\0"):
        if item.endswith((".js", ".ts", ".sql")):
            add(item, "app/" + item)
    for base, dest in [(Path("dist/client"), "dist/client"), (win / "node_modules", "node_modules")]:
        for file in sorted(base.rglob("*")):
            if file.is_file() and not file.name.startswith(".") and ".bin" not in file.parts:
                add(file, Path("app") / dest / file.relative_to(base))
with ZipFile(bundle) as archive:
    if archive.testzip():
        raise RuntimeError("ZIP verification failed")
print(bundle, bundle.stat().st_size)
