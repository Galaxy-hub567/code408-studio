import React, { useMemo, useState } from 'react';
import { RotateCcw, StepForward } from 'lucide-react';

function buildNextArrays(pat: string) {
  const m = pat.length;
  const next = new Array<number>(m + 1).fill(0); // 1-based
  const nextval = new Array<number>(m + 1).fill(0);
  if (m >= 1) next[1] = 0;
  if (m >= 2) next[2] = 1;
  let i = 1;
  let j = 0;
  while (i < m) {
    if (j === 0 || pat[i - 1] === pat[j - 1]) {
      i++;
      j++;
      next[i] = j;
    } else {
      j = next[j];
    }
  }
  if (m >= 1) nextval[1] = 0;
  for (let k = 2; k <= m; k++) {
    if (pat[k - 1] === pat[next[k] - 1]) {
      nextval[k] = nextval[next[k]];
    } else {
      nextval[k] = next[k];
    }
  }
  return { next: next.slice(1), nextval: nextval.slice(1) };
}

interface TraceFrame {
  i: number; // 1-based in S
  j: number; // 1-based in T
  match: boolean;
  note: string;
}

function buildTraces(text: string, pat: string, useKmp: boolean, useNextval: boolean): TraceFrame[] {
  const frames: TraceFrame[] = [];
  if (!text || !pat) return frames;
  const { next, nextval } = buildNextArrays(pat);
  const jmp = useNextval ? nextval : next;
  let i = 1;
  let j = 1;
  let guard = 0;
  while (i <= text.length && j <= pat.length && guard < 120) {
    guard++;
    const same = text[i - 1] === pat[j - 1];
    if (same) {
      frames.push({ i, j, match: true, note: `S[${i}]='${text[i - 1]}' == T[${j}]='${pat[j - 1]}' 匹配成功，i++, j++` });
      i++;
      j++;
    } else {
      if (!useKmp) {
        const nextI = i - j + 2;
        frames.push({
          i,
          j,
          match: false,
          note: `BF 失配！主串指针回退 i: ${i} → ${nextI}，模式串归位 j → 1`,
        });
        i = nextI;
        j = 1;
      } else {
        const nj = jmp[j - 1];
        if (nj === 0) {
          frames.push({
            i,
            j,
            match: false,
            note: `KMP 失配！${useNextval ? 'nextval' : 'next'}[${j}]=0 → 主串 i 前进至 ${i + 1}（绝不回退！），j 置 1`,
          });
          i++;
          j = 1;
        } else {
          frames.push({
            i,
            j,
            match: false,
            note: `KMP 失配！主串 i=${i} 保持原地不动，模式串滑动 j: ${j} → ${nj}`,
          });
          j = nj;
        }
      }
    }
  }
  return frames;
}

const PRESETS = [
  { label: '严书经典 abaabcac', s: 'ababcabcacbab', t: 'abaabcac' },
  { label: '408 高频 ababaa', s: 'ababababaa', t: 'ababaa' },
  { label: '最坏对比 aaaab', s: 'aaaaaaaaab', t: 'aaaab' },
];

