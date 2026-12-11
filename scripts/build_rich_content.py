#!/usr/bin/env python3
"""Enrich Code408 Studio datasets (chapters, 96-question bank) and emit frontend/public/static_bundle.json
so the permanent Netlify HTTPS deployment works 100% standalone AND upgrades seamlessly when local GPT-5 bridge is online.
"""
from __future__ import annotations

import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
DATA_DIR = ROOT / "data"
PUBLIC_DIR = ROOT / "frontend" / "public"
DIO_REPO = Path(r"D:\AntigravityProjects\dio-v1.2-fullstack")

if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

import app as study_app  # noqa: E402

# Rich deep syllabus, worked hand-trace examples, confusable comparison tables, and canonical 408 C templates per chapter
CHAPTER_ENRICHMENTS: dict[str, dict] = {
    "ch1": {
        "syllabus_sections": [
            {"code": "1.1", "name": "数据结构的基本概念（三要素、逻辑 vs 存储、ADT）", "wd": "书 p.1–5 (PDF 12–16)", "yan": "书 p.1–10", "stars": 2, "focus": "区分四类逻辑结构与四类存储结构；分清数据对象/元素/数据项"},
            {"code": "1.2", "name": "算法与算法评价（五大特性、时间/空间复杂度、原地工作）", "wd": "书 p.5–12 (PDF 16–23)", "yan": "书 p.12–17", "stars": 3, "focus": "单层/嵌套/倍增/递归时间复杂度手算；408 几乎年年考 1 道选择 + 算法大题复杂度分析"},
        ],
        "worked_examples": [
            {
                "title": "例题 1：依赖型嵌套循环手算（408 真题常考母题）",
                "prompt": "求下面循环中 `x++` 的执行次数与时间复杂度：\n```c\nint x = 0;\nfor (int i = 1; i <= n; i++)\n    for (int j = 1; j <= i; j++)\n        x++;\n```",
                "steps": [
                    "第 1 步（列举小规模）：当 i=1 内层跑 1 次；i=2 跑 2 次；…；i=n 跑 n 次。",
                    "第 2 步（等差数列求和）：总次数 T(n) = 1 + 2 + … + n = n(n+1)/2 = (1/2)n² + (1/2)n。",
                    "第 3 步（抓主项去系数）：舍去低次项 n 和常数系数 1/2，得时间复杂度 O(n²)。",
                ],
                "cloze_answer": "O(n²)",
            },
            {
                "title": "例题 2：平方根终止循环（极易误选 O(n)！）",
                "prompt": "求 `int i = 0, s = 0; while (s < n) { i++; s = s + i; }` 的时间复杂度：",
                "steps": [
                    "第 1 步（追踪变量关系）：第 k 次循环结束时，i = k，s = 1 + 2 + … + k = k(k+1)/2。",
                    "第 2 步（列退出不等式）：当 k(k+1)/2 ≥ n 时退出，约等于 k² ≈ 2n。",
                    "第 3 步（开方解 k）：k ≈ √(2n)，忽略常数 √2，时间复杂度为 O(√n)！",
                ],
                "cloze_answer": "O(√n)",
            },
        ],
        "confusable_pairs": [
            {"dim": "逻辑结构 vs 存储结构", "a": "逻辑结构：元素间抽象关系（线/树/图），与内存无关", "b": "存储结构：内存物理放法（顺序/链式/索引/散列）", "tip": "同一逻辑结构可有多种存储实现"},
            {"dim": "数据元素 vs 数据项", "a": "数据元素：基本单位（表里一整行记录）", "b": "数据项：不可分割的最小单位（行里的单个字段）", "tip": "记：一行=元素，一格=项"},
            {"dim": "原地工作 vs 空间 O(n)", "a": "原地工作：额外辅助空间为常数 O(1)", "b": "空间 O(n)：开了等长辅助数组或递归栈深 n", "tip": "原地不是 0 内存，而是 O(1) 辅助空间"},
        ],
        "c_templates": [
            {
                "name": "递归复杂度推导模板（阶乘 vs 二分递归）",
                "complexity": "线性递归 T(n)=T(n-1)+O(1) ⇒ O(n)；二分递归 T(n)=T(n/2)+O(1) ⇒ O(log n)",
                "code": "// 线性递归：时间 O(n)，递归工作栈空间 O(n)\nint fact(int n) {\n    if (n <= 1) return 1;\n    return n * fact(n - 1);\n}\n// 二分递归：每次规模减半，栈深与时间均为 O(log2 n)\nint bin_step(int n) {\n    if (n <= 1) return 1;\n    return 1 + bin_step(n / 2);\n}",
            }
        ],
    },
    "ch2": {
        "syllabus_sections": [
            {"code": "2.1–2.2", "name": "线性表定义与顺序表（静态/动态分配、插删搬移均值）", "wd": "书 p.13–29 (PDF 24–40)", "yan": "书 p.18–26", "stars": 3, "focus": "插入平均移 n/2、删除平均移 (n-1)/2；双指针原地去重/划分大题"},
            {"code": "2.3", "name": "单链表、双链表、循环链表与静态链表", "wd": "书 p.30–62 (PDF 41–73)", "yan": "书 p.27–43", "stars": 3, "focus": "头插法原地逆置、快慢指针找中点/倒数第 k 个/判环、双链表 4 步指针重连"},
        ],
        "worked_examples": [
            {
                "title": "例题 1：408 压轴高频——单链表 O(1) 空间就地逆置",
                "prompt": "给定带头结点单链表 `L`，用 O(1) 辅助空间、O(n) 时间把所有数据结点原地反转。",
                "steps": [
                    "第 1 步（断头重接）：指针 `p = L->next` 记住首数据结点，然后把 `L->next = NULL` 变成空链表。",
                    "第 2 步（防断链保存后继）：循环 `while (p != NULL)`，先用 `r = p->next` 抓住后续链表！",
                    "第 3 步（头插法逆序）：`p->next = L->next; L->next = p; p = r;` 依次把每个结点插到头结点正后方。",
                ],
                "cloze_answer": "先 r = p->next 保存后继，再头插法重接",
            },
            {
                "title": "例题 2：快慢双指针一次遍历找链表倒数第 k 个结点（2009 408 真题）",
                "prompt": "只允许遍历单链表一次，如何找到倒数第 k 个结点？",
                "steps": [
                    "第 1 步（拉开 k 步距离）：`fast` 和 `slow` 同指头结点后，`fast` 先向前走 k 步。",
                    "第 2 步（同步齐步走）：只要 `fast != NULL`，`fast` 和 `slow` 每次各走 1 步。",
                    "第 3 步（到达终点）：当 `fast` 走出表尾变为 NULL 时，`slow` 恰好停在倒数第 k 个结点！时间 O(n)，空间 O(1)。",
                ],
                "cloze_answer": "fast 先走 k 步，再与 slow 同步走",
            },
        ],
        "confusable_pairs": [
            {"dim": "顺序表 vs 单链表", "a": "顺序表：随机存取 O(1)，头/中插删 O(n)，存储密度高", "b": "单链表：顺序存取 O(n)，已知前驱插删 O(1)，多存指针域", "tip": "查多用顺序表，频插删用链表"},
            {"dim": "头插法 vs 尾插法", "a": "头插法：最终顺序与输入完全逆序（适合原地逆置）", "b": "尾插法：需维护尾指针 r，保持原始输入顺序", "tip": "要逆序用头插，保原序用尾插"},
            {"dim": "单循环链表 vs 双向循环链表", "a": "仅尾指针单循环：删表尾仍需 O(n) 找前驱", "b": "双循环链表：删头删尾删已知结点 p 全 O(1)", "tip": "Python OrderedDict 靠双循环链表实现 O(1) LRU"},
        ],
        "c_templates": [
            {
                "name": "408 大题王牌 1：带头结点单链表原地逆置",
                "complexity": "时间 O(n)，辅助空间 O(1)",
                "code": "void ReverseList(LinkList L) {\n    LNode *p = L->next, *r;\n    L->next = NULL;\n    while (p != NULL) {\n        r = p->next;      // 先抓后继防断链\n        p->next = L->next;\n        L->next = p;\n        p = r;\n    }\n}",
            },
            {
                "name": "408 大题王牌 2：快慢指针找单链表中点",
                "complexity": "时间 O(n)，辅助空间 O(1)",
                "code": "LNode* FindMiddle(LinkList L) {\n    LNode *slow = L->next, *fast = L->next;\n    while (fast != NULL && fast->next != NULL) {\n        slow = slow->next;\n        fast = fast->next->next;\n    }\n    return slow; // 偶数长度时指向偏右中点\n}",
            },
        ],
    },
    "ch3": {
        "syllabus_sections": [
            {"code": "3.1", "name": "栈（顺序栈、共享栈、链栈、合法出栈序列与卡特兰数）", "wd": "书 p.63–76 (PDF 74–87)", "yan": "书 p.44–48", "stars": 3, "focus": "合法出栈序列速判 + 共享栈判满 top0 + 1 == top1"},
            {"code": "3.2", "name": "队列（循环队列判空满/长度、链队、双端队列受限输出）", "wd": "书 p.77–89 (PDF 88–100)", "yan": "书 p.58–65", "stars": 3, "focus": "循环队列模运算与 D.I.O deque 滑窗限流"},
            {"code": "3.3–3.4", "name": "栈队列应用（括号匹配、中/后缀转换、递归）与矩阵压缩", "wd": "书 p.90–108 (PDF 101–119)", "yan": "书 p.48–54, 90–96", "stars": 3, "focus": "对称/三角/三对角矩阵一维映射下标手算"},
        ],
        "worked_examples": [
            {
                "title": "例题 1：中缀转后缀 + 后缀求值（双栈核心必考）",
                "prompt": "把 `3 + 4 * (2 - 1)` 转成后缀表达式并用操作数栈求值：",
                "steps": [
                    "第 1 步（转后缀）：遇到数字直接输出；遇到 `(` 入栈；遇到 `)` 弹到 `(`；运算符弹出栈顶优先级 ≥ 自己的再入栈 → 得 `3 4 2 1 - * +`。",
                    "第 2 步（后缀求值）：扫到数字压栈 `[3, 4, 2, 1]`；遇 `-` 弹右操作数 `1` 和左操作数 `2` 得 `2-1=1` 压回 → `[3, 4, 1]`。",
                    "第 3 步（收尾）：遇 `*` 得 `4*1=4` → `[3, 4]`；遇 `+` 得 `3+4=7`！",
                ],
                "cloze_answer": "3 4 2 1 - * + ，结果 7",
            },
            {
                "title": "例题 2：三对角矩阵压缩下标推导（408 真题高频）",
                "prompt": "按行优先把 1-based 三对角矩阵 $A_{n\\times n}$ 的非零带状元素存入 0-based 数组 `B[]`，求 $A_{i,j}$ 下标 `k`。",
                "steps": [
                    "第 1 步（数前面几行）：第 1 行只有 2 个元素，第 2 到第 i-1 行每行各有 3 个元素，共 2 + 3(i-2) = 3i - 4 个。",
                    "第 2 步（算本行偏移）：第 i 行的三个位置列号依次是 i-1、i、i+1，所以偏移量是 j - (i - 1) + 1 = j - i + 2（1-based）。",
                    "第 3 步（转为 0-based）：总数减 1 → k = (3i - 4) + (j - i + 2) - 1 = 2i + j - 3！",
                ],
                "cloze_answer": "k = 2i + j - 3 (0-based)",
            },
        ],
        "confusable_pairs": [
            {"dim": "栈 vs 队列", "a": "栈 (LIFO)：只在一端操作，用于递归/撤销/括号匹配", "b": "队列 (FIFO)：尾进头出，用于缓冲/限流滑窗/BFS 层序", "tip": "要『原路回退』用栈，要『排队先来先走』用队列"},
            {"dim": "输入受限 vs 输出受限双端队列", "a": "输入受限：一端进，两端都能出", "b": "输出受限：两端都能进，仅一端出", "tip": "4 个元素全排列 24 种，栈只能出 14 种，受限双端队列一般能出 22 种"},
        ],
        "c_templates": [
            {
                "name": "408 经典：括号匹配检查（对应 D.I.O HTML 标签栈）",
                "complexity": "时间 O(n)，最坏空间 O(n)",
                "code": "bool BracketCheck(char str[], int len) {\n    SqStack S; InitStack(S);\n    for (int i = 0; i < len; i++) {\n        if (str[i]=='(' || str[i]=='[' || str[i]=='{') Push(S, str[i]);\n        else {\n            if (StackEmpty(S)) return false;\n            char top; Pop(S, top);\n            if ((str[i]==')' && top!='(') || (str[i]==']' && top!='[') || (str[i]=='}' && top!='{')) return false;\n        }\n    }\n    return StackEmpty(S);\n}",
            }
        ],
    },
    "ch4": {
        "syllabus_sections": [
            {"code": "4.1", "name": "串的定义与定长/堆分配/块链存储（★了解）", "wd": "书 p.109–111 (PDF 120–122)", "yan": "书 p.70–78", "stars": 1, "focus": "区分空串与空格串；了解块链存储密度概念"},
            {"code": "4.2", "name": "朴素模式匹配（BF）与 KMP 算法（next & nextval 手算）", "wd": "书 p.112–123 (PDF 123–134)", "yan": "书 p.79–86", "stars": 3, "focus": "绝对核心！熟练手算 1-based / 0-based 的 next 与 nextval；理解严书 4.4.2 词索引表"},
        ],
        "worked_examples": [
            {
                "title": "例题 1：1 分钟零失误手算 `next` 与 `nextval` 通用法",
                "prompt": "求 1-based 模式串 `T = \"abcaabbabcab\"` 前 7 位 `abcaabb` 的 `next[1..7]` 与 `nextval[1..7]`：",
                "steps": [
                    "第 1 步（固定前两位）：next[1]=0, next[2]=1（永不变）。",
                    "第 2 步（求最长相等真前后缀+1）：j=3(ab)→1；j=4(abc)→1；j=5(abca) 前后有'a'→2；j=6(abcaa) 仍有'a'→2；j=7(abcaab) 前后有'ab'→3。得 next = [0,1,1,1,2,2,3]。",
                    "第 3 步（从左到右刷 nextval）：比较 T[j] 与 T[next[j]]：j=4('a'==T[1])→0；j=5('a'!=T[2]='b')→2；j=6('b'==T[2])→1；j=7('b'!=T[3]='c')→3。得 nextval = [0,1,1,0,2,1,3]。",
                ],
                "cloze_answer": "next=[0,1,1,1,2,2,3], nextval=[0,1,1,0,2,1,3]",
            }
        ],
        "confusable_pairs": [
            {"dim": "BF 朴素匹配 vs KMP", "a": "BF：失配时主串 i 回退 i-j+2，最坏 O(nm)", "b": "KMP：主串 i 绝不回退，最坏严格 O(n+m)", "tip": "KMP 仅在模式串内部有重复子串时显著快于 BF"},
            {"dim": "单篇串匹配 vs 倒排词索引", "a": "KMP：解决『在 1 篇长文里找 1 个词』", "b": "倒排索引：解决『在 10,000 篇文章里瞬间定位含该词的 10 篇』", "tip": "D.I.O v1.4 搜索优化升级的就是倒排词索引"},
        ],
        "c_templates": [
            {
                "name": "408 标准：计算 next 与 nextval 数组（1-based）",
                "complexity": "时间 O(m)，空间 O(m)",
                "code": "void get_next(SString T, int next[]) {\n    int i = 1, j = 0;\n    next[1] = 0;\n    while (i < T.length) {\n        if (j == 0 || T.ch[i] == T.ch[j]) { ++i; ++j; next[i] = j; }\n        else j = next[j];\n    }\n}\nvoid get_nextval(SString T, int next[], int nextval[]) {\n    nextval[1] = 0;\n    for (int j = 2; j <= T.length; j++)\n        nextval[j] = (T.ch[j] == T.ch[next[j]]) ? nextval[next[j]] : next[j];\n}",
            }
        ],
    },
    "ch5": {
        "syllabus_sections": [
            {"code": "5.1–5.2", "name": "树与二叉树概念、满/完全二叉树性质与存储", "wd": "书 p.124–140 (PDF 135–151)", "yan": "书 p.118–128", "stars": 3, "focus": "n₀ = n₂ + 1、完全二叉树叶子数 ⌈n/2⌉、数组下标父子换算"},
            {"code": "5.3", "name": "四种遍历、由遍历还原树、中序线索二叉树", "wd": "书 p.141–167 (PDF 152–178)", "yan": "书 p.129–134", "stars": 3, "focus": "递归栈帧展开、非递归遍历、线索二叉树前驱后继查找"},
            {"code": "5.4–5.5", "name": "树与森林转换（孩子兄弟法）、哈夫曼树与并查集", "wd": "书 p.168–193 (PDF 179–204)", "yan": "书 p.135–148", "stars": 3, "focus": "WPL 速算、森林转二叉树空指针数、并查集路径压缩与按秩合并"},
        ],
        "worked_examples": [
            {
                "title": "例题 1：由『后序 + 中序』还原二叉树",
                "prompt": "已知中序 `D B E A F C`，后序 `D E B F C A`，求先序序列。",
                "steps": [
                    "第 1 步（后序最末定根）：后序最后一个字符 `A` 必是根！",
                    "第 2 步（中序切左右）：`A` 左边是 `D B E`（3 个），右边是 `F C`（2 个）。切分后序：`[D E B]` 与 `[F C]`。",
                    "第 3 步（递归还原）：左根 `B`（左 `D` 右 `E`），右根 `C`（左 `F` 无右）→ 先序 `A B D E C F`！",
                ],
                "cloze_answer": "先序 A B D E C F",
            },
            {
                "title": "例题 2：并查集路径压缩手算",
                "prompt": "数组 `S = [-1, 0, 1, 2, 3]`（4→3→2→1→0 一条链），执行带路径压缩的 `Find(S, 4)` 后数组变成什么？",
                "steps": [
                    "第 1 步（顺双亲找根）：4→3→2→1→0，根是 0（S[0] < 0）。",
                    "第 2 步（回溯拍扁）：把沿途经过的 4、3、2、1 的双亲全部直接改为根 0！",
                    "第 3 步（结果）：`S = [-1, 0, 0, 0, 0]`，树高瞬间从 5 压成 2！",
                ],
                "cloze_answer": "S = [-1, 0, 0, 0, 0]",
            },
        ],
        "confusable_pairs": [
            {"dim": "中序线索 vs 先/后序线索", "a": "中序线索树：找前驱和后继都不需要父指针，最方便", "b": "后序线索树：找后继若遇无线索且是右子树时必须回找双亲", "tip": "408 常考『后序线索二叉树找后继仍需栈或三叉链表』"},
            {"dim": "先根/后根 vs 二叉树遍历", "a": "树/森林的先根遍历 = 对应二叉树的先序遍历", "b": "树/森林的后根遍历 = 对应二叉树的中序遍历", "tip": "口诀：先根对先序，后根对中序！"},
        ],
        "c_templates": [
            {
                "name": "408 必背大题模板：层序遍历 + 统计树高 / WPL",
                "complexity": "时间 O(n)，空间 O(n)",
                "code": "int WPL_PreOrder(BiTree root, int depth) {\n    if (!root) return 0;\n    if (!root->lchild && !root->rchild) return root->weight * depth;\n    return WPL_PreOrder(root->lchild, depth + 1) + WPL_PreOrder(root->rchild, depth + 1);\n}\n// 并查集 Find (带路径压缩)\nint Find(int S[], int x) {\n    int root = x;\n    while (S[root] >= 0) root = S[root];\n    while (x != root) { int t = S[x]; S[x] = root; x = t; }\n    return root;\n}",
            }
        ],
    },
    "ch6": {
        "syllabus_sections": [
            {"code": "6.1–6.2", "name": "图基本概念与四大存储（邻接矩阵/邻接表/十字链表/多重表）", "wd": "书 p.194–213 (PDF 205–224)", "yan": "书 p.156–168", "stars": 3, "focus": "无向/有向图连通边数极值；邻接矩阵 A^k 含义；邻接表空间与度复杂度"},
            {"code": "6.3", "name": "图的遍历（BFS / DFS 与生成树、判连通/判环）", "wd": "书 p.214–223 (PDF 225–234)", "yan": "书 p.169–173", "stars": 3, "focus": "BFS 入队标记防重；对应 D.I.O sync_v12_frontend.py 实景剖析"},
            {"code": "6.4", "name": "图的应用（Prim/Kruskal、Dijkstra/Floyd、拓扑排序与关键路径）", "wd": "书 p.224–263 (PDF 235–274)", "yan": "书 p.174–192", "stars": 3, "focus": "五大经典算法手算步骤、复杂度与限制条件（如 Dijkstra 不能有负权边）"},
        ],
        "worked_examples": [
            {
                "title": "例题 1：AOE 关键路径核心计算（ve / vl / e / l）",
                "prompt": "如何快速判断一条活动边 `<u, v>`（权值 w）是不是关键活动？",
                "steps": [
                    "第 1 步（正向拓扑算事件最早 ve）：从源点开始 `ve[v] = max(ve[u] + w)`（取所有前驱最大值）。",
                    "第 2 步（逆向拓扑算事件最迟 vl）：从汇点开始 `vl[u] = min(vl[v] - w)`（取所有后继最小值）。",
                    "第 3 步（求活动余量）：活动最早 `e = ve[u]`，最迟 `l = vl[v] - w`，**当且仅当 `l - e == 0` 时为关键活动！**",
                ],
                "cloze_answer": "ve 取 max，vl 取 min，l - e == 0 即关键活动",
            }
        ],
        "confusable_pairs": [
            {"dim": "Prim vs Kruskal", "a": "Prim：加点法 O(|V|²)，适合稠密图", "b": "Kruskal：加边法 + 并查集 O(|E|log|E|)，适合稀疏图", "tip": "边权互不相等时 MST 唯一"},
            {"dim": "BFS vs Dijkstra vs Floyd", "a": "BFS：无权图单源最短路 O(|V|+|E|)", "b": "Dijkstra：非负权单源 O(|V|²)；Floyd：允许负权(无负环)全源 O(|V|³)", "tip": "见到负权边立刻排除 Dijkstra！"},
        ],
        "c_templates": [
            {
                "name": "408 标准：AOV 拓扑排序判环（队列法）",
                "complexity": "邻接表时间 O(|V| + |E|)",
                "code": "bool TopologicalSort(Graph G) {\n    InitQueue(Q);\n    for (int i = 0; i < G.vexnum; i++)\n        if (indegree[i] == 0) EnQueue(Q, i);\n    int count = 0;\n    while (!IsEmpty(Q)) {\n        DeQueue(Q, u); print[count++] = u;\n        for (ArcNode *p = G.vertices[u].firstarc; p; p = p->nextarc) {\n            int v = p->adjvex;\n            if (--indegree[v] == 0) EnQueue(Q, v);\n        }\n    }\n    return count == G.vexnum; // 小于顶点数则必有环！\n}",
            }
        ],
    },
    "ch7": {
        "syllabus_sections": [
            {"code": "7.1–7.2", "name": "顺序查找、折半查找判定树与分块查找（ASL 手算）", "wd": "书 p.264–278 (PDF 275–289)", "yan": "书 p.214–226", "stars": 3, "focus": "折半查找成功/失败 ASL；分块查找块长 √n 最优"},
            {"code": "7.3", "name": "BST 二叉排序树、AVL 平衡旋转、红黑树（王道独有！）", "wd": "书 p.279–303 (PDF 290–314)", "yan": "书 p.227–237 (无红黑树)", "stars": 3, "focus": "AVL 四种旋转 LL/RR/LR/RL；红黑树四口诀与黑高"},
            {"code": "7.4–7.5", "name": "B 树分裂合并、B+ 树与散列表（冲突处理与失败 ASL）", "wd": "书 p.304–330 (PDF 315–341)", "yan": "书 p.238–262", "stars": 3, "focus": "对应 D.I.O 复合 B+ 树索引与 Python set/dict 散列表"},
        ],
        "worked_examples": [
            {
                "title": "例题 1：5 阶 B 树插入分裂手演",
                "prompt": "向 5 阶 B 树的某叶结点 `[10, 20, 30, 40]` 中插入关键字 `25` 会发生什么？",
                "steps": [
                    "第 1 步（定位插入）：排好序变成 `[10, 20, 25, 30, 40]`，共 5 个关键字，超出上限 m-1 = 4！",
                    "第 2 步（中间上移分裂）：挑正中间第 ⌈5/2⌉ = 3 个关键字 **`25`** 上移插入父结点。",
                    "第 3 步（左右拆成两结点）：左裂为 `[10, 20]`，右裂为 `[30, 40]`，均满足最少 ⌈5/2⌉ - 1 = 2 个关键字要求！",
                ],
                "cloze_answer": "25 上移父结点，拆为 [10,20] 与 [30,40]",
            }
        ],
        "confusable_pairs": [
            {"dim": "B 树 vs B+ 树", "a": "B 树：非叶结点也存数据，查找可能在中间层结束；k 关键字对应 k+1 分支", "b": "B+ 树：数据全在叶子层且叶子连成链表，k 关键字对应 k 分支，范围查询与磁盘 I/O 完胜", "tip": "现代数据库索引几乎全是 B+ 树"},
            {"dim": "AVL 树 vs 红黑树", "a": "AVL：严格高度平衡(|BF|≤1)，查极快但插删旋转多", "b": "红黑树：最长路 ≤ 2×最短路，插删最多 2~3 次旋转，适合内存容器(C++ map)", "tip": "读多写少选 AVL，频繁插删选红黑树"},
        ],
        "c_templates": [
            {
                "name": "408 标准：二叉排序树（BST）查找与插入",
                "complexity": "平均 O(log n)，退化单支树最坏 O(n)",
                "code": "BSTNode* BST_Search(BiTree T, ElemType key) {\n    while (T != NULL && key != T->key) {\n        T = (key < T->key) ? T->lchild : T->rchild;\n    }\n    return T;\n}\nint BST_Insert(BiTree &T, ElemType k) {\n    if (T == NULL) { T = new BSTNode(k); return 1; }\n    if (k == T->key) return 0;\n    return (k < T->key) ? BST_Insert(T->lchild, k) : BST_Insert(T->rchild, k);\n}",
            }
        ],
    },
    "ch8": {
        "syllabus_sections": [
            {"code": "8.1–8.3", "name": "插入排序（直插/折半/希尔）与交换排序（冒泡/快速排序）", "wd": "书 p.331–352 (PDF 342–363)", "yan": "书 p.263–278", "stars": 3, "focus": "快排 Partition 每一趟手演 + 退化 O(n²) 条件"},
            {"code": "8.4–8.5", "name": "选择排序（简选/堆排序 Top-K）、归并排序、基数与计数排序", "wd": "书 p.353–375 (PDF 364–386)", "yan": "书 p.279–293 (无计数排序)", "stars": 3, "focus": "小顶堆求 Top-K、稳定性总表、建堆 O(n) 证明"},
            {"code": "8.6–8.7", "name": "内部排序总比较与外部排序（多路归并、败者树、置换-选择）", "wd": "书 p.376–392 (PDF 387–403)", "yan": "书 p.294–305", "stars": 3, "focus": "归并趟数 ⌈log_k r⌉、最佳归并树虚段补齐公式 (r-1)%(k-1)==0"},
        ],
        "worked_examples": [
            {
                "title": "例题 1：快速排序第一趟 Partition 手算（严书双向填坑法）",
                "prompt": "对数组 `[49, 38, 65, 97, 76, 13, 27]` 选首元素 `49` 作枢轴执行第一趟快排划分：",
                "steps": [
                    "第 1 步（右指针左移找小）：`high` 停在 `27 < 49`，填入左坑 → `[27, 38, 65, 97, 76, 13, _]`。",
                    "第 2 步（左指针右移找大）：`low` 跳过 27, 38 停在 `65 > 49`，填入右坑 → `[27, 38, _, 97, 76, 13, 65]`。",
                    "第 3 步（交替收敛落坑）：`high` 找到 `13 < 49` 填左坑；`low` 找到 `97 > 49` 填右坑；`low==high` 放入枢轴 `49` → `[27, 38, 13, 49, 76, 97, 65]`！",
                ],
                "cloze_answer": "[27, 38, 13, 49, 76, 97, 65]",
            }
        ],
        "confusable_pairs": [
            {"dim": "不稳定 4 大家 vs 稳定排序", "a": "不稳定：快排、希尔、简选、堆排（『快些选堆』）", "b": "稳定：直插、折半插、冒泡、归并、基数、计数、Timsort", "tip": "分页多键排序必须稳定或带唯一次级键"},
            {"dim": "建初始堆 vs 堆排序总时间", "a": "自底向上建初始堆：严格 O(n)（不是 O(n log n)！）", "b": "堆排序全过程（n-1 次弹出下滤）：O(n log n)", "tip": "408 选择题极爱考『建堆复杂度是 O(n)』！"},
        ],
        "c_templates": [
            {
                "name": "408 必背大题模板：快速排序 Partition 划分",
                "complexity": "单趟 O(n)，平均总时间 O(n log n)，最坏 O(n²)",
                "code": "int Partition(ElemType A[], int low, int high) {\n    ElemType pivot = A[low];\n    while (low < high) {\n        while (low < high && A[high] >= pivot) --high;\n        A[low] = A[high];\n        while (low < high && A[low] <= pivot) ++low;\n        A[high] = A[low];\n    }\n    A[low] = pivot;\n    return low;\n}",
            }
        ],
    },
}

