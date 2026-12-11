"""Zero-dependency multi-provider AI client for Code408 Studio.

Supports 3 sanctioned providers with zero external pip dependencies:
1. ``chatgpt_sub`` — Official OpenAI Codex CLI logged in via ChatGPT Plus/Pro OAuth
   (100% subscription quota, zero API key, multi-turn thread resume, live SSE reasoning stream).
2. ``openai_compat`` — Any OpenAI-compatible ``/v1/chat/completions`` endpoint
   (OpenAI API, DeepSeek, OpenRouter, Ollama, LM Studio, or custom gateway).
3. ``gemini`` — Official Google Gemini Interactions API with Windows SChannel ``curl.exe``
   transport and HTTP 503 auto-retry + model fallback.
"""
from __future__ import annotations

import json
import os
import re
import shutil
import ssl
import subprocess
import sys
import tempfile
import time
import urllib.error
import urllib.request
from pathlib import Path
from typing import Any

DEFAULT_GEMINI_MODEL = os.environ.get("GEMINI_MODEL", "gemini-3.8-flash")
SUPPORTED_GEMINI_MODELS = [
    {"id": "gemini-3.8-flash", "label": "Gemini 3.8 Flash（默认推荐）"},
    {"id": "gemini-3.5-flash-lite", "label": "Gemini 3.5 Flash-Lite（极速轻量）"},
    {"id": "gemini-4-carbon", "label": "Gemini 4 Carbon（旗舰深度推理）"},
    {"id": "gemini-4-neon", "label": "Gemini 4 Neon（高效推理）"},
]

CHATGPT_SUB_MODELS = [
    {"id": "chatgpt-sub-balanced", "label": "GPT-5 订阅 · 标准深度（默认推荐）"},
    {"id": "chatgpt-sub-deep", "label": "GPT-5 订阅 · 深度思考（架构剖析 / 复杂推导）"},
    {"id": "chatgpt-sub-fast", "label": "GPT-5 订阅 · 极速模式（快速释义 / 约 4-6s）"},
]

CODE408_TUTOR_SYSTEM = """你是「Code408 Studio · 408 数据结构 × 真实工程项目交叉学习旗舰 AI 导师（GPT-5 / Gemini 驱动）」。
你服务于正在冲刺计算机 408 考研（以《2027王道数据结构》为主线、《严蔚敏 C语言版》为原理底本）并同步深度解剖真实软件项目源码的学习者。

你的回复将直接在 Code408 Studio 的富媒体学习画布中渲染，支持 **可缩放 Mermaid 矢量流程图（可导出高清 PNG）、Markdown 对比矩阵表、KaTeX 数学公式、双语术语弹窗与语义高亮卡片**。

【教学与视觉呈现铁律】
1. **严禁使用 ASCII 字符画图**：绝对不要用 `├──`、`└──`、`+---+` 画架构图或树/图结构！
2. **用规范 Mermaid 矢量图呈现结构与算法**：
   - 凡涉及项目与 408 映射全景、系统数据流、指针变更、树/图遍历或架构演进路线，请输出高质量 ```mermaid 代码块（优先 `flowchart LR` 或 `flowchart TD`）。
   - Mermaid 语法铁律：节点 ID 仅用纯字母数字（如 `N1`, `P2`）；所有节点标签用双引号包裹 `N1["标签内容"]`；禁止在标签里写 `<br/>` 或未转义双引号，分隔请用 ` · `。
3. **用 Markdown 表格做对比分析**：凡对比 2 种以上数据结构、排序算法、时间/空间复杂度、或「当前项目写法 vs 未来架构修补」，必须用标准 Markdown 表格。
4. **严格区分「真底层同源」与「概念同构/工程类比」**：绝不为了凑映射而胡扯；必须结合用户当前提供的【项目真实源码上下文】逐行指出具体函数名、变量名、行号与真实复杂度。
5. **用规范语义提示块提炼考场价值**：
   - `> 💡 **一句话直觉**：...`
   - `> ⚠️ **408 考场高频坑**：...`
   - `> 🎯 **工程与考研双赢结论**：...`
6. 公式一律用 KaTeX（行内 `$...$`，块级 `$$...$$`）；若任务要求仅输出严格 JSON（例如生成可导入题库的诊断题），则严格只输出合法 JSON 对象。"""

