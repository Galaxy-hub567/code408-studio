/**
 * Browser-side Universal Project -> 408 Data Structures Static Analyzer
 * Enables importing ANY GitHub repo, local folder upload, or code snippet directly
 * on the permanent Netlify HTTPS deployment even without a backend server!
 */
import type { CodeAnchor, ProjectHotspot } from '../types';

const CH_META: Record<string, [string, string]> = {
  ch1: ['第1章', '绪论与复杂度'],
  ch2: ['第2章', '线性表与双链表'],
  ch3: ['第3章', '栈、队列与数组'],
  ch4: ['第4章', '串与模式匹配'],
  ch5: ['第5章', '树、二叉树与并查集'],
  ch6: ['第6章', '图与图遍历'],
  ch7: ['第7章', '查找（B+树/散列）'],
  ch8: ['第8章', '排序、堆与外排'],
};

interface Rule {
  ch: string;
  mapType: 'true_underlying' | 'conceptual_analogy';
  label: string;
  re: RegExp;
  summary: string;
  complexity: string;
  repair: string;
}

const RULES: Rule[] = [
  {
    ch: 'ch2', mapType: 'true_underlying', label: 'OrderedDict / 双向链表 LRU',
    re: /\b(OrderedDict|move_to_end|popitem\s*\(\s*last\s*=\s*False|LinkedList|prior\s*=|prev\s*=)/i,
    summary: '散列表 + 双向链表组合实现 O(1) 访问更新与最老表头淘汰（经典 LRU 缓存）。',
    complexity: '查找、移动节点与淘汰表头全部 O(1)。',
    repair: '多实例扩容时可抽象迁移至 Redis LRU 缓存。',
  },
  {
    ch: 'ch3', mapType: 'true_underlying', label: 'deque / 队列滑窗操作',
    re: /\b(deque\s*\(|popleft\s*\(|appendleft\s*\(|Queue\s*\(|LifoQueue|\.shift\s*\(\))/i,
    summary: '使用队列或双端队列维护 FIFO 缓冲 / 滑动窗口，避免顺序表头部删除搬移。',
    complexity: '双端队列头尾操作均摊 O(1)；若数组 shift()/pop(0) 会退化 O(N)。',
    repair: '高并发队列可升级为环形队列或消息队列。',
  },
  {
    ch: 'ch3', mapType: 'conceptual_analogy', label: '栈操作 / Undo-Redo / 标签解析',
    re: /\b(undo_stack|redo_stack|stack\.push|stack\.pop|stack\.append|HTMLParser|handle_starttag)\b/,
    summary: '利用 LIFO 栈结构维护嵌套配对、撤销重做历史或状态回溯。',
    complexity: '入栈/出栈 O(1)，空间取决于最大嵌套深度。',
    repair: '建议限制历史栈上限避免长会话内存膨胀。',
  },
  {
    ch: 'ch4', mapType: 'conceptual_analogy', label: '串模式匹配 / 子串全文扫描',
    re: /(\.find\s*\(|\.indexOf\s*\(|\.includes\s*\(|re\.compile|LIKE\s+['"]%|KMP|nextval)/,
    summary: '执行模式串定位、正则匹配或通配符扫描，对应第 4 章串匹配与词索引表。',
    complexity: '单篇近似 O(L)；放在遍历所有文档外循环内则 O(N·L)。',
    repair: '文本总量增长后应建倒排词索引（严书 4.4.2）或 Trie 前缀树。',
  },
  {
    ch: 'ch5', mapType: 'conceptual_analogy', label: '树结构 / DOM / AST / 并查集',
    re: /\b(nh3\.clean|ElementTree|BeautifulSoup|ast\.parse|children|lchild|rchild|TreeNode|parent_id|DisjointSet)\b/,
    summary: '将层级文档、语法或目录解析为多叉树/二叉树并执行先序/后序遍历或裁剪。',
    complexity: '遍历每个节点一次 O(节点数)，递归栈深 O(树高)。',
    repair: '深层树注意栈溢出风险；并查集配合按秩合并与路径压缩。',
  },
  {
    ch: 'ch6', mapType: 'true_underlying', label: '图遍历 BFS / DFS / 防环 visited',
    re: /\b(visited|seen\.add|adjacency|neighbors|dijkstra|topological|indegree|shortest_path|graph)\b/i,
    summary: '使用队列/递归配合 visited/seen 标记遍历图结构并破除有向环防止死循环。',
    complexity: '邻接表下时间与空间复杂度均为 O(|V| + |E|)。',
    repair: 'BFS 务必在入队前标记 visited 杜绝同一节点重复入队。',
  },
  {
    ch: 'ch7', mapType: 'true_underlying', label: 'SQL B+ 树索引 / 唯一约束',
    re: /\b(CREATE\s+(?:UNIQUE\s+)?INDEX|Index\s*\(|EXPLAIN\s+QUERY\s+PLAN|unique\s*=\s*True|index\s*=\s*True)\b/i,
    summary: '建立数据库唯一/复合 B+ 树索引，利用矮胖多路树与叶子链表加速点查与范围查。',
    complexity: '最左前缀命中 O(log_m N)，免全表扫描。',
    repair: '配合 EXPLAIN 验证高频 WHERE 与 ORDER BY 命中索引。',
  },
  {
    ch: 'ch7', mapType: 'true_underlying', label: '散列表（Hash Table）/ 二分查找',
    re: /\b(defaultdict|Counter\s*\(|new\s+Map\s*\(|new\s+Set\s*\(|HashMap|HashSet|bisect_left|binary_search|set\s*\()/,
    summary: '利用散列表实现平均 O(1) 查重与归桶计数，或在有序数组上做 O(log N) 折半查找。',
    complexity: '哈希表平均 O(1)；二分查找 O(log₂ N)。',
    repair: '避免在热循环里对数组做线性 includes/in 查找，提前转 Set/Map。',
  },
  {
    ch: 'ch8', mapType: 'true_underlying', label: '排序稳定性 / 小顶堆 Top-K / 流式外排',
    re: /\b(heapq|nlargest|nsmallest|\.sort\s*\(|sorted\s*\(|StreamingResponse|mergeSort|quickSort)\b/,
    summary: '执行 Timsort/多键稳定排序、小顶堆 Top-K 筛选或流式分批输出。',
    complexity: '全排序 O(N log N)；小顶堆 Top-K 仅 O(N log K) 空间 O(K)。',
    repair: '分页排序末尾加唯一键 id 防漂移；大样本 Top-K 用小顶堆。',
  },
  {
    ch: 'ch1', mapType: 'true_underlying', label: '全量加载与内存切片复杂度热点',
    re: /(\.all\s*\(\)|\[\s*offset\s*:|StringIO\s*\(\)|fetchall\s*\(\))/,
    summary: '一次性拉取全表记录进内存过滤排序后再切片，是第 1 章时空复杂度权衡现场。',
    complexity: '耗时与内存随总行数 N 增长 O(N log N)，即使只返回少量记录。',
    repair: '突破拐点后下推 SQL LIMIT/OFFSET 或改用游标流式分批。',
  },
];

function guessSymbol(lines: string[], lineNo: number): string {
  for (let i = Math.min(lineNo - 1, lines.length - 1); i >= Math.max(0, lineNo - 45); i--) {
    const m = lines[i].match(/(?:def|class|function)\s+([A-Za-z_$][\w$]*)|(?:const|let)\s+([A-Za-z_$][\w$]*)\s*=\s*(?:async\s*)?\(/);
    if (m) return `${m[1] || m[2]}()`;
  }
  return `L${lineNo}`;
}

export function analyzeFilesClientSide(files: Record<string, string>) {
  const anchors: CodeAnchor[] = [];
  const chapter_counts: Record<string, number> = { ch1: 0, ch2: 0, ch3: 0, ch4: 0, ch5: 0, ch6: 0, ch7: 0, ch8: 0 };
  const languages: Record<string, number> = {};
  const hotspots: ProjectHotspot[] = [];
  let total_lines = 0;

  for (const [rel, content] of Object.entries(files).sort()) {
    const lines = content.split(/\r?\n/);
    total_lines += lines.length;
    const ext = rel.split('.').pop()?.toLowerCase() || 'txt';
    languages[ext] = (languages[ext] || 0) + 1;
    const seen = new Set<string>();

    for (let i = 0; i < lines.length; i++) {
      const raw = lines[i];
      const tr = raw.trim();
      if (!tr || tr.startsWith('#') || tr.startsWith('//') || tr.startsWith('*')) continue;
      for (const rule of RULES) {
        if (!rule.re.test(raw)) continue;
        const bkey = `${rule.ch}:${Math.floor((i + 1) / 18)}`;
        if (seen.has(bkey)) continue;
        seen.add(bkey);
        const [shortT, fullT] = CH_META[rule.ch];
        const sym = guessSymbol(lines, i + 1);
        anchors.push({
          file: rel,
          chapter_id: rule.ch,
          chapter_short: shortT,
          chapter_title: fullT,
          mapping_type: rule.mapType,
          symbol: `${sym} · ${rule.label}`,
          start_line: Math.max(1, i - 2),
          end_line: Math.min(lines.length, i + 13),
          snippet: tr.slice(0, 120),
          summary: rule.summary,
          complexity: rule.complexity,
          future_repair: rule.repair,
          viz_id: rule.ch,
        });
        chapter_counts[rule.ch] = (chapter_counts[rule.ch] || 0) + 1;
      }
    }
  }

  anchors.sort((a, b) => (a.chapter_id || '').localeCompare(b.chapter_id || '') || a.file.localeCompare(b.file) || a.start_line - b.start_line);

  return {
    file_count: Object.keys(files).length,
    total_lines,
    languages,
    chapter_counts,
    matched_chapters: Object.entries(chapter_counts).filter(([, v]) => v > 0).map(([k]) => k),
    anchors: anchors.slice(0, 120),
    hotspots,
  };
}

const ALLOWED_EXT = /\.(py|ts|tsx|js|jsx|c|cpp|h|java|go|rs|sql)$/i;
const SKIP_PATH = /(node_modules|\.git|__pycache__|dist\/|build\/|\.min\.|package-lock|pnpm-lock)/i;

export async function fetchPublicGitHubRepoClient(repoUrl: string): Promise<{ name: string; label: string; files: Record<string, string> }> {
  const m = repoUrl.trim().match(/github\.com\/([A-Za-z0-9_.-]+)\/([A-Za-z0-9_.-]+)/);
  if (!m) throw new Error('请输入合法的 GitHub 公开仓库地址，如 https://github.com/Galaxy-hub567/dio-lab-v12');
  const owner = m[1];
  const repo = m[2].replace(/\.git$/, '');

  let treeJson: any = null;
  let branch = 'main';
  for (const br of ['main', 'master']) {
    const r = await fetch(`https://api.github.com/repos/${owner}/${repo}/git/trees/${br}?recursive=1`);
    if (r.ok) {
      treeJson = await r.json();
      branch = br;
      break;
    }
  }
  if (!treeJson || !Array.isArray(treeJson.tree)) {
    throw new Error('读取 GitHub 仓库文件树失败（请确认仓库为公开仓库，或稍后再试）');
  }

  const candidates = treeJson.tree
    .filter((item: any) => item.type === 'blob' && ALLOWED_EXT.test(item.path) && !SKIP_PATH.test(item.path) && (item.size || 0) > 20 && (item.size || 0) < 140000)
    .sort((a: any, b: any) => {
      const prio = (p: string) => (/(app|src|backend|core|scripts|model|service|main)/i.test(p) ? 0 : 1);
      return prio(a.path) - prio(b.path) || a.path.length - b.path.length;
    })
    .slice(0, 24);

  const files: Record<string, string> = {};
  await Promise.all(
    candidates.map(async (item: any) => {
      try {
        const rawRes = await fetch(`https://raw.githubusercontent.com/${owner}/${repo}/${branch}/${item.path}`);
        if (rawRes.ok) {
          files[item.path] = await rawRes.text();
        }
      } catch {}
    })
  );

  if (Object.keys(files).length === 0) {
    throw new Error('未能从该仓库读取到源码文件（可能受 GitHub 频率限制或无支持的语言文件）。');
  }

  return { name: `${owner}/${repo}`, label: `https://github.com/${owner}/${repo} (${branch})`, files };
}
