#!/usr/bin/env python3
"""Code408 Studio — Native Windows Desktop Application (WebView2 + Embedded Server).

Launches the zero-dependency Code408 Studio local backend (with full GPT-5 ChatGPT
subscription bridge, SQLite persistence, and arbitrary project AST scanner) inside a
clean native Microsoft Edge WebView2 window with zero browser chrome.
"""
from __future__ import annotations

import argparse
import io
import os
import shutil
import socket
import subprocess
import sys
import threading
import time
import urllib.request
from pathlib import Path

# PyInstaller --windowed sets sys.stdout/stderr to None on Windows; guard before any print/logging.
if sys.stdout is None:
    sys.stdout = open(os.devnull, "w", encoding="utf-8")
if sys.stderr is None:
    sys.stderr = open(os.devnull, "w", encoding="utf-8")

import app as backend


def _pick_port(preferred: int = 18788) -> int:
    for candidate in (preferred, preferred + 1, preferred + 2, 0):
        with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as s:
            try:
                s.bind(("127.0.0.1", candidate))
                return int(s.getsockname()[1])
            except OSError:
                continue
    return 0


def _wait_ready(url: str, timeout: float = 10.0) -> bool:
    deadline = time.time() + timeout
    while time.time() < deadline:
        try:
            with urllib.request.urlopen(f"{url}/api/health", timeout=1.0) as resp:
                if resp.status == 200:
                    return True
        except Exception:
            time.sleep(0.08)
    return False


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
        import webbrowser

        webbrowser.open(url)
        try:
            while True:
                time.sleep(1.0)
        except KeyboardInterrupt:
            pass


def main() -> None:
    parser = argparse.ArgumentParser(description="Code408 Studio Desktop Application")
    parser.add_argument("--port", type=int, default=18788)
    parser.add_argument("--smoke-test", action="store_true", help="Start embedded server, verify /api/health, then exit 0.")
    parser.add_argument("--smoke-out", type=str, default="", help="Optional path to write smoke test verification line.")
    args = parser.parse_args()

    os.environ.setdefault("PYTHONUTF8", "1")
    port = _pick_port(args.port)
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

    ready = _wait_ready(url, timeout=10.0)
    if args.smoke_test:
        msg = f"SMOKE_TEST_OK port={actual_port} db={backend.DEFAULT_DB_PATH}" if ready else "SMOKE_TEST_FAILED"
        if args.smoke_out:
            Path(args.smoke_out).write_text(msg, encoding="utf-8")
        try:
            server.server_close()
        except Exception:
            pass
        os._exit(0 if ready else 1)

    try:
        import webview  # type: ignore

        storage_dir = backend.get_writable_data_dir() / "webview_profile"
        storage_dir.mkdir(parents=True, exist_ok=True)
        webview.create_window(
            title="Code408 Studio — 408 数据结构 × 工程源码交叉学习",
            url=url,
            width=1440,
            height=900,
            min_size=(1024, 680),
            resizable=True,
            text_select=True,
            background_color="#F7F6F2",
        )
        webview.start(gui="edgechromium", private_mode=False, storage_path=str(storage_dir))
    except Exception:
        _launch_edge_app_fallback(url)
    finally:
        try:
            server.shutdown()
            server.server_close()
        except Exception:
            pass


if __name__ == "__main__":
    main()
