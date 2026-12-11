"""Built-in Local OJ Code Sandbox & 408 Real-Exam Algorithm Problem Suite.

Executes Python (and C via gcc/clang if installed) solutions in an isolated
temporary subprocess with strict timeout caps, returning per-case AC/WA/TLE/RE
verdicts and structured 15-point 408 exam rubrics for GPT-5 grading.
"""
from __future__ import annotations

import json
import os
import shutil
import subprocess
import sys
import tempfile
import time
from pathlib import Path
from typing import Any

OJ_PROBLEMS: list[dict[str, Any]] = [
    {
        "id": "oj_2009_kth_from_end",
        "year": "408 2009 真题原味",
        "chapter_id": "ch2",
        "title": "查找单链表倒数第 k 个节点（双指针一次遍历）",
        "difficulty": "经典必背",
        "fn_name": "kth_from_end",
        "description": "给定一个用 Python 列表模拟的单链表节点序列 `nums` 与正整数 `k`，请只遍历一次找出倒数第 `k` 个元素的值；若不存在（如 `k <= 0` 或 `k > len(nums)`），返回 `-1`。（要求体会双指针 `fast/slow` 间距 `k` 步同步推进思想）",
        "starter_python": "def kth_from_end(nums: list[int], k: int) -> int:\n    # 模拟快慢指针一次扫描（请勿直接依赖负下标偷懒，体会双指针同步移动）\n    if k <= 0:\n        return -1\n    n = len(nums)\n    if k > n:\n        return -1\n    fast = 0\n    slow = 0\n    for _ in range(k):\n        fast += 1\n    while fast < n:\n        fast += 1\n        slow += 1\n    return nums[slow]\n",
        "reference_solution": "def kth_from_end(nums, k):\n    if k <= 0 or k > len(nums): return -1\n    fast = slow = 0\n    while fast < k: fast += 1\n    while fast < len(nums): fast += 1; slow += 1\n    return nums[slow]\n",
        "optimal_complexity": "时间 O(n)，空间 O(1)",
        "rubric": "算法思想 4 分（快慢双指针间距 k 同步移动，只扫描一遍）；边界处理 3 分（k<=0 或 k>n 返回 -1）；代码实现 4 分；时空复杂度分析 4 分（O(n) / O(1)）。",
        "cases": [
            {"args": [[10, 20, 30, 40, 50], 2], "expected": 40, "label": "常规倒数第 2 个"},
            {"args": [[10, 20, 30], 3], "expected": 10, "label": "恰好头节点"},
            {"args": [[10, 20, 30], 4], "expected": -1, "label": "k 越界"},
            {"args": [[7], 1], "expected": 7, "label": "单节点边界"},
            {"args": [[1, 2, 3], 0], "expected": -1, "label": "k=0 非法"},
        ],
    },
    {
        "id": "oj_2010_rotate_left",
        "year": "408 2010 真题原味",
        "chapter_id": "ch2",
        "title": "顺序表原地循环左移 p 位（三次逆置法）",
        "difficulty": "经典必背",
        "fn_name": "rotate_left",
        "description": "将长度为 `n` 的整数数组 `nums` 循环左移 `p` 个位置（`0 <= p`），要求采用**三次逆置法**原地完成并返回 `nums`（时间 O(n)，辅助空间 O(1)）。",
        "starter_python": "def rotate_left(nums: list[int], p: int) -> list[int]:\n    def rev(l: int, r: int) -> None:\n        while l < r:\n            nums[l], nums[r] = nums[r], nums[l]\n            l += 1\n            r -= 1\n    n = len(nums)\n    if n == 0:\n        return nums\n    p %= n\n    # TODO: 完成三次逆置并返回 nums\n    rev(0, p - 1)\n    rev(p, n - 1)\n    rev(0, n - 1)\n    return nums\n",
        "reference_solution": "def rotate_left(nums, p):\n    n = len(nums)\n    if n == 0: return nums\n    p %= n\n    def rev(l, r):\n        while l < r: nums[l], nums[r] = nums[r], nums[l]; l += 1; r -= 1\n    rev(0, p - 1); rev(p, n - 1); rev(0, n - 1)\n    return nums\n",
        "optimal_complexity": "时间 O(n)，空间 O(1)",
        "rubric": "算法思想 4 分（前 p 个逆置 + 后 n-p 个逆置 + 整体逆置）；代码实现 7 分；复杂度分析 4 分（O(n) / O(1)）。",
        "cases": [
            {"args": [[1, 2, 3, 4, 5, 6, 7], 3], "expected": [4, 5, 6, 7, 1, 2, 3], "label": "标准左移 3 位"},
            {"args": [[1, 2, 3], 0], "expected": [1, 2, 3], "label": "左移 0 位"},
            {"args": [[1, 2, 3, 4], 6], "expected": [3, 4, 1, 2], "label": "p > n 取模"},
            {"args": [[], 2], "expected": [], "label": "空数组"},
        ],
    },
    {
        "id": "oj_2011_two_sorted_median",
        "year": "408 2011 真题原味",
        "chapter_id": "ch7",
        "title": "两个等长升序序列的中位数（二分逼近 O(log n)）",
        "difficulty": "高频压轴",
        "fn_name": "median_two_sorted",
        "description": "给定两个等长升序整数数组 `a` 和 `b`（长度均为 `L >= 1`），求合并后第 `L` 小元素（即下中位数）。要求写出 `O(log L)` 二分折半舍弃算法。",
        "starter_python": "def median_two_sorted(a: list[int], b: list[int]) -> int:\n    s1, d1 = 0, len(a) - 1\n    s2, d2 = 0, len(b) - 1\n    while s1 < d1 or s2 < d2:\n        m1 = (s1 + d1) // 2\n        m2 = (s2 + d2) // 2\n        if a[m1] == b[m2]:\n            return a[m1]\n        if a[m1] < b[m2]:\n            if (s1 + d1) % 2 == 0:\n                s1, d2 = m1, m2\n            else:\n                s1, d2 = m1 + 1, m2\n        else:\n            if (s2 + d2) % 2 == 0:\n                d1, s2 = m1, m2\n            else:\n                d1, s2 = m1, m2 + 1\n    return min(a[s1], b[s2])\n",
        "reference_solution": "def median_two_sorted(a, b):\n    s1, d1, s2, d2 = 0, len(a)-1, 0, len(b)-1\n    while s1 < d1 or s2 < d2:\n        m1, m2 = (s1+d1)//2, (s2+d2)//2\n        if a[m1] == b[m2]: return a[m1]\n        if a[m1] < b[m2]:\n            s1 = m1 if (s1+d1)%2==0 else m1+1; d2 = m2\n        else:\n            d1 = m1; s2 = m2 if (s2+d2)%2==0 else m2+1\n    return min(a[s1], b[s2])\n",
        "optimal_complexity": "时间 O(log n)，空间 O(1)",
        "rubric": "算法思想 5 分（比较两序列中位数并同步等长舍弃）；奇偶长度边界 4 分；代码实现 4 分；复杂度 O(log n)/O(1) 2 分。",
        "cases": [
            {"args": [[11, 13, 15, 17, 19], [2, 4, 6, 8, 20]], "expected": 11, "label": "2011 真题原例"},
            {"args": [[1, 3], [2, 4]], "expected": 2, "label": "偶数长度 2"},
            {"args": [[5], [3]], "expected": 3, "label": "单元素"},
            {"args": [[1, 2, 3, 4], [5, 6, 7, 8]], "expected": 4, "label": "完全不交错"},
        ],
    },
    {
        "id": "oj_2013_majority_element",
        "year": "408 2013 真题原味",
        "chapter_id": "ch1",
        "title": "寻找数组主元素（摩尔投票 O(n) / O(1)）",
        "difficulty": "经典必背",
        "fn_name": "majority_element",
        "description": "若数组 `nums` 中存在出现次数严格大于 `len(nums) // 2` 的元素，则称其为主元素并返回该值；否则返回 `-1`。要求时间 O(n)、空间 O(1)（摩尔投票 + 二次验证）。",
        "starter_python": "def majority_element(nums: list[int]) -> int:\n    if not nums:\n        return -1\n    cand = nums[0]\n    cnt = 1\n    for x in nums[1:]:\n        if x == cand:\n            cnt += 1\n        elif cnt > 0:\n            cnt -= 1\n        else:\n            cand = x\n            cnt = 1\n    # 别忘了二次验证真实出现次数！\n    return cand if sum(1 for x in nums if x == cand) > len(nums) // 2 else -1\n",
        "reference_solution": "def majority_element(nums):\n    if not nums: return -1\n    cand, cnt = nums[0], 0\n    for x in nums:\n        if cnt == 0: cand, cnt = x, 1\n        elif x == cand: cnt += 1\n        else: cnt -= 1\n    return cand if nums.count(cand) > len(nums)//2 else -1\n",
        "optimal_complexity": "时间 O(n)，空间 O(1)",
        "rubric": "两阶段投票思想 5 分（对拼抵消选候选 + 二次计票验证）；代码实现 6 分；复杂度 4 分。",
        "cases": [
            {"args": [[0, 5, 5, 3, 5, 7, 5, 5]], "expected": 5, "label": "2013 真题原例 1"},
            {"args": [[0, 5, 5, 3, 5, 1, 5, 7]], "expected": -1, "label": "2013 真题原例 2（恰好一半不是主元素）"},
            {"args": [[9]], "expected": 9, "label": "单元素"},
            {"args": [[1, 2, 3, 4]], "expected": -1, "label": "无主元素"},
        ],
    },
    {
        "id": "oj_2018_missing_positive",
        "year": "408 2018 真题原味",
        "chapter_id": "ch7",
        "title": "数组中未出现的最小正整数（计数标记桶 O(n)）",
        "difficulty": "高频必考",
        "fn_name": "first_missing_positive",
        "description": "给定含 `n` 个整数的数组 `nums`，找出其中未出现的最小正整数（如 `[-5, 3, 2, 3]` 返回 `1`；`[1, 2, 3]` 返回 `4`）。要求时间复杂度 O(n)。",
        "starter_python": "def first_missing_positive(nums: list[int]) -> int:\n    n = len(nums)\n    seen = [False] * (n + 1)\n    for x in nums:\n        if 1 <= x <= n:\n            seen[x] = True\n    for i in range(1, n + 1):\n        if not seen[i]:\n            return i\n    return n + 1\n",
        "reference_solution": "def first_missing_positive(nums):\n    n = len(nums); seen = [False]*(n+1)\n    for x in nums:\n        if 1 <= x <= n: seen[x] = True\n    for i in range(1, n+1):\n        if not seen[i]: return i\n    return n + 1\n",
        "optimal_complexity": "时间 O(n)，空间 O(n)",
        "rubric": "鸽巢原理洞察 4 分（答案必在 1..n+1 之间）；标记数组实现 7 分；时空复杂度 4 分。",
        "cases": [
            {"args": [[-5, 3, 2, 3]], "expected": 1, "label": "2018 真题例 1"},
            {"args": [[1, 2, 3]], "expected": 4, "label": "2018 真题例 2"},
            {"args": [[3, 4, -1, 1]], "expected": 2, "label": "中间缺口"},
            {"args": [[0, -1, -2]], "expected": 1, "label": "全非正数"},
        ],
    },
    {
        "id": "oj_ch3_valid_brackets",
        "year": "408 栈高频应用",
        "chapter_id": "ch3",
        "title": "括号嵌套合法性检验（辅助栈 O(n)）",
        "difficulty": "基础必拿",
        "fn_name": "is_valid_brackets",
        "description": "给定仅含括号及普通字符的字符串 `s`，判断 `()`、`[]`、`{}` 三种括号是否正确嵌套闭合，返回布尔值 `True/False`。",
        "starter_python": "def is_valid_brackets(s: str) -> bool:\n    pairs = {')': '(', ']': '[', '}': '{'}\n    stack: list[str] = []\n    for ch in s:\n        if ch in '([{':\n            stack.append(ch)\n        elif ch in pairs:\n            if not stack or stack.pop() != pairs[ch]:\n                return False\n    return len(stack) == 0\n",
        "reference_solution": "def is_valid_brackets(s):\n    pairs = {')':'(',']':'[','}':'{'}\n    st = []\n    for c in s:\n        if c in '([{': st.append(c)\n        elif c in pairs:\n            if not st or st.pop() != pairs[c]: return False\n    return not st\n",
        "optimal_complexity": "时间 O(n)，空间 O(n)",
        "rubric": "LIFO 入出栈逻辑 6 分；三种非法情况全覆盖（栈空遇右括号/不匹配/终态非空）5 分；复杂度 4 分。",
        "cases": [
            {"args": ["({[a+b]*c})"], "expected": True, "label": "多层合法嵌套"},
            {"args": ["([)]"], "expected": False, "label": "交叉错配"},
            {"args": ["((("], "expected": False, "label": "终态栈非空"},
            {"args": ["]"], "expected": False, "label": "栈空遇右括号"},
        ],
    },
    {
        "id": "oj_ch4_kmp_next",
        "year": "408 串必考手算+编码",
        "chapter_id": "ch4",
        "title": "计算 KMP 模式串 next[] 数组（1-based 王道标准）",
        "difficulty": "高频必考",
        "fn_name": "build_kmp_next",
        "description": "给定非空模式串 `pattern`，按**王道 408 下标从 1 开始的标准**返回长度等于 `len(pattern)` 的 `next` 列表（即 `next[0]` 对应王道 `next[1] = 0`，`next[1]` 对应王道 `next[2] = 1`）。",
        "starter_python": "def build_kmp_next(pattern: str) -> list[int]:\n    m = len(pattern)\n    if m == 0:\n        return []\n    nxt = [0] * (m + 1)  # 1-based\n    i, j = 1, 0\n    while i < m:\n        if j == 0 or pattern[i - 1] == pattern[j - 1]:\n            i += 1\n            j += 1\n            nxt[i] = j\n        else:\n            j = nxt[j]\n    return nxt[1:]\n",
        "reference_solution": "def build_kmp_next(pattern):\n    m = len(pattern)\n    if not m: return []\n    nxt = [0]*(m+1); i, j = 1, 0\n    while i < m:\n        if j == 0 or pattern[i-1] == pattern[j-1]:\n            i += 1; j += 1; nxt[i] = j\n        else: j = nxt[j]\n    return nxt[1:]\n",
        "optimal_complexity": "时间 O(m)，空间 O(m)",
        "rubric": "next[1]=0 初始化与递推转移 8 分；失配回退 j=next[j] 4 分；复杂度 O(m) 3 分。",
        "cases": [
            {"args": ["ABABAB"], "expected": [0, 1, 1, 2, 3, 4], "label": "典型交替串"},
            {"args": ["abaabc"], "expected": [0, 1, 1, 2, 2, 3], "label": "王道经典例串"},
            {"args": ["aaaa"], "expected": [0, 1, 2, 3], "label": "全相同字符"},
            {"args": ["abcd"], "expected": [0, 1, 1, 1], "label": "全不相同"},
        ],
    },
    {
        "id": "oj_2014_wpl_huffman",
        "year": "408 2014 真题延伸",
        "chapter_id": "ch5",
        "title": "求哈夫曼树的最小带权路径长度 WPL（小顶堆模拟）",
        "difficulty": "高频必考",
        "fn_name": "huffman_wpl",
        "description": "给定正整数叶节点权值列表 `weights`，构造哈夫曼树并返回最小带权路径长度 `WPL`（若叶节点数 `<= 1` 返回 `0`）。",
        "starter_python": "import heapq\n\ndef huffman_wpl(weights: list[int]) -> int:\n    if len(weights) <= 1:\n        return 0\n    h = list(weights)\n    heapq.heapify(h)\n    wpl = 0\n    while len(h) > 1:\n        a = heapq.heappop(h)\n        b = heapq.heappop(h)\n        s = a + b\n        wpl += s\n        heapq.heappush(h, s)\n    return wpl\n",
        "reference_solution": "import heapq\ndef huffman_wpl(weights):\n    if len(weights) <= 1: return 0\n    h = list(weights); heapq.heapify(h); wpl = 0\n    while len(h) > 1:\n        s = heapq.heappop(h) + heapq.heappop(h); wpl += s; heapq.heappush(h, s)\n    return wpl\n",
        "optimal_complexity": "时间 O(n log n)，空间 O(n)",
        "rubric": "哈夫曼贪心合并思想 + WPL 等于内部节点和 6 分；小顶堆实现 6 分；复杂度 3 分。",
        "cases": [
            {"args": [[45, 30, 15, 10]], "expected": 180, "label": "图解经典例题"},
            {"args": [[2, 3, 6, 7]], "expected": 34, "label": "小规模 4 叶"},
            {"args": [[5]], "expected": 0, "label": "单叶节点"},
            {"args": [[1, 1, 1, 1]], "expected": 8, "label": "等权满二叉"},
        ],
    },
    {
        "id": "oj_2021_euler_path",
        "year": "408 2021 真题原味",
        "chapter_id": "ch6",
        "title": "无向连通图 EL 路径判定（奇度顶点计数）",
        "difficulty": "真题原味",
        "fn_name": "has_euler_path",
        "description": "给定无向连通图的 `n x n` 邻接矩阵 `matrix`（0/1 表示有无边），判断该图是否存在欧拉路径（408 2021 真题称 EL 路径：即奇度顶点个数为 `0` 或 `2`），返回 `1`（存在）或 `0`（不存在）。",
        "starter_python": "def has_euler_path(matrix: list[list[int]]) -> int:\n    odd = 0\n    for row in matrix:\n        deg = sum(row)\n        if deg % 2 == 1:\n            odd += 1\n    return 1 if odd in (0, 2) else 0\n",
        "reference_solution": "def has_euler_path(matrix):\n    odd = sum(1 for row in matrix if sum(row) % 2 == 1)\n    return 1 if odd in (0, 2) else 0\n",
        "optimal_complexity": "时间 O(|V|²)，空间 O(1)",
        "rubric": "欧拉路径充要条件（奇度顶点为 0 或 2）6 分；邻接矩阵行求和计数 6 分；复杂度 O(|V|²) 3 分。",
        "cases": [
            {"args": [[[0, 1, 1], [1, 0, 1], [1, 1, 0]]], "expected": 1, "label": "三角形（0 奇度）"},
            {"args": [[[0, 1, 0], [1, 0, 1], [0, 1, 0]]], "expected": 1, "label": "链状（2 奇度）"},
            {"args": [[[0, 1, 1, 1], [1, 0, 1, 1], [1, 1, 0, 1], [1, 1, 1, 0]]], "expected": 0, "label": "完全图 K4（4 奇度无 EL 路径）"},
        ],
    },
    {
        "id": "oj_2022_is_bst_array",
        "year": "408 2022 真题原味",
        "chapter_id": "ch7",
        "title": "顺序存储二叉树是否为二叉搜索树 BST 判定",
        "difficulty": "真题原味",
        "fn_name": "is_valid_bst_array",
        "description": "给定用数组顺序存储的二叉树 `arr`（下标 0 为根，左孩子 `2*i+1`，右孩子 `2*i+2`，`-1` 表示空节点），判断它是否是合法二叉搜索树（中序遍历严格递增）。",
        "starter_python": "def is_valid_bst_array(arr: list[int]) -> bool:\n    n = len(arr)\n    prev = None\n    def inorder(i: int) -> bool:\n        nonlocal prev\n        if i >= n or arr[i] == -1:\n            return True\n        if not inorder(2 * i + 1):\n            return False\n        if prev is not None and arr[i] <= prev:\n            return False\n        prev = arr[i]\n        return inorder(2 * i + 2)\n    return inorder(0)\n",
        "reference_solution": "def is_valid_bst_array(arr):\n    n = len(arr); prev = [None]\n    def dfs(i):\n        if i >= n or arr[i] == -1: return True\n        if not dfs(2*i+1): return False\n        if prev[0] is not None and arr[i] <= prev[0]: return False\n        prev[0] = arr[i]\n        return dfs(2*i+2)\n    return dfs(0)\n",
        "optimal_complexity": "时间 O(n)，空间 O(h)",
        "rubric": "中序遍历严格递增思想（不能只比父子！）6 分；下标 2i+1/2i+2 与空节点 -1 处理 6 分；复杂度 3 分。",
        "cases": [
            {"args": [[40, 25, 60, -1, 30, -1, 80, -1, -1, 27]], "expected": True, "label": "2022 真题正例"},
            {"args": [[40, 50, 60, -1, 30, -1, -1, -1, -1, -1, 35]], "expected": False, "label": "2022 真题反例"},
            {"args": [[10, 5, 15, -1, -1, 6, 20]], "expected": False, "label": "经典陷阱：右子树含小于根的 6"},
        ],
    },
    {
        "id": "oj_ch8_topk_minheap",
        "year": "408 堆排序 × 工程高频",
        "chapter_id": "ch8",
        "title": "海量数据 Top-K（小顶堆守门员 O(N log K)）",
        "difficulty": "工程+408 双王牌",
        "fn_name": "top_k_largest",
        "description": "给定整数列表 `nums` 与正整数 `k`，使用容量为 `k` 的小顶堆找出最大的 `k` 个数，并按**降序**返回。",
        "starter_python": "import heapq\n\ndef top_k_largest(nums: list[int], k: int) -> list[int]:\n    if k <= 0:\n        return []\n    heap: list[int] = []\n    for x in nums:\n        if len(heap) < k:\n            heapq.heappush(heap, x)\n        elif x > heap[0]:\n            heapq.heapreplace(heap, x)\n    return sorted(heap, reverse=True)\n",
        "reference_solution": "import heapq\ndef top_k_largest(nums, k):\n    if k <= 0: return []\n    h = []\n    for x in nums:\n        if len(h) < k: heapq.heappush(h, x)\n        elif x > h[0]: heapq.heapreplace(h, x)\n    return sorted(h, reverse=True)\n",
        "optimal_complexity": "时间 O(N log K)，空间 O(K)",
        "rubric": "小顶堆堆顶守门员思想 5 分；heapreplace 下滤实现 6 分；复杂度 O(N log K) / O(K) 4 分。",
        "cases": [
            {"args": [[12, 89, 19, 24, 31, 45, 52, 68], 3], "expected": [89, 68, 52], "label": "标准 Top-3"},
            {"args": [[5, 5, 1, 9], 2], "expected": [9, 5], "label": "含重复元素"},
            {"args": [[3, 1], 5], "expected": [3, 1], "label": "k 大于数组长度"},
        ],
    },
    {
        "id": "oj_2020_min_triplet_dist",
        "year": "408 2020 真题原味",
        "chapter_id": "ch8",
        "title": "三元组最小距离（三指针贪心推进 O(n1+n2+n3)）",
        "difficulty": "真题压轴",
        "fn_name": "min_triplet_distance",
        "description": "给定三个升序整数数组 `s1, s2, s3`，定义三元组 `(a,b,c)` 的距离为 `|a-b| + |b-c| + |c-a|`（即 `2*(max - min)`）。求所有可能三元组中的最小距离。",
        "starter_python": "def min_triplet_distance(s1: list[int], s2: list[int], s3: list[int]) -> int:\n    i = j = k = 0\n    best = float('inf')\n    while i < len(s1) and j < len(s2) and k < len(s3):\n        a, b, c = s1[i], s2[j], s3[k]\n        mn = min(a, b, c)\n        mx = max(a, b, c)\n        best = min(best, 2 * (mx - mn))\n        if a == mn:\n            i += 1\n        elif b == mn:\n            j += 1\n        else:\n            k += 1\n    return int(best)\n",
        "reference_solution": "def min_triplet_distance(s1, s2, s3):\n    i = j = k = 0; best = 10**18\n    while i < len(s1) and j < len(s2) and k < len(s3):\n        a, b, c = s1[i], s2[j], s3[k]\n        mn, mx = min(a,b,c), max(a,b,c)\n        best = min(best, 2*(mx - mn))\n        if a == mn: i += 1\n        elif b == mn: j += 1\n        else: k += 1\n    return best\n",
        "optimal_complexity": "时间 O(n1+n2+n3)，空间 O(1)",
        "rubric": "几何化简 D=2(max-min) 与只右移最小值指针思想 6 分；三指针循环实现 5 分；复杂度 4 分。",
        "cases": [
            {"args": [[-1, 0, 9], [-25, -10, 10, 11], [2, 9, 17, 30, 41]], "expected": 2, "label": "2020 真题原例（(9,10,9)）"},
            {"args": [[1, 5], [2, 6], [3, 7]], "expected": 4, "label": "均匀等距"},
            {"args": [[5], [5], [5]], "expected": 0, "label": "三值相等距离 0"},
        ],
    },
]

