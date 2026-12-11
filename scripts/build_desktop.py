#!/usr/bin/env python3
"""Build standalone Windows desktop software (Code408 Studio.exe v4.0) with PyInstaller."""
from __future__ import annotations

import os
import subprocess
import sys
import zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
RELEASE_DIR = ROOT / "release"
BUILD_WORK = ROOT / "build" / "pyinstaller"
ICON_PATH = ROOT / "assets" / "code408.ico"

TS_PACKAGES = [
    "tree_sitter",
    "tree_sitter_python",
    "tree_sitter_javascript",
    "tree_sitter_typescript",
    "tree_sitter_c",
    "tree_sitter_cpp",
    "tree_sitter_java",
    "tree_sitter_go",
    "tree_sitter_rust",
]


def main() -> None:
    if not ICON_PATH.is_file():
        subprocess.run([sys.executable, str(ROOT / "scripts" / "generate_icon.py")], check=True)

    if not (ROOT / "frontend" / "dist" / "index.html").is_file():
        raise SystemExit("frontend/dist/index.html missing — run `npm run build` in frontend/ first.")

    RELEASE_DIR.mkdir(parents=True, exist_ok=True)
    BUILD_WORK.mkdir(parents=True, exist_ok=True)

    sep = ";" if sys.platform == "win32" else ":"
    cmd = [
        sys.executable,
        "-m",
        "PyInstaller",
        "--noconfirm",
        "--clean",
        "--onedir",
        "--windowed",
        "--name",
        "Code408 Studio",
        "--icon",
        str(ICON_PATH),
        "--distpath",
        str(RELEASE_DIR),
        "--workpath",
        str(BUILD_WORK),
        "--specpath",
        str(BUILD_WORK),
        "--add-data",
        f"{ROOT / 'data'}{sep}data",
        "--add-data",
        f"{ROOT / 'frontend' / 'dist'}{sep}frontend/dist",
        "--add-data",
        f"{ROOT / 'assets'}{sep}assets",
        "--hidden-import",
        "webview",
        "--hidden-import",
        "clr",
        "--hidden-import",
        "pystray",
        "--hidden-import",
        "pystray._win32",
        "--hidden-import",
        "PIL.Image",
        "--hidden-import",
        "fsrs_engine",
        "--hidden-import",
        "oj_runner",
        "--hidden-import",
        "project_analyzer",
        "--hidden-import",
        "ai_client",
    ]
    for pkg in TS_PACKAGES:
        cmd.extend(["--collect-all", pkg])
    cmd.append(str(ROOT / "desktop_app.py"))

    print("Running PyInstaller (v4.0 with pystray + 8-language Tree-sitter AST)...")
    env = dict(os.environ)
    env["PYTHONUTF8"] = "1"
    subprocess.run(cmd, cwd=str(ROOT), env=env, check=True)

    app_folder = RELEASE_DIR / "Code408 Studio"
    exe_path = app_folder / "Code408 Studio.exe"
    if not exe_path.is_file():
        raise SystemExit(f"Build failed: {exe_path} not found")

    # Smoke-test the compiled .exe (starts embedded server, verifies /api/health + Tree-sitter + 304 questions)
    smoke_marker = BUILD_WORK / "smoke_result.txt"
    if smoke_marker.exists():
        smoke_marker.unlink()
    print("Smoke testing built executable:", exe_path)
    smoke = subprocess.run(
        [str(exe_path), "--smoke-test", "--smoke-out", str(smoke_marker)],
        capture_output=True,
        text=True,
        timeout=30,
    )
    marker_txt = smoke_marker.read_text(encoding="utf-8").strip() if smoke_marker.exists() else ""
    print("Smoke exit:", smoke.returncode, marker_txt or smoke.stdout.strip(), smoke.stderr.strip())
    if smoke.returncode != 0 or not marker_txt.startswith("SMOKE_TEST_OK"):
        raise SystemExit("Executable smoke test failed!")

    # Create portable ZIP distribution for GitHub Releases
    zip_out = RELEASE_DIR / "Code408-Studio-Windows-x64.zip"
    if zip_out.exists():
        zip_out.unlink()
    with zipfile.ZipFile(zip_out, "w", zipfile.ZIP_DEFLATED, compresslevel=6) as zf:
        for dp, _dn, fn in os.walk(app_folder):
            for f in fn:
                full = Path(dp) / f
                rel = full.relative_to(RELEASE_DIR).as_posix()
                zf.write(full, rel)
    print(f"Built standalone desktop app: {exe_path}")
    print(f"Portable release ZIP: {zip_out} ({zip_out.stat().st_size / (1024 * 1024):.1f} MB)")


if __name__ == "__main__":
    main()
