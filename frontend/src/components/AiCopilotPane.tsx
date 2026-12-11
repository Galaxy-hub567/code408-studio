import React, { useEffect, useRef, useState } from 'react';
import {
  AtSign,
  Bot,
  Brain,
  ChevronDown,
  ChevronUp,
  ExternalLink,
  FileCode2,
  Flame,
  History,
  Maximize2,
  Minimize2,
  Network,
  Plus,
  PlusCircle,
  RefreshCw,
  RotateCcw,
  Send,
  Settings2,
  Square,
  Table2,
  Trash2,
  X,
  Zap,
} from 'lucide-react';
import { api, getStoredAiPrefs, saveStoredAiPrefs, type StoredAiPrefs } from '../api';
import type { AiProvider, AiSessionSummary, AiStatus, CodeTreeItem, GlossaryTerm, RuntimeMode } from '../types';
import { RichAiMessage } from './RichAiMessage';

interface ChatMsg {
  role: 'user' | 'assistant';
  text: string;
  reasoning?: string;
  draftQuestions?: any[];
  imported?: boolean;
  mentionedFiles?: string[];
  failedPrompt?: string;
  meta?: { provider?: string; model?: string; elapsedSec?: number };
}

export interface ExternalAiPrompt {
  id: number;
  label: string;
  prompt: string;
}

interface AiCopilotPaneProps {
  open: boolean;
  onClose: () => void;
  runtimeMode: RuntimeMode;
  projectId: string;
  projectName: string;
  chapterId: string;
  chapterTitle: string;
  pageContext: string;
  codeFiles?: CodeTreeItem[];
  glossary: GlossaryTerm[];
  externalAsk?: ExternalAiPrompt | null;
  onJumpChapter: (cid: string) => void;
  onBankUpdated: () => void;
  onToast: (msg: string, kind?: 'ok' | 'info' | 'err') => void;
}

const SUB_TIERS = [
  { id: 'chatgpt-sub-fast', label: '极速', icon: Zap },
  { id: 'chatgpt-sub-balanced', label: '标准', icon: Brain },
  { id: 'chatgpt-sub-deep', label: '深度', icon: Flame },
] as const;

