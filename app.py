#!/usr/bin/env python3
"""
Code408 Studio — 408 数据结构 × 任意工程项目 × GPT-5 订阅交叉学习平台（后端服务）
零第三方依赖（Python 3.12 标准库 + SQLite），支持：
1. 内置 D.I.O Lab 实时源码只读挂载 + 任意项目导入（GitHub 仓库 / 本地文件夹 / 上传文件 / 代码片段）自动 408 八章静态 AST 剖析
2. 多模型实时 AI 导师（本机 ChatGPT Plus/Pro 订阅 Codex OAuth 零 API 费直连 + SSE 思考流 / OpenAI 兼容 / Gemini API）
3. AI 基于任意项目源码生成 408 诊断题并一键入库
4. 真实只读 dio_v12.db EXPLAIN QUERY PLAN 与 4 组本机 Python 性能基准实测
5. 完整防泄题刷题、主观自评、错题队列、隔天掌握度、严格盲测、6 条式蒸馏笔记与 Markdown 导出
6. 支持 Netlify 永久域名通过 Private Network CORS 自动桥接本机 GPT-5 订阅与本地项目扫描
"""

from __future__ import annotations

import argparse
import collections
import contextlib
import datetime
import heapq
import html as html_mod
import json
import mimetypes
import os
import random
import re
import sqlite3
import sys
import threading
import time
import uuid
from http.server import BaseHTTPRequestHandler, HTTPServer
from pathlib import Path
from socketserver import ThreadingMixIn
from typing import Any
from urllib.parse import parse_qs, urlparse

IS_FROZEN = getattr(sys, "frozen", False)
BASE_DIR = Path(getattr(sys, "_MEIPASS", Path(__file__).resolve().parent)).resolve()
if str(BASE_DIR) not in sys.path:
    sys.path.insert(0, str(BASE_DIR))

import ai_client  # noqa: E402
import fsrs_engine  # noqa: E402
import oj_runner  # noqa: E402
import project_analyzer  # noqa: E402

APP_VERSION = "4.0.0"
GITHUB_REPO_SLUG = "Galaxy-hub567/code408-studio"

DATA_DIR = BASE_DIR / "data"
FRONTEND_DIST = BASE_DIR / "frontend" / "dist"


def get_writable_data_dir() -> Path:
    if not IS_FROZEN:
        return DATA_DIR
    portable = Path(sys.executable).resolve().parent / "user_data"
    try:
        portable.mkdir(parents=True, exist_ok=True)
        return portable
    except OSError:
        fallback = Path(os.environ.get("LOCALAPPDATA", str(Path.home()))) / "Code408Studio"
        fallback.mkdir(parents=True, exist_ok=True)
        return fallback


DEFAULT_DB_PATH = get_writable_data_dir() / "study_lab.db"
DEFAULT_DIO_REPO = Path(os.environ.get("DIO_REPO_PATH", r"D:\AntigravityProjects\dio-v1.2-fullstack")).resolve()
MAX_BODY_BYTES = 12 * 1024 * 1024  # 12 MB (supports multi-file project uploads)

ALLOWED_CODE_EXTS = {
    ".py", ".js", ".ts", ".tsx", ".jsx", ".html", ".css", ".md", ".yml", ".yaml",
    ".json", ".sql", ".ps1", ".txt", ".toml", ".c", ".cpp", ".h", ".java", ".go", ".rs",
}
BLOCKED_DIR_NAMES = {".git", "__pycache__", ".pytest_cache", "node_modules", ".venv", "dist", "data"}
BLOCKED_FILE_PATTERNS = re.compile(r"(\.env|\.db|\.sqlite|secret|token|credential|password)", re.IGNORECASE)

CURATED_DIO_FILES = [
    ("backend/app/catalog.py", "动态资源中心核心：过滤、评分、HTML解析与排序"),
    ("backend/app/models.py", "9 张核心数据表定义与复合 B+ 树索引"),
    ("backend/app/middleware_security.py", "应用层 WAF：OrderedDict LRU 与 deque 滑窗限流"),
    ("backend/app/services.py", "科研统计大盘、Top-K 汇总与 CSV 导出"),
    ("backend/app/main.py", "FastAPI 全量 25 个 REST API 路由入口"),
    ("scripts/sync_v12_frontend.py", "上游静态站同步爬虫：有向有环图 BFS 防死循环"),
    ("scripts/import_catalog_from_static.py", "静态卡片迁移入库脚本（散列去重幂等导入）"),
    ("frontend/workbench/dio-home-demo-v1.2/resources/blog-dynamic.js", "动态博客列表、正文渲染与目录生成"),
    ("frontend/workbench/dio-home-demo-v1.2/resources.js", "公开资源中心筛选、检索与卡片动态渲染"),
    ("frontend/workbench/dio-home-demo-v1.2/collect.js", "管理员科研看板与 CMS 资源抽屉逻辑"),
]

SQL_EXPLAIN_PRESETS: list[dict[str, Any]] = [
    {
        "id": "composite_index_hit",
        "title": "命中复合 B+ 树索引（最左前缀 + 免排序）",
        "chapter": "ch7",
        "sql": "SELECT id, key, title, sort_order FROM catalog_items WHERE status = 'published' AND type = 'blog' ORDER BY sort_order ASC LIMIT 6",
        "expect": "SEARCH USING INDEX ix_catalog_status_type_sort",
        "why": "条件按复合索引 (status, type, sort_order) 最左前缀连续命中，且 ORDER BY sort_order 与叶子双向链表顺序天然一致，连临时排序都省了！",
    },
    {
        "id": "unique_key_point_lookup",
        "title": "唯一索引等值点查（文章详情页 slug 查找）",
        "chapter": "ch7",
        "sql": "SELECT id, title, blog_kind FROM catalog_items WHERE key = 'blog:adhd-explained' LIMIT 1",
        "expect": "SEARCH USING INDEX ix_catalog_items_key",
        "why": "按唯一约束列 key 查找只需沿 B+ 树下探 2~3 层，时间复杂度 O(log_m N)，近似常数次磁盘 I/O。",
    },
    {
        "id": "like_leading_wildcard_scan",
        "title": "前导通配符 LIKE 触发全表扫描（搜索瓶颈现场）",
        "chapter": "ch4",
        "sql": "SELECT id, key, title FROM catalog_items WHERE summary LIKE '%多巴胺%'",
        "expect": "SCAN catalog_items",
        "why": "LIKE '%多巴胺%' 开头带通配符，无法利用 B+ 树按前缀有序的特性，SQLite 只能退化为 O(N) 逐行扫描全表——这就是未来 v1.4 引入倒排词索引的根本原因。",
    },
    {
        "id": "json_column_filter_scan",
        "title": "JSON 字符串字段筛选无法走索引（ages_json 隐患）",
        "chapter": "ch7",
        "sql": "SELECT id, key, title FROM catalog_items WHERE status = 'published' AND ages_json LIKE '%adult%'",
        "expect": "部分索引 + 回表逐行过滤",
        "why": "虽然 status 可走索引，但 ages_json 把多个标签打包成 JSON 文本，无法建标量索引；未来 v1.3 拆出 catalog_item_tags 关联表即可彻底走联合索引。",
    },
    {
        "id": "temp_btree_order_by",
        "title": "按非覆盖列排序触发临时 B-Tree 排序（Temp B-Tree）",
        "chapter": "ch8",
        "sql": "SELECT id, key, title FROM catalog_items WHERE status = 'published' ORDER BY title ASC LIMIT 10",
        "expect": "USE TEMP B-TREE FOR ORDER BY",
        "why": "title 上没有跟 status 组成复合索引，数据库查出所有已发布行后必须在内存/临时空间额外做一次 O(N log N) 排序！",
    },
]


def utc_now_iso() -> str:
    return datetime.datetime.now(datetime.timezone.utc).replace(microsecond=0).isoformat().replace("+00:00", "Z")


def local_day_str() -> str:
    return datetime.datetime.now().strftime("%Y-%m-%d")


def strip_html_fast(raw: str) -> str:
    if not raw:
        return ""
    text = re.sub(r"<script[\s\S]*?</script>|<style[\s\S]*?</style>", " ", raw, flags=re.IGNORECASE)
    text = re.sub(r"<[^>]+>", " ", text)
    text = html_mod.unescape(text)
    return re.sub(r"\s+", " ", text).strip()


def is_allowed_cors_origin(origin: str | None) -> bool:
    if not origin:
        return False
    p = urlparse(origin)
    host = (p.hostname or "").lower()
    if host in ("127.0.0.1", "localhost"):
        return True
    if p.scheme == "https" and (host.endswith(".netlify.app") or host.endswith(".onrender.com") or host.endswith(".vercel.app")):
        return True
    return False


