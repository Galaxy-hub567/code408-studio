# Code408 Studio — 408 数据结构 × 任意真实工程源码交叉学习软件

[![CI & Desktop Build](https://github.com/Galaxy-hub567/code408-studio/actions/workflows/ci.yml/badge.svg)](https://github.com/Galaxy-hub567/code408-studio/actions/workflows/ci.yml)
[![Live Web App](https://img.shields.io/badge/Live%20Studio-code408--studio.netlify.app-1A73E8?style=flat)](https://code408-studio.netlify.app)
[![Python 3.12](https://img.shields.io/badge/Backend-Python%203.12%20Zero--Deps-137333?style=flat)](app.py)
[![Desktop App](https://img.shields.io/badge/Desktop-Windows%20WebView2%20.exe-1B1C1D?style=flat)](desktop_app.py)

> 将 **2027 王道《数据结构》+ 严蔚敏《数据结构（C语言版）》** 与 **真实软件工程源码（内置 D.I.O Lab，并支持导入任意 GitHub 仓库/本地项目自动 AST 剖析）**、**16 张 Nano Banana 教科书级高清图解**、以及 **ChatGPT Plus/Pro（GPT-5 订阅直连）多模型 AI 导师** 深度融合的跨学科学习软件。

- **永久在线网页版（Netlify 全球 CDN 秒开）**：https://code408-studio.netlify.app
- **独立 Windows 桌面软件**：内置 Microsoft Edge WebView2 原生桌面窗口 + 零依赖嵌入式后端，双击 `Code408 Studio.exe` 即开即用（无浏览器地址栏、自动桥接本机 ChatGPT 订阅、关闭窗口自动优雅退出）。

---

## 核心特性

1. **Google AI Studio 极简舒展界面**：
   - 严格遵循 `<= 2` 栏与零常驻边栏原则：左侧抽屉导航 + 右侧滑出式 **`Ask GPT-5`** 导师面板，支持暖纸浅色（`#F7F6F2`）与 Google AI Studio 哑光黑（`#131314`）一键切换。
   - 交叉工作台支持 **`双栏对照`**、**`沉浸精读`**（780px 居中阅读）、**`源码与仿真`** 三态切换。
2. **16 张 Nano Banana 高清教科书级图解（全 8 章 × 每章 2 张）**：
   - 统一瑞士扁平矢量暖纸风格（1344×756 高清 WebP，总计仅 1.10 MB），覆盖大 O 增长拐点、存储层次、顺序表 vs 链表、O(1) LRU 双链、LIFO 栈帧、循环队列与 deque 滑窗、KMP `next[]`、倒排索引、二叉树遍历与 DOM 剪枝、哈夫曼与并查集、有向有环图 BFS、Dijkstra/MST/拓扑、SQLite 复合 B+ 树索引、AVL 旋转与拉链散列、快排 vs 归并、小顶堆 Top-K。
   - 支持全屏灯箱缩放、键盘 `← / →` 翻页与原图下载。
3. **2027 王道 × 严蔚敏 8 章深度题库与防泄题盲测**：
   - 逐节考纲定位表（含 `★★★` 考频与精准书页 / PDF `p+11` 页序）、手算例题与「遮罩主动回忆」、高频易混矩阵、规范 C 模板、**96 道题**（含 **24 道严格隔离盲测题**）与 6 条式蒸馏笔记。
4. **任意项目 × 408 自动剖析中心**：
   - 支持 **GitHub 公开仓库 URL / 文件夹上传 / 本地硬盘路径 AST 扫描 / 粘贴代码片段** 四种方式导入任何项目，自动识别与 408 全 8 章的精确交互行号与嵌套循环复杂度热点。
5. **多 AI 引擎接入（零 API 费直连你的 ChatGPT 订阅）**：
   - 复用本机官方 Codex CLI ChatGPT OAuth 登录态（支持 `极速 / 标准 / 深度思考` + SSE 思维链 + Mermaid 矢量图缩放与高清 PNG 导出 + 一键基于当前源码出题并入库）；亦可自由切换 OpenAI / DeepSeek / OpenRouter / 本地 Ollama 或 Google Gemini API。

---

## 快速启动与打包软件

### 1. 直接运行 Windows 桌面软件
- 在本机已打包路径直接双击：`release/Code408 Studio/Code408 Studio.exe`（可右键「固定到任务栏」或发送到桌面快捷方式）。
- 或在任意环境自己一键重新打包：
  ```powershell
  cd frontend; npm ci; npm run build; cd ..
  python -m pip install pywebview pyinstaller pillow
  python scripts/generate_icon.py
  python scripts/build_desktop.py
  ```
  产物将生成在 `release/Code408 Studio/Code408 Studio.exe` 与便携发布包 `release/Code408-Studio-Windows-x64.zip`。

### 2. 开发 / 网页桥接模式
```powershell
# 启动本地服务（零第三方依赖，自动供 https://code408-studio.netlify.app 桥接 GPT-5 订阅）
$env:PYTHONUTF8 = "1"
python app.py --port 8788
```

### 3. 自动化测试
```powershell
python -m unittest discover -s tests -v
```
