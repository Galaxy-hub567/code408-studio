"""Universal Project -> 408 Data Structures Static & Semantic Cross-Analyzer.

Scans ANY codebase (local folder, GitHub repo URL, uploaded multi-files, or pasted code)
and automatically detects exact line-level interactions with all 8 chapters of 408 Data Structures:
  ch1: Complexity, nested loops, full-table loads & pagination slices, time-space caches
  ch2: Sequential lists, OrderedDict LRU (Hash + Doubly Linked List), linked node pointers
  ch3: Stacks, Queues, deque sliding windows, circular buffers, undo/redo stacks
  ch4: String matching, regex/substring search, KMP/prefix scanning, full-text loops
  ch5: Trees, DOM/HTML/AST parsers, recursive tree traversals, Union-Find, Trie
  ch6: Graphs, BFS/DFS with visited/seen cycle-breakers, adjacency structures, Dijkstra/Topo
  ch7: SQL B+ Tree Indexes, Hash tables (set/dict/Map/Set), Binary Search / bisect
  ch8: Sorting (Timsort/multi-key stability), Min-Heap Top-K (heapq), streaming external I/O
"""
from __future__ import annotations

import ast
import io
import json
import re
import ssl
import urllib.request
import zipfile
from pathlib import Path
from typing import Any

SCAN_EXTS = {".py", ".ts", ".tsx", ".js", ".jsx", ".c", ".cpp", ".h", ".java", ".go", ".rs", ".sql"}
SKIP_DIRS = {
    ".git", "node_modules", "__pycache__", ".venv", "venv", ".venv-desktop", "dist", "build",
    ".next", ".pytest_cache", "release", "build_desktop", "target", "vendor", ".netlify",
}
MAX_FILES_PER_PROJECT = 80
MAX_FILE_BYTES = 180_000

CHAPTER_TITLES = {
    "ch1": ("第1章", "绪论与复杂度"),
    "ch2": ("第2章", "线性表与双链表"),
    "ch3": ("第3章", "栈、队列与数组"),
    "ch4": ("第4章", "串与模式匹配"),
    "ch5": ("第5章", "树、二叉树与并查集"),
    "ch6": ("第6章", "图与图遍历"),
    "ch7": ("第7章", "查找（B+树/散列）"),
    "ch8": ("第8章", "排序、堆与外排"),
}