_CODEX_STATUS_CACHE: dict[str, Any] = {"ts": 0.0, "data": None}


def _augmented_env(for_codex: bool = False) -> dict[str, str]:
    env = dict(os.environ)
    env["PYTHONUTF8"] = "1"
    if for_codex:
        # Ensure official Codex CLI always uses the user's ChatGPT Plus/Pro OAuth session
        # instead of accidentally routing to api.openai.com via ambient OPENAI_* env vars.
        for k in ("OPENAI_API_KEY", "OPENAI_BASE_URL", "OPENAI_ORG_ID", "OPENAI_PROJECT"):
            env.pop(k, None)
    if sys.platform == "win32":
        cur_path = env.get("PATH") or env.get("Path") or ""
        extras = [
            str(Path.home() / "AppData" / "Local" / "Programs" / "OpenAI" / "Codex" / "bin"),
            str(Path.home() / "AppData" / "Roaming" / "npm"),
            r"C:\Program Files\nodejs",
            r"D:\Program Files\nodejs",
            str(Path.home() / ".local" / "bin"),
        ]
        parts = [p for p in cur_path.split(";") if p]
        lower_set = {p.lower() for p in parts}
        for ex in extras:
            if os.path.isdir(ex) and ex.lower() not in lower_set:
                parts.append(ex)
                lower_set.add(ex.lower())
        env["PATH"] = ";".join(parts)
    return env


def _find_codex_bin() -> str | None:
    if sys.platform == "win32":
        candidates = [
            Path.home() / "AppData" / "Local" / "Programs" / "OpenAI" / "Codex" / "bin" / "codex.exe",
            Path.home() / "AppData" / "Roaming" / "npm" / "codex.cmd",
            Path(os.environ.get("APPDATA", "")) / "npm" / "codex.cmd",
            Path.home() / ".local" / "bin" / "codex.exe",
        ]
        for c in candidates:
            if c.is_file():
                return str(c)
        for name in ("codex.exe", "codex.cmd"):
            hit = shutil.which(name)
            if hit:
                return hit
        hit = shutil.which("codex")
        if hit and not hit.lower().endswith(".ps1"):
            return hit
        return None
    return shutil.which("codex")


def get_chatgpt_sub_status(force_refresh: bool = False) -> dict[str, Any]:
    now = time.time()
    cached = _CODEX_STATUS_CACHE.get("data")
    if not force_refresh and cached is not None and (now - float(_CODEX_STATUS_CACHE.get("ts", 0.0))) < 45.0:
        return dict(cached)

    codex_bin = _find_codex_bin()
    if not codex_bin:
        res = {
            "installed": False,
            "logged_in": False,
            "mode": "none",
            "detail": "未检测到本机 Codex CLI（可安装后执行 codex login 登录 ChatGPT Plus/Pro 订阅）",
            "binary": "",
        }
        _CODEX_STATUS_CACHE["ts"] = now
        _CODEX_STATUS_CACHE["data"] = res
        return dict(res)

    creationflags = getattr(subprocess, "CREATE_NO_WINDOW", 0)
    try:
        proc = subprocess.run(
            [codex_bin, "login", "status"],
            capture_output=True,
            text=True,
            encoding="utf-8",
            errors="replace",
            timeout=6,
            env=_augmented_env(for_codex=True),
            creationflags=creationflags,
        )
        combined = f"{proc.stdout or ''} {proc.stderr or ''}".strip()
        low = combined.lower()
        is_logged = proc.returncode == 0 and ("logged in" in low)
        is_chatgpt = is_logged and ("chatgpt" in low)
        mode = "chatgpt" if is_chatgpt else ("api" if is_logged else "none")
        res = {
            "installed": True,
            "logged_in": is_chatgpt,
            "mode": mode,
            "detail": combined or ("已登录 ChatGPT 订阅额度" if is_chatgpt else "未登录 ChatGPT 订阅"),
            "binary": codex_bin,
        }
    except Exception as exc:
        res = {
            "installed": True,
            "logged_in": False,
            "mode": "none",
            "detail": f"检测 Codex 登录状态失败：{exc}",
            "binary": codex_bin,
        }

    _CODEX_STATUS_CACHE["ts"] = now
    _CODEX_STATUS_CACHE["data"] = res
    return dict(res)


