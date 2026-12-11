import React, { useMemo, useState } from 'react';
import { RotateCcw, StepForward } from 'lucide-react';

interface GNode {
  id: string;
  label: string;
  x: number;
  y: number;
}

const NODES: GNode[] = [
  { id: 'index', label: 'index.html', x: 70, y: 95 },
  { id: 'res', label: 'resources.html', x: 195, y: 42 },
  { id: 'blog', label: 'blog.html', x: 195, y: 150 },
  { id: 'css', label: 'style.css', x: 325, y: 95 },
  { id: 'img', label: 'cover.webp', x: 435, y: 95 },
];

const EDGES: Array<[string, string, boolean?]> = [
  ['index', 'res'],
  ['index', 'blog'],
  ['res', 'index', true], // cycle back!
  ['res', 'css'],
  ['blog', 'css'],
  ['css', 'img'],
];

const ADJ: Record<string, string[]> = {
  index: ['res', 'blog'],
  res: ['index', 'css'],
  blog: ['css'],
  css: ['img'],
  img: [],
};

interface BfsFrame {
  current: string | null;
  queue: string[];
  seen: string[];
  dupPushCount: number;
  note: string;
}

function buildBfsFrames(markOnEnqueue: boolean): BfsFrame[] {
  const frames: BfsFrame[] = [];
  const queue: string[] = ['index'];
  const seen = new Set<string>(markOnEnqueue ? ['index'] : []);
  const enqueuedCounts: Record<string, number> = { index: 1 };
  let dupPush = 0;

  frames.push({
    current: null,
    queue: [...queue],
    seen: [...seen],
    dupPushCount: 0,
    note: markOnEnqueue
      ? '【408 标准入队标记】初始 index.html 入队并立刻写入 seen'
      : '【项目现状出队标记】初始 index.html 入队，此时 seen 仍为空',
  });

  while (queue.length > 0) {
    const u = queue.shift()!;
    if (!markOnEnqueue) {
      if (seen.has(u)) {
        frames.push({
          current: u,
          queue: [...queue],
          seen: [...seen],
          dupPushCount: dupPush,
          note: `出队 ${u}，但发现已在 seen 中 → 跳过（说明刚才被重复入队浪费了 1 次队列槽位！）`,
        });
        continue;
      }
      seen.add(u);
    }

    const pushed: string[] = [];
    const skipped: string[] = [];
    for (const v of ADJ[u] || []) {
      if (seen.has(v)) {
        skipped.push(v);
      } else {
        if (markOnEnqueue) seen.add(v);
        queue.push(v);
        enqueuedCounts[v] = (enqueuedCounts[v] || 0) + 1;
        if (enqueuedCounts[v] > 1) dupPush += 1;
        pushed.push(v);
      }
    }

    frames.push({
      current: u,
      queue: [...queue],
      seen: [...seen],
      dupPushCount: dupPush,
      note:
        `处理 ${u}：新入队 [${pushed.join(', ') || '无'}]` +
        (skipped.length ? `；跳过已见 [${skipped.join(', ')}]（成功破环！）` : ''),
    });
  }

  return frames;
}