# Pattern rules: (chapter_id, mapping_type, symbol_hint, regex, summary, complexity, future_repair)
RULES: list[tuple[str, str, str, re.Pattern[str], str, str, str]] = [
    (
        "ch2", "true_underlying", "OrderedDict LRU 双向链表",
        re.compile(r"\b(OrderedDict|move_to_end|popitem\s*\(\s*last\s*=\s*False|LinkedList|prior\s*=|prev\s*=)", re.I),
        "使用哈希表 + 双向链表实现 O(1) 访问刷新与最老表头淘汰（经典 LRU 缓存模型）。",
        "查询、移动至队尾与淘汰最老节点均为 O(1)。",
        "多实例扩容时可替换为分布式 Redis LRU 缓存。",
    ),
    (
        "ch3", "true_underlying", "deque / 队列滑窗操作",
        re.compile(r"\b(deque\s*\(|popleft\s*\(|appendleft\s*\(|Queue\s*\(|LifoQueue|Enqueue|Dequeue)", re.I),
        "使用双端队列或 FIFO 队列维护先进先出缓冲 / 滑动窗口，避免顺序表头部删除搬移。",
        "队头出队与队尾入队均摊 O(1)，显著优于 list.pop(0) 的 O(N)。",
        "高并发跨进程场景可升级为消息队列或 Redis List/Stream。",
    ),
    (
        "ch3", "conceptual_analogy", "栈操作 / Undo-Redo / 递归状态",
        re.compile(r"\b(undo_stack|redo_stack|call_stack|stack\.append|stack\.pop|HTMLParser|handle_starttag)\b"),
        "利用后进先出（LIFO）栈结构维护嵌套配对、撤销历史或状态回溯。",
        "入栈与出栈均为 O(1)，空间复杂度取决于最大嵌套深度。",
        "可显式限制最大栈深度防止极端深嵌套溢出。",
    ),
    (
        "ch4", "conceptual_analogy", "字符串模式匹配与子串扫描",
        re.compile(r"(\.find\s*\(|\.indexOf\s*\(|\.count\s*\(|re\.compile|re\.search|LIKE\s+['\"]%|KMP|nextval)"),
        "执行子串定位、正则匹配或通配符全文扫描，对应第 4 章模式匹配与词索引权衡。",
        "单次匹配近似线性 O(L)；若置于外层遍历全部文档循环中则退化为 O(N·L)。",
        "文档规模扩大后应建立倒排词索引（严书 4.4.2）或前缀 Trie 树。",
    ),
    (
        "ch5", "conceptual_analogy", "树结构 / DOM / AST / 并查集",
        re.compile(r"\b(nh3\.clean|ElementTree|BeautifulSoup|ast\.parse|children|lchild|rchild|TreeNode|parent_id|union_find|DisjointSet)\b"),
        "将嵌套层级文档、语法或分类体系解析为树结构执行先序/后序遍历或子树裁剪。",
        "每个树节点访问一次，时间 O(节点数)，递归栈深 O(树高)。",
        "需注意极端偏斜树深度；并查集应配按秩合并与路径压缩。",
    ),
    (
        "ch6", "true_underlying", "图遍历 BFS / DFS / 防环 visited",
        re.compile(r"\b(visited|seen\.add|adjacency|neighbors|dijkstra|topological|indegree|shortest_path|graph)\b", re.I),
        "使用队列/递归配合 visited/seen 集合在图结构中遍历并破除有向环防止死循环。",
        "邻接表存储下时间与空间复杂度为 O(|V| + |E|)。",
        "确认 BFS 在入队前（而非出队后）标记 visited 以消除队列重复元素。",
    ),
    (
        "ch7", "true_underlying", "数据库 B+ 树索引 / 唯一约束",
        re.compile(r"\b(CREATE\s+(?:UNIQUE\s+)?INDEX|Index\s*\(|EXPLAIN\s+QUERY\s+PLAN|unique\s*=\s*True|index\s*=\s*True)\b", re.I),
        "在关系型数据库中建立主键/唯一/复合 B+ 树索引，利用矮胖多路平衡树与叶子有序链表加速查找。",
        "最左前缀命中时为 O(log_m N)，免全表 SCAN。",
        "务必用 EXPLAIN QUERY PLAN 验证高频 WHERE + ORDER BY 均命中复合索引最左前缀。",
    ),
    (
        "ch7", "true_underlying", "散列表（Hash Table）查重与归桶 / 二分查找",
        re.compile(r"\b(defaultdict|Counter\s*\(|new\s+Map\s*\(|new\s+Set\s*\(|HashMap|HashSet|bisect_left|binary_search|existing_keys\s*=\s*set)\b"),
        "使用散列表实现平均 O(1) 成员查重与频次归桶，或使用折半查找在有序顺序表中 O(log N) 定位。",
        "散列表平均 O(1)（取决于装填因子 α）；折半查找严格 O(log₂ N)。",
        "避免在热循环内对 list 做 `x in list` 线性扫描，优先预先构建 set/dict。",
    ),
    (
        "ch8", "true_underlying", "排序稳定性 / 小顶堆 Top-K / 流式外排",
        re.compile(r"\b(heapq|nlargest|nsmallest|heappush|heappop|\.sort\s*\(\s*key=|sorted\s*\(|StreamingResponse|merge_sort|quicksort)\b"),
        "执行内排（Timsort 稳定多键排序）、小顶堆 Top-K 筛选或流式分批输出（外部处理思维）。",
        "全量排序 O(N log N)；大小 K 的小顶堆 Top-K 仅 O(N log K) 且空间 O(K)。",
        "分页排序末尾必加唯一键（如 id）防分页漂移；大样本 Top-K 优先改用小顶堆。",
    ),
    (
        "ch1", "true_underlying", "全表加载与内存切片复杂度热点",
        re.compile(r"(\.all\s*\(\)|\[\s*offset\s*:\s*offset\s*\+\s*limit|StringIO\s*\(\)|fetchall\s*\(\))"),
        "将全量记录读入内存再做过滤、排序或字符串拼接，是第 1 章时空复杂度权衡的经典工程观察点。",
        "时间与空间均随表行数 N 线性或 O(N log N) 增长，即使返回少量分页结果。",
        "数据量越过千/万级拐点后，应下推 SQL LIMIT/OFFSET 或改用游标流式分批处理。",
    ),
]


