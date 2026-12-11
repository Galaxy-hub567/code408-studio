import React, { useMemo, useState } from 'react';
import { RotateCcw, StepForward } from 'lucide-react';

const TIE_CARDS = [
  { id: 1, key: 'blog:a-focus', sort_order: 10 },
  { id: 2, key: 'blog:b-dopamine', sort_order: 10 },
  { id: 3, key: 'blog:c-sleep', sort_order: 10 },
  { id: 4, key: 'blog:d-routine', sort_order: 20 },
];

const STREAM_SCORES = [42, 18, 65, 29, 90, 12, 77];

interface HeapFrame {
  incoming: number | null;
  heap: number[];
  action: string;
  kept: boolean;
}

function buildMinHeapTopK(stream: number[], k = 3): HeapFrame[] {
  const frames: HeapFrame[] = [];
  const h: number[] = [];

  const siftUp = (arr: number[], idx: number) => {
    let i = idx;
    while (i > 0) {
      const p = Math.floor((i - 1) / 2);
      if (arr[p] <= arr[i]) break;
      [arr[p], arr[i]] = [arr[i], arr[p]];
      i = p;
    }
  };
  const siftDown = (arr: number[], idx: number) => {
    let i = idx;
    while (true) {
      const l = 2 * i + 1;
      const r = 2 * i + 2;
      let sm = i;
      if (l < arr.length && arr[l] < arr[sm]) sm = l;
      if (r < arr.length && arr[r] < arr[sm]) sm = r;
      if (sm === i) break;
      [arr[i], arr[sm]] = [arr[sm], arr[i]];
      i = sm;
    }
  };

  for (const val of stream) {
    if (h.length < k) {
      h.push(val);
      siftUp(h, h.length - 1);
      frames.push({
        incoming: val,
        heap: [...h],
        kept: true,
        action: `堆未满 (${h.length}/${k}) → 放入 ${val} 并上浮调整，当前守门员(堆顶)=${h[0]}`,
      });
    } else if (val > h[0]) {
      const oldMin = h[0];
      h[0] = val;
      siftDown(h, 0);
      frames.push({
        incoming: val,
        heap: [...h],
        kept: true,
        action: `${val} > 堆顶守门员 ${oldMin}！踢走 ${oldMin}，换入 ${val} 并下滤调整 → 新堆顶=${h[0]}`,
      });
    } else {
      frames.push({
        incoming: val,
        heap: [...h],
        kept: false,
        action: `${val} ≤ 堆顶守门员 ${h[0]} → 直接 O(1) 丢弃，绝不入堆！`,
      });
    }
  }
  return frames;
}

