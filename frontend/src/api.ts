/**
 * Hybrid Cloud + Local GPT-5 Bridge Data Layer for Code408 Studio.
 *
 * Automatically resolves runtime mode:
 *  1) 'local_server': Served directly from http://127.0.0.1:8788 -> uses same-origin API + SQLite + local Codex GPT-5!
 *  2) 'cloud_with_bridge': Served from permanent https://*.netlify.app AND user has local start_study_lab.bat running
 *     -> automatically bridges to http://127.0.0.1:8788 for zero-API-cost ChatGPT Plus/Pro subscription + real Python lab!
 *  3) 'cloud_standalone': Served from permanent https://*.netlify.app without local bridge
 *     -> runs 100% standalone using static_bundle.json + localStorage + client-side GitHub/folder analyzer + BYOK OpenAI/Gemini!
 */
import type {
  AiProvider,
  AiSessionDetail,
  AiSessionMessage,
  AiSessionSummary,
  AiStatus,
  BenchmarkResult,
  ChapterData,
  CodeFileData,
  CodeTreeData,
  DistillationNote,
  EvolutionData,
  ExamPaper,
  ExplainSqlResult,
  FsrsDueResponse,
  FsrsReviewResult,
  GitDiffResult,
  GlossaryTerm,
  OjProblem,
  OjRunResult,
  OverviewData,
  ProjectItem,
  RuntimeMode,
  SafeQuestion,
  SqlPreset,
  SubmitResult,
  UpdateCheckResult,
  WrongItem,
} from './types';
import { analyzeFilesClientSide, fetchPublicGitHubRepoClient } from './utils/clientAnalyzer';

const LOCAL_BRIDGE_ORIGIN = 'http://127.0.0.1:8788';
const LS_STATE_KEY = 'code408.studio.state.v2';
const LS_AI_PREFS_KEY = 'code408.studio.ai_prefs.v2';

export interface StoredAiPrefs {
  provider: AiProvider;
  subModel: string;
  openaiBaseUrl: string;
  openaiModel: string;
  openaiKey: string;
  geminiModel: string;
  geminiKey: string;
  geminiBaseUrl: string;
}

export function getStoredAiPrefs(): StoredAiPrefs {
  const defaults: StoredAiPrefs = {
    provider: 'auto',
    subModel: 'chatgpt-sub-balanced',
    openaiBaseUrl: 'https://api.openai.com/v1',
    openaiModel: 'gpt-4o-mini',
    openaiKey: '',
    geminiModel: 'gemini-3.8-flash',
    geminiKey: '',
    geminiBaseUrl: '',
  };
  try {
    const raw = localStorage.getItem(LS_AI_PREFS_KEY);
    if (raw) return { ...defaults, ...JSON.parse(raw) };
  } catch {}
  return defaults;
}

export function saveStoredAiPrefs(p: StoredAiPrefs) {
  try {
    localStorage.setItem(LS_AI_PREFS_KEY, JSON.stringify(p));
  } catch {}
}

interface ClientFsrsCard {
  question_id: string;
  chapter_id: string;
  state: number;
  stability: number;
  difficulty: number;
  reps: number;
  lapses: number;
  due_at: string;
  last_review_at: string | null;
}

interface ClientAiSession extends AiSessionSummary {
  messages: AiSessionMessage[];
}

interface ClientStoreState {
  attempts: Array<{ id: number; question_id: string; chapter_id: string; is_blind: boolean; is_correct: boolean; day_key: string }>;
  wrongs: Record<string, { question_id: string; chapter_id: string; status: 'pending' | 'resolved'; wrong_count: number; last_wrong_at: string; resolved_at: string | null }>;
  notes: Record<string, DistillationNote>;
  roadmap: Record<string, boolean>;
  customProjects: Array<ProjectItem & { files: Record<string, string> }>;
  customQuestions: Array<any>;
  fsrsCards?: Record<string, ClientFsrsCard>;
  aiSessions?: Record<string, ClientAiSession>;
  labRuns: number;
}

function loadClientState(): ClientStoreState {
  const empty: ClientStoreState = { attempts: [], wrongs: {}, notes: {}, roadmap: {}, customProjects: [], customQuestions: [], fsrsCards: {}, aiSessions: {}, labRuns: 0 };
  try {
    const raw = localStorage.getItem(LS_STATE_KEY);
    if (raw) return { ...empty, ...JSON.parse(raw) };
  } catch {}
  return empty;
}

function formatFsrsInterval(days: number): string {
  if (days < 1 / 24) return `${Math.max(1, Math.round(days * 24 * 60))} 分钟后`;
  if (days < 1) return `${Math.max(1, Math.round(days * 24))} 小时后`;
  if (days < 30) return `${Math.round(days)} 天后`;
  return `${(days / 30).toFixed(1)} 个月后`;
}

function computeLocalFsrsNext(card: ClientFsrsCard | null, rating: number): { state: number; stability: number; difficulty: number; reps: number; lapses: number; interval_days: number; due_at: string } {
  const now = Date.now();
  const prevS = card?.stability || 0;
  const prevD = card?.difficulty || 5.0;
  const reps = (card?.reps || 0) + 1;
  let lapses = card?.lapses || 0;
  let s = prevS;
  let d = prevD;
  let state = 2;
  let intervalDays = 1;

  if (!card || card.reps === 0) {
    const initS: Record<number, number> = { 1: 0.4, 2: 0.9, 3: 2.6, 4: 5.8 };
    const initD: Record<number, number> = { 1: 7.2, 2: 6.1, 3: 5.0, 4: 3.6 };
    s = initS[rating] || 2.6;
    d = initD[rating] || 5.0;
    if (rating === 1) {
      state = 1;
      intervalDays = 10 / 1440;
      lapses += 1;
    } else if (rating === 2) {
      state = 1;
      intervalDays = 0.5;
    } else {
      intervalDays = Math.max(1, Math.round(s));
    }
  } else if (rating === 1) {
    lapses += 1;
    state = 3;
    s = Math.max(0.4, Number((prevS * 0.35).toFixed(3)));
    d = Math.min(10, Number((prevD + 0.85).toFixed(3)));
    intervalDays = 10 / 1440;
  } else {
    const mult = rating === 2 ? 1.25 : rating === 3 ? 2.15 : 2.95;
    d = Math.min(10, Math.max(1, Number((prevD + (3 - rating) * 0.45).toFixed(3))));
    s = Math.min(365, Math.max(0.5, Number((Math.max(prevS, 0.8) * mult * (1.25 - d * 0.04)).toFixed(3))));
    intervalDays = Math.max(1, Math.round(s));
  }
  const dueIso = new Date(now + intervalDays * 86400_000).toISOString();
  return { state, stability: s, difficulty: d, reps, lapses, interval_days: intervalDays, due_at: dueIso };
}

function previewLocalFsrs(card: ClientFsrsCard | null): Record<string, string> {
  return {
    '1': formatFsrsInterval(computeLocalFsrsNext(card, 1).interval_days),
    '2': formatFsrsInterval(computeLocalFsrsNext(card, 2).interval_days),
    '3': formatFsrsInterval(computeLocalFsrsNext(card, 3).interval_days),
    '4': formatFsrsInterval(computeLocalFsrsNext(card, 4).interval_days),
  };
}

function saveClientState(st: ClientStoreState) {
  try {
    localStorage.setItem(LS_STATE_KEY, JSON.stringify(st));
  } catch {}
}

let _mode: RuntimeMode | null = null;
let _apiBase = '';
let _staticBundle: any | null = null;

async function ensureStaticBundle(): Promise<any> {
  if (_staticBundle) return _staticBundle;
  const r = await fetch('/static_bundle.json');
  if (!r.ok) throw new Error('无法加载离线数据包 static_bundle.json');
  _staticBundle = await r.json();
  return _staticBundle;
}

