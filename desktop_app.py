#!/usr/bin/env python3
"""Code408 Studio v4.0 — Native Windows Desktop Application.

Features:
- Windows single-instance named mutex + foreground window activation
- Smooth warm-paper (#F7F6F2) startup splash (zero white flash)
- Persisted window geometry (width/height/x/y) in user_data/window_state.json
- System tray icon (pystray) with hide-to-tray keeping local GPT-5 bridge alive
- Embedded zero-dependency Code408 Studio backend (FSRS-4.5, OJ sandbox, Tree-sitter AST, SQLite)
"""
from __future__ import annotations

import argparse
import ctypes
import json
import os
import shutil
import socket
import subprocess
import sys
import threading
import time
import urllib.request
import webbrowser
from pathlib import Path

# PyInstaller --windowed sets sys.stdout/stderr to None on Windows; guard before any print/logging.
if sys.stdout is None:
    sys.stdout = open(os.devnull, "w", encoding="utf-8")
if sys.stderr is None:
    sys.stderr = open(os.devnull, "w", encoding="utf-8")

import app as backend

WINDOW_TITLE = "Code408 Studio — 408 数据结构 × 工程源码交叉学习"
MUTEX_NAME = "Global\\Code408StudioSingleInstanceV4"
NETLIFY_URL = "https://code408-studio.netlify.app/"
RELEASES_URL = "https://github.com/Galaxy-hub567/code408-studio/releases"

SPLASH_HTML = """<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8" />
<style>
  html, body {
    margin: 0; padding: 0; height: 100%; width: 100%;
    background: #F7F6F2; color: #1B1C1D;
    font-family: "Inter", "Segoe UI", "Microsoft YaHei UI", sans-serif;
    display: flex; align-items: center; justify-content: center;
  }
  .card {
    text-align: center; padding: 36px 44px; border-radius: 18px;
    background: #FFFFFF; border: 1px solid rgba(27,28,29,0.09);
    box-shadow: 0 8px 28px rgba(0,0,0,0.06);
  }
  .badge {
    width: 52px; height: 52px; margin: 0 auto 14px; border-radius: 14px;
    background: #1A73E8; color: #FFFFFF; font-weight: 700; font-size: 18px;
    font-family: "JetBrains Mono", Consolas, monospace;
    display: flex; align-items: center; justify-content: center;
  }
  h1 { margin: 0 0 6px; font-size: 18px; font-weight: 600; }
  p { margin: 0; font-size: 12.5px; color: #767A7F; }
  .bar {
    width: 180px; height: 3px; border-radius: 99px; background: #ECEAE3;
    margin: 18px auto 0; overflow: hidden;
  }
  .bar > span {
    display: block; height: 100%; width: 42%; background: #1A73E8; border-radius: 99px;
    animation: slide 1.1s ease-in-out infinite;
  }
  @keyframes slide {
    0% { transform: translateX(-100%); }
    100% { transform: translateX(300%); }
  }
</style>
</head>
<body>
  <div class="card">
    <div class="badge">408</div>
    <h1>Code408 Studio v4.0</h1>
    <p>正在启动本地 408 引擎、Tree-sitter AST 与 GPT-5 订阅桥接…</p>
    <div class="bar"><span></span></div>
  </div>
</body>
</html>
"""


def _acquire_single_instance_mutex():
    """Return mutex handle if this is the first instance, or None if another instance is active."""
    if sys.platform != "win32":
        return True
    try:
        kernel32 = ctypes.windll.kernel32
        handle = kernel32.CreateMutexW(None, False, MUTEX_NAME)
        last_err = kernel32.GetLastError()
        if last_err == 183:  # ERROR_ALREADY_EXISTS
            if handle:
                kernel32.CloseHandle(handle)
            return None
        return handle
    except Exception:
        return True


def _focus_existing_window() -> bool:
    """Bring an existing Code408 Studio window back to foreground (even if hidden or minimized)."""
    if sys.platform != "win32":
        return False
    try:
        user32 = ctypes.windll.user32
        found_hwnd = []

        @ctypes.WINFUNCTYPE(ctypes.c_bool, ctypes.c_void_p, ctypes.c_void_p)
        def _enum_cb(hwnd, _lparam):
            length = user32.GetWindowTextLengthW(hwnd)
            if length > 0:
                buf = ctypes.create_unicode_buffer(length + 1)
                user32.GetWindowTextW(hwnd, buf, length + 1)
                if "Code408 Studio" in buf.value:
                    found_hwnd.append(hwnd)
                    return False
            return True

        user32.EnumWindows(_enum_cb, 0)
        if found_hwnd:
            hwnd = found_hwnd[0]
            user32.ShowWindow(hwnd, 9)  # SW_RESTORE
            user32.SetForegroundWindow(hwnd)
            return True
    except Exception:
        pass
    return False


