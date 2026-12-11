import React, { useEffect, useState } from 'react';
import {
  Bot,
  CheckCircle2,
  Clock,
  Code2,
  Eye,
  Play,
  RotateCcw,
  Sparkles,
  Terminal,
  XCircle,
} from 'lucide-react';
import { api, getStoredAiPrefs } from '../api';
import type { GlossaryTerm, OjProblem, OjRunResult, RuntimeMode } from '../types';
import { RichAiMessage } from './RichAiMessage';

interface OjCodeRunnerProps {
  runtimeMode: RuntimeMode;
  glossary: GlossaryTerm[];
  onAskAi?: (label: string, prompt: string) => void;
  onToast: (msg: string, kind?: 'ok' | 'info' | 'err') => void;
}

export const OjCodeRunner: React.FC<OjCodeRunnerProps> = ({
  runtimeMode,
  glossary,
  onAskAi,
  onToast,
}) => {
  const [problems, setProblems] = useState<OjProblem[]>([]);
  const [activeId, setActiveId] = useState<string>('');
  const [codeMap, setCodeMap] = useState<Record<string, string>>({});
  const [running, setRunning] = useState(false);
  const [runRes, setRunRes] = useState<OjRunResult | null>(null);
  const [grading, setGrading] = useState(false);
  const [gradeMd, setGradeMd] = useState('');
  const [showRubric, setShowRubric] = useState(false);
  const [showRefSol, setShowRefSol] = useState(false);

  useEffect(() => {
    api
      .listOjProblems()
      .then((res) => {
        const list = res.problems || [];
        setProblems(list);
        if (list.length) {
          setActiveId(list[0].id);
          const initMap: Record<string, string> = {};
          list.forEach((p) => {
            initMap[p.id] = p.starter_python || '';
          });
          setCodeMap((prev) => ({ ...initMap, ...prev }));
        }
      })
      .catch((e) => onToast(e?.message || '加载 408 OJ 题单失败', 'err'));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const problem = problems.find((p) => p.id === activeId) || problems[0] || null;
  const code = problem ? codeMap[problem.id] ?? problem.starter_python ?? '' : '';

  const setCode = (val: string) => {
    if (!problem) return;
    setCodeMap((prev) => ({ ...prev, [problem.id]: val }));
  };

  const handleRun = async () => {
    if (!problem || running) return;
    if (!code.trim()) {
      onToast('请先在编辑器中编写函数实现代码', 'err');
      return;
    }
    setRunning(true);
    setRunRes(null);
    setShowRefSol(false);
    try {
      const res = await api.runOj(problem.id, code);
      setRunRes(res);
      if (res.verdict === 'AC') {
        onToast(`🎉 全部 ${res.total}/${res.total} 组测试用例 AC（总耗时 ${res.elapsed_ms}ms）！`, 'ok');
      } else {
        onToast(`评测结果：${res.verdict}（通过 ${res.passed}/${res.total}）`, 'info');
      }
    } catch (e: any) {
      onToast(e?.message || '评测失败', 'err');
    } finally {
      setRunning(false);
    }
  };

  const handleAiGrade = async () => {
    if (!problem || grading) return;
    if (runtimeMode === 'cloud_standalone' && onAskAi) {
      onAskAi(
        `408 真题 15 分批改：${problem.title}`,
        `请严格按 408 考研算法大题 15 分采分标准，批改我为【${problem.year} ${problem.title}】编写的代码：\n目标复杂度：${problem.optimal_complexity}\n采分标准：${problem.rubric}\n\n我的代码：\n\`\`\`python\n${code}\n\`\`\`\n请给出：1) 逐条得分明细表（满分 15 分）；2) 时间/空间复杂度分析；3) 边界缺陷与满分优化代码。`
      );
      return;
    }
    setGrading(true);
    setGradeMd('');
    try {
      const prefs = getStoredAiPrefs();
      const effProvider = prefs.provider === 'auto' ? 'chatgpt_sub' : prefs.provider;
      const model =
        effProvider === 'chatgpt_sub'
          ? prefs.subModel
          : effProvider === 'openai_compat'
            ? prefs.openaiModel
            : prefs.geminiModel;
      const res = await api.gradeOjWithAi({
        problem_id: problem.id,
        code,
        run_result: runRes,
        provider: effProvider,
        model,
        api_key: effProvider === 'gemini' ? prefs.geminiKey : prefs.openaiKey,
        base_url: effProvider === 'gemini' ? prefs.geminiBaseUrl : prefs.openaiBaseUrl,
      });
      setGradeMd(res.reply);
      onToast('GPT-5 已按 408 15 分采分点完成判卷！', 'ok');
    } catch (e: any) {
      onToast(e?.message || 'AI 判卷失败', 'err');
    } finally {
      setGrading(false);
    }
  };

  if (!problem) {
    return <div className="card-paper p-8 text-center text-xs text-[var(--text-muted)]">正在加载 408 真题算法 OJ 题单…</div>;
  }

  return (
    <div className="grid lg:grid-cols-[350px_1fr] gap-4 items-start">
      {/* Left: Problem Selector + Statement */}
      <div className="space-y-3">
        <div className="card-paper p-3 space-y-2">
          <div className="flex items-center justify-between text-xs font-semibold text-[var(--text)] px-1">
            <span>408 真题算法大题 ({problems.length} 题)</span>
            <span className="text-[11px] font-normal text-[var(--text-muted)]">2009–2022</span>
          </div>
          <div className="max-h-[220px] overflow-y-auto space-y-1 pr-0.5">
            {problems.map((p) => {
              const active = p.id === problem.id;
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => {
                    setActiveId(p.id);
                    setRunRes(null);
                    setGradeMd('');
                    setShowRubric(false);
                    setShowRefSol(false);
                  }}
                  className={`w-full text-left px-2.5 py-2 rounded-lg text-xs transition-colors cursor-pointer ${
                    active
                      ? 'bg-[var(--action-subtle)] text-[var(--action)] font-medium'
                      : 'hover:bg-[var(--surface-sunken)] text-[var(--text-secondary)]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="truncate">{p.title}</span>
                    <span className="mono text-[10px] shrink-0 opacity-80">{p.year.replace('408 ', '').replace(' 真题原味', '')}</span>
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        <div className="card-paper p-4 space-y-3 text-xs">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="px-2 py-0.5 rounded-full bg-[var(--action-subtle)] text-[var(--action)] font-semibold">
                {problem.year}
              </span>
              <span className="px-2 py-0.5 rounded-full bg-[var(--surface-sunken)] text-[var(--text-secondary)]">
                {problem.difficulty}
              </span>
              <span className="mono text-[11px] text-[var(--text-muted)]">
                {problem.optimal_complexity}
              </span>
            </div>
            <h3 className="text-[15px] font-semibold text-[var(--text)] m-0 pt-1">{problem.title}</h3>
          </div>

          <p className="text-[12.5px] text-[var(--text-secondary)] leading-relaxed m-0 whitespace-pre-line">
            {problem.description}
          </p>

          <div className="p-2.5 rounded-lg bg-[var(--rail)] border border-[var(--divider)] space-y-1 text-[11.5px]">
            <div>
              <strong className="text-[var(--text)]">入口函数签名：</strong>
              <code className="mono text-[var(--action)]">{problem.fn_name}(...)</code>
            </div>
            <div>
              <strong className="text-[var(--text)]">最优目标复杂度：</strong>
              <span className="text-[var(--text-secondary)]">{problem.optimal_complexity}</span>
            </div>
          </div>

          {problem.sample_cases?.length > 0 && (
            <div className="space-y-1.5">
              <div className="font-semibold text-[var(--text)]">公开样例对照（共 {problem.case_count} 组测试）</div>
              {problem.sample_cases.slice(0, 2).map((sc, i) => (
                <div key={i} className="p-2 rounded-lg bg-[var(--surface-sunken)] space-y-1 mono text-[11px]">
                  <div className="text-[10.5px] text-[var(--text-muted)]">{sc.label}</div>
                  <div className="text-[var(--text)] break-all">
                    输入: {problem.fn_name}({(sc.args || []).map((a) => JSON.stringify(a)).join(', ')})
                  </div>
                  <div className="text-[var(--success)]">期望返回: {JSON.stringify(sc.expected)}</div>
                </div>
              ))}
            </div>
          )}

          <div>
            <button
              type="button"
              onClick={() => setShowRubric((s) => !s)}
              className="text-[11.5px] text-[var(--action)] hover:underline cursor-pointer"
            >
              {showRubric ? '收起 408 15 分官方采分标准' : '展开 408 15 分官方采分标准（供自查）'}
            </button>
            {showRubric && (
              <div className="mt-1.5 p-2.5 rounded-lg bg-[var(--rail)] border border-[var(--divider)] text-[11.5px] text-[var(--text-secondary)] leading-relaxed">
                {problem.rubric}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Right: Code Editor + Sandbox Verdict + GPT-5 15-pt Grader */}
      <div className="space-y-3 min-w-0">
        <div className="rounded-2xl overflow-hidden border border-[var(--code-border)] bg-[var(--code-bg)]">
          <div className="px-3.5 py-2 bg-[var(--code-surface)] border-b border-[var(--code-border)] flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex items-center gap-2 text-[#C8D1DC] mono text-[11.5px]">
              <Code2 className="w-3.5 h-3.5 text-[#8AB4F8]" />
              <span>solution.py · 隔离 Python 3 沙箱（3s 限时 · 禁 OS 危险调用）</span>
            </div>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setCode(problem.starter_python || '')}
                className="px-2.5 py-1 rounded-md text-[11px] text-[#9EB2C6] hover:bg-white/10 inline-flex items-center gap-1 cursor-pointer"
              >
                <RotateCcw className="w-3 h-3" /> 重置模板
              </button>
              <button
                type="button"
                disabled={running}
                onClick={handleRun}
                className="px-3 py-1 rounded-md text-[11.5px] font-medium bg-[#1A73E8] hover:bg-[#1557B0] text-white inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
              >
                <Play className="w-3 h-3" /> {running ? '沙箱评测中…' : `运行测试 (${problem.case_count} 组)`}
              </button>
              <button
                type="button"
                disabled={grading}
                onClick={handleAiGrade}
                className="px-3 py-1 rounded-md text-[11.5px] font-medium bg-[#137333] hover:bg-[#0D652D] text-white inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
              >
                <Sparkles className="w-3 h-3" /> {grading ? 'GPT-5 判卷中…' : 'GPT-5 15 分批改'}
              </button>
            </div>
          </div>

          <textarea
            value={code}
            onChange={(e) => setCode(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Tab') {
                e.preventDefault();
                const el = e.currentTarget;
                const s = el.selectionStart;
                const end = el.selectionEnd;
                const next = code.slice(0, s) + '    ' + code.slice(end);
                setCode(next);
                requestAnimationFrame(() => {
                  el.selectionStart = el.selectionEnd = s + 4;
                });
              } else if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
                e.preventDefault();
                handleRun();
              }
            }}
            spellCheck={false}
            rows={15}
            className="w-full p-4 bg-transparent text-[#E6EDF3] mono text-[13px] leading-relaxed focus:outline-none resize-y"
          />
        </div>

        {/* Sandbox Execution Output */}
        {runRes && (
          <div className="card-paper p-4 space-y-3 animate-rise">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                {runRes.verdict === 'AC' ? (
                  <CheckCircle2 className="w-4 h-4 text-[var(--success)]" />
                ) : (
                  <XCircle className="w-4 h-4 text-[var(--error)]" />
                )}
                <span
                  className={`mono text-xs font-bold px-2.5 py-0.5 rounded-full ${
                    runRes.verdict === 'AC'
                      ? 'bg-[var(--success-bg)] text-[var(--success)]'
                      : 'bg-[var(--error-bg)] text-[var(--error)]'
                  }`}
                >
                  {runRes.verdict}
                </span>
                <span className="text-xs font-medium text-[var(--text)] num">
                  通过 {runRes.passed}/{runRes.total} 组测试用例
                </span>
              </div>
              <div className="flex items-center gap-2">
                <span className="mono text-[11px] text-[var(--text-muted)] inline-flex items-center gap-1 num">
                  <Clock className="w-3 h-3" /> {runRes.elapsed_ms} ms
                </span>
                {runRes.reference_solution && (
                  <button
                    type="button"
                    onClick={() => setShowRefSol((v) => !v)}
                    className="btn-ghost text-[11px] px-2.5 py-0.5 inline-flex items-center gap-1"
                  >
                    <Eye className="w-3 h-3" /> {showRefSol ? '隐藏参考满分实现' : '查看参考满分实现'}
                  </button>
                )}
              </div>
            </div>

            {runRes.error && (
              <div className="p-2.5 rounded-lg bg-[var(--error-bg)] text-[var(--error)] text-xs mono whitespace-pre-wrap">
                {runRes.error}
              </div>
            )}

            {runRes.cases?.length > 0 && (
              <div className="grid sm:grid-cols-2 gap-2">
                {runRes.cases.map((c) => (
                  <div
                    key={c.index}
                    className={`p-2.5 rounded-xl border text-[11.5px] space-y-1 ${
                      c.ok
                        ? 'border-[var(--success)]/30 bg-[var(--success-bg)]/40'
                        : 'border-[var(--error)]/30 bg-[var(--error-bg)]/40'
                    }`}
                  >
                    <div className="flex items-center justify-between font-semibold">
                      <span className="mono">
                        Case #{c.index} · {c.ok ? 'AC' : 'WA'} ({c.label})
                      </span>
                      <span className="mono text-[10.5px] text-[var(--text-muted)] num">{c.ms}ms</span>
                    </div>
                    <div className="mono text-[11px] text-[var(--text)]">期望: {c.expected}</div>
                    <div className={`mono text-[11px] ${c.ok ? 'text-[var(--success)]' : 'text-[var(--error)]'}`}>
                      实际: {c.actual || c.stderr || '(无输出)'}
                    </div>
                  </div>
                ))}
              </div>
            )}

            {showRefSol && runRes.reference_solution && (
              <div className="rounded-xl overflow-hidden border border-[var(--code-border)] bg-[var(--code-bg)]">
                <div className="px-3 py-1.5 bg-[var(--code-surface)] text-[11px] text-[#9EB2C6] mono">
                  408 满分参考实现（{runRes.optimal_complexity}）
                </div>
                <pre className="p-3 m-0 mono text-[12px] text-[#E6EDF3] overflow-x-auto">{runRes.reference_solution}</pre>
              </div>
            )}
          </div>
        )}

        {/* GPT-5 15-Point Grading Report */}
        {gradeMd && (
          <div className="card-paper p-4 space-y-2 animate-rise">
            <div className="flex items-center gap-2 text-xs font-semibold text-[var(--action)]">
              <Bot className="w-4 h-4" /> GPT-5 · 408 真题 15 分采分点判卷报告
            </div>
            <RichAiMessage text={gradeMd} glossary={glossary} />
          </div>
        )}

        {runtimeMode === 'cloud_standalone' && (
          <div className="text-[11px] text-[var(--text-muted)] flex items-center gap-1.5 px-1">
            <Terminal className="w-3.5 h-3.5 shrink-0" />
            <span>
              当前为云端静态模式：点击「GPT-5 15 分批改」可直接送入右侧 AI 导师判卷；双击桌面 Code408 Studio 桌面软件即可本地真沙箱跑 Python 测试用例！
            </span>
          </div>
        )}
      </div>
    </div>
  );
};
