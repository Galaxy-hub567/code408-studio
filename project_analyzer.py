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
import subprocess
import urllib.request
import zipfile
from pathlib import Path
from typing import Any

# ---------------- Real Multi-Language Tree-sitter AST Loader ----------------
_TS_PARSERS: dict[str, Any] = {}
_TS_INITIALIZED = False


def _get_ts_parser(ext: str) -> Any | None:
    """Lazy-load official Tree-sitter parser for 8 languages (.py/.js/.ts/.tsx/.c/.cpp/.java/.go/.rs)."""
    global _TS_INITIALIZED
    if not _TS_INITIALIZED:
        _TS_INITIALIZED = True
        try:
            from tree_sitter import Language, Parser  # type: ignore

            specs: list[tuple[tuple[str, ...], str, str]] = [
                (("py",), "tree_sitter_python", "language"),
                (("js", "jsx"), "tree_sitter_javascript", "language"),
                (("ts",), "tree_sitter_typescript", "language_typescript"),
                (("tsx",), "tree_sitter_typescript", "language_tsx"),
                (("c", "h"), "tree_sitter_c", "language"),
                (("cpp", "cc", "cxx", "hpp"), "tree_sitter_cpp", "language"),
                (("java",), "tree_sitter_java", "language"),
                (("go",), "tree_sitter_go", "language"),
                (("rs",), "tree_sitter_rust", "language"),
            ]
            for exts, mod_name, fn_name in specs:
                try:
                    mod = __import__(mod_name)
                    lang_ptr = getattr(mod, fn_name)()
                    parser = Parser(Language(lang_ptr))
                    for e in exts:
                        _TS_PARSERS[e] = parser
                except Exception:
                    continue
        except Exception:
            pass
    return _TS_PARSERS.get(ext.lower().lstrip("."))


def get_ast_engine_info() -> dict[str, Any]:
    _get_ts_parser("py")
    langs = sorted(_TS_PARSERS.keys())
    return {
        "tree_sitter_enabled": bool(langs),
        "languages": langs,
        "label": f"Tree-sitter 多语言 AST（{len(langs)} 种后缀）" if langs else "Python AST + 静态规则引擎",
    }


_TS_FUNC_TYPES = {
    "function_definition", "function_declaration", "method_definition", "method_declaration",
    "arrow_function", "function_item", "constructor_declaration",
}
_TS_LOOP_TYPES = {
    "for_statement", "for_in_statement", "for_of_statement", "while_statement",
    "do_statement", "enhanced_for_statement", "for_expression", "while_expression", "loop_expression",
}
_TS_CALL_TYPES = {"call", "call_expression", "method_invocation"}


def _ts_node_text(node: Any, src_bytes: bytes) -> str:
    return src_bytes[node.start_byte:node.end_byte].decode("utf-8", errors="replace")


def _ts_extract_func_name(node: Any, src_bytes: bytes) -> str:
    name_node = node.child_by_field_name("name")
    if name_node is not None:
        return _ts_node_text(name_node, src_bytes).strip()
    decl = node.child_by_field_name("declarator")
    if decl is not None:
        m = re.search(r"([A-Za-z_][A-Za-z0-9_]*)\s*\(", _ts_node_text(decl, src_bytes))
        if m:
            return m.group(1)
    # Arrow function assigned to variable: const foo = (...) => ...
    parent = getattr(node, "parent", None)
    if parent is not None and parent.type in ("variable_declarator", "pair", "assignment_expression"):
        p_name = parent.child_by_field_name("name") or parent.child_by_field_name("left")
        if p_name is not None:
            return _ts_node_text(p_name, src_bytes).strip()
    return f"fn_L{node.start_point[0] + 1}"


def _ts_extract_callee_name(call_node: Any, src_bytes: bytes) -> str:
    fn = call_node.child_by_field_name("function") or call_node.child_by_field_name("name")
    if fn is None and call_node.children:
        fn = call_node.children[0]
    if fn is None:
        return ""
    raw = _ts_node_text(fn, src_bytes).strip()
    if "." in raw:
        raw = raw.rsplit(".", 1)[-1]
    if "::" in raw:
        raw = raw.rsplit("::", 1)[-1]
    if "->" in raw:
        raw = raw.rsplit("->", 1)[-1]
    m = re.match(r"^([A-Za-z_][A-Za-z0-9_]*)$", raw)
    return m.group(1) if m else ""


