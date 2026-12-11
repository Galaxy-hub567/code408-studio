import React, { useEffect, useState } from 'react';
import {
  ArrowRight,
  BookOpen,
  CheckCircle2,
  Code2,
  Cpu,
  HelpCircle,
  Lightbulb,
  SkipForward,
  XCircle,
} from 'lucide-react';
import { api } from '../api';
import type { CodeRef, GlossaryTerm, SafeQuestion, SubmitResult } from '../types';
import { MathText } from './MathText';

interface QuestionRunnerProps {
  question: SafeQuestion;
  mode: string;
  glossary: GlossaryTerm[];
  fsrsPreview?: Record<string, string>;
  onFsrsRate?: (rating: 1 | 2 | 3 | 4) => Promise<void> | void;
  onAnswered: () => void;
  onNext: () => void;
  onJumpCode?: (ref: CodeRef) => void;
  onOpenViz?: (vizId: string) => void;
  onJumpChapter?: (cid: string) => void;
  onToast?: (msg: string, kind?: 'ok' | 'info' | 'err') => void;
}

export const QuestionRunner: React.FC<QuestionRunnerProps> = ({
  question,
  mode,
  glossary,
  fsrsPreview,
  onFsrsRate,
  onAnswered,
  onNext,
  onJumpCode,
  onOpenViz,
  onJumpChapter,
  onToast,
}) => {
  const [selectedIdx, setSelectedIdx] = useState<number | null>(null);
  const [shortText, setShortText] = useState('');
  const [scratchText, setScratchText] = useState('');
  const [showHint, setShowHint] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [result, setResult] = useState<SubmitResult | null>(null);
  const [checkedRubric, setCheckedRubric] = useState<number[]>([]);
  const [selfGraded, setSelfGraded] = useState(false);

  const [fsrsRated, setFsrsRated] = useState<number | null>(null);

  useEffect(() => {
    setSelectedIdx(null);
    setShortText('');
    setScratchText('');
    setShowHint(false);
    setResult(null);
    setCheckedRubric([]);
    setSelfGraded(false);
    setFsrsRated(null);
  }, [question.id]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement || e.target instanceof HTMLSelectElement) return;
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const k = e.key.toLowerCase();
      if (!result) {
        if (k === 'h' && question.hint_l1 && !question.is_blind) {
          e.preventDefault();
          setShowHint((v) => !v);
          return;
        }
        if (question.type === 'choice') {
          if (['1', '2', '3', '4'].includes(e.key)) {
            const idx = Number(e.key) - 1;
            if (question.options && idx < question.options.length) {
              setSelectedIdx(idx);
            }
          } else if (e.key === 'Enter' && selectedIdx !== null) {
            e.preventDefault();
            handleSubmit();
          }
        }
      } else {
        if (onFsrsRate && fsrsRated === null && ['1', '2', '3', '4'].includes(e.key)) {
          e.preventDefault();
          const rating = Number(e.key) as 1 | 2 | 3 | 4;
          setFsrsRated(rating);
          onFsrsRate(rating);
          return;
        }
        if (e.key === 'Enter') {
          e.preventDefault();
          onNext();
        }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [result, question, selectedIdx, onFsrsRate, fsrsRated]);

  const handleSubmit = async () => {
    if (submitting || result) return;
    setSubmitting(true);
    try {
      if (question.type === 'choice') {
        if (selectedIdx === null) return;
        const res = await api.submitAnswer({
          question_id: question.id,
          mode,
          answer_index: selectedIdx,
        });
        setResult(res);
        onAnswered();
      } else {
        if (!shortText.trim()) {
          onToast?.('请先写下你的手算轨迹或推导要点再提交核对！', 'err');
          return;
        }
        const res = await api.submitAnswer({
          question_id: question.id,
          mode,
          answer_text: shortText.trim(),
        });
        setResult(res);
      }
    } catch (e) {
      onToast?.(e instanceof Error ? e.message : '提交失败', 'err');
    } finally {
      setSubmitting(false);
    }
  };

  const handleConfirmSelfGrade = async () => {
    if (!result || selfGraded) return;
    setSubmitting(true);
    try {
      const sg = await api.selfGrade({
        attempt_id: result.attempt_id,
        checked_indices: checkedRubric,
      });
      setSelfGraded(true);
      onAnswered();
      onToast?.(
        sg.is_correct ? `全部 ${sg.max_score} 条采分点通关！` : `自评得分 ${sg.score}/${sg.max_score}，已加入错题队列待复测`,
        sg.is_correct ? 'ok' : 'info'
      );
    } catch (e) {
      onToast?.(e instanceof Error ? e.message : '保存自评失败', 'err');
    } finally {
      setSubmitting(false);
    }
  };

  const kindLabel =
    question.kind === 'dio_code'
      ? 'D.I.O 源码诊断'
      : question.kind === 'hand_trace'
        ? '手算跟踪 / 主观推导'
        : '408 核心考题';

  return (
    <div className="card-paper p-5 space-y-4 animate-rise">
      {/* Meta badges */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="px-2.5 py-0.5 rounded-full font-semibold bg-[var(--action-subtle)] text-[var(--action)]">
            {question.chapter_label}
          </span>
          <span
            className={`px-2 py-0.5 rounded-full font-medium ${
              question.kind === 'dio_code'
                ? 'bg-[var(--dio-mint-tint)] text-[var(--dio-mint-deep)]'
                : question.kind === 'hand_trace'
                  ? 'bg-[var(--dio-amber-tint)] text-[var(--dio-amber-deep)]'
                  : 'bg-[var(--surface-sunken)] text-[var(--text-secondary)]'
            }`}
          >
            {kindLabel}
          </span>
          <span className="px-2 py-0.5 rounded-full bg-[var(--surface-sunken)] text-[var(--text-muted)]">
            {question.topic} · {question.difficulty}
          </span>
          {question.is_blind && (
            <span className="px-2 py-0.5 rounded-full bg-[var(--dio-rose-tint)] text-[var(--dio-rose-deep)] font-semibold">
              独立盲测（无提示）
            </span>
          )}
        </div>
        <button type="button" onClick={onNext} className="btn-ghost text-xs px-2.5 py-1 inline-flex items-center gap-1">
          <SkipForward className="w-3.5 h-3.5" /> 换一题
        </button>
      </div>

      {/* Prompt */}
      <div className="text-[15.5px] font-medium text-[var(--text)] leading-relaxed whitespace-pre-line">
        <MathText text={question.prompt} glossary={glossary} onJumpChapter={onJumpChapter} />
      </div>

      {/* Real DIO Code Snippet if present */}
      {question.code_snippet && (
        <div className="rounded-xl overflow-hidden border border-[var(--code-border)] bg-[var(--code-bg)]">
          <div className="px-3 py-1.5 bg-[var(--code-surface)] border-b border-[var(--code-border)] flex items-center justify-between text-[11px] text-[#9EB2C6]">
            <span className="mono flex items-center gap-1.5">
              <Code2 className="w-3.5 h-3.5 text-[#69B3FF]" />
              {question.code_ref?.label || 'D.I.O Lab 真实源码片段'}
            </span>
            {result && question.code_ref && onJumpCode && (
              <button
                type="button"
                onClick={() => onJumpCode(question.code_ref!)}
                className="text-[#8EC5FF] hover:underline cursor-pointer"
              >
                打开完整上下文 →
              </button>
            )}
          </div>
          <pre className="p-3 m-0 mono text-[12.5px] leading-relaxed text-[#E6EDF3] overflow-x-auto whitespace-pre">
            {question.code_snippet}
          </pre>
        </div>
      )}

      {/* Non-spoiling Level-1 Hint */}
      {!result && question.hint_l1 && !question.is_blind && (
        <div>
          <button
            type="button"
            onClick={() => setShowHint((h) => !h)}
            className="text-xs inline-flex items-center gap-1.5 text-[var(--attention)] hover:underline cursor-pointer"
          >
            <Lightbulb className="w-3.5 h-3.5" /> {showHint ? '收起第 1 级轻提示' : '卡住了？展开第 1 级方向提示（绝不剧透答案）'}
          </button>
          {showHint && (
            <div className="mt-2 p-3 rounded-xl bg-[var(--attention-bg)] border border-[var(--attention)]/25 text-xs text-[var(--text)] leading-relaxed">
              <MathText text={question.hint_l1} glossary={glossary} onJumpChapter={onJumpChapter} />
            </div>
          )}
        </div>
      )}

      {/* Choice Options */}
      {question.type === 'choice' && question.options && (
        <div className="space-y-2">
          {question.options.map((opt, idx) => {
            const letter = ['A', 'B', 'C', 'D'][idx] || String(idx + 1);
            const picked = selectedIdx === idx;
            const isCorrectOpt = result && result.correct_index === idx;
            const isWrongPicked = result && picked && !result.is_correct;

            return (
              <button
                key={idx}
                type="button"
                disabled={!!result}
                onClick={() => setSelectedIdx(idx)}
                className={`w-full text-left px-3.5 py-3 rounded-xl border transition-all flex items-start gap-3 text-sm cursor-pointer disabled:cursor-default ${
                  isCorrectOpt
                    ? 'bg-[var(--success-bg)] border-[var(--success)] text-[var(--text)] font-medium'
                    : isWrongPicked
                      ? 'bg-[var(--error-bg)] border-[var(--error)] text-[var(--text)]'
                      : picked
                        ? 'bg-[var(--action-subtle)] border-[var(--action)] ring-1 ring-[var(--action)] text-[var(--text)]'
                        : 'bg-[var(--surface)] border-[var(--divider)] hover:border-[var(--control-border)] text-[var(--text)]'
                }`}
              >
                <span
                  className={`w-6 h-6 rounded-md text-xs font-bold flex items-center justify-center shrink-0 mt-0.5 ${
                    isCorrectOpt
                      ? 'bg-[var(--success)] text-white'
                      : isWrongPicked
                        ? 'bg-[var(--error)] text-white'
                        : picked
                          ? 'bg-[var(--action)] text-white'
                          : 'bg-[var(--surface-sunken)] text-[var(--text-secondary)]'
                  }`}
                >
                  {letter}
                </span>
                <span className="flex-1 leading-relaxed">
                  <MathText text={opt} glossary={glossary} disableGlossaryButtons onJumpChapter={onJumpChapter} />
                </span>
              </button>
            );
          })}
        </div>
      )}

      {/* Subjective Textarea */}
      {question.type === 'short' && (
        <div className="space-y-1.5">
          <label className="text-xs font-semibold text-[var(--text-secondary)] block">
            闭卷手算 / 推导作答区（建议分 ①②③ 写出过程，按 Ctrl+Enter 提交核对）
          </label>
          <textarea
            rows={5}
            disabled={!!result}
            value={shortText}
            onChange={(e) => setShortText(e.target.value)}
            onKeyDown={(e) => {
              if (e.ctrlKey && e.key === 'Enter') handleSubmit();
            }}
            placeholder="先按自己的理解写出来，哪怕不完美也没关系——系统会保留你的原稿并展示逐条采分点供自评…"
            className="w-full p-3 rounded-xl border border-[var(--divider)] bg-[var(--surface-sunken)]/50 text-sm text-[var(--text)] focus:outline-none focus:border-[var(--action)]"
          />
        </div>
      )}

      {/* Optional Scratchpad */}
      {!result && (
        <details className="text-xs text-[var(--text-muted)]">
          <summary className="cursor-pointer hover:text-[var(--text)] inline-flex items-center gap-1">
            <HelpCircle className="w-3.5 h-3.5" /> 空白草稿纸（仅当前页手算演草，不提交）
          </summary>
          <textarea
            rows={2}
            value={scratchText}
            onChange={(e) => setScratchText(e.target.value)}
            placeholder="可在这里草算 next[]、循环队列 (rear-front+M)%M、堆调整过程…"
            className="mt-1.5 w-full p-2.5 rounded-lg border border-[var(--divider)] bg-[var(--surface-sunken)]/40 mono text-xs text-[var(--text)]"
          />
        </details>
      )}

      {/* Submit Bar */}
      {!result && (
        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
          <button
            type="button"
            disabled={submitting || (question.type === 'choice' && selectedIdx === null)}
            onClick={handleSubmit}
            className="btn-primary text-sm px-5 py-2"
          >
            {submitting ? '判分中…' : '提交作答'}
          </button>
          <span className="text-[11px] text-[var(--text-muted)]">
            {question.type === 'choice' ? '快捷键：1–4 选选项 · H 提示 · Enter 提交/下一题' : '快捷键：H 提示 · Ctrl + Enter 提交核对'}
          </span>
        </div>
      )}

      {/* Post-Submission Feedback & Cross-Learning Portals */}
      {result && (
        <div className="pt-3 border-t border-[var(--divider)] space-y-3 animate-rise">
          {result.type === 'choice' && (
            <div
              className={`p-3 rounded-xl border flex items-center gap-2.5 text-sm font-semibold ${
                result.is_correct
                  ? 'bg-[var(--success-bg)] border-[var(--success)]/35 text-[var(--success)]'
                  : 'bg-[var(--error-bg)] border-[var(--error)]/35 text-[var(--error)]'
              }`}
            >
              {result.is_correct ? (
                <>
                  <CheckCircle2 className="w-5 h-5 shrink-0" /> 回答正确！这道题的逻辑已经抓稳了。
                </>
              ) : (
                <>
                  <XCircle className="w-5 h-5 shrink-0" /> 答错了（正确答案：{['A', 'B', 'C', 'D'][result.correct_index ?? 0]}），已自动加入错题复习队列！
                </>
              )}
            </div>
          )}

          {/* Subjective Reference Answer + Self-Grading Checklist */}
          {result.needs_self_grade && (
            <div className="p-4 rounded-xl bg-[var(--surface-sunken)] border border-[var(--divider)] space-y-3">
              <div>
                <div className="text-xs font-bold text-[var(--action)] mb-1">参考推导与答案：</div>
                <div className="text-sm text-[var(--text)] whitespace-pre-line leading-relaxed">
                  <MathText text={result.reference_answer || ''} glossary={glossary} onJumpChapter={onJumpChapter} />
                </div>
              </div>

              <div className="pt-2 border-t border-[var(--divider)]">
                <div className="text-xs font-bold text-[var(--text)] mb-2">
                  【逐条自评】对照你上面的手算原稿，勾选你真正答到的采分点（每点 1 分）：
                </div>
                <div className="space-y-1.5">
                  {(result.rubric || []).map((pt, idx) => (
                    <label
                      key={idx}
                      className="flex items-start gap-2.5 p-2 rounded-lg bg-[var(--surface)] border border-[var(--divider)] text-xs cursor-pointer"
                    >
                      <input
                        type="checkbox"
                        disabled={selfGraded}
                        checked={checkedRubric.includes(idx)}
                        onChange={(e) => {
                          setCheckedRubric((prev) =>
                            e.target.checked ? [...prev, idx] : prev.filter((x) => x !== idx)
                          );
                        }}
                        className="mt-0.5 accent-[var(--action)]"
                      />
                      <span className="text-[var(--text)]">{pt}</span>
                    </label>
                  ))}
                </div>
                {!selfGraded ? (
                  <button
                    type="button"
                    disabled={submitting}
                    onClick={handleConfirmSelfGrade}
                    className="btn-primary text-xs px-4 py-2 mt-3"
                  >
                    确认自评结果（{checkedRubric.length} / {(result.rubric || []).length} 分）
                  </button>
                ) : (
                  <div className="mt-2 text-xs font-semibold text-[var(--success)]">
                    ✓ 自评已存档并更新学习进度！
                  </div>
                )}
              </div>
            </div>
          )}

          {/* FSRS-4.5 Spaced Repetition Rating Bar */}
          {onFsrsRate && (
            <div className="p-3.5 rounded-xl bg-[var(--rail)] border border-[var(--divider)] space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-[var(--text)]">FSRS-4.5 记忆评分（按键盘 1–4 快捷排程）</span>
                {fsrsRated !== null && <span className="text-[var(--success)] font-medium">✓ 已写入复习排程</span>}
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {(
                  [
                    [1, '1 · 忘了', 'border-[var(--error)]/40 text-[var(--error)] hover:bg-[var(--error-bg)]'],
                    [2, '2 · 困难', 'border-[var(--attention)]/40 text-[var(--attention)] hover:bg-[var(--attention-bg)]'],
                    [3, '3 · 良好', 'border-[var(--action)]/40 text-[var(--action)] hover:bg-[var(--action-subtle)]'],
                    [4, '4 · 秒杀', 'border-[var(--success)]/40 text-[var(--success)] hover:bg-[var(--success-bg)]'],
                  ] as const
                ).map(([r, lbl, cls]) => (
                  <button
                    key={r}
                    type="button"
                    disabled={fsrsRated !== null}
                    onClick={() => {
                      setFsrsRated(r);
                      onFsrsRate(r);
                    }}
                    className={`px-3 py-2 rounded-xl border bg-[var(--surface)] text-xs font-medium transition-colors cursor-pointer disabled:opacity-50 ${
                      fsrsRated === r ? 'ring-2 ring-[var(--action)]' : ''
                    } ${cls}`}
                  >
                    <div>{lbl}</div>
                    <div className="text-[10.5px] opacity-80 mt-0.5 num">{fsrsPreview?.[String(r)] || '自动计算'}</div>
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Explanation & Bridges */}
          <div className="p-4 rounded-xl bg-[var(--surface-sunken)]/70 border border-[var(--divider)] space-y-2.5 text-sm">
            <div>
              <div className="text-xs font-bold text-[var(--text)] mb-1">408 核心解析</div>
              <div className="text-[var(--text-secondary)] leading-relaxed whitespace-pre-line">
                <MathText text={result.explanation} glossary={glossary} onJumpChapter={onJumpChapter} />
              </div>
            </div>

            {result.concept_bridge && (
              <div className="p-2.5 rounded-lg bg-[var(--action-subtle)] text-xs text-[var(--text)]">
                <strong className="text-[var(--action)]">考场提炼：</strong>
                <MathText text={result.concept_bridge} glossary={glossary} onJumpChapter={onJumpChapter} />
              </div>
            )}

            {result.code_bridge && (
              <div className="p-2.5 rounded-lg bg-[var(--dio-mint-tint)] text-xs text-[var(--text)]">
                <strong className="text-[var(--dio-mint-deep)]">D.I.O 工程交叉映射：</strong>
                <MathText text={result.code_bridge} glossary={glossary} onJumpChapter={onJumpChapter} />
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[var(--divider)]">
              <div className="flex flex-wrap items-center gap-2 text-xs">
                {result.textbook_ref && (
                  <span className="inline-flex items-center gap-1 text-[var(--text-muted)]">
                    <BookOpen className="w-3.5 h-3.5" /> {result.textbook_ref}
                  </span>
                )}
                {result.code_ref && onJumpCode && (
                  <button
                    type="button"
                    onClick={() => onJumpCode(result.code_ref!)}
                    className="btn-ghost text-xs px-2.5 py-1 inline-flex items-center gap-1 text-[var(--dio-mint-deep)]"
                  >
                    <Code2 className="w-3.5 h-3.5" /> 直达源码 {result.code_ref.label || result.code_ref.file}
                  </button>
                )}
                {result.viz_id && onOpenViz && (
                  <button
                    type="button"
                    onClick={() => onOpenViz(result.viz_id!)}
                    className="btn-ghost text-xs px-2.5 py-1 inline-flex items-center gap-1 text-[var(--action)]"
                  >
                    <Cpu className="w-3.5 h-3.5" /> 去仿真器手演
                  </button>
                )}
              </div>

              <button type="button" onClick={onNext} className="btn-primary text-xs px-4 py-2 inline-flex items-center gap-1">
                下一题 <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