class StudyLabStore:
    """Thread-safe JSON curriculum + SQLite study state + multi-project store."""

    def __init__(self, db_path: Path, data_dir: Path, dio_repo: Path) -> None:
        self.db_path = db_path
        self.data_dir = data_dir
        self.dio_repo = dio_repo
        self._lock = threading.RLock()
        self.db_path.parent.mkdir(parents=True, exist_ok=True)

        self.chapters: list[dict[str, Any]] = self._load_json("chapters.json", [])
        self.evolution: dict[str, Any] = self._load_json("evolution.json", {"stages": [], "repairs": []})
        self.glossary: list[dict[str, Any]] = self._load_json("glossary.json", [])
        self.base_questions: list[dict[str, Any]] = self._load_json("questions.json", [])
        self.chapter_map: dict[str, dict[str, Any]] = {c["id"]: c for c in self.chapters}
        self.file_annotations: dict[str, list[dict[str, Any]]] = self._build_file_annotations()

        self._init_db()
        self.questions: list[dict[str, Any]] = []
        self.question_map: dict[str, dict[str, Any]] = {}
        self._reload_questions()

    def _load_json(self, filename: str, default: Any) -> Any:
        p = self.data_dir / filename
        if not p.exists():
            return default
        return json.loads(p.read_text(encoding="utf-8"))

    def _build_file_annotations(self) -> dict[str, list[dict[str, Any]]]:
        by_file: dict[str, list[dict[str, Any]]] = collections.defaultdict(list)
        for ch in self.chapters:
            for anchor in ch.get("code_anchors", []):
                rel = anchor["file"].replace("\\", "/")
                by_file[rel].append({
                    "chapter_id": ch["id"],
                    "chapter_short": ch["short_title"],
                    "chapter_title": ch["title"],
                    "accent": ch.get("accent", "mint"),
                    "mapping_type": anchor.get("mapping_type", "true_underlying"),
                    "symbol": anchor.get("symbol", ""),
                    "start_line": anchor.get("start_line", 1),
                    "end_line": anchor.get("end_line", 1),
                    "summary": anchor.get("summary", ""),
                    "complexity": anchor.get("complexity", ""),
                    "future_repair": anchor.get("future_repair", ""),
                    "viz_id": ch.get("viz_id", ""),
                })
        for rel in by_file:
            by_file[rel].sort(key=lambda a: (a["start_line"], a["end_line"]))
        return dict(by_file)

    @contextlib.contextmanager
    def _connect(self):
        conn = sqlite3.connect(str(self.db_path), timeout=15)
        conn.row_factory = sqlite3.Row
        conn.execute("PRAGMA journal_mode=WAL")
        conn.execute("PRAGMA foreign_keys=ON")
        try:
            yield conn
        finally:
            conn.close()

    def _init_db(self) -> None:
        with self._lock, self._connect() as conn:
            conn.executescript(
                """
                CREATE TABLE IF NOT EXISTS attempts (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    question_id TEXT NOT NULL,
                    chapter_id TEXT NOT NULL,
                    mode TEXT NOT NULL,
                    is_blind INTEGER NOT NULL DEFAULT 0,
                    user_answer TEXT NOT NULL,
                    is_correct INTEGER NOT NULL,
                    score REAL NOT NULL DEFAULT 0,
                    max_score REAL NOT NULL DEFAULT 1,
                    checked_indices_json TEXT NOT NULL DEFAULT '[]',
                    day_key TEXT NOT NULL,
                    created_at TEXT NOT NULL
                );
                CREATE INDEX IF NOT EXISTS ix_attempts_qid ON attempts(question_id);
                CREATE INDEX IF NOT EXISTS ix_attempts_chapter ON attempts(chapter_id, day_key);

                CREATE TABLE IF NOT EXISTS wrong_queue (
                    question_id TEXT PRIMARY KEY,
                    chapter_id TEXT NOT NULL,
                    status TEXT NOT NULL DEFAULT 'pending',
                    wrong_count INTEGER NOT NULL DEFAULT 1,
                    last_wrong_at TEXT NOT NULL,
                    resolved_at TEXT
                );

                CREATE TABLE IF NOT EXISTS distillation_notes (
                    chapter_id TEXT PRIMARY KEY,
                    one_liner TEXT NOT NULL DEFAULT '',
                    logic_vs_storage TEXT NOT NULL DEFAULT '',
                    core_ops_complexity TEXT NOT NULL DEFAULT '',
                    pitfalls TEXT NOT NULL DEFAULT '',
                    dio_mapping TEXT NOT NULL DEFAULT '',
                    next_question TEXT NOT NULL DEFAULT '',
                    user_raw_scratch TEXT NOT NULL DEFAULT '',
                    updated_at TEXT NOT NULL
                );

                CREATE TABLE IF NOT EXISTS roadmap_checks (
                    item_id TEXT PRIMARY KEY,
                    done INTEGER NOT NULL DEFAULT 0,
                    updated_at TEXT NOT NULL
                );

                CREATE TABLE IF NOT EXISTS lab_runs (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    lab_kind TEXT NOT NULL,
                    lab_key TEXT NOT NULL,
                    summary_json TEXT NOT NULL,
                    created_at TEXT NOT NULL
                );

                CREATE TABLE IF NOT EXISTS custom_projects (
                    id TEXT PRIMARY KEY,
                    name TEXT NOT NULL,
                    source_type TEXT NOT NULL,
                    source_label TEXT NOT NULL,
                    file_count INTEGER NOT NULL DEFAULT 0,
                    total_lines INTEGER NOT NULL DEFAULT 0,
                    languages_json TEXT NOT NULL DEFAULT '{}',
                    chapter_counts_json TEXT NOT NULL DEFAULT '{}',
                    anchors_json TEXT NOT NULL DEFAULT '[]',
                    hotspots_json TEXT NOT NULL DEFAULT '[]',
                    ai_summary TEXT NOT NULL DEFAULT '',
                    created_at TEXT NOT NULL
                );

                CREATE TABLE IF NOT EXISTS project_files (
                    project_id TEXT NOT NULL,
                    rel_path TEXT NOT NULL,
                    content TEXT NOT NULL,
                    line_count INTEGER NOT NULL DEFAULT 0,
                    PRIMARY KEY (project_id, rel_path),
                    FOREIGN KEY (project_id) REFERENCES custom_projects(id) ON DELETE CASCADE
                );

                CREATE TABLE IF NOT EXISTS custom_questions (
                    id TEXT PRIMARY KEY,
                    project_id TEXT NOT NULL DEFAULT 'dio-lab',
                    chapter_id TEXT NOT NULL,
                    payload_json TEXT NOT NULL,
                    created_at TEXT NOT NULL
                );

                CREATE TABLE IF NOT EXISTS fsrs_cards (
                    question_id TEXT PRIMARY KEY,
                    chapter_id TEXT NOT NULL,
                    state TEXT NOT NULL DEFAULT 'new',
                    stability REAL NOT NULL DEFAULT 0.0,
                    difficulty REAL NOT NULL DEFAULT 5.0,
                    reps INTEGER NOT NULL DEFAULT 0,
                    lapses INTEGER NOT NULL DEFAULT 0,
                    scheduled_days INTEGER NOT NULL DEFAULT 0,
                    last_review_at TEXT,
                    due_at TEXT NOT NULL
                );

                CREATE TABLE IF NOT EXISTS ai_sessions (
                    id TEXT PRIMARY KEY,
                    title TEXT NOT NULL,
                    project_id TEXT NOT NULL DEFAULT 'dio-lab',
                    chapter_id TEXT NOT NULL DEFAULT 'ch7',
                    interaction_id TEXT NOT NULL DEFAULT '',
                    created_at TEXT NOT NULL,
                    updated_at TEXT NOT NULL
                );

                CREATE TABLE IF NOT EXISTS ai_messages (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    session_id TEXT NOT NULL,
                    role TEXT NOT NULL,
                    text TEXT NOT NULL,
                    reasoning TEXT NOT NULL DEFAULT '',
                    meta_json TEXT NOT NULL DEFAULT '{}',
                    created_at TEXT NOT NULL,
                    FOREIGN KEY (session_id) REFERENCES ai_sessions(id) ON DELETE CASCADE
                );

                CREATE TABLE IF NOT EXISTS oj_submissions (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    problem_id TEXT NOT NULL,
                    code TEXT NOT NULL,
                    verdict TEXT NOT NULL,
                    passed INTEGER NOT NULL DEFAULT 0,
                    total INTEGER NOT NULL DEFAULT 0,
                    elapsed_ms REAL NOT NULL DEFAULT 0.0,
                    created_at TEXT NOT NULL
                );
                """
            )
            # Safe additive column migrations for v4.0 call_graph & ast_engine
            cols = {r[1] for r in conn.execute("PRAGMA table_info(custom_projects)").fetchall()}
            if "call_graph_json" not in cols:
                conn.execute("ALTER TABLE custom_projects ADD COLUMN call_graph_json TEXT NOT NULL DEFAULT '[]'")
            if "ast_engine" not in cols:
                conn.execute("ALTER TABLE custom_projects ADD COLUMN ast_engine TEXT NOT NULL DEFAULT ''")
            conn.commit()

    def _reload_questions(self) -> None:
        with self._lock, self._connect() as conn:
            rows = conn.execute("SELECT payload_json FROM custom_questions ORDER BY created_at DESC").fetchall()
        custom_qs: list[dict[str, Any]] = []
        for r in rows:
            try:
                custom_qs.append(json.loads(r["payload_json"]))
            except Exception:
                continue
        combined = list(self.base_questions) + custom_qs
        self.questions = combined
        self.question_map = {q["id"]: q for q in combined}

    # -------------------- Multi-Project Hub --------------------

    def list_projects(self) -> list[dict[str, Any]]:
        dio_counts = {ch["id"]: len(ch.get("code_anchors", [])) for ch in self.chapters}
        dio_entry = {
            "id": "dio-lab",
            "name": "D.I.O Lab v1.2.3",
            "builtin": True,
            "source_type": "local_live",
            "source_label": str(self.dio_repo),
            "connected": self.dio_repo.exists(),
            "file_count": len(CURATED_DIO_FILES),
            "total_lines": 5800,
            "languages": {"py": 7, "js": 3},
            "chapter_counts": dio_counts,
            "matched_chapters": [k for k, v in dio_counts.items() if v > 0],
            "anchor_count": sum(dio_counts.values()),
            "hotspots": [],
            "ai_summary": "ADHD 全栈科普与科研采集平台（FastAPI + SQLite/PostgreSQL + 9 表模型 + 内存 WAF + 动态 CMS）",
            "created_at": "2026-12-10T00:00:00Z",
        }
        with self._lock, self._connect() as conn:
            rows = conn.execute("SELECT * FROM custom_projects ORDER BY created_at DESC").fetchall()
        customs = []
        for r in rows:
            ch_counts = json.loads(r["chapter_counts_json"] or "{}")
            anchors = json.loads(r["anchors_json"] or "[]")
            customs.append({
                "id": r["id"],
                "name": r["name"],
                "builtin": False,
                "source_type": r["source_type"],
                "source_label": r["source_label"],
                "connected": True,
                "file_count": r["file_count"],
                "total_lines": r["total_lines"],
                "languages": json.loads(r["languages_json"] or "{}"),
                "chapter_counts": ch_counts,
                "matched_chapters": [k for k, v in ch_counts.items() if v > 0],
                "anchor_count": len(anchors),
                "anchors": anchors,
                "hotspots": json.loads(r["hotspots_json"] or "[]"),
                "call_graph": json.loads((r["call_graph_json"] if "call_graph_json" in r.keys() else "[]") or "[]"),
                "ast_engine": (r["ast_engine"] if "ast_engine" in r.keys() else "") or "",
                "ai_summary": r["ai_summary"] or "",
                "created_at": r["created_at"],
            })
        return [dio_entry, *customs]

    def get_project_detail(self, project_id: str) -> dict[str, Any]:
        if project_id == "dio-lab":
            anchors = []
            for ch in self.chapters:
                for a in ch.get("code_anchors", []):
                    anchors.append({
                        **a,
                        "chapter_id": ch["id"],
                        "chapter_short": ch["short_title"],
                        "chapter_title": ch["title"],
                        "viz_id": ch.get("viz_id", ch["id"]),
                    })
            return {
                **self.list_projects()[0],
                "anchors": anchors,
            }
        with self._lock, self._connect() as conn:
            r = conn.execute("SELECT * FROM custom_projects WHERE id = ?", (project_id,)).fetchone()
            if not r:
                raise FileNotFoundError(f"未找到项目：{project_id}")
            ch_counts = json.loads(r["chapter_counts_json"] or "{}")
            anchors = json.loads(r["anchors_json"] or "[]")
            return {
                "id": r["id"],
                "name": r["name"],
                "builtin": False,
                "source_type": r["source_type"],
                "source_label": r["source_label"],
                "connected": True,
                "file_count": r["file_count"],
                "total_lines": r["total_lines"],
                "languages": json.loads(r["languages_json"] or "{}"),
                "chapter_counts": ch_counts,
                "matched_chapters": [k for k, v in ch_counts.items() if v > 0],
                "anchor_count": len(anchors),
                "anchors": anchors,
                "hotspots": json.loads(r["hotspots_json"] or "[]"),
                "call_graph": json.loads((r["call_graph_json"] if "call_graph_json" in r.keys() else "[]") or "[]"),
                "ast_engine": (r["ast_engine"] if "ast_engine" in r.keys() else "") or "",
                "ai_summary": r["ai_summary"] or "",
                "created_at": r["created_at"],
            }

    def import_project(self, payload: dict[str, Any]) -> dict[str, Any]:
        source_type = str(payload.get("source_type") or "").strip().lower()
        custom_name = str(payload.get("name") or "").strip()

        if source_type == "local_dir":
            folder = str(payload.get("path") or "").strip()
            if not folder:
                raise ValueError("请输入本地项目文件夹路径，例如 D:\\AntigravityProjects\\zju-psych-exam-trainer")
            detected_name, files = project_analyzer.scan_local_directory(folder)
            name = custom_name or detected_name
            source_label = folder
        elif source_type == "github":
            url = str(payload.get("url") or "").strip()
            token = str(payload.get("github_token") or "").strip()
            detected_name, files, source_label = project_analyzer.fetch_github_repo(url, github_token=token)
            name = custom_name or detected_name
        elif source_type == "upload":
            raw_files = payload.get("files") or []
            if not isinstance(raw_files, list) or not raw_files:
                raise ValueError("请至少上传 1 个源码文件。")
            files = {}
            for f in raw_files[:project_analyzer.MAX_FILES_PER_PROJECT]:
                rel = str(f.get("path") or f.get("name") or "").replace("\\", "/").lstrip("/")
                txt = str(f.get("content") or "")
                if rel and txt and len(txt) <= project_analyzer.MAX_FILE_BYTES:
                    files[rel] = txt
            name = custom_name or f"上传项目 ({len(files)} 文件)"
            source_label = f"浏览器上传 · {len(files)} 个源码文件"
        elif source_type == "snippet":
            code = str(payload.get("code") or "").strip()
            filename = str(payload.get("filename") or "snippet.py").strip() or "snippet.py"
            if not code:
                raise ValueError("请粘贴需要剖析的代码片段。")
            files = {filename: code}
            name = custom_name or f"代码片段 · {filename}"
            source_label = f"粘贴代码 · {filename}"
        else:
            raise ValueError("不支持的项目导入方式，请选择 github / local_dir / upload / snippet。")

        if not files:
            raise ValueError("未在目标项目中扫描到可分析的源码文件（支持 .py/.ts/.tsx/.js/.c/.cpp/.java/.go/.sql）。")

        report = project_analyzer.analyze_files_for_408(files)
        pid = f"proj-{uuid.uuid4().hex[:8]}"
        now_iso = utc_now_iso()

        with self._lock, self._connect() as conn:
            conn.execute(
                """
                INSERT INTO custom_projects (
                    id, name, source_type, source_label, file_count, total_lines,
                    languages_json, chapter_counts_json, anchors_json, hotspots_json,
                    call_graph_json, ast_engine, created_at
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    pid,
                    name,
                    source_type,
                    source_label,
                    report["file_count"],
                    report["total_lines"],
                    json.dumps(report["languages"], ensure_ascii=False),
                    json.dumps(report["chapter_counts"], ensure_ascii=False),
                    json.dumps(report["anchors"], ensure_ascii=False),
                    json.dumps(report["hotspots"], ensure_ascii=False),
                    json.dumps(report.get("call_graph") or [], ensure_ascii=False),
                    str(report.get("ast_engine") or ""),
                    now_iso,
                ),
            )
            conn.executemany(
                "INSERT INTO project_files (project_id, rel_path, content, line_count) VALUES (?, ?, ?, ?)",
                [(pid, rp, txt, len(txt.splitlines())) for rp, txt in files.items()],
            )
            conn.commit()

        return self.get_project_detail(pid)

    def delete_project(self, project_id: str) -> dict[str, Any]:
        if project_id == "dio-lab":
            raise ValueError("内置示范项目 D.I.O Lab 不可删除。")
        with self._lock, self._connect() as conn:
            conn.execute("DELETE FROM custom_projects WHERE id = ?", (project_id,))
            conn.commit()
        return {"ok": True, "deleted": project_id}

    def save_project_ai_summary(self, project_id: str, summary: str) -> None:
        if project_id == "dio-lab":
            return
        with self._lock, self._connect() as conn:
            conn.execute("UPDATE custom_projects SET ai_summary = ? WHERE id = ?", (summary, project_id))
            conn.commit()

    # -------------------- Custom / AI-Generated Question Import --------------------

    def import_custom_questions(self, items: list[dict[str, Any]], project_id: str = "dio-lab") -> dict[str, Any]:
        if not isinstance(items, list) or not items:
            raise ValueError("缺少待导入题目列表。")
        now_iso = utc_now_iso()
        added = 0
        with self._lock, self._connect() as conn:
            for raw in items:
                cid = str(raw.get("chapter_id") or "ch1")
                if cid not in self.chapter_map:
                    cid = "ch1"
                qtype = "short" if raw.get("type") == "short" else "choice"
                prompt = str(raw.get("prompt") or "").strip()
                if not prompt:
                    continue
                qid = str(raw.get("id") or f"ai-{cid}-{uuid.uuid4().hex[:6]}")
                ch_obj = self.chapter_map[cid]
                clean_q: dict[str, Any] = {
                    "id": qid,
                    "chapter_id": cid,
                    "chapter_label": f"{ch_obj['short_title']} {ch_obj['title']}",
                    "topic": str(raw.get("topic") or "AI 定制源码诊断"),
                    "kind": "dio_code",
                    "type": qtype,
                    "difficulty": str(raw.get("difficulty") or "中档"),
                    "is_blind": False,
                    "prompt": prompt,
                    "code_snippet": raw.get("code_snippet") or None,
                    "code_ref": raw.get("code_ref") or None,
                    "viz_id": cid,
                    "textbook_ref": str(raw.get("textbook_ref") or f"2027王道 {ch_obj.get('wangdao_pages', '')}"),
                    "hint_l1": str(raw.get("hint_l1") or "先手算小规模输入，区分逻辑结构与物理存储开销。"),
                    "explanation": str(raw.get("explanation") or ""),
                    "concept_bridge": str(raw.get("concept_bridge") or ""),
                    "code_bridge": str(raw.get("code_bridge") or ""),
                    "tags": list(raw.get("tags") or ["AI定制", project_id]),
                }
                if qtype == "choice":
                    opts = raw.get("options") or []
                    ans = int(raw.get("answer_index") or 0)
                    if not isinstance(opts, list) or len(opts) < 2 or not (0 <= ans < len(opts)):
                        continue
                    clean_q["options"] = [str(o) for o in opts]
                    clean_q["answer_index"] = ans
                else:
                    clean_q["reference_answer"] = str(raw.get("reference_answer") or "")
                    clean_q["rubric"] = [str(x) for x in (raw.get("rubric") or ["核心逻辑正确", "复杂度分析准确"])]

                conn.execute(
                    "INSERT OR REPLACE INTO custom_questions (id, project_id, chapter_id, payload_json, created_at) VALUES (?, ?, ?, ?, ?)",
                    (qid, project_id, cid, json.dumps(clean_q, ensure_ascii=False), now_iso),
                )
                added += 1
            conn.commit()
        self._reload_questions()
        return {"ok": True, "added": added, "total_questions": len(self.questions)}

    # -------------------- Sanitization & Quiz Engine --------------------

    @staticmethod
    def sanitize_question(q: dict[str, Any], *, is_blind_mode: bool = False) -> dict[str, Any]:
        safe = {
            "id": q["id"],
            "chapter_id": q["chapter_id"],
            "chapter_label": q.get("chapter_label", ""),
            "topic": q.get("topic", ""),
            "kind": q.get("kind", "408_concept"),
            "type": q["type"],
            "difficulty": q.get("difficulty", "基础"),
            "is_blind": bool(q.get("is_blind", False)),
            "prompt": q["prompt"],
            "code_snippet": q.get("code_snippet"),
            "code_ref": q.get("code_ref"),
            "viz_id": q.get("viz_id"),
            "textbook_ref": q.get("textbook_ref"),
            "hint_l1": None if is_blind_mode else q.get("hint_l1"),
            "tags": q.get("tags", []),
        }
        if q["type"] == "choice":
            safe["options"] = q.get("options", [])
        return safe

    def get_overview(self) -> dict[str, Any]:
        with self._lock, self._connect() as conn:
            attempts = [dict(r) for r in conn.execute("SELECT * FROM attempts ORDER BY id ASC").fetchall()]
            wrongs = {r["question_id"]: dict(r) for r in conn.execute("SELECT * FROM wrong_queue").fetchall()}
            notes = {r["chapter_id"]: dict(r) for r in conn.execute("SELECT * FROM distillation_notes").fetchall()}
            checks = {r["item_id"]: bool(r["done"]) for r in conn.execute("SELECT item_id, done FROM roadmap_checks").fetchall()}
            lab_count = conn.execute("SELECT COUNT(*) FROM lab_runs").fetchone()[0]
            proj_count = conn.execute("SELECT COUNT(*) FROM custom_projects").fetchone()[0]

        normal_qs = [q for q in self.questions if not q.get("is_blind")]
        blind_qs = [q for q in self.questions if q.get("is_blind")]

        first_seen: dict[str, dict[str, Any]] = {}
        retest_attempts: list[dict[str, Any]] = []
        blind_first: dict[str, dict[str, Any]] = {}
        practiced_ids: set[str] = set()
        ch_correct_days: dict[str, dict[str, set[str]]] = collections.defaultdict(lambda: collections.defaultdict(set))
        ch_practiced: dict[str, set[str]] = collections.defaultdict(set)
        ch_pending_wrong: dict[str, int] = collections.defaultdict(int)

        for qid, w in wrongs.items():
            if w["status"] == "pending":
                ch_pending_wrong[w["chapter_id"]] += 1

        for att in attempts:
            qid = att["question_id"]
            if qid not in self.question_map:
                continue
            q = self.question_map[qid]
            if q.get("is_blind"):
                if qid not in blind_first:
                    blind_first[qid] = att
                continue
            practiced_ids.add(qid)
            ch_practiced[q["chapter_id"]].add(qid)
            if qid not in first_seen:
                first_seen[qid] = att
            else:
                retest_attempts.append(att)
            if att["is_correct"]:
                ch_correct_days[q["chapter_id"]][qid].add(att["day_key"])

        def calc_acc(rows: list[dict[str, Any]]) -> float | None:
            if not rows:
                return None
            return round(100.0 * sum(1 for r in rows if r["is_correct"]) / len(rows), 1)

        chapter_stats = []
        mastered_chapters = 0
        for ch in self.chapters:
            cid = ch["id"]
            ch_norm_total = sum(1 for q in normal_qs if q["chapter_id"] == cid)
            ch_blind_total = sum(1 for q in blind_qs if q["chapter_id"] == cid)
            correct_q_map = ch_correct_days[cid]
            distinct_correct = len(correct_q_map)
            all_correct_days = set().union(*correct_q_map.values()) if correct_q_map else set()
            pending_w = ch_pending_wrong[cid]
            is_mastered = distinct_correct >= 2 and len(all_correct_days) >= 2 and pending_w == 0
            if is_mastered:
                mastered_chapters += 1
            status = (
                "mastered"
                if is_mastered
                else "needs_retest_day"
                if distinct_correct >= 2 and pending_w == 0
                else "in_progress"
                if len(ch_practiced[cid]) > 0
                else "not_started"
            )
            note_row = notes.get(cid)
            note_filled = (
                sum(1 for col in ("one_liner", "logic_vs_storage", "core_ops_complexity", "pitfalls", "dio_mapping", "next_question") if (note_row.get(col) or "").strip())
                if note_row
                else 0
            )
            chapter_stats.append({
                "id": cid,
                "order": ch["order"],
                "short_title": ch["short_title"],
                "title": ch["title"],
                "accent": ch.get("accent", "mint"),
                "wangdao_pages": ch.get("wangdao_pages", ""),
                "yan_pages": ch.get("yan_pages", ""),
                "mapping_badge": ch.get("mapping_badge", "真底层同源"),
                "dio_highlight": ch.get("dio_highlight", ""),
                "viz_id": ch.get("viz_id", ""),
                "normal_total": ch_norm_total,
                "blind_total": ch_blind_total,
                "practiced_unique": len(ch_practiced[cid]),
                "distinct_correct": distinct_correct,
                "correct_days": len(all_correct_days),
                "pending_wrong": pending_w,
                "status": status,
                "note_filled": note_filled,
            })

        return {
            "summary": {
                "total_questions": len(self.questions),
                "normal_total": len(normal_qs),
                "blind_total": len(blind_qs),
                "practiced_unique": len(practiced_ids),
                "pending_wrong": sum(1 for w in wrongs.values() if w["status"] == "pending"),
                "first_acc": calc_acc(list(first_seen.values())),
                "retest_acc": calc_acc(retest_attempts),
                "blind_acc": calc_acc(list(blind_first.values())),
                "mastered_chapters": mastered_chapters,
                "total_chapters": len(self.chapters),
                "notes_started": sum(1 for s in chapter_stats if s["note_filled"] > 0),
                "lab_runs": lab_count,
                "project_count": 1 + proj_count,
                "glossary_count": len(self.glossary),
                "dio_repo_connected": self.dio_repo.exists(),
                "dio_db_connected": (self.dio_repo / "backend" / "data" / "dio_v12.db").exists(),
                "dio_repo_path": str(self.dio_repo),
            },
            "chapters": chapter_stats,
            "roadmap_checks": checks,
        }

    def next_question(
        self,
        *,
        chapter_id: str = "all",
        kind: str = "all",
        qtype: str = "all",
        mode: str = "practice",
        exclude_id: str = "",
    ) -> dict[str, Any]:
        with self._lock, self._connect() as conn:
            attempts = [dict(r) for r in conn.execute("SELECT question_id, is_correct, day_key FROM attempts").fetchall()]
            wrongs = [dict(r) for r in conn.execute("SELECT * FROM wrong_queue WHERE status='pending' ORDER BY last_wrong_at ASC").fetchall()]

        attempted_set = {a["question_id"] for a in attempts}
        today = local_day_str()
        today_attempted = {a["question_id"] for a in attempts if a["day_key"] == today}

        def match_filters(q: dict[str, Any]) -> bool:
            if chapter_id and chapter_id != "all" and q["chapter_id"] != chapter_id:
                return False
            if kind and kind != "all" and q.get("kind") != kind:
                return False
            if qtype and qtype != "all" and q["type"] != qtype:
                return False
            return True

        if mode == "wrong":
            pending_ids = [w["question_id"] for w in wrongs if w["question_id"] in self.question_map]
            pool = [self.question_map[qid] for qid in pending_ids if match_filters(self.question_map[qid])]
            if exclude_id and len(pool) > 1:
                pool = [q for q in pool if q["id"] != exclude_id]
            if not pool:
                return {"question": None, "remaining": 0, "message": "当前筛选范围内没有待复习错题！"}
            return {"question": self.sanitize_question(pool[0], is_blind_mode=False), "remaining": len(pool)}

        if mode == "blind":
            pool = [q for q in self.questions if q.get("is_blind") and match_filters(q)]
            unseen = [q for q in pool if q["id"] not in attempted_set and q["id"] != exclude_id]
            candidates = unseen or [q for q in pool if q["id"] != exclude_id] or pool
            if not candidates:
                return {"question": None, "remaining": 0, "message": "暂无独立盲测题。"}
            return {"question": self.sanitize_question(candidates[0], is_blind_mode=True), "remaining": len(unseen), "total_blind": len(pool)}

        pool = [q for q in self.questions if not q.get("is_blind") and match_filters(q)]
        unseen = [q for q in pool if q["id"] not in attempted_set and q["id"] != exclude_id]
        prior_day = [q for q in pool if q["id"] in attempted_set and q["id"] not in today_attempted and q["id"] != exclude_id]
        others = [q for q in pool if q["id"] != exclude_id] or pool
        chosen = unseen or prior_day or others
        if not chosen:
            return {"question": None, "remaining": 0, "message": "当前筛选条件下暂无匹配题目。"}
        return {"question": self.sanitize_question(chosen[0]), "remaining": len(unseen), "pool_total": len(pool)}

    def get_question_by_id(self, qid: str) -> dict[str, Any] | None:
        q = self.question_map.get(qid)
        return self.sanitize_question(q, is_blind_mode=bool(q.get("is_blind"))) if q else None

    def submit_answer(self, payload: dict[str, Any]) -> dict[str, Any]:
        qid = str(payload.get("question_id") or "").strip()
        mode = str(payload.get("mode") or "practice").strip()
        q = self.question_map.get(qid)
        if not q:
            raise ValueError(f"未找到题目 ID：{qid}")

        now_iso = utc_now_iso()
        day_key = local_day_str()
        is_blind = 1 if q.get("is_blind") else 0

        if q["type"] == "choice":
            ans_idx = payload.get("answer_index")
            if not isinstance(ans_idx, int) or ans_idx < 0 or ans_idx >= len(q.get("options", [])):
                raise ValueError("请选择有效选项索引。")
            correct_idx = int(q["answer_index"])
            is_correct = 1 if ans_idx == correct_idx else 0
            with self._lock, self._connect() as conn:
                cur = conn.execute(
                    "INSERT INTO attempts (question_id, chapter_id, mode, is_blind, user_answer, is_correct, score, max_score, day_key, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, 1.0, ?, ?)",
                    (qid, q["chapter_id"], mode, is_blind, str(ans_idx), is_correct, float(is_correct), day_key, now_iso),
                )
                self._update_wrong_queue(conn, qid, q["chapter_id"], bool(is_correct), now_iso)
                conn.commit()
            return {
                "attempt_id": cur.lastrowid,
                "question_id": qid,
                "type": "choice",
                "needs_self_grade": False,
                "is_correct": bool(is_correct),
                "correct_index": correct_idx,
                "explanation": q.get("explanation", ""),
                "concept_bridge": q.get("concept_bridge", ""),
                "code_bridge": q.get("code_bridge", ""),
                "code_ref": q.get("code_ref"),
                "viz_id": q.get("viz_id"),
                "textbook_ref": q.get("textbook_ref"),
            }

        user_text = str(payload.get("answer_text") or "").strip()
        if not user_text:
            raise ValueError("请先写下你的手算轨迹或思路再提交核对。")
        rubric = q.get("rubric", [])
        with self._lock, self._connect() as conn:
            cur = conn.execute(
                "INSERT INTO attempts (question_id, chapter_id, mode, is_blind, user_answer, is_correct, score, max_score, day_key, created_at) VALUES (?, ?, ?, ?, ?, 0, 0, ?, ?, ?)",
                (qid, q["chapter_id"], mode, is_blind, user_text, float(max(1, len(rubric))), day_key, now_iso),
            )
            conn.commit()
        return {
            "attempt_id": cur.lastrowid,
            "question_id": qid,
            "type": "short",
            "needs_self_grade": True,
            "reference_answer": q.get("reference_answer", ""),
            "rubric": rubric,
            "explanation": q.get("explanation", ""),
            "concept_bridge": q.get("concept_bridge", ""),
            "code_bridge": q.get("code_bridge", ""),
            "code_ref": q.get("code_ref"),
            "viz_id": q.get("viz_id"),
            "textbook_ref": q.get("textbook_ref"),
        }

    def self_grade(self, payload: dict[str, Any]) -> dict[str, Any]:
        attempt_id = payload.get("attempt_id")
        checked = payload.get("checked_indices", [])
        if not isinstance(attempt_id, int) or not isinstance(checked, list):
            raise ValueError("无效的自评参数。")
        with self._lock, self._connect() as conn:
            row = conn.execute("SELECT * FROM attempts WHERE id = ?", (attempt_id,)).fetchone()
            if not row:
                raise ValueError(f"未找到作答记录 #{attempt_id}")
            q = self.question_map.get(row["question_id"])
            if not q:
                raise ValueError("题目不存在")
            rubric = q.get("rubric", [])
            valid_checked = sorted({int(i) for i in checked if isinstance(i, int) and 0 <= i < len(rubric)})
            is_correct = 1 if len(valid_checked) == len(rubric) and len(rubric) > 0 else 0
            now_iso = utc_now_iso()
            conn.execute(
                "UPDATE attempts SET is_correct = ?, score = ?, max_score = ?, checked_indices_json = ? WHERE id = ?",
                (is_correct, float(len(valid_checked)), float(max(1, len(rubric))), json.dumps(valid_checked), attempt_id),
            )
            self._update_wrong_queue(conn, q["id"], q["chapter_id"], bool(is_correct), now_iso)
            conn.commit()
        return {"ok": True, "attempt_id": attempt_id, "question_id": q["id"], "is_correct": bool(is_correct), "score": float(len(valid_checked)), "max_score": float(max(1, len(rubric)))}

    @staticmethod
    def _update_wrong_queue(conn: sqlite3.Connection, qid: str, chapter_id: str, is_correct: bool, now_iso: str) -> None:
        existing = conn.execute("SELECT * FROM wrong_queue WHERE question_id = ?", (qid,)).fetchone()
        if not is_correct:
            if existing:
                conn.execute("UPDATE wrong_queue SET status='pending', wrong_count=wrong_count+1, last_wrong_at=?, resolved_at=NULL WHERE question_id=?", (now_iso, qid))
            else:
                conn.execute("INSERT INTO wrong_queue (question_id, chapter_id, status, wrong_count, last_wrong_at) VALUES (?, ?, 'pending', 1, ?)", (qid, chapter_id, now_iso))
        elif existing and existing["status"] == "pending":
            conn.execute("UPDATE wrong_queue SET status='resolved', resolved_at=? WHERE question_id=?", (now_iso, qid))

    def list_wrong_queue(self, include_resolved: bool = False) -> list[dict[str, Any]]:
        with self._lock, self._connect() as conn:
            sql = "SELECT * FROM wrong_queue" + ("" if include_resolved else " WHERE status = 'pending'") + " ORDER BY last_wrong_at DESC"
            rows = [dict(r) for r in conn.execute(sql).fetchall()]
        out = []
        for r in rows:
            q = self.question_map.get(r["question_id"])
            if q:
                out.append({**r, "chapter_label": q.get("chapter_label", ""), "topic": q.get("topic", ""), "kind": q.get("kind", "408_concept"), "type": q["type"], "prompt": q["prompt"], "code_ref": q.get("code_ref"), "viz_id": q.get("viz_id")})
        return out

    def build_exam_paper(self, kind: str = "blind") -> dict[str, Any]:
        if kind == "blind":
            qs = [q for q in self.questions if q.get("is_blind")]
            title, duration_min = "408 × 工程诊断 独立盲测闭卷卷", 40
            note = "全部题目来自严格隔离的盲测池，永不混入常规刷题，关闭一切提示，真实检验迁移掌握度。"
        else:
            qs = []
            for ch in self.chapters:
                ch_qs = [q for q in self.questions if not q.get("is_blind") and q["chapter_id"] == ch["id"]]
                qs.extend(ch_qs[:2])
            title, duration_min = "408 八章综合 × 项目架构诊断模考卷", 45
            note = "横跨 408 全 8 章（每章精选 2 题），闭卷限时检验综合反应与复杂度诊断。"
        return {"paper_id": f"{kind}-{int(time.time())}", "kind": kind, "title": title, "duration_min": duration_min, "note": note, "questions": [self.sanitize_question(q, is_blind_mode=True) for q in qs]}

    def grade_exam_paper(self, payload: dict[str, Any]) -> dict[str, Any]:
        kind = str(payload.get("kind") or "blind")
        answers = payload.get("answers") or {}
        now_iso, day_key = utc_now_iso(), local_day_str()
        details, short_items = [], []
        c_total = c_ok = 0
        with self._lock, self._connect() as conn:
            for qid, val in answers.items():
                q = self.question_map.get(qid)
                if not q:
                    continue
                is_blind = 1 if q.get("is_blind") else 0
                if q["type"] == "choice":
                    c_total += 1
                    idx = val if isinstance(val, int) else -1
                    ok = idx == int(q["answer_index"])
                    if ok:
                        c_ok += 1
                    conn.execute("INSERT INTO attempts (question_id, chapter_id, mode, is_blind, user_answer, is_correct, score, max_score, day_key, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, 1.0, ?, ?)", (qid, q["chapter_id"], f"exam_{kind}", is_blind, str(idx), 1 if ok else 0, 1.0 if ok else 0.0, day_key, now_iso))
                    self._update_wrong_queue(conn, qid, q["chapter_id"], ok, now_iso)
                    details.append({"question_id": qid, "type": "choice", "chapter_label": q.get("chapter_label", ""), "prompt": q["prompt"], "options": q.get("options", []), "user_index": idx, "correct_index": int(q["answer_index"]), "is_correct": ok, "explanation": q.get("explanation", ""), "code_bridge": q.get("code_bridge", ""), "code_ref": q.get("code_ref")})
                else:
                    rubric = q.get("rubric", [])
                    cur = conn.execute("INSERT INTO attempts (question_id, chapter_id, mode, is_blind, user_answer, is_correct, score, max_score, day_key, created_at) VALUES (?, ?, ?, ?, ?, 0, 0, ?, ?, ?)", (qid, q["chapter_id"], f"exam_{kind}", is_blind, str(val or ""), float(max(1, len(rubric))), day_key, now_iso))
                    short_items.append({"attempt_id": cur.lastrowid, "question_id": qid, "type": "short", "chapter_label": q.get("chapter_label", ""), "prompt": q["prompt"], "user_text": str(val or ""), "reference_answer": q.get("reference_answer", ""), "rubric": rubric, "explanation": q.get("explanation", "")})
            conn.commit()
        return {"choice_total": c_total, "choice_correct": c_ok, "choice_acc": round(100.0 * c_ok / c_total, 1) if c_total else None, "choice_details": details, "short_items": short_items}

    # -------------------- Notes & Roadmap --------------------

    def list_notes(self) -> dict[str, dict[str, Any]]:
        with self._lock, self._connect() as conn:
            return {r["chapter_id"]: dict(r) for r in conn.execute("SELECT * FROM distillation_notes").fetchall()}

    def save_note(self, chapter_id: str, payload: dict[str, Any]) -> dict[str, Any]:
        if chapter_id not in self.chapter_map:
            raise ValueError(f"无效章节：{chapter_id}")
        now_iso = utc_now_iso()
        fields = {k: str(payload.get(k) or "") for k in ("one_liner", "logic_vs_storage", "core_ops_complexity", "pitfalls", "dio_mapping", "next_question", "user_raw_scratch")}
        with self._lock, self._connect() as conn:
            conn.execute(
                """
                INSERT INTO distillation_notes (chapter_id, one_liner, logic_vs_storage, core_ops_complexity, pitfalls, dio_mapping, next_question, user_raw_scratch, updated_at)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
                ON CONFLICT(chapter_id) DO UPDATE SET
                    one_liner=excluded.one_liner, logic_vs_storage=excluded.logic_vs_storage, core_ops_complexity=excluded.core_ops_complexity,
                    pitfalls=excluded.pitfalls, dio_mapping=excluded.dio_mapping, next_question=excluded.next_question,
                    user_raw_scratch=excluded.user_raw_scratch, updated_at=excluded.updated_at
                """,
                (chapter_id, fields["one_liner"], fields["logic_vs_storage"], fields["core_ops_complexity"], fields["pitfalls"], fields["dio_mapping"], fields["next_question"], fields["user_raw_scratch"], now_iso),
            )
            conn.commit()
        return {"ok": True, "chapter_id": chapter_id, "updated_at": now_iso, **fields}

    def export_notes_markdown(self) -> str:
        notes = self.list_notes()
        ov = self.get_overview()
        lines = [
            "# Code408 Studio · 我的 408 数据结构 × 项目实战 6 条式蒸馏笔记",
            "",
            f"- 导出时间：{utc_now_iso()}",
            f"- 累计去重已练：{ov['summary']['practiced_unique']} / {ov['summary']['normal_total']} 题 ｜ 待复习错题：{ov['summary']['pending_wrong']} 题",
            "",
            "---",
            "",
        ]
        for ch in self.chapters:
            n = notes.get(ch["id"])
            lines.append(f"## {ch['short_title']} · {ch['title']}（王道 {ch.get('wangdao_pages', '')} / 严书 {ch.get('yan_pages', '')}）")
            lines.append("")
            if not n:
                lines.append("_尚未填写本章笔记。_\n")
                continue
            for title, key in [
                ("1. 一句话人话定义", "one_liner"),
                ("2. 逻辑结构 vs 存储结构", "logic_vs_storage"),
                ("3. 核心操作与时空复杂度", "core_ops_complexity"),
                ("4. 易错坑点", "pitfalls"),
                ("5. 项目源码落点与取舍", "dio_mapping"),
                ("6. 下次做题/写码先问自己的问题", "next_question"),
            ]:
                lines.append(f"- **{title}**：{(n.get(key) or '').strip() or '（待补充）'}")
            if (n.get("user_raw_scratch") or "").strip():
                lines.append("\n> **个人手算与疑问原稿**：")
                for sl in n["user_raw_scratch"].strip().splitlines():
                    lines.append(f"> {sl}")
            lines.append("")
        return "\n".join(lines)

    def toggle_roadmap(self, item_id: str, done: bool) -> dict[str, Any]:
        now_iso = utc_now_iso()
        with self._lock, self._connect() as conn:
            conn.execute("INSERT INTO roadmap_checks (item_id, done, updated_at) VALUES (?, ?, ?) ON CONFLICT(item_id) DO UPDATE SET done=excluded.done, updated_at=excluded.updated_at", (item_id, 1 if done else 0, now_iso))
            conn.commit()
        return {"ok": True, "item_id": item_id, "done": done, "updated_at": now_iso}

    # -------------------- Multi-Project Live Code Browser --------------------

    def _safe_resolve_repo_file(self, rel_path: str) -> Path:
        clean = rel_path.replace("\\", "/").lstrip("/")
        if not clean or ".." in Path(clean).parts:
            raise PermissionError("禁止访问仓库外部路径。")
        if BLOCKED_FILE_PATTERNS.search(clean):
            raise PermissionError("禁止读取敏感配置或二进制数据库文件。")
        full = (self.dio_repo / clean).resolve()
        try:
            full.relative_to(self.dio_repo)
        except ValueError as exc:
            raise PermissionError("路径越界，已拦截。") from exc
        if any(part in BLOCKED_DIR_NAMES for part in full.relative_to(self.dio_repo).parts[:-1]):
            raise PermissionError("目录不在允许浏览范围内。")
        if not full.exists() or not full.is_file():
            raise FileNotFoundError(f"仓库文件不存在：{clean}")
        if full.suffix.lower() not in ALLOWED_CODE_EXTS:
            raise PermissionError("仅支持浏览文本源码文件。")
        return full

    def _load_bundled_dio_files(self) -> dict[str, str]:
        if hasattr(self, "_bundled_dio_cache"):
            return self._bundled_dio_cache  # type: ignore[attr-defined]
        cache: dict[str, str] = {}
        bundle_path = FRONTEND_DIST / "static_bundle.json"
        if bundle_path.is_file():
            try:
                raw = json.loads(bundle_path.read_text(encoding="utf-8"))
                dio_map = raw.get("dio_files") or {}
                if isinstance(dio_map, dict):
                    for k, v in dio_map.items():
                        if isinstance(v, str):
                            cache[str(k)] = v
                        elif isinstance(v, dict) and isinstance(v.get("content"), str):
                            cache[str(k)] = v["content"]
            except Exception:
                pass
        self._bundled_dio_cache = cache  # type: ignore[attr-defined]
        return cache

    def list_code_tree(self, project_id: str = "dio-lab") -> dict[str, Any]:
        if project_id != "dio-lab":
            proj = self.get_project_detail(project_id)
            ann_by_file: dict[str, list[dict[str, Any]]] = collections.defaultdict(list)
            for a in proj.get("anchors", []):
                ann_by_file[a["file"]].append(a)
            with self._lock, self._connect() as conn:
                rows = conn.execute("SELECT rel_path, line_count FROM project_files WHERE project_id = ? ORDER BY rel_path ASC", (project_id,)).fetchall()
            curated = []
            extra = []
            for r in rows:
                anns = ann_by_file.get(r["rel_path"], [])
                item = {
                    "path": r["rel_path"],
                    "desc": f"检测到 {len(anns)} 个 408 交互点" if anns else "项目源码文件",
                    "exists": True,
                    "lines": r["line_count"],
                    "annotation_count": len(anns),
                    "chapters": sorted({a["chapter_id"] for a in anns}),
                }
                if anns:
                    curated.append(item)
                else:
                    extra.append(item)
            curated.sort(key=lambda x: (-x["annotation_count"], x["path"]))
            return {"project_id": project_id, "repo_path": proj["source_label"], "connected": True, "curated": curated, "extra": extra}

        bundled = self._load_bundled_dio_files()
        curated = []
        for rel, desc in CURATED_DIO_FILES:
            p = self.dio_repo / rel
            ann = self.file_annotations.get(rel, [])
            if p.exists():
                line_cnt = len(p.read_text(encoding="utf-8", errors="replace").splitlines())
                exists = True
            elif rel in bundled:
                line_cnt = len(bundled[rel].splitlines())
                exists = True
            else:
                line_cnt = 0
                exists = False
            curated.append({
                "path": rel,
                "desc": desc,
                "exists": exists,
                "lines": line_cnt,
                "annotation_count": len(ann),
                "chapters": sorted({a["chapter_id"] for a in ann}),
            })
        extra_files = []
        if self.dio_repo.exists():
            for sub in ("backend/app", "backend/tests", "scripts", "docs"):
                sub_dir = self.dio_repo / sub
                if not sub_dir.exists():
                    continue
                for f in sorted(sub_dir.glob("*")):
                    if f.is_file() and f.suffix.lower() in ALLOWED_CODE_EXTS and not BLOCKED_FILE_PATTERNS.search(f.name):
                        rel = f.relative_to(self.dio_repo).as_posix()
                        if not any(c["path"] == rel for c in curated):
                            extra_files.append({
                                "path": rel,
                                "desc": "项目工程源码 / 文档",
                                "exists": True,
                                "lines": len(f.read_text(encoding="utf-8", errors="replace").splitlines()),
                                "annotation_count": len(self.file_annotations.get(rel, [])),
                                "chapters": sorted({a["chapter_id"] for a in self.file_annotations.get(rel, [])}),
                            })
        return {"project_id": "dio-lab", "repo_path": str(self.dio_repo) if self.dio_repo.exists() else "内置离线快照 (D.I.O Lab v1.2.3)", "connected": self.dio_repo.exists() or bool(bundled), "curated": curated, "extra": extra_files}

    def read_code_file(self, rel_path: str, start: int = 1, end: int = 0, project_id: str = "dio-lab") -> dict[str, Any]:
        if project_id != "dio-lab":
            proj = self.get_project_detail(project_id)
            clean = rel_path.replace("\\", "/").lstrip("/")
            with self._lock, self._connect() as conn:
                r = conn.execute("SELECT content FROM project_files WHERE project_id = ? AND rel_path = ?", (project_id, clean)).fetchone()
            if not r:
                raise FileNotFoundError(f"项目中未找到文件：{clean}")
            raw_lines = r["content"].splitlines()
            total_lines = len(raw_lines)
            s = max(1, start)
            e = total_lines if end <= 0 else min(total_lines, max(s, end))
            anns = [a for a in proj.get("anchors", []) if a["file"] == clean]
            return {
                "project_id": project_id,
                "path": clean,
                "language": Path(clean).suffix.lstrip(".") or "txt",
                "total_lines": total_lines,
                "start": s,
                "end": e,
                "mtime": proj["created_at"],
                "lines": [{"num": idx, "text": raw_lines[idx - 1]} for idx in range(s, e + 1)],
                "annotations": anns,
            }

        try:
            full = self._safe_resolve_repo_file(rel_path)
            clean_rel = full.relative_to(self.dio_repo).as_posix()
            raw_lines = full.read_text(encoding="utf-8", errors="replace").splitlines()
            mtime = datetime.datetime.fromtimestamp(full.stat().st_mtime).strftime("%Y-%m-%d %H:%M:%S")
        except FileNotFoundError:
            clean_rel = rel_path.replace("\\", "/").lstrip("/")
            if not clean_rel or ".." in Path(clean_rel).parts or BLOCKED_FILE_PATTERNS.search(clean_rel):
                raise PermissionError("路径或文件类型被安全策略拦截。")
            bundled = self._load_bundled_dio_files()
            if clean_rel not in bundled:
                raise
            raw_lines = bundled[clean_rel].splitlines()
            mtime = "bundled-v1.2.3"
        total_lines = len(raw_lines)
        s = max(1, start)
        e = total_lines if end <= 0 else min(total_lines, max(s, end))
        return {
            "project_id": "dio-lab",
            "path": clean_rel,
            "language": Path(clean_rel).suffix.lstrip(".") or "txt",
            "total_lines": total_lines,
            "start": s,
            "end": e,
            "mtime": mtime,
            "lines": [{"num": idx, "text": raw_lines[idx - 1]} for idx in range(s, e + 1)],
            "annotations": self.file_annotations.get(clean_rel, []),
        }

    # -------------------- Live SQLite EXPLAIN & Benchmarks --------------------

    def _open_dio_db_readonly(self) -> sqlite3.Connection:
        db_file = (self.dio_repo / "backend" / "data" / "dio_v12.db").resolve()
        if not db_file.exists():
            raise FileNotFoundError(f"未找到本地 D.I.O 数据库：{db_file}")
        conn = sqlite3.connect(f"file:{db_file.as_posix()}?mode=ro", uri=True, timeout=5)
        conn.row_factory = sqlite3.Row
        return conn

    def get_lab_presets(self) -> dict[str, Any]:
        dio_db_file = self.dio_repo / "backend" / "data" / "dio_v12.db"
        db_meta: dict[str, Any] = {"connected": dio_db_file.exists(), "catalog_rows": 0, "indexes": []}
        if dio_db_file.exists():
            try:
                conn = self._open_dio_db_readonly()
                try:
                    db_meta["catalog_rows"] = conn.execute("SELECT COUNT(*) FROM catalog_items").fetchone()[0]
                    db_meta["indexes"] = [
                        {"name": r["name"], "sql": r["sql"]}
                        for r in conn.execute("SELECT name, sql FROM sqlite_master WHERE type='index' AND tbl_name='catalog_items' AND sql IS NOT NULL").fetchall()
                    ]
                finally:
                    conn.close()
            except Exception as exc:
                db_meta["error"] = str(exc)
        return {"db_meta": db_meta, "sql_presets": SQL_EXPLAIN_PRESETS}

    def run_explain_sql(self, payload: dict[str, Any]) -> dict[str, Any]:
        preset_id = str(payload.get("preset_id") or "").strip()
        custom_sql = str(payload.get("sql") or "").strip()
        preset = next((p for p in SQL_EXPLAIN_PRESETS if p["id"] == preset_id), None)
        sql = preset["sql"] if preset else custom_sql
        if not sql:
            raise ValueError("请提供预设 ID 或合法的 SELECT 查询语句。")
        cleaned = sql.strip().rstrip(";")
        if ";" in cleaned or not re.match(r"^\s*SELECT\b", cleaned, re.IGNORECASE):
            raise ValueError("实验台仅允许单条只读 SELECT 语句。")
        if re.search(r"\b(INSERT|UPDATE|DELETE|DROP|ALTER|CREATE|ATTACH|DETACH|PRAGMA|VACUUM|REPLACE)\b", cleaned, re.IGNORECASE):
            raise ValueError("检测到非只读关键字，已拦截。")

        conn = self._open_dio_db_readonly()
        try:
            plan_rows = [{"id": r[0], "parent": r[1], "notused": r[2], "detail": r[3]} for r in conn.execute(f"EXPLAIN QUERY PLAN {cleaned}").fetchall()]
            t0 = time.perf_counter()
            rows = conn.execute(cleaned).fetchall()
            elapsed_us = round((time.perf_counter() - t0) * 1_000_000, 1)
            sample = [dict(r) for r in rows[:6]]
        finally:
            conn.close()

        details_joined = " | ".join(p["detail"] for p in plan_rows)
        uses_index = "USING INDEX" in details_joined or "USING COVERING INDEX" in details_joined
        full_scan = "SCAN catalog_items" in details_joined and not uses_index
        uses_temp_sort = "TEMP B-TREE" in details_joined
        verdict = (
            "命中 B+ 树索引且免临时排序（最优 O(log_m N)）"
            if uses_index and not uses_temp_sort
            else "命中索引但触发临时 B-Tree 排序（需额外 O(N log N)）"
            if uses_index and uses_temp_sort
            else "触发全表顺序扫描 SCAN（O(N)）"
            if full_scan
            else "混合执行计划"
        )
        self._record_lab_run("explain_sql", preset_id or "custom", {"verdict": verdict, "elapsed_us": elapsed_us})
        return {"sql": cleaned, "preset": preset, "plan": plan_rows, "uses_index": uses_index, "full_scan": full_scan, "uses_temp_sort": uses_temp_sort, "verdict": verdict, "row_count": len(rows), "elapsed_us": elapsed_us, "sample_rows": sample}

    def run_benchmark(self, payload: dict[str, Any]) -> dict[str, Any]:
        exp_id = str(payload.get("exp_id") or "").strip()
        n_req = int(payload.get("n") or 0)

        if exp_id == "deque_vs_list":
            n = max(1000, min(40000, n_req or 15000))
            lst = list(range(n))
            t0 = time.perf_counter()
            while lst:
                lst.pop(0)
            ms_list = round((time.perf_counter() - t0) * 1000, 3)
            dq = collections.deque(range(n))
            t1 = time.perf_counter()
            while dq:
                dq.popleft()
            ms_deque = round((time.perf_counter() - t1) * 1000, 3)
            speedup = round(ms_list / max(ms_deque, 0.001), 1)
            res = {"exp_id": exp_id, "title": "第 3 章实测：list.pop(0) O(N²) vs deque.popleft() O(N)", "dio_ref": "backend/app/middleware_security.py L148-L172", "n": n, "metrics": [{"name": "顺序表 list.pop(0)", "complexity": "O(N²)", "ms": ms_list}, {"name": "双端队列 deque.popleft()", "complexity": "O(N) 均摊 O(1)", "ms": ms_deque}], "speedup": speedup, "takeaway": f"连续弹出 {n:,} 次队头元素，deque 比顺序表快 {speedup}×。"}
        elif exp_id == "hash_vs_linear":
            n = max(500, min(15000, n_req or 4000))
            keys = [f"blog:article-{i:05d}" for i in range(n)]
            probes = [f"blog:article-{i:05d}" for i in range(0, n, 2)] + [f"blog:missing-{i}" for i in range(n // 2)]
            t0 = time.perf_counter()
            hits_l = sum(1 for k in probes if k in keys)
            ms_l = round((time.perf_counter() - t0) * 1000, 3)
            ks = set(keys)
            t1 = time.perf_counter()
            hits_s = sum(1 for k in probes if k in ks)
            ms_s = round((time.perf_counter() - t1) * 1000, 3)
            speedup = round(ms_l / max(ms_s, 0.001), 1)
            res = {"exp_id": exp_id, "title": "第 7 章实测：list 线性查重 O(N·M) vs set 散列查重 O(M)", "dio_ref": "backend/app/catalog.py L662-L685", "n": n, "metrics": [{"name": "顺序查找 k in list", "complexity": "O(N·M)", "ms": ms_l}, {"name": "散列表 k in set", "complexity": "平均 O(1)", "ms": ms_s}], "speedup": speedup, "verified_hits": hits_l == hits_s, "takeaway": f"散列表在 {n:,} 条规模下查重加速 {speedup}×。"}
        elif exp_id == "heap_vs_sort":
            n = max(5000, min(150000, n_req or 60000))
            rng = random.Random(408)
            items = [(f"target_{i}", rng.randint(1, 500000)) for i in range(n)]
            t0 = time.perf_counter()
            sorted(items, key=lambda x: (-x[1], x[0]))[:8]
            ms_sort = round((time.perf_counter() - t0) * 1000, 3)
            t1 = time.perf_counter()
            top_heap = heapq.nlargest(8, items, key=lambda x: x[1])
            ms_heap = round((time.perf_counter() - t1) * 1000, 3)
            speedup = round(ms_sort / max(ms_heap, 0.001), 1)
            res = {"exp_id": exp_id, "title": "第 8 章实测：全量排序 O(N log N) vs 小顶堆 Top-8 O(N log 8)", "dio_ref": "backend/app/services.py L656-L659", "n": n, "metrics": [{"name": "全量 sorted()[:8]", "complexity": "O(N log N)", "ms": ms_sort}, {"name": "小顶堆 heapq.nlargest(8)", "complexity": "O(N log 8) 空间 O(8)", "ms": ms_heap}], "speedup": speedup, "top3_preview": top_heap[:3], "takeaway": f"{n:,} 遥测目标求热门前 8 名，小顶堆快 {speedup}× 且额外内存恒定 8 格。"}
        elif exp_id == "inverted_vs_scan":
            query = str(payload.get("query") or "多巴胺").strip() or "多巴胺"
            rounds = max(10, min(200, n_req or 60))
            conn = self._open_dio_db_readonly()
            try:
                rows = conn.execute("SELECT id, key, title, summary, body_html FROM catalog_items WHERE status='published'").fetchall()
            finally:
                conn.close()
            docs = [{"id": r["id"], "title": r["title"], "plain": f"{r['title']} {r['summary'] or ''} {strip_html_fast(r['body_html'] or '')}".lower()} for r in rows]
            total_chars = sum(len(d["plain"]) for d in docs)
            q_low = query.lower()
            tb = time.perf_counter()
            inv: dict[str, set[int]] = collections.defaultdict(set)
            for idx, d in enumerate(docs):
                txt = d["plain"]
                for i in range(max(0, len(txt) - 1)):
                    bg = txt[i : i + 2]
                    if not bg.isspace():
                        inv[bg].add(idx)
            ms_build = round((time.perf_counter() - tb) * 1000, 2)
            t0 = time.perf_counter()
            scan_hits: list[int] = []
            for _ in range(rounds):
                scan_hits = [idx for idx, d in enumerate(docs) if q_low in d["plain"]]
            ms_scan = round((time.perf_counter() - t0) * 1000, 3)
            t1 = time.perf_counter()
            inv_hits: list[int] = []
            for _ in range(rounds):
                if len(q_low) >= 2:
                    grams = [q_low[i : i + 2] for i in range(len(q_low) - 1)]
                    cand = set(inv.get(grams[0], set()))
                    for g in grams[1:]:
                        cand &= inv.get(g, set())
                    inv_hits = [idx for idx in cand if q_low in docs[idx]["plain"]]
                else:
                    inv_hits = [idx for idx, d in enumerate(docs) if q_low in d["plain"]]
            ms_inv = round((time.perf_counter() - t1) * 1000, 3)
            speedup = round(ms_scan / max(ms_inv, 0.001), 1)
            res = {"exp_id": exp_id, "title": f"真实 D.I.O 59 条资源（{total_chars:,} 字）：全文扫描 vs 倒排词索引", "dio_ref": "backend/app/catalog.py L812-L987", "n": rounds, "query": query, "total_chars": total_chars, "index_build_ms": ms_build, "matched_count": len(inv_hits), "matched_titles": [docs[i]["title"] for i in sorted(inv_hits)[:5]], "verified_equal": sorted(scan_hits) == sorted(inv_hits), "metrics": [{"name": f"全文线性扫描 × {rounds} 次", "complexity": "O(N·L)", "ms": ms_scan}, {"name": f"倒排词索引 × {rounds} 次", "complexity": "O(候选集)", "ms": ms_inv}], "speedup": speedup, "takeaway": f"检索「{query}」命中 {len(inv_hits)} 篇，倒排索引实测加速 {speedup}×！"}
        else:
            raise ValueError(f"未知实验类型：{exp_id}")

        self._record_lab_run("benchmark", exp_id, {"speedup": res["speedup"], "n": res["n"]})
        return res

    def _record_lab_run(self, kind: str, key: str, summary: dict[str, Any]) -> None:
        with self._lock, self._connect() as conn:
            conn.execute("INSERT INTO lab_runs (lab_kind, lab_key, summary_json, created_at) VALUES (?, ?, ?, ?)", (kind, key, json.dumps(summary, ensure_ascii=False), utc_now_iso()))
            conn.commit()

    # -------------------- v4.0: FSRS-4.5 Spaced Repetition --------------------

    def get_fsrs_due(self, chapter_id: str = "all") -> dict[str, Any]:
        now = fsrs_engine.utc_now()
        now_iso = fsrs_engine.iso_str(now)
        with self._lock, self._connect() as conn:
            rows = [dict(r) for r in conn.execute("SELECT * FROM fsrs_cards ORDER BY due_at ASC").fetchall()]

        card_map = {r["question_id"]: r for r in rows}
        due_cards = [
            r for r in rows
            if (chapter_id in ("", "all") or r["chapter_id"] == chapter_id)
            and r["question_id"] in self.question_map
            and (r["due_at"] <= now_iso)
        ]

        # If no existing card is due yet, suggest the first unscheduled non-blind practice question
        next_q = None
        next_card = None
        if due_cards:
            next_card = due_cards[0]
            next_q = self.sanitize_question(self.question_map[next_card["question_id"]], is_blind_mode=False)
        else:
            for q in self.questions:
                if q.get("is_blind"):
                    continue
                if chapter_id not in ("", "all") and q["chapter_id"] != chapter_id:
                    continue
                if q["id"] not in card_map:
                    next_q = self.sanitize_question(q, is_blind_mode=False)
                    next_card = fsrs_engine.default_card_state(q["id"], q["chapter_id"])
                    break

        previews = (
            fsrs_engine.preview_intervals(next_card, question_id=next_q["id"], chapter_id=next_q["chapter_id"], now=now)
            if next_q
            else {}
        )
        avg_stab = round(sum(float(r["stability"]) for r in rows) / len(rows), 2) if rows else 0.0
        return {
            "due_now": len(due_cards),
            "scheduled_total": len(rows),
            "avg_stability_days": avg_stab,
            "question": next_q,
            "card": next_card,
            "interval_preview": previews,
        }

    def review_fsrs(self, question_id: str, rating: int) -> dict[str, Any]:
        q = self.question_map.get(question_id)
        if not q:
            raise ValueError(f"未找到题目：{question_id}")
        with self._lock, self._connect() as conn:
            row = conn.execute("SELECT * FROM fsrs_cards WHERE question_id = ?", (question_id,)).fetchone()
            cur = dict(row) if row else None
            updated = fsrs_engine.review_card(cur, rating, question_id=question_id, chapter_id=q["chapter_id"])
            conn.execute(
                """
                INSERT INTO fsrs_cards (
                    question_id, chapter_id, state, stability, difficulty,
                    reps, lapses, scheduled_days, last_review_at, due_at
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                ON CONFLICT(question_id) DO UPDATE SET
                    state=excluded.state,
                    stability=excluded.stability,
                    difficulty=excluded.difficulty,
                    reps=excluded.reps,
                    lapses=excluded.lapses,
                    scheduled_days=excluded.scheduled_days,
                    last_review_at=excluded.last_review_at,
                    due_at=excluded.due_at
                """,
                (
                    updated["question_id"], updated["chapter_id"], updated["state"],
                    updated["stability"], updated["difficulty"], updated["reps"],
                    updated["lapses"], updated["scheduled_days"], updated["last_review_at"],
                    updated["due_at"],
                ),
            )
            conn.commit()
        updated["next_label"] = fsrs_engine.format_interval_label(int(updated["scheduled_days"]))
        return updated

    # -------------------- v4.0: Built-In 408 OJ Sandbox --------------------

    def list_oj_problems(self) -> list[dict[str, Any]]:
        probs = oj_runner.list_problems()
        with self._lock, self._connect() as conn:
            rows = conn.execute(
                "SELECT problem_id, verdict, passed, total, elapsed_ms, created_at FROM oj_submissions ORDER BY id DESC"
            ).fetchall()
        latest: dict[str, dict[str, Any]] = {}
        solved: set[str] = set()
        for r in rows:
            pid = r["problem_id"]
            if r["verdict"] == "AC":
                solved.add(pid)
            if pid not in latest:
                latest[pid] = dict(r)
        for p in probs:
            p["solved"] = p["id"] in solved
            p["last_submission"] = latest.get(p["id"])
        return probs

    def run_oj_submission(self, problem_id: str, code: str) -> dict[str, Any]:
        res = oj_runner.judge_python_submission(problem_id, code)
        with self._lock, self._connect() as conn:
            conn.execute(
                "INSERT INTO oj_submissions (problem_id, code, verdict, passed, total, elapsed_ms, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)",
                (problem_id, code, res["verdict"], int(res.get("passed", 0)), int(res.get("total", 0)), float(res.get("elapsed_ms", 0.0)), utc_now_iso()),
            )
            conn.commit()
        return res

    # -------------------- v4.0: Multi-Session Persistent AI History --------------------

    def list_ai_sessions(self) -> list[dict[str, Any]]:
        with self._lock, self._connect() as conn:
            rows = conn.execute(
                """
                SELECT s.*, (SELECT COUNT(*) FROM ai_messages m WHERE m.session_id = s.id) AS msg_count
                FROM ai_sessions s
                ORDER BY s.updated_at DESC
                LIMIT 60
                """
            ).fetchall()
        return [dict(r) for r in rows]

    def get_ai_session(self, session_id: str) -> dict[str, Any]:
        with self._lock, self._connect() as conn:
            s = conn.execute("SELECT * FROM ai_sessions WHERE id = ?", (session_id,)).fetchone()
            if not s:
                raise FileNotFoundError(f"未找到 AI 会话：{session_id}")
            msgs = conn.execute("SELECT * FROM ai_messages WHERE session_id = ? ORDER BY id ASC", (session_id,)).fetchall()
        out_msgs = []
        for m in msgs:
            meta = {}
            try:
                meta = json.loads(m["meta_json"] or "{}")
            except Exception:
                pass
            out_msgs.append({
                "id": m["id"],
                "role": m["role"],
                "text": m["text"],
                "reasoning": m["reasoning"] or "",
                "meta": meta or None,
                "created_at": m["created_at"],
            })
        return {**dict(s), "messages": out_msgs}

    def upsert_ai_session(self, payload: dict[str, Any]) -> dict[str, Any]:
        sid = str(payload.get("id") or "").strip() or f"sess-{uuid.uuid4().hex[:10]}"
        title = str(payload.get("title") or "新对话").strip()[:80] or "新对话"
        project_id = str(payload.get("project_id") or "dio-lab").strip()
        chapter_id = str(payload.get("chapter_id") or "ch7").strip()
        interaction_id = str(payload.get("interaction_id") or "").strip()
        now_iso = utc_now_iso()
        with self._lock, self._connect() as conn:
            conn.execute(
                """
                INSERT INTO ai_sessions (id, title, project_id, chapter_id, interaction_id, created_at, updated_at)
                VALUES (?, ?, ?, ?, ?, ?, ?)
                ON CONFLICT(id) DO UPDATE SET
                    title=excluded.title,
                    project_id=excluded.project_id,
                    chapter_id=excluded.chapter_id,
                    interaction_id=CASE WHEN excluded.interaction_id != '' THEN excluded.interaction_id ELSE ai_sessions.interaction_id END,
                    updated_at=excluded.updated_at
                """,
                (sid, title, project_id, chapter_id, interaction_id, now_iso, now_iso),
            )
            conn.commit()
        return self.get_ai_session(sid)

    def append_ai_message(self, session_id: str, role: str, text: str, reasoning: str = "", meta: dict[str, Any] | None = None, interaction_id: str = "") -> None:
        if not session_id:
            return
        now_iso = utc_now_iso()
        with self._lock, self._connect() as conn:
            exists = conn.execute("SELECT 1 FROM ai_sessions WHERE id = ?", (session_id,)).fetchone()
            if not exists:
                conn.execute(
                    "INSERT INTO ai_sessions (id, title, project_id, chapter_id, interaction_id, created_at, updated_at) VALUES (?, ?, 'dio-lab', 'ch7', ?, ?, ?)",
                    (session_id, text[:26] or "新对话", interaction_id, now_iso, now_iso),
                )
            conn.execute(
                "INSERT INTO ai_messages (session_id, role, text, reasoning, meta_json, created_at) VALUES (?, ?, ?, ?, ?, ?)",
                (session_id, role, text, reasoning or "", json.dumps(meta or {}, ensure_ascii=False), now_iso),
            )
            if interaction_id:
                conn.execute("UPDATE ai_sessions SET interaction_id = ?, updated_at = ? WHERE id = ?", (interaction_id, now_iso, session_id))
            else:
                conn.execute("UPDATE ai_sessions SET updated_at = ? WHERE id = ?", (now_iso, session_id))
            conn.commit()

    def delete_ai_session(self, session_id: str) -> dict[str, Any]:
        with self._lock, self._connect() as conn:
            conn.execute("DELETE FROM ai_messages WHERE session_id = ?", (session_id,))
            conn.execute("DELETE FROM ai_sessions WHERE id = ?", (session_id,))
            conn.commit()
        return {"ok": True, "deleted": session_id}

    # -------------------- v4.0: Full Cross-Mode Learning Backup & Merge --------------------

    def export_full_backup(self) -> dict[str, Any]:
        with self._lock, self._connect() as conn:
            def _dump(table: str) -> list[dict[str, Any]]:
                return [dict(r) for r in conn.execute(f"SELECT * FROM {table}").fetchall()]

            return {
                "schema": "code408-studio-backup-v4",
                "app_version": APP_VERSION,
                "exported_at": utc_now_iso(),
                "attempts": _dump("attempts"),
                "wrong_queue": _dump("wrong_queue"),
                "fsrs_cards": _dump("fsrs_cards"),
                "notes": _dump("distillation_notes"),
                "roadmap_checks": _dump("roadmap_checks"),
                "custom_questions": _dump("custom_questions"),
                "ai_sessions": _dump("ai_sessions"),
                "ai_messages": _dump("ai_messages"),
                "oj_submissions": _dump("oj_submissions"),
            }

    def import_full_backup(self, payload: dict[str, Any]) -> dict[str, Any]:
        if not isinstance(payload, dict) or not str(payload.get("schema", "")).startswith("code408-studio-backup"):
            raise ValueError("无效的 Code408 Studio 备份文件格式。")
        counts: dict[str, int] = {}
        with self._lock, self._connect() as conn:
            # Merge notes
            n_notes = 0
            for r in payload.get("notes") or []:
                if not r.get("chapter_id"):
                    continue
                conn.execute(
                    """
                    INSERT INTO distillation_notes (chapter_id, one_liner, logic_vs_storage, core_ops_complexity, pitfalls, dio_mapping, next_question, user_raw_scratch, updated_at)
                    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
                    ON CONFLICT(chapter_id) DO UPDATE SET
                        one_liner=excluded.one_liner, logic_vs_storage=excluded.logic_vs_storage,
                        core_ops_complexity=excluded.core_ops_complexity, pitfalls=excluded.pitfalls,
                        dio_mapping=excluded.dio_mapping, next_question=excluded.next_question,
                        user_raw_scratch=excluded.user_raw_scratch, updated_at=excluded.updated_at
                    """,
                    (r["chapter_id"], r.get("one_liner", ""), r.get("logic_vs_storage", ""), r.get("core_ops_complexity", ""),
                     r.get("pitfalls", ""), r.get("dio_mapping", ""), r.get("next_question", ""), r.get("user_raw_scratch", ""),
                     r.get("updated_at") or utc_now_iso()),
                )
                n_notes += 1
            counts["notes"] = n_notes

            # Merge roadmap checks
            n_road = 0
            for r in payload.get("roadmap_checks") or []:
                if not r.get("item_id"):
                    continue
                conn.execute(
                    "INSERT INTO roadmap_checks (item_id, done, updated_at) VALUES (?, ?, ?) ON CONFLICT(item_id) DO UPDATE SET done=excluded.done, updated_at=excluded.updated_at",
                    (r["item_id"], 1 if r.get("done") else 0, r.get("updated_at") or utc_now_iso()),
                )
                n_road += 1
            counts["roadmap_checks"] = n_road

            # Merge FSRS cards (keep most recent review)
            n_fsrs = 0
            for r in payload.get("fsrs_cards") or []:
                if not r.get("question_id"):
                    continue
                conn.execute(
                    """
                    INSERT INTO fsrs_cards (question_id, chapter_id, state, stability, difficulty, reps, lapses, scheduled_days, last_review_at, due_at)
                    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                    ON CONFLICT(question_id) DO UPDATE SET
                        state=excluded.state, stability=excluded.stability, difficulty=excluded.difficulty,
                        reps=MAX(fsrs_cards.reps, excluded.reps), lapses=MAX(fsrs_cards.lapses, excluded.lapses),
                        scheduled_days=excluded.scheduled_days, last_review_at=excluded.last_review_at, due_at=excluded.due_at
                    """,
                    (r["question_id"], r.get("chapter_id", "ch1"), r.get("state", "review"), float(r.get("stability", 1.0)),
                     float(r.get("difficulty", 5.0)), int(r.get("reps", 1)), int(r.get("lapses", 0)),
                     int(r.get("scheduled_days", 1)), r.get("last_review_at"), r.get("due_at") or utc_now_iso()),
                )
                n_fsrs += 1
            counts["fsrs_cards"] = n_fsrs

            # Merge wrong_queue
            n_wrong = 0
            for r in payload.get("wrong_queue") or []:
                if not r.get("question_id"):
                    continue
                conn.execute(
                    """
                    INSERT INTO wrong_queue (question_id, chapter_id, wrong_count, status, last_wrong_at, resolved_at)
                    VALUES (?, ?, ?, ?, ?, ?)
                    ON CONFLICT(question_id) DO UPDATE SET
                        wrong_count=MAX(wrong_queue.wrong_count, excluded.wrong_count),
                        status=excluded.status, last_wrong_at=excluded.last_wrong_at, resolved_at=excluded.resolved_at
                    """,
                    (r["question_id"], r.get("chapter_id", "ch1"), int(r.get("wrong_count", 1)),
                     r.get("status", "pending"), r.get("last_wrong_at") or utc_now_iso(), r.get("resolved_at")),
                )
                n_wrong += 1
            counts["wrong_queue"] = n_wrong

            # Merge custom questions
            n_cq = 0
            for r in payload.get("custom_questions") or []:
                if not r.get("id") or not r.get("payload_json"):
                    continue
                conn.execute(
                    "INSERT OR IGNORE INTO custom_questions (id, project_id, chapter_id, payload_json, created_at) VALUES (?, ?, ?, ?, ?)",
                    (r["id"], r.get("project_id", "dio-lab"), r.get("chapter_id", "ch1"), r["payload_json"], r.get("created_at") or utc_now_iso()),
                )
                n_cq += 1
            counts["custom_questions"] = n_cq

            # Merge AI sessions
            n_sess = 0
            for s in payload.get("ai_sessions") or []:
                if not s.get("id"):
                    continue
                conn.execute(
                    "INSERT OR IGNORE INTO ai_sessions (id, title, project_id, chapter_id, interaction_id, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)",
                    (s["id"], s.get("title", "历史会话"), s.get("project_id", "dio-lab"), s.get("chapter_id", "ch7"),
                     s.get("interaction_id", ""), s.get("created_at") or utc_now_iso(), s.get("updated_at") or utc_now_iso()),
                )
                n_sess += 1
            counts["ai_sessions"] = n_sess
            conn.commit()

        self._reload_questions()
        return {"ok": True, "restored": counts}

    @staticmethod
    def check_github_update() -> dict[str, Any]:
        import ssl as _ssl
        import urllib.request as _ur

        url = f"https://api.github.com/repos/{GITHUB_REPO_SLUG}/tags?per_page=5"
        try:
            req = _ur.Request(url, headers={"User-Agent": f"Code408-Studio/{APP_VERSION}", "Accept": "application/vnd.github+json"})
            with _ur.urlopen(req, timeout=5, context=_ssl.create_default_context()) as resp:
                tags = json.loads(resp.read().decode("utf-8", errors="replace"))
            latest = ""
            if isinstance(tags, list) and tags:
                latest = str(tags[0].get("name") or "").lstrip("v")
            has_upd = bool(latest and latest != APP_VERSION and tuple(int(x) for x in latest.split(".") if x.isdigit()) > tuple(int(x) for x in APP_VERSION.split(".") if x.isdigit()))
            return {
                "ok": True,
                "current_version": APP_VERSION,
                "latest_version": latest or APP_VERSION,
                "has_update": has_upd,
                "release_url": f"https://github.com/{GITHUB_REPO_SLUG}/releases",
                "repo_url": f"https://github.com/{GITHUB_REPO_SLUG}",
            }
        except Exception as exc:
            return {
                "ok": False,
                "current_version": APP_VERSION,
                "latest_version": APP_VERSION,
                "has_update": False,
                "release_url": f"https://github.com/{GITHUB_REPO_SLUG}/releases",
                "repo_url": f"https://github.com/{GITHUB_REPO_SLUG}",
                "detail": str(exc)[:120],
            }


class ThreadedHTTPServer(ThreadingMixIn, HTTPServer):
    daemon_threads = True


def make_handler(store: StudyLabStore, static_root: Path):
    class Handler(BaseHTTPRequestHandler):
        protocol_version = "HTTP/1.1"

        def log_message(self, format: str, *args: Any) -> None:
            sys.stderr.write(f"[Code408] {self.address_string()} {format % args}\n")

        def _cors_headers(self) -> dict[str, str]:
            origin = self.headers.get("Origin")
            if is_allowed_cors_origin(origin):
                return {
                    "Access-Control-Allow-Origin": origin or "*",
                    "Access-Control-Allow-Methods": "GET, POST, DELETE, OPTIONS",
                    "Access-Control-Allow-Headers": "Content-Type, X-AI-Key, X-AI-Base-URL",
                    "Access-Control-Allow-Private-Network": "true",
                    "Vary": "Origin",
                }
            return {}

        def _check_write_origin(self) -> bool:
            origin = self.headers.get("Origin")
            if not origin:
                return True
            return is_allowed_cors_origin(origin)

        def _send_bytes(self, status: int, content_type: str, body: bytes, extra_headers: dict[str, str] | None = None) -> None:
            self.send_response(status)
            self.send_header("Content-Type", content_type)
            self.send_header("Content-Length", str(len(body)))
            self.send_header("Cache-Control", "no-store" if self.path.startswith("/api/") else "public, max-age=300")
            self.send_header("X-Content-Type-Options", "nosniff")
            merged = {**self._cors_headers(), **(extra_headers or {})}
            for k, v in merged.items():
                self.send_header(k, v)
            self.end_headers()
            self.wfile.write(body)

        def _send_json(self, status: int, data: Any) -> None:
            self._send_bytes(status, "application/json; charset=utf-8", json.dumps(data, ensure_ascii=False).encode("utf-8"))

        def _read_json_body(self) -> dict[str, Any]:
            length = int(self.headers.get("Content-Length", "0") or "0")
            if length > MAX_BODY_BYTES:
                raise OverflowError("Request body exceeds 12 MB limit")
            raw = self.rfile.read(length) if length > 0 else b"{}"
            return json.loads(raw.decode("utf-8"))

        def do_OPTIONS(self) -> None:
            self._send_bytes(204, "text/plain; charset=utf-8", b"")

        def do_DELETE(self) -> None:
            if not self._check_write_origin():
                self._send_json(403, {"error": "跨站写请求已被策略拦截。"})
                return
            path = urlparse(self.path).path
            try:
                if path.startswith("/api/projects/"):
                    pid = path.split("/api/projects/", 1)[1].strip("/")
                    self._send_json(200, store.delete_project(pid))
                    return
                if path.startswith("/api/ai/sessions/"):
                    sid = path.split("/api/ai/sessions/", 1)[1].strip("/")
                    self._send_json(200, store.delete_ai_session(sid))
                    return
                self._send_json(404, {"error": "Not found"})
            except ValueError as err:
                self._send_json(400, {"error": str(err)})
            except Exception as err:
                self._send_json(500, {"error": str(err)})

        def do_GET(self) -> None:
            parsed = urlparse(self.path)
            path = parsed.path
            qs = parse_qs(parsed.query)
            try:
                if path == "/api/health":
                    self._send_json(200, {"ok": True, "service": "code408-studio", "version": APP_VERSION, "ast_engine": project_analyzer.get_ast_engine_info(), "time": utc_now_iso()})
                    return
                if path == "/api/desktop/check-update":
                    self._send_json(200, store.check_github_update())
                    return
                if path == "/api/fsrs/due":
                    self._send_json(200, store.get_fsrs_due(chapter_id=(qs.get("chapter") or ["all"])[0]))
                    return
                if path == "/api/oj/problems":
                    self._send_json(200, {"problems": store.list_oj_problems()})
                    return
                if path == "/api/ai/sessions":
                    self._send_json(200, {"sessions": store.list_ai_sessions()})
                    return
                if path.startswith("/api/ai/sessions/"):
                    sid = path.split("/api/ai/sessions/", 1)[1].strip("/")
                    self._send_json(200, store.get_ai_session(sid))
                    return
                if path == "/api/backup/export":
                    data = json.dumps(store.export_full_backup(), ensure_ascii=False, indent=2).encode("utf-8")
                    self._send_bytes(200, "application/json; charset=utf-8", data, {"Content-Disposition": 'attachment; filename="Code408_Studio_Backup.json"'})
                    return
                if path == "/api/ai/status":
                    force = (qs.get("refresh") or ["0"])[0] in ("1", "true")
                    sub = ai_client.get_chatgpt_sub_status(force_refresh=force)
                    self._send_json(200, {
                        "chatgpt_sub": sub,
                        "chatgpt_sub_models": ai_client.CHATGPT_SUB_MODELS,
                        "gemini_models": ai_client.SUPPORTED_GEMINI_MODELS,
                        "default_gemini_model": ai_client.DEFAULT_GEMINI_MODEL,
                        "server_gemini_configured": bool(os.environ.get("GEMINI_API_KEY")),
                        "server_openai_configured": bool(os.environ.get("OPENAI_API_KEY")),
                    })
                    return
                if path == "/api/overview":
                    self._send_json(200, store.get_overview())
                    return
                if path == "/api/chapters":
                    self._send_json(200, {"chapters": store.chapters})
                    return
                if path == "/api/evolution":
                    self._send_json(200, store.evolution)
                    return
                if path == "/api/glossary":
                    self._send_json(200, {"terms": store.glossary})
                    return
                if path == "/api/projects":
                    self._send_json(200, {"projects": store.list_projects()})
                    return
                if path.startswith("/api/projects/"):
                    pid = path.split("/api/projects/", 1)[1].strip("/")
                    self._send_json(200, store.get_project_detail(pid))
                    return
                if path == "/api/code/tree":
                    pid = (qs.get("project") or ["dio-lab"])[0]
                    self._send_json(200, store.list_code_tree(project_id=pid))
                    return
                if path == "/api/code/file":
                    pid = (qs.get("project") or ["dio-lab"])[0]
                    rel = (qs.get("path") or [""])[0]
                    start = int((qs.get("start") or ["1"])[0] or "1")
                    end = int((qs.get("end") or ["0"])[0] or "0")
                    self._send_json(200, store.read_code_file(rel, start=start, end=end, project_id=pid))
                    return
                if path == "/api/lab/presets":
                    self._send_json(200, store.get_lab_presets())
                    return
                if path == "/api/next-question":
                    self._send_json(200, store.next_question(chapter_id=(qs.get("chapter") or ["all"])[0], kind=(qs.get("kind") or ["all"])[0], qtype=(qs.get("qtype") or ["all"])[0], mode=(qs.get("mode") or ["practice"])[0], exclude_id=(qs.get("exclude_id") or [""])[0]))
                    return
                if path.startswith("/api/questions/"):
                    qid = path.split("/api/questions/", 1)[1].strip("/")
                    q = store.get_question_by_id(qid)
                    if not q:
                        self._send_json(404, {"error": "题目不存在"})
                        return
                    self._send_json(200, {"question": q})
                    return
                if path == "/api/wrong":
                    inc = (qs.get("include_resolved") or ["0"])[0] in ("1", "true")
                    self._send_json(200, {"items": store.list_wrong_queue(include_resolved=inc)})
                    return
                if path == "/api/exam-paper":
                    self._send_json(200, store.build_exam_paper(kind=(qs.get("kind") or ["blind"])[0]))
                    return
                if path == "/api/notes":
                    self._send_json(200, {"notes": store.list_notes()})
                    return
                if path == "/api/notes/export":
                    self._send_bytes(200, "text/markdown; charset=utf-8", store.export_notes_markdown().encode("utf-8"), {"Content-Disposition": 'attachment; filename="Code408_Distillation_Notes.md"'})
                    return
                self._serve_static(path)
            except PermissionError as err:
                self._send_json(403, {"error": str(err)})
            except FileNotFoundError as err:
                self._send_json(404, {"error": str(err)})
            except ValueError as err:
                self._send_json(400, {"error": str(err)})
            except Exception as err:
                self._send_json(500, {"error": f"服务器内部错误：{err}"})

        def do_POST(self) -> None:
            path = urlparse(self.path).path
            if not self._check_write_origin():
                self._send_json(403, {"error": "跨站写请求已被同源/白名单策略拦截。"})
                return
            try:
                body = self._read_json_body()
                if path == "/api/ai/chat":
                    self._handle_ai_chat(body)
                    return
                if path == "/api/ai/chat/stream":
                    self._handle_ai_chat_stream(body)
                    return
                if path == "/api/ai/generate-questions":
                    self._handle_ai_gen_questions(body)
                    return
                if path == "/api/questions/import":
                    self._send_json(200, store.import_custom_questions(body.get("questions") or [], project_id=str(body.get("project_id") or "dio-lab")))
                    return
                if path == "/api/ai/sessions":
                    self._send_json(200, store.upsert_ai_session(body))
                    return
                if path == "/api/fsrs/review":
                    self._send_json(200, store.review_fsrs(str(body.get("question_id") or ""), int(body.get("rating") or 3)))
                    return
                if path == "/api/oj/run":
                    self._send_json(200, store.run_oj_submission(str(body.get("problem_id") or ""), str(body.get("code") or "")))
                    return
                if path == "/api/oj/grade":
                    self._handle_oj_grade(body)
                    return
                if path == "/api/projects/git-diff":
                    repo_dir = str(body.get("repo_dir") or "").strip() or str(store.dio_repo)
                    ref = str(body.get("ref") or "HEAD~1").strip() or "HEAD~1"
                    self._send_json(200, project_analyzer.analyze_git_diff(repo_dir, ref=ref))
                    return
                if path == "/api/backup/import":
                    self._send_json(200, store.import_full_backup(body))
                    return
                if path == "/api/projects/import":
                    self._send_json(200, store.import_project(body))
                    return
                if path == "/api/submit":
                    self._send_json(200, store.submit_answer(body))
                    return
                if path == "/api/self-grade":
                    self._send_json(200, store.self_grade(body))
                    return
                if path == "/api/exam-submit":
                    self._send_json(200, store.grade_exam_paper(body))
                    return
                if path.startswith("/api/notes/"):
                    cid = path.split("/api/notes/", 1)[1].strip("/")
                    self._send_json(200, store.save_note(cid, body))
                    return
                if path == "/api/roadmap/toggle":
                    self._send_json(200, store.toggle_roadmap(str(body.get("item_id") or ""), bool(body.get("done"))))
                    return
                if path == "/api/lab/explain-sql":
                    self._send_json(200, store.run_explain_sql(body))
                    return
                if path == "/api/lab/benchmark":
                    self._send_json(200, store.run_benchmark(body))
                    return
                self._send_json(404, {"error": "API 路径不存在"})
            except OverflowError as err:
                self._send_json(413, {"error": str(err)})
            except PermissionError as err:
                self._send_json(403, {"error": str(err)})
            except FileNotFoundError as err:
                self._send_json(404, {"error": str(err)})
            except ValueError as err:
                self._send_json(400, {"error": str(err)})
            except Exception as err:
                self._send_json(500, {"error": f"请求处理失败：{err}"})

        def _build_ai_prompt(self, body: dict[str, Any]) -> str:
            message = str(body.get("message") or "").strip()
            context = str(body.get("context") or "").strip()
            mentioned = body.get("mentioned_files") or []
            if not message:
                raise ValueError("请输入提问内容。")

            parts: list[str] = []
            if context:
                parts.append(f"【当前学习上下文与项目源码档案】\n{context[:10000]}")

            if isinstance(mentioned, list) and mentioned:
                file_blocks: list[str] = []
                for mf in mentioned[:4]:
                    if not isinstance(mf, dict):
                        continue
                    rel = str(mf.get("path") or "").strip()
                    pid = str(mf.get("project_id") or "dio-lab").strip()
                    if not rel:
                        continue
                    try:
                        fdata = store.read_code_file(rel, start=1, end=140, project_id=pid)
                        code_txt = "\n".join(f"{ln['num']}: {ln['text']}" for ln in fdata.get("lines", []))[:4000]
                        file_blocks.append(f"### @{rel} (L1-L{fdata.get('end', 140)}/{fdata.get('total_lines', 0)})\n```\n{code_txt}\n```")
                    except Exception:
                        continue
                if file_blocks:
                    parts.append("【用户 @引用 的真实工程源码文件】\n" + "\n\n".join(file_blocks))

            parts.append(f"【学习者提问】\n{message}")
            return "\n\n".join(parts)

        def _handle_oj_grade(self, body: dict[str, Any]) -> None:
            pid = str(body.get("problem_id") or "").strip()
            code = str(body.get("code") or "").strip()
            verdict_summary = str(body.get("verdict_summary") or "").strip()
            prob = oj_runner.get_problem(pid)
            if not prob:
                raise ValueError(f"未找到 OJ 题目：{pid}")
            prompt = (
                f"请严格扮演 **中国计算机考研 408 数据结构阅卷组专家**，对考生提交的【{prob['year']} · {prob['title']}】代码进行 **15 分制逐条采分点批改**：\n"
                f"- 题目描述：{prob['description']}\n"
                f"- 官方最优复杂度：{prob['optimal_complexity']}\n"
                f"- 15 分采分标准：{prob['rubric']}\n"
                f"- 本机 OJ 判题实测结果：{verdict_summary or '未运行'}\n\n"
                f"【考生提交代码】\n```python\n{code[:6000]}\n```\n\n"
                "请用 Markdown 表格给出「得分项 | 满分 | 考生得分 | 扣分/表扬点评」并汇总总分（X/15 分），最后给出一句考场提分改进建议。"
            )
            res = ai_client.call_ai(
                user_input=prompt,
                provider=body.get("provider"),
                api_key=str(body.get("api_key") or self.headers.get("X-AI-Key") or ""),
                model=body.get("model"),
                base_url=str(body.get("base_url") or self.headers.get("X-AI-Base-URL") or ""),
            )
            if not res.get("ok"):
                self._send_json(int(res.get("status") or 502), {"error": res.get("error", "AI 批改失败")})
                return
            self._send_json(200, {
                "grade_markdown": res.get("text", ""),
                "provider": res.get("provider", ""),
                "model": res.get("model", ""),
                "elapsed_sec": res.get("elapsed_sec", 0),
            })

        def _handle_ai_chat(self, body: dict[str, Any]) -> None:
            prompt = self._build_ai_prompt(body)
            session_id = str(body.get("session_id") or "").strip()
            if session_id:
                store.append_ai_message(session_id, "user", str(body.get("display_message") or body.get("message") or ""))
            res = ai_client.call_ai(
                user_input=prompt,
                provider=body.get("provider"),
                api_key=str(body.get("api_key") or self.headers.get("X-AI-Key") or ""),
                model=body.get("model"),
                previous_interaction_id=body.get("interaction_id"),
                base_url=str(body.get("base_url") or self.headers.get("X-AI-Base-URL") or ""),
            )
            if not res.get("ok"):
                self._send_json(int(res.get("status") or 502), {"error": res.get("error", "AI 调用失败")})
                return
            if session_id:
                store.append_ai_message(
                    session_id, "assistant", res.get("text", ""),
                    reasoning=res.get("reasoning", ""),
                    meta={"provider": res.get("provider", ""), "model": res.get("model", ""), "elapsedSec": res.get("elapsed_sec", 0)},
                    interaction_id=res.get("interaction_id", ""),
                )
            self._send_json(200, {
                "reply": res.get("text", ""),
                "interaction_id": res.get("interaction_id", ""),
                "provider": res.get("provider", ""),
                "model": res.get("model", ""),
                "reasoning": res.get("reasoning", ""),
                "elapsed_sec": res.get("elapsed_sec", 0),
            })

        def _handle_ai_chat_stream(self, body: dict[str, Any]) -> None:
            prompt = self._build_ai_prompt(body)
            provider = ai_client.resolve_provider(body.get("provider"))
            session_id = str(body.get("session_id") or "").strip()
            if session_id:
                store.append_ai_message(session_id, "user", str(body.get("display_message") or body.get("message") or ""))

            self.send_response(200)
            self.send_header("Content-Type", "text/event-stream; charset=utf-8")
            self.send_header("Cache-Control", "no-cache")
            self.send_header("Connection", "close")
            for k, v in self._cors_headers().items():
                self.send_header(k, v)
            self.end_headers()

            def emit(obj: dict[str, Any]) -> None:
                chunk = f"data: {json.dumps(obj, ensure_ascii=False)}\n\n".encode("utf-8")
                self.wfile.write(chunk)
                self.wfile.flush()

            try:
                if provider == "chatgpt_sub":
                    for ev in ai_client.stream_chatgpt_sub(
                        user_input=prompt,
                        model=body.get("model"),
                        previous_interaction_id=body.get("interaction_id"),
                    ):
                        if ev.get("type") == "done" and session_id:
                            store.append_ai_message(
                                session_id, "assistant", ev.get("reply", ""),
                                reasoning=ev.get("reasoning", ""),
                                meta={"provider": ev.get("provider", ""), "model": ev.get("model", ""), "elapsedSec": ev.get("elapsed_sec", 0)},
                                interaction_id=ev.get("interaction_id", ""),
                            )
                        emit(ev)
                elif provider == "openai_compat":
                    for ev in ai_client.stream_openai_compat(
                        user_input=prompt,
                        model=body.get("model"),
                        base_url=str(body.get("base_url") or self.headers.get("X-AI-Base-URL") or ""),
                        api_key=str(body.get("api_key") or self.headers.get("X-AI-Key") or ""),
                    ):
                        if ev.get("type") == "done" and session_id:
                            store.append_ai_message(
                                session_id, "assistant", ev.get("reply", ""),
                                reasoning=ev.get("reasoning", ""),
                                meta={"provider": ev.get("provider", ""), "model": ev.get("model", ""), "elapsedSec": ev.get("elapsed_sec", 0)},
                            )
                        emit(ev)
                else:
                    emit({"type": "status", "message": f"正在连接 {provider} 模型…"})
                    res = ai_client.call_ai(
                        user_input=prompt,
                        provider=provider,
                        api_key=str(body.get("api_key") or self.headers.get("X-AI-Key") or ""),
                        model=body.get("model"),
                        previous_interaction_id=body.get("interaction_id"),
                        base_url=str(body.get("base_url") or self.headers.get("X-AI-Base-URL") or ""),
                    )
                    if res.get("ok"):
                        if session_id:
                            store.append_ai_message(
                                session_id, "assistant", res.get("text", ""),
                                reasoning=res.get("reasoning", ""),
                                meta={"provider": res.get("provider", provider), "model": res.get("model", ""), "elapsedSec": res.get("elapsed_sec", 0)},
                                interaction_id=res.get("interaction_id", ""),
                            )
                        emit({
                            "type": "done",
                            "reply": res.get("text", ""),
                            "interaction_id": res.get("interaction_id", ""),
                            "provider": res.get("provider", provider),
                            "model": res.get("model", ""),
                            "reasoning": res.get("reasoning", ""),
                            "elapsed_sec": res.get("elapsed_sec", 0),
                        })
                    else:
                        emit({"type": "error", "error": res.get("error", "AI 调用失败")})
            except Exception as exc:
                try:
                    emit({"type": "error", "error": str(exc)})
                except Exception:
                    pass

        def _handle_ai_gen_questions(self, body: dict[str, Any]) -> None:
            cid = str(body.get("chapter_id") or "ch1")
            context = str(body.get("context") or "")
            project_name = str(body.get("project_name") or "当前项目")
            prompt = (
                f"请严格基于以下【{project_name}】真实源码与 408 数据结构 {cid} 章节考点，原创 2 道高质量「源码诊断单选」题目。\n"
                "要求严格仅输出合法 JSON，格式如下（不要多余解释文字）：\n"
                '{"questions":[{"chapter_id":"' + cid + '","topic":"主题","difficulty":"中档","type":"choice","prompt":"题干","code_snippet":"简短真实代码行","options":["A","B","C","D"],"answer_index":0,"hint_l1":"不剧透方向提示","explanation":"完整408+源码解析","concept_bridge":"考场口诀","code_bridge":"工程取舍"}]}\n\n'
                f"【参考源码与章节上下文】\n{context[:9000]}"
            )
            res = ai_client.call_ai(
                user_input=prompt,
                provider=body.get("provider"),
                api_key=str(body.get("api_key") or self.headers.get("X-AI-Key") or ""),
                model=body.get("model"),
                base_url=str(body.get("base_url") or self.headers.get("X-AI-Base-URL") or ""),
            )
            if not res.get("ok"):
                self._send_json(int(res.get("status") or 502), {"error": res.get("error", "AI 生成题目失败")})
                return
            parsed = ai_client.parse_json_block(res.get("text", ""))
            if not parsed or not isinstance(parsed.get("questions"), list):
                self._send_json(502, {"error": "模型未返回规范 JSON 题包，请重试。", "raw": res.get("text", "")[:400]})
                return
            self._send_json(200, {"questions": parsed["questions"], "provider": res.get("provider"), "model": res.get("model")})

        def _serve_static(self, req_path: str) -> None:
            if not static_root.exists():
                self._send_bytes(503, "text/plain; charset=utf-8", "前端尚未构建。".encode("utf-8"))
                return
            rel = req_path.lstrip("/") or "index.html"
            target = (static_root / rel).resolve()
            try:
                target.relative_to(static_root.resolve())
            except ValueError:
                self._send_json(403, {"error": "非法路径"})
                return
            if not target.exists() or target.is_dir():
                target = static_root / "index.html"
            ctype, _ = mimetypes.guess_type(str(target))
            if not ctype:
                ctype = "application/octet-stream"
            elif ctype.startswith("text/") or ctype in ("application/javascript", "application/json", "image/svg+xml"):
                ctype = f"{ctype}; charset=utf-8"
            self._send_bytes(200, ctype, target.read_bytes())

    return Handler


def main() -> None:
    parser = argparse.ArgumentParser(description="Code408 Studio 本地引擎与 GPT-5 订阅桥接服务")
    parser.add_argument("--host", default=os.environ.get("DIO_STUDY_HOST", "127.0.0.1"))
    parser.add_argument("--port", type=int, default=int(os.environ.get("PORT", os.environ.get("DIO_STUDY_PORT", "8788"))))
    parser.add_argument("--db", default=os.environ.get("DIO_STUDY_DB", str(DEFAULT_DB_PATH)))
    parser.add_argument("--dio-repo", default=str(DEFAULT_DIO_REPO))
    args = parser.parse_args()

    store = StudyLabStore(db_path=Path(args.db), data_dir=DATA_DIR, dio_repo=Path(args.dio_repo).resolve())
    server = ThreadedHTTPServer((args.host, args.port), make_handler(store, FRONTEND_DIST))
    sub = ai_client.get_chatgpt_sub_status()
    print(f"Code408 Studio 已启动：http://{args.host}:{args.port}")
    print(f"D.I.O 实时源码仓库：{store.dio_repo}（存在={store.dio_repo.exists()}）")
    print(f"ChatGPT 订阅通道（Codex OAuth）：logged_in={sub.get('logged_in')} ({sub.get('detail')})")
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        server.server_close()


if __name__ == "__main__":
    main()