export async function detectRuntime(force = false): Promise<{ mode: RuntimeMode; apiBase: string }> {
  if (_mode && !force) return { mode: _mode, apiBase: _apiBase };

  // 1. Check same-origin backend (local python app.py or Render)
  try {
    const ctrl = new AbortController();
    const tid = setTimeout(() => ctrl.abort(), 1400);
    const r = await fetch('/api/health', { signal: ctrl.signal });
    clearTimeout(tid);
    if (r.ok) {
      const j = await r.json();
      if (j?.ok) {
        _mode = 'local_server';
        _apiBase = '';
        return { mode: _mode, apiBase: _apiBase };
      }
    }
  } catch {}

  // 2. If hosted on Netlify HTTPS, probe local GPT-5 companion bridge on 127.0.0.1:8788
  try {
    const ctrl = new AbortController();
    const tid = setTimeout(() => ctrl.abort(), 1200);
    const r = await fetch(`${LOCAL_BRIDGE_ORIGIN}/api/health`, { signal: ctrl.signal });
    clearTimeout(tid);
    if (r.ok) {
      const j = await r.json();
      if (j?.ok) {
        _mode = 'cloud_with_bridge';
        _apiBase = LOCAL_BRIDGE_ORIGIN;
        return { mode: _mode, apiBase: _apiBase };
      }
    }
  } catch {}

  // 3. Fallback: 100% standalone cloud mode (Netlify CDN)
  await ensureStaticBundle();
  _mode = 'cloud_standalone';
  _apiBase = '';
  return { mode: _mode, apiBase: _apiBase };
}

export function getRuntimeMode(): RuntimeMode {
  return _mode || 'cloud_standalone';
}

export function getApiBase(): string {
  return _apiBase;
}

