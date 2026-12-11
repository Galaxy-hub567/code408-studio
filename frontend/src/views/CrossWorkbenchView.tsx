import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Bot,
  ChevronLeft,
  ChevronRight,
  Code2,
  Cpu,
  Eye,
  EyeOff,
  FlaskConical,
  Save,
  Star,
  Target,
} from 'lucide-react';
import { api } from '../api';
import { CodeInspectorPane } from '../components/CodeInspectorPane';
import { MathText } from '../components/MathText';
import { QuestionRunner } from '../components/QuestionRunner';
import { VisualPlateGallery } from '../components/VisualPlateGallery';
import { VisualizerHost } from '../components/visualizers/VisualizerHost';
import { getPlatesForChapter } from '../data/visualPlates';
import type {
  ChapterData,
  CodeAnchor,
  CodeRef,
  DistillationNote,
  FileAnnotation,
  GlossaryTerm,
  ProjectItem,
  SafeQuestion,
} from '../types';

interface CrossWorkbenchViewProps {
  chapters: ChapterData[];
  activeChapterId: string;
  onSelectChapter: (cid: string) => void;
  activeProject: ProjectItem | null;
  initialRightTab?: 'code' | 'viz' | 'quiz';
  glossary: GlossaryTerm[];
  notesMap: Record<string, DistillationNote>;
  onSaveNote: (cid: string, note: Partial<DistillationNote>) => Promise<void>;
  onRefreshOverview: () => void;
  onJumpFullCode: (ref: CodeRef) => void;
  onOpenLab: () => void;
  onAskAi: (label: string, prompt: string) => void;
  onAskAiAboutCode: (filePath: string, linesText: string, ann?: FileAnnotation | null) => void;
  onToast: (msg: string, kind?: 'ok' | 'info' | 'err') => void;
}

const EMPTY_NOTE: DistillationNote = {
  chapter_id: '',
  one_liner: '',
  logic_vs_storage: '',
  core_ops_complexity: '',
  pitfalls: '',
  dio_mapping: '',
  next_question: '',
  user_raw_scratch: '',
};

type FocusLayout = 'split' | 'read' | 'interactive';