def _analyze_with_tree_sitter(rel_path: str, ext: str, content: str) -> tuple[list[dict[str, Any]], list[dict[str, Any]], list[dict[str, Any]]]:
    """Return (functions_defined, raw_calls, nested_loop_hotspots) using real Tree-sitter AST."""
    parser = _get_ts_parser(ext)
    if parser is None:
        return [], [], []
    src_bytes = content.encode("utf-8", errors="replace")
    tree = parser.parse(src_bytes)
    funcs: list[dict[str, Any]] = []
    calls: list[dict[str, Any]] = []
    hotspots: list[dict[str, Any]] = []

    def walk(node: Any, cur_fn: str, loop_depth: int, fn_hotspot_recorded: set[str]) -> None:
        ntype = node.type
        next_fn = cur_fn
        next_depth = loop_depth
        if ntype in _TS_FUNC_TYPES:
            fname = _ts_extract_func_name(node, src_bytes)
            start_l = int(node.start_point[0]) + 1
            end_l = int(node.end_point[0]) + 1
            funcs.append({"name": fname, "file": rel_path, "start_line": start_l, "end_line": end_l, "ext": ext})
            next_fn = fname
            next_depth = 0
        elif ntype in _TS_LOOP_TYPES:
            next_depth = loop_depth + 1
            if next_depth >= 2 and cur_fn and cur_fn not in fn_hotspot_recorded:
                fn_hotspot_recorded.add(cur_fn)
                line_no = int(node.start_point[0]) + 1
                hotspots.append({
                    "file": rel_path,
                    "line": line_no,
                    "symbol": f"{cur_fn}()",
                    "chapter_id": "ch1",
                    "depth": next_depth,
                    "title": f"{cur_fn}() 存在 {next_depth} 层嵌套循环（{ext.upper()} AST · L{line_no}）",
                    "advice": "Tree-sitter AST 检出多层嵌套循环（可能达 O(N²) 或 O(N³)）：若内层在做查找或去重，考虑第 7 章先构建 HashMap/Set 降为 O(N+M)！",
                })
        elif ntype in _TS_CALL_TYPES and cur_fn:
            callee = _ts_extract_callee_name(node, src_bytes)
            if callee and len(callee) >= 2:
                calls.append({
                    "caller": cur_fn,
                    "caller_file": rel_path,
                    "callee": callee,
                    "line": int(node.start_point[0]) + 1,
                })

        for ch in node.children:
            walk(ch, next_fn, next_depth, fn_hotspot_recorded)

    walk(tree.root_node, "", 0, set())
    return funcs, calls, hotspots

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
    all_defined_funcs: dict[str, list[dict[str, Any]]] = {}
    all_raw_calls: list[dict[str, Any]] = []
    ts_used_files = 0

    for rel_path, content in sorted(files.items()):
        norm_path = rel_path.replace("\\", "/")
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
                    "file": norm_path,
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

        # Multi-language Tree-sitter AST analysis (Python/JS/TS/TSX/C/C++/Java/Go/Rust)
        ts_funcs, ts_calls, ts_hotspots = _analyze_with_tree_sitter(norm_path, ext, content)
        if ts_funcs or ts_calls or ts_hotspots:
            ts_used_files += 1
            for fn in ts_funcs:
                all_defined_funcs.setdefault(fn["name"], []).append(fn)
            all_raw_calls.extend(ts_calls)
            hotspots.extend(ts_hotspots)
            # Detect direct self-recursion across ALL Tree-sitter languages!
            rec_names = {c["caller"] for c in ts_calls if c["caller"] == c["callee"]}
            for fn in ts_funcs:
                if fn["name"] in rec_names and ("ch5", fn["start_line"] // 18) not in seen_buckets:
                    seen_buckets.add(("ch5", fn["start_line"] // 18))
                    anchors.append({
                        "file": norm_path,
                        "chapter_id": "ch5",
                        "chapter_short": "第5章",
                        "chapter_title": "树、二叉树与并查集",
                        "mapping_type": "true_underlying",
                        "symbol": f"{fn['name']}() · 递归调用栈 ({ext.upper()} AST)",
                        "start_line": fn["start_line"],
                        "end_line": min(len(lines), fn["end_line"]),
                        "hit_line": fn["start_line"],
                        "snippet": f"{fn['name']}(...)  // Tree-sitter AST 检出递归自调用",
                        "summary": "Tree-sitter 多语言 AST 检出直接递归调用，底层依赖系统调用栈（LIFO）保存返回地址与局部变量。",
                        "complexity": "空间复杂度至少为 O(递归最大深度)，需警惕无基线条件导致栈溢出。",
                        "future_repair": "若输入深度不受控，可改写为显式工作栈迭代或尾递归优化。",
                        "viz_id": "ch5",
                    })
                    chapter_counts["ch5"] += 1
        elif ext == "py":
            # Fallback to stdlib Python AST if Tree-sitter is not installed
            try:
                tree = ast.parse(content)
                for node in ast.walk(tree):
                    if isinstance(node, (ast.FunctionDef, ast.AsyncFunctionDef)):
                        fn_name = node.name
                        all_defined_funcs.setdefault(fn_name, []).append({
                            "name": fn_name, "file": norm_path, "start_line": node.lineno,
                            "end_line": getattr(node, "end_lineno", node.lineno + 10), "ext": "py",
                        })
                        for sub in ast.walk(node):
                            if isinstance(sub, ast.Call):
                                callee = ""
                                if isinstance(sub.func, ast.Name):
                                    callee = sub.func.id
                                elif isinstance(sub.func, ast.Attribute):
                                    callee = sub.func.attr
                                if callee:
                                    all_raw_calls.append({"caller": fn_name, "caller_file": norm_path, "callee": callee, "line": getattr(sub, "lineno", node.lineno)})
                        is_rec = any(
                            isinstance(sub, ast.Call)
                            and isinstance(sub.func, ast.Name)
                            and sub.func.id == fn_name
                            for sub in ast.walk(node)
                        )
                        if is_rec and ("ch5", node.lineno // 18) not in seen_buckets:
                            seen_buckets.add(("ch5", node.lineno // 18))
                            anchors.append({
                                "file": norm_path,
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

                        for child in ast.walk(node):
                            if isinstance(child, (ast.For, ast.While)):
                                has_inner = any(
                                    isinstance(inner, (ast.For, ast.While)) and inner is not child
                                    for inner in ast.walk(child)
                                )
                                if has_inner:
                                    hotspots.append({
                                        "file": norm_path,
                                        "line": child.lineno,
                                        "symbol": f"{fn_name}()",
                                        "chapter_id": "ch1",
                                        "title": f"{fn_name}() 存在嵌套循环结构（L{child.lineno}）",
                                        "advice": "检查内外层循环规模是否独立相乘（可能达到 O(N·M) 或 O(N²)），若内层是在查找匹配，考虑第 7 章先建 dict/set 降为 O(N+M)！",
                                    })
                                    break
            except SyntaxError:
                pass

    # Build Cross-File & Intra-Project Call Graph (top 50 deduplicated edges between defined project symbols)
    call_graph: list[dict[str, Any]] = []
    seen_edges: set[tuple[str, str, str, str]] = set()
    _trivial = {"get", "set", "add", "pop", "len", "str", "int", "list", "dict", "map", "filter", "push", "find", "init", "main"}
    for c in all_raw_calls:
        callee = c["callee"]
        if callee in _trivial or callee not in all_defined_funcs:
            continue
        targets = all_defined_funcs[callee]
        # Prefer cross-file target if available, else same-file definition
        target = next((t for t in targets if t["file"] != c["caller_file"]), targets[0])
        edge_key = (c["caller_file"], c["caller"], target["file"], callee)
        if edge_key in seen_edges:
            continue
        seen_edges.add(edge_key)
        call_graph.append({
            "caller": c["caller"],
            "caller_file": c["caller_file"],
            "callee": callee,
            "callee_file": target["file"],
            "cross_file": target["file"] != c["caller_file"],
            "line": c["line"],
        })
    call_graph.sort(key=lambda e: (0 if e["cross_file"] else 1, e["caller_file"], e["line"]))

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
    engine_info = get_ast_engine_info()
    return {
        "file_count": len(files),
        "total_lines": total_lines,
        "languages": lang_counts,
        "chapter_counts": chapter_counts,
        "matched_chapters": matched_chapters,
        "anchors": anchors,
        "hotspots": hotspots[:20],
        "call_graph": call_graph[:50],
        "ast_engine": engine_info["label"],
        "tree_sitter_files": ts_used_files,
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


def fetch_github_repo(repo_url: str, github_token: str = "") -> tuple[str, dict[str, str], str]:
    """Download public OR private (via optional PAT, never stored) GitHub repo ZIP archive."""
    m = re.search(r"github\.com/([A-Za-z0-9_.-]+)/([A-Za-z0-9_.-]+)", repo_url.strip())
    if not m:
        raise ValueError("请输入合法的 GitHub 仓库地址，例如 https://github.com/Galaxy-hub567/dio-lab-v12")
    owner, repo = m.group(1), m.group(2).removesuffix(".git")
    token = (github_token or "").strip()

    ctx = ssl.create_default_context()
    raw_zip = b""
    used_branch = "main"
    last_err: Exception | None = None

    if token:
        # Authenticated GitHub REST zipball endpoint supports both private & default-branch repos
        api_url = f"https://api.github.com/repos/{owner}/{repo}/zipball"
        req = urllib.request.Request(
            api_url,
            headers={
                "User-Agent": "Code408-Studio/4.0",
                "Authorization": f"Bearer {token}",
                "Accept": "application/vnd.github+json",
            },
        )
        try:
            with urllib.request.urlopen(req, timeout=30, context=ctx) as resp:
                raw_zip = resp.read(18 * 1024 * 1024)
                used_branch = "default (token)"
        except Exception as exc:
            last_err = exc

    if not raw_zip:
        for branch in ("main", "master"):
            zip_url = f"https://codeload.github.com/{owner}/{repo}/zip/refs/heads/{branch}"
            hdrs = {"User-Agent": "Code408-Studio/4.0"}
            if token:
                hdrs["Authorization"] = f"Bearer {token}"
            req = urllib.request.Request(zip_url, headers=hdrs)
            try:
                with urllib.request.urlopen(req, timeout=25, context=ctx) as resp:
                    raw_zip = resp.read(15 * 1024 * 1024)
                    used_branch = branch
                    break
            except Exception as exc:
                last_err = exc

    if not raw_zip:
        hint = "（若为私有仓库，请填写 GitHub Personal Access Token）" if not token else "（请检查 Token 权限是否含 repo read）"
        raise RuntimeError(f"下载 GitHub 仓库失败{hint}：{last_err}")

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


def analyze_git_diff(repo_dir: str, ref: str = "HEAD~1") -> dict[str, Any]:
    """Audit incremental git diff (working changes first, else last commit) for new 408 hotspots."""
    root = Path(repo_dir).expanduser().resolve()
    if not (root / ".git").exists():
        raise FileNotFoundError(f"目录不是有效 Git 仓库（缺少 .git）：{root}")

    creationflags = getattr(subprocess, "CREATE_NO_WINDOW", 0)

    def _run_git(args: list[str]) -> str:
        proc = subprocess.run(
            ["git", "-C", str(root), *args],
            capture_output=True,
            text=True,
            encoding="utf-8",
            errors="replace",
            timeout=15,
            creationflags=creationflags,
        )
        return proc.stdout if proc.returncode == 0 else ""

    diff_mode = "working_tree"
    diff_txt = _run_git(["diff", "-U0", "HEAD"])
    if not diff_txt.strip():
        diff_mode = f"{ref}..HEAD"
        diff_txt = _run_git(["diff", "-U0", ref, "HEAD"])
    if not diff_txt.strip():
        diff_mode = "latest_commit"
        diff_txt = _run_git(["show", "--format=", "-U0", "HEAD"])

    changed_files: dict[str, list[tuple[int, str]]] = {}
    cur_file = ""
    cur_line = 0
    added_total = 0
    removed_total = 0

    for raw in diff_txt.splitlines():
        if raw.startswith("+++ b/"):
            cur_file = raw[6:].strip()
            continue
        if raw.startswith("@@ "):
            m = re.search(r"\+(\d+)", raw)
            cur_line = int(m.group(1)) if m else 1
            continue
        if raw.startswith("+") and not raw.startswith("+++"):
            added_total += 1
            if cur_file and Path(cur_file).suffix.lower() in SCAN_EXTS:
                changed_files.setdefault(cur_file, []).append((cur_line, raw[1:]))
            cur_line += 1
        elif raw.startswith("-") and not raw.startswith("---"):
            removed_total += 1

    alerts: list[dict[str, Any]] = []
    # Run full AST analysis on touched files and keep hotspots/anchors intersecting added lines!
    touched_contents: dict[str, str] = {}
    for rel in list(changed_files.keys())[:25]:
        fp = root / rel
        if fp.is_file() and fp.stat().st_size <= MAX_FILE_BYTES:
            try:
                touched_contents[rel] = fp.read_text(encoding="utf-8", errors="replace")
            except Exception:
                pass

    if touched_contents:
        full_rep = analyze_files_for_408(touched_contents)
        added_line_sets = {f: {ln for ln, _ in items} for f, items in changed_files.items()}
        for h in full_rep.get("hotspots", []):
            ls = added_line_sets.get(h["file"], set())
            if any(abs(h["line"] - x) <= 15 for x in ls):
                alerts.append({
                    "severity": "warn",
                    "kind": "nested_loop",
                    "file": h["file"],
                    "line": h["line"],
                    "chapter_id": "ch1",
                    "title": f"新增/修改代码涉及多层嵌套循环：{h['title']}",
                    "advice": h["advice"],
                })
        for a in full_rep.get("anchors", []):
            ls = added_line_sets.get(a["file"], set())
            if any(a["start_line"] <= x <= a["end_line"] for x in ls):
                alerts.append({
                    "severity": "info",
                    "kind": "anchor",
                    "file": a["file"],
                    "line": a["hit_line"],
                    "chapter_id": a["chapter_id"],
                    "title": f"{a['chapter_short']} · {a['symbol']}",
                    "advice": f"{a['complexity']} 建议：{a['future_repair']}",
                })

    return {
        "repo": str(root),
        "diff_mode": diff_mode,
        "changed_files": sorted(changed_files.keys()),
        "added_lines": added_total,
        "removed_lines": removed_total,
        "alert_count": len(alerts),
        "alerts": alerts[:30],
        "ast_engine": get_ast_engine_info()["label"],
    }