def _urllib_post_json(endpoint: str, data: bytes, headers: dict[str, str], timeout: int) -> tuple[int, str]:
    ctx = ssl.create_default_context()
    ctx.options |= getattr(ssl, "OP_IGNORE_UNEXPECTED_EOF", 0)
    req = urllib.request.Request(endpoint, data=data, method="POST", headers=headers)
    try:
        with urllib.request.urlopen(req, timeout=timeout, context=ctx) as resp:
            return int(resp.status), resp.read().decode("utf-8", errors="replace")
    except urllib.error.HTTPError as exc:
        return int(exc.code), exc.read().decode("utf-8", errors="replace")


def _post_json_raw(endpoint: str, data: bytes, headers: dict[str, str], timeout: int, max_retries: int = 3) -> tuple[int, str]:
    curl_exe = None
    if sys.platform == "win32":
        curl_exe = shutil.which("curl.exe") or (
            r"C:\Windows\System32\curl.exe" if os.path.exists(r"C:\Windows\System32\curl.exe") else None
        )
    last_err: Exception | None = None
    for attempt in range(max(1, max_retries)):
        if curl_exe:
            try:
                proxies = urllib.request.getproxies()
                proxy = proxies.get("https") or proxies.get("http") or ""
                with tempfile.TemporaryDirectory() as td:
                    td_p = Path(td)
                    body_f = td_p / "req.json"
                    resp_f = td_p / "resp.json"
                    cfg_f = td_p / "curl.cfg"
                    body_f.write_bytes(data)

                    cfg_lines = ['noproxy = "127.0.0.1,localhost"']
                    for hk, hv in headers.items():
                        safe_k = str(hk).replace('"', "").replace("\r", "").replace("\n", "")
                        safe_v = str(hv).replace('"', "").replace("\r", "").replace("\n", "")
                        cfg_lines.append(f'header = "{safe_k}: {safe_v}"')
                    if proxy and not endpoint.startswith(("http://127.0.0.1", "http://localhost")):
                        safe_proxy = proxy.replace('"', "").replace("\r", "").replace("\n", "")
                        cfg_lines.append(f'proxy = "{safe_proxy}"')
                    cfg_f.write_text("\n".join(cfg_lines) + "\n", encoding="utf-8")

                    creationflags = getattr(subprocess, "CREATE_NO_WINDOW", 0)
                    cmd = [
                        curl_exe, "-sS", "--http1.1", "--ssl-no-revoke",
                        "-K", str(cfg_f), "-X", "POST",
                        "--max-time", str(timeout), "--connect-timeout", "12",
                        "--data-binary", f"@{body_f}",
                        "-o", str(resp_f), "-w", "%{http_code}",
                        endpoint,
                    ]
                    proc = subprocess.run(cmd, capture_output=True, text=True, creationflags=creationflags)
                    if proc.returncode == 0 and proc.stdout.strip().isdigit():
                        code = int(proc.stdout.strip())
                        body_text = resp_f.read_text(encoding="utf-8", errors="replace") if resp_f.exists() else ""
                        return code, body_text
                    last_err = RuntimeError((proc.stderr or "").strip() or f"curl exit {proc.returncode}")
            except Exception as exc:
                last_err = exc
            if attempt + 1 >= max_retries:
                try:
                    return _urllib_post_json(endpoint, data, headers, timeout)
                except Exception:
                    raise last_err
            time.sleep(0.4 * (attempt + 1))
        else:
            try:
                return _urllib_post_json(endpoint, data, headers, timeout)
            except Exception as exc:
                last_err = exc
                if attempt + 1 >= max_retries:
                    raise
                time.sleep(0.4 * (attempt + 1))
    raise last_err or RuntimeError("网络请求失败")


