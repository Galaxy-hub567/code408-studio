import React from 'react';
import { ArrowRight, Code2, Cpu, FlaskConical, GitBranch, Sparkles } from 'lucide-react';
import type { CodeRef, EvolutionData } from '../types';

interface EvolutionViewProps {
  evolution: EvolutionData;
  onJumpChapter: (cid: string) => void;
  onJumpCode: (ref: CodeRef) => void;
  onRunLabAction: (action: { kind: 'explain_sql' | 'benchmark' | 'viz'; preset_id?: string; exp_id?: string; viz_id?: string }) => void;
}

export const EvolutionView: React.FC<EvolutionViewProps> = ({
  evolution,
  onJumpChapter,
  onJumpCode,
  onRunLabAction,
}) => {
  return (
    <div className="space-y-6 animate-rise">
      <div className="card-paper p-5">
        <div className="inline-flex items-center gap-1.5 text-xs font-semibold px-2.5 py-0.5 rounded-full bg-[var(--action-subtle)] text-[var(--action)] mb-2">
          <GitBranch className="w-3.5 h-3.5" /> 架构演进预测 × 408 数据结构全周期咬合
        </div>
        <h1 className="text-xl font-bold text-[var(--text)] m-0">
          D.I.O Lab 未来发展预测（v1.2.3 → v1.3 → v1.4 → v2.0）
        </h1>
        <p className="text-xs text-[var(--text-muted)] m-0 mt-1">
          每一项架构修补都不是空想——全部源自当前真实代码中的客观性能瓶颈，以及知幻（Graphify / 长文库）与老师科研样本扩张后的必然演进方向！
        </p>

        {/* 4 Stage Timeline */}
        <div className="grid sm:grid-cols-2 xl:grid-cols-4 gap-3 mt-4">
          {evolution.stages.map((st, idx) => (
            <div
              key={st.version}
              className={`p-4 rounded-xl border flex flex-col justify-between gap-2.5 ${
                st.status === 'live'
                  ? 'bg-[var(--dio-mint-tint)]/55 border-[var(--dio-mint)]'
                  : 'bg-[var(--surface-sunken)]/55 border-[var(--divider)]'
              }`}
            >
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="mono font-bold text-sm text-[var(--action)]">{st.version}</span>
                  <span className="text-[10.5px] px-2 py-0.5 rounded-full bg-[var(--surface)] border border-[var(--divider)] font-semibold">
                    {st.badge}
                  </span>
                </div>
                <div className="font-bold text-xs text-[var(--text)]">{st.title}</div>
                <p className="text-[11.5px] text-[var(--text-secondary)] m-0 leading-relaxed">{st.summary}</p>
              </div>
              <ul className="m-0 pl-4 space-y-1 text-[11px] text-[var(--text-muted)]">
                {st.highlights.map((h, hi) => (
                  <li key={hi}>{h}</li>
                ))}
              </ul>
              {idx < evolution.stages.length - 1 && (
                <div className="text-[10px] text-[var(--action)] font-semibold flex items-center gap-1 pt-1">
                  演进至下一阶段 <ArrowRight className="w-3 h-3" />
                </div>
              )}
            </div>
          ))}
        </div>
      </div>

      {/* 6 Predicted Repairs */}
      <div className="space-y-3">
        <h2 className="text-base font-bold text-[var(--text)] m-0 flex items-center gap-2">
          <Sparkles className="w-4 h-4 text-[var(--dio-amber)]" /> 6 大预测架构修补逐项拆解（直连源码与实验台实证）
        </h2>
        <div className="grid lg:grid-cols-2 gap-4">
          {evolution.repairs.map((rep) => (
            <article key={rep.id} className="card-paper p-4 flex flex-col justify-between gap-3">
              <div className="space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="mono text-xs font-bold px-2 py-0.5 rounded bg-[var(--attention-bg)] text-[var(--attention)]">
                    目标版本 {rep.version}
                  </span>
                  <div className="flex gap-1">
                    {rep.chapters.map((cid) => (
                      <button
                        key={cid}
                        type="button"
                        onClick={() => onJumpChapter(cid)}
                        className="text-[11px] px-2 py-0.5 rounded-full bg-[var(--action-subtle)] text-[var(--action)] font-semibold hover:bg-[var(--action)] hover:text-white cursor-pointer transition-colors"
                      >
                        408 第 {cid.replace('ch', '')} 章
                      </button>
                    ))}
                  </div>
                </div>

                <h3 className="text-sm font-bold text-[var(--text)] m-0">{rep.title}</h3>

                <div className="space-y-1.5 text-xs">
                  <div className="p-2.5 rounded-lg bg-[var(--error-bg)]/45 border border-[var(--error)]/20">
                    <strong className="text-[var(--error)]">现状瓶颈：</strong>
                    <span className="text-[var(--text)]">{rep.current_pain}</span>
                  </div>
                  <div className="p-2.5 rounded-lg bg-[var(--surface-sunken)]/70">
                    <strong className="text-[var(--text)]">触发拐点：</strong>
                    <span className="text-[var(--text-secondary)]">{rep.trigger}</span>
                  </div>
                  <div className="p-2.5 rounded-lg bg-[var(--success-bg)]/50 border border-[var(--success)]/20">
                    <strong className="text-[var(--success)]">修补方案：</strong>
                    <span className="text-[var(--text)]">{rep.solution}</span>
                  </div>
                </div>
              </div>

              <div className="pt-2.5 border-t border-[var(--divider)] flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => onJumpCode(rep.code_ref)}
                  className="btn-ghost text-xs px-2.5 py-1.5 inline-flex items-center gap-1"
                >
                  <Code2 className="w-3.5 h-3.5 text-[var(--dio-mint)]" /> 看瓶颈源码 ({rep.code_ref.label})
                </button>
                <button
                  type="button"
                  onClick={() => onRunLabAction(rep.lab_action)}
                  className="btn-primary text-xs px-3 py-1.5 inline-flex items-center gap-1"
                >
                  {rep.lab_action.kind === 'viz' ? (
                    <Cpu className="w-3.5 h-3.5" />
                  ) : (
                    <FlaskConical className="w-3.5 h-3.5" />
                  )}
                  {rep.lab_action.label}
                </button>
              </div>
            </article>
          ))}
        </div>
      </div>
    </div>
  );
};