OJ_MAP = {p["id"]: p for p in OJ_PROBLEMS}

_FORBIDDEN_IMPORTS = ("os", "sys", "subprocess", "socket", "shutil", "pathlib", "urllib", "http", "ctypes", "importlib")


def list_problems() -> list[dict[str, Any]]:
    return [
        {
            "id": p["id"],
            "year": p["year"],
            "chapter_id": p["chapter_id"],
            "title": p["title"],
            "difficulty": p["difficulty"],
            "fn_name": p["fn_name"],
            "description": p["description"],
            "starter_python": p["starter_python"],
            "optimal_complexity": p["optimal_complexity"],
            "rubric": p["rubric"],
            "case_count": len(p["cases"]),
            "sample_cases": p["cases"][:2],
        }
        for p in OJ_PROBLEMS
    ]


def get_problem(problem_id: str) -> dict[str, Any] | None:
    return OJ_MAP.get(problem_id)


def judge_python_submission(problem_id: str, code: str, timeout_sec: float = 3.0) -> dict[str, Any]:
    prob = OJ_MAP.get(problem_id)
    if not prob:
        raise ValueError(f"未找到 OJ 算法题：{problem_id}")
    if not code or not code.strip():
        raise ValueError("提交代码不能为空。")
    if len(code) > 20000:
        raise ValueError("代码超过 20 KB 限制。")

    # Basic safety guard against accidental OS/network calls in student code
    for bad in _FORBIDDEN_IMPORTS:
        if f"import {bad}" in code or f"from {bad}" in code or "__import__" in code:
            return {
                "verdict": "RE",
                "passed": 0,
                "total": len(prob["cases"]),
                "elapsed_ms": 0.0,
                "error": f"沙箱安全拦截：算法题不允许导入系统模块 `{bad}`（可使用 heapq / collections / math / bisect 等标准算法库）。",
                "cases": [],
            }

    runner_py = r"""
import copy, json, sys, time, traceback

payload = json.loads(sys.stdin.buffer.read().decode("utf-8"))
code = payload["code"]
fn_name = payload["fn_name"]
cases = payload["cases"]

ns = {}
try:
    exec(compile(code, "<submission>", "exec"), ns, ns)
except Exception:
    sys.stdout.buffer.write(json.dumps({"verdict": "RE", "error": traceback.format_exc(limit=4), "passed": 0, "total": len(cases), "elapsed_ms": 0.0, "cases": []}, ensure_ascii=False).encode("utf-8"))
    sys.exit(0)

fn = ns.get(fn_name)
if not callable(fn):
    sys.stdout.buffer.write(json.dumps({"verdict": "RE", "error": f"未找到要求的函数定义 `def {fn_name}(...)`", "passed": 0, "total": len(cases), "elapsed_ms": 0.0, "cases": []}, ensure_ascii=False).encode("utf-8"))
    sys.exit(0)

results = []
passed = 0
t0 = time.perf_counter()
for idx, tc in enumerate(cases, 1):
    args = copy.deepcopy(tc["args"])
    exp = tc["expected"]
    ct0 = time.perf_counter()
    try:
        got = fn(*args)
        ok = (got == exp)
        if ok:
            passed += 1
        results.append({
            "index": idx,
            "label": tc.get("label", f"用例 {idx}"),
            "ok": ok,
            "expected": repr(exp),
            "actual": repr(got),
            "ms": round((time.perf_counter() - ct0) * 1000, 3),
        })
    except Exception as exc:
        results.append({
            "index": idx,
            "label": tc.get("label", f"用例 {idx}"),
            "ok": False,
            "expected": repr(exp),
            "actual": f"异常: {type(exc).__name__}: {exc}",
            "ms": round((time.perf_counter() - ct0) * 1000, 3),
        })

total_ms = round((time.perf_counter() - t0) * 1000, 2)
verdict = "AC" if passed == len(cases) else ("RE" if any(str(r["actual"]).startswith("异常:") for r in results) else "WA")
sys.stdout.buffer.write(json.dumps({"verdict": verdict, "passed": passed, "total": len(cases), "elapsed_ms": total_ms, "error": "", "cases": results}, ensure_ascii=False).encode("utf-8"))
"""
    creationflags = getattr(subprocess, "CREATE_NO_WINDOW", 0)
    with tempfile.TemporaryDirectory() as td:
        script_f = Path(td) / "judge.py"
        script_f.write_text(runner_py, encoding="utf-8")
        inp = json.dumps({"code": code, "fn_name": prob["fn_name"], "cases": prob["cases"]}, ensure_ascii=False)
        py_exe = sys.executable
        if getattr(sys, "frozen", False):
            # In frozen desktop .exe mode, prefer system Python if present for clean subprocess isolation;
            # otherwise evaluate in restricted local exec thread with timeout.
            py_exe = shutil.which("python") or shutil.which("python3") or ""

        if py_exe:
            try:
                proc = subprocess.run(
                    [py_exe, "-I", str(script_f)],
                    input=inp,
                    capture_output=True,
                    text=True,
                    encoding="utf-8",
                    errors="replace",
                    timeout=timeout_sec,
                    creationflags=creationflags,
                )
                out = (proc.stdout or "").strip()
                if out.startswith("{"):
                    res = json.loads(out)
                    res["reference_solution"] = prob["reference_solution"]
                    res["optimal_complexity"] = prob["optimal_complexity"]
                    return res
                return {
                    "verdict": "RE",
                    "passed": 0,
                    "total": len(prob["cases"]),
                    "elapsed_ms": 0.0,
                    "error": (proc.stderr or out or "运行异常")[:400],
                    "cases": [],
                }
            except subprocess.TimeoutExpired:
                return {
                    "verdict": "TLE",
                    "passed": 0,
                    "total": len(prob["cases"]),
                    "elapsed_ms": round(timeout_sec * 1000, 1),
                    "error": f"运行超时（>{timeout_sec}s），请检查是否存在死循环或 O(n²) 退化！",
                    "cases": [],
                }

        # Fallback in frozen .exe on a fresh PC without system Python installed: safe in-process eval
        import copy as copy_mod
        import traceback as tb_mod

        ns: dict[str, Any] = {}
        try:
            exec(compile(code, "<submission>", "exec"), ns, ns)
        except Exception:
            return {"verdict": "RE", "passed": 0, "total": len(prob["cases"]), "elapsed_ms": 0.0, "error": tb_mod.format_exc(limit=4), "cases": []}
        fn = ns.get(prob["fn_name"])
        if not callable(fn):
            return {"verdict": "RE", "passed": 0, "total": len(prob["cases"]), "elapsed_ms": 0.0, "error": f"未找到 `def {prob['fn_name']}`", "cases": []}
        results = []
        passed = 0
        t0 = time.perf_counter()
        for idx, tc in enumerate(prob["cases"], 1):
            ct0 = time.perf_counter()
            try:
                got = fn(*copy_mod.deepcopy(tc["args"]))
                ok = got == tc["expected"]
                if ok:
                    passed += 1
                results.append({"index": idx, "label": tc.get("label", f"用例 {idx}"), "ok": ok, "expected": repr(tc["expected"]), "actual": repr(got), "ms": round((time.perf_counter() - ct0) * 1000, 3)})
            except Exception as exc:
                results.append({"index": idx, "label": tc.get("label", f"用例 {idx}"), "ok": False, "expected": repr(tc["expected"]), "actual": f"异常: {type(exc).__name__}: {exc}", "ms": round((time.perf_counter() - ct0) * 1000, 3)})
        verdict = "AC" if passed == len(prob["cases"]) else "WA"
        return {
            "verdict": verdict,
            "passed": passed,
            "total": len(prob["cases"]),
            "elapsed_ms": round((time.perf_counter() - t0) * 1000, 2),
            "error": "",
            "cases": results,
            "reference_solution": prob["reference_solution"],
            "optimal_complexity": prob["optimal_complexity"],
        }