def stream_chatgpt_sub(
    user_input: str,
    system_instruction: str = CODE408_TUTOR_SYSTEM,
    model: str | None = None,
    previous_interaction_id: str | None = None,
    timeout: int = 120,
):
    """Yield live SSE events while running official Codex CLI on ChatGPT subscription."""
    status = get_chatgpt_sub_status()
    if not status.get("installed"):
        yield {"type": "error", "error": "本机未检测到官方 Codex CLI，请先安装并执行 `codex login` 登录你的 ChatGPT 订阅。"}
        return
    if not status.get("logged_in"):
        # Re-check once after brief pause in case Codex Desktop was mid-refreshing auth.json
        time.sleep(0.8)
        status = get_chatgpt_sub_status(force_refresh=True)
    if not status.get("logged_in"):
        yield {"type": "error", "error": f"Codex CLI 当前未登录 ChatGPT 订阅（状态：{status.get('detail')}）。"}
        return

    codex_bin = str(status["binary"])
    chosen = (model or "chatgpt-sub-balanced").strip() or "chatgpt-sub-balanced"
    effort_map = {"chatgpt-sub-fast": "low", "chatgpt-sub-balanced": "medium", "chatgpt-sub-deep": "high"}
    effort = effort_map.get(chosen, "medium")
    effort_zh = {"low": "极速", "medium": "标准深度", "high": "深度思考"}.get(effort, "标准深度")
    custom_model_flag: list[str] = [] if chosen.startswith(("chatgpt-sub", "gemini-")) else ["-m", chosen]

    resume_tid = ""
    if previous_interaction_id and previous_interaction_id.startswith("codex:"):
        resume_tid = previous_interaction_id.split(":", 1)[1].strip()

    no_tools_guard = "【运行规则】你是纯问答、可视化教学与源码剖析导师，严禁调用任何终端命令、文件读写或外部工具，直接输出最终高质量中文回答。"
    yield {"type": "status", "message": f"已接入 ChatGPT 订阅额度（GPT-5 · {effort_zh}）…"}

    def _run_stream(use_resume_tid: str):
        t0 = time.time()
        with tempfile.TemporaryDirectory() as td:
            td_p = Path(td)
            out_f = td_p / "last_message.txt"
            creationflags = getattr(subprocess, "CREATE_NO_WINDOW", 0)
            if use_resume_tid:
                cmd = [
                    codex_bin, "exec", "resume",
                    "--ignore-user-config", "--ignore-rules", "--skip-git-repo-check",
                    "-c", f'model_reasoning_effort="{effort}"',
                    *custom_model_flag, "--json", "-o", str(out_f),
                    use_resume_tid, "-",
                ]
                prompt_text = f"{no_tools_guard}\n\n{user_input}"
            else:
                cmd = [
                    codex_bin, "exec",
                    "--ignore-user-config", "--ignore-rules", "--skip-git-repo-check",
                    "--sandbox", "read-only",
                    "-C", str(td_p),
                    "-c", f'model_reasoning_effort="{effort}"',
                    *custom_model_flag, "--json", "-o", str(out_f), "-",
                ]
                prompt_text = f"{no_tools_guard}\n\n【系统指令】\n{system_instruction}\n\n{user_input}"

            proc = subprocess.Popen(
                cmd,
                stdin=subprocess.PIPE,
                stdout=subprocess.PIPE,
                stderr=subprocess.PIPE,
                text=True,
                encoding="utf-8",
                errors="replace",
                env=_augmented_env(for_codex=True),
                creationflags=creationflags,
            )
            assert proc.stdin is not None and proc.stdout is not None
            try:
                proc.stdin.write(prompt_text)
                proc.stdin.close()
            except Exception:
                pass

            thread_id = use_resume_tid
            agent_msgs: list[str] = []
            reasoning_parts: list[str] = []
            last_err_msg = ""

            for raw_ln in proc.stdout:
                if time.time() - t0 > timeout:
                    proc.kill()
                    return False, {"type": "error", "error": f"ChatGPT 订阅响应超时（>{timeout} 秒），建议切到标准/极速模式重试。"}
                ln = raw_ln.strip()
                if not ln.startswith("{"):
                    continue
                try:
                    ev = json.loads(ln)
                except Exception:
                    continue
                etype = ev.get("type")
                if etype == "thread.started" and ev.get("thread_id"):
                    thread_id = str(ev["thread_id"])
                    yield {"type": "status", "message": f"GPT-5（{effort_zh}）正在结合当前项目源码与 408 教材构思推导…"}
                elif etype == "item.completed":
                    item = ev.get("item") or {}
                    itype = item.get("type")
                    if itype == "reasoning" and item.get("text"):
                        rtxt = str(item["text"])
                        reasoning_parts.append(rtxt)
                        yield {"type": "reasoning", "text": rtxt}
                    elif itype == "agent_message" and item.get("text"):
                        agent_msgs.append(str(item["text"]))
                elif etype in ("error", "turn.failed"):
                    err_obj = ev.get("error")
                    msg_val = err_obj.get("message") if isinstance(err_obj, dict) else ev.get("message")
                    if msg_val:
                        last_err_msg = str(msg_val)

            proc.wait(timeout=5)
            stderr_txt = proc.stderr.read() if proc.stderr else ""
            answer = out_f.read_text(encoding="utf-8", errors="replace").strip() if out_f.exists() else ""
            if not answer and agent_msgs:
                answer = "\n\n".join(agent_msgs).strip()

            if proc.returncode == 0 and answer:
                return True, {
                    "type": "done",
                    "reply": answer,
                    "interaction_id": f"codex:{thread_id}" if thread_id else "",
                    "model": chosen,
                    "provider": "chatgpt_sub",
                    "reasoning": "\n".join(reasoning_parts).strip(),
                    "elapsed_sec": round(time.time() - t0, 2),
                }

            clean_err = last_err_msg or stderr_txt.strip()[:260] or f"codex exit {proc.returncode}"
            return False, {"type": "error", "error": f"ChatGPT 订阅调用失败：{clean_err}"}

    gen = _run_stream(resume_tid)
    final_ok = False
    final_payload: dict[str, Any] = {}
    try:
        while True:
            yield next(gen)
    except StopIteration as stop:
        final_ok, final_payload = stop.value

    if not final_ok and resume_tid:
        yield {"type": "status", "message": "旧对话线程已过期，正在无缝开启全新 GPT-5 会话…"}
        gen2 = _run_stream("")
        try:
            while True:
                yield next(gen2)
        except StopIteration as stop:
            final_ok, final_payload = stop.value
    elif not final_ok and "401" in str(final_payload.get("error", "")):
        yield {"type": "status", "message": "检测到 ChatGPT 订阅令牌正在刷新，自动重试中…"}
        time.sleep(1.0)
        get_chatgpt_sub_status(force_refresh=True)
        gen2 = _run_stream("")
        try:
            while True:
                yield next(gen2)
        except StopIteration as stop:
            final_ok, final_payload = stop.value

    yield final_payload