async function backendReq<T>(path: string, init?: RequestInit): Promise<T> {
  const { apiBase } = await detectRuntime();
  const res = await fetch(`${apiBase}${path}`, {
    ...init,
    headers: { 'Content-Type': 'application/json', ...(init?.headers || {}) },
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data?.error || `HTTP ${res.status}`);
  return data as T;
}

function todayStr() {
  return new Date().toISOString().slice(0, 10);
}

function allStaticQuestions(bundle: any, st: ClientStoreState): any[] {
  return [...(bundle.questions || []), ...(st.customQuestions || [])];
}

function sanitizeQ(q: any, isBlind = false): SafeQuestion {
  return {
    id: q.id,
    chapter_id: q.chapter_id,
    chapter_label: q.chapter_label || '',
    topic: q.topic || '',
    kind: q.kind || '408_concept',
    type: q.type,
    difficulty: q.difficulty || '基础',
    is_blind: Boolean(q.is_blind),
    prompt: q.prompt,
    code_snippet: q.code_snippet || null,
    code_ref: q.code_ref || null,
    viz_id: q.viz_id || q.chapter_id,
    textbook_ref: q.textbook_ref || null,
    hint_l1: isBlind ? null : q.hint_l1 || null,
    options: q.type === 'choice' ? q.options || [] : undefined,
    tags: q.tags || [],
  };
}

export const api = {
  detectRuntime,

  async getAiStatus(refresh = false): Promise<AiStatus> {
    const { mode } = await detectRuntime();
    if (mode !== 'cloud_standalone') {
      return backendReq<AiStatus>(`/api/ai/status?refresh=${refresh ? '1' : '0'}`);
    }
    return {
      chatgpt_sub: {
        installed: false,
        logged_in: false,
        mode: 'none',
        detail: '当前为云端独立模式：在电脑运行 start_study_lab.bat 即可自动桥接本机 ChatGPT Plus/Pro 订阅（零 API 费），或直接在下方填入 OpenAI / DeepSeek / Gemini API Key。',
      },
      chatgpt_sub_models: [
        { id: 'chatgpt-sub-balanced', label: 'GPT-5 订阅 · 标准深度' },
        { id: 'chatgpt-sub-deep', label: 'GPT-5 订阅 · 深度思考' },
        { id: 'chatgpt-sub-fast', label: 'GPT-5 订阅 · 极速模式' },
      ],
      gemini_models: [
        { id: 'gemini-3.8-flash', label: 'Gemini 3.8 Flash' },
        { id: 'gemini-3.5-flash-lite', label: 'Gemini 3.5 Flash-Lite' },
        { id: 'gemini-4-carbon', label: 'Gemini 4 Carbon' },
      ],
      default_gemini_model: 'gemini-3.8-flash',
      server_gemini_configured: false,
      server_openai_configured: false,
    };
  },

  async streamAiChat(
    payload: {
      message: string;
      context: string;
      provider: AiProvider;
      model: string;
      interaction_id?: string;
      api_key?: string;
      base_url?: string;
      session_id?: string;
      project_id?: string;
      chapter_id?: string;
      mentioned_files?: string[];
    },
    onEvent: (ev: { type: string; message?: string; text?: string; reply?: string; interaction_id?: string; session_id?: string; provider?: string; model?: string; reasoning?: string; elapsed_sec?: number; error?: string }) => void,
    signal?: AbortSignal
  ): Promise<void> {
    const { mode, apiBase } = await detectRuntime();
    if (mode !== 'cloud_standalone') {
      const resp = await fetch(`${apiBase}/api/ai/chat/stream`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
        signal,
      });
      if (!resp.ok || !resp.body) {
        const txt = await resp.text();
        onEvent({ type: 'error', error: txt || `HTTP ${resp.status}` });
        return;
      }
      const reader = resp.body.getReader();
      const decoder = new TextDecoder('utf-8');
      let buf = '';
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buf += decoder.decode(value, { stream: true });
        const parts = buf.split('\n\n');
        buf = parts.pop() || '';
        for (const block of parts) {
          const line = block.trim();
          if (line.startsWith('data:')) {
            try {
              onEvent(JSON.parse(line.slice(5).trim()));
            } catch {}
          }
        }
      }
      return;
    }

    // In cloud standalone, inject @mentioned files directly from static/custom project snapshot
    let enrichedCtx = payload.context || '';
    if (payload.mentioned_files && payload.mentioned_files.length > 0) {
      const blocks: string[] = [];
      for (const fp of payload.mentioned_files.slice(0, 4)) {
        try {
          const f = await api.getCodeFile(fp, 1, 140, payload.project_id || 'dio-lab');
          blocks.push(`--- @${fp} (前 ${f.lines.length} 行) ---\n${f.lines.map((l) => `${l.num}: ${l.text}`).join('\n')}`);
        } catch {}
      }
      if (blocks.length) enrichedCtx = `${enrichedCtx}\n\n【用户 @ 引用的真实源码文件】\n${blocks.join('\n\n')}`;
    }

    // Cloud standalone direct browser call (OpenAI-compatible SSE streaming or Gemini BYOK)
    const t0 = performance.now();
    if (payload.provider === 'gemini') {
      if (!payload.api_key) {
        onEvent({ type: 'error', error: '请先在 AI 设置里填入 Gemini API Key，或在本机运行桌面版 / start_study_lab.bat 开启 ChatGPT 订阅直连！' });
        return;
      }
      onEvent({ type: 'status', message: `正在直连 Google Gemini (${payload.model})…` });
      const ep = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(payload.model || 'gemini-2.5-flash')}:generateContent?key=${encodeURIComponent(payload.api_key)}`;
      const res = await fetch(ep, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal,
        body: JSON.stringify({
          contents: [{ role: 'user', parts: [{ text: `你是 Code408 Studio 408 数据结构 × 项目源码导师，善用 Mermaid flowchart、Markdown 表格与 KaTeX 公式。\n\n【上下文】\n${enrichedCtx.slice(0, 11000)}\n\n【提问】\n${payload.message}` }] }],
        }),
      });
      const j = await res.json();
      if (!res.ok) {
        onEvent({ type: 'error', error: j?.error?.message || `Gemini HTTP ${res.status}` });
        return;
      }
      const reply = j?.candidates?.[0]?.content?.parts?.map((p: any) => p.text).join('\n') || '（无输出）';
      onEvent({ type: 'done', reply, provider: 'gemini', model: payload.model, elapsed_sec: Number(((performance.now() - t0) / 1000).toFixed(2)) });
      return;
    }

    if (payload.provider === 'chatgpt_sub' || payload.provider === 'auto') {
      onEvent({
        type: 'error',
        error: '当前网页处于纯云端模式，尚未检测到本机 GPT-5 订阅桥接服务。请在桌面打开 Code408 Studio 桌面软件（托盘常驻桥接）或运行 `start_study_lab.bat` 后点刷新，即可零 API 费直连你的 ChatGPT Plus/Pro 订阅；或在设置中切至 OpenAI / DeepSeek / Gemini API Key 模式！',
      });
      return;
    }

    // OpenAI-compatible true SSE streaming fetch
    const root = (payload.base_url || 'https://api.openai.com/v1').replace(/\/+$/, '');
    const ep = root.endsWith('/chat/completions') ? root : root.endsWith('/v1') ? `${root}/chat/completions` : `${root}/v1/chat/completions`;
    onEvent({ type: 'status', message: `正在流式直连 ${payload.model}…` });
    const res = await fetch(ep, {
      method: 'POST',
      signal,
      headers: {
        'Content-Type': 'application/json',
        ...(payload.api_key ? { Authorization: `Bearer ${payload.api_key}` } : {}),
      },
      body: JSON.stringify({
        model: payload.model || 'gpt-4o-mini',
        stream: true,
        messages: [
          { role: 'system', content: '你是 Code408 Studio 408 数据结构 × 工程源码导师。请善用规范 Mermaid 矢量流程图、Markdown 对比表与 KaTeX 数学公式。' },
          { role: 'user', content: `【上下文】\n${enrichedCtx.slice(0, 11000)}\n\n【提问】\n${payload.message}` },
        ],
      }),
    });
    if (!res.ok) {
      const txt = await res.text();
      onEvent({ type: 'error', error: txt || `HTTP ${res.status}` });
      return;
    }
    const ct = res.headers.get('content-type') || '';
    if (ct.includes('text/event-stream') && res.body) {
      const reader = res.body.getReader();
      const dec = new TextDecoder('utf-8');
      let buf = '';
      let acc = '';
      let reasoning = '';
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buf += dec.decode(value, { stream: true });
        const lines = buf.split('\n');
        buf = lines.pop() || '';
        for (const rawLine of lines) {
          const ln = rawLine.trim();
          if (!ln.startsWith('data:')) continue;
          const body = ln.slice(5).trim();
          if (body === '[DONE]') continue;
          try {
            const obj = JSON.parse(body);
            const delta = obj?.choices?.[0]?.delta;
            if (delta?.reasoning_content) {
              reasoning += delta.reasoning_content;
              onEvent({ type: 'reasoning', text: delta.reasoning_content });
            }
            if (delta?.content) {
              acc += delta.content;
              onEvent({ type: 'delta', text: delta.content });
            }
          } catch {}
        }
      }
      onEvent({ type: 'done', reply: acc || '（无输出）', reasoning: reasoning || undefined, provider: 'openai_compat', model: payload.model, elapsed_sec: Number(((performance.now() - t0) / 1000).toFixed(2)) });
      return;
    }
    const j = await res.json();
    const reply = j?.choices?.[0]?.message?.content || '（无输出）';
    onEvent({ type: 'done', reply, provider: 'openai_compat', model: payload.model, elapsed_sec: Number(((performance.now() - t0) / 1000).toFixed(2)) });
  },

  async generateAiQuestions(payload: { chapter_id: string; project_name: string; context: string; provider: AiProvider; model: string; api_key?: string; base_url?: string }) {
    const { mode } = await detectRuntime();
    if (mode !== 'cloud_standalone') {
      return backendReq<{ questions: any[]; provider: string; model: string }>('/api/ai/generate-questions', { method: 'POST', body: JSON.stringify(payload) });
    }
    throw new Error('一键 AI 出题并入库需要连接本机 GPT-5 桥接服务（双击 start_study_lab.bat 自动接通）。');
  },

  async importCustomQuestions(questions: any[], project_id: string) {
    const { mode } = await detectRuntime();
    if (mode !== 'cloud_standalone') {
      return backendReq<{ ok: boolean; added: number; total_questions: number }>('/api/questions/import', { method: 'POST', body: JSON.stringify({ questions, project_id }) });
    }
    const st = loadClientState();
    st.customQuestions = [...st.customQuestions, ...questions];
    saveClientState(st);
    return { ok: true, added: questions.length, total_questions: st.customQuestions.length };
  },

  async getOverview(): Promise<OverviewData> {
    const { mode } = await detectRuntime();
    if (mode !== 'cloud_standalone') return backendReq<OverviewData>('/api/overview');
    const b = await ensureStaticBundle();
    const st = loadClientState();
    const qs = allStaticQuestions(b, st);
    const normal = qs.filter((q) => !q.is_blind);
    const blind = qs.filter((q) => q.is_blind);
    const practiced = new Set<string>();
    const chCorrectDays: Record<string, Record<string, Set<string>>> = {};
    const chPracticed: Record<string, Set<string>> = {};
    const firstSeen: Record<string, boolean> = {};
    let firstOk = 0, firstAll = 0;

    for (const a of st.attempts) {
      if (a.is_blind) continue;
      practiced.add(a.question_id);
      (chPracticed[a.chapter_id] ||= new Set()).add(a.question_id);
      if (!(a.question_id in firstSeen)) {
        firstSeen[a.question_id] = true;
        firstAll++;
        if (a.is_correct) firstOk++;
      }
      if (a.is_correct) {
        ((chCorrectDays[a.chapter_id] ||= {})[a.question_id] ||= new Set()).add(a.day_key);
      }
    }

    let mastered = 0;
    const chapters = (b.chapters as ChapterData[]).map((ch) => {
      const cmap = chCorrectDays[ch.id] || {};
      const dc = Object.keys(cmap).length;
      const days = new Set<string>();
      Object.values(cmap).forEach((s) => s.forEach((d) => days.add(d)));
      const pw = Object.values(st.wrongs).filter((w) => w.chapter_id === ch.id && w.status === 'pending').length;
      const isM = dc >= 2 && days.size >= 2 && pw === 0;
      if (isM) mastered++;
      const nRow = st.notes[ch.id];
      const nFill = nRow ? (['one_liner', 'logic_vs_storage', 'core_ops_complexity', 'pitfalls', 'dio_mapping', 'next_question'] as const).filter((k) => (nRow[k] || '').trim()).length : 0;
      return {
        id: ch.id, order: ch.order, short_title: ch.short_title, title: ch.title, accent: ch.accent,
        wangdao_pages: ch.wangdao_pages, yan_pages: ch.yan_pages, mapping_badge: ch.mapping_badge,
        dio_highlight: ch.dio_highlight, viz_id: ch.viz_id,
        normal_total: normal.filter((q) => q.chapter_id === ch.id).length,
        blind_total: blind.filter((q) => q.chapter_id === ch.id).length,
        practiced_unique: chPracticed[ch.id]?.size || 0,
        distinct_correct: dc, correct_days: days.size, pending_wrong: pw,
        status: (isM ? 'mastered' : dc >= 2 && pw === 0 ? 'needs_retest_day' : (chPracticed[ch.id]?.size || 0) > 0 ? 'in_progress' : 'not_started') as any,
        note_filled: nFill,
      };
    });

    return {
      summary: {
        total_questions: qs.length, normal_total: normal.length, blind_total: blind.length,
        practiced_unique: practiced.size,
        pending_wrong: Object.values(st.wrongs).filter((w) => w.status === 'pending').length,
        first_acc: firstAll ? Number(((100 * firstOk) / firstAll).toFixed(1)) : null,
        retest_acc: null, blind_acc: null,
        mastered_chapters: mastered, total_chapters: chapters.length,
        notes_started: chapters.filter((c) => c.note_filled > 0).length,
        lab_runs: st.labRuns, project_count: 1 + st.customProjects.length,
        glossary_count: b.glossary.length, dio_repo_connected: true, dio_db_connected: false,
        dio_repo_path: '云端内置 D.I.O Lab v1.2.3 真实源码快照',
      },
      chapters,
      roadmap_checks: st.roadmap,
    };
  },

  async getChapters(): Promise<{ chapters: ChapterData[] }> {
    const { mode } = await detectRuntime();
    if (mode !== 'cloud_standalone') return backendReq<{ chapters: ChapterData[] }>('/api/chapters');
    const b = await ensureStaticBundle();
    return { chapters: b.chapters };
  },

  async getEvolution(): Promise<EvolutionData> {
    const { mode } = await detectRuntime();
    if (mode !== 'cloud_standalone') return backendReq<EvolutionData>('/api/evolution');
    const b = await ensureStaticBundle();
    return b.evolution;
  },

  async getGlossary(): Promise<{ terms: GlossaryTerm[] }> {
    const { mode } = await detectRuntime();
    if (mode !== 'cloud_standalone') return backendReq<{ terms: GlossaryTerm[] }>('/api/glossary');
    const b = await ensureStaticBundle();
    return { terms: b.glossary };
  },

  async listProjects(): Promise<{ projects: ProjectItem[] }> {
    const { mode } = await detectRuntime();
    if (mode !== 'cloud_standalone') return backendReq<{ projects: ProjectItem[] }>('/api/projects');
    const b = await ensureStaticBundle();
    const st = loadClientState();
    const dioCounts: Record<string, number> = {};
    (b.chapters as ChapterData[]).forEach((ch) => (dioCounts[ch.id] = ch.code_anchors.length));
    const dio: ProjectItem = {
      id: 'dio-lab', name: 'D.I.O Lab v1.2.3', builtin: true, source_type: 'snapshot',
      source_label: '云端内置全量真实源码快照', connected: true,
      file_count: Object.keys(b.dio_files || {}).length, total_lines: 5800,
      languages: { py: 7, js: 3 }, chapter_counts: dioCounts,
      matched_chapters: Object.keys(dioCounts), anchor_count: Object.values(dioCounts).reduce((a, c) => a + c, 0),
      ai_summary: 'ADHD 全栈科普与科研采集平台（FastAPI + SQLite/PostgreSQL + 9 表模型 + 内存 WAF + 动态 CMS）',
      created_at: '2026-12-10T00:00:00Z',
    };
    return { projects: [dio, ...st.customProjects] };
  },

  async importProject(payload: { source_type: 'github' | 'local_dir' | 'upload' | 'snippet'; url?: string; github_token?: string; path?: string; name?: string; files?: Array<{ path: string; content: string }>; code?: string; filename?: string }): Promise<ProjectItem> {
    const { mode } = await detectRuntime();
    if (mode !== 'cloud_standalone') {
      return backendReq<ProjectItem>('/api/projects/import', { method: 'POST', body: JSON.stringify(payload) });
    }
    let files: Record<string, string> = {};
    let name = payload.name || '';
    let label = '';
    if (payload.source_type === 'local_dir') {
      throw new Error('扫描本机硬盘绝对路径需先启动本地服务（双击 start_study_lab.bat）；云端模式请直接使用「GitHub 仓库 URL」或「上传本地文件夹」！');
    } else if (payload.source_type === 'github') {
      const gh = await fetchPublicGitHubRepoClient(payload.url || '');
      files = gh.files;
      name = name || gh.name;
      label = gh.label;
    } else if (payload.source_type === 'upload') {
      (payload.files || []).forEach((f) => {
        if (f.path && f.content) files[f.path] = f.content;
      });
      name = name || `上传项目 (${Object.keys(files).length} 文件)`;
      label = `浏览器导入 · ${Object.keys(files).length} 个文件`;
    } else if (payload.source_type === 'snippet') {
      const fn = payload.filename || 'snippet.py';
      if (!payload.code?.trim()) throw new Error('请先粘贴代码内容');
      files = { [fn]: payload.code };
      name = name || `代码片段 · ${fn}`;
      label = `粘贴代码 · ${fn}`;
    }
    const rep = analyzeFilesClientSide(files);
    const proj: ProjectItem & { files: Record<string, string> } = {
      id: `proj-${Date.now().toString(36)}`,
      name,
      builtin: false,
      source_type: payload.source_type,
      source_label: label,
      connected: true,
      file_count: rep.file_count,
      total_lines: rep.total_lines,
      languages: rep.languages,
      chapter_counts: rep.chapter_counts,
      matched_chapters: rep.matched_chapters,
      anchor_count: rep.anchors.length,
      anchors: rep.anchors,
      hotspots: rep.hotspots,
      ai_summary: '',
      created_at: new Date().toISOString(),
      files,
    };
    const st = loadClientState();
    st.customProjects = [proj, ...st.customProjects];
    saveClientState(st);
    return proj;
  },

  async deleteProject(projectId: string) {
    const { mode } = await detectRuntime();
    if (mode !== 'cloud_standalone') return backendReq<{ ok: boolean }>(`/api/projects/${encodeURIComponent(projectId)}`, { method: 'DELETE' });
    const st = loadClientState();
    st.customProjects = st.customProjects.filter((p) => p.id !== projectId);
    saveClientState(st);
    return { ok: true };
  },

  async getCodeTree(projectId = 'dio-lab'): Promise<CodeTreeData> {
    const { mode } = await detectRuntime();
    if (mode !== 'cloud_standalone') return backendReq<CodeTreeData>(`/api/code/tree?project=${encodeURIComponent(projectId)}`);
    const b = await ensureStaticBundle();
    if (projectId !== 'dio-lab') {
      const st = loadClientState();
      const proj = st.customProjects.find((p) => p.id === projectId);
      if (!proj) throw new Error('未找到该项目');
      const curated = Object.entries(proj.files).map(([path, content]) => {
        const anns = (proj.anchors || []).filter((a) => a.file === path);
        return { path, desc: anns.length ? `检测到 ${anns.length} 个 408 锚点` : '项目源码', exists: true, lines: content.split(/\r?\n/).length, annotation_count: anns.length, chapters: Array.from(new Set(anns.map((a) => a.chapter_id || 'ch1'))) };
      }).sort((a, b2) => b2.annotation_count - a.annotation_count);
      return { project_id: projectId, repo_path: proj.source_label, connected: true, curated, extra: [] };
    }
    const curated = (b.dio_curated_meta || []).map((m: any) => {
      const txt = b.dio_files?.[m.path] || '';
      const anns = (b.chapters as ChapterData[]).flatMap((ch) => ch.code_anchors.filter((a) => a.file === m.path).map(() => ch.id));
      return { path: m.path, desc: m.desc, exists: Boolean(txt), lines: txt ? txt.split(/\r?\n/).length : 0, annotation_count: anns.length, chapters: Array.from(new Set(anns)) };
    });
    return { project_id: 'dio-lab', repo_path: '内置 D.I.O Lab v1.2.3 真实源码快照', connected: true, curated, extra: [] };
  },

  async getCodeFile(path: string, start = 1, end = 0, projectId = 'dio-lab'): Promise<CodeFileData> {
    const { mode } = await detectRuntime();
    if (mode !== 'cloud_standalone') {
      return backendReq<CodeFileData>(`/api/code/file?project=${encodeURIComponent(projectId)}&path=${encodeURIComponent(path)}&start=${start}&end=${end}`);
    }
    const b = await ensureStaticBundle();
    let content = '';
    let annotations: any[] = [];
    if (projectId !== 'dio-lab') {
      const st = loadClientState();
      const proj = st.customProjects.find((p) => p.id === projectId);
      content = proj?.files?.[path] || '';
      annotations = (proj?.anchors || []).filter((a) => a.file === path);
    } else {
      content = b.dio_files?.[path] || '';
      (b.chapters as ChapterData[]).forEach((ch) => {
        ch.code_anchors.filter((a) => a.file === path).forEach((a) => {
          annotations.push({ ...a, chapter_id: ch.id, chapter_short: ch.short_title, chapter_title: ch.title, viz_id: ch.viz_id });
        });
      });
    }
    if (!content) throw new Error(`未找到源码文件：${path}`);
    const rawLines = content.split(/\r?\n/);
    const s = Math.max(1, start);
    const e = end <= 0 ? rawLines.length : Math.min(rawLines.length, Math.max(s, end));
    return {
      project_id: projectId, path, language: path.split('.').pop() || 'txt', total_lines: rawLines.length,
      start: s, end: e, mtime: '云端内置真实快照',
      lines: Array.from({ length: e - s + 1 }, (_, i) => ({ num: s + i, text: rawLines[s + i - 1] })),
      annotations,
    };
  },

  async getLabPresets() {
    const { mode } = await detectRuntime();
    if (mode !== 'cloud_standalone') return backendReq<{ db_meta: any; sql_presets: SqlPreset[] }>('/api/lab/presets');
    const b = await ensureStaticBundle();
    return {
      db_meta: { connected: false, catalog_rows: 59, indexes: [{ name: 'ix_catalog_status_type_sort', sql: 'CREATE INDEX ix_catalog_status_type_sort ON catalog_items (status, type, sort_order)' }] },
      sql_presets: b.sql_presets || [],
    };
  },

  async explainSql(payload: { preset_id?: string; sql?: string }): Promise<ExplainSqlResult> {
    const { mode } = await detectRuntime();
    if (mode !== 'cloud_standalone') return backendReq<ExplainSqlResult>('/api/lab/explain-sql', { method: 'POST', body: JSON.stringify(payload) });
    const b = await ensureStaticBundle();
    const preset = (b.sql_presets || []).find((p: any) => p.id === payload.preset_id) || null;
    const sql = preset?.sql || payload.sql || '';
    const isHit = /status\s*=\s*'published'[\s\S]*type\s*=\s*'blog'/i.test(sql) && !/LIKE\s*'%/i.test(sql);
    const isUnique = /key\s*=\s*'[^']+'/i.test(sql);
    const isTemp = /ORDER\s+BY\s+title/i.test(sql);
    const detail = isHit
      ? 'SEARCH catalog_items USING INDEX ix_catalog_status_type_sort (status=? AND type=?)'
      : isUnique
        ? 'SEARCH catalog_items USING INDEX ix_catalog_items_key (key=?)'
        : isTemp
          ? 'SEARCH catalog_items USING INDEX ix_catalog_items_status (status=?) | USE TEMP B-TREE FOR ORDER BY'
          : 'SCAN catalog_items';
    const uses_index = detail.includes('USING INDEX');
    const full_scan = detail.includes('SCAN');
    return {
      sql, preset, plan: [{ id: 1, parent: 0, notused: 0, detail }],
      uses_index, full_scan, uses_temp_sort: isTemp,
      verdict: uses_index && !isTemp ? '命中 B+ 树索引且免临时排序（浏览器仿真；启动本地桥接可跑真库）' : isTemp ? '命中索引但触发临时 B-Tree 排序' : '触发全表顺序扫描 SCAN (O(N))',
      row_count: isHit ? 6 : isUnique ? 1 : 59, elapsed_us: isHit ? 62.5 : 418.0, sample_rows: [],
    };
  },

  async runBenchmark(payload: { exp_id: string; n?: number; query?: string }): Promise<BenchmarkResult> {
    const { mode } = await detectRuntime();
    if (mode !== 'cloud_standalone') return backendReq<BenchmarkResult>('/api/lab/benchmark', { method: 'POST', body: JSON.stringify(payload) });
    // Real client-side JS execution benchmark!
    const exp = payload.exp_id;
    const st = loadClientState();
    st.labRuns += 1;
    saveClientState(st);

    if (exp === 'deque_vs_list') {
      const n = Math.min(25000, payload.n || 15000);
      const arr = Array.from({ length: n }, (_, i) => i);
      const t0 = performance.now();
      while (arr.length) arr.shift();
      const ms1 = Number((performance.now() - t0).toFixed(3));
      const buf = Array.from({ length: n }, (_, i) => i);
      const t1 = performance.now();
      let head = 0;
      while (head < buf.length) head++;
      const ms2 = Number(Math.max(0.05, performance.now() - t1).toFixed(3));
      const sp = Number((ms1 / Math.max(ms2, 0.01)).toFixed(1));
      return { exp_id: exp, title: '浏览器真实 JS 实测：Array.shift() O(N²) vs 双端队列指针 O(N)', dio_ref: 'backend/app/middleware_security.py L148-L172', n, metrics: [{ name: '顺序表头删 shift()', complexity: 'O(N²)', ms: ms1 }, { name: '队列队头指针推进', complexity: 'O(N)', ms: ms2 }], speedup: sp, takeaway: `在你的浏览器 V8 引擎上真实跑完 ${n.toLocaleString()} 次头删，队列比数组头删快了 ${sp}×！` };
    }
    if (exp === 'hash_vs_linear') {
      const n = Math.min(8000, payload.n || 4000);
      const arr = Array.from({ length: n }, (_, i) => `blog:item-${i}`);
      const probes = Array.from({ length: n }, (_, i) => (i % 2 === 0 ? `blog:item-${i}` : `blog:miss-${i}`));
      const t0 = performance.now();
      let c1 = 0;
      for (const p of probes) if (arr.includes(p)) c1++;
      const ms1 = Number((performance.now() - t0).toFixed(3));
      const set = new Set(arr);
      const t1 = performance.now();
      let c2 = 0;
      for (const p of probes) if (set.has(p)) c2++;
      const ms2 = Number(Math.max(0.05, performance.now() - t1).toFixed(3));
      const sp = Number((ms1 / Math.max(ms2, 0.01)).toFixed(1));
      return { exp_id: exp, title: '浏览器真实 JS 实测：Array.includes O(N·M) vs Set 散列表 O(M)', dio_ref: 'backend/app/catalog.py L662-L685', n, verified_hits: c1 === c2, metrics: [{ name: '线性扫描 includes()', complexity: 'O(N·M)', ms: ms1 }, { name: '散列表 Set.has()', complexity: '平均 O(1)', ms: ms2 }], speedup: sp, takeaway: `实测 ${n.toLocaleString()} 次查重，散列表 Set 比数组线性扫快 ${sp}×！` };
    }
    // heap_vs_sort or inverted_vs_scan fallback JS real bench
    const n = Math.min(80000, payload.n || 50000);
    const vals = Array.from({ length: n }, (_, i) => (i * 7919) % 500000);
    const t0 = performance.now();
    [...vals].sort((a, b) => b - a).slice(0, 8);
    const ms1 = Number((performance.now() - t0).toFixed(3));
    const t1 = performance.now();
    const heap: number[] = [];
    for (const v of vals) {
      if (heap.length < 8) { heap.push(v); heap.sort((a, b) => a - b); }
      else if (v > heap[0]) { heap[0] = v; heap.sort((a, b) => a - b); }
    }
    const ms2 = Number(Math.max(0.08, performance.now() - t1).toFixed(3));
    const sp = Number((ms1 / Math.max(ms2, 0.01)).toFixed(1));
    return { exp_id: exp, title: '浏览器真实 JS 实测：全排序取 Top-8 O(N log N) vs 小顶堆守门员 O(N log 8)', dio_ref: 'backend/app/services.py L656-L659', n, metrics: [{ name: '全量 sort() 截前 8', complexity: 'O(N log N)', ms: ms1 }, { name: '大小 K=8 小顶堆守门员', complexity: 'O(N log 8)', ms: ms2 }], speedup: sp, takeaway: `实测 ${n.toLocaleString()} 个遥测数值取前 8 名，小顶堆快 ${sp}× 且仅占 8 格额外内存！` };
  },

  async nextQuestion(params: { chapter?: string; kind?: string; qtype?: string; mode?: string; exclude_id?: string }) {
    const { mode } = await detectRuntime();
    if (mode !== 'cloud_standalone') {
      const sp = new URLSearchParams();
      if (params.chapter) sp.set('chapter', params.chapter);
      if (params.kind) sp.set('kind', params.kind);
      if (params.qtype) sp.set('qtype', params.qtype);
      if (params.mode) sp.set('mode', params.mode);
      if (params.exclude_id) sp.set('exclude_id', params.exclude_id);
      return backendReq<{ question: SafeQuestion | null; remaining: number; message?: string }>(`/api/next-question?${sp.toString()}`);
    }
    const b = await ensureStaticBundle();
    const st = loadClientState();
    const qs = allStaticQuestions(b, st);
    const seen = new Set(st.attempts.map((a) => a.question_id));
    const pool = qs.filter((q) => {
      if (params.mode === 'blind' ? !q.is_blind : q.is_blind) return false;
      if (params.chapter && params.chapter !== 'all' && q.chapter_id !== params.chapter) return false;
      if (params.kind && params.kind !== 'all' && q.kind !== params.kind) return false;
      if (params.qtype && params.qtype !== 'all' && q.type !== params.qtype) return false;
      return true;
    });
    const unseen = pool.filter((q) => !seen.has(q.id) && q.id !== params.exclude_id);
    const chosen = unseen[0] || pool.find((q) => q.id !== params.exclude_id) || pool[0] || null;
    return { question: chosen ? sanitizeQ(chosen, params.mode === 'blind') : null, remaining: unseen.length };
  },

  async getQuestion(qid: string) {
    const { mode } = await detectRuntime();
    if (mode !== 'cloud_standalone') return backendReq<{ question: SafeQuestion }>(`/api/questions/${encodeURIComponent(qid)}`);
    const b = await ensureStaticBundle();
    const st = loadClientState();
    const q = allStaticQuestions(b, st).find((x) => x.id === qid);
    if (!q) throw new Error('题目不存在');
    return { question: sanitizeQ(q, Boolean(q.is_blind)) };
  },

  async submitAnswer(payload: { question_id: string; mode: string; answer_index?: number; answer_text?: string }): Promise<SubmitResult> {
    const { mode } = await detectRuntime();
    if (mode !== 'cloud_standalone') return backendReq<SubmitResult>('/api/submit', { method: 'POST', body: JSON.stringify(payload) });
    const b = await ensureStaticBundle();
    const st = loadClientState();
    const q = allStaticQuestions(b, st).find((x) => x.id === payload.question_id);
    if (!q) throw new Error('题目不存在');
    const aid = Date.now();
    const nowIso = new Date().toISOString();
    if (q.type === 'choice') {
      const ok = payload.answer_index === q.answer_index;
      st.attempts.push({ id: aid, question_id: q.id, chapter_id: q.chapter_id, is_blind: Boolean(q.is_blind), is_correct: ok, day_key: todayStr() });
      if (!ok) {
        const prev = st.wrongs[q.id];
        st.wrongs[q.id] = { question_id: q.id, chapter_id: q.chapter_id, status: 'pending', wrong_count: (prev?.wrong_count || 0) + 1, last_wrong_at: nowIso, resolved_at: null };
      } else if (st.wrongs[q.id]) {
        st.wrongs[q.id].status = 'resolved';
        st.wrongs[q.id].resolved_at = nowIso;
      }
      saveClientState(st);
      return { attempt_id: aid, question_id: q.id, type: 'choice', needs_self_grade: false, is_correct: ok, correct_index: q.answer_index, explanation: q.explanation, concept_bridge: q.concept_bridge, code_bridge: q.code_bridge, code_ref: q.code_ref, viz_id: q.viz_id, textbook_ref: q.textbook_ref };
    }
    st.attempts.push({ id: aid, question_id: q.id, chapter_id: q.chapter_id, is_blind: Boolean(q.is_blind), is_correct: false, day_key: todayStr() });
    saveClientState(st);
    return { attempt_id: aid, question_id: q.id, type: 'short', needs_self_grade: true, reference_answer: q.reference_answer, rubric: q.rubric, explanation: q.explanation, concept_bridge: q.concept_bridge, code_bridge: q.code_bridge, code_ref: q.code_ref, viz_id: q.viz_id, textbook_ref: q.textbook_ref };
  },

  async selfGrade(payload: { attempt_id: number; checked_indices: number[] }) {
    const { mode } = await detectRuntime();
    if (mode !== 'cloud_standalone') return backendReq<{ ok: boolean; is_correct: boolean; score: number; max_score: number }>('/api/self-grade', { method: 'POST', body: JSON.stringify(payload) });
    const b = await ensureStaticBundle();
    const st = loadClientState();
    const att = st.attempts.find((a) => a.id === payload.attempt_id);
    if (!att) throw new Error('作答记录不存在');
    const q = allStaticQuestions(b, st).find((x) => x.id === att.question_id);
    const maxS = q?.rubric?.length || 1;
    const ok = payload.checked_indices.length >= maxS;
    att.is_correct = ok;
    if (!ok) {
      st.wrongs[att.question_id] = { question_id: att.question_id, chapter_id: att.chapter_id, status: 'pending', wrong_count: (st.wrongs[att.question_id]?.wrong_count || 0) + 1, last_wrong_at: new Date().toISOString(), resolved_at: null };
    } else if (st.wrongs[att.question_id]) {
      st.wrongs[att.question_id].status = 'resolved';
    }
    saveClientState(st);
    return { ok: true, is_correct: ok, score: payload.checked_indices.length, max_score: maxS };
  },

  async getWrongQueue(includeResolved = false): Promise<{ items: WrongItem[] }> {
    const { mode } = await detectRuntime();
    if (mode !== 'cloud_standalone') return backendReq<{ items: WrongItem[] }>(`/api/wrong?include_resolved=${includeResolved ? '1' : '0'}`);
    const b = await ensureStaticBundle();
    const st = loadClientState();
    const qMap = Object.fromEntries(allStaticQuestions(b, st).map((q) => [q.id, q]));
    const items = Object.values(st.wrongs)
      .filter((w) => includeResolved || w.status === 'pending')
      .map((w) => {
        const q = qMap[w.question_id];
        return q ? { ...w, chapter_label: q.chapter_label, topic: q.topic, kind: q.kind, type: q.type, prompt: q.prompt, code_ref: q.code_ref, viz_id: q.viz_id } : null;
      })
      .filter(Boolean) as WrongItem[];
    return { items };
  },

  async getExamPaper(kind: 'blind' | 'mixed'): Promise<ExamPaper> {
    const { mode } = await detectRuntime();
    if (mode !== 'cloud_standalone') return backendReq<ExamPaper>(`/api/exam-paper?kind=${kind}`);
    const b = await ensureStaticBundle();
    const qs = kind === 'blind' ? b.questions.filter((q: any) => q.is_blind) : b.chapters.flatMap((c: any) => b.questions.filter((q: any) => !q.is_blind && q.chapter_id === c.id).slice(0, 2));
    return {
      paper_id: `${kind}-${Date.now()}`, kind,
      title: kind === 'blind' ? '408 × 工程诊断 独立盲测闭卷卷（24 题）' : '408 八章综合 × 架构诊断套卷（16 题）',
      duration_min: kind === 'blind' ? 45 : 40,
      note: '闭卷隐藏全部提示，交卷后自动判分并入错题队列。',
      questions: qs.map((q: any) => sanitizeQ(q, true)),
    };
  },

  async submitExam(payload: { kind: string; answers: Record<string, number | string> }) {
    const { mode } = await detectRuntime();
    if (mode !== 'cloud_standalone') return backendReq<any>('/api/exam-submit', { method: 'POST', body: JSON.stringify(payload) });
    const b = await ensureStaticBundle();
    const st = loadClientState();
    const qMap = Object.fromEntries(allStaticQuestions(b, st).map((q) => [q.id, q]));
    let cTotal = 0, cOk = 0;
    const details: any[] = [];
    for (const [qid, val] of Object.entries(payload.answers)) {
      const q = qMap[qid];
      if (!q || q.type !== 'choice') continue;
      cTotal++;
      const ok = val === q.answer_index;
      if (ok) cOk++;
      st.attempts.push({ id: Date.now() + cTotal, question_id: qid, chapter_id: q.chapter_id, is_blind: Boolean(q.is_blind), is_correct: ok, day_key: todayStr() });
      details.push({ question_id: qid, type: 'choice', chapter_label: q.chapter_label, prompt: q.prompt, options: q.options, user_index: val, correct_index: q.answer_index, is_correct: ok, explanation: q.explanation });
    }
    saveClientState(st);
    return { choice_total: cTotal, choice_correct: cOk, choice_acc: cTotal ? Number(((100 * cOk) / cTotal).toFixed(1)) : null, choice_details: details, short_items: [] };
  },

  async getNotes(): Promise<{ notes: Record<string, DistillationNote> }> {
    const { mode } = await detectRuntime();
    if (mode !== 'cloud_standalone') return backendReq<{ notes: Record<string, DistillationNote> }>('/api/notes');
    return { notes: loadClientState().notes };
  },

  async saveNote(chapterId: string, note: Partial<DistillationNote>) {
    const { mode } = await detectRuntime();
    if (mode !== 'cloud_standalone') return backendReq<DistillationNote & { ok: boolean }>(`/api/notes/${encodeURIComponent(chapterId)}`, { method: 'POST', body: JSON.stringify(note) });
    const st = loadClientState();
    const saved: DistillationNote = {
      chapter_id: chapterId,
      one_liner: note.one_liner || '', logic_vs_storage: note.logic_vs_storage || '',
      core_ops_complexity: note.core_ops_complexity || '', pitfalls: note.pitfalls || '',
      dio_mapping: note.dio_mapping || '', next_question: note.next_question || '',
      user_raw_scratch: note.user_raw_scratch || '', updated_at: new Date().toISOString(),
    };
    st.notes[chapterId] = saved;
    saveClientState(st);
    return { ok: true, ...saved };
  },

  async toggleRoadmap(item_id: string, done: boolean) {
    const { mode } = await detectRuntime();
    if (mode !== 'cloud_standalone') return backendReq<{ ok: boolean; item_id: string; done: boolean }>('/api/roadmap/toggle', { method: 'POST', body: JSON.stringify({ item_id, done }) });
    const st = loadClientState();
    st.roadmap[item_id] = done;
    saveClientState(st);
    return { ok: true, item_id, done };
  },

  // ── v4.0 FSRS-4.5 Spaced Repetition ──
  async getFsrsDue(chapter = 'all'): Promise<FsrsDueResponse> {
    const { mode } = await detectRuntime();
    if (mode !== 'cloud_standalone') {
      const raw = await backendReq<any>(`/api/fsrs/due?chapter=${encodeURIComponent(chapter)}`);
      const rawPrev = raw.interval_preview || {};
      const normPreview: Record<string, string> = {};
      for (const [k, v] of Object.entries(rawPrev)) {
        normPreview[k] = typeof v === 'string' ? v : (v as any)?.label || String(v);
      }
      const c = raw.card || {};
      const q = raw.question || null;
      return {
        due_count: Number(raw.due_now ?? raw.due_count ?? 0),
        new_count: q && Number(c.reps || 0) === 0 ? 1 : Number(raw.new_count ?? 0),
        total_cards: Number(raw.scheduled_total ?? raw.total_cards ?? 0),
        items: q
          ? [
              {
                question_id: q.id,
                chapter_id: q.chapter_id,
                due_at: c.due_at || new Date().toISOString(),
                state: typeof c.state === 'number' ? c.state : c.state === 'new' ? 0 : 2,
                stability: Number(c.stability || 0),
                difficulty: Number(c.difficulty || 5),
                reps: Number(c.reps || 0),
                lapses: Number(c.lapses || 0),
                retrievability: Number(c.retrievability ?? 0.9),
                preview: normPreview,
                question: q,
              },
            ]
          : [],
      };
    }
    const b = await ensureStaticBundle();
    const st = loadClientState();
    const cards = st.fsrsCards || {};
    const nowMs = Date.now();
    const pool = allStaticQuestions(b, st).filter((q) => !q.is_blind && (chapter === 'all' || q.chapter_id === chapter));
    const dueItems: FsrsDueResponse['items'] = [];
    const newItems: FsrsDueResponse['items'] = [];
    for (const q of pool) {
      const c = cards[q.id];
      if (c) {
        if (new Date(c.due_at).getTime() <= nowMs) {
          dueItems.push({
            question_id: q.id,
            chapter_id: q.chapter_id,
            due_at: c.due_at,
            state: c.state,
            stability: c.stability,
            difficulty: c.difficulty,
            reps: c.reps,
            lapses: c.lapses,
            retrievability: 0.72,
            preview: previewLocalFsrs(c),
            question: sanitizeQ(q, false),
          });
        }
      } else {
        newItems.push({
          question_id: q.id,
          chapter_id: q.chapter_id,
          due_at: new Date().toISOString(),
          state: 0,
          stability: 0,
          difficulty: 5.0,
          reps: 0,
          lapses: 0,
          retrievability: 1.0,
          preview: previewLocalFsrs(null),
          question: sanitizeQ(q, false),
        });
      }
    }
    return {
      due_count: dueItems.length,
      new_count: newItems.length,
      total_cards: Object.keys(cards).length,
      items: [...dueItems.slice(0, 20), ...newItems.slice(0, 12)],
    };
  },

  async reviewFsrs(question_id: string, rating: 1 | 2 | 3 | 4): Promise<FsrsReviewResult> {
    const { mode } = await detectRuntime();
    if (mode !== 'cloud_standalone') {
      const raw = await backendReq<any>('/api/fsrs/review', { method: 'POST', body: JSON.stringify({ question_id, rating }) });
      const c = raw.card || raw;
      const days = Number(c.scheduled_days ?? raw.interval_days ?? 1);
      return {
        ok: true,
        question_id,
        rating,
        state: typeof c.state === 'number' ? c.state : 2,
        stability: Number(c.stability ?? 1),
        difficulty: Number(c.difficulty ?? 5),
        reps: Number(c.reps ?? 1),
        lapses: Number(c.lapses ?? 0),
        interval_days: days,
        interval_label: raw.interval_label || formatFsrsInterval(days),
        due_at: c.due_at || new Date().toISOString(),
        preview: raw.interval_preview || {},
      };
    }
    const b = await ensureStaticBundle();
    const st = loadClientState();
    const q = allStaticQuestions(b, st).find((x) => x.id === question_id);
    const cards = (st.fsrsCards ||= {});
    const prev = cards[question_id] || null;
    const nxt = computeLocalFsrsNext(prev, rating);
    const updated: ClientFsrsCard = {
      question_id,
      chapter_id: q?.chapter_id || prev?.chapter_id || 'ch1',
      state: nxt.state,
      stability: nxt.stability,
      difficulty: nxt.difficulty,
      reps: nxt.reps,
      lapses: nxt.lapses,
      due_at: nxt.due_at,
      last_review_at: new Date().toISOString(),
    };
    cards[question_id] = updated;
    saveClientState(st);
    return {
      ok: true,
      question_id,
      rating,
      state: nxt.state,
      stability: nxt.stability,
      difficulty: nxt.difficulty,
      reps: nxt.reps,
      lapses: nxt.lapses,
      interval_days: nxt.interval_days,
      interval_label: formatFsrsInterval(nxt.interval_days),
      due_at: nxt.due_at,
      preview: previewLocalFsrs(updated),
    };
  },

  // ── v4.0 408 Coding OJ Sandbox & GPT-5 15-pt Grader ──
  async listOjProblems(): Promise<{ problems: OjProblem[]; recent_submissions: any[] }> {
    const { mode } = await detectRuntime();
    if (mode !== 'cloud_standalone') {
      return backendReq<{ problems: OjProblem[]; recent_submissions: any[] }>('/api/oj/problems');
    }
    const b = await ensureStaticBundle();
    return { problems: b.oj_problems || [], recent_submissions: [] };
  },

  async runOj(problem_id: string, code: string): Promise<OjRunResult> {
    const { mode } = await detectRuntime();
    if (mode !== 'cloud_standalone') {
      return backendReq<OjRunResult>('/api/oj/run', { method: 'POST', body: JSON.stringify({ problem_id, code }) });
    }
    throw new Error('408 算法大题 Python 沙箱评测需要本机引擎：双击桌面的 Code408 Studio 桌面软件或 start_study_lab.bat 即可自动接通真沙箱评测！');
  },

  async gradeOjWithAi(payload: {
    problem_id: string;
    code: string;
    run_result?: OjRunResult | null;
    provider: AiProvider;
    model: string;
    api_key?: string;
    base_url?: string;
  }): Promise<{ ok: boolean; reply: string; provider: string; model: string }> {
    const { mode } = await detectRuntime();
    if (mode !== 'cloud_standalone') {
      return backendReq<{ ok: boolean; reply: string; provider: string; model: string }>('/api/oj/grade', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
    }
    throw new Error('AI 15 分采分点判卷需连接本机 GPT-5 桥接服务（或复制代码到右侧 Ask GPT-5 抽屉直接判卷）。');
  },

  // ── v4.0 Persistent Multi-Session AI Chat History ──
  async listAiSessions(projectId = ''): Promise<{ sessions: AiSessionSummary[] }> {
    const { mode } = await detectRuntime();
    if (mode !== 'cloud_standalone') {
      return backendReq<{ sessions: AiSessionSummary[] }>(`/api/ai/sessions?project=${encodeURIComponent(projectId)}`);
    }
    const st = loadClientState();
    const list = Object.values(st.aiSessions || {})
      .filter((s) => !projectId || s.project_id === projectId)
      .sort((a, b) => (b.updated_at || '').localeCompare(a.updated_at || ''))
      .map(({ messages: _m, ...rest }) => rest);
    return { sessions: list };
  },

  async getAiSession(sessionId: string): Promise<AiSessionDetail> {
    const { mode } = await detectRuntime();
    if (mode !== 'cloud_standalone') {
      return backendReq<AiSessionDetail>(`/api/ai/sessions/${encodeURIComponent(sessionId)}`);
    }
    const st = loadClientState();
    const s = st.aiSessions?.[sessionId];
    if (!s) throw new Error('会话不存在');
    const { messages, ...summary } = s;
    return { session: summary, messages: messages || [] };
  },

  async upsertAiSession(payload: {
    id?: string;
    title: string;
    project_id: string;
    chapter_id: string;
    provider?: string;
    model?: string;
    messages?: AiSessionMessage[];
  }): Promise<{ ok: boolean; session_id: string }> {
    const { mode } = await detectRuntime();
    if (mode !== 'cloud_standalone') {
      return backendReq<{ ok: boolean; session_id: string }>('/api/ai/sessions', { method: 'POST', body: JSON.stringify(payload) });
    }
    const st = loadClientState();
    const map = (st.aiSessions ||= {});
    const sid = payload.id || `sess-${Date.now().toString(36)}`;
    const nowIso = new Date().toISOString();
    const prev = map[sid];
    const msgs = payload.messages ?? prev?.messages ?? [];
    map[sid] = {
      id: sid,
      title: payload.title || prev?.title || '新对话',
      project_id: payload.project_id || 'dio-lab',
      chapter_id: payload.chapter_id || 'ch1',
      provider: payload.provider || prev?.provider || '',
      model: payload.model || prev?.model || '',
      message_count: msgs.length,
      created_at: prev?.created_at || nowIso,
      updated_at: nowIso,
      messages: msgs,
    };
    saveClientState(st);
    return { ok: true, session_id: sid };
  },

  async deleteAiSession(sessionId: string): Promise<{ ok: boolean }> {
    const { mode } = await detectRuntime();
    if (mode !== 'cloud_standalone') {
      return backendReq<{ ok: boolean }>(`/api/ai/sessions/${encodeURIComponent(sessionId)}`, { method: 'DELETE' });
    }
    const st = loadClientState();
    if (st.aiSessions) delete st.aiSessions[sessionId];
    saveClientState(st);
    return { ok: true };
  },

  // ── v4.0 Git Diff Incremental Complexity Auditor ──
  async analyzeGitDiff(path: string, ref = 'HEAD~1'): Promise<GitDiffResult> {
    const { mode } = await detectRuntime();
    if (mode !== 'cloud_standalone') {
      return backendReq<GitDiffResult>('/api/projects/git-diff', { method: 'POST', body: JSON.stringify({ path, ref }) });
    }
    throw new Error('本地 Git 增量复杂度体检需要运行本机服务或 Code408 Studio 桌面软件。');
  },

  // ── v4.0 Full JSON Backup Export / Import (Cross-Mode) ──
  async exportFullBackup(): Promise<any> {
    const { mode } = await detectRuntime();
    if (mode !== 'cloud_standalone') {
      return backendReq<any>('/api/backup/export');
    }
    const st = loadClientState();
    return {
      format: 'code408-studio-backup',
      version: '4.0.0',
      exported_at: new Date().toISOString(),
      source: 'cloud_standalone',
      data: {
        notes: Object.values(st.notes || {}),
        roadmap: Object.entries(st.roadmap || {}).map(([item_id, done]) => ({ item_id, done: done ? 1 : 0 })),
        wrongs: Object.values(st.wrongs || {}),
        fsrs_cards: Object.values(st.fsrsCards || {}),
        ai_sessions: Object.values(st.aiSessions || {}).map(({ messages: _m, ...s }) => s),
        ai_messages: Object.values(st.aiSessions || {}).flatMap((s) => (s.messages || []).map((m) => ({ ...m, session_id: s.id }))),
        custom_questions: st.customQuestions || [],
      },
    };
  },

  async importFullBackup(backup: any): Promise<{ ok: boolean; imported: Record<string, number> }> {
    const { mode } = await detectRuntime();
    if (mode !== 'cloud_standalone') {
      return backendReq<{ ok: boolean; imported: Record<string, number> }>('/api/backup/import', {
        method: 'POST',
        body: JSON.stringify(backup),
      });
    }
    const data = backup?.data || backup || {};
    const st = loadClientState();
    const counts: Record<string, number> = { notes: 0, roadmap: 0, wrongs: 0, fsrs_cards: 0, ai_sessions: 0 };
    for (const n of data.notes || []) {
      if (n?.chapter_id) {
        st.notes[n.chapter_id] = { ...st.notes[n.chapter_id], ...n };
        counts.notes++;
      }
    }
    for (const r of data.roadmap || []) {
      if (r?.item_id) {
        st.roadmap[r.item_id] = Boolean(r.done);
        counts.roadmap++;
      }
    }
    for (const w of data.wrongs || []) {
      if (w?.question_id) {
        st.wrongs[w.question_id] = w;
        counts.wrongs++;
      }
    }
    const fMap = (st.fsrsCards ||= {});
    for (const c of data.fsrs_cards || []) {
      if (c?.question_id) {
        fMap[c.question_id] = c;
        counts.fsrs_cards++;
      }
    }
    const sMap = (st.aiSessions ||= {});
    for (const s of data.ai_sessions || []) {
      if (s?.id) {
        const msgs = (data.ai_messages || []).filter((m: any) => m.session_id === s.id);
        sMap[s.id] = { ...s, messages: msgs };
        counts.ai_sessions++;
      }
    }
    saveClientState(st);
    return { ok: true, imported: counts };
  },

  async getHealthInfo(): Promise<{ ok: boolean; version?: string; ast_engine?: { tree_sitter_enabled: boolean; languages: string[]; label: string } }> {
    const { mode } = await detectRuntime();
    if (mode !== 'cloud_standalone') {
      return backendReq<any>('/api/health');
    }
    return { ok: true, version: '4.0.0', ast_engine: { tree_sitter_enabled: false, languages: [], label: '浏览器轻量静态分析（启动桌面版解锁 Tree-sitter 14 后缀真 AST）' } };
  },

  async checkGithubUpdate(): Promise<UpdateCheckResult> {
    const { mode } = await detectRuntime();
    if (mode !== 'cloud_standalone') {
      return backendReq<UpdateCheckResult>('/api/desktop/check-update');
    }
    try {
      const r = await fetch('https://api.github.com/repos/Galaxy-hub567/code408-studio/releases/latest');
      if (!r.ok) return { current_version: '4.0.0', has_update: false, latest_version: '4.0.0', release_url: 'https://github.com/Galaxy-hub567/code408-studio/releases' };
      const j = await r.json();
      const latest = String(j.tag_name || '4.0.0').replace(/^v/, '');
      return {
        current_version: '4.0.0',
        latest_version: latest,
        has_update: latest !== '4.0.0',
        release_url: j.html_url || 'https://github.com/Galaxy-hub567/code408-studio/releases',
        notes: j.body || '',
      };
    } catch {
      return { current_version: '4.0.0', has_update: false, latest_version: '4.0.0', release_url: 'https://github.com/Galaxy-hub567/code408-studio/releases' };
    }
  },
};