export const AiCopilotPane: React.FC<AiCopilotPaneProps> = ({
  open,
  onClose,
  runtimeMode,
  projectId,
  projectName,
  chapterId,
  chapterTitle,
  pageContext,
  codeFiles = [],
  glossary,
  externalAsk,
  onJumpChapter,
  onBankUpdated,
  onToast,
}) => {
  const [wide, setWide] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [showSessions, setShowSessions] = useState(false);
  const [sessions, setSessions] = useState<AiSessionSummary[]>([]);
  const [activeSessionId, setActiveSessionId] = useState<string>('');
  const [mentionedFiles, setMentionedFiles] = useState<string[]>([]);
  const [mentionQuery, setMentionQuery] = useState<string | null>(null);
  const [aiStatus, setAiStatus] = useState<AiStatus | null>(null);
  const [prefs, setPrefs] = useState<StoredAiPrefs>(() => getStoredAiPrefs());
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [streamStatus, setStreamStatus] = useState('');
  const [streamReasoning, setStreamReasoning] = useState('');
  const [streamDelta, setStreamDelta] = useState('');
  const [elapsedSec, setElapsedSec] = useState(0);
  const [interactionId, setInteractionId] = useState('');
  const [expandedReasoning, setExpandedReasoning] = useState<Record<number, boolean>>({});
  const abortRef = useRef<AbortController | null>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const lastExtId = useRef(0);

  const WELCOME_MSG: ChatMsg = {
    role: 'assistant',
    text: [
      '### AI 交叉学习助手已就绪',
      '已自动挂载当前项目源码与 408 章节上下文。支持 **Mermaid 矢量架构图**、**多会话历史持久化**、输入框键入 **`@文件名` 注入多文件真实源码**，以及**流式实时输出**。',
      '> 💡 运行桌面版 Code408 Studio 或 `start_study_lab.bat` 时，自动直连本机 **ChatGPT Plus/Pro 订阅额度（GPT-5 · 零 API 费）**；也支持 OpenAI / DeepSeek / Ollama / Gemini。',
    ].join('\n\n'),
  };

  const [messages, setMessages] = useState<ChatMsg[]>([WELCOME_MSG]);

  const loadSessions = async () => {
    try {
      const res = await api.listAiSessions(projectId);
      setSessions(res.sessions || []);
    } catch {}
  };

  const startNewSession = () => {
    setActiveSessionId('');
    setInteractionId('');
    setMessages([WELCOME_MSG]);
    setMentionedFiles([]);
    setShowSessions(false);
  };

  const openSession = async (sid: string) => {
    try {
      const detail = await api.getAiSession(sid);
      setActiveSessionId(sid);
      setInteractionId(detail.session.interaction_id || '');
      const loaded: ChatMsg[] = (detail.messages || []).map((m) => ({
        role: m.role,
        text: m.content,
        reasoning: m.reasoning,
        mentionedFiles: m.mentioned_files,
        meta: m.provider || m.model ? { provider: m.provider, model: m.model, elapsedSec: m.elapsed_sec } : undefined,
      }));
      setMessages(loaded.length ? loaded : [WELCOME_MSG]);
      setShowSessions(false);
    } catch (e: any) {
      onToast(e?.message || '加载历史会话失败', 'err');
    }
  };

  const loadStatus = async (refresh = false) => {
    try {
      const s = await api.getAiStatus(refresh);
      setAiStatus(s);
      if (refresh) {
        onToast(
          s.chatgpt_sub.logged_in ? '已检测到本机 ChatGPT 订阅登录（GPT-5 就绪）' : s.chatgpt_sub.detail,
          s.chatgpt_sub.logged_in ? 'ok' : 'info'
        );
      }
    } catch {}
  };

  useEffect(() => {
    loadStatus(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [runtimeMode]);

  useEffect(() => {
    setInteractionId('');
    setMentionedFiles([]);
    loadSessions();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [projectId]);

  useEffect(() => {
    if (open) loadSessions();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  useEffect(() => {
    if (!sending) { setElapsedSec(0); return; }
    const t0 = Date.now();
    const id = window.setInterval(() => setElapsedSec(Number(((Date.now() - t0) / 1000).toFixed(1))), 100);
    return () => window.clearInterval(id);
  }, [sending]);

  useEffect(() => {
    if (scrollRef.current) scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
  }, [messages, streamStatus, streamReasoning, streamDelta, open]);

  const subReady = Boolean(aiStatus?.chatgpt_sub?.logged_in);
  const effProvider: 'chatgpt_sub' | 'openai_compat' | 'gemini' =
    prefs.provider === 'auto' ? (subReady ? 'chatgpt_sub' : 'openai_compat') : prefs.provider;

  const activeModel =
    effProvider === 'chatgpt_sub'
      ? prefs.subModel
      : effProvider === 'openai_compat'
        ? prefs.openaiModel
        : prefs.geminiModel;

  const updatePrefs = (patch: Partial<StoredAiPrefs>) => {
    const next = { ...prefs, ...patch };
    setPrefs(next);
    saveStoredAiPrefs(next);
  };

  const sendMessage = async (textOverride?: string, displayLabel?: string) => {
    const userPrompt = (textOverride ?? input).trim();
    if (!userPrompt || sending) return;
    if (!textOverride) setInput('');
    setMentionQuery(null);
    const attachedFiles = [...mentionedFiles];
    const shownText = displayLabel || userPrompt;
    let sid = activeSessionId;
    if (!sid) {
      try {
        const created = await api.upsertAiSession({
          title: shownText.slice(0, 36),
          project_id: projectId,
          chapter_id: chapterId,
          provider: effProvider,
          model: activeModel,
        });
        sid = created.session_id;
        setActiveSessionId(sid);
      } catch {}
    }

    const userMsg: ChatMsg = { role: 'user', text: shownText, mentionedFiles: attachedFiles.length ? attachedFiles : undefined };
    const nextHistory = [...messages, userMsg];
    setMessages(nextHistory);
    setSending(true);
    setStreamStatus(attachedFiles.length ? `正在注入 ${attachedFiles.length} 个 @源码文件与 408 上下文…` : '正在组装项目源码与 408 上下文…');
    setStreamReasoning('');
    setStreamDelta('');

    const ctrl = new AbortController();
    abortRef.current = ctrl;

    try {
      await api.streamAiChat(
        {
          message: userPrompt,
          context: pageContext,
          provider: effProvider,
          model: activeModel,
          interaction_id: interactionId,
          session_id: sid || undefined,
          project_id: projectId,
          chapter_id: chapterId,
          mentioned_files: attachedFiles,
          api_key: effProvider === 'gemini' ? prefs.geminiKey : prefs.openaiKey,
          base_url: effProvider === 'gemini' ? prefs.geminiBaseUrl : prefs.openaiBaseUrl,
        },
        (ev) => {
          if (ev.type === 'status' && ev.message) setStreamStatus(ev.message);
          else if (ev.type === 'reasoning' && ev.text) setStreamReasoning((r) => (r ? `${r}${ev.text}` : ev.text!));
          else if (ev.type === 'delta' && ev.text) setStreamDelta((d) => d + ev.text!);
          else if (ev.type === 'done') {
            if (ev.interaction_id) setInteractionId(ev.interaction_id);
            if (ev.session_id) {
              sid = ev.session_id;
              setActiveSessionId(ev.session_id);
            }
            const assistantMsg: ChatMsg = {
              role: 'assistant',
              text: ev.reply || '（模型未返回内容）',
              reasoning: ev.reasoning,
              meta: { provider: ev.provider, model: ev.model, elapsedSec: ev.elapsed_sec },
            };
            setMessages((prev) => {
              const updated = [...prev, assistantMsg];
              if (runtimeMode === 'cloud_standalone' && sid) {
                api
                  .upsertAiSession({
                    id: sid,
                    title: shownText.slice(0, 36),
                    project_id: projectId,
                    chapter_id: chapterId,
                    provider: ev.provider || effProvider,
                    model: ev.model || activeModel,
                    messages: updated
                      .filter((m) => m !== WELCOME_MSG)
                      .map((m) => ({
                        role: m.role,
                        content: m.text,
                        reasoning: m.reasoning,
                        provider: m.meta?.provider,
                        model: m.meta?.model,
                        elapsed_sec: m.meta?.elapsedSec,
                        mentioned_files: m.mentionedFiles,
                      })),
                  })
                  .then(() => loadSessions())
                  .catch(() => {});
              } else {
                loadSessions();
              }
              return updated;
            });
          } else if (ev.type === 'error') {
            setMessages((prev) => [...prev, { role: 'assistant', text: `> ⚠️ **调用未成功**：${ev.error}`, failedPrompt: userPrompt }]);
          }
        },
        ctrl.signal
      );
    } catch (e: any) {
      if (e?.name === 'AbortError') {
        setMessages((prev) => [...prev, { role: 'assistant', text: '> 已中止本次生成，可直接点击重试或切换「极速」档位。', failedPrompt: userPrompt }]);
      } else {
        setMessages((prev) => [...prev, { role: 'assistant', text: `> ⚠️ **连接异常**：${e?.message || e}`, failedPrompt: userPrompt }]);
      }
    } finally {
      setSending(false);
      setStreamStatus('');
      setStreamReasoning('');
      setStreamDelta('');
      abortRef.current = null;
    }
  };

  const handleGenerateQuestions = async () => {
    if (sending) return;
    setMessages((prev) => [...prev, { role: 'user', text: `基于【${projectName}】当前代码与【${chapterTitle}】生成 2 道 408 源码诊断题` }]);
    setSending(true);
    setStreamStatus('正在让 AI 阅读当前源码并命制 408 诊断题 JSON…');
    try {
      const res = await api.generateAiQuestions({
        chapter_id: chapterId,
        project_name: projectName,
        context: pageContext,
        provider: effProvider,
        model: activeModel,
        api_key: effProvider === 'gemini' ? prefs.geminiKey : prefs.openaiKey,
        base_url: effProvider === 'gemini' ? prefs.geminiBaseUrl : prefs.openaiBaseUrl,
      });
      const preview = res.questions
        .map((q, i) => `**预览第 ${i + 1} 题（${q.topic}）**：${q.prompt}\n- 答案：${['A', 'B', 'C', 'D'][q.answer_index] || q.answer_index}`)
        .join('\n\n');
      setMessages((prev) => [
        ...prev,
        {
          role: 'assistant',
          text: `### 已生成 ${res.questions.length} 道定制诊断题\n\n${preview}`,
          draftQuestions: res.questions,
          meta: { provider: res.provider, model: res.model },
        },
      ]);
    } catch (e: any) {
      setMessages((prev) => [...prev, { role: 'assistant', text: `> ⚠️ ${e?.message || '生成题目失败'}` }]);
    } finally {
      setSending(false);
      setStreamStatus('');
    }
  };

  const openInChatGptWeb = async () => {
    const full = `【Code408 Studio 上下文 · ${projectName} / ${chapterTitle}】\n${pageContext.slice(0, 6000)}\n\n请用 Mermaid 流程图 + Markdown 对比表 + KaTeX 公式帮我深度剖析这段真实项目代码与 408 数据结构的底层关联和未来优化方向。`;
    try {
      await navigator.clipboard.writeText(full);
      onToast('已复制完整源码上下文，正在打开 ChatGPT 网页（直接 Ctrl+V 粘贴即可）！', 'ok');
    } catch {}
    window.open('https://chatgpt.com/', '_blank', 'noopener');
  };

  useEffect(() => {
    if (externalAsk && externalAsk.id !== lastExtId.current) {
      lastExtId.current = externalAsk.id;
      sendMessage(externalAsk.prompt, externalAsk.label);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [externalAsk]);

  if (!open) return null;

  const isNetlifyHost = typeof window !== 'undefined' && window.location.hostname.endsWith('.netlify.app');

  return (
    <div className="fixed inset-0 z-40 flex justify-end" onClick={onClose}>
      <div className="fixed inset-0 bg-black/25 backdrop-blur-[1px]" />
      <aside
        onClick={(e) => e.stopPropagation()}
        className={`relative z-10 border-l border-[var(--divider)] bg-[var(--surface)] flex flex-col h-full transition-all animate-slide-right ${
          wide ? 'w-[600px] max-w-[94vw]' : 'w-[440px] max-w-[94vw]'
        }`}
        style={{ boxShadow: 'var(--shadow-3)' }}
      >
      {/* Top Google AI Studio Run-Settings Header */}
      <div className="h-12 px-3.5 border-b border-[var(--divider)] bg-[var(--surface)] flex items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-2 min-w-0">
          <Bot className="w-4 h-4 text-[var(--action)] shrink-0" />
          <div className="min-w-0">
            <div className="text-xs font-semibold text-[var(--text)] truncate">AI 导师 & Run Settings</div>
            <div className="text-[10.5px] text-[var(--text-muted)] truncate flex items-center gap-1">
              <span className={`w-1.5 h-1.5 rounded-full inline-block ${subReady && effProvider === 'chatgpt_sub' ? 'bg-[var(--success)]' : 'bg-[var(--action)]'}`} />
              {effProvider === 'chatgpt_sub'
                ? subReady
                  ? 'GPT-5 订阅直连 · 零 API 费'
                  : '等待本机桥接 (codex)'
                : effProvider === 'openai_compat'
                  ? `OpenAI 兼容 · ${prefs.openaiModel}`
                  : `Gemini · ${prefs.geminiModel}`}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => {
              setShowSessions((s) => !s);
              setShowSettings(false);
            }}
            title={`历史会话列表 (${sessions.length})`}
            className={`p-1.5 rounded-md cursor-pointer inline-flex items-center gap-1 text-[11px] ${showSessions ? 'bg-[var(--action-subtle)] text-[var(--action)]' : 'hover:bg-[var(--surface-sunken)] text-[var(--text-muted)]'}`}
          >
            <History className="w-3.5 h-3.5" />
            {sessions.length > 0 && <span className="num">{sessions.length}</span>}
          </button>
          <button type="button" onClick={startNewSession} title="开启新对话" className="p-1.5 rounded-md hover:bg-[var(--surface-sunken)] text-[var(--text-muted)] cursor-pointer">
            <Plus className="w-3.5 h-3.5" />
          </button>
          <button type="button" onClick={() => loadStatus(true)} title="刷新本机 ChatGPT 订阅状态" className="p-1.5 rounded-md hover:bg-[var(--surface-sunken)] text-[var(--text-muted)] cursor-pointer">
            <RefreshCw className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => {
              setShowSettings((s) => !s);
              setShowSessions(false);
            }}
            title="切换 AI 引擎与参数（ChatGPT 订阅 / OpenAI / DeepSeek / Gemini）"
            className={`p-1.5 rounded-md cursor-pointer ${showSettings ? 'bg-[var(--action-subtle)] text-[var(--action)]' : 'hover:bg-[var(--surface-sunken)] text-[var(--text-muted)]'}`}
          >
            <Settings2 className="w-3.5 h-3.5" />
          </button>
          <button type="button" onClick={() => setWide((w) => !w)} title="切换宽屏面板" className="p-1.5 rounded-md hover:bg-[var(--surface-sunken)] text-[var(--text-muted)] cursor-pointer hidden md:inline-flex">
            {wide ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
          </button>
          <button type="button" onClick={onClose} title="收起右侧 AI 面板 (Alt+A)" className="p-1.5 rounded-md hover:bg-[var(--surface-sunken)] text-[var(--text-muted)] cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Collapsible Multi-Session History Drawer */}
      {showSessions && (
        <div className="p-3 border-b border-[var(--divider)] bg-[var(--rail)] space-y-2 text-xs animate-rise max-h-[240px] overflow-y-auto">
          <div className="flex items-center justify-between">
            <span className="font-semibold text-[var(--text)]">持久化历史会话（{sessions.length}）</span>
            <button type="button" onClick={startNewSession} className="btn-primary text-[11px] px-2.5 py-1 inline-flex items-center gap-1">
              <Plus className="w-3 h-3" /> 新建对话
            </button>
          </div>
          {sessions.length === 0 ? (
            <div className="text-[11px] text-[var(--text-muted)] py-2">暂无历史会话，发出第一条提问将自动保存。</div>
          ) : (
            <div className="space-y-1">
              {sessions.map((s) => (
                <div
                  key={s.id}
                  onClick={() => openSession(s.id)}
                  className={`px-2.5 py-2 rounded-lg border cursor-pointer flex items-center justify-between gap-2 ${
                    s.id === activeSessionId
                      ? 'bg-[var(--action-subtle)] border-[var(--action)] text-[var(--action)]'
                      : 'bg-[var(--surface)] border-[var(--divider)] hover:bg-[var(--surface-hover)] text-[var(--text)]'
                  }`}
                >
                  <div className="min-w-0 flex-1">
                    <div className="font-medium truncate">{s.title}</div>
                    <div className="text-[10px] text-[var(--text-muted)] num">
                      {s.message_count} 条消息 · {s.updated_at?.slice(0, 16).replace('T', ' ')}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={async (e) => {
                      e.stopPropagation();
                      await api.deleteAiSession(s.id);
                      if (s.id === activeSessionId) startNewSession();
                      loadSessions();
                    }}
                    className="p-1 rounded hover:bg-[var(--error-bg)] text-[var(--text-muted)] hover:text-[var(--error)] cursor-pointer"
                  >
                    <Trash2 className="w-3 h-3" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Collapsible Run Settings Drawer (Google AI Studio Style) */}
      {showSettings && (
        <div className="p-3.5 border-b border-[var(--divider)] bg-[var(--surface)] space-y-3 text-xs animate-rise">
          <div>
            <div className="text-[11px] font-medium text-[var(--text-muted)] mb-1.5">AI 引擎接入通道</div>
            <div className="grid grid-cols-3 gap-1">
              {(
                [
                  ['chatgpt_sub', 'ChatGPT 订阅'],
                  ['openai_compat', 'OpenAI 兼容'],
                  ['gemini', 'Gemini API'],
                ] as const
              ).map(([pid, lbl]) => (
                <button
                  key={pid}
                  type="button"
                  onClick={() => updatePrefs({ provider: pid as AiProvider })}
                  className={`py-1.5 px-2 rounded-md border text-[11px] font-medium cursor-pointer ${
                    effProvider === pid
                      ? 'bg-[var(--action-subtle)] border-[var(--action)] text-[var(--action)]'
                      : 'border-[var(--divider)] text-[var(--text-secondary)] hover:bg-[var(--surface-sunken)]'
                  }`}
                >
                  {lbl}
                </button>
              ))}
            </div>
          </div>

          {effProvider === 'chatgpt_sub' && (
            <div className="space-y-2">
              <div className="text-[11px] text-[var(--text-secondary)] p-2 rounded-md bg-[var(--rail)] border border-[var(--divider)]">
                状态：{subReady ? '✓ 已检测到本机 Codex CLI ChatGPT 订阅登录，直接复用你的 Plus/Pro 额度！' : aiStatus?.chatgpt_sub?.detail}
              </div>
              <div className="grid grid-cols-3 gap-1">
                {SUB_TIERS.map((t) => {
                  const Icon = t.icon;
                  return (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => updatePrefs({ subModel: t.id })}
                      className={`py-1.5 rounded-md border text-[11px] inline-flex items-center justify-center gap-1 cursor-pointer ${
                        prefs.subModel === t.id ? 'btn-primary' : 'btn-ghost'
                      }`}
                    >
                      <Icon className="w-3 h-3" /> {t.label}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {effProvider === 'openai_compat' && (
            <div className="space-y-2">
              <div className="flex flex-wrap gap-1">
                {[
                  ['OpenAI 官方', 'https://api.openai.com/v1', 'gpt-4o-mini'],
                  ['DeepSeek', 'https://api.deepseek.com/v1', 'deepseek-chat'],
                  ['OpenRouter', 'https://openrouter.ai/api/v1', 'openai/gpt-4o-mini'],
                  ['本地 Ollama', 'http://127.0.0.1:11434/v1', 'qwen2.5-coder:7b'],
                ].map(([label, url, mdl]) => (
                  <button
                    key={label}
                    type="button"
                    onClick={() => updatePrefs({ openaiBaseUrl: url, openaiModel: mdl })}
                    className="text-[10.5px] px-2 py-0.5 rounded bg-[var(--surface-sunken)] hover:bg-[var(--surface-hover)] text-[var(--text-secondary)] cursor-pointer"
                  >
                    {label}
                  </button>
                ))}
              </div>
              <input
                value={prefs.openaiBaseUrl}
                onChange={(e) => updatePrefs({ openaiBaseUrl: e.target.value })}
                placeholder="Base URL (如 https://api.openai.com/v1)"
                className="w-full px-2.5 py-1.5 rounded-md border border-[var(--divider)] bg-[var(--rail)] mono text-[11px]"
              />
              <div className="grid grid-cols-2 gap-1.5">
                <input
                  value={prefs.openaiModel}
                  onChange={(e) => updatePrefs({ openaiModel: e.target.value })}
                  placeholder="模型名 (gpt-4o)"
                  className="px-2.5 py-1.5 rounded-md border border-[var(--divider)] bg-[var(--rail)] mono text-[11px]"
                />
                <input
                  type="password"
                  value={prefs.openaiKey}
                  onChange={(e) => updatePrefs({ openaiKey: e.target.value })}
                  placeholder="API Key (本地存储)"
                  className="px-2.5 py-1.5 rounded-md border border-[var(--divider)] bg-[var(--rail)] mono text-[11px]"
                />
              </div>
            </div>
          )}

          {effProvider === 'gemini' && (
            <div className="space-y-2">
              <select
                value={prefs.geminiModel}
                onChange={(e) => updatePrefs({ geminiModel: e.target.value })}
                className="w-full px-2.5 py-1.5 rounded-md border border-[var(--divider)] bg-[var(--rail)] text-xs"
              >
                <option value="gemini-3.8-flash">Gemini 3.8 Flash</option>
                <option value="gemini-3.5-flash-lite">Gemini 3.5 Flash-Lite</option>
                <option value="gemini-4-carbon">Gemini 4 Carbon</option>
                <option value="gemini-2.5-flash">Gemini 2.5 Flash (浏览器直连)</option>
              </select>
              <input
                type="password"
                value={prefs.geminiKey}
                onChange={(e) => updatePrefs({ geminiKey: e.target.value })}
                placeholder="Google Gemini API Key"
                className="w-full px-2.5 py-1.5 rounded-md border border-[var(--divider)] bg-[var(--rail)] mono text-[11px]"
              />
            </div>
          )}

          <div className="flex items-center justify-between pt-1">
            <button type="button" onClick={openInChatGptWeb} className="text-[11px] text-[var(--action)] hover:underline inline-flex items-center gap-1 cursor-pointer">
              <ExternalLink className="w-3 h-3" /> 复制上下文并在 ChatGPT 网页打开
            </button>
            <button type="button" onClick={() => setShowSettings(false)} className="btn-primary text-[11px] px-3 py-1">
              完成
            </button>
          </div>
        </div>
      )}

      {/* Quick Studio Prompt Bar */}
      <div className="px-3 py-2 border-b border-[var(--divider)] bg-[var(--rail)] flex flex-wrap gap-1.5 shrink-0">
        <button
          type="button"
          disabled={sending}
          onClick={() => sendMessage(`请结合【${projectName}】当前真实代码与 408【${chapterTitle}】，画一张规范 Mermaid 矢量关系图并逐行解释数据流、时间复杂度与未来修补方向。`, `剖析 ${projectName} × ${chapterTitle}`)}
          className="text-[11px] px-2 py-1 rounded-md border border-[var(--divider)] bg-[var(--surface)] hover:border-[var(--action)] text-[var(--text-secondary)] inline-flex items-center gap-1 cursor-pointer"
        >
          <Network className="w-3 h-3 text-[var(--action)]" /> Mermaid 源码剖析
        </button>
        <button
          type="button"
          disabled={sending}
          onClick={() => sendMessage(`请用 Markdown 表格整理 408【${chapterTitle}】所有高频易混考点、复杂度对比与考场秒杀口诀。`, `${chapterTitle} 易混对比表`)}
          className="text-[11px] px-2 py-1 rounded-md border border-[var(--divider)] bg-[var(--surface)] hover:border-[var(--action)] text-[var(--text-secondary)] inline-flex items-center gap-1 cursor-pointer"
        >
          <Table2 className="w-3 h-3 text-[var(--action)]" /> 易混对比表
        </button>
        <button
          type="button"
          disabled={sending}
          onClick={handleGenerateQuestions}
          className="text-[11px] px-2 py-1 rounded-md border border-[var(--divider)] bg-[var(--surface)] hover:border-[var(--action)] text-[var(--text-secondary)] inline-flex items-center gap-1 cursor-pointer"
        >
          <PlusCircle className="w-3 h-3 text-[var(--success)]" /> AI 出 2 道诊断题
        </button>
      </div>

      {/* Chat Stream Canvas */}
      <div ref={scrollRef} className="flex-1 overflow-y-auto p-3.5 space-y-3">
        {messages.map((m, idx) => (
          <div key={idx} className={m.role === 'user' ? 'flex justify-end' : 'space-y-1.5'}>
            {m.role === 'user' ? (
              <div className="max-w-[88%] space-y-1">
                {m.mentionedFiles && m.mentionedFiles.length > 0 && (
                  <div className="flex flex-wrap justify-end gap-1">
                    {m.mentionedFiles.map((fp) => (
                      <span key={fp} className="mono text-[10px] px-1.5 py-0.5 rounded bg-[var(--action-subtle)] text-[var(--action)]">
                        @{fp.split('/').pop()}
                      </span>
                    ))}
                  </div>
                )}
                <div className="px-3 py-2 rounded-xl bg-[var(--action)] text-[var(--on-action)] text-xs leading-relaxed">
                  {m.text}
                </div>
              </div>
            ) : (
              <div className="p-3.5 rounded-xl bg-[var(--surface)] border border-[var(--divider)] space-y-2">
                {m.reasoning && (
                  <div className="border-b border-[var(--divider)] pb-2">
                    <button
                      type="button"
                      onClick={() => setExpandedReasoning((p) => ({ ...p, [idx]: !p[idx] }))}
                      className="text-[11px] text-[var(--text-muted)] hover:text-[var(--text)] inline-flex items-center gap-1 cursor-pointer"
                    >
                      {expandedReasoning[idx] ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
                      查看 GPT-5 思考链路
                    </button>
                    {expandedReasoning[idx] && (
                      <div className="mt-1.5 p-2 rounded bg-[var(--rail)] text-[11px] text-[var(--text-muted)] whitespace-pre-line">
                        {m.reasoning}
                      </div>
                    )}
                  </div>
                )}

                <RichAiMessage text={m.text} glossary={glossary} onJumpChapter={onJumpChapter} />

                {m.failedPrompt && (
                  <div className="pt-1">
                    <button
                      type="button"
                      disabled={sending}
                      onClick={() => sendMessage(m.failedPrompt)}
                      className="btn-ghost text-[11px] px-2.5 py-1 inline-flex items-center gap-1 text-[var(--action)]"
                    >
                      <RotateCcw className="w-3 h-3" /> 一键重试
                    </button>
                  </div>
                )}

                {m.draftQuestions && m.draftQuestions.length > 0 && (
                  <div className="pt-2 border-t border-[var(--divider)] flex items-center justify-between gap-2">
                    <span className="text-[11px] text-[var(--text-muted)]">审核无误后可一键加入正式刷题库</span>
                    <button
                      type="button"
                      disabled={m.imported}
                      onClick={async () => {
                        try {
                          const res = await api.importCustomQuestions(m.draftQuestions!, projectId);
                          setMessages((prev) => prev.map((it, i) => (i === idx ? { ...it, imported: true } : it)));
                          onBankUpdated();
                          onToast(`成功导入 ${res.added} 道新题至刷题库！`, 'ok');
                        } catch (e: any) {
                          onToast(e?.message || '导入失败', 'err');
                        }
                      }}
                      className="btn-primary text-[11px] px-3 py-1"
                    >
                      {m.imported ? '✓ 已入题库' : '一键导入刷题库'}
                    </button>
                  </div>
                )}

                {m.meta && (
                  <div className="text-[10px] text-[var(--text-muted)] pt-1 flex items-center justify-between">
                    <span>{m.meta.provider} · {m.meta.model}</span>
                    {m.meta.elapsedSec ? <span className="num">{m.meta.elapsedSec}s</span> : null}
                  </div>
                )}
              </div>
            )}
          </div>
        ))}

        {sending && (
          <div className="p-3 rounded-xl bg-[var(--surface)] border border-[var(--divider)] space-y-2 text-xs">
            <div className="flex items-center justify-between text-[var(--action)] font-medium">
              <span>{streamStatus || '正在生成…'}</span>
              <span className="mono num">{elapsedSec}s</span>
            </div>
            {streamReasoning && (
              <div className="text-[11px] text-[var(--text-muted)] line-clamp-4 whitespace-pre-line">{streamReasoning}</div>
            )}
            {streamDelta && (
              <div className="pt-1 border-t border-[var(--divider)]">
                <RichAiMessage text={streamDelta} glossary={glossary} onJumpChapter={onJumpChapter} />
              </div>
            )}
          </div>
        )}
      </div>

      {/* Bottom Prompt Input with @filename multi-file context picker */}
      <div
        className={`relative px-4 pt-3 border-t border-[var(--divider)] bg-[var(--surface)] space-y-2 shrink-0 ${
          isNetlifyHost ? 'pb-[76px]' : 'pb-4'
        }`}
      >
        {/* @file Autocomplete Popup */}
        {mentionQuery !== null && codeFiles.length > 0 && (
          <div className="absolute left-4 right-4 bottom-full mb-1.5 max-h-48 overflow-y-auto rounded-xl border border-[var(--divider)] bg-[var(--surface)] p-1.5 space-y-0.5 z-20" style={{ boxShadow: 'var(--shadow-2)' }}>
            <div className="px-2 py-1 text-[10.5px] font-medium text-[var(--text-muted)] flex items-center justify-between">
              <span>选择要注入上下文的真实源码文件 (@)</span>
              <button type="button" onClick={() => setMentionQuery(null)} className="cursor-pointer hover:text-[var(--text)]">关闭</button>
            </div>
            {codeFiles
              .filter((f) => f.path.toLowerCase().includes(mentionQuery.toLowerCase()))
              .slice(0, 8)
              .map((f) => (
                <button
                  key={f.path}
                  type="button"
                  onClick={() => {
                    if (!mentionedFiles.includes(f.path)) {
                      setMentionedFiles((prev) => [...prev.slice(-3), f.path]);
                    }
                    setInput((val) => val.replace(/@[^\s@]*$/, ''));
                    setMentionQuery(null);
                  }}
                  className="w-full text-left px-2.5 py-1.5 rounded-lg hover:bg-[var(--action-subtle)] text-xs flex items-center justify-between gap-2 cursor-pointer"
                >
                  <span className="mono text-[11px] text-[var(--text)] truncate inline-flex items-center gap-1.5">
                    <FileCode2 className="w-3.5 h-3.5 text-[var(--action)] shrink-0" /> {f.path}
                  </span>
                  <span className="text-[10px] text-[var(--text-muted)] shrink-0 num">{f.lines} 行</span>
                </button>
              ))}
          </div>
        )}

        {/* Active @file Chips */}
        {mentionedFiles.length > 0 && (
          <div className="flex flex-wrap gap-1">
            {mentionedFiles.map((fp) => (
              <span
                key={fp}
                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-[var(--action-subtle)] text-[var(--action)] mono text-[10.5px]"
              >
                @{fp.split('/').pop()}
                <button
                  type="button"
                  onClick={() => setMentionedFiles((prev) => prev.filter((x) => x !== fp))}
                  className="hover:text-[var(--error)] cursor-pointer"
                >
                  ×
                </button>
              </span>
            ))}
          </div>
        )}

        <div className="flex items-end gap-1.5">
          <textarea
            rows={2}
            value={input}
            onChange={(e) => {
              const val = e.target.value;
              setInput(val);
              const m = val.match(/@([^\s@]*)$/);
              setMentionQuery(m ? m[1] : null);
            }}
            onKeyDown={(e) => {
              if (e.key === 'Escape' && mentionQuery !== null) {
                setMentionQuery(null);
                return;
              }
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                sendMessage();
              }
            }}
            placeholder="问 GPT-5 任何问题… 输入 @ 可引用多个真实源码文件 (Enter 发送)"
            className="flex-1 min-w-0 px-3 py-2 rounded-lg border border-[var(--divider)] bg-[var(--rail)] text-xs text-[var(--text)] resize-none focus:outline-none focus:border-[var(--action)]"
          />
          {sending ? (
            <button type="button" onClick={() => abortRef.current?.abort()} className="btn-ghost p-2.5 text-[var(--error)] shrink-0" title="中止生成">
              <Square className="w-4 h-4" />
            </button>
          ) : (
            <button type="button" disabled={!input.trim()} onClick={() => sendMessage()} className="btn-primary p-2.5 shrink-0" title="发送">
              <Send className="w-4 h-4" />
            </button>
          )}
        </div>
        <div className="flex items-center justify-between gap-2 text-[10.5px] text-[var(--text-muted)]">
          <div className="flex items-center gap-2 min-w-0">
            <button
              type="button"
              onClick={() => setMentionQuery((q) => (q === null ? '' : null))}
              className="hover:text-[var(--action)] inline-flex items-center gap-0.5 cursor-pointer shrink-0 font-medium"
              title="引用项目中的真实源码文件作为上下文"
            >
              <AtSign className="w-3 h-3" /> 引用文件
            </button>
            <span className="truncate">· {projectName} · {chapterTitle}</span>
          </div>
          <button
            type="button"
            onClick={startNewSession}
            className="hover:text-[var(--text)] inline-flex items-center gap-1 cursor-pointer shrink-0"
          >
            <Trash2 className="w-3 h-3" /> 新对话
          </button>
        </div>
      </div>
      </aside>
    </div>
  );
};
