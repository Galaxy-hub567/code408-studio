import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  BookOpenCheck,
  Bot,
  Code2,
  Download,
  FlaskConical,
  FolderGit2,
  GitBranch,
  Keyboard,
  LayoutDashboard,
  Menu,
  Moon,
  NotebookPen,
  RefreshCw,
  Search,
  Sparkles,
  SplitSquareHorizontal,
  Sun,
  Upload,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { api } from './api';
import { AiCopilotPane, type ExternalAiPrompt } from './components/AiCopilotPane';
import { CommandPalette } from './components/CommandPalette';
import { useToast } from './components/Toast';
import type {
  ChapterData,
  CodeRef,
  CodeTreeItem,
  DistillationNote,
  EvolutionData,
  FileAnnotation,
  GlossaryTerm,
  OverviewData,
  ProjectItem,
  RuntimeMode,
} from './types';
import { ambientAudio, type AmbientSoundKind } from './utils/ambientAudio';
import { CodeAtlasView } from './views/CodeAtlasView';
import { CrossWorkbenchView } from './views/CrossWorkbenchView';
import { DashboardView } from './views/DashboardView';
import { EvolutionView } from './views/EvolutionView';
import { LiveLabView } from './views/LiveLabView';
import { NotebookGlossaryView } from './views/NotebookGlossaryView';
import { PracticeView } from './views/PracticeView';
import { ProjectsHubView } from './views/ProjectsHubView';

type MainTab = 'dashboard' | 'workbench' | 'code' | 'projects' | 'lab' | 'evolution' | 'practice' | 'notebook';

const PRIMARY_TABS: Array<{ id: MainTab; label: string }> = [
  { id: 'workbench', label: '交叉精学' },
  { id: 'dashboard', label: '总览与计划' },
  { id: 'code', label: '源码图谱' },
  { id: 'lab', label: '实验台' },
  { id: 'practice', label: '刷题盲测' },
  { id: 'projects', label: '项目导入' },
];