export const Ch4KmpSearchViz: React.FC = () => {
  const [text, setText] = useState(PRESETS[0].s);
  const [pat, setPat] = useState(PRESETS[0].t);
  const [algo, setAlgo] = useState<'bf' | 'kmp' | 'kmp_val'>('kmp_val');
  const [stepIdx, setStepIdx] = useState(0);

  const { next, nextval } = useMemo(() => buildNextArrays(pat), [pat]);
  const bfCount = useMemo(() => buildTraces(text, pat, false, false).length, [text, pat]);
  const kmpCount = useMemo(() => buildTraces(text, pat, true, false).length, [text, pat]);
  const kmpValCount = useMemo(() => buildTraces(text, pat, true, true).length, [text, pat]);

  const frames = useMemo(
    () => buildTraces(text, pat, algo !== 'bf', algo === 'kmp_val'),
    [text, pat, algo]
  );
  const cur = frames[Math.min(stepIdx, Math.max(0, frames.length - 1))];
  const alignOffset = cur ? cur.i - cur.j : 0;

  return (
    <div className="space-y-3.5">
      <div className="p-3.5 rounded-xl bg-[var(--surface-sunken)] border border-[var(--divider)] space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap gap-1.5">
            {PRESETS.map((p) => (
              <button
                key={p.label}
                type="button"
                onClick={() => {
                  setText(p.s);
                  setPat(p.t);
                  setStepIdx(0);
                }}
                className="btn-ghost text-[11px] px-2.5 py-1"
              >
                {p.label}
              </button>
            ))}
          </div>
          <div className="flex gap-1">
            {(['bf', 'kmp', 'kmp_val'] as const).map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => {
                  setAlgo(m);
                  setStepIdx(0);
                }}
                className={`text-[11px] px-2.5 py-1 rounded-lg cursor-pointer ${
                  algo === m ? 'btn-primary' : 'btn-ghost'
                }`}
              >
                {m === 'bf' ? `朴素 BF (${bfCount}步)` : m === 'kmp' ? `KMP next (${kmpCount}步)` : `KMP nextval (${kmpValCount}步)`}
              </button>
            ))}
          </div>
        </div>

        <div className="grid sm:grid-cols-2 gap-2 text-xs">
          <label className="flex items-center gap-2">
            <span className="shrink-0 text-[var(--text-muted)]">主串 S:</span>
            <input
              value={text}
              onChange={(e) => {
                setText(e.target.value.slice(0, 20));
                setStepIdx(0);
              }}
              className="mono w-full px-2.5 py-1 rounded-lg border border-[var(--divider)] bg-[var(--surface)]"
            />
          </label>
          <label className="flex items-center gap-2">
            <span className="shrink-0 text-[var(--text-muted)]">模式串 T:</span>
            <input
              value={pat}
              onChange={(e) => {
                setPat(e.target.value.slice(0, 12));
                setStepIdx(0);
              }}
              className="mono w-full px-2.5 py-1 rounded-lg border border-[var(--divider)] bg-[var(--surface)]"
            />
          </label>
        </div>

        {/* next & nextval 1-based table */}
        {pat.length > 0 && (
          <div className="overflow-x-auto">
            <table className="w-full text-center border-collapse mono text-xs bg-[var(--surface)] rounded-lg overflow-hidden">
              <thead>
                <tr className="bg-[var(--surface-sunken)] text-[var(--text-muted)]">
                  <th className="p-1.5 border border-[var(--divider)] text-left font-sans">1-based 位序 j</th>
                  {pat.split('').map((_, idx) => (
                    <th key={idx} className="p-1.5 border border-[var(--divider)]">{idx + 1}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td className="p-1.5 border border-[var(--divider)] text-left font-sans font-semibold">模式串 T[j]</td>
                  {pat.split('').map((ch, idx) => (
                    <td key={idx} className="p-1.5 border border-[var(--divider)] font-bold text-[var(--action)]">{ch}</td>
                  ))}
                </tr>
                <tr>
                  <td className="p-1.5 border border-[var(--divider)] text-left font-sans">next[j]</td>
                  {next.map((v, idx) => (
                    <td key={idx} className="p-1.5 border border-[var(--divider)]">{v}</td>
                  ))}
                </tr>
                <tr>
                  <td className="p-1.5 border border-[var(--divider)] text-left font-sans font-semibold text-[var(--dio-mint-deep)]">nextval[j]</td>
                  {nextval.map((v, idx) => (
                    <td
                      key={idx}
                      className={`p-1.5 border border-[var(--divider)] font-semibold ${
                        v !== next[idx] ? 'bg-[var(--dio-mint-tint)] text-[var(--dio-mint-deep)]' : ''
                      }`}
                    >
                      {v}
                    </td>
                  ))}
                </tr>
              </tbody>
            </table>
          </div>
        )}

        {/* Character alignment tape */}
        {cur && (
          <div className="p-3 rounded-xl bg-[var(--surface)] border border-[var(--divider)] space-y-2 overflow-x-auto">
            <div className="flex items-center gap-1 mono text-xs">
              <span className="w-10 text-[var(--text-muted)] shrink-0">S:</span>
              {text.split('').map((ch, idx) => {
                const isCur = idx + 1 === cur.i;
                const matchedPrefix = idx + 1 >= cur.i - cur.j + 1 && idx + 1 < cur.i;
                return (
                  <div
                    key={idx}
                    className={`w-7 h-8 flex flex-col items-center justify-center rounded border shrink-0 ${
                      isCur
                        ? cur.match
                          ? 'bg-[var(--success-bg)] border-[var(--success)] text-[var(--success)] font-bold'
                          : 'bg-[var(--error-bg)] border-[var(--error)] text-[var(--error)] font-bold'
                        : matchedPrefix
                          ? 'bg-[var(--action-subtle)] border-[var(--action)]/40 text-[var(--action)]'
                          : 'bg-[var(--surface-sunken)] border-[var(--divider)]'
                    }`}
                  >
                    <span>{ch}</span>
                    <span className="text-[9px] opacity-60">{idx + 1}</span>
                  </div>
                );
              })}
            </div>
            <div className="flex items-center gap-1 mono text-xs">
              <span className="w-10 text-[var(--text-muted)] shrink-0">T:</span>
              {Array.from({ length: Math.max(0, alignOffset) }).map((_, sp) => (
                <div key={`sp-${sp}`} className="w-7 h-8 shrink-0" />
              ))}
              {pat.split('').map((ch, idx) => {
                const isCur = idx + 1 === cur.j;
                const matchedPrefix = idx + 1 < cur.j;
                return (
                  <div
                    key={idx}
                    className={`w-7 h-8 flex flex-col items-center justify-center rounded border shrink-0 ${
                      isCur
                        ? cur.match
                          ? 'bg-[var(--success)] text-white border-[var(--success)] font-bold'
                          : 'bg-[var(--error)] text-white border-[var(--error)] font-bold'
                        : matchedPrefix
                          ? 'bg-[var(--action-subtle)] border-[var(--action)]/40 text-[var(--action)]'
                          : 'bg-[var(--surface-sunken)] border-[var(--divider)]'
                    }`}
                  >
                    <span>{ch}</span>
                    <span className="text-[9px] opacity-75">{idx + 1}</span>
                  </div>
                );
              })}
            </div>
            <div className="text-xs text-[var(--text)] pt-1 font-medium">{cur.note}</div>
          </div>
        )}

        <div className="flex items-center justify-between gap-2">
          <span className="text-xs text-[var(--text-muted)] num">
            当前比较步数：第 {Math.min(stepIdx + 1, frames.length)} / {frames.length} 步
          </span>
          <div className="flex gap-1.5">
            <button
              type="button"
              disabled={stepIdx <= 0}
              onClick={() => setStepIdx((s) => Math.max(0, s - 1))}
              className="btn-ghost text-xs px-2.5 py-1"
            >
              上一步
            </button>
            <button
              type="button"
              disabled={stepIdx >= frames.length - 1}
              onClick={() => setStepIdx((s) => Math.min(frames.length - 1, s + 1))}
              className="btn-primary text-xs px-2.5 py-1 inline-flex items-center gap-1"
            >
              <StepForward className="w-3.5 h-3.5" /> 下一步
            </button>
            <button type="button" onClick={() => setStepIdx(0)} className="btn-ghost text-xs px-2 py-1 inline-flex items-center gap-1">
              <RotateCcw className="w-3.5 h-3.5" /> 重置
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