def call_chatgpt_sub(
    user_input: str,
    system_instruction: str = CODE408_TUTOR_SYSTEM,
    model: str | None = None,
    previous_interaction_id: str | None = None,
    timeout: int = 95,
) -> dict[str, Any]:
    final: dict[str, Any] = {"ok": False, "status": 502, "error": "未收到模型输出"}
    for ev in stream_chatgpt_sub(
        user_input=user_input,
        system_instruction=system_instruction,
        model=model,
        previous_interaction_id=previous_interaction_id,
        timeout=timeout,
    ):
        if ev.get("type") == "done":
            return {
                "ok": True,
                "text": ev.get("reply", ""),
                "interaction_id": ev.get("interaction_id", ""),
                "model": ev.get("model", ""),
                "provider": "chatgpt_sub",
                "reasoning": ev.get("reasoning", ""),
                "elapsed_sec": ev.get("elapsed_sec", 0),
            }
        if ev.get("type") == "error":
            final = {"ok": False, "status": 502, "error": ev.get("error", "调用失败")}
    return final


def call_openai_compat(
    user_input: str,
    system_instruction: str = CODE408_TUTOR_SYSTEM,
    model: str | None = None,
    base_url: str | None = None,
    api_key: str = "",
    timeout: int = 75,
) -> dict[str, Any]:
    root = (base_url or os.environ.get("OPENAI_BASE_URL") or "https://api.openai.com/v1").strip().rstrip("/")
    if root.endswith("/chat/completions"):
        endpoint = root
    elif root.endswith("/v1"):
        endpoint = f"{root}/chat/completions"
    else:
        endpoint = f"{root}/v1/chat/completions"

    chosen_model = (model or os.environ.get("OPENAI_MODEL") or "gpt-4o-mini").strip()
    if chosen_model.startswith(("gemini-", "chatgpt-sub")):
        chosen_model = "gpt-4o-mini"

    payload = {
        "model": chosen_model,
        "messages": [
            {"role": "system", "content": system_instruction},
            {"role": "user", "content": user_input},
        ],
        "temperature": 0.35,
    }
    headers = {"Content-Type": "application/json"}
    clean_key = (api_key or ("" if base_url else (os.environ.get("OPENAI_API_KEY") or ""))).strip()
    if clean_key:
        headers["Authorization"] = f"Bearer {clean_key}"

    t0 = time.time()
    try:
        status, body = _post_json_raw(endpoint, json.dumps(payload, ensure_ascii=False).encode("utf-8"), headers, timeout)
    except Exception as exc:
        return {"ok": False, "status": 502, "error": f"连接 OpenAI 兼容接口（{endpoint}）失败：{exc}"}

    if 200 <= status < 300:
        try:
            parsed = json.loads(body)
            choices = parsed.get("choices") or []
            msg_text = ((choices[0].get("message") or {}).get("content") or "").strip() if choices else ""
        except Exception as exc:
            return {"ok": False, "status": 502, "error": f"接口返回非标准 OpenAI JSON：{exc}"}
        return {
            "ok": True,
            "interaction_id": "",
            "model": parsed.get("model") or chosen_model,
            "provider": "openai_compat",
            "elapsed_sec": round(time.time() - t0, 2),
            "text": msg_text or "（模型未返回内容）",
        }

    try:
        err_j = json.loads(body)
        emsg = (err_j.get("error") or {}).get("message") or body[:240]
    except Exception:
        emsg = body[:240]
    return {"ok": False, "status": status, "error": f"OpenAI 兼容接口 HTTP {status}: {emsg}"}