export default function App() {
  const [tab, setTab] = useState<MainTab>('workbench');
  // Google AI Studio discipline: ZERO permanent sidebar tax!
  // Both left menu and right AI Copilot open cleanly as floating slide-over drawers on demand.
  const [navDrawerOpen, setNavDrawerOpen] = useState(false);
  const [aiOpen, setAiOpen] = useState(false);
  const [dark, setDark] = useState<boolean>(() => {
    try {
      return localStorage.getItem('dio408.dim') === '1';
    } catch {
      return false;
    }
  });
  const [sound, setSound] = useState<AmbientSoundKind>('off');
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const [checkingUpdate, setCheckingUpdate] = useState(false);

  // Runtime & Data
  const [runtimeMode, setRuntimeMode] = useState<RuntimeMode>('cloud_standalone');
  const [overview, setOverview] = useState<OverviewData | null>(null);
  const [chapters, setChapters] = useState<ChapterData[]>([]);
  const [evolution, setEvolution] = useState<EvolutionData | null>(null);
  const [glossary, setGlossary] = useState<GlossaryTerm[]>([]);
  const [notesMap, setNotesMap] = useState<Record<string, DistillationNote>>({});
  const [projects, setProjects] = useState<ProjectItem[]>([]);
  const [activeProjectId, setActiveProjectId] = useState('dio-lab');
  const [codeFiles, setCodeFiles] = useState<CodeTreeItem[]>([]);
  const [bootError, setBootError] = useState<string | null>(null);

  // Cross-view state
  const [activeChapterId, setActiveChapterId] = useState('ch7');
  const [workbenchRightTab, setWorkbenchRightTab] = useState<'code' | 'viz' | 'quiz'>('code');
  const [codeTarget, setCodeTarget] = useState<CodeRef | null>(null);
  const [labAction, setLabAction] = useState<{ kind: 'explain_sql' | 'benchmark'; preset_id?: string; exp_id?: string } | null>(null);
  const [practiceInitMode, setPracticeInitMode] = useState<'practice' | 'fsrs' | 'oj' | 'dio_code' | 'wrong' | 'exam'>('practice');
  const [notebookInitTab, setNotebookInitTab] = useState<'notes' | 'glossary' | 'cheatsheet'>('notes');
  const [glossarySearch, setGlossarySearch] = useState('');
  const [externalAiAsk, setExternalAiAsk] = useState<ExternalAiPrompt | null>(null);

  const toast = useToast();

  const refreshOverview = useCallback(async () => {
    try {
      setOverview(await api.getOverview());
    } catch {}
  }, []);

  const refreshProjects = useCallback(
    async (selectId?: string) => {
      try {
        const res = await api.listProjects();
        setProjects(res.projects);
        if (selectId) setActiveProjectId(selectId);
        refreshOverview();
      } catch {}
    },
    [refreshOverview]
  );

  useEffect(() => {
    (async () => {
      try {
        const rt = await api.detectRuntime(true);
        setRuntimeMode(rt.mode);
        const [ov, ch, ev, gl, nt, pr, ct] = await Promise.all([
          api.getOverview(),
          api.getChapters(),
          api.getEvolution(),
          api.getGlossary(),
          api.getNotes(),
          api.listProjects(),
          api.getCodeTree('dio-lab'),
        ]);
        setOverview(ov);
        setChapters(ch.chapters);
        setEvolution(ev);
        setGlossary(gl.terms);
        setNotesMap(nt.notes);
        setProjects(pr.projects);
        setCodeFiles([...ct.curated, ...ct.extra]);
      } catch (e) {
        setBootError(e instanceof Error ? e.message : '初始化学习工坊失败');
      }
    })();
  }, []);

  useEffect(() => {
    api
      .getCodeTree(activeProjectId)
      .then((ct) => setCodeFiles([...ct.curated, ...ct.extra]))
      .catch(() => {});
  }, [activeProjectId]);

  useEffect(() => {
    document.documentElement.classList.toggle('dim', dark);
    try {
      localStorage.setItem('dio408.dim', dark ? '1' : '0');
    } catch {}
  }, [dark]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setPaletteOpen((v) => !v);
      } else if (e.altKey && e.key.toLowerCase() === 'a') {
        e.preventDefault();
        setAiOpen((v) => !v);
      } else if (e.key === '?' && !(e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement || e.target instanceof HTMLSelectElement)) {
        e.preventDefault();
        setShortcutsOpen((v) => !v);
      } else if (e.key === 'Escape') {
        setNavDrawerOpen(false);
        setShortcutsOpen(false);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const handleExportBackup = async () => {
    try {
      const data = await api.exportFullBackup();
      const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `Code408-Studio-Backup-${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      URL.revokeObjectURL(url);
      toast.push('已导出全量学习备份（含 FSRS、错题、笔记、AI 会话与路线图）！', 'ok');
    } catch (e: any) {
      toast.push(e?.message || '导出备份失败', 'err');
    }
  };

  const handleImportBackup = async (file: File | null) => {
    if (!file) return;
    try {
      const parsed = JSON.parse(await file.text());
      const res = await api.importFullBackup(parsed);
      const summary = Object.entries(res.imported || {})
        .filter(([, v]) => v > 0)
        .map(([k, v]) => `${k}:${v}`)
        .join(' · ');
      toast.push(`备份合并恢复成功！${summary || '数据已同步'}`, 'ok');
      const [ov, nt] = await Promise.all([api.getOverview(), api.getNotes()]);
      setOverview(ov);
      setNotesMap(nt.notes);
    } catch (e: any) {
      toast.push(e?.message || '备份文件格式不正确', 'err');
    }
  };

  const handleCheckUpdate = async () => {
    setCheckingUpdate(true);
    try {
      const u = await api.checkGithubUpdate();
      if (u.has_update) {
        toast.push(`发现新版本 v${u.latest_version}（当前 v${u.current_version}），点击前往 Releases 下载`, 'info');
        if (u.release_url) window.open(u.release_url, '_blank', 'noopener');
      } else {
        toast.push(`当前已是最新版本 Code408 Studio v${u.current_version}`, 'ok');
      }
    } catch {
      toast.push('检查更新暂时不可用，请检查网络连接', 'info');
    } finally {
      setCheckingUpdate(false);
    }
  };

  const activeProject = useMemo(
    () => projects.find((p) => p.id === activeProjectId) || projects[0] || null,
    [projects, activeProjectId]
  );

  const activeChapter = useMemo(
    () => chapters.find((c) => c.id === activeChapterId) || chapters[0] || null,
    [chapters, activeChapterId]
  );

  const aiPageContext = useMemo(() => {
    const parts: string[] = [];
    if (activeProject) {
      parts.push(
        `当前工程项目：${activeProject.name}（${activeProject.file_count} 文件，${activeProject.total_lines} 行，各章 408 锚点数：${JSON.stringify(activeProject.chapter_counts)}）`
      );
    }
    if (activeChapter) {
      parts.push(
        `当前 408 章节：${activeChapter.short_title} ${activeChapter.title}（2027王道 ${activeChapter.wangdao_pages} / 严蔚敏 ${activeChapter.yan_pages}）`
      );
      parts.push(`核心落点：${activeChapter.dio_highlight}`);
      const anchors =
        activeProject && !activeProject.builtin && (activeProject.anchors || []).some((a) => a.chapter_id === activeChapter.id)
          ? (activeProject.anchors || []).filter((a) => a.chapter_id === activeChapter.id).slice(0, 5)
          : activeChapter.code_anchors;
      if (anchors.length) {
        parts.push(
          '相关真实源码锚点：\n' +
            anchors
              .map((a) => `- ${a.file} L${a.start_line}-L${a.end_line} (${a.symbol}): ${a.summary} | 复杂度: ${a.complexity}`)
              .join('\n')
        );
      }
    }
    return parts.join('\n');
  }, [activeProject, activeChapter]);

  const askAi = useCallback((label: string, prompt: string) => {
    setNavDrawerOpen(false);
    setAiOpen(true);
    setExternalAiAsk({ id: Date.now(), label, prompt });
  }, []);

  const askAiAboutCode = useCallback(
    (filePath: string, linesText: string, ann?: FileAnnotation | null) => {
      askAi(
        `GPT-5 剖析：${filePath.split('/').pop()}`,
        `请深度剖析当前项目【${activeProject?.name || 'D.I.O Lab'}】的真实源码文件 \`${filePath}\`${ann ? `（408 锚点：${ann.chapter_short} ${ann.symbol}）` : ''}：\n1. 用 Mermaid 流程图画出核心数据流动；\n2. 指出实际运行的数据结构（严格区分真底层同源 vs 工程类比）与时间/空间复杂度；\n3. 指出当数据规模扩大 100 倍时会先在哪里卡住，应该如何修补。\n\n\`\`\`\n${linesText.slice(0, 4500)}\n\`\`\``
      );
    },
    [activeProject, askAi]
  );

  const openChapter = (cid: string, rightTab: 'code' | 'viz' | 'quiz' = 'code') => {
    setActiveChapterId(cid);
    setWorkbenchRightTab(rightTab);
    setTab('workbench');
    setNavDrawerOpen(false);
  };

  const openCodeRef = (ref: CodeRef, pid?: string) => {
    if (pid) setActiveProjectId(pid);
    setCodeTarget(ref);
    setTab('code');
    setNavDrawerOpen(false);
  };

  const cycleSound = () => {
    const order: AmbientSoundKind[] = ['off', 'brown', 'rain'];
    const next = order[(order.indexOf(sound) + 1) % order.length];
    setSound(next);
    ambientAudio.play(next);
    toast.push(next === 'off' ? '已关闭专注音' : next === 'brown' ? '已开启棕噪音' : '已开启雨声', 'info');
  };

  const drawerNavGroups: Array<{ heading: string; items: Array<{ id: MainTab; label: string; icon: React.ReactNode; badge?: number }> }> = [
    {
      heading: '学习工作台',
      items: [
        { id: 'workbench', label: '交叉精学工作台', icon: <SplitSquareHorizontal className="w-4 h-4" /> },
        { id: 'dashboard', label: '总览与 12 周计划', icon: <LayoutDashboard className="w-4 h-4" /> },
        { id: 'code', label: '项目源码图谱', icon: <Code2 className="w-4 h-4" /> },
        { id: 'lab', label: '实时实验台', icon: <FlaskConical className="w-4 h-4" /> },
      ],
    },
    {
      heading: '巩固与演进',
      items: [
        { id: 'practice', label: '刷题与独立盲测', icon: <BookOpenCheck className="w-4 h-4" />, badge: overview?.summary.pending_wrong || 0 },
        { id: 'evolution', label: '架构演进预测', icon: <GitBranch className="w-4 h-4" /> },
        { id: 'notebook', label: '蒸馏笔记与术语速查', icon: <NotebookPen className="w-4 h-4" /> },
      ],
    },
    {
      heading: '任意项目扩展',
      items: [{ id: 'projects', label: '导入并剖析任意项目', icon: <FolderGit2 className="w-4 h-4" />, badge: projects.length }],
    },
  ];

  const isLocalBridge = runtimeMode !== 'cloud_standalone';

  return (
    <div className="min-h-screen w-full flex flex-col bg-[var(--canvas)] text-[var(--text)]">
      {/* SINGLE-ROW CLEAN GOOGLE AI STUDIO TOP BAR (56px, zero clutter) */}
      <header className="sticky top-0 z-30 h-14 px-4 lg:px-6 border-b border-[var(--divider)] bg-[var(--canvas)]/92 backdrop-blur-md flex items-center justify-between gap-3">
        {/* Left: Floating Menu Trigger + Brand + Subtle Project Pill */}
        <div className="flex items-center gap-2.5 min-w-0">
          <button
            type="button"
            onClick={() => setNavDrawerOpen(true)}
            title="打开全部导航与设置"
            className="w-9 h-9 rounded-full bg-[var(--surface-sunken)] hover:bg-[var(--surface-hover)] flex items-center justify-center text-[var(--text)] transition-colors shrink-0 cursor-pointer"
          >
            <Menu className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={() => setTab('dashboard')}
            className="flex items-center gap-2 shrink-0 cursor-pointer"
          >
            <span className="w-7 h-7 rounded-lg bg-[var(--action)] text-[var(--on-action)] mono font-bold text-[11px] flex items-center justify-center shrink-0">
              408
            </span>
            <span className="font-semibold text-[15px] tracking-tight whitespace-nowrap hidden sm:inline">Code408 Studio</span>
          </button>

          <span className="text-[var(--control-border)] hidden xl:inline">/</span>

          <select
            aria-label="当前分析工程"
            value={activeProjectId}
            onChange={(e) => {
              if (e.target.value === '__add__') {
                setTab('projects');
                return;
              }
              setActiveProjectId(e.target.value);
            }}
            className="hidden xl:block min-w-[140px] max-w-[190px] whitespace-nowrap px-3 py-1.5 rounded-full border border-[var(--divider)] bg-[var(--surface)] text-xs font-medium text-[var(--text-secondary)] hover:border-[var(--control-border)] cursor-pointer truncate focus:outline-none shrink-0"
          >
            {projects.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
            <option value="__add__">+ 导入任意新项目…</option>
          </select>
        </div>

        {/* Center: Clean Single-Row Primary Segmented Navigation */}
        <nav className="hidden lg:flex items-center studio-segmented">
          {PRIMARY_TABS.map((item) => {
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className={`studio-segmented-btn ${active ? 'active' : ''}`}
              >
                {item.label}
              </button>
            );
          })}
        </nav>

        {/* Right: Minimal Utility Icons + Prominent Ask GPT-5 Drawer Trigger */}
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => setPaletteOpen(true)}
            title="全局搜索 408 / 源码 / 术语 (Ctrl+K)"
            className="w-9 h-9 rounded-full hover:bg-[var(--surface-sunken)] flex items-center justify-center text-[var(--text-secondary)] cursor-pointer"
          >
            <Search className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={() => setShortcutsOpen(true)}
            title="键盘快捷键速查 (?)"
            className="w-9 h-9 rounded-full hover:bg-[var(--surface-sunken)] hidden sm:flex items-center justify-center text-[var(--text-secondary)] cursor-pointer"
          >
            <Keyboard className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={() => setDark((d) => !d)}
            title={dark ? '切换暖纸浅色模式' : '切换 Google AI Studio 深色模式'}
            className="w-9 h-9 rounded-full hover:bg-[var(--surface-sunken)] flex items-center justify-center text-[var(--text-secondary)] cursor-pointer"
          >
            {dark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
          </button>

          <button
            type="button"
            onClick={() => setAiOpen((v) => !v)}
            title="打开右侧 GPT-5 / 多模型 AI 导师抽屉 (Alt+A)"
            className={`ml-1 px-3.5 py-1.5 rounded-full text-xs font-medium inline-flex items-center gap-2 transition-colors cursor-pointer ${
              aiOpen
                ? 'bg-[var(--action)] text-[var(--on-action)]'
                : 'bg-[var(--surface)] border border-[var(--control-border)] hover:bg-[var(--surface-sunken)] text-[var(--text)]'
            }`}
          >
            <span className={`w-2 h-2 rounded-full ${isLocalBridge ? 'bg-[var(--success)]' : 'bg-[var(--action)]'}`} />
            <Sparkles className="w-3.5 h-3.5" />
            <span>Ask GPT-5</span>
          </button>
        </div>
      </header>

      {/* FULL-WIDTH SPACIOUS MAIN CANVAS (100% viewport width, zero sidebar squeeze!) */}
      <main className="flex-1 w-full min-w-0">
        {bootError ? (
          <div className="max-w-lg mx-auto mt-20 studio-panel p-8 text-center space-y-2 text-[var(--error)]">
            <div className="font-semibold text-base">{bootError}</div>
          </div>
        ) : !overview ? (
          <div className="h-[60vh] flex items-center justify-center text-sm text-[var(--text-muted)]">
            正在加载 Code408 Studio 双教材知识库与工程分析器…
          </div>
        ) : (
          <>
            {tab === 'dashboard' && (
              <DashboardView
                overview={overview}
                chapters={chapters}
                activeProject={activeProject}
                runtimeMode={runtimeMode}
                onOpenChapter={openChapter}
                onOpenProjects={() => setTab('projects')}
                onOpenLab={() => setTab('lab')}
                onOpenPractice={(m) => {
                  setPracticeInitMode((m as any) || 'practice');
                  setTab('practice');
                }}
                onAskAi={askAi}
                onToggleRoadmap={async (id, done) => {
                  await api.toggleRoadmap(id, done);
                  refreshOverview();
                }}
              />
            )}

            {tab === 'workbench' && (
              <CrossWorkbenchView
                chapters={chapters}
                activeChapterId={activeChapterId}
                onSelectChapter={setActiveChapterId}
                activeProject={activeProject}
                initialRightTab={workbenchRightTab}
                glossary={glossary}
                notesMap={notesMap}
                onSaveNote={async (cid, note) => {
                  const saved = await api.saveNote(cid, note);
                  setNotesMap((prev) => ({ ...prev, [cid]: saved }));
                  refreshOverview();
                }}
                onRefreshOverview={refreshOverview}
                onJumpFullCode={(ref) => openCodeRef(ref)}
                onOpenLab={() => setTab('lab')}
                onAskAi={askAi}
                onAskAiAboutCode={askAiAboutCode}
                onToast={toast.push}
              />
            )}

            {tab === 'code' && (
              <div className="max-w-[1380px] mx-auto px-5 lg:px-10 py-8">
                <CodeAtlasView
                  projectId={activeProjectId}
                  projectName={activeProject?.name || 'D.I.O Lab v1.2.3'}
                  initialRef={codeTarget}
                  onJumpChapter={(cid) => openChapter(cid, 'code')}
                  onOpenViz={(vizId) => {
                    const hit = chapters.find((c) => c.viz_id === vizId);
                    openChapter(hit?.id || activeChapterId, 'viz');
                  }}
                  onAskAiAboutCode={askAiAboutCode}
                />
              </div>
            )}

            {tab === 'projects' && (
              <ProjectsHubView
                projects={projects}
                activeProjectId={activeProjectId}
                runtimeMode={runtimeMode}
                onSelectProject={(pid) => {
                  setActiveProjectId(pid);
                  toast.push('已切换当前分析工程，所有工作台与 AI 上下文已同步！', 'ok');
                }}
                onProjectsChanged={refreshProjects}
                onJumpCode={(pid, ref) => openCodeRef(ref, pid)}
                onAskAi={askAi}
                onToast={toast.push}
              />
            )}

            {tab === 'lab' && (
              <div className="max-w-[1180px] mx-auto px-5 lg:px-10 py-8">
                <LiveLabView
                  initialAction={labAction}
                  onRefreshOverview={refreshOverview}
                  onToast={toast.push}
                />
              </div>
            )}

            {tab === 'evolution' && evolution && (
              <div className="max-w-[1160px] mx-auto px-5 lg:px-10 py-8">
                <EvolutionView
                  evolution={evolution}
                  onJumpCode={(ref) => openCodeRef(ref, 'dio-lab')}
                  onJumpChapter={(cid) => openChapter(cid, 'code')}
                  onRunLabAction={(action) => {
                    if (action.kind === 'viz') {
                      const hit = chapters.find((c) => c.viz_id === action.viz_id);
                      openChapter(hit?.id || 'ch7', 'viz');
                      return;
                    }
                    setLabAction({ kind: action.kind, preset_id: action.preset_id, exp_id: action.exp_id });
                    setTab('lab');
                  }}
                />
              </div>
            )}

            {tab === 'practice' && (
              <div className="max-w-[1040px] mx-auto px-5 lg:px-10 py-8">
                <PracticeView
                  chapters={chapters}
                  glossary={glossary}
                  runtimeMode={runtimeMode}
                  initialMode={practiceInitMode}
                  onRefreshOverview={refreshOverview}
                  onJumpCode={(ref) => openCodeRef(ref)}
                  onOpenViz={(vizId) => {
                    const hit = chapters.find((c) => c.viz_id === vizId);
                    openChapter(hit?.id || activeChapterId, 'viz');
                  }}
                  onJumpChapter={(cid) => openChapter(cid, 'code')}
                  onAskAi={askAi}
                  onToast={toast.push}
                />
              </div>
            )}

            {tab === 'notebook' && (
              <div className="max-w-[1120px] mx-auto px-5 lg:px-10 py-8">
                <NotebookGlossaryView
                  chapters={chapters}
                  glossary={glossary}
                  notesMap={notesMap}
                  initialTab={notebookInitTab}
                  initialSearch={glossarySearch}
                  onSaveNote={async (cid, note) => {
                    const saved = await api.saveNote(cid, note);
                    setNotesMap((prev) => ({ ...prev, [cid]: saved }));
                    refreshOverview();
                  }}
                  onJumpChapter={(cid) => openChapter(cid, 'code')}
                  onToast={toast.push}
                />
              </div>
            )}
          </>
        )}
      </main>

      {/* LEFT SLIDE-OVER NAVIGATION DRAWER (Google AI Studio Hamburger Pattern) */}
      {navDrawerOpen && (
        <div className="fixed inset-0 z-40 flex" onClick={() => setNavDrawerOpen(false)}>
          <div className="fixed inset-0 bg-black/35 backdrop-blur-[1px]" />
          <aside
            onClick={(e) => e.stopPropagation()}
            className="relative z-10 w-[280px] max-w-[85vw] h-full bg-[var(--surface)] border-r border-[var(--divider)] flex flex-col animate-slide-left"
            style={{ boxShadow: 'var(--shadow-3)' }}
          >
            <div className="h-14 px-5 border-b border-[var(--divider)] flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <span className="w-7 h-7 rounded-lg bg-[var(--action)] text-[var(--on-action)] mono font-bold text-[11px] flex items-center justify-center">
                  408
                </span>
                <span className="font-semibold text-[15px]">Code408 Studio</span>
              </div>
              <button
                type="button"
                onClick={() => setNavDrawerOpen(false)}
                className="p-1.5 rounded-full hover:bg-[var(--surface-sunken)] text-[var(--text-muted)] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Project selector inside drawer */}
            <div className="p-4 border-b border-[var(--divider)] space-y-1.5">
              <div className="text-[11px] font-medium text-[var(--text-muted)]">当前分析工程</div>
              <select
                value={activeProjectId}
                onChange={(e) => {
                  if (e.target.value === '__add__') {
                    setTab('projects');
                    setNavDrawerOpen(false);
                    return;
                  }
                  setActiveProjectId(e.target.value);
                }}
                className="w-full px-3 py-2 rounded-xl border border-[var(--divider)] bg-[var(--canvas)] text-xs font-medium text-[var(--text)] cursor-pointer"
              >
                {projects.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} ({p.anchor_count} 锚点)
                  </option>
                ))}
                <option value="__add__">+ 导入任意新项目…</option>
              </select>
            </div>

            <nav className="flex-1 overflow-y-auto p-3 space-y-5">
              {drawerNavGroups.map((grp) => (
                <div key={grp.heading} className="space-y-1">
                  <div className="px-3 py-1 text-[11px] font-medium text-[var(--text-muted)]">{grp.heading}</div>
                  {grp.items.map((item) => {
                    const active = tab === item.id;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => {
                          setTab(item.id);
                          setNavDrawerOpen(false);
                        }}
                        className={`w-full flex items-center justify-between px-3 py-2.5 rounded-xl text-[13.5px] font-medium transition-colors cursor-pointer ${
                          active
                            ? 'bg-[var(--action-subtle)] text-[var(--action)]'
                            : 'text-[var(--text-secondary)] hover:bg-[var(--surface-sunken)] hover:text-[var(--text)]'
                        }`}
                      >
                        <span className="flex items-center gap-3">
                          {item.icon}
                          <span>{item.label}</span>
                        </span>
                        {item.badge !== undefined && item.badge > 0 && (
                          <span className="studio-chip num">{item.badge}</span>
                        )}
                      </button>
                    );
                  })}
                </div>
              ))}
            </nav>

            <div className="p-4 border-t border-[var(--divider)] space-y-2.5">
              <div className="px-3 py-2 rounded-xl bg-[var(--canvas)] border border-[var(--divider)] text-xs text-[var(--text-secondary)] flex items-center justify-between gap-2">
                <span className="flex items-center gap-2 min-w-0">
                  <span className={`w-2 h-2 rounded-full shrink-0 ${isLocalBridge ? 'bg-[var(--success)]' : 'bg-[var(--action)]'}`} />
                  <span className="truncate">
                    {runtimeMode === 'local_server'
                      ? typeof window !== 'undefined' && window.location.hostname.endsWith('.onrender.com')
                        ? 'Render 云端全栈引擎'
                        : '本地引擎 + GPT-5 订阅'
                      : runtimeMode === 'cloud_with_bridge'
                        ? '云端 + 本机 GPT-5 桥接'
                        : '云端独立模式'}
                  </span>
                </span>
                <span className="mono text-[10px] text-[var(--text-muted)] shrink-0">v4.0</span>
              </div>

              {/* Cross-Mode Full Backup Export / Import & GitHub Update Check */}
              <div className="grid grid-cols-3 gap-1.5 text-[11px]">
                <button
                  type="button"
                  onClick={handleExportBackup}
                  className="btn-ghost py-1.5 px-2 inline-flex items-center justify-center gap-1"
                  title="导出全量学习数据 JSON（可在桌面版与网页版之间无损迁移）"
                >
                  <Download className="w-3 h-3" /> 导出备份
                </button>
                <label
                  className="btn-ghost py-1.5 px-2 inline-flex items-center justify-center gap-1 cursor-pointer"
                  title="导入 JSON 备份文件并智能合并"
                >
                  <Upload className="w-3 h-3" /> 恢复备份
                  <input
                    type="file"
                    accept="application/json,.json"
                    className="hidden"
                    onChange={(e) => {
                      handleImportBackup(e.target.files?.[0] || null);
                      e.currentTarget.value = '';
                    }}
                  />
                </label>
                <button
                  type="button"
                  disabled={checkingUpdate}
                  onClick={handleCheckUpdate}
                  className="btn-ghost py-1.5 px-2 inline-flex items-center justify-center gap-1"
                  title="检查 GitHub Releases 最新版本"
                >
                  <RefreshCw className={`w-3 h-3 ${checkingUpdate ? 'animate-spin' : ''}`} /> 检查更新
                </button>
              </div>

              <div className="flex items-center justify-between">
                <button
                  type="button"
                  onClick={cycleSound}
                  className="btn-ghost text-xs px-3 py-1.5 inline-flex items-center gap-1.5"
                >
                  {sound === 'off' ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5 text-[var(--action)]" />}
                  {sound === 'off' ? '专注白噪' : sound === 'brown' ? '棕噪音中' : '雨声中'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setNavDrawerOpen(false);
                    setAiOpen(true);
                  }}
                  className="btn-primary text-xs px-3.5 py-1.5 inline-flex items-center gap-1.5"
                >
                  <Bot className="w-3.5 h-3.5" /> GPT-5 导师
                </button>
              </div>
            </div>
          </aside>
        </div>
      )}

      {/* RIGHT SLIDE-OVER AI COPILOT DRAWER (Never crushes main canvas!) */}
      <AiCopilotPane
        open={aiOpen}
        onClose={() => setAiOpen(false)}
        runtimeMode={runtimeMode}
        projectId={activeProjectId}
        projectName={activeProject?.name || 'D.I.O Lab v1.2.3'}
        chapterId={activeChapter?.id || 'ch7'}
        chapterTitle={activeChapter ? `${activeChapter.short_title} ${activeChapter.title}` : '408 数据结构'}
        pageContext={aiPageContext}
        codeFiles={codeFiles}
        glossary={glossary}
        externalAsk={externalAiAsk}
        onJumpChapter={(cid) => openChapter(cid, 'code')}
        onBankUpdated={refreshOverview}
        onToast={toast.push}
      />

      {/* Keyboard Shortcuts Guide Modal (?) */}
      {shortcutsOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4" onClick={() => setShortcutsOpen(false)}>
          <div className="fixed inset-0 bg-black/40 backdrop-blur-[2px]" />
          <div
            onClick={(e) => e.stopPropagation()}
            className="relative z-10 w-full max-w-md studio-panel p-5 space-y-4 animate-rise"
            style={{ boxShadow: 'var(--shadow-3)' }}
          >
            <div className="flex items-center justify-between border-b border-[var(--divider)] pb-3">
              <div className="flex items-center gap-2 font-semibold text-sm text-[var(--text)]">
                <Keyboard className="w-4 h-4 text-[var(--action)]" /> Code408 Studio 键盘流快捷键
              </div>
              <button type="button" onClick={() => setShortcutsOpen(false)} className="p-1 rounded-full hover:bg-[var(--surface-sunken)] text-[var(--text-muted)] cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="space-y-2 text-xs">
              {[
                ['Ctrl / ⌘ + K', '打开全局命令面板（秒搜 408 章节、源码文件与术语）'],
                ['Alt + A', '展开 / 收起右侧 GPT-5 导师抽屉'],
                ['[  /  ]', '在「交叉精学」工作台切换上一章 / 下一章'],
                ['Space', '一键切换「闭卷挖空背诵模式」遮罩'],
                ['1 – 4', '刷题时秒选 A–D 选项；FSRS 判分后秒评 1–4 记忆等级'],
                ['H', '展开 / 收起当前题目的第 1 级不剧透轻提示'],
                ['Enter', '提交当前选项；判分后再次按 Enter 秒切下一题'],
                ['@ (AI 输入框)', '唤起项目源码文件列表，注入多文件真实代码上下文'],
                ['?', '打开 / 关闭本快捷键速查表'],
              ].map(([k, desc]) => (
                <div key={k} className="flex items-center justify-between gap-3 py-1.5 border-b border-[var(--divider)] last:border-0">
                  <span className="text-[var(--text-secondary)]">{desc}</span>
                  <kbd className="mono text-[11px] px-2 py-0.5 rounded-md bg-[var(--surface-sunken)] border border-[var(--control-border)] text-[var(--text)] shrink-0">
                    {k}
                  </kbd>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Global Ctrl+K Command Palette */}
      <CommandPalette
        open={paletteOpen}
        onClose={() => setPaletteOpen(false)}
        chapters={chapters}
        glossary={glossary}
        codeFiles={codeFiles}
        evolution={evolution}
        onSelectChapter={(cid) => openChapter(cid, 'code')}
        onSelectCode={(path, start, end) => openCodeRef({ file: path, start_line: start || 1, end_line: end || 40 })}
        onSelectEvolution={() => setTab('evolution')}
        onSelectGlossary={(term) => {
          setGlossarySearch(term);
          setNotebookInitTab('glossary');
          setTab('notebook');
        }}
      />

      {toast.node}
    </div>
  );
}