export const CrossWorkbenchView: React.FC<CrossWorkbenchViewProps> = ({
  chapters,
  activeChapterId,
  onSelectChapter,
  activeProject,
  initialRightTab = 'code',
  glossary,
  notesMap,
  onSaveNote,
  onRefreshOverview,
  onJumpFullCode,
  onOpenLab,
  onAskAi,
  onAskAiAboutCode,
  onToast,
}) => {
  const chIndex = Math.max(0, chapters.findIndex((c) => c.id === activeChapterId));
  const chapter = chapters[chIndex] || chapters[0];

  // Google AI Studio layout rule: never cram panes!
  // Wide desktop (>= 1080px) gets spacious 58/42 split; narrower widths default to calm 780px editorial reading mode.
  const [layout, setLayout] = useState<FocusLayout>(() =>
    typeof window !== 'undefined' && window.innerWidth < 1080 ? 'read' : 'split'
  );
  const [leftTab, setLeftTab] = useState<'syllabus' | 'visuals' | 'examples' | 'compare' | 'note'>('syllabus');
  const [rightTab, setRightTab] = useState<'code' | 'viz' | 'quiz'>(initialRightTab);
  const [vizMode, setVizMode] = useState<'plates' | 'sim'>('plates');
  const [anchorIdx, setAnchorIdx] = useState(0);
  const [clozeHidden, setClozeHidden] = useState(false);
  const [revealedSteps, setRevealedSteps] = useState<Record<number, boolean>>({});
  const [quizQuestion, setQuizQuestion] = useState<SafeQuestion | null>(null);
  const [quizMsg, setQuizMsg] = useState('');
  const [noteDraft, setNoteDraft] = useState<DistillationNote>(EMPTY_NOTE);
  const [savingNote, setSavingNote] = useState(false);

  useEffect(() => {
    setRightTab(initialRightTab);
  }, [initialRightTab]);

  useEffect(() => {
    setAnchorIdx(0);
    setRevealedSteps({});
    if (!chapter) return;
    const existing = notesMap[chapter.id];
    setNoteDraft(existing ? { ...existing } : { ...EMPTY_NOTE, chapter_id: chapter.id });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [chapter?.id, activeProject?.id, notesMap]);

  const loadChapterQuiz = async (excludeId = '') => {
    if (!chapter) return;
    try {
      const res = await api.nextQuestion({ chapter: chapter.id, mode: 'practice', exclude_id: excludeId });
      setQuizQuestion(res.question);
      setQuizMsg(res.message || '');
    } catch (e) {
      setQuizMsg(e instanceof Error ? e.message : '载入题目失败');
    }
  };

  useEffect(() => {
    if (rightTab === 'quiz') loadChapterQuiz();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rightTab, chapter?.id]);

  // Keyboard shortcuts: [ / ] switch chapters, Space toggles Cloze mode
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement || e.target instanceof HTMLSelectElement) return;
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.key === '[' && chIndex > 0) {
        e.preventDefault();
        onSelectChapter(chapters[chIndex - 1].id);
      } else if (e.key === ']' && chIndex < chapters.length - 1) {
        e.preventDefault();
        onSelectChapter(chapters[chIndex + 1].id);
      } else if (e.code === 'Space') {
        e.preventDefault();
        setClozeHidden((v) => !v);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [chIndex, chapters, onSelectChapter]);

  if (!chapter) return null;

  const isCustomProj = Boolean(activeProject && !activeProject.builtin);
  const customAnchors: CodeAnchor[] = isCustomProj
    ? (activeProject?.anchors || []).filter((a) => a.chapter_id === chapter.id)
    : [];
  const displayedAnchors = isCustomProj && customAnchors.length > 0 ? customAnchors : chapter.code_anchors;
  const activeAnchor = displayedAnchors[anchorIdx] || displayedAnchors[0];
  const codeProjectId = isCustomProj && customAnchors.length > 0 ? activeProject!.id : 'dio-lab';
  const chapterPlates = getPlatesForChapter(chapter.id);

  const handleSave = async () => {
    setSavingNote(true);
    try {
      await onSaveNote(chapter.id, noteDraft);
      onToast(`${chapter.short_title} 6 条式蒸馏笔记已保存`, 'ok');
    } finally {
      setSavingNote(false);
    }
  };

  const stepChapter = (delta: number) => {
    const next = chapters[(chIndex + delta + chapters.length) % chapters.length];
    if (next) onSelectChapter(next.id);
  };

  const containerWidth =
    layout === 'read' ? 'max-w-[820px]' : layout === 'interactive' ? 'max-w-[1160px]' : 'max-w-[1380px]';

  return (
    <div className={`${containerWidth} mx-auto px-5 sm:px-8 lg:px-10 pt-6 pb-16 transition-all animate-rise`}>
      {/* ONE CALM TOP CONTROL BAR (Chapter Switcher + Focus Layout Mode) */}
      <div className="flex flex-wrap items-center justify-between gap-4 pb-6 border-b border-[var(--divider)]">
        {/* Clean Chapter Stepper & Dropdown (replaces noisy 8-pill strip) */}
        <div className="flex items-center gap-2 min-w-0">
          <button
            type="button"
            onClick={() => stepChapter(-1)}
            title="上一章"
            className="w-8 h-8 rounded-full border border-[var(--divider)] bg-[var(--surface)] hover:bg-[var(--surface-sunken)] flex items-center justify-center text-[var(--text-secondary)] cursor-pointer shrink-0"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>

          <select
            aria-label="选择 408 章节"
            value={chapter.id}
            onChange={(e) => onSelectChapter(e.target.value)}
            className="px-3.5 py-1.5 rounded-full border border-[var(--divider)] bg-[var(--surface)] text-sm font-medium text-[var(--text)] hover:border-[var(--control-border)] cursor-pointer max-w-[340px] truncate focus:outline-none"
          >
            {chapters.map((ch) => (
              <option key={ch.id} value={ch.id}>
                {ch.short_title} · {ch.title}
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={() => stepChapter(1)}
            title="下一章"
            className="w-8 h-8 rounded-full border border-[var(--divider)] bg-[var(--surface)] hover:bg-[var(--surface-sunken)] flex items-center justify-center text-[var(--text-secondary)] cursor-pointer shrink-0"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>

        {/* Google AI Studio Segmented Layout Switch */}
        <div className="flex items-center gap-3 flex-wrap">
          <div className="studio-segmented">
            {(
              [
                ['split', '双栏对照'],
                ['read', '沉浸精读'],
                ['interactive', '源码与仿真'],
              ] as const
            ).map(([mode, lbl]) => (
              <button
                key={mode}
                type="button"
                onClick={() => setLayout(mode)}
                className={`studio-segmented-btn ${layout === mode ? 'active' : ''}`}
              >
                {lbl}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() =>
              onAskAi(
                `精讲 408 ${chapter.short_title}`,
                `请用「Mermaid 全章知识框架图 + 核心公式对比表 + 高频失分陷阱」的方式，给我深度精讲 408 ${chapter.short_title} ${chapter.title}（对照王道 ${chapter.wangdao_pages} 与严蔚敏 ${chapter.yan_pages}），并联系当前项目【${activeProject?.name || 'D.I.O Lab'}】。`
              )
            }
            className="btn-ghost text-xs px-3.5 py-1.5 inline-flex items-center gap-1.5 text-[var(--action)]"
          >
            <Bot className="w-3.5 h-3.5" /> GPT-5 精讲本章
          </button>
        </div>
      </div>

      {/* MAIN SPACIOUS CONTENT GRID (Strictly <= 2 Panes, generous 32px-40px gutter) */}
      <div
        className={
          layout === 'split'
            ? 'mt-8 grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-start'
            : 'mt-8'
        }
      >
        {/* TEXTBOOK / EDITORIAL PROSE COLUMN */}
        {layout !== 'interactive' && (
          <article className={layout === 'split' ? 'lg:col-span-7 min-w-0 space-y-8' : 'min-w-0 space-y-8'}>
            {/* Editorial Chapter Heading (Clean, zero card-in-card borders) */}
            <header className="space-y-3">
              <div className="flex flex-wrap items-center gap-2">
                <span className="studio-chip">{chapter.short_title}</span>
                <span className="studio-chip">{chapter.mapping_badge}</span>
                <span className="studio-chip">王道 {chapter.wangdao_pages}</span>
                <span className="studio-chip hidden sm:inline-flex">严书 {chapter.yan_pages}</span>
              </div>

              <h1 className="text-[26px] sm:text-[30px] font-semibold tracking-tight text-[var(--text)] leading-tight m-0">
                {chapter.title}
              </h1>

              <p className="text-sm text-[var(--text-muted)] leading-relaxed m-0">
                <MathText text={chapter.out_of_scope_note} />
              </p>
            </header>

            {/* Clean Underline Text Tabs (Google Docs / AI Studio Docs style, zero pill clutter) */}
            <div className="border-b border-[var(--divider)] flex items-center gap-6 overflow-x-auto">
              {(
                [
                  ['syllabus', '考纲与核心机制'],
                  ['visuals', `高清图解 (${chapterPlates.length})`],
                  ['examples', '手算例题与遮罩'],
                  ['compare', '易混表与 C 模板'],
                  ['note', '6 条蒸馏笔记'],
                ] as const
              ).map(([k, lbl]) => {
                const active = leftTab === k;
                return (
                  <button
                    key={k}
                    type="button"
                    onClick={() => setLeftTab(k)}
                    className={`pb-3 text-sm font-medium whitespace-nowrap border-b-2 transition-colors cursor-pointer ${
                      active
                        ? 'border-[var(--action)] text-[var(--action)]'
                        : 'border-transparent text-[var(--text-muted)] hover:text-[var(--text)]'
                    }`}
                  >
                    {lbl}
                  </button>
                );
              })}
            </div>

            {/* TAB 1: Syllabus & Core Concepts */}
            {leftTab === 'syllabus' && (
              <div className="space-y-9">
                {/* Editorial Lead Callout */}
                <div className="pl-4 border-l-2 border-[var(--action)] space-y-1.5">
                  <div className="text-xs font-semibold text-[var(--action)]">
                    直觉切入 · 为什么真实工程离不开这一章
                  </div>
                  <p className="text-[15px] text-[var(--text)] leading-[1.8] m-0">
                    <MathText text={chapter.story_hook} glossary={glossary} onJumpChapter={onSelectChapter} />
                  </p>
                </div>

                {/* Wangdao 2027 Subsection Syllabus Table */}
                {chapter.syllabus_sections && chapter.syllabus_sections.length > 0 && (
                  <section className="space-y-3">
                    <h2 className="text-base font-semibold text-[var(--text)] m-0">
                      2027 王道 × 严蔚敏 逐节考纲定位
                    </h2>
                    <div className="studio-panel overflow-x-auto">
                      <table className="w-full min-w-[480px] text-left border-collapse text-[13.5px]">
                        <thead>
                          <tr className="border-b border-[var(--divider)] text-xs text-[var(--text-muted)]">
                            <th className="px-4 py-3 font-medium w-16">节次</th>
                            <th className="px-4 py-3 font-medium">核心考点与必背内容</th>
                            <th className="px-4 py-3 font-medium w-36">教材页码</th>
                            <th className="px-4 py-3 font-medium w-20 text-center">考频</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[var(--divider)]">
                          {chapter.syllabus_sections.map((sec) => (
                            <tr key={sec.code} className="hover:bg-[var(--surface-sunken)]/50 transition-colors">
                              <td className="px-4 py-3.5 mono text-xs font-semibold text-[var(--action)] align-top">
                                {sec.code}
                              </td>
                              <td className="px-4 py-3.5 align-top space-y-1">
                                <div className="font-medium text-[var(--text)]">{sec.name}</div>
                                <div className="text-xs text-[var(--text-muted)] leading-relaxed">{sec.focus}</div>
                              </td>
                              <td className="px-4 py-3.5 text-xs text-[var(--text-secondary)] align-top space-y-0.5">
                                <div>王道 {sec.wd}</div>
                                <div className="text-[var(--text-muted)]">严 {sec.yan}</div>
                              </td>
                              <td className="px-4 py-3.5 text-center align-top">
                                <span className="inline-flex text-[var(--attention)]">
                                  {Array.from({ length: sec.stars }).map((_, i) => (
                                    <Star key={i} className="w-3.5 h-3.5 fill-current" />
                                  ))}
                                </span>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </section>
                )}

                {/* Core Concepts — Spacious Editorial Prose */}
                <section className="space-y-6">
                  <h2 className="text-base font-semibold text-[var(--text)] m-0">核心机制与推导公式</h2>
                  <div className="space-y-7">
                    {chapter.core_concepts.map((cc, idx) => (
                      <div key={idx} className="space-y-2.5 pb-6 border-b border-[var(--divider)] last:border-b-0">
                        <h3 className="text-[15.5px] font-semibold text-[var(--text)] m-0">
                          {idx + 1}. {cc.title}
                        </h3>
                        <div className="text-[15px] text-[var(--text-secondary)] whitespace-pre-line leading-[1.8]">
                          <MathText text={cc.body} glossary={glossary} onJumpChapter={onSelectChapter} />
                        </div>
                        {cc.formula && (
                          <div className="px-5 py-3.5 rounded-xl bg-[var(--surface)] border border-[var(--divider)] overflow-x-auto text-[15px]">
                            <MathText text={`$$${cc.formula}$$`} />
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                </section>

                {/* Pitfalls */}
                <section className="p-5 rounded-2xl border border-[var(--error)]/20 bg-[var(--error-bg)] space-y-2.5">
                  <div className="text-sm font-semibold text-[var(--error)] flex items-center gap-2">
                    <AlertTriangle className="w-4 h-4" /> 408 考场高频失分雷区
                  </div>
                  <ul className="m-0 pl-5 space-y-1.5 text-[14px] text-[var(--text)] leading-relaxed">
                    {chapter.pitfalls.map((p, i) => (
                      <li key={i}>
                        <MathText text={p} glossary={glossary} onJumpChapter={onSelectChapter} />
                      </li>
                    ))}
                  </ul>
                </section>

                {/* Quiet inline switch to interactive code when in pure reading mode */}
                {layout === 'read' && (
                  <div className="pt-2 flex flex-wrap items-center gap-3">
                    <button
                      type="button"
                      onClick={() => {
                        setRightTab('code');
                        setLayout('split');
                      }}
                      className="btn-primary text-xs px-4 py-2 inline-flex items-center gap-1.5"
                    >
                      <Code2 className="w-3.5 h-3.5" /> 展开双栏对照项目源码
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setRightTab('viz');
                        setLayout('interactive');
                      }}
                      className="btn-ghost text-xs px-4 py-2 inline-flex items-center gap-1.5"
                    >
                      <Cpu className="w-3.5 h-3.5" /> 打开本章手算仿真器
                    </button>
                  </div>
                )}
              </div>
            )}

            {/* TAB 1.5: Dedicated Nano Banana High-Res Interactive Visual Plate Gallery */}
            {leftTab === 'visuals' && (
              <div className="space-y-5">
                <p className="text-sm text-[var(--text-muted)] m-0">
                  点击图上编号标注点分步导览、做「看图自测」，或点右上角全屏缩放与一键联动动态步进仿真器。
                </p>
                <VisualPlateGallery
                  plates={chapterPlates}
                  columns={1}
                  onAskAi={onAskAi}
                  onOpenSim={() => {
                    setRightTab('viz');
                    setVizMode('sim');
                    if (layout === 'read') setLayout('split');
                  }}
                />
              </div>
            )}

            {/* TAB 2: Worked Examples & Active Recall */}
            {leftTab === 'examples' && (
              <div className="space-y-6">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <p className="text-sm text-[var(--text-muted)] m-0">
                    遵循「先纸面手算 → 再核对步骤」原则；开启遮罩可强制主动回忆。
                  </p>
                  <button
                    type="button"
                    onClick={() => setClozeHidden((c) => !c)}
                    className={`text-xs px-4 py-2 inline-flex items-center gap-1.5 shrink-0 ${
                      clozeHidden ? 'btn-primary' : 'btn-ghost'
                    }`}
                  >
                    {clozeHidden ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
                    {clozeHidden ? '显示全部结论' : '开启遮罩主动回忆'}
                  </button>
                </div>

                {(chapter.worked_examples || []).map((ex, idx) => {
                  const openSteps = revealedSteps[idx] ?? !clozeHidden;
                  return (
                    <div key={idx} className="studio-panel p-6 space-y-4">
                      <div className="flex items-center justify-between gap-3">
                        <h3 className="font-semibold text-[15.5px] text-[var(--text)] m-0">{ex.title}</h3>
                        <button
                          type="button"
                          onClick={() => setRevealedSteps((p) => ({ ...p, [idx]: !openSteps }))}
                          className="text-xs text-[var(--action)] hover:underline cursor-pointer shrink-0"
                        >
                          {openSteps ? '收起推导' : '展开逐行手算'}
                        </button>
                      </div>
                      <div className="text-[14.5px] text-[var(--text-secondary)] whitespace-pre-line leading-relaxed">
                        <MathText text={ex.prompt} glossary={glossary} onJumpChapter={onSelectChapter} />
                      </div>
                      {openSteps ? (
                        <div className="space-y-2.5 pt-3 border-t border-[var(--divider)]">
                          {ex.steps.map((st, si) => (
                            <div key={si} className="text-[13.5px] text-[var(--text)] bg-[var(--surface-sunken)] px-4 py-2.5 rounded-xl leading-relaxed">
                              <MathText text={st} glossary={glossary} onJumpChapter={onSelectChapter} />
                            </div>
                          ))}
                          <div className="text-sm font-semibold text-[var(--success)] pt-1">
                            关键结论：{ex.cloze_answer}
                          </div>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setRevealedSteps((p) => ({ ...p, [idx]: true }))}
                          className="w-full p-4 rounded-xl border border-dashed border-[var(--control-border)] bg-[var(--surface-sunken)]/60 text-xs text-[var(--text-muted)] text-center cursor-pointer hover:border-[var(--action)]"
                        >
                          先在草稿纸上写出推导结果，再点击此处揭晓逐行解析 →
                        </button>
                      )}
                    </div>
                  );
                })}

                {/* PhD review prompts */}
                <div className="studio-panel p-6 space-y-3">
                  <h3 className="text-sm font-semibold text-[var(--text)] m-0">架构深度讨论与博士生复盘题</h3>
                  <ol className="m-0 pl-5 space-y-3 text-sm text-[var(--text-secondary)]">
                    {chapter.phd_review_prompts.map((q, i) => (
                      <li key={i} className="space-y-1.5">
                        <div>
                          <MathText text={q} glossary={glossary} onJumpChapter={onSelectChapter} />
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            onAskAi(
                              `深度讨论：${q.slice(0, 26)}…`,
                              `请像一位资深计算机博士生导师一样，深度回答并反问我以下工程与 408 权衡问题：${q}`
                            )
                          }
                          className="text-xs text-[var(--action)] hover:underline cursor-pointer"
                        >
                          和 GPT-5 模拟复盘这道题 →
                        </button>
                      </li>
                    ))}
                  </ol>
                </div>
              </div>
            )}

            {/* TAB 3: Confusable Matrix & C Templates */}
            {leftTab === 'compare' && (
              <div className="space-y-8">
                {chapter.confusable_pairs && chapter.confusable_pairs.length > 0 && (
                  <section className="space-y-3">
                    <h2 className="text-base font-semibold text-[var(--text)] m-0">高频易混概念对照矩阵</h2>
                    <div className="studio-panel overflow-x-auto">
                      <table className="w-full min-w-[520px] text-left border-collapse text-[13.5px]">
                        <thead>
                          <tr className="border-b border-[var(--divider)] text-xs text-[var(--text-muted)]">
                            <th className="px-4 py-3 font-medium w-28">对比维度</th>
                            <th className="px-4 py-3 font-medium">概念 A</th>
                            <th className="px-4 py-3 font-medium">概念 B</th>
                            <th className="px-4 py-3 font-medium w-40">一秒区分口诀</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[var(--divider)]">
                          {chapter.confusable_pairs.map((row, idx) => (
                            <tr key={idx}>
                              <td className="px-4 py-3 font-semibold text-[var(--text)] align-top">{row.dim}</td>
                              <td className="px-4 py-3 text-[var(--text-secondary)] align-top">{row.a}</td>
                              <td className="px-4 py-3 text-[var(--text-secondary)] align-top">{row.b}</td>
                              <td className="px-4 py-3 text-[var(--action)] font-medium align-top">{row.tip}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </section>
                )}

                <section className="space-y-3">
                  <h2 className="text-base font-semibold text-[var(--text)] m-0">408 C 伪代码 ↔ 真实工程 Python 实现</h2>
                  <div className="rounded-2xl border border-[var(--code-border)] bg-[var(--code-bg)] overflow-hidden">
                    <div className="px-4 py-2 bg-[var(--code-surface)] text-xs text-[#8E95A0]">{chapter.c_vs_python.c_title}</div>
                    <pre className="p-4 m-0 mono text-[12.5px] leading-relaxed text-[#E6EDF3] overflow-x-auto whitespace-pre">
                      {chapter.c_vs_python.c_code}
                    </pre>
                  </div>
                  <div className="rounded-2xl border border-[var(--code-border)] bg-[var(--code-bg)] overflow-hidden">
                    <div className="px-4 py-2 bg-[var(--code-surface)] text-xs text-[#81C995]">{chapter.c_vs_python.py_title}</div>
                    <pre className="p-4 m-0 mono text-[12.5px] leading-relaxed text-[#E6EDF3] overflow-x-auto whitespace-pre">
                      {chapter.c_vs_python.py_code}
                    </pre>
                  </div>
                </section>

                {(chapter.c_templates || []).length > 0 && (
                  <section className="space-y-3">
                    <h2 className="text-base font-semibold text-[var(--text)] m-0">408 考场规范 C 语言模板</h2>
                    {(chapter.c_templates || []).map((tpl, i) => (
                      <div key={i} className="rounded-2xl border border-[var(--code-border)] bg-[var(--code-bg)] overflow-hidden">
                        <div className="px-4 py-2 bg-[var(--code-surface)] flex items-center justify-between text-xs">
                          <span className="text-[#E6EDF3] font-medium">{tpl.name}</span>
                          <span className="text-[#8AB4F8] mono">{tpl.complexity}</span>
                        </div>
                        <pre className="p-4 m-0 mono text-[12.5px] leading-relaxed text-[#E6EDF3] overflow-x-auto whitespace-pre">
                          {tpl.code}
                        </pre>
                      </div>
                    ))}
                  </section>
                )}
              </div>
            )}

            {/* TAB 4: 6-Item Distillation Notes */}
            {leftTab === 'note' && (
              <div className="space-y-5">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <p className="text-sm text-[var(--text-muted)] m-0">
                    用自己的话蒸馏本章要点，保留原始草稿并与 GPT-5 核对漏洞。
                  </p>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        onAskAi(
                          `点评我的 ${chapter.short_title} 蒸馏笔记`,
                          `请扮演 408 导师严格点评我写的【${chapter.short_title} ${chapter.title}】6 条蒸馏笔记，指出哪些理解到位、哪些概念有漏洞，并保留我的原话给出补充建议：\n${JSON.stringify(noteDraft, null, 2)}`
                        )
                      }
                      className="btn-ghost text-xs px-3.5 py-2 inline-flex items-center gap-1.5"
                    >
                      <Bot className="w-3.5 h-3.5 text-[var(--action)]" /> GPT-5 点评
                    </button>
                    <button type="button" disabled={savingNote} onClick={handleSave} className="btn-primary text-xs px-4 py-2 inline-flex items-center gap-1.5">
                      <Save className="w-3.5 h-3.5" /> {savingNote ? '保存中…' : '保存笔记'}
                    </button>
                  </div>
                </div>

                <div className="studio-panel p-6 space-y-4">
                  {(
                    [
                      ['one_liner', '1. 一句话人话定义'],
                      ['logic_vs_storage', '2. 逻辑结构 vs 存储结构'],
                      ['core_ops_complexity', '3. 核心操作与时空复杂度'],
                      ['pitfalls', '4. 我最容易错的 1~2 个坑'],
                      ['dio_mapping', `5. 在 ${activeProject?.name || 'D.I.O Lab'} 里的真实落点与演进取舍`],
                      ['next_question', '6. 下次写代码或做 408 题前先问自己的问题'],
                      ['user_raw_scratch', '个人原始手算草稿 / 待请教博士生的问题'],
                    ] as const
                  ).map(([field, label]) => (
                    <label key={field} className="block space-y-1.5">
                      <span className="text-xs font-medium text-[var(--text-secondary)]">{label}</span>
                      <textarea
                        rows={field === 'user_raw_scratch' ? 3 : 2}
                        value={noteDraft[field] || ''}
                        onChange={(e) => setNoteDraft((prev) => ({ ...prev, [field]: e.target.value }))}
                        className="w-full p-3 rounded-xl border border-[var(--divider)] bg-[var(--canvas)] text-sm text-[var(--text)] focus:outline-none focus:border-[var(--action)]"
                      />
                    </label>
                  ))}
                </div>
              </div>
            )}
          </article>
        )}

        {/* RIGHT INTERACTIVE COLUMN: Real Project Code / Interactive Visualizer / Chapter Quiz */}
        {layout !== 'read' && (
          <section
            className={
              layout === 'split'
                ? 'lg:col-span-5 min-w-0 lg:sticky lg:top-20 space-y-4'
                : 'min-w-0 space-y-5'
            }
          >
            {/* Google AI Studio Build-style Segmented Preview/Code Bar */}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="studio-segmented">
                {(
                  [
                    ['code', `${isCustomProj && customAnchors.length > 0 ? activeProject!.name : 'D.I.O'} 源码 (${displayedAnchors.length})`, Code2],
                    ['viz', '交互仿真', Cpu],
                    ['quiz', '本章快测', Target],
                  ] as const
                ).map(([k, lbl, Icon]) => (
                  <button
                    key={k}
                    type="button"
                    onClick={() => setRightTab(k)}
                    className={`studio-segmented-btn inline-flex items-center gap-1.5 ${rightTab === k ? 'active' : ''}`}
                  >
                    <Icon className="w-3.5 h-3.5" /> {lbl}
                  </button>
                ))}
              </div>

              <button
                type="button"
                onClick={onOpenLab}
                className="text-xs text-[var(--text-muted)] hover:text-[var(--action)] inline-flex items-center gap-1 cursor-pointer"
              >
                <FlaskConical className="w-3.5 h-3.5" /> 实时实验台 →
              </button>
            </div>

            {rightTab === 'code' && activeAnchor && (
              <div className="space-y-3">
                {isCustomProj && customAnchors.length === 0 && (
                  <div className="px-4 py-2.5 rounded-xl border border-[var(--divider)] bg-[var(--surface)] text-xs text-[var(--text-muted)]">
                    项目【{activeProject?.name}】在本章未检出直接锚点，当前自动展示示范项目 D.I.O Lab 的标准落点以供对照。
                  </div>
                )}

                {displayedAnchors.length > 1 && (
                  <div className="flex flex-wrap gap-1.5">
                    {displayedAnchors.slice(0, 8).map((a, i) => (
                      <button
                        key={`${a.file}-${a.start_line}-${i}`}
                        type="button"
                        onClick={() => setAnchorIdx(i)}
                        className={`text-xs px-3 py-1 rounded-full border transition-colors cursor-pointer ${
                          i === anchorIdx
                            ? 'bg-[var(--action-subtle)] border-[var(--action)] text-[var(--action)] font-medium'
                            : 'bg-[var(--surface)] border-[var(--divider)] text-[var(--text-secondary)] hover:bg-[var(--surface-sunken)]'
                        }`}
                      >
                        {i + 1}. {a.symbol}
                      </button>
                    ))}
                  </div>
                )}

                <CodeInspectorPane
                  projectId={codeProjectId}
                  filePath={activeAnchor.file}
                  highlightStart={activeAnchor.start_line}
                  highlightEnd={activeAnchor.end_line}
                  onJumpChapter={onSelectChapter}
                  onOpenViz={() => setRightTab('viz')}
                  onAskAiAboutCode={onAskAiAboutCode}
                />
              </div>
            )}

            {rightTab === 'viz' && (
              <div className="space-y-4">
                <div className="flex items-center justify-between gap-2">
                  <div className="studio-segmented">
                    <button
                      type="button"
                      onClick={() => setVizMode('plates')}
                      className={`studio-segmented-btn ${vizMode === 'plates' ? 'active' : ''}`}
                    >
                      高清图解 ({chapterPlates.length})
                    </button>
                    <button
                      type="button"
                      onClick={() => setVizMode('sim')}
                      className={`studio-segmented-btn ${vizMode === 'sim' ? 'active' : ''}`}
                    >
                      交互步进仿真
                    </button>
                  </div>
                  <span className="text-xs text-[var(--text-muted)]">
                    {vizMode === 'plates' ? '点击图片可全屏缩放' : '按需展开交互推演'}
                  </span>
                </div>

                {vizMode === 'plates' ? (
                  <VisualPlateGallery
                    plates={chapterPlates}
                    columns={1}
                    onAskAi={onAskAi}
                    onOpenSim={() => setVizMode('sim')}
                  />
                ) : (
                  <div className="studio-panel p-5 space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[var(--divider)]">
                      <span className="text-sm font-semibold text-[var(--text)]">{chapter.short_title} 交互式手算仿真器</span>
                      <span className="text-xs text-[var(--text-muted)]">单步追踪指针、队列与复杂度变化</span>
                    </div>
                    <VisualizerHost vizId={chapter.viz_id} />
                  </div>
                )}
              </div>
            )}

            {rightTab === 'quiz' && (
              <div>
                {quizQuestion ? (
                  <QuestionRunner
                    question={quizQuestion}
                    mode="practice"
                    glossary={glossary}
                    onAnswered={onRefreshOverview}
                    onNext={() => loadChapterQuiz(quizQuestion.id)}
                    onJumpCode={onJumpFullCode}
                    onOpenViz={() => setRightTab('viz')}
                    onJumpChapter={onSelectChapter}
                    onToast={onToast}
                  />
                ) : (
                  <div className="studio-panel p-10 text-center text-sm text-[var(--text-muted)]">
                    {quizMsg || '正在加载本章交叉题目…'}
                  </div>
                )}
              </div>
            )}
          </section>
        )}
      </div>
    </div>
  );
};