def _pick_port(preferred: int = 8788) -> int:
    for candidate in (preferred, 18788, 18789, 18790, 0):
        with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as s:
            try:
                s.bind(("127.0.0.1", candidate))
                return int(s.getsockname()[1])
            except OSError:
                continue
    return 0


def _wait_ready(url: str, timeout: float = 12.0) -> bool:
    deadline = time.time() + timeout
    while time.time() < deadline:
        try:
            with urllib.request.urlopen(f"{url}/api/health", timeout=1.0) as resp:
                if resp.status == 200:
                    return True
        except Exception:
            time.sleep(0.06)
    return False


def _window_state_path() -> Path:
    return backend.get_writable_data_dir() / "window_state.json"


def _load_window_state() -> dict:
    defaults = {"width": 1440, "height": 900, "x": None, "y": None}
    try:
        p = _window_state_path()
        if p.is_file():
            raw = json.loads(p.read_text(encoding="utf-8"))
            w = max(1024, min(3840, int(raw.get("width", 1440))))
            h = max(680, min(2160, int(raw.get("height", 900))))
            x = raw.get("x")
            y = raw.get("y")
            if isinstance(x, int) and (-200 <= x <= 3400):
                defaults["x"] = x
            if isinstance(y, int) and (-100 <= y <= 1900):
                defaults["y"] = y
            defaults["width"] = w
            defaults["height"] = h
    except Exception:
        pass
    return defaults


def _save_window_state(win) -> None:
    try:
        data = {
            "width": max(1024, int(getattr(win, "width", 1440) or 1440)),
            "height": max(680, int(getattr(win, "height", 900) or 900)),
            "x": int(getattr(win, "x", 80) or 80),
            "y": int(getattr(win, "y", 40) or 40),
        }
        p = _window_state_path()
        p.parent.mkdir(parents=True, exist_ok=True)
        p.write_text(json.dumps(data, ensure_ascii=False, indent=2), encoding="utf-8")
    except Exception:
        pass


def _resolve_icon_png() -> Path | None:
    base = Path(getattr(sys, "_MEIPASS", Path(__file__).resolve().parent))
    for cand in (base / "assets" / "code408.png", Path(__file__).resolve().parent / "assets" / "code408.png"):
        if cand.is_file():
            return cand
    return None


def _launch_edge_app_fallback(url: str) -> None:
    """Fallback standalone app window if pywebview/WebView2 is unavailable."""
    candidates = [
        r"C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe",
        r"C:\Program Files\Microsoft\Edge\Application\msedge.exe",
        r"C:\Program Files\Google\Chrome\Application\chrome.exe",
        shutil.which("msedge") or "",
        shutil.which("chrome") or "",
    ]
    browser = next((c for c in candidates if c and Path(c).is_file()), "")
    if browser:
        profile_dir = backend.get_writable_data_dir() / "app_window_profile"
        profile_dir.mkdir(parents=True, exist_ok=True)
        subprocess.run(
            [browser, f"--app={url}", f"--user-data-dir={profile_dir}", "--window-size=1440,900"],
            check=False,
        )
    else:
        webbrowser.open(url)
        try:
            while True:
                time.sleep(1.0)
        except KeyboardInterrupt:
            pass