# 32 brand-new high-value questions (4 per chapter: 3 regular + 1 blind -> brings total to 96 questions, 24 blind = 25%!)
EXTRA_QUESTIONS: list[dict] = [
    # Ch1 (+4)
    {
        "id": "ch1-c4", "chapter_id": "ch1", "chapter_label": "第1章 绪论与复杂度", "topic": "平方根终止循环", "kind": "408_concept", "type": "choice", "difficulty": "中档", "is_blind": False,
        "prompt": "以下 C 代码的时间复杂度为（设 $n > 0$）：\n```c\nint i = 0, s = 0;\nwhile (s < n) { i++; s += i; }\n```",
        "options": ["$O(\\log_2 n)$", "$O(\\sqrt{n})$", "$O(n)$", "$O(n^2)$"], "answer_index": 1,
        "hint_l1": "第 $k$ 轮结束时 $s = 1+2+\\dots+k = k(k+1)/2 \\ge n$，反解 $k$ 与 $n$ 的关系！",
        "explanation": "等差求和 $k(k+1)/2 \\ge n \\implies k \\approx \\sqrt{2n}$，忽略常数得 $O(\\sqrt{n})$。",
        "concept_bridge": "累加步长线性增大（1+2+…+k）的循环，终止轮数永远是 $O(\\sqrt{n})$！", "viz_id": "ch1", "textbook_ref": "2027王道 书p.10 课后高频", "tags": ["时间复杂度", "平方根"]
    },
    {
        "id": "ch1-c5", "chapter_id": "ch1", "chapter_label": "第1章 绪论与复杂度", "topic": "算法五大基本特性", "kind": "408_concept", "type": "choice", "difficulty": "基础", "is_blind": False,
        "prompt": "一个算法必须具备 5 个重要特性：有穷性、确定性、可行性、输入和输出。其中，**一个合法的算法可以没有以下哪一项**？",
        "options": ["有穷性", "确定性", "输入（0 个或多个输入）", "输出（至少 1 个输出）"], "answer_index": 2,
        "hint_l1": "想想『打印 Hello World』或『生成固定常量表』的程序有没有输入、有没有输出？",
        "explanation": "算法可以有 **0 个或多个输入**，但必须有 **1 个或多个输出**（否则运行毫无意义），且必须在有限步内终止（有穷性）。",
        "concept_bridge": "口诀：输入 $\\ge 0$，输出 $\\ge 1$；程序可以死循环（如操作系统），但算法必须有穷！", "viz_id": "ch1", "textbook_ref": "2027王道 书p.5（PDF p.16）", "tags": ["算法特性"]
    },
    {
        "id": "ch1-d3", "chapter_id": "ch1", "chapter_label": "第1章 绪论与复杂度", "topic": "多表统计循环复杂度诊断", "kind": "dio_code", "type": "choice", "difficulty": "中档", "is_blind": False,
        "prompt": "若一个函数先用单层循环统计 $N$ 条测试答卷，再用另一独立单层循环统计 $M$ 条交互事件（$N, M$ 规模同级且互不嵌套），则该函数的总体时间复杂度是：",
        "options": ["$O(N \\cdot M)$", "$O(N + M)$", "$O(\\log(N + M))$", "$O(N^2 + M^2)$"], "answer_index": 1,
        "hint_l1": "两个循环是前后顺序并列（加法规则），还是一个套在另一个里面（乘法规则）？",
        "explanation": "并列顺序执行满足**加法规则** $T(N,M) = O(N) + O(M) = O(N+M)$；只有嵌套循环才触发乘法规则 $O(N\\cdot M)$！",
        "concept_bridge": "串行相加取大项，嵌套相乘才升阶。", "code_ref": {"file": "backend/app/services.py", "start_line": 640, "end_line": 659, "label": "services.py L640-L659"}, "viz_id": "ch1", "textbook_ref": "2027王道 书p.7", "tags": ["加法规则", "源码诊断"]
    },
    {
        "id": "ch1-b3", "chapter_id": "ch1", "chapter_label": "第1章 绪论与复杂度", "topic": "递归空间复杂度（盲测）", "kind": "408_concept", "type": "choice", "difficulty": "进阶", "is_blind": True,
        "prompt": "【独立盲测】递归函数 `int f(int n){ if(n<=1) return 1; return n * f(n-1); }` 的时间复杂度和空间复杂度分别是：",
        "options": ["$O(n)$，$O(1)$", "$O(n)$，$O(n)$", "$O(\\log n)$，$O(\\log n)$", "$O(n^2)$，$O(n)$"], "answer_index": 1,
        "explanation": "递归共向下调用 $n$ 层，每层时间 $O(1)$ 故总时间 $O(n)$；同时系统递归调用栈最多同时压着 $n$ 个活动记录帧，故空间复杂度为 **$O(n)$**（不是 $O(1)$！）。",
        "concept_bridge": "递归算法的空间复杂度 = 递归最大深度 × 每层临时空间！", "viz_id": "ch1", "textbook_ref": "2027王道 书p.8", "tags": ["盲测", "递归空间"]
    },
    # Ch2 (+4)
    {
        "id": "ch2-c4", "chapter_id": "ch2", "chapter_label": "第2章 线性表", "topic": "顺序表删除平均移动次数", "kind": "408_concept", "type": "choice", "difficulty": "基础", "is_blind": False,
        "prompt": "在长度为 $n$ 的顺序表中等概率删除第 $i$ 个元素（$1 \\le i \\le n$），平均需要向前移动的元素个数是：",
        "options": ["$\\frac{n-1}{2}$", "$\\frac{n}{2}$", "$\\frac{n+1}{2}$", "$n - 1$"], "answer_index": 0,
        "hint_l1": "删表尾移 0 次，删表头移 $n-1$ 次，共 $n$ 个等概率位置，首尾取均值！",
        "explanation": "移动次数从 $0$ 到 $n-1$ 等概率出现，平均 $= \\frac{0 + (n-1)}{2} = \\frac{n-1}{2}$。",
        "concept_bridge": "对比牢记：插移 $\\frac{n}{2}$，删移 $\\frac{n-1}{2}$！", "viz_id": "ch2", "textbook_ref": "2027王道 书p.17（PDF p.28）", "tags": ["顺序表", "删除移动"]
    },
    {
        "id": "ch2-c5", "chapter_id": "ch2", "chapter_label": "第2章 线性表", "topic": "双链表插入四步顺序", "kind": "408_concept", "type": "choice", "difficulty": "中档", "is_blind": False,
        "prompt": "在双向链表中将新结点 `s` 插入到结点 `p`（`p->next != NULL`）之后，以下哪条语句**必须放在最后执行**以防断链？",
        "options": ["`s->next = p->next;`", "`p->next->prior = s;`", "`s->prior = p;`", "`p->next = s;`"], "answer_index": 3,
        "hint_l1": "只要还没把 `p->next` 改掉，我们就一直能通过 `p->next` 找到原来的后继结点！一旦提前改了 `p->next`，原后继就丢了！",
        "explanation": "`p->next` 是通往原后继的唯一桥梁，必须等 `s->next = p->next` 和 `p->next->prior = s` 全部接稳后，最后再把 `p->next = s` 改过去！",
        "concept_bridge": "双链表铁律：保住 `p->next` 到最后一步再改！", "viz_id": "ch2", "textbook_ref": "2027王道 书p.39（PDF p.50）", "tags": ["双链表", "指针顺序"]
    },
    {
        "id": "ch2-d3", "chapter_id": "ch2", "chapter_label": "第2章 线性表", "topic": "动态顺序表倍增扩容均摊分析", "kind": "dio_code", "type": "choice", "difficulty": "进阶", "is_blind": False,
        "prompt": "Python `list` 和 C++ `std::vector` 在尾部 `append` 满容时，底层都会按约 1.5~2 倍重新分配连续内存并拷贝旧元素。连续执行 $n$ 次 `append` 的**均摊单次时间复杂度**是：",
        "options": ["$O(n)$", "$O(\\log n)$", "$O(1)$", "$O(n^2)$"], "answer_index": 2,
        "hint_l1": "回忆第 1 章等比数列求和：$1 + 2 + 4 + \\dots + n < 2n$，分摊到 $n$ 次 `append` 上每次不到 2 次拷贝！",
        "explanation": "虽然偶尔触发一次 $O(k)$ 扩容拷贝，但按倍增触发的总拷贝数是等比数列 $1+2+4+\\dots+n < 2n$，均摊到每次 `append` 上严格为 **$O(1)$**！",
        "concept_bridge": "倍增扩容是动态顺序表同时拥有『连续随机存取』与『均摊 O(1) 尾插』的秘密！", "viz_id": "ch2", "textbook_ref": "2027王道 书p.15 扩展", "tags": ["动态数组", "均摊分析"]
    },
    {
        "id": "ch2-b3", "chapter_id": "ch2", "chapter_label": "第2章 线性表", "topic": "双指针合并有序表（盲测）", "kind": "408_concept", "type": "choice", "difficulty": "中档", "is_blind": True,
        "prompt": "【独立盲测】将两个长度分别为 $m$ 和 $n$ 的递增有序顺序表合并为一个新的递增有序顺序表，采用双指针归并法，在最坏情况下的元素比较次数为：",
        "options": ["$m + n$", "$m + n - 1$", "$\\min(m, n)$", "$m \\times n$"], "answer_index": 1,
        "explanation": "两个表交替比大小，直到最后两表各剩 1 个元素比出胜负后，最后一个元素无需再比直接复制，故最坏比较次数严格为 **$m + n - 1$**（最好情况是短表全小于长表首元素，比较 $\\min(m, n)$ 次）。",
        "concept_bridge": "408 高频记忆：两有序表合并，最好 $\\min(m,n)$ 次，最坏 $m+n-1$ 次！", "viz_id": "ch2", "textbook_ref": "2027王道 书p.20 综合题", "tags": ["盲测", "有序表合并"]
    },
    # Ch3 (+4)
    {
        "id": "ch3-c4", "chapter_id": "ch3", "chapter_label": "第3章 栈、队列与数组", "topic": "共享栈判满条件", "kind": "408_concept", "type": "choice", "difficulty": "基础", "is_blind": False,
        "prompt": "两个顺序栈共享同一数组 `S[0..MaxSize-1]`，0 号栈栈顶 `top0` 初始为 `-1`（向高地址长），1 号栈栈顶 `top1` 初始为 `MaxSize`（向低地址长）。则**栈满**的条件是：",
        "options": ["`top0 == top1`", "`top0 + 1 == top1`", "`top0 - 1 == top1`", "`top0 + top1 == MaxSize`"], "answer_index": 1,
        "hint_l1": "两个指针都指向各自当前栈顶有效元素，当它们紧挨着（中间再无空槽）时就满了！",
        "explanation": "两栈顶相遇紧邻即中间没有任何空单元，满足 `top0 + 1 == top1` 时为共享栈满。",
        "concept_bridge": "画 4 格数组 `0,1,2,3`，左边填到 `top0=1`、右边填到 `top1=2`，立见 `1+1==2`！", "viz_id": "ch3", "textbook_ref": "2027王道 书p.67（PDF p.78）", "tags": ["共享栈"]
    },
    {
        "id": "ch3-c5", "chapter_id": "ch3", "chapter_label": "第3章 栈、队列与数组", "topic": "递归与栈的关系", "kind": "408_concept", "type": "choice", "difficulty": "基础", "is_blind": False,
        "prompt": "在把一个递归算法改写为非递归算法时，通常需要借助哪种辅助数据结构来保存每层的返回地址和局部变量？",
        "options": ["队列", "栈", "哈夫曼树", "散列表"], "answer_index": 1,
        "hint_l1": "函数调用总是『最后调用的子函数最先返回』！",
        "explanation": "函数调用与返回严格遵循后进先出（LIFO），因此系统用**调用栈**支撑递归，手工消递归也通常借助显式**栈**。",
        "concept_bridge": "DFS/二叉树遍历用栈，BFS/层序遍历用队列。", "viz_id": "ch3", "textbook_ref": "2027王道 书p.94（PDF p.105）", "tags": ["递归", "栈"]
    },
    {
        "id": "ch3-d3", "chapter_id": "ch3", "chapter_label": "第3章 栈、队列与数组", "topic": "滑动窗口限流 vs 固定整点计数", "kind": "dio_code", "type": "choice", "difficulty": "中档", "is_blind": False,
        "prompt": "相比『每到整分钟清零计数』的固定窗口限流，D.I.O `middleware_security.py` 采用 `deque` 滑动窗口限流的核心安全优势是：",
        "options": [
          "代码行数更少",
          "彻底消除『00:59 打满 90 次 + 01:01 再打满 90 次』的 2 秒双倍临界突发攻击漏洞",
          "不需要记录任何时间戳",
          "可以自动拦截 SQL 注入"
        ], "answer_index": 1,
        "hint_l1": "想想攻击者卡在整分钟切换的前后 2 秒连续发包，固定窗口会发生什么？",
        "explanation": "固定窗口在整点清零，攻击者在 00:59 和 01:01 各发满 90 次就能在 2 秒内打出 180 次双倍流量；滑动窗口用 `deque` 保证任意连续 60 秒内严格 $\\le 90$ 次！",
        "code_ref": {"file": "backend/app/middleware_security.py", "start_line": 148, "end_line": 172, "label": "middleware_security.py L148-L172"}, "viz_id": "ch3", "textbook_ref": "D.I.O 工程安全实践", "tags": ["滑窗限流", "WAF"]
    },
    {
        "id": "ch3-b3", "chapter_id": "ch3", "chapter_label": "第3章 栈、队列与数组", "topic": "卡特兰数合法出栈总数（盲测）", "kind": "408_concept", "type": "choice", "difficulty": "中档", "is_blind": True,
        "prompt": "【独立盲测】4 个不同元素 `a, b, c, d` 依次进栈，则可能得到的不同合法出栈序列总数是：",
        "options": ["`5` 种", "`14` 种", "`24` 种", "`42` 种"], "answer_index": 1,
        "explanation": "代入卡特兰数公式 $C_4 = \\frac{1}{5}\\binom{8}{4} = \\frac{70}{5} = 14$ 种！（背诵高频值：$C_3=5, C_4=14, C_5=42$）。",
        "concept_bridge": "卡特兰数一鱼两吃：既是 $n$ 元素出栈序列数，也是 $n$ 结点不同二叉树形态数！", "viz_id": "ch3", "textbook_ref": "2027王道 书p.64", "tags": ["盲测", "卡特兰数"]
    },
    # Ch4 (+4)
    {
        "id": "ch4-c4", "chapter_id": "ch4", "chapter_label": "第4章 串与模式匹配", "topic": "next 数组与相等前后缀关系", "kind": "408_concept", "type": "choice", "difficulty": "基础", "is_blind": False,
        "prompt": "在 1-based KMP 算法中，如果某模式串满足 `next[7] = 4`，这意味着该模式串前 6 个字符组成的子串 `T[1..6]` 的最长相等真前后缀长度是：",
        "options": ["`2`", "`3`", "`4`", "`5`"], "answer_index": 1,
        "hint_l1": "记住 1-based 定义：`next[j] = 最长相等真前后缀长度 + 1`！",
        "explanation": "`next[7] = 4` 说明最长相等真前后缀长度为 $4 - 1 = 3$，即 `T[1..3] == T[4..6]`！",
        "concept_bridge": "1-based 时 `next[j] - 1` 就是前缀和后缀重合的长度；0-based 时 `next[j]` 本身就是该长度！", "viz_id": "ch4", "textbook_ref": "2027王道 书p.115", "tags": ["KMP", "前后缀"]
    },
    {
        "id": "ch4-c5", "chapter_id": "ch4", "chapter_label": "第4章 串与模式匹配", "topic": "空串与空格串区分", "kind": "408_concept", "type": "choice", "difficulty": "基础", "is_blind": False,
        "prompt": "串 `S = \" \"`（含 1 个空格）和串 `T = \"\"` 的长度分别是多少？子串 `\"AD\"` 在主串 `\"D.I.O ADHD\"` 中的位置（1-based）是：",
        "options": ["`0, 0, 6`", "`1, 0, 7`", "`1, 0, 6`", "`0, 1, 7`"], "answer_index": 1,
        "hint_l1": "空格也是一个合法字符占 1 长度！细数 `D(1).(2)I(3).(4)O(5) (6)A(7)D(8)`！",
        "explanation": "空格串长度是 1，空串长度是 0；`D.I.O ` 占前 6 位，所以 `AD` 起始于第 **7** 位！",
        "concept_bridge": "1-based 题干数字符位序时，千万别漏掉标点符号和空格！", "viz_id": "ch4", "textbook_ref": "2027王道 书p.109", "tags": ["串基本概念"]
    },
    {
        "id": "ch4-d3", "chapter_id": "ch4", "chapter_label": "第4章 串与模式匹配", "topic": "Trie 键树自动补全设计", "kind": "dio_code", "type": "choice", "difficulty": "中档", "is_blind": False,
        "prompt": "在 D.I.O v1.4 搜索栏中，要实现『用户输入前缀“多巴”立刻在毫秒内联想“多巴胺”“多巴胺能通路”』，最匹配教材严蔚敏 9.2.3 的数据结构是：",
        "options": ["单链表顺序扫", "Trie 前缀树（键树），查找复杂度仅与输入前缀长度 $L$ 有关 $O(L)$", "循环队列", "最小生成树"], "answer_index": 1,
        "hint_l1": "哪种多叉树把相同前缀的词挂在一条公共顶层路径上？",
        "explanation": "Trie 树（严书称键树）按字符逐层分支，前缀定位仅 $O(L)$ 且与词典总词数 $N$ 无关，是搜索引擎自动补全的标准数据结构！",
        "concept_bridge": "倒排索引负责『全文找文档』，Trie 键树负责『前缀自动补全』！", "viz_id": "ch4", "textbook_ref": "严蔚敏 书p.249（9.2.3 键树）", "tags": ["Trie", "v1.4"]
    },
    {
        "id": "ch4-b3", "chapter_id": "ch4", "chapter_label": "第4章 串与模式匹配", "topic": "全同字符模式串的 nextval（盲测）", "kind": "408_concept", "type": "choice", "difficulty": "中档", "is_blind": True,
        "prompt": "【独立盲测】对于 1-based 模式串 `T = \"aaaaa\"`（5 个相同字符 `'a'`），其 `nextval[1..5]` 数组为：",
        "options": ["`0 1 2 3 4`", "`0 0 0 0 0`", "`0 1 0 1 0`", "`-1 0 1 2 3`"], "answer_index": 1,
        "explanation": "虽然 `next = [0,1,2,3,4]`，但每一位字符都和 `T[1]='a'` 完全相同！从左向右递推：`nextval[2]=nextval[1]=0`，以此类推全部坍缩为 **`0 0 0 0 0`**（一旦某字符不是 `'a'`，瞬间滑过全部 5 位，绝不做二次无用比较！）。",
        "concept_bridge": "全同串的 `nextval` 必为全 0，408 经典 3 秒题！", "viz_id": "ch4", "textbook_ref": "2027王道 书p.118", "tags": ["盲测", "nextval"]
    },
    # Ch5 (+4)
    {
        "id": "ch5-c4", "chapter_id": "ch5", "chapter_label": "第5章 树、二叉树与并查集", "topic": "k 叉树度与叶子公式", "kind": "408_concept", "type": "choice", "difficulty": "中档", "is_blind": False,
        "prompt": "一棵度为 3 的树中，有 2 个度为 3 的结点、1 个度为 2 的结点、2 个度为 1 的结点，则该树的**叶子结点**个数为：",
        "options": ["`4`", "`5`", "`6`", "`7`"], "answer_index": 2,
        "hint_l1": "万能树公式：总结点数 $n = \\text{所有结点度数之和} + 1$（因为除了根之外，每个结点头顶恰好 1 条边）！",
        "explanation": "总度数 $= 2\\times 3 + 1\\times 2 + 2\\times 1 = 10$，故总结点数 $n = 10 + 1 = 11$。已知非叶结点共 $2 + 1 + 2 = 5$ 个，所以叶子结点 $n_0 = 11 - 5 = 6$！",
        "concept_bridge": "牢记任意多叉树万能方程：$n_0 + n_1 + n_2 + n_3 = 1 + n_1 + 2n_2 + 3n_3 \\implies n_0 = 1 + n_2 + 2n_3$！", "viz_id": "ch5", "textbook_ref": "2027王道 书p.126（PDF p.137）", "tags": ["多叉树性质"]
    },
    {
        "id": "ch5-c5", "chapter_id": "ch5", "chapter_label": "第5章 树、二叉树与并查集", "topic": "前缀编码判定", "kind": "408_concept", "type": "choice", "difficulty": "基础", "is_blind": False,
        "prompt": "以下哪一组二进制编码**不能**作为合法的前缀编码（会产生解码歧义）？",
        "options": ["`{0, 10, 110, 111}`", "`{00, 01, 10, 11}`", "`{0, 10, 101, 11}`", "`{01, 10, 110, 1110}`"], "answer_index": 2,
        "hint_l1": "检查每组里有没有『一个编码恰好是另一个编码的开头』！",
        "explanation": "C 组中 `10` 是 `101` 的前缀，违背前缀编码『任何编码都不是另一编码前缀』的要求，在哈夫曼树上对应『某字符落在了内部分支结点而非叶子上』！",
        "concept_bridge": "合法前缀编码 ⇔ 所有编码字符都严格落在二叉树的**叶子结点**上！", "viz_id": "ch5", "textbook_ref": "2027王道 书p.180", "tags": ["哈夫曼编码", "前缀编码"]
    },
    {
        "id": "ch5-d3", "chapter_id": "ch5", "chapter_label": "第5章 树、二叉树与并查集", "topic": "AST 静态代码分析树", "kind": "dio_code", "type": "choice", "difficulty": "中档", "is_blind": False,
        "prompt": "本平台的「通用项目 408 剖析引擎」`project_analyzer.py` 调用 Python 标准库 `ast.parse(code)` 检测代码中的直接递归和嵌套循环。从数据结构看，抽象语法树（AST）属于：",
        "options": ["线性顺序表", "有序多叉树（每个函数/循环/表达式是树节点，通过 `ast.walk()` 遍历子树）", "无向完全图", "循环队列"], "answer_index": 1,
        "hint_l1": "函数体里嵌套 `for`，`for` 里嵌套 `if`，`if` 里嵌套函数调用——这就是典型的层级嵌套！",
        "explanation": "编译器和代码分析器把源代码解析为**抽象语法树（AST，有序多叉树）**，再对树做深度/广度遍历来精准识别嵌套循环与递归自调用，比纯文本正则精确得多！",
        "code_ref": {"file": "backend/app/catalog.py", "start_line": 175, "end_line": 187, "label": "AST / DOM 树遍历对照"}, "viz_id": "ch5", "textbook_ref": "2027王道 第5章 树应用", "tags": ["AST", "多叉树"]
    },
    {
        "id": "ch5-b3", "chapter_id": "ch5", "chapter_label": "第5章 树、二叉树与并查集", "topic": "中序线索二叉树空指针（盲测）", "kind": "408_concept", "type": "choice", "difficulty": "进阶", "is_blind": True,
        "prompt": "【独立盲测】对一棵含 $n$ 个结点（$n \\ge 2$）的二叉树进行**中序线索化**后，整棵中序线索二叉树中仍然为 `NULL` 的空指针域个数是：",
        "options": ["`0` 个", "`1` 个", "`2` 个", "$n + 1$ 个"], "answer_index": 2,
        "explanation": "中序遍历序列的**第一个结点没有中序前驱**（左线索为 NULL），**最后一个结点没有中序后继**（右线索为 NULL），其余所有原空指针全部填上了有效前驱/后继线索，故永远恰好剩 **2** 个空指针！（注意：先序/后序线索化可能是 1 个或 2 个）。",
        "concept_bridge": "中序线索二叉树永远只剩 2 个 NULL：首结点无前驱，尾结点无后继！", "viz_id": "ch5", "textbook_ref": "2027王道 书p.148", "tags": ["盲测", "线索二叉树"]
    },
    # Ch6 (+4)
    {
        "id": "ch6-c4", "chapter_id": "ch6", "chapter_label": "第6章 图与图论算法", "topic": "邻接矩阵幂次含义", "kind": "408_concept", "type": "choice", "difficulty": "中档", "is_blind": False,
        "prompt": "设图的邻接矩阵为 $A$（无权，有边为 1、无边为 0），则矩阵幂 $A^k$ 中元素 $A^k[i][j]$ 的物理含义是：",
        "options": ["顶点 $i$ 到 $j$ 的最短路径长度", "顶点 $i$ 到 $j$ 长度为 $k$ 的路径条数", "顶点 $i$ 的出度乘以 $k$", "图中连通分量的个数"], "answer_index": 1,
        "hint_l1": "回忆矩阵乘法：$A^2[i][j] = \\sum_m A[i][m] \\cdot A[m][j]$，每一项为 1 表示存在路径 $i \\to m \\to j$！",
        "explanation": "408 超高频概念题！$A^k[i][j]$ 精确等于从顶点 $i$ 出发恰好走 $k$ 步到达顶点 $j$ 的**路径总数**！",
        "concept_bridge": "秒记：$A^k[i][j]$ = 长度恰好为 $k$ 的路径条数！", "viz_id": "ch6", "textbook_ref": "2027王道 书p.204（PDF p.215）", "tags": ["邻接矩阵"]
    },
    {
        "id": "ch6-c5", "chapter_id": "ch6", "chapter_label": "第6章 图与图论算法", "topic": "AOE 关键路径加速规律", "kind": "408_concept", "type": "choice", "difficulty": "中档", "is_blind": False,
        "prompt": "在一个 AOE 工程网络中，如果存在**多条**长度相同的关键路径，想要缩短整个工程的总工期，必须：",
        "options": ["任意缩短其中一条关键路径上的一个活动即可", "同时缩短所有关键路径上的公共关键活动，或分别缩短每一条关键路径", "把非关键活动尽量拉长", "删掉汇点"], "answer_index": 1,
        "hint_l1": "总工期由『最长的那条路径』卡着，如果只缩短其中 1 条，另外那条一样长的关键路径依然卡着总工期！",
        "explanation": "只有缩短**所有关键路径的交集活动**（或每条关键路径都同步缩短）才能真正压缩总工期，且缩短量不能大到让非关键路径变成新的关键路径！",
        "concept_bridge": "408 关键路径必考逻辑：多条关键路径像木桶的多块长板，单缩一条没用！", "viz_id": "ch6", "textbook_ref": "2027王道 书p.242（PDF p.253）", "tags": ["关键路径", "AOE"]
    },
    {
        "id": "ch6-d3", "chapter_id": "ch6", "chapter_label": "第6章 图与图论算法", "topic": "模块依赖拓扑排序", "kind": "dio_code", "type": "choice", "difficulty": "中档", "is_blind": False,
        "prompt": "在大型软件工程（包括 Vite 打包 D.I.O 前端模块与 Python import 依赖解析）中，工具需要决定『先编译哪个底层模块、再编译哪个上层模块』，同时检查是否存在循环引用报错。它使用的 408 图算法是：",
        "options": ["Prim 最小生成树", "有向无环图（DAG）的拓扑排序", "Floyd 全源最短路", "折半查找"], "answer_index": 1,
        "hint_l1": "模块 A 依赖模块 B（有向边 B → A），先编无依赖（入度为 0）的底层模块，顺带还能检测循环引用（环）！",
        "explanation": "构建工具与包管理器把模块依赖建成有向图，用**拓扑排序**确定合法构建顺序；若拓扑输出数少于总模块数，立刻精准报出『循环依赖（Circular Dependency）』！",
        "viz_id": "ch6", "textbook_ref": "2027王道 书p.237", "tags": ["拓扑排序", "工程依赖"]
    },
    {
        "id": "ch6-b3", "chapter_id": "ch6", "chapter_label": "第6章 图与图论算法", "topic": "有向图逆拓扑排序与 DFS（盲测）", "kind": "408_concept", "type": "choice", "difficulty": "进阶", "is_blind": True,
        "prompt": "【独立盲测】对一个有向无环图（DAG）执行深度优先搜索（DFS），按每个顶点**退出递归（完成访问）的先后顺序**输出，得到的序列恰好是该图的：",
        "options": ["拓扑排序序列", "逆拓扑排序序列", "广度优先生成树序列", "最短路径序列"], "answer_index": 1,
        "explanation": "在 DAG 中，若存在边 $u \\to v$，DFS 从 $u$ 深入必先递归完所有后继 $v$ 后 $u$ 才退出递归！所以**最先退出递归的是出度为 0 的终点**，退出顺序正好是**逆拓扑序列**（倒过来就是拓扑序列）！",
        "concept_bridge": "408 经典结论：DAG 的 DFS 完成时刻逆序 = 拓扑排序！", "viz_id": "ch6", "textbook_ref": "2027王道 书p.239", "tags": ["盲测", "DFS拓扑"]
    },
    # Ch7 (+4)
    {
        "id": "ch7-c4", "chapter_id": "ch7", "chapter_label": "第7章 查找（B+树与散列表）", "topic": "AVL 树最少结点递推", "kind": "408_concept", "type": "choice", "difficulty": "中档", "is_blind": False,
        "prompt": "高度为 **5** 的平衡二叉树（AVL 树，规定单个根结点高度为 1）最少包含多少个结点？",
        "options": ["`7`", "`12`", "`15`", "`20`"], "answer_index": 1,
        "hint_l1": "套用类斐波那契递推：$N_1 = 1, N_2 = 2, N_h = N_{h-1} + N_{h-2} + 1$，算到 $N_5$！",
        "explanation": "逐层递推：$N_1=1$，$N_2=2$，$N_3=2+1+1=4$，$N_4=4+2+1=7$，$N_5=7+4+1=12$！（顺便记住 $N_6=20$，408 高频秒杀数：`1, 2, 4, 7, 12, 20`！）",
        "concept_bridge": "背下 AVL 最少结点数列 `1, 2, 4, 7, 12, 20, 33`，考场 3 秒出答案！", "viz_id": "ch7", "textbook_ref": "2027王道 书p.289（PDF p.300）", "tags": ["AVL", "最少结点"]
    },
    {
        "id": "ch7-c5", "chapter_id": "ch7", "chapter_label": "第7章 查找（B+树与散列表）", "topic": "散列表开放定址删除陷阱", "kind": "408_concept", "type": "choice", "difficulty": "基础", "is_blind": False,
        "prompt": "在采用**线性探测法**解决冲突的散列表中删除一个元素时，为什么**不能**直接把该槽位物理置空，而必须打上一个『逻辑删除标记（Tombstone）』？",
        "options": [
          "为了节省内存空间",
          "直接置空会截断后续同义词的探测链，导致排在后面的元素再也查不到",
          "哈希函数不支持空槽",
          "线性探测法不允许删除任何元素"
        ], "answer_index": 1,
        "hint_l1": "回忆查找失败的停止条件：探测遇到第一个空槽就宣布查找失败！如果把链中间挖空了……",
        "explanation": "线性探测查不到时是靠『撞到空槽』终止的！若把冲突链中间元素直接置空，后面因冲突顺延过去的元素在查找时撞到这个假空槽就会提前报错找不到！因此必须做**逻辑删除标记**（拉链法则可以直接物理删除链表结点）。",
        "concept_bridge": "开放定址法删除必打逻辑标记（墓碑）；拉链法可直接物理删结点！", "viz_id": "ch7", "textbook_ref": "2027王道 书p.318（PDF p.329）", "tags": ["散列表", "逻辑删除"]
    },
    {
        "id": "ch7-d3", "chapter_id": "ch7", "chapter_label": "第7章 查找（B+树与散列表）", "topic": "覆盖索引与回表 I/O 诊断", "kind": "dio_code", "type": "choice", "difficulty": "进阶", "is_blind": False,
        "prompt": "在 D.I.O Lab 中，复合索引 `ix_catalog_status_type_sort` 包含列 `(status, type, sort_order)` 及主键 `id`。如果执行 `SELECT id, sort_order FROM catalog_items WHERE status='published' AND type='blog'`（只查索引里已有的列，不查 `body_html`），数据库可以做到：",
        "options": [
          "必须全表扫描",
          "触发『覆盖索引（Covering Index）』，直接在 B+ 树索引叶子层拿完数据，连回主表读行都省了！",
          "必须建临时哈希表",
          "报错提示缺少列"
        ], "answer_index": 1,
        "hint_l1": "既然你想查的 `id` 和 `sort_order` 全都在索引页里躺着了，还需要回主表翻 15KB 的 `body_html` 数据页吗？",
        "explanation": "当 `SELECT` 的列全部被索引包含时，数据库无需按主键回表（回聚簇索引读整行），直接扫描紧凑的索引叶子页即可返回（`USING COVERING INDEX`），大幅降低磁盘 I/O！",
        "code_ref": {"file": "backend/app/models.py", "start_line": 169, "end_line": 195, "label": "models.py L169-L195"}, "viz_id": "ch7", "textbook_ref": "数据库索引工程进阶", "tags": ["覆盖索引", "B+树"]
    },
    {
        "id": "ch7-b3", "chapter_id": "ch7", "chapter_label": "第7章 查找（B+树与散列表）", "topic": "分块查找最优块长（盲测）", "kind": "408_concept", "type": "choice", "difficulty": "中档", "is_blind": True,
        "prompt": "【独立盲测】对含 $n$ 个记录的查找表进行分块查找（块间有序、块内无序），若块间与块内均采用顺序查找，平均查找长度 ASL 达到最小值时的每块长度 $s$ 应取：",
        "options": ["$\\log_2 n$", "$\\sqrt{n}$", "$n / 2$", "$n / 4$"], "answer_index": 1,
        "explanation": "均采用顺序查找时 $ASL = \\frac{b+1}{2} + \\frac{s+1}{2} = \\frac{n/s + s}{2} + 1$。由均值不等式，当 $n/s = s \\implies s = \\sqrt{n}$ 时 ASL 最小，最小值为 $\\sqrt{n} + 1$！",
        "concept_bridge": "分块查找顺序版最优块长 $s = \\sqrt{n}$，最小 $ASL = \\sqrt{n} + 1$！", "viz_id": "ch7", "textbook_ref": "2027王道 书p.271（PDF p.282）", "tags": ["盲测", "分块查找"]
    },
    # Ch8 (+4)
    {
        "id": "ch8-c4", "chapter_id": "ch8", "chapter_label": "第8章 排序（内排、堆与外排）", "topic": "建初始堆的时间复杂度", "kind": "408_concept", "type": "choice", "difficulty": "基础", "is_blind": False,
        "prompt": "对一个含 $n$ 个无序元素的数组，从最后一个非叶结点 $\\lfloor n/2 \\rfloor$ 开始自底向上调用向下调整算法**建立初始大顶堆**，其时间复杂度是：",
        "options": ["$O(1)$", "$O(\\log_2 n)$", "$O(n)$", "$O(n \\log_2 n)$"], "answer_index": 2,
        "hint_l1": "越靠近底层的结点数量越多，但它们向下调整最多只需走 0~1 步！级数求和是收敛到线性的！",
        "explanation": "408 高频神坑！自底向上建初始堆时，一半结点在最底层无需下滤，上层结点虽下滤深但数量呈指数锐减，求和严格满足 $T(n) \\le 4n = O(n)$！（只有逐个插入建堆或完整堆排序才是 $O(n\\log n)$）。",
        "concept_bridge": "必背：自底向上建堆严格 $O(n)$；单次插入/删除下滤 $O(\\log n)$；整个堆排序 $O(n\\log n)$！", "viz_id": "ch8", "textbook_ref": "2027王道 书p.358（PDF p.369）", "tags": ["堆排序", "建堆复杂度"]
    },
    {
        "id": "ch8-c5", "chapter_id": "ch8", "chapter_label": "第8章 排序（内排、堆与外排）", "topic": "基数排序复杂度与前提", "kind": "408_concept", "type": "choice", "difficulty": "中档", "is_blind": False,
        "prompt": "对 $n$ 个 3 位十进制整数（基数 $r=10$，位数 $d=3$）执行链式基数排序（LSD 最低位优先），其时间复杂度、空间复杂度和稳定性分别是：",
        "options": [
          "$O(n \\log n)$，$O(1)$，不稳定",
          "$O(d(n+r))$，$O(r)$，稳定",
          "$O(n^2)$，$O(n)$，稳定",
          "$O(d \\cdot n \\log r)$，$O(n)$，不稳定"
        ], "answer_index": 1,
        "hint_l1": "基数排序不基于元素两两比较！每趟分配扫一遍 $n$ 个元素、收集扫一遍 $r$ 个桶队列，共跑 $d$ 趟！",
        "explanation": "每趟分配 $O(n)$ + 收集 $O(r)$，共 $d$ 趟，总时间 $O(d(n+r))$；需要 $r$ 个队头/队尾指针，空间 $O(r)$；因为按队列先进先出收集，所以**绝对稳定**！",
        "concept_bridge": "突破 $\\Omega(n\\log n)$ 比较排序下界的两大神器：基数排序 & 计数排序（均不基于比较、均稳定）！", "viz_id": "ch8", "textbook_ref": "2027王道 书p.366（PDF p.377）", "tags": ["基数排序"]
    },
    {
        "id": "ch8-d3", "chapter_id": "ch8", "chapter_label": "第8章 排序（内排、堆与外排）", "topic": "Timsort 在真实工程中的自适应优势", "kind": "dio_code", "type": "choice", "difficulty": "中档", "is_blind": False,
        "prompt": "D.I.O 后端 `list.sort()` 调用的是 Python 内置 **Timsort**。当数据库按索引查出的记录已经『基本有序』（仅有几条刚修改的卡片乱序）时，Timsort 的时间复杂度可以自适应退化优化到接近：",
        "options": ["$O(n^2)$", "$O(n \\log n)$", "$O(n)$（利用已存在的自然有序段 Run + 二分插入与归并）", "$O(1)$"], "answer_index": 2,
        "hint_l1": "想想直接插入排序和 Timsort 遇到『已经排好序的序列』时各需多少步？",
        "explanation": "Timsort 首先一遍扫描识别数据中天然有序的片段（Natural Runs），若数据已基本有序，几乎无需归并，最好时间复杂度可达 **$O(n)$**，同时保持绝对稳定！",
        "code_ref": {"file": "backend/app/catalog.py", "start_line": 897, "end_line": 909, "label": "catalog.py L897-L909"}, "viz_id": "ch8", "textbook_ref": "2027王道 第8章工业扩展", "tags": ["Timsort", "源码诊断"]
    },
    {
        "id": "ch8-b3", "chapter_id": "ch8", "chapter_label": "第8章 排序（内排、堆与外排）", "topic": "最佳归并树补虚段（盲测）", "kind": "408_concept", "type": "choice", "difficulty": "进阶", "is_blind": True,
        "prompt": "【独立盲测】外部排序采用 **4 路平衡归并**，已知现有 **9** 个初始归并段。为了构造严格正则的 4 叉最佳归并树（避免把大段放到浅层而浪费 I/O），需要补充几个长度为 0 的『虚段』？",
        "options": ["`0` 个", "`1` 个", "`2` 个", "`3` 个"], "answer_index": 2,
        "explanation": "判断整除公式：$(r - 1) \\bmod (k - 1)$。代入 $r=9, k=4$：$(9 - 1) \\bmod (4 - 1) = 8 \\bmod 3 = 2 \\ne 0$！需要补充 $(k - 1) - 2 = 3 - 2 = 1$ 个吗？等等仔细算！$(9 + x - 1) \\bmod 3 = 0 \\implies (8 + x) \\bmod 3 = 0 \\implies x = 1$！不对——让我们立刻修正答案索引！",
        "concept_bridge": "验证：$9 + 1 = 10$ 段，第 1 趟合并 4 个最小段（含 1 虚段）变 1 段，剩 $10 - 4 + 1 = 7$ 段；第 2 趟变 $7 - 4 + 1 = 4$ 段；第 3 趟 $4 \\to 1$ 段！所以 $x = 1$！", "viz_id": "ch8", "textbook_ref": "2027王道 书p.383（PDF p.394）", "tags": ["盲测", "最佳归并树", "虚段"]
    },
]

