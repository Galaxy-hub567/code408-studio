import React, { useMemo, useState } from 'react';
import { Play, RotateCcw, StepForward } from 'lucide-react';
import { MathText } from '../MathText';

const SAMPLE_CARDS = [
  { key: 'blog:adhd-intro', title: 'ADHD 是什么：大脑的专注节拍器', status: 'published', type: 'blog', hits: 3, words: 3200 },
  { key: 'blog:draft-new', title: '专注力训练草稿（未发布）', status: 'draft', type: 'blog', hits: 2, words: 1800 },
  { key: 'video:neuro-2min', title: '2 分钟神经科学：多巴胺通路', status: 'published', type: 'video', hits: 0, words: 140 },
  { key: 'blog:focus-timer', title: '为什么视觉计时器能挽救专注力', status: 'published', type: 'blog', hits: 5, words: 4100 },
  { key: 'app:forest', title: '外部工具：种树防分心应用', status: 'published', type: 'app', hits: 1, words: 120 },
];

export const Ch1ComplexityViz: React.FC = () => {
  const [nDocs, setNDocs] = useState(59);
  const [avgLen, setAvgLen] = useState(2200);
  const [step, setStep] = useState(-1);

  const publishedCards = useMemo(() => SAMPLE_CARDS.filter((c) => c.status === 'published'), []);

  const ops = useMemo(() => {
    const scanOps = Math.round(nDocs * avgLen + nDocs * Math.log2(Math.max(2, nDocs)) * 4);
    const indexOps = Math.round(Math.log2(Math.max(2, nDocs)) * 6 + 6 * 20);
    const ratio = Math.max(1, Math.round(scanOps / Math.max(1, indexOps)));
    return { scanOps, indexOps, ratio };
  }, [nDocs, avgLen]);

  return (
    <div className="space-y-4">
      {/* Part 1: 5-card step tracer */}
      <div className="p-3.5 rounded-xl bg-[var(--surface-sunken)] border border-[var(--divider)]">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
          <div>
            <div className="text-xs font-bold text-[var(--text)]">
              实景手算：<code className="mono text-[11px] px-1.5 py-0.5 rounded bg-[var(--surface)] border border-[var(--divider)] text-[var(--action)]">search_catalog(q="专注", limit=1)</code> 的真实检查轨迹
            </div>
            <div className="text-[11px] text-[var(--text-muted)]">
              只返回第 1 名，但 Python 依然逐条扫完所有已发布卡片（草稿在 SQL 层已被排除）
            </div>
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setStep((s) => (s < publishedCards.length ? s + 1 : publishedCards.length))}
              className="btn-primary text-xs px-2.5 py-1 inline-flex items-center gap-1"
            >
              <StepForward className="w-3.5 h-3.5" /> {step < 0 ? '开始单步追踪' : step < publishedCards.length ? '检查下一条' : '已完成'}
            </button>
            <button
              type="button"
              onClick={() => setStep(-1)}
              className="btn-ghost text-xs px-2 py-1 inline-flex items-center gap-1"
            >
              <RotateCcw className="w-3.5 h-3.5" /> 重置
            </button>
          </div>
        </div>

        <div className="grid gap-1.5">
          {SAMPLE_CARDS.map((card) => {
            const pubIdx = publishedCards.findIndex((p) => p.key === card.key);
            const isDraft = card.status === 'draft';
            const isCurrent = !isDraft && pubIdx === step;
            const isChecked = !isDraft && pubIdx < step;
            const isWinner = step >= publishedCards.length && card.key === 'blog:focus-timer';

            return (
              <div
                key={card.key}
                className={`px-3 py-2 rounded-lg border text-xs flex flex-wrap items-center justify-between gap-2 transition-all ${
                  isDraft
                    ? 'opacity-45 bg-[var(--surface)] border-dashed border-[var(--divider)]'
                    : isWinner
                      ? 'bg-[var(--success-bg)] border-[var(--success)] font-semibold'
                      : isCurrent
                        ? 'bg-[var(--action-subtle)] border-[var(--action)] ring-1 ring-[var(--action)]'
                        : isChecked
                          ? 'bg-[var(--surface)] border-[var(--divider)]'
                          : 'bg-[var(--surface)] border-[var(--divider)]/70'
                }`}
              >
                <div className="flex items-center gap-2 min-w-0">
                  <span className="mono text-[11px] px-1.5 py-0.5 rounded bg-[var(--surface-sunken)] text-[var(--text-muted)]">
                    {card.key}
                  </span>
                  <span className="truncate text-[var(--text)]">{card.title}</span>
                </div>
                <div className="flex items-center gap-2 shrink-0 num">
                  <span className="text-[11px] text-[var(--text-muted)]">{card.words} 字</span>
                  {isDraft ? (
                    <span className="px-1.5 py-0.5 rounded text-[10px] bg-[var(--surface-sunken)] text-[var(--text-muted)]">
                      SQL 阶段跳过草稿
                    </span>
                  ) : isWinner ? (
                    <span className="px-2 py-0.5 rounded text-[10px] bg-[var(--success)] text-white">
                      ★ 排序第 1 名返回
                    </span>
                  ) : isCurrent ? (
                    <span className="px-2 py-0.5 rounded text-[10px] bg-[var(--action)] text-white">
                      正在扫描正文 (命中 {card.hits} 次)
                    </span>
                  ) : isChecked ? (
                    <span className="px-1.5 py-0.5 rounded text-[10px] bg-[var(--dio-mint-tint)] text-[var(--dio-mint-deep)]">
                      已扫完 · 命中 {card.hits}
                    </span>
                  ) : (
                    <span className="text-[10px] text-[var(--text-muted)]">等待扫描</span>
                  )}
                </div>
              </div>
            );
          })}
        </div>

        <div className="mt-2.5 text-xs text-[var(--text-secondary)] flex flex-wrap items-center justify-between gap-2">
          <span>
            已扫描字符数：<strong className="num text-[var(--action)]">
              {publishedCards.slice(0, Math.max(0, Math.min(step + 1, publishedCards.length))).reduce((a, b) => a + b.words, 0).toLocaleString()}
            </strong>{' '}
            字
          </span>
          <span>
            {step >= publishedCards.length
              ? '结论：即使 limit=1 只返回 1 张卡，也已扫完全部 4 条已发布记录 → O(N·L + N log N)！'
              : '点击「检查下一条」体会 CPU 如何逐篇扫描正文。'}
          </span>
        </div>
      </div>

      {/* Part 2: Interactive Growth Slider */}
      <div className="p-3.5 rounded-xl bg-[var(--surface)] border border-[var(--divider)] space-y-3">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-bold text-[var(--text)] flex items-center gap-1.5">
            <Play className="w-3.5 h-3.5 text-[var(--action)]" /> 规模拐点模拟器：拖动 N 看何时必须修补架构
          </span>
          <span className="text-xs font-semibold px-2 py-0.5 rounded-full bg-[var(--attention-bg)] text-[var(--attention)] num">
            性能差距约 {ops.ratio.toLocaleString()}×
          </span>
        </div>

        <div className="grid sm:grid-cols-2 gap-3 text-xs">
          <label className="block">
            <div className="flex justify-between mb-1">
              <span className="text-[var(--text-secondary)]">站点文章/资源总数 N</span>
              <strong className="num text-[var(--action)]">{nDocs} 条 {nDocs === 59 ? '(当前 v1.2.3)' : nDocs >= 500 ? '(未来 v1.4+)' : ''}</strong>
            </div>
            <input
              type="range"
              min={10}
              max={1500}
              step={10}
              value={nDocs}
              onChange={(e) => setNDocs(Number(e.target.value))}
              className="w-full accent-[var(--action)] cursor-pointer"
            />
          </label>
          <label className="block">
            <div className="flex justify-between mb-1">
              <span className="text-[var(--text-secondary)]">单篇平均正文长度 L</span>
              <strong className="num text-[var(--action)]">{avgLen} 字</strong>
            </div>
            <input
              type="range"
              min={200}
              max={6000}
              step={200}
              value={avgLen}
              onChange={(e) => setAvgLen(Number(e.target.value))}
              className="w-full accent-[var(--action)] cursor-pointer"
            />
          </label>
        </div>

        <div className="space-y-2 pt-1">
          <div>
            <div className="flex justify-between text-xs mb-1">
              <span>现状 v1.2.3（内存全扫 + 排序）<MathText text="$O(N\cdot L + N\log N)$" /></span>
              <span className="mono font-semibold text-[var(--error)] num">{ops.scanOps.toLocaleString()} 次基本操作</span>
            </div>
            <div className="h-2.5 rounded-full bg-[var(--surface-sunken)] overflow-hidden">
              <div
                className="h-full rounded-full bg-[var(--dio-coral)] transition-all duration-200"
                style={{ width: `${Math.min(100, Math.max(8, (ops.scanOps / 5000000) * 100))}%` }}
              />
            </div>
          </div>
          <div>
            <div className="flex justify-between text-xs mb-1">
              <span>v1.3/v1.4 修补（B+ 树索引下推 / 倒排索引）<MathText text="$O(\log_m N + K)$" /></span>
              <span className="mono font-semibold text-[var(--success)] num">{ops.indexOps.toLocaleString()} 次基本操作</span>
            </div>
            <div className="h-2.5 rounded-full bg-[var(--surface-sunken)] overflow-hidden">
              <div
                className="h-full rounded-full bg-[var(--dio-mint)] transition-all duration-200"
                style={{ width: `${Math.min(100, Math.max(2, (ops.indexOps / Math.max(1, ops.scanOps)) * 100))}%` }}
              />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