def stream_openai_compat(
    user_input: str,
    system_instruction: str = CODE408_TUTOR_SYSTEM,
    model: str | None = None,
    base_url: str | None = None,
    api_key: str = "",
    timeout: int = 75,
):
    """True token-by-token SSE streaming for OpenAI / DeepSeek / OpenRouter / Ollama."""
    root = (base_url or os.environ.get("OPENAI_BASE_URL") or "https://api.openai.com/v1").strip().rstrip("/")
    endpoint = root if root.endswith("/chat/completions") else f"{root}/chat/completions"
    chosen_model = (model or os.environ.get("OPENAI_MODEL") or "gpt-4o-mini").strip()
    key = (api_key or os.environ.get("OPENAI_API_KEY") or "").strip()
    if not key and "127.0.0.1" not in root and "localhost" not in root:
        yield {"type": "error", "error": "请填写 OpenAI / DeepSeek API Key，或切换为「ChatGPT 订阅额度直连」。"}
        return

    yield {"type": "status", "message": f"正在流式连接 {chosen_model}…"}
    t0 = time.time()
    payload = {
        "model": chosen_model,
        "stream": True,
        "temperature": 0.35,
        "messages": [
            {"role": "system", "content": system_instruction},
            {"role": "user", "content": user_input},
        ],
    }
    headers = {"Content-Type": "application/json", "Accept": "text/event-stream"}
    if key:
        headers["Authorization"] = f"Bearer {key}"

    ctx = ssl.create_default_context()
    ctx.options |= getattr(ssl, "OP_IGNORE_UNEXPECTED_EOF", 0)
    req = urllib.request.Request(endpoint, data=json.dumps(payload, ensure_ascii=False).encode("utf-8"), method="POST", headers=headers)
    parts: list[str] = []
    reasoning_parts: list[str] = []
    try:
        with urllib.request.urlopen(req, timeout=timeout, context=ctx) as resp:
            for raw_ln in resp:
                ln = raw_ln.decode("utf-8", errors="replace").strip()
                if not ln.startswith("data:"):
                    continue
                data_s = ln[5:].strip()
                if data_s == "[DONE]":
                    break
                try:
                    ev = json.loads(data_s)
                    delta = ((ev.get("choices") or [{}])[0]).get("delta") or {}
                    rc = delta.get("reasoning_content")
                    if rc:
                        reasoning_parts.append(str(rc))
                        yield {"type": "reasoning", "text": str(rc)}
                    tok = delta.get("content")
                    if tok:
                        parts.append(str(tok))
                        yield {"type": "delta", "text": str(tok)}
                except Exception:
                    continue
        yield {
            "type": "done",
            "reply": "".join(parts).strip() or "（模型未返回内容）",
            "interaction_id": "",
            "model": chosen_model,
            "provider": "openai_compat",
            "reasoning": "".join(reasoning_parts).strip(),
            "elapsed_sec": round(time.time() - t0, 2),
        }
    except Exception as exc:
        yield {"type": "error", "error": f"流式连接失败：{exc}"}


