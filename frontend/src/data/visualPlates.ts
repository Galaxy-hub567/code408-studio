export interface PlateHotspot {
  id: string;
  label: string;
  /** Percentage position (0-100) on the 16:9 visual plate */
  x: number;
  y: number;
  title: string;
  detail: string;
  exam_tip?: string;
  code_hint?: string;
}

export interface PlateQuiz {
  question: string;
  options: string[];
  answer_index: number;
  explain: string;
}

export interface VisualPlate {
  id: string;
  chapter_id: string;
  src: string;
  title: string;
  subtitle: string;
  tags: string[];
  caption: string;
  featured?: boolean;
  hotspots: PlateHotspot[];
  mini_quiz: PlateQuiz;
}

export const VISUAL_PLATES: VisualPlate[] = [
  // Chapter 1
  {
    id: 'ch1_complexity_curves',
    chapter_id: 'ch1',
    src: '/visuals/ch1_complexity_curves.webp',
    title: '大 O 时间复杂度增长曲线与规模拐点',
    subtitle: '直观对比 O(1)、O(log n)、O(n)、O(n log n) 与 O(n²) 在 N = 10,000 时的量级鸿沟',
    tags: ['王道 1.2', '规模拐点', '算法评估'],
    caption: '当数据量 N 跨过万级拐点时，O(log n) 仅需约 13 次比较，而 O(n²) 会暴涨至 1 亿次操作——这是工程架构必须升级数据结构的数学根源。',
    featured: true,
    hotspots: [
      {
        id: 'h1',
        label: '1',
        x: 68,
        y: 26,
        title: 'O(n²) 平方阶悬崖（N=10,000 达 1 亿次）',
        detail: '嵌套双层循环（如未建索引的关联匹配、冒泡/简单选择排序）在 N 翻 10 倍时耗时暴涨 100 倍。',
        exam_tip: '408 必记排序：O(1) < O(log n) < O(n) < O(n log n) < O(n²) < O(2ⁿ) < O(n!)。',
        code_hint: 'D.I.O catalog.py 中若对 N 篇文章与 M 个标签做嵌套全表扫描就会逼近 O(N·M)。',
      },
      {
        id: 'h2',
        label: '2',
        x: 68,
        y: 74,
        title: 'O(log n) 对数阶奇迹（万级仅 13 次）',
        detail: '折半查找、AVL 树、B+ 树每步把搜索空间砍掉一半（或 1/m），数据翻 1000 倍只多 10 步。',
        exam_tip: '只要循环变量按倍增/折半变化（i *= 2），时间复杂度即为 O(log₂n)。',
        code_hint: 'SQLite B+ 树索引单次点查只需 2~3 次页读取。',
      },
      {
        id: 'h3',
        label: '3',
        x: 52,
        y: 58,
        title: 'O(n) 与 O(n log n) 工程常用甜点区',
        detail: '一次线性扫描为 O(n)，高效排序（快排/归并/堆排/Timsort）为 O(n log n)，能轻松扛住十万级内存处理。',
        exam_tip: '大 O 只保留最高阶项且忽略常数系数，但小规模 N 时常数因子同样影响真实耗时。',
      },
    ],
    mini_quiz: {
      question: '看图判断：当数据量从 N=1,000 扩增 10 倍到 N=10,000 时，O(n²) 算法的运算量大约变为原来的多少倍？',
      options: ['约 10 倍', '约 20 倍', '约 100 倍', '约 3.3 倍'],
      answer_index: 2,
      explain: '10² = 100 倍！这就是为何数据量一大，O(n²) 会瞬间把接口拖死，必须用 O(n log n) 或 O(log n) 结构替代。',
    },
  },
  {
    id: 'ch1_memory_hierarchy',
    chapter_id: 'ch1',
    src: '/visuals/ch1_memory_hierarchy.webp',
    title: '计算机存储层次与 I/O 延迟瓶颈',
    subtitle: 'CPU 缓存 (1 ns) → 主内存 RAM (100 ns) → SSD 磁盘页 (100,000 ns)',
    tags: ['存储局部性', '磁盘 I/O', '数据库设计'],
    caption: '内存顺序表吃满 CPU 缓存行局部性，而磁盘数据库必须靠矮胖的 B+ 树将 100,000 ns 级随机磁盘读压到 2~3 次。',
    hotspots: [
      {
        id: 'h1',
        label: '1',
        x: 34,
        y: 32,
        title: 'CPU 缓存 L1/L2（约 1 ns）',
        detail: 'CPU 每次读取连续 64 字节缓存行，顺序表/数组天然命中空间局部性，实际遍历速度远快于同为 O(n) 的链表。',
        exam_tip: '408 强调“逻辑结构相同，存储结构不同，访问效率天差地别”。',
      },
      {
        id: 'h2',
        label: '2',
        x: 34,
        y: 55,
        title: '主内存 RAM（约 100 ns）',
        detail: 'Python dict 散列表、OrderedDict LRU 双向链表、deque 滑窗全部常驻内存，微秒内完成。',
        exam_tip: '内存中可频繁指针跳转，但断电易失，需要磁盘数据库兜底持久化。',
      },
      {
        id: 'h3',
        label: '3',
        x: 34,
        y: 78,
        title: '磁盘页 SSD（约 100,000 ns，慢 1000 倍）',
        detail: '磁盘按 4KB 页批量读写，红黑树太高会触发 20 次磁盘 I/O，所以 SQLite/MySQL 一律选矮胖的 B+ 树。',
        exam_tip: 'B+ 树高仅 3 层即可索引千万级记录，把磁盘 I/O 死死锁在 3 次以内。',
      },
    ],
    mini_quiz: {
      question: '看图思考：为什么数据库（SQLite/MySQL）宁可用 B+ 树而不用内存里很快的红黑树做磁盘索引？',
      options: ['红黑树不能范围查询', 'B+ 树多路矮胖，可大幅减少 100,000 ns 级磁盘页 I/O 次数', '红黑树无法插入新节点', 'B+ 树不需要内存'],
      answer_index: 1,
      explain: '单次磁盘 I/O 比内存慢约 1000 倍。B+ 树单页能放上百个导航键，树高只有 2~3 层，大幅压缩磁盘读次数。',
    },
  },

  // Chapter 2
  {
    id: 'ch2_array_vs_linked_list',
    chapter_id: 'ch2',
    src: '/visuals/ch2_array_vs_linked_list.webp',
    title: '顺序表连续内存 vs 单链表指针断链重接',
    subtitle: 'O(1) 随机存取 + O(n) 移位插入 vs O(1) 指针改写',
    tags: ['王道 2.2-2.3', '地址映射', '指针操作'],
    caption: '顺序表靠 LOC(a_i) = LOC(a_0) + i·L 实现 O(1) 定位但插入需整体后移；链表牺牲随机访问换取任意位置的 O(1) 断链重接。',
    featured: true,
    hotspots: [
      {
        id: 'h1',
        label: '1',
        x: 50,
        y: 30,
        title: '顺序表插入的 O(n) 后移代价',
        detail: '要在下标 2 插入新元素，必须先把下标 2..4 的元素从后往前依次右移一格，平均移动 n/2 次。',
        exam_tip: '王道必考公式：长度为 n 的顺序表，等概率插入平均移动 n/2 次，删除平均移动 (n-1)/2 次。',
      },
      {
        id: 'h2',
        label: '2',
        x: 52,
        y: 74,
        title: '单链表断链重接的铁律顺序',
        detail: '先让新节点 next 指向后继 `s->next = p->next`，再让前驱指向新节点 `p->next = s`，顺序写反会直接丢失整条后半链表！',
        exam_tip: '给定前驱指针 p 时插入仅 O(1)；但若只给序号 i，仍需 O(n) 从头走到第 i-1 个节点。',
      },
    ],
    mini_quiz: {
      question: '看图核对：在单链表节点 p 之后插入新节点 s，正确的指针赋值顺序是？',
      options: ['先 p->next = s; 再 s->next = p->next;', '先 s->next = p->next; 再 p->next = s;', '两者顺序无所谓', '需要移动后续所有节点'],
      answer_index: 1,
      explain: '必须先让 s 接住原来的后继（s->next = p->next），再改 p->next = s；否则原来的后继地址会立刻丢失！',
    },
  },
  {
    id: 'ch2_lru_hash_doubly_linked',
    chapter_id: 'ch2',
    src: '/visuals/ch2_lru_hash_doubly_linked.webp',
    title: 'O(1) LRU 缓存：哈希表 + 双向链表 4 指针重连',
    subtitle: '对应 D.I.O WAF 中间件 middleware_security.py 真实 OrderedDict 实现',
    tags: ['OrderedDict', '双向链表', 'D.I.O 真源码'],
    caption: '哈希表提供 O(1) 键定位直达节点，双向链表用 4 步指针改写完成 move_to_end() 与队尾淘汰，是高频 408 与大厂面试双王牌。',
    hotspots: [
      {
        id: 'h1',
        label: '1',
        x: 20,
        y: 52,
        title: '哈希表提供 O(1) 直达节点指针',
        detail: '单靠链表找 IP_B 需要 O(n) 扫描；外挂哈希表直接存 key → node_ptr，一步直达目标节点。',
        exam_tip: '双结构复合是工程常态：哈希解决“查得快”，双向链表解决“挪得快、删得快”。',
        code_hint: 'D.I.O middleware_security.py 用 OrderedDict 底层 C 实现此结构。',
      },
      {
        id: 'h2',
        label: '2',
        x: 55,
        y: 44,
        title: '命中前移：为什么必须是“双向”链表？',
        detail: '要把中间节点 IP_B 摘出来挪到表头，必须立刻拿到它的前驱节点以缝合左右断点——单链表拿不到前驱！',
        exam_tip: '双向链表删除已知节点 p 仅需 O(1)：p->prior->next = p->next; p->next->prior = p->prior;。',
      },
      {
        id: 'h3',
        label: '3',
        x: 86,
        y: 56,
        title: '表尾哨兵 O(1) 淘汰最久未用 IP',
        detail: '缓存满容时直接 popitem(last=False) 踢掉最老节点，防止恶意扫描把服务器内存打爆。',
        exam_tip: '带头尾哨兵节点可彻底消除空表和首尾边界的 if 特判。',
      },
    ],
    mini_quiz: {
      question: '看图思考：D.I.O 安全限流 LRU 为什么不能用“哈希表 + 单链表”实现 O(1) 命中前移？',
      options: ['单链表不能存字符串', '单链表拿到目标节点后无法 O(1) 找到其前驱节点来断链', '哈希表只能指向双向链表', '单链表无法插入表头'],
      answer_index: 1,
      explain: '将中间节点摘除必须修改其前驱节点的 next 指针；单链表找不到前驱，只能 O(n) 从头遍历，因此必须用双向链表！',
    },
  },

  // Chapter 3
  {
    id: 'ch3_stack_lifo_frames',
    chapter_id: 'ch3',
    src: '/visuals/ch3_stack_lifo_frames.webp',
    title: 'LIFO 递归调用栈帧与 O(n) 括号嵌套匹配',
    subtitle: '理解函数递归压栈/退栈机制与语法括号配对状态机',
    tags: ['王道 3.1/3.3', '栈帧 LIFO', '表达式求值'],
    caption: '每次递归调用都会压入一层包含局部参数与返回地址的栈帧；括号匹配利用“最近未匹配左括号最先被闭合”的 LIFO 本质。',
    featured: true,
    hotspots: [
      {
        id: 'h1',
        label: '1',
        x: 25,
        y: 44,
        title: '递归调用栈帧（后进先出）',
        detail: '每深入一层递归就压入一个含局部变量与返回地址的栈帧；递归过深会触发 StackOverflowError / RecursionError。',
        exam_tip: 'n 个元素按序入栈，合法出栈序列总数是卡特兰数 C(2n,n)/(n+1)。',
      },
      {
        id: 'h2',
        label: '2',
        x: 74,
        y: 48,
        title: '括号匹配 O(n) 线性校验',
        detail: '遇左括号入栈，遇右括号与栈顶比对并出栈；扫描结束且栈为空才算完全合法。',
        exam_tip: '所有 3 种失败情形：栈空遇右括号、类型不匹配、扫完后栈非空。',
      },
    ],
    mini_quiz: {
      question: '看图自测：扫描完整个括号序列后，若中途从未配对出错，但此时辅助栈仍非空，说明什么？',
      options: ['括号完全合法', '存在多余未闭合的左括号', '存在多余的右括号', '发生了栈溢出'],
      answer_index: 1,
      explain: '左括号入栈、右括号消耗栈顶。扫描完还有剩余元素，说明有左括号一直没等到对应的右括号！',
    },
  },
  {
    id: 'ch3_circular_queue_sliding_window',
    chapter_id: 'ch3',
    src: '/visuals/ch3_circular_queue_sliding_window.webp',
    title: '循环队列取模环 & deque 60 秒滑窗限流器',
    subtitle: '队空/队满判定 (rear+1)%N 与 D.I.O 请求限流双端队列',
    tags: ['循环队列', 'deque 滑窗', 'D.I.O 真源码'],
    caption: '循环队列通过取模消除假溢出；D.I.O 安全中间件则用 deque 两端 O(1) 进出维护 60 秒实时请求滑窗。',
    hotspots: [
      {
        id: 'h1',
        label: '1',
        x: 26,
        y: 52,
        title: '牺牲 1 个单元区分队空与队满',
        detail: '队空条件 front == rear；队满条件 (rear + 1) % N == front；队长公式 (rear - front + N) % N。',
        exam_tip: '王道超级高频考题！记住分子一定要加 N 再取模，防止 rear < front 出现负数。',
      },
      {
        id: 'h2',
        label: '2',
        x: 74,
        y: 54,
        title: 'deque 60 秒滑动窗口限流',
        detail: '新请求时间戳从右端 append O(1) 进入；超过 60 秒的旧时间戳从左端 popleft O(1) 弹出，均摊总耗时 O(1)。',
        exam_tip: '若用 Python 普通 list.pop(0) 代替 deque.popleft()，每次弹出都要整体左移退化为 O(n)！',
        code_hint: 'D.I.O middleware_security.py 限流器直接用 collections.deque。',
      },
    ],
    mini_quiz: {
      question: '看图计算：容量为 N=8 的循环队列中，front=5、rear=2，当前队列里有多少个元素？',
      options: ['3 个', '5 个', '6 个', '2 个'],
      answer_index: 1,
      explain: '代入公式 (rear - front + N) % N = (2 - 5 + 8) % 8 = 5 个元素！',
    },
  },

  // Chapter 4
  {
    id: 'ch4_kmp_next_jump',
    chapter_id: 'ch4',
    src: '/visuals/ch4_kmp_next_jump.webp',
    title: 'KMP 字符串匹配与 next[] 最长相等前后缀跳转',
    subtitle: '主串指针 i 永不回溯，失配时模式串按 next[j] 一步滑移对齐',
    tags: ['王道 4.2', 'next / nextval', 'O(n+m)'],
    caption: 'KMP 的灵魂在于复用已经匹配过的局部前缀信息：主串 i 稳步前进，模式串 j 直接跳到最长相等前后缀之后继续比对。',
    featured: true,
    hotspots: [
      {
        id: 'h1',
        label: '1',
        x: 61,
        y: 26,
        title: '主串指针 i 永不回溯',
        detail: '朴素 BF 算法失配时 i 要倒回重试，最坏 O(nm)；KMP 让主串指针 i 只进不退，总比较降为 O(n+m)。',
        exam_tip: '408 必考手算：位序从 1 开始时，next[1] 恒为 0，next[2] 恒为 1。',
      },
      {
        id: 'h2',
        label: '2',
        x: 56,
        y: 54,
        title: 'next[6] = 4 精准滑移对齐',
        detail: '已匹配段 "ABABA" 的最长相等真前后缀是 "ABA"（长 3），因此直接令 j = 3 + 1 = 4，把前缀滑到后缀正下方！',
        exam_tip: '若模式串 p[j] == p[next[j]]，继续比较必再失配，所以改进出 nextval[] 一步跳到底。',
      },
    ],
    mini_quiz: {
      question: '看图秒答：下标从 1 开始的模式串 "ABABAB"，在 j=6 处失配后，已匹配前缀 "ABABA" 的最长相等真前后缀长度是？',
      options: ['1 ("A")', '2 ("AB")', '3 ("ABA")', '4 ("ABAB")'],
      answer_index: 2,
      explain: '"ABABA" 的真前缀 "ABA" 与真后缀 "ABA" 相等且长度为 3，因此 next[6] = 3 + 1 = 4！',
    },
  },
  {
    id: 'ch4_inverted_index_vs_like',
    chapter_id: 'ch4',
    src: '/visuals/ch4_inverted_index_vs_like.webp',
    title: 'SQL LIKE 全表扫描 O(N) vs 倒排词索引 O(1) 定位',
    subtitle: 'D.I.O 长文博客检索从线性扫表向 v1.4 FTS5 / 倒排索引演进',
    tags: ['倒排索引', '架构演进', 'LIKE 瓶颈'],
    caption: '前导通配符 LIKE 无法走 B+ 树前缀有序性而退化为 O(N) 扫表；建立「词项 → 有序文档倒排链」后实现毫秒级全文直达。',
    hotspots: [
      {
        id: 'h1',
        label: '1',
        x: 24,
        y: 52,
        title: '前导 % 导致 B+ 树索引彻底失效',
        detail: 'B+ 树按字符串从左到右字典序排列，LIKE "%多巴胺%" 左边不确定，SQLite 只能逐行扫描整张表正文。',
        exam_tip: '实时实验台里亲手跑第 3 个 SQL 预设就能看到 SCAN catalog_items！',
      },
      {
        id: 'h2',
        label: '2',
        x: 74,
        y: 52,
        title: '倒排索引：词项字典 → 有序文档链',
        detail: '入库时预先分词，把「词 → [文档ID列表]」存进哈希/B+ 树字典；多词查询只需对两条有序倒排链做双指针归并求交集。',
        exam_tip: '这正是 Elasticsearch 与 SQLite FTS5 全文检索引擎的核心底层结构。',
      },
    ],
    mini_quiz: {
      question: '看图对比：以下哪条 SQL 无法利用 B+ 树索引，会退化为左侧的 O(N) 全表扫描？',
      options: ["WHERE key = 'blog:adhd'", "WHERE title LIKE 'ADHD%'", "WHERE summary LIKE '%多巴胺%'", 'WHERE id = 12'],
      answer_index: 2,
      explain: "以 '%' 开头的前导通配符破坏了 B+ 树最左前缀有序性，只能逐行全表扫描！",
    },
  },

  // Chapter 5
  {
    id: 'ch5_tree_traversals_dom',
    chapter_id: 'ch5',
    src: '/visuals/ch5_tree_traversals_dom.webp',
    title: '二叉树四种遍历路径与 HTML DOM 树安全剪枝',
    subtitle: '先序 / 中序 / 后序 / 层序遍历 + D.I.O nh3 净化器剪除 <script> 子树',
    tags: ['王道 5.3', 'DOM 树剪枝', 'D.I.O 真源码'],
    caption: '所有 HTML 文档本质都是多叉树：nh3 净化器按树遍历递归检查节点白名单，遇危险标签直接 O(N) 原地剪枝。',
    featured: true,
    hotspots: [
      {
        id: 'h1',
        label: '1',
        x: 26,
        y: 48,
        title: '先/中/后序确定唯一二叉树铁律',
        detail: '先序+中序、后序+中序、层序+中序均可唯一确定一棵二叉树；但“先序+后序”绝对不能唯一确定！',
        exam_tip: '408 年年必考：中序遍历用来切分左右子树，没有中序就分不清单分支是左还是右。',
      },
      {
        id: 'h2',
        label: '2',
        x: 76,
        y: 62,
        title: 'DOM 树白名单安全剪枝（防 XSS）',
        detail: '遇到不在白名单的 <script> 节点直接剪断父边，整棵危险子树一次性丢弃，时间复杂度 O(N)。',
        code_hint: 'D.I.O catalog.py 使用 nh3 库对用户富文本做 DOM 树净化。',
      },
    ],
    mini_quiz: {
      question: '看图回忆 408 铁律：已知哪两种遍历序列「无法」唯一确定一棵二叉树？',
      options: ['先序 + 中序', '后序 + 中序', '先序 + 后序', '层序 + 中序'],
      answer_index: 2,
      explain: '必须包含中序遍历来划分左右子树！仅给先序与后序无法区分单孩子节点是左孩子还是右孩子。',
    },
  },
  {
    id: 'ch5_huffman_and_dsu',
    chapter_id: 'ch5',
    src: '/visuals/ch5_huffman_and_dsu.webp',
    title: '哈夫曼最优编码树 (最小 WPL) 与并查集路径压缩',
    subtitle: '权值越大越靠近根的前缀编码 + 扁平化近 O(1) 连通性查询',
    tags: ['王道 5.5', '哈夫曼 WPL', '并查集压缩'],
    caption: '哈夫曼树每次合并最小两棵子树使带权路径长度 WPL 最小；并查集通过路径压缩把高瘦链拍平为星形结构。',
    hotspots: [
      {
        id: 'h1',
        label: '1',
        x: 26,
        y: 48,
        title: '哈夫曼 WPL 速算秘诀',
        detail: 'WPL = 所有叶节点「权值 × 路径长」之和 = 所有非叶内部节点权值之和（100 + 55 + 25 = 180）！',
        exam_tip: '有 n 个叶子的哈夫曼树总结点数为 2n - 1，且不存在度为 1 的节点。',
      },
      {
        id: 'h2',
        label: '2',
        x: 76,
        y: 52,
        title: '并查集路径压缩 + 按秩合并',
        detail: 'Find(x) 回溯时顺手把沿途所有节点直接挂到根下，使单次查/并均摊复杂度降至近常数 O(α(n))。',
        exam_tip: 'Kruskal 最小生成树算法判断是否成环，底层用的正是并查集！',
      },
    ],
    mini_quiz: {
      question: '看左侧哈夫曼树速算：叶节点权值 45、30、15、10 构造出的哈夫曼树，总带权路径长度 WPL 等于多少？',
      options: ['155', '180', '200', '100'],
      answer_index: 1,
      explain: '速算技巧：WPL 等于所有内部合成节点之和 = 25 + 55 + 100 = 180（也等于 45×1 + 30×2 + 15×3 + 10×3 = 180）！',
    },
  },

  // Chapter 6
  {
    id: 'ch6_bfs_crawler_visited',
    chapter_id: 'ch6',
    src: '/visuals/ch6_bfs_crawler_visited.webp',
    title: '有向有环图 BFS 分层遍历与 visited 防死循环',
    subtitle: '对应 D.I.O 上游站点同步爬虫 sync_v12_frontend.py 真实遍历架构',
    tags: ['王道 6.3', 'BFS 队列', 'D.I.O 真源码'],
    caption: '网页链接构成天然有向有环图：BFS 借助 FIFO 队列逐层扩张，必须配合 O(1) 散列 visited 集合在入队时标记以切断环路。',
    featured: true,
    hotspots: [
      {
        id: 'h1',
        label: '1',
        x: 50,
        y: 34,
        title: 'BFS 波前按边数逐层扩张',
        detail: '第 0 层起点、第 1 层直连邻接点、第 2 层二跳页面——在无权图中，BFS 第一次到达某节点必是最短路径。',
        exam_tip: '邻接表存图时 BFS 时间复杂度为 O(|V| + |E|)，邻接矩阵则为 O(|V|²)。',
      },
      {
        id: 'h2',
        label: '2',
        x: 68,
        y: 58,
        title: '入队即标记 visited 切断环路',
        detail: '必须在“入队时”而非“出队时”加入 visited，否则同一个页面会被多个父页重复压入队列导致队列膨胀。',
        code_hint: 'D.I.O scripts/sync_v12_frontend.py 爬虫核心逻辑。',
      },
    ],
    mini_quiz: {
      question: '看图思考：BFS 遍历有环图时，visited[v] = True 应该放在什么时候执行最合理？',
      options: ['节点出队处理完之后', '节点准备入队之前立即标记', '不需要 visited 数组', '队列清空之后再标记'],
      answer_index: 1,
      explain: '必须在入队前立即标记！如果拖到出队才标记，同一节点会被多条边重复压入队列造成冗余访问。',
    },
  },
  {
    id: 'ch6_dijkstra_mst_topo',
    chapter_id: 'ch6',
    src: '/visuals/ch6_dijkstra_mst_topo.webp',
    title: '图论三大经典算法全景：Dijkstra / MST / 拓扑排序',
    subtitle: '单源最短路、最小生成树 (Prim/Kruskal) 与 DAG 入度 0 拓扑序列',
    tags: ['王道 6.4', '最短路', '拓扑排序'],
    caption: '一张图辨清 408 图论三大高频应用题：Dijkstra 贪心松弛非负权最短路、MST 连全图最小总权、拓扑排序校验有向无环依赖。',
    hotspots: [
      {
        id: 'h1',
        label: '1',
        x: 18,
        y: 54,
        title: 'Dijkstra 单源最短路（禁负权边）',
        detail: '每次选未确定集合中 dist 最小的顶点加入并松弛其出边；若存在负权边会破坏贪心最优性！',
        exam_tip: '408 必背：负权边不能用 Dijkstra，但 Floyd 可以（只要无负权回路）。',
      },
      {
        id: 'h2',
        label: '2',
        x: 50,
        y: 54,
        title: 'MST：稠密图用 Prim，稀疏图用 Kruskal',
        detail: 'Prim O(|V|²) 适合稠密图；Kruskal 排序边 + 并查集 O(|E|log|E|) 适合稀疏图。',
        exam_tip: '若图各边权值互不相同，则最小生成树唯一！',
      },
      {
        id: 'h3',
        label: '3',
        x: 82,
        y: 54,
        title: '拓扑排序与判环',
        detail: '反复输出入度为 0 的顶点并删除其出边；若最终输出顶点数 < |V|，说明图里一定存在环！',
        exam_tip: '逆拓扑排序也可用 DFS 退出递归的顺序直接得到。',
      },
    ],
    mini_quiz: {
      question: '看图辨析：如果对一个 6 个顶点的有向图运行拓扑排序，最终只输出了 4 个顶点队列就空了，说明什么？',
      options: ['该图不连通', '该图一定存在有向环', '该图是最小生成树', '该图有负权边'],
      answer_index: 1,
      explain: '剩余 2 个顶点互相依赖导致入度永远无法降为 0，证明图中必存在有向环（不是 DAG）！',
    },
  },

  // Chapter 7
  {
    id: 'ch7_bplus_tree_sqlite_index',
    chapter_id: 'ch7',
    src: '/visuals/ch7_bplus_tree_sqlite_index.webp',
    title: 'SQLite 复合 B+ 树索引：3 层矮胖树与双向叶子链',
    subtitle: '对应 D.I.O models.py ix_catalog_status_type_sort 复合索引底层原理',
    tags: ['王道 7.4', 'B+ 树索引', 'D.I.O 真源码'],
    caption: '非叶节点只存导航键让单页扇出极大，百万级记录树高仅 3 层；叶子页双向链表相连，范围查与 ORDER BY 顺链直出。',
    featured: true,
    hotspots: [
      {
        id: 'h1',
        label: '1',
        x: 50,
        y: 44,
        title: '非叶页只存路标键，扇出暴涨',
        detail: '不存 15KB 博客正文，一个 4KB 磁盘页能塞进几百个路由键，让整棵树极其矮胖，3 层即可覆盖千万行。',
        exam_tip: 'B 树每个节点都存数据记录；B+ 树只有叶子层存完整记录（或主键指针），且每次查找必走到叶子层。',
      },
      {
        id: 'h2',
        label: '2',
        x: 62,
        y: 74,
        title: '叶子页双向链表：范围查询与排序免临时表',
        detail: '定位到首条满足最左前缀的记录后，直接沿绿色双向链表顺序扫出 6 条即收工，连 ORDER BY 临时排序都省了！',
        code_hint: 'D.I.O models.py L173 复合索引 ix_catalog_status_type_sort。',
      },
    ],
    mini_quiz: {
      question: '看图核对 408 考点：B+ 树与 B 树相比，以下哪项是 B+ 树独有的优势？',
      options: ['查找可以在非叶节点提前结束', '所有叶子节点通过指针顺序相连，极度适合范围查询', '节点不需要分裂合并', '只能用于内存不能用于磁盘'],
      answer_index: 1,
      explain: 'B+ 树所有关键字都在叶子层有序串联成链表，支持高效顺序范围扫描，且非叶节点不存记录、树更矮！',
    },
  },
  {
    id: 'ch7_avl_rotations_hash',
    chapter_id: 'ch7',
    src: '/visuals/ch7_avl_rotations_hash.webp',
    title: 'AVL 平衡旋转 (LL 右旋) 与散列表拉链法冲突处理',
    subtitle: '平衡因子 |BF| ≤ 1 旋转调平 + 装填因子 α = n/m 与链地址法结构对比',
    tags: ['王道 7.3/7.5', 'AVL 旋转', '散列拉链'],
    caption: 'AVL 通过单/双旋转把查找树高度锁死在 O(log n)；散列表以装填因子 α 权衡空间与平均查找长度 ASL。',
    hotspots: [
      {
        id: 'h1',
        label: '1',
        x: 26,
        y: 52,
        title: 'LL 失衡 → 顺时针单右旋',
        detail: '在左孩子的左子树插入导致根平衡因子变为 +2，将左孩子提为新根，原根降为右孩子，瞬间恢复 |BF| ≤ 1。',
        exam_tip: '408 考场口诀：LL 右旋、RR 左旋、LR 先左后右、RL 先右后左。',
      },
      {
        id: 'h2',
        label: '2',
        x: 74,
        y: 54,
        title: '拉链法冲突处理与装填因子 α',
        detail: '同义词挂在同一桶链表下，无二次聚集现象；α = n/m 越大冲突越多，ASL 随 α 增大而上升。',
        exam_tip: '注意开放定址法删除不能真置空，必须打“逻辑删除墓碑”标记，否则会截断后续同义词的探测链！',
      },
    ],
    mini_quiz: {
      question: '看图辨析：散列表采用「线性探测法（开放定址）」时，删除一个元素为何不能直接把槽位清空？',
      options: ['清空会释放内存失败', '会截断后续冲突元素的探测链，导致后面的同义词查不到', '散列函数会改变', '装填因子会变大'],
      answer_index: 1,
      explain: '线性探测查找遇到空槽就立刻判定“查找失败”；真清空会让排在后面的同义词变成“失联孤儿”，必须用删除标记！',
    },
  },

  // Chapter 8
  {
    id: 'ch8_quicksort_mergesort',
    chapter_id: 'ch8',
    src: '/visuals/ch8_quicksort_mergesort.webp',
    title: '快速排序枢轴双指针划分 vs 二路归并稳定分治',
    subtitle: '原地 O(n log n) 快排双指针划分 vs 稳定归并（Python Timsort 基石）',
    tags: ['王道 8.3/8.5', '快排划分', '稳定归并'],
    caption: '快排每趟确定 1 个枢轴最终位置但不稳定；归并排序严格稳定且最坏仍为 O(n log n)，与插入排序共同构成 Python Timsort。',
    featured: true,
    hotspots: [
      {
        id: 'h1',
        label: '1',
        x: 26,
        y: 54,
        title: '快排每趟定 1 枢轴，有序输入最坏 O(n²)',
        detail: '双指针把小于枢轴的放左、大于枢轴的放右；若输入已完全有序且每次选首元素做枢轴，递归树会退化成单链！',
        exam_tip: '408 必考：快排空间复杂度最好/平均 O(log n)，最坏 O(n)（来自递归栈深度）。',
      },
      {
        id: 'h2',
        label: '2',
        x: 74,
        y: 54,
        title: '二路归并：严格稳定 + 最坏仍 O(n log n)',
        detail: '需要 O(n) 辅助数组合并两段有序序列；Python 内置 list.sort() 的 Timsort 正是「归并 + 插入」的工程巅峰。',
        exam_tip: '记忆口诀“快些选堆”不稳定（快排、希尔、选择、堆排），其余插冒归基全稳定！',
      },
    ],
    mini_quiz: {
      question: '看图巩固 408 高频题：当待排序序列已经「基本有序」时，以下哪种排序反而会退化到最坏 O(n²)？',
      options: ['直接插入排序（降到 O(n)）', '二路归并排序（恒 O(n log n)）', '以首元素为枢轴的快速排序', '堆排序（恒 O(n log n)）'],
      answer_index: 2,
      explain: '首元素固定做枢轴遇到基本有序序列时，每次划分极度不均（0 个与 n-1 个），快排退化为 O(n²)！',
    },
  },
  {
    id: 'ch8_minheap_topk',
    chapter_id: 'ch8',
    src: '/visuals/ch8_minheap_topk.webp',
    title: '小顶堆 Top-K 守门员：二叉树与数组下标双视角',
    subtitle: '堆顶守门阈值 + 下滤调整 O(log K) 与 parent=i/2 隐式存储',
    tags: ['王道 8.4', '堆排序 Top-K', '完全二叉树'],
    caption: '求海量数据前 K 大无需全排序：维护容量为 K 的小顶堆，新元素大于堆顶才替换并下滤，复杂度从 O(N log N) 降至 O(N log K)。',
    hotspots: [
      {
        id: 'h1',
        label: '1',
        x: 48,
        y: 30,
        title: '为什么求“前 K 大”反要用“小顶堆”？',
        detail: '堆顶存当前前 K 名里的“垫底守门员”（最小阈值 12）；新来的 89 > 12 才有资格踢掉守门员并下滤调整！',
        exam_tip: 'O(1) 就能看出新元素是否达标，绝不需要建大顶堆！',
      },
      {
        id: 'h2',
        label: '2',
        x: 50,
        y: 80,
        title: '完全二叉树隐式数组下标公式',
        detail: '从下标 1 起存：节点 i 的父节点 = ⌊i/2⌋，左孩子 = 2i，右孩子 = 2i+1；零指针开销、内存极其紧凑！',
        exam_tip: '建堆（从最后一个非叶节点 ⌊n/2⌋ 向上逐个下滤）总时间复杂度是惊人的线性 O(n) 而非 O(n log n)！',
      },
    ],
    mini_quiz: {
      question: '看图秒杀：要在 100 万条日志中找出访问量最高的 Top-10（前 10 大）IP，最优堆方案是？',
      options: ['建容量 100 万的大顶堆', '建容量 10 的小顶堆，新值大于堆顶则替换并下滤', '建容量 10 的大顶堆', '先做冒泡排序取前 10'],
      answer_index: 1,
      explain: '容量 10 的小顶堆堆顶就是“第 10 名门槛”，只需 10 个元素内存、复杂度 O(N log 10) ≈ O(N)！',
    },
  },
];

export function getPlatesForChapter(chapterId: string): VisualPlate[] {
  return VISUAL_PLATES.filter((p) => p.chapter_id === chapterId);
}

export function getFeaturedPlateForChapter(chapterId: string): VisualPlate | undefined {
  return VISUAL_PLATES.find((p) => p.chapter_id === chapterId && p.featured) || VISUAL_PLATES.find((p) => p.chapter_id === chapterId);
}