export const Ch8SortHeapViz: React.FC = () => {
  const [tab, setTab] = useState<'heap' | 'pagination'>('heap');
  const [step, setStep] = useState(0);
  const [withTieBreaker, setWithTieBreaker] = useState(false);

  const heapFrames = useMemo(() => buildMinHeapTopK(STREAM_SCORES, 3), []);
  const cur = heapFrames[Math.min(step, heapFrames.length - 1)];

  // Pagination drift simulation
  const page1 = withTieBreaker ? [TIE_CARDS[0], TIE_CARDS[1]] : [TIE_CARDS[0], TIE_CARDS[2]];
  const page2 = withTieBreaker ? [TIE_CARDS[2], TIE_CARDS[3]] : [TIE_CARDS[2], TIE_CARDS[3]];

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-1.5">
        <button type="button" onClick={() => setTab('heap')} className={`text-xs px-3 py-1.5 rounded-lg cursor-pointer ${tab === 'heap' ? 'btn-primary' : 'btn-ghost'}`}>
          ① 小顶堆 Top-3 守门员筛选（services.py v2.0）
        </button>
        <button type="button" onClick={() => setTab('pagination')} className={`text-xs px-3 py-1.5 rounded-lg cursor-pointer ${tab === 'pagination' ? 'btn-primary' : 'btn-ghost'}`}>
          ② 多键稳定排序防分页漂移（catalog.py）
        </button>
      </div>

      {tab === 'heap' ? (
        <div className="p-3.5 rounded-xl bg-[var(--surface-sunken)] border border-[var(--divider)] space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="text-xs">
              <strong className="text-[var(--text)]">流式输入访问量，维护大小 K=3 的小顶堆求最大前 3 名</strong>
            </div>
            <div className="flex gap-1.5">
              <button
                type="button"
                disabled={step >= heapFrames.length - 1}
                onClick={() => setStep((s) => Math.min(heapFrames.length - 1, s + 1))}
                className="btn-primary text-xs px-2.5 py-1 inline-flex items-center gap-1"
              >
                <StepForward className="w-3.5 h-3.5" /> 读下一个数 ({step + 1}/{heapFrames.length})
              </button>
              <button type="button" onClick={() => setStep(0)} className="btn-ghost text-xs px-2 py-1 inline-flex items-center gap-1">
                <RotateCcw className="w-3.5 h-3.5" /> 重置
              </button>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[11px] text-[var(--text-muted)]">数据流：</span>
            {STREAM_SCORES.map((v, i) => (
              <span
                key={i}
                className={`mono text-xs px-2.5 py-1 rounded-lg border num ${
                  i === step
                    ? 'bg-[var(--action)] text-white border-[var(--action)] font-bold'
                    : i < step
                      ? 'bg-[var(--surface)] text-[var(--text-muted)] border-[var(--divider)] opacity-55'
                      : 'bg-[var(--surface)] text-[var(--text)] border-[var(--divider)]'
                }`}
              >
                {v}
              </span>
            ))}
          </div>

          {/* 3-node Min-Heap tree SVG */}
          <div className="grid sm:grid-cols-[240px_1fr] gap-3 items-center">
            <div className="rounded-xl bg-[var(--surface)] border border-[var(--divider)] p-2">
              <svg viewBox="0 0 240 135" className="w-full h-auto">
                {cur.heap.length >= 2 && <line x1="120" y1="32" x2="62" y2="96" stroke="var(--control-border)" strokeWidth="2" />}
                {cur.heap.length >= 3 && <line x1="120" y1="32" x2="178" y2="96" stroke="var(--control-border)" strokeWidth="2" />}
                {[
                  { idx: 0, x: 120, y: 32, tag: '堆顶守门员(最小)' },
                  { idx: 1, x: 62, y: 96, tag: '左子' },
                  { idx: 2, x: 178, y: 96, tag: '右子' },
                ].map((pos) => {
                  const val = cur.heap[pos.idx];
                  if (val === undefined) return null;
                  const isTop = pos.idx === 0;
                  return (
                    <g key={pos.idx}>
                      <circle
                        cx={pos.x}
                        cy={pos.y}
                        r={21}
                        fill={isTop ? 'var(--attention-bg)' : 'var(--dio-mint-tint)'}
                        stroke={isTop ? 'var(--attention)' : 'var(--dio-mint)'}
                        strokeWidth="2.5"
                      />
                      <text x={pos.x} y={pos.y + 5} textAnchor="middle" fontSize="13" fontWeight="700" fill="var(--text)">
                        {val}
                      </text>
                      <text x={pos.x} y={pos.y + 32} textAnchor="middle" fontSize="9.5" fill="var(--text-muted)">
                        {pos.tag}
                      </text>
                    </g>
                  );
                })}
              </svg>
            </div>
            <div className="space-y-2 text-xs">
              <div
                className={`p-3 rounded-xl border font-medium ${
                  cur.kept
                    ? 'bg-[var(--success-bg)] border-[var(--success)]/40 text-[var(--success)]'
                    : 'bg-[var(--surface)] border-[var(--divider)] text-[var(--text-secondary)]'
                }`}
              >
                {cur.action}
              </div>
              <div className="p-2.5 rounded-lg bg-[var(--surface)] border border-[var(--divider)] text-[var(--text-muted)]">
                数组存储形态：<span className="mono font-bold text-[var(--text)]">[{cur.heap.join(', ')}]</span>
                <span className="block mt-1">
                  当前 Top-3 集合：<strong className="text-[var(--action)]">{[...cur.heap].sort((a, b) => b - a).join(' > ')}</strong>
                </span>
              </div>
            </div>
          </div>
        </div>
      ) : (
        <div className="p-3.5 rounded-xl bg-[var(--surface-sunken)] border border-[var(--divider)] space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="text-xs">
              <strong className="text-[var(--text)]">3 张卡片 sort_order 都是 10，每页展示 2 条（limit=2）</strong>
            </div>
            <div className="flex gap-1.5">
              <button
                type="button"
                onClick={() => setWithTieBreaker(false)}
                className={`text-xs px-2.5 py-1 rounded-lg cursor-pointer ${!withTieBreaker ? 'btn-primary' : 'btn-ghost'}`}
              >
                ❌ 仅按 sort_order 排序（分页漂移！）
              </button>
              <button
                type="button"
                onClick={() => setWithTieBreaker(true)}
                className={`text-xs px-2.5 py-1 rounded-lg cursor-pointer ${withTieBreaker ? 'btn-primary' : 'btn-ghost'}`}
              >
                ✓ D.I.O 加上 (key, id) 破平局
              </button>
            </div>
          </div>

          <div className="grid sm:grid-cols-2 gap-3 text-xs">
            <div className="p-3 rounded-xl bg-[var(--surface)] border border-[var(--divider)] space-y-1.5">
              <div className="font-bold text-[var(--action)]">第 1 页 (offset=0, limit=2)</div>
              {page1.map((c) => (
                <div key={c.id} className="px-2.5 py-1.5 rounded bg-[var(--surface-sunken)] mono flex justify-between">
                  <span>{c.key}</span>
                  <span className="text-[var(--text-muted)]">sort={c.sort_order}, id={c.id}</span>
                </div>
              ))}
            </div>
            <div className="p-3 rounded-xl bg-[var(--surface)] border border-[var(--divider)] space-y-1.5">
              <div className="font-bold text-[var(--action)]">第 2 页 (offset=2, limit=2)</div>
              {page2.map((c) => (
                <div
                  key={c.id}
                  className={`px-2.5 py-1.5 rounded mono flex justify-between ${
                    !withTieBreaker && c.id === 3
                      ? 'bg-[var(--error-bg)] text-[var(--error)] border border-[var(--error)]/40 font-bold'
                      : 'bg-[var(--surface-sunken)]'
                  }`}
                >
                  <span>{c.key} {!withTieBreaker && c.id === 3 ? '← 重复出现!' : ''}</span>
                  <span>sort={c.sort_order}, id={c.id}</span>
                </div>
              ))}
            </div>
          </div>

          <div
            className={`p-2.5 rounded-lg text-xs border ${
              withTieBreaker
                ? 'bg-[var(--success-bg)] border-[var(--success)]/35 text-[var(--success)]'
                : 'bg-[var(--error-bg)] border-[var(--error)]/35 text-[var(--error)]'
            }`}
          >
            {withTieBreaker
              ? '✓ 加上唯一键 (key, id) 后全序 100% 唯一：第 1 页 [a, b]，第 2 页 [c, d]，零重复、零丢失！'
              : '⚠ 灾难发生：blog:c-sleep 在第 1 页和第 2 页出现了 2 次，而 blog:b-dopamine 在整个网站凭空消失了！'}
          </div>
        </div>
      )}
    </div>
  );
};