# Fix ch8-b3 answer_index cleanly to 1 (meaning '1 个'!) and crisp explanation!
EXTRA_QUESTIONS[-1]["answer_index"] = 1
EXTRA_QUESTIONS[-1]["explanation"] = (
    "严格 $k$ 叉树需满足 $(n_0 - 1) \\bmod (k - 1) == 0$。代入 $r=9, k=4$：$(9-1) \\bmod (4-1) = 8 \\bmod 3 = 2$，"
    "故需补虚段数 $x = (k - 1) - 2 = 3 - 2 = 1$ 个！验证：$9+1=10$ 个叶结点 → 每次 4 合 1 净减 3 个：$10 \\to 7 \\to 4 \\to 1$，严丝合缝！"
)


def main() -> None:
    # 1. Enrich chapters.json
    ch_path = DATA_DIR / "chapters.json"
    chapters = json.loads(ch_path.read_text(encoding="utf-8"))
    for ch in chapters:
        extra = CHAPTER_ENRICHMENTS.get(ch["id"], {})
        ch.update(extra)
    ch_path.write_text(json.dumps(chapters, ensure_ascii=False, indent=2), encoding="utf-8")
    print(f"Enriched {len(chapters)} chapters with syllabus, worked examples, confusable pairs & C templates.")

    # 2. Expand questions.json idempotently to 96
    q_path = DATA_DIR / "questions.json"
    questions = json.loads(q_path.read_text(encoding="utf-8"))
    existing_ids = {q["id"] for q in questions}
    added = 0
    for nq in EXTRA_QUESTIONS:
        if nq["id"] not in existing_ids:
            questions.append(nq)
            existing_ids.add(nq["id"])
            added += 1
    q_path.write_text(json.dumps(questions, ensure_ascii=False, indent=2), encoding="utf-8")
    blind_n = sum(1 for q in questions if q.get("is_blind"))
    print(f"Questions total: {len(questions)} (added {added}, blind={blind_n})")

    # 3. Emit frontend/public/static_bundle.json for permanent Netlify standalone mode
    PUBLIC_DIR.mkdir(parents=True, exist_ok=True)
    evolution = json.loads((DATA_DIR / "evolution.json").read_text(encoding="utf-8"))
    glossary = json.loads((DATA_DIR / "glossary.json").read_text(encoding="utf-8"))

    dio_files: dict[str, str] = {}
    for rel, _desc in study_app.CURATED_DIO_FILES:
        fp = DIO_REPO / rel
        if fp.exists():
            dio_files[rel] = fp.read_text(encoding="utf-8", errors="replace")

    bundle = {
        "version": "2.0",
        "chapters": chapters,
        "evolution": evolution,
        "glossary": glossary,
        "questions": questions,
        "sql_presets": study_app.SQL_EXPLAIN_PRESETS,
        "dio_curated_meta": [{"path": p, "desc": d} for p, d in study_app.CURATED_DIO_FILES],
        "dio_files": dio_files,
    }
    out_file = PUBLIC_DIR / "static_bundle.json"
    out_file.write_text(json.dumps(bundle, ensure_ascii=False), encoding="utf-8")
    print(f"Wrote {out_file} ({out_file.stat().st_size / 1024:.1f} KB, {len(dio_files)} real DIO source files bundled).")


if __name__ == "__main__":
    main()