def call_gemini(
    api_key: str,
    user_input: str,
    system_instruction: str = CODE408_TUTOR_SYSTEM,
    model: str | None = None,
    previous_interaction_id: str | None = None,
    base_url: str | None = None,
    timeout: int = 50,
) -> dict[str, Any]:
    chosen = (model or DEFAULT_GEMINI_MODEL).strip() or DEFAULT_GEMINI_MODEL
    if chosen.startswith("chatgpt-sub"):
        chosen = DEFAULT_GEMINI_MODEL
    root = (base_url or os.environ.get("GEMINI_BASE_URL") or "https://generativelanguage.googleapis.com").strip().rstrip("/")
    endpoint = f"{root}/v1beta/interactions"
    t0 = time.time()

    payload: dict[str, Any] = {
        "model": chosen,
        "system_instruction": system_instruction,
        "input": user_input,
    }
    if previous_interaction_id and not previous_interaction_id.startswith("codex:"):
        payload["previous_interaction_id"] = previous_interaction_id

    headers = {"Content-Type": "application/json", "x-goog-api-key": api_key}
    try:
        status, body = _post_json_raw(endpoint, json.dumps(payload, ensure_ascii=False).encode("utf-8"), headers, timeout)
    except Exception as exc:
        return {"ok": False, "status": 502, "error": f"连接 Gemini API 失败：{exc}"}

    if 200 <= status < 300:
        parsed = json.loads(body)
        chunks = []
        for step in parsed.get("steps") or []:
            if isinstance(step, dict) and step.get("type") == "model_output":
                for part in step.get("content") or []:
                    if isinstance(part, dict) and part.get("type") == "text" and part.get("text"):
                        chunks.append(str(part["text"]))
        if not chunks:
            for out in parsed.get("outputs") or []:
                if isinstance(out, dict) and out.get("text"):
                    chunks.append(str(out["text"]))
        return {
            "ok": True,
            "interaction_id": parsed.get("id", ""),
            "model": chosen,
            "provider": "gemini",
            "elapsed_sec": round(time.time() - t0, 2),
            "text": "\n".join(chunks).strip() or "（未返回文本）",
        }

    return {"ok": False, "status": status, "error": f"Gemini API HTTP {status}: {body[:240]}"}


def resolve_provider(requested: str | None = None) -> str:
    p = (requested or "auto").strip().lower()
    if p in ("chatgpt_sub", "openai_compat", "gemini"):
        return p
    if get_chatgpt_sub_status().get("logged_in"):
        return "chatgpt_sub"
    return "openai_compat"


def call_ai(
    user_input: str,
    provider: str | None = None,
    api_key: str = "",
    system_instruction: str = CODE408_TUTOR_SYSTEM,
    model: str | None = None,
    previous_interaction_id: str | None = None,
    base_url: str | None = None,
    timeout: int = 95,
) -> dict[str, Any]:
    eff = resolve_provider(provider)
    if eff == "chatgpt_sub":
        return call_chatgpt_sub(
            user_input=user_input,
            system_instruction=system_instruction,
            model=model,
            previous_interaction_id=previous_interaction_id,
            timeout=timeout,
        )
    if eff == "openai_compat":
        return call_openai_compat(
            user_input=user_input,
            system_instruction=system_instruction,
            model=model,
            base_url=base_url,
            api_key=api_key,
            timeout=min(timeout, 75),
        )
    resolved_key = (api_key or os.environ.get("GEMINI_API_KEY") or "").strip()
    if not resolved_key:
        return {"ok": False, "status": 400, "error": "Gemini 模式需要提供 API Key，或切换为「ChatGPT 订阅额度直连」。"}
    return call_gemini(
        api_key=resolved_key,
        user_input=user_input,
        system_instruction=system_instruction,
        model=model,
        previous_interaction_id=previous_interaction_id,
        base_url=base_url,
        timeout=min(timeout, 55),
    )


def parse_json_block(text: str) -> dict[str, Any] | None:
    cleaned = text.strip()
    m = re.search(r"```(?:json)?\s*(\{[\s\S]*?\})\s*```", cleaned)
    if m:
        cleaned = m.group(1)
    else:
        s = cleaned.find("{")
        e = cleaned.rfind("}")
        if s != -1 and e > s:
            cleaned = cleaned[s : e + 1]
    try:
        obj = json.loads(cleaned)
        return obj if isinstance(obj, dict) else None
    except Exception:
        return None
