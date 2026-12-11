# Code408 Studio v4.0 — 408 数据结构 × 任意真实工程源码交叉学习软件

[![CI & Desktop Build](https://github.com/Galaxy-hub567/code408-studio/actions/workflows/ci.yml/badge.svg)](https://github.com/Galaxy-hub567/code408-studio/actions/workflows/ci.yml)
[![Live Web App](https://img.shields.io/badge/Live%20Studio-code408--studio.onrender.com-46E3B7?style=flat)](https://code408-studio.onrender.com)
[![Python 3.12](https://img.shields.io/badge/Backend-Python%203.12%20%2B%20Tree--sitter-137333?style=flat)](app.py)
[![Desktop App](https://img.shields.io/badge/Desktop-Windows%20WebView2%20%2B%20Tray-1B1C1D?style=flat)](desktop_app.py)

> 将 **2027 王道《数据结构》+ 严蔚敏《数据结构（C语言版）》** 与 **真实软件工程源码（Tree-sitter 8 语言 AST + 跨文件调用图 + Git 增量复杂度体检）**、**16 张全中文可交互 Nano Banana 教科书级图解**、**FSRS-4.5 动态记忆排程 & 408 真题算法 OJ 沙箱**、以及 **ChatGPT Plus/Pro（GPT-5 订阅直连）多会话 AI 导师** 深度融合的成熟桌面 & 云端交叉学习软件。

- **Render 全栈在线版（完整 Python 后端 + FSRS + OJ 沙箱 + Tree-sitter AST）**：https://code408-studio.onrender.com
- **独立 Windows 桌面软件**：原生 Microsoft Edge WebView2 + `pystray` 系统托盘后台驻留 + 单实例防多开互斥锁 + 暖纸平滑启动页 + 窗口尺寸位置持久化，双击桌面图标即可零白屏秒开。

---

## v4.0 核心特性全景

1. **成熟桌面软件体验（`desktop_app.py`）**：
   - **单实例互斥锁**：重复点击桌面图标自动唤醒已有窗口，杜绝多开冲突。
   - **系统托盘后台常驻（`pystray`）**：关闭主窗口默认最小化到托盘，本地 GPT-5 订阅桥接持续待命；右键托盘可一键呼出窗口、打开永久网页版、检查 GitHub 更新或彻底退出。
   - **窗口状态持久化 & 暖纸启动页**：记住窗口宽高坐标（`window_state.json`），首屏采用 `#F7F6F2` 暖纸启动画布，彻底告别白屏闪烁。
   - **跨端全量备份导入导出（`.json`）**：在桌面 `.exe`、本地服务与永久 Netlify 云端之间无损同步 FSRS 卡片、错题队列、蒸馏笔记、AI 历史会话与路线图进度。

2. **408 提分与手写代码评测闭环**：
   - **304 道高质量题库**：含 **232 道常规交叉题 + 72 道严格隔离独立盲测题**，全覆盖 408 全部 8 章。
   - **纯 Python FSRS-4.5 间隔重复引擎（`fsrs_engine.py`）**：自动计算稳定度 $S$、难度 $D$ 与保持率，四档记忆评分（忘了/困难/良好/秒杀）实时预览下次复习间隔。
   - **12 道 408 历年真题算法大题 OJ 沙箱（`oj_runner.py`）**：覆盖 2009–2022 经典真题，隔离 Python 沙箱自动跑多组用例判定 `AC / WA / TLE / RE`，并可一键调用 **GPT-5 按 408 15 分官方采分点逐条批改**。

3. **Tree-sitter 8 语言真 AST 与 Git 增量体检（`project_analyzer.py`）**：
   - 集成官方 **Tree-sitter** 解析 `.py / .js / .jsx / .ts / .tsx / .c / .cpp / .h / .java / .go / .rs`（14 种扩展名），精准定位嵌套循环复杂度热点、递归函数与 **跨文件函数调用图（Cross-File Call Graph）**。
   - 支持 **GitHub 公开/私有仓库导入**（可选内存级 PAT，绝不落盘）及 **本地 `git diff` 增量提交复杂度体检**。

4. **AI 导师多会话持久化 & `@文件名` 上下文注入**：
   - SQLite + `localStorage` 双端持久化多会话历史列表，随时切换/新建/删除。
   - 输入框键入 **`@`** 自动唤起项目源码文件列表，多选注入真实代码上下文；支持 OpenAI 兼容通道真 token-by-token SSE 流式输出、一键中止与一键重试。

5. **16 张全中文可交互 Nano Banana 视觉图鉴 & 纯键盘流体验**：
   - 8 章 × 2 张全中文 16:9 暖纸图解，每张均内置可点击编号热区、导览步骤、看图自测与全屏灯箱缩放。
   - Vite 分包与按需懒加载（8 个分步仿真器 + Mermaid 独立拆包）；支持全套快捷键（`Ctrl+K`、`Alt+A`、`[`/`]` 切章、`Space` 挖空、`1–4` 选题/FSRS 评分、`H` 提示、`Enter` 提交/下一题、`?` 速查表）。

---

## 快速启动与打包软件

### 1. 直接运行 Windows 桌面软件
- 双击桌面快捷方式 **`Code408 Studio`**，或直接运行 `release/Code408 Studio/Code408 Studio.exe`。
- 一键重新打包独立桌面软件与便携 ZIP：
  ```powershell
  cd frontend; npm ci; npm run build; cd ..
  python -m pip install pywebview pyinstaller pillow pystray tree-sitter tree-sitter-python tree-sitter-javascript tree-sitter-typescript tree-sitter-c tree-sitter-cpp tree-sitter-java tree-sitter-go tree-sitter-rust
  python scripts/generate_icon.py
  python scripts/build_desktop.py
  ```

### 2. 本地开发 / 网页桥接模式
```powershell
$env:PYTHONUTF8 = "1"
python app.py --port 8788
```

### 3. 自动化测试（10/10 全覆盖）
```powershell
python -m unittest discover -s tests -v
```