export const Ch6GraphBfsViz: React.FC = () => {
  const [markOnEnqueue, setMarkOnEnqueue] = useState(false);
  const [step, setStep] = useState(0);

  const frames = useMemo(() => buildBfsFrames(markOnEnqueue), [markOnEnqueue]);
  const cur = frames[Math.min(step, frames.length - 1)];
  const nodeMap = Object.fromEntries(NODES.map((n) => [n.id, n]));

  return (
    <div className="space-y-3">
      <div className="p-3.5 rounded-xl bg-[var(--surface-sunken)] border border-[var(--divider)] space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <div className="text-xs font-bold text-[var(--text)]">
              sync_v12_frontend.py 有向有环图 BFS 对比实验室（408 神坑现场！）
            </div>
            <div className="text-[11px] text-[var(--text-muted)]">
              注意看 resources.html 和 blog.html 同时指向 style.css 时，队列里 style.css 出现了几次！
            </div>
          </div>
          <div className="flex gap-1.5">
            <button
              type="button"
              onClick={() => {
                setMarkOnEnqueue(false);
                setStep(0);
              }}
              className={`text-[11px] px-2.5 py-1 rounded-lg cursor-pointer ${!markOnEnqueue ? 'btn-primary' : 'btn-ghost'}`}
            >
              出队才记 seen（项目现状）
            </button>
            <button
              type="button"
              onClick={() => {
                setMarkOnEnqueue(true);
                setStep(0);
              }}
              className={`text-[11px] px-2.5 py-1 rounded-lg cursor-pointer ${markOnEnqueue ? 'btn-primary' : 'btn-ghost'}`}
            >
              入队即记 seen（408 标准）
            </button>
          </div>
        </div>

        {/* SVG Directed Cyclic Graph */}
        <div className="rounded-xl bg-[var(--surface)] border border-[var(--divider)] p-2 overflow-x-auto">
          <svg viewBox="0 0 500 195" className="w-full min-w-[440px] h-auto">
            <defs>
              <marker id="arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
                <path d="M 0 1 L 10 5 L 0 9 z" fill="var(--control-border)" />
              </marker>
              <marker id="arrow-red" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
                <path d="M 0 1 L 10 5 L 0 9 z" fill="var(--error)" />
              </marker>
            </defs>
            {EDGES.map(([u, v, isCycle], i) => {
              const a = nodeMap[u];
              const b = nodeMap[v];
              if (isCycle) {
                return (
                  <g key={i}>
                    <path
                      d={`M ${a.x - 14} ${a.y - 16} Q 115 10 ${b.x - 4} ${b.y - 22}`}
                      fill="none"
                      stroke="var(--error)"
                      strokeWidth="2"
                      strokeDasharray="5 3"
                      markerEnd="url(#arrow-red)"
                    />
                    <text x="115" y="18" fontSize="10" fill="var(--error)" fontWeight="600" textAnchor="middle">
                      有向回环!
                    </text>
                  </g>
                );
              }
              const dx = b.x - a.x;
              const dy = b.y - a.y;
              const len = Math.hypot(dx, dy) || 1;
              const sx = a.x + (dx / len) * 32;
              const sy = a.y + (dy / len) * 20;
              const ex = b.x - (dx / len) * 36;
              const ey = b.y - (dy / len) * 22;
              return (
                <line
                  key={i}
                  x1={sx}
                  y1={sy}
                  x2={ex}
                  y2={ey}
                  stroke="var(--control-border)"
                  strokeWidth="2"
                  markerEnd="url(#arrow)"
                />
              );
            })}
            {NODES.map((n) => {
              const isCur = cur.current === n.id;
              const isSeen = cur.seen.includes(n.id);
              const inQ = cur.queue.includes(n.id);
              return (
                <g key={n.id}>
                  <rect
                    x={n.x - 44}
                    y={n.y - 18}
                    width={88}
                    height={36}
                    rx={10}
                    fill={
                      isCur
                        ? 'var(--action)'
                        : isSeen
                          ? 'var(--dio-mint-tint)'
                          : inQ
                            ? 'var(--attention-bg)'
                            : 'var(--surface-sunken)'
                    }
                    stroke={
                      isCur
                        ? 'var(--action)'
                        : isSeen
                          ? 'var(--dio-mint)'
                          : inQ
                            ? 'var(--attention)'
                            : 'var(--control-border)'
                    }
                    strokeWidth={isCur ? 2.5 : 1.5}
                  />
                  <text
                    x={n.x}
                    y={n.y + 4}
                    textAnchor="middle"
                    fontSize="11"
                    fontWeight="600"
                    fill={isCur ? '#FFFFFF' : 'var(--text)'}
                  >
                    {n.label}
                  </text>
                </g>
              );
            })}
          </svg>
        </div>

        <div className="grid sm:grid-cols-3 gap-2 text-xs">
          <div className="p-2.5 rounded-lg bg-[var(--surface)] border border-[var(--divider)]">
            <div className="text-[10px] text-[var(--text-muted)]">当前队列 queue (FIFO)</div>
            <div className="mono font-semibold mt-1 text-[var(--action)]">
              [{cur.queue.join(', ')}]
            </div>
          </div>
          <div className="p-2.5 rounded-lg bg-[var(--surface)] border border-[var(--divider)]">
            <div className="text-[10px] text-[var(--text-muted)]">已标记集合 seen</div>
            <div className="mono font-semibold mt-1 text-[var(--success)]">
              {'{' + cur.seen.join(', ') + '}'}
            </div>
          </div>
          <div className="p-2.5 rounded-lg bg-[var(--surface)] border border-[var(--divider)]">
            <div className="text-[10px] text-[var(--text-muted)]">重复入队浪费次数</div>
            <div className={`text-base font-bold num mt-0.5 ${cur.dupPushCount > 0 ? 'text-[var(--error)]' : 'text-[var(--success)]'}`}>
              {cur.dupPushCount} 次
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-xs text-[var(--text)] font-medium">{cur.note}</span>
          <div className="flex gap-1.5 shrink-0">
            <button
              type="button"
              disabled={step <= 0}
              onClick={() => setStep((s) => Math.max(0, s - 1))}
              className="btn-ghost text-xs px-2.5 py-1"
            >
              上一步
            </button>
            <button
              type="button"
              disabled={step >= frames.length - 1}
              onClick={() => setStep((s) => Math.min(frames.length - 1, s + 1))}
              className="btn-primary text-xs px-2.5 py-1 inline-flex items-center gap-1"
            >
              <StepForward className="w-3.5 h-3.5" /> 下一步 ({step + 1}/{frames.length})
            </button>
            <button type="button" onClick={() => setStep(0)} className="btn-ghost text-xs px-2 py-1 inline-flex items-center gap-1">
              <RotateCcw className="w-3.5 h-3.5" /> 重置
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