def _extract_python_enclosing_symbol(lines: list[str], target_line: int) -> str:
    """Find nearest enclosing Python def/class name above target_line."""
    for idx in range(min(target_line - 1, len(lines) - 1), max(-1, target_line - 60), -1):
        m = re.match(r"^\s*(?:async\s+)?(def|class)\s+([A-Za-z_][A-Za-z0-9_]*)", lines[idx])
        if m:
            return f"{m.group(2)}()" if m.group(1) == "def" else f"class {m.group(2)}"
    return f"L{target_line}"


def _extract_js_enclosing_symbol(lines: list[str], target_line: int) -> str:
    for idx in range(min(target_line - 1, len(lines) - 1), max(-1, target_line - 45), -1):
        m = re.search(r"\b(?:function\s+([A-Za-z_$][\w$]*)|(?:const|let)\s+([A-Za-z_$][\w$]*)\s*=\s*(?:async\s*)?\(|class\s+([A-Za-z_$][\w$]*))", lines[idx])
        if m:
            name = m.group(1) or m.group(2) or m.group(3)
            return f"{name}()"
    return f"L{target_line}"


def analyze_files_for_408(files: dict[str, str]) -> dict[str, Any]:
    """Analyze a dict of {rel_path: text_content} and return full 408 mapping report."""
    anchors: list[dict[str, Any]] = []
    chapter_counts: dict[str, int] = {f"ch{i}": 0 for i in range(1, 9)}
    lang_counts: dict[str, int] = {}
    total_lines = 0
    hotspots: list[dict[str, Any]] = []

    for rel_path, content in sorted(files.items()):
        lines = content.splitlines()
        total_lines += len(lines)
        ext = Path(rel_path).suffix.lower().lstrip(".") or "txt"
        lang_counts[ext] = lang_counts.get(ext, 0) + 1

        # Deduplicate hits per (file, chapter_id, bucket of 18 lines) so anchors stay crisp & high-signal
        seen_buckets: set[tuple[str, int]] = set()

        for line_no, raw in enumerate(lines, start=1):
            stripped = raw.strip()
            if not stripped or stripped.startswith(("#", "//", "/*", "*")):
                continue
            for ch_id, map_type, label, pattern, summary, complexity, repair in RULES:
                if not pattern.search(raw):
                    continue
                bucket = (ch_id, line_no // 18)
                if bucket in seen_buckets:
                    continue
                seen_buckets.add(bucket)

                sym = (
                    _extract_python_enclosing_symbol(lines, line_no)
                    if ext == "py"
                    else _extract_js_enclosing_symbol(lines, line_no)
                )
                start_l = max(1, line_no - 3)
                end_l = min(len(lines), line_no + 12)
                ch_short, ch_title = CHAPTER_TITLES[ch_id]

                anchor = {
                    "file": rel_path.replace("\\", "/"),
                    "chapter_id": ch_id,
                    "chapter_short": ch_short,
                    "chapter_title": ch_title,
                    "mapping_type": map_type,
                    "symbol": f"{sym} · {label}",
                    "start_line": start_l,
                    "end_line": end_l,
                    "hit_line": line_no,
                    "snippet": stripped[:140],
                    "summary": summary,
                    "complexity": complexity,
                    "future_repair": repair,
                    "viz_id": ch_id,
                }
                anchors.append(anchor)
                chapter_counts[ch_id] += 1

        # Python AST bonus: detect nested loops (O(N^2) hotspot) & recursive functions (Ch5/Ch3 call stack)
        if ext == "py":
            try:
                tree = ast.parse(content)
                for node in ast.walk(tree):
                    if isinstance(node, (ast.FunctionDef, ast.AsyncFunctionDef)):
                        # Check direct recursion
                        fn_name = node.name
                        is_rec = any(
                            isinstance(sub, ast.Call)
                            and isinstance(sub.func, ast.Name)
                            and sub.func.id == fn_name
                            for sub in ast.walk(node)
                        )
                        if is_rec and ("ch5", node.lineno // 18) not in seen_buckets:
                            seen_buckets.add(("ch5", node.lineno // 18))
                            anchors.append({
                                "file": rel_path.replace("\\", "/"),
                                "chapter_id": "ch5",
                                "chapter_short": "第5章",
                                "chapter_title": "树、二叉树与并查集",
                                "mapping_type": "true_underlying",
                                "symbol": f"{fn_name}() · 递归函数调用栈",
                                "start_line": node.lineno,
                                "end_line": min(len(lines), getattr(node, "end_lineno", node.lineno + 15)),
                                "hit_line": node.lineno,
                                "snippet": f"def {fn_name}(...):  # 递归自调用",
                                "summary": "AST 静态分析检测到直接递归调用，底层依赖系统调用栈（LIFO）保存返回地址与局部变量。",
                                "complexity": "空间复杂度至少为 O(递归最大深度)，需警惕无基线条件导致栈溢出。",
                                "future_repair": "若输入深度不受控（如极深树/链表），可改写为显式栈迭代或尾递归消除。",
                                "viz_id": "ch5",
                            })
                            chapter_counts["ch5"] += 1

                        # Check nested loops inside function
                        for child in ast.walk(node):
                            if isinstance(child, (ast.For, ast.While)):
                                has_inner = any(
                                    isinstance(inner, (ast.For, ast.While)) and inner is not child
                                    for inner in ast.walk(child)
                                )
                                if has_inner:
                                    hotspots.append({
                                        "file": rel_path.replace("\\", "/"),
                                        "line": child.lineno,
                                        "symbol": f"{fn_name}()",
                                        "chapter_id": "ch1",
                                        "title": f"{fn_name}() 存在嵌套循环结构（L{child.lineno}）",
                                        "advice": "检查内外层循环规模是否独立相乘（可能达到 O(N·M) 或 O(N²)），若内层是在查找匹配，考虑第 7 章先建 dict/set 降为 O(N+M)！",
                                    })
                                    break
            except SyntaxError:
                pass

    # Cap total anchors nicely, keeping balanced spread across chapters
    anchors.sort(key=lambda a: (a["chapter_id"], a["file"], a["start_line"]))
    if len(anchors) > 120:
        kept: list[dict[str, Any]] = []
        per_ch: dict[str, int] = {}
        for a in anchors:
            c = a["chapter_id"]
            if per_ch.get(c, 0) < 16:
                kept.append(a)
                per_ch[c] = per_ch.get(c, 0) + 1
        anchors = kept

    matched_chapters = [cid for cid, cnt in chapter_counts.items() if cnt > 0]
    return {
        "file_count": len(files),
        "total_lines": total_lines,
        "languages": lang_counts,
        "chapter_counts": chapter_counts,
        "matched_chapters": matched_chapters,
        "anchors": anchors,
        "hotspots": hotspots[:15],
    }


def scan_local_directory(folder_path: str) -> tuple[str, dict[str, str]]:
    root = Path(folder_path).expanduser().resolve()
    if not root.exists() or not root.is_dir():
        raise FileNotFoundError(f"本地目录不存在：{folder_path}")

    files: dict[str, str] = {}
    candidates: list[Path] = []
    for p in root.rglob("*"):
        if any(part in SKIP_DIRS for part in p.relative_to(root).parts):
            continue
        if p.is_file() and p.suffix.lower() in SCAN_EXTS:
            try:
                sz = p.stat().st_size
            except OSError:
                continue
            if 20 <= sz <= MAX_FILE_BYTES and not re.search(r"(\.min\.|bundle|lock|secret|\.env)", p.name, re.I):
                candidates.append(p)

    # Prioritize backend / src / core files first
    def priority(p: Path) -> tuple[int, int, str]:
        rel = p.relative_to(root).as_posix().lower()
        score = 0
        if any(k in rel for k in ("app/", "src/", "backend/", "core/", "scripts/", "models", "service", "main")):
            score -= 2
        if "test" in rel:
            score += 2
        return (score, len(rel), rel)

    candidates.sort(key=priority)
    for p in candidates[:MAX_FILES_PER_PROJECT]:
        rel = p.relative_to(root).as_posix()
        try:
            files[rel] = p.read_text(encoding="utf-8", errors="replace")
        except Exception:
            continue

    return root.name, files


def fetch_github_repo(repo_url: str) -> tuple[str, dict[str, str], str]:
    """Download public GitHub repo ZIP archive (main or master branch) and extract source files."""
    m = re.search(r"github\.com/([A-Za-z0-9_.-]+)/([A-Za-z0-9_.-]+)", repo_url.strip())
    if not m:
        raise ValueError("请输入合法的 GitHub 仓库地址，例如 https://github.com/Galaxy-hub567/dio-lab-v12")
    owner, repo = m.group(1), m.group(2).removesuffix(".git")

    ctx = ssl.create_default_context()
    raw_zip = b""
    used_branch = "main"
    last_err: Exception | None = None
    for branch in ("main", "master"):
        zip_url = f"https://codeload.github.com/{owner}/{repo}/zip/refs/heads/{branch}"
        req = urllib.request.Request(zip_url, headers={"User-Agent": "Code408-Studio/2.0"})
        try:
            with urllib.request.urlopen(req, timeout=25, context=ctx) as resp:
                raw_zip = resp.read(15 * 1024 * 1024)  # 15 MB safety cap
                used_branch = branch
                break
        except Exception as exc:
            last_err = exc

    if not raw_zip:
        raise RuntimeError(f"下载 GitHub 仓库失败（仅支持公开仓库）：{last_err}")

    files: dict[str, str] = {}
    with zipfile.ZipFile(io.BytesIO(raw_zip)) as zf:
        infos = []
        for info in zf.infolist():
            if info.is_dir() or info.file_size < 20 or info.file_size > MAX_FILE_BYTES:
                continue
            parts = Path(info.filename).parts
            if len(parts) < 2:
                continue
            rel = "/".join(parts[1:])
            if any(part in SKIP_DIRS for part in parts[1:]):
                continue
            if Path(rel).suffix.lower() not in SCAN_EXTS:
                continue
            if re.search(r"(\.min\.|bundle|lock|\.env)", Path(rel).name, re.I):
                continue
            infos.append((rel, info))

        infos.sort(key=lambda item: (0 if any(k in item[0].lower() for k in ("app/", "src/", "backend/", "core/")) else 1, len(item[0])))
        for rel, info in infos[:MAX_FILES_PER_PROJECT]:
            try:
                files[rel] = zf.read(info).decode("utf-8", errors="replace")
            except Exception:
                continue

    return f"{owner}/{repo}", files, f"https://github.com/{owner}/{repo} ({used_branch})"