def main() -> None:
    parser = argparse.ArgumentParser(description="Code408 Studio Desktop Application")
    parser.add_argument("--port", type=int, default=8788)
    parser.add_argument("--no-tray", action="store_true", help="Exit immediately when closing main window.")
    parser.add_argument("--smoke-test", action="store_true", help="Start embedded server, verify /api/health & v4 modules, then exit 0.")
    parser.add_argument("--smoke-out", type=str, default="", help="Optional path to write smoke test verification line.")
    args = parser.parse_args()

    os.environ.setdefault("PYTHONUTF8", "1")

    mutex_handle = None
    if not args.smoke_test:
        mutex_handle = _acquire_single_instance_mutex()
        if mutex_handle is None:
            _focus_existing_window()
            return

    port = _pick_port(18788 if args.smoke_test else args.port)
    store = backend.StudyLabStore(
        db_path=backend.DEFAULT_DB_PATH,
        data_dir=backend.DATA_DIR,
        dio_repo=backend.DEFAULT_DIO_REPO,
    )
    server = backend.ThreadedHTTPServer(("127.0.0.1", port), backend.make_handler(store, backend.FRONTEND_DIST))
    actual_port = int(server.server_address[1])
    url = f"http://127.0.0.1:{actual_port}"

    srv_thread = threading.Thread(target=server.serve_forever, kwargs={"poll_interval": 0.25}, daemon=True)
    srv_thread.start()

    if args.smoke_test:
        ready = _wait_ready(url, timeout=12.0)
        ts_langs = []
        try:
            import project_analyzer as pa

            ts_langs = pa.get_ast_engine_info().get("languages", [])
        except Exception:
            pass
        msg = (
            f"SMOKE_TEST_OK version={backend.APP_VERSION} port={actual_port} "
            f"questions={len(store.questions)} ts_exts={len(ts_langs)} db={backend.DEFAULT_DB_PATH}"
            if ready
            else "SMOKE_TEST_FAILED"
        )
        if args.smoke_out:
            Path(args.smoke_out).write_text(msg, encoding="utf-8")
        try:
            server.server_close()
        except Exception:
            pass
        os._exit(0 if ready else 1)

    quitting = threading.Event()
    tray_icon_holder: list = []

    try:
        import webview  # type: ignore

        storage_dir = backend.get_writable_data_dir() / "webview_profile"
        storage_dir.mkdir(parents=True, exist_ok=True)
        geom = _load_window_state()

        win = webview.create_window(
            title=WINDOW_TITLE,
            html=SPLASH_HTML,
            width=geom["width"],
            height=geom["height"],
            x=geom["x"],
            y=geom["y"],
            min_size=(1024, 680),
            resizable=True,
            text_select=True,
            background_color="#F7F6F2",
        )

        # Start system tray icon (if pystray & PIL available and not disabled)
        tray_enabled = False
        if not args.no_tray:
            try:
                import pystray  # type: ignore
                from PIL import Image  # type: ignore

                icon_png = _resolve_icon_png()
                img = Image.open(icon_png) if icon_png else Image.new("RGB", (64, 64), (26, 115, 232))

                def _show_window(_icon=None, _item=None):
                    try:
                        win.show()
                        win.restore()
                    except Exception:
                        pass

                def _open_web(_icon=None, _item=None):
                    webbrowser.open(NETLIFY_URL)

                def _open_releases(_icon=None, _item=None):
                    webbrowser.open(RELEASES_URL)

                def _quit_app(icon=None, _item=None):
                    quitting.set()
                    _save_window_state(win)
                    try:
                        if icon:
                            icon.stop()
                    except Exception:
                        pass
                    try:
                        win.destroy()
                    except Exception:
                        pass

                menu = pystray.Menu(
                    pystray.MenuItem("显示 Code408 Studio 主窗口", _show_window, default=True),
                    pystray.MenuItem("打开永久网页版 (Netlify)", _open_web),
                    pystray.MenuItem("检查 GitHub Releases 更新", _open_releases),
                    pystray.Menu.SEPARATOR,
                    pystray.MenuItem("彻底退出（关闭本地桥接）", _quit_app),
                )
                tray = pystray.Icon("Code408 Studio", img, f"Code408 Studio v{backend.APP_VERSION} (本地引擎 :{actual_port})", menu)
                tray_icon_holder.append(tray)
                threading.Thread(target=tray.run, daemon=True).start()
                tray_enabled = True
            except Exception:
                tray_enabled = False

        def _on_closing():
            _save_window_state(win)
            if tray_enabled and not quitting.is_set():
                try:
                    win.hide()
                    return False
                except Exception:
                    return True
            return True

        def _on_resized(_w, _h):
            _save_window_state(win)

        win.events.closing += _on_closing
        win.events.resized += _on_resized

        def _load_when_ready():
            _wait_ready(url, timeout=12.0)
            try:
                win.load_url(url)
            except Exception:
                pass

        webview.start(
            func=_load_when_ready,
            gui="edgechromium",
            private_mode=False,
            storage_path=str(storage_dir),
        )
    except Exception:
        _wait_ready(url, timeout=10.0)
        _launch_edge_app_fallback(url)
    finally:
        for t in tray_icon_holder:
            try:
                t.stop()
            except Exception:
                pass
        try:
            server.shutdown()
            server.server_close()
        except Exception:
            pass
        if sys.platform == "win32" and mutex_handle and mutex_handle is not True:
            try:
                ctypes.windll.kernel32.CloseHandle(mutex_handle)
            except Exception:
                pass


if __name__ == "__main__":
    main()
