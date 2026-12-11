import React, { useEffect, useState } from 'react';
import { Brain, Clock, Code2, FileCheck2, RefreshCw, ShieldAlert, Target } from 'lucide-react';
import { api } from '../api';
import { MathText } from '../components/MathText';
import { OjCodeRunner } from '../components/OjCodeRunner';
import { QuestionRunner } from '../components/QuestionRunner';
import type { ChapterData, CodeRef, ExamPaper, FsrsDueItem, GlossaryTerm, RuntimeMode, SafeQuestion, WrongItem } from '../types';

interface PracticeViewProps {
  chapters: ChapterData[];
  glossary: GlossaryTerm[];
  runtimeMode?: RuntimeMode;
  initialMode?: 'practice' | 'fsrs' | 'oj' | 'dio_code' | 'wrong' | 'exam';
  onRefreshOverview: () => void;
  onJumpCode: (ref: CodeRef) => void;
  onOpenViz: (vizId: string) => void;
  onJumpChapter: (cid: string) => void;
  onAskAi?: (label: string, prompt: string) => void;
  onToast: (msg: string, kind?: 'ok' | 'info' | 'err') => void;
}

export const PracticeView: React.FC<PracticeViewProps> = ({
  chapters,
  glossary,
  runtimeMode = 'cloud_standalone',
  initialMode = 'practice',
  onRefreshOverview,
  onJumpCode,
  onOpenViz,
  onJumpChapter,
  onAskAi,
  onToast,
}) => {
  const [tab, setTab] = useState<'practice' | 'fsrs' | 'oj' | 'wrong' | 'exam'>(
    initialMode === 'wrong'
      ? 'wrong'
      : initialMode === 'exam'
        ? 'exam'
        : initialMode === 'fsrs'
          ? 'fsrs'
          : initialMode === 'oj'
            ? 'oj'
            : 'practice'
  );
  const [chapterFilter, setChapterFilter] = useState('all');
  const [kindFilter, setKindFilter] = useState(initialMode === 'dio_code' ? 'dio_code' : 'all');
  const [qtypeFilter, setQtypeFilter] = useState('all');

  const [question, setQuestion] = useState<SafeQuestion | null>(null);
  const [emptyMsg, setEmptyMsg] = useState('');
  const [remaining, setRemaining] = useState(0);

  // FSRS-4.5 state
  const [fsrsQueue, setFsrsQueue] = useState<FsrsDueItem[]>([]);
  const [fsrsMeta, setFsrsMeta] = useState({ due_count: 0, new_count: 0, total_cards: 0 });
  const [fsrsIdx, setFsrsIdx] = useState(0);

  // Wrong queue
  const [wrongItems, setWrongItems] = useState<WrongItem[]>([]);
  const [showResolved, setShowResolved] = useState(false);

  // Exam state
  const [paper, setPaper] = useState<ExamPaper | null>(null);
  const [examAnswers, setExamAnswers] = useState<Record<string, number | string>>({});
  const [examSecs, setExamSecs] = useState(0);
  const [examReport, setExamReport] = useState<any | null>(null);

  useEffect(() => {
    if (initialMode === 'dio_code') {
      setTab('practice');
      setKindFilter('dio_code');
    } else if (initialMode === 'wrong' || initialMode === 'exam' || initialMode === 'fsrs' || initialMode === 'oj') {
      setTab(initialMode);
    }
  }, [initialMode]);

  const loadFsrsDue = async () => {
    try {
      const res = await api.getFsrsDue(chapterFilter);
      setFsrsQueue(res.items || []);
      setFsrsMeta({ due_count: res.due_count, new_count: res.new_count, total_cards: res.total_cards });
      setFsrsIdx(0);
    } catch (e) {
      onToast(e instanceof Error ? e.message : '加载 FSRS 队列失败', 'err');
    }
  };

  const loadNext = async (excludeId = '', forceMode?: string) => {
    const mode = forceMode || (tab === 'wrong' ? 'wrong' : 'practice');
    try {
      const res = await api.nextQuestion({
        chapter: chapterFilter,
        kind: mode === 'wrong' ? 'all' : kindFilter,
        qtype: mode === 'wrong' ? 'all' : qtypeFilter,
        mode,
        exclude_id: excludeId,
      });
      setQuestion(res.question);
      setRemaining(res.remaining);
      setEmptyMsg(res.message || '');
    } catch (e) {
      setEmptyMsg(e instanceof Error ? e.message : '抽题失败');
    }
  };

  const loadWrongs = async () => {
    try {
      const res = await api.getWrongQueue(showResolved);
      setWrongItems(res.items);
    } catch {}
  };

  useEffect(() => {
    if (tab === 'practice') loadNext();
    if (tab === 'fsrs') loadFsrsDue();
    if (tab === 'wrong') loadWrongs();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tab, chapterFilter, kindFilter, qtypeFilter, showResolved]);

  useEffect(() => {
    if (!paper || examReport) return;
    const t = window.setInterval(() => setExamSecs((s) => s + 1), 1000);
    return () => window.clearInterval(t);
  }, [paper, examReport]);

  const startExam = async (kind: 'blind' | 'mixed') => {
    try {
      const p = await api.getExamPaper(kind);
      setPaper(p);
      setExamAnswers({});
      setExamSecs(0);
      setExamReport(null);
    } catch (e) {
      onToast(e instanceof Error ? e.message : '组卷失败', 'err');
    }
  };

  const submitExam = async () => {
    if (!paper) return;
    try {
      const res = await api.submitExam({ kind: paper.kind, answers: examAnswers });
      setExamReport(res);
      onRefreshOverview();
      onToast(`交卷完成！客观题正确 ${res.choice_correct}/${res.choice_total}`, 'ok');
    } catch (e) {
      onToast(e instanceof Error ? e.message : '交卷失败', 'err');
    }
  };

  const fmtTime = (sec: number) => `${String(Math.floor(sec / 60)).padStart(2, '0')}:${String(sec % 60).padStart(2, '0')}`;

  return (
    <div className="space-y-4 animate-rise">
      {/* Sub-navigation */}
      <div className="card-paper p-3.5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-1.5">
          <button type="button" onClick={() => setTab('practice')} className={`text-xs px-3 py-1.5 rounded-lg cursor-pointer inline-flex items-center gap-1.5 ${tab === 'practice' ? 'btn-primary' : 'btn-ghost'}`}>
            <Target className="w-3.5 h-3.5" /> 常规交叉刷题
          </button>
          <button type="button" onClick={() => setTab('fsrs')} className={`text-xs px-3 py-1.5 rounded-lg cursor-pointer inline-flex items-center gap-1.5 ${tab === 'fsrs' ? 'btn-primary' : 'btn-ghost'}`}>
            <Brain className="w-3.5 h-3.5" /> FSRS 记忆排程
          </button>
          <button type="button" onClick={() => setTab('oj')} className={`text-xs px-3 py-1.5 rounded-lg cursor-pointer inline-flex items-center gap-1.5 ${tab === 'oj' ? 'btn-primary' : 'btn-ghost'}`}>
            <Code2 className="w-3.5 h-3.5" /> 408 算法大题 OJ
          </button>
          <button type="button" onClick={() => setTab('wrong')} className={`text-xs px-3 py-1.5 rounded-lg cursor-pointer inline-flex items-center gap-1.5 ${tab === 'wrong' ? 'btn-primary' : 'btn-ghost'}`}>
            <ShieldAlert className="w-3.5 h-3.5" /> 错题复习队列
          </button>
          <button type="button" onClick={() => setTab('exam')} className={`text-xs px-3 py-1.5 rounded-lg cursor-pointer inline-flex items-center gap-1.5 ${tab === 'exam' ? 'btn-primary' : 'btn-ghost'}`}>
            <FileCheck2 className="w-3.5 h-3.5" /> 独立盲测 / 限时模考
          </button>
        </div>

        {(tab === 'practice' || tab === 'fsrs') && (
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <select
              value={chapterFilter}
              onChange={(e) => setChapterFilter(e.target.value)}
              className="px-2.5 py-1.5 rounded-lg border border-[var(--divider)] bg-[var(--surface)]"
            >
              <option value="all">全部 8 章</option>
              {chapters.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.short_title} {c.title.split('（')[0]}
                </option>
              ))}
            </select>
            {tab === 'practice' ? (
              <>
                <select
                  value={kindFilter}
                  onChange={(e) => setKindFilter(e.target.value)}
                  className="px-2.5 py-1.5 rounded-lg border border-[var(--divider)] bg-[var(--surface)]"
                >
                  <option value="all">全部交叉视角</option>
                  <option value="408_concept">仅 408 教材考题</option>
                  <option value="dio_code">仅 D.I.O 源码诊断</option>
                  <option value="hand_trace">仅手算跟踪主观题</option>
                </select>
                <select
                  value={qtypeFilter}
                  onChange={(e) => setQtypeFilter(e.target.value)}
                  className="px-2.5 py-1.5 rounded-lg border border-[var(--divider)] bg-[var(--surface)]"
                >
                  <option value="all">全部题型</option>
                  <option value="choice">仅单选自动判分</option>
                  <option value="short">仅主观采分自评</option>
                </select>
                <span className="text-[var(--text-muted)] num">待新练：{remaining} 题</span>
              </>
            ) : (
              <span className="text-[var(--text-muted)] num">
                到期复习 <strong className="text-[var(--action)]">{fsrsMeta.due_count}</strong> · 新卡 {fsrsMeta.new_count} · 已追踪 {fsrsMeta.total_cards}
              </span>
            )}
          </div>
        )}
      </div>

      {/* PRACTICE TAB */}
      {tab === 'practice' && (
        <div>
          {question ? (
            <QuestionRunner
              question={question}
              mode="practice"
              glossary={glossary}
              onAnswered={() => {
                onRefreshOverview();
              }}
              onNext={() => loadNext(question.id)}
              onJumpCode={onJumpCode}
              onOpenViz={onOpenViz}
              onJumpChapter={onJumpChapter}
              onToast={onToast}
            />
          ) : (
            <div className="card-paper p-10 text-center space-y-3">
              <div className="text-base font-bold text-[var(--text)]">{emptyMsg || '当前筛选暂无题目'}</div>
              <button
                type="button"
                onClick={() => {
                  setChapterFilter('all');
                  setKindFilter('all');
                  setQtypeFilter('all');
                }}
                className="btn-primary text-xs px-4 py-2"
              >
                重置筛选条件
              </button>
            </div>
          )}
        </div>
      )}

      {/* FSRS-4.5 SPACED REPETITION TAB */}
      {tab === 'fsrs' && (
        <div className="space-y-3">
          {fsrsQueue[fsrsIdx] ? (
            <>
              <div className="flex flex-wrap items-center justify-between gap-2 px-1 text-xs text-[var(--text-muted)]">
                <span>
                  FSRS-4.5 动态记忆排程 · 当前第 <strong className="text-[var(--text)] num">{fsrsIdx + 1} / {fsrsQueue.length}</strong> 张卡片
                  {fsrsQueue[fsrsIdx].reps > 0 && (
                    <span className="ml-2 mono">
                      稳定度 S={fsrsQueue[fsrsIdx].stability}d · 难度 D={fsrsQueue[fsrsIdx].difficulty} · 保持率 {Math.round(fsrsQueue[fsrsIdx].retrievability * 100)}%
                    </span>
                  )}
                </span>
                <button type="button" onClick={loadFsrsDue} className="btn-ghost text-xs px-2.5 py-1 inline-flex items-center gap-1">
                  <RefreshCw className="w-3 h-3" /> 刷新到期队列
                </button>
              </div>
              <QuestionRunner
                question={fsrsQueue[fsrsIdx].question}
                mode="fsrs"
                glossary={glossary}
                fsrsPreview={fsrsQueue[fsrsIdx].preview}
                onFsrsRate={async (rating) => {
                  try {
                    const r = await api.reviewFsrs(fsrsQueue[fsrsIdx].question_id, rating);
                    onToast(`FSRS 已排程：下次复习 ${r.interval_label}（S=${r.stability}d）`, 'ok');
                    onRefreshOverview();
                    if (fsrsIdx + 1 < fsrsQueue.length) {
                      setFsrsIdx((i) => i + 1);
                    } else {
                      loadFsrsDue();
                    }
                  } catch (e: any) {
                    onToast(e?.message || '排程保存失败', 'err');
                  }
                }}
                onAnswered={onRefreshOverview}
                onNext={() => {
                  if (fsrsIdx + 1 < fsrsQueue.length) setFsrsIdx((i) => i + 1);
                  else loadFsrsDue();
                }}
                onJumpCode={onJumpCode}
                onOpenViz={onOpenViz}
                onJumpChapter={onJumpChapter}
                onToast={onToast}
              />
            </>
          ) : (
            <div className="card-paper p-10 text-center space-y-2">
              <div className="text-base font-semibold text-[var(--text)]">当前筛选范围的 FSRS 到期卡片已全部清零！</div>
              <p className="text-xs text-[var(--text-muted)] m-0">去尝试「408 算法大题 OJ」或「独立盲测闭卷」巩固吧。</p>
            </div>
          )}
        </div>
      )}

      {/* 408 CODING OJ SANDBOX TAB */}
      {tab === 'oj' && (
        <OjCodeRunner
          runtimeMode={runtimeMode}
          glossary={glossary}
          onAskAi={onAskAi}
          onToast={onToast}
        />
      )}

      {/* WRONG QUEUE TAB */}
      {tab === 'wrong' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label className="text-xs flex items-center gap-2 text-[var(--text-secondary)] cursor-pointer">
              <input type="checkbox" checked={showResolved} onChange={(e) => setShowResolved(e.target.checked)} />
              显示已重做过关的历史错题
            </label>
            <button type="button" onClick={loadWrongs} className="btn-ghost text-xs px-3 py-1 inline-flex items-center gap-1">
              <RefreshCw className="w-3.5 h-3.5" /> 刷新队列
            </button>
          </div>

          {wrongItems.length === 0 ? (
            <div className="card-paper p-10 text-center text-sm text-[var(--text-muted)]">
              当前没有待复习错题！继续保持，或者去「独立盲测」闭卷检验一下！
            </div>
          ) : (
            <div className="space-y-2.5">
              {wrongItems.map((w) => (
                <div key={w.question_id} className="card-paper p-4 flex flex-wrap items-center justify-between gap-3">
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex flex-wrap items-center gap-1.5 text-xs">
                      <span className="px-2 py-0.5 rounded-full bg-[var(--action-subtle)] text-[var(--action)] font-semibold">
                        {w.chapter_label}
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded-full font-semibold ${
                          w.status === 'pending'
                            ? 'bg-[var(--error-bg)] text-[var(--error)]'
                            : 'bg-[var(--success-bg)] text-[var(--success)]'
                        }`}
                      >
                        {w.status === 'pending' ? `待重做（累计错 ${w.wrong_count} 次）` : '已攻克'}
                      </span>
                      <span className="text-[var(--text-muted)]">{w.topic}</span>
                    </div>
                    <div className="text-sm text-[var(--text)] line-clamp-2">{w.prompt}</div>
                  </div>
                  <button
                    type="button"
                    onClick={async () => {
                      const res = await api.getQuestion(w.question_id);
                      setQuestion(res.question);
                      setTab('practice');
                    }}
                    className="btn-primary text-xs px-3.5 py-2 shrink-0"
                  >
                    立即重做此题
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* BLIND & TIMED EXAM TAB */}
      {tab === 'exam' && (
        <div className="space-y-4">
          {!paper ? (
            <div className="grid md:grid-cols-2 gap-4">
              <div className="card-paper p-5 space-y-3">
                <span className="text-xs font-bold px-2.5 py-0.5 rounded-full bg-[var(--dio-rose-tint)] text-[var(--dio-rose-deep)]">
                  严格隔离盲测池（72 题）
                </span>
                <h2 className="text-lg font-bold text-[var(--text)] m-0">408 × D.I.O 独立盲测闭卷检验卷</h2>
                <p className="text-xs text-[var(--text-secondary)] leading-relaxed m-0">
                  全部 72 道盲测题永不出现在常规 232 题练习池中，自动隐藏一切提示，专治『刷原题刷熟的虚假掌握』，真正检验你的跨题迁移实力！
                </p>
                <button type="button" onClick={() => startExam('blind')} className="btn-primary text-xs px-4 py-2">
                  开始独立盲测闭卷（35 分钟参考）
                </button>
              </div>
              <div className="card-paper p-5 space-y-3">
                <span className="text-xs font-bold px-2.5 py-0.5 rounded-full bg-[var(--action-subtle)] text-[var(--action)]">
                  八章全景综合（16 题）
                </span>
                <h2 className="text-lg font-bold text-[var(--text)] m-0">408 八章综合 × D.I.O 诊断套卷</h2>
                <p className="text-xs text-[var(--text-secondary)] leading-relaxed m-0">
                  横跨全部 8 章（每章 2 题），闭卷限时综合检测你对复杂度、线性表、队列、KMP、树、BFS、B+ 树与排序的综合反应速度。
                </p>
                <button type="button" onClick={() => startExam('mixed')} className="btn-ghost text-xs px-4 py-2">
                  生成八章综合模考卷（45 分钟参考）
                </button>
              </div>
            </div>
          ) : (
            <div className="space-y-4">
              <div className="card-paper p-4 flex flex-wrap items-center justify-between gap-3 sticky top-14 z-20">
                <div>
                  <div className="font-bold text-sm text-[var(--text)]">{paper.title}</div>
                  <div className="text-xs text-[var(--text-muted)]">{paper.note}</div>
                </div>
                <div className="flex items-center gap-2.5">
                  <span className="mono text-xs px-2.5 py-1 rounded-full bg-[var(--surface-sunken)] border border-[var(--divider)] inline-flex items-center gap-1 num">
                    <Clock className="w-3.5 h-3.5 text-[var(--action)]" /> {fmtTime(examSecs)}
                  </span>
                  {!examReport ? (
                    <button type="button" onClick={submitExam} className="btn-primary text-xs px-4 py-1.5">
                      交卷批改 ({Object.keys(examAnswers).length}/{paper.questions.length})
                    </button>
                  ) : (
                    <button type="button" onClick={() => setPaper(null)} className="btn-ghost text-xs px-3 py-1.5">
                      返回选卷
                    </button>
                  )}
                </div>
              </div>

              {examReport && (
                <div className="card-paper p-4 bg-[var(--success-bg)]/45 border-[var(--success)]/35 space-y-2">
                  <div className="text-base font-bold text-[var(--text)]">
                    交卷成绩：选择题答对 {examReport.choice_correct} / {examReport.choice_total}
                    {examReport.choice_acc !== null ? `（正确率 ${examReport.choice_acc}%）` : ''}
                  </div>
                  <div className="text-xs text-[var(--text-secondary)]">
                    所有错题已自动入队到「错题复习队列」，下方可逐题核对 408 解析与 D.I.O 源码映射！
                  </div>
                </div>
              )}

              {!examReport ? (
                <div className="space-y-3">
                  {paper.questions.map((q, idx) => (
                    <div key={q.id} className="card-paper p-4 space-y-3">
                      <div className="text-xs text-[var(--action)] font-bold">
                        第 {idx + 1} 题 · {q.chapter_label} · {q.topic}
                      </div>
                      <div className="text-sm text-[var(--text)] whitespace-pre-line">
                        <MathText text={q.prompt} />
                      </div>
                      {q.type === 'choice' && q.options ? (
                        <div className="grid gap-1.5">
                          {q.options.map((opt, oi) => {
                            const picked = examAnswers[q.id] === oi;
                            return (
                              <button
                                key={oi}
                                type="button"
                                onClick={() => setExamAnswers((prev) => ({ ...prev, [q.id]: oi }))}
                                className={`text-left px-3 py-2 rounded-lg border text-xs flex items-start gap-2 cursor-pointer ${
                                  picked
                                    ? 'bg-[var(--action-subtle)] border-[var(--action)] font-semibold'
                                    : 'bg-[var(--surface)] border-[var(--divider)]'
                                }`}
                              >
                                <span className="font-bold">{['A', 'B', 'C', 'D'][oi]}.</span>
                                <span>
                                  <MathText text={opt} />
                                </span>
                              </button>
                            );
                          })}
                        </div>
                      ) : (
                        <textarea
                          rows={3}
                          value={String(examAnswers[q.id] || '')}
                          onChange={(e) => setExamAnswers((prev) => ({ ...prev, [q.id]: e.target.value }))}
                          className="w-full p-2.5 rounded-lg border border-[var(--divider)] bg-[var(--surface-sunken)]/50 text-xs"
                          placeholder="闭卷手写本题解答要点…"
                        />
                      )}
                    </div>
                  ))}
                </div>
              ) : (
                <div className="space-y-3">
                  {examReport.choice_details.map((d: any, idx: number) => (
                    <div
                      key={d.question_id}
                      className={`card-paper p-4 space-y-2 border-l-4 ${
                        d.is_correct ? 'border-l-[var(--success)]' : 'border-l-[var(--error)]'
                      }`}
                    >
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-bold">
                          第 {idx + 1} 题 · {d.chapter_label}
                        </span>
                        <span className={d.is_correct ? 'text-[var(--success)] font-bold' : 'text-[var(--error)] font-bold'}>
                          {d.is_correct
                            ? '✓ 正确'
                            : `✗ 你的答案 ${d.user_index >= 0 ? ['A', 'B', 'C', 'D'][d.user_index] : '未答'} / 正确 ${['A', 'B', 'C', 'D'][d.correct_index]}`}
                        </span>
                      </div>
                      <div className="text-sm text-[var(--text)]">
                        <MathText text={d.prompt} />
                      </div>
                      <div className="text-xs text-[var(--text-secondary)] bg-[var(--surface-sunken)] p-2.5 rounded-lg">
                        <MathText text={d.explanation} />
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
