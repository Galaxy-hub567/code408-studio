import React, { useState } from 'react';
import { Clock, Layers, RotateCcw, Send } from 'lucide-react';

const HTML_CASES = [
  {
    name: '合法嵌套（D.I.O 博客正文）',
    tokens: ['<article>', '<h2>', '</h2>', '<p>', '<strong>', '</strong>', '</p>', '</article>'],
  },
  {
    name: '非法交叉闭合（栈顶不匹配！）',
    tokens: ['<article>', '<p>', '<strong>', '</p>', '</strong>', '</article>'],
  },
];

export const Ch3DequeStackViz: React.FC = () => {
  const [subTab, setSubTab] = useState<'deque' | 'stack'>('deque');

  // Deque sliding window state
  const [nowSec, setNowSec] = useState(100);
  const [limit] = useState(3);
  const [windowSec] = useState(60);
  const [bucket, setBucket] = useState<number[]>([25, 38, 89]);
  const [listShiftCount, setListShiftCount] = useState(0);
  const [dequeOpCount, setDequeOpCount] = useState(0);
  const [lastMsg, setLastMsg] = useState('当前时刻 t=100s，红线 cutoff=40s。点「发送请求」体验队头 popleft() 清理过期时间戳！');

  // Stack HTML tag state
  const [htmlCaseIdx, setHtmlCaseIdx] = useState(0);
  const [stackStep, setStackStep] = useState(0);

  const sendRequest = (t: number) => {
    const cutoff = t - windowSec;
    const next = [...bucket];
    let popped = 0;
    let shifts = 0;
    while (next.length > 0 && next[0] <= cutoff) {
      next.shift();
      popped += 1;
      shifts += next.length; // If it were a sequential list, remaining items all shift left!
    }
    setListShiftCount((c) => c + shifts);
    setDequeOpCount((c) => c + popped + 1);

    if (next.length >= limit) {
      setBucket(next);
      setLastMsg(
        `t=${t}s (cutoff=${cutoff}s)：踢掉 ${popped} 条过期记录后仍剩 ${next.length} 条 ≥ 上限 ${limit} → 返回 429 限流拦截！`
      );
      return;
    }
    next.push(t);
    setBucket(next);
    setLastMsg(
      `t=${t}s (cutoff=${cutoff}s)：队头 popleft() 踢掉 ${popped} 条过期项，队尾 append(${t}) 放行！当前窗口 [${next.join(', ')}]`
    );
  };

  // Compute stack state up to stackStep
  const activeHtml = HTML_CASES[htmlCaseIdx];
  const stackHistory = (() => {
    const st: string[] = [];
    let errMsg = '';
    for (let i = 0; i < Math.min(stackStep, activeHtml.tokens.length); i++) {
      const tok = activeHtml.tokens[i];
      if (!tok.startsWith('</')) {
        st.push(tok);
      } else {
        const expectedOpen = '<' + tok.slice(2);
        const top = st[st.length - 1];
        if (top === expectedOpen) {
          st.pop();
        } else {
          errMsg = `第 ${i + 1} 步失配！遇到闭标签 ${tok}，但栈顶是 ${top || '空栈'}，违反后进先出 (LIFO)！`;
          break;
        }
      }
    }
    return { st, errMsg };
  })();

  return (
    <div className="space-y-3">
      <div className="flex gap-1.5">
        <button
          type="button"
          onClick={() => setSubTab('deque')}
          className={`text-xs px-3 py-1.5 rounded-lg font-medium cursor-pointer ${
            subTab === 'deque' ? 'btn-primary' : 'btn-ghost'
          }`}
        >
          ① 队列：deque 60 秒滑窗限流（middleware_security.py）
        </button>
        <button
          type="button"
          onClick={() => setSubTab('stack')}
          className={`text-xs px-3 py-1.5 rounded-lg font-medium cursor-pointer ${
            subTab === 'stack' ? 'btn-primary' : 'btn-ghost'
          }`}
        >
          ② 栈：HTML 标签成对匹配（_ArticleHTMLParser）
        </button>
      </div>

      {subTab === 'deque' ? (
        <div className="p-3.5 rounded-xl bg-[var(--surface-sunken)] border border-[var(--divider)] space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="text-xs">
              <strong className="text-[var(--text)]">规则：窗口 {windowSec}s 最多 {limit} 次请求</strong>
              <span className="ml-2 text-[var(--text-muted)] num">
                当前时间 t = {nowSec}s ｜ 过期红线 cutoff = {nowSec - windowSec}s
              </span>
            </div>
            <button
              type="button"
              onClick={() => {
                setNowSec(100);
                setBucket([25, 38, 89]);
                setListShiftCount(0);
                setDequeOpCount(0);
                setLastMsg('已重置队列为 [25, 38, 89]，时刻 t=100s。');
              }}
              className="btn-ghost text-xs px-2 py-1 inline-flex items-center gap-1"
            >
              <RotateCcw className="w-3.5 h-3.5" /> 重置
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => sendRequest(nowSec)}
              className="btn-primary text-xs px-3 py-1.5 inline-flex items-center gap-1"
            >
              <Send className="w-3.5 h-3.5" /> 在 t={nowSec}s 发起请求
            </button>
            {[5, 15, 30].map((dt) => (
              <button
                key={dt}
                type="button"
                onClick={() => setNowSec((s) => s + dt)}
                className="btn-ghost text-xs px-2.5 py-1.5 inline-flex items-center gap-1"
              >
                <Clock className="w-3.5 h-3.5" /> 时间 +{dt}s
              </button>
            ))}
          </div>

          {/* Queue visual */}
          <div className="p-3 rounded-xl bg-[var(--surface)] border border-[var(--divider)]">
            <div className="flex items-center justify-between text-[11px] text-[var(--text-muted)] mb-2">
              <span>← 队头 popleft() 踢出 ≤ {nowSec - windowSec}s 的旧记录</span>
              <span>队尾 append(now) 入队 →</span>
            </div>
            <div className="flex items-center gap-2 min-h-[58px] overflow-x-auto py-1">
              {bucket.length === 0 ? (
                <div className="text-xs text-[var(--text-muted)]">队列为空</div>
              ) : (
                bucket.map((ts, idx) => {
                  const expired = ts <= nowSec - windowSec;
                  return (
                    <div
                      key={`${ts}-${idx}`}
                      className={`px-3 py-2 rounded-xl border text-center min-w-[78px] num ${
                        expired
                          ? 'bg-[var(--error-bg)] border-[var(--error)]/50 text-[var(--error)] border-dashed'
                          : 'bg-[var(--dio-mint-tint)] border-[var(--dio-mint)]/40 text-[var(--dio-mint-deep)]'
                      }`}
                    >
                      <div className="mono text-sm font-bold">t={ts}s</div>
                      <div className="text-[10px]">{expired ? '已过期待踢' : '窗口内有效'}</div>
                    </div>
                  );
                })
              )}
            </div>
          </div>

          <div className="grid sm:grid-cols-2 gap-2 text-xs">
            <div className="p-2.5 rounded-lg bg-[var(--surface)] border border-[var(--divider)]">
              <div className="text-[var(--text-muted)]">当前队列使用 deque 指针步数</div>
              <div className="text-base font-bold num text-[var(--success)]">{dequeOpCount} 次（每次 O(1)）</div>
            </div>
            <div className="p-2.5 rounded-lg bg-[var(--surface)] border border-[var(--divider)]">
              <div className="text-[var(--text-muted)]">若错用顺序表 list.pop(0) 额外左移次数</div>
              <div className="text-base font-bold num text-[var(--error)]">{listShiftCount} 次元素搬移</div>
            </div>
          </div>

          <div className="text-xs text-[var(--text-secondary)] bg-[var(--surface)] px-3 py-2 rounded-lg border border-[var(--divider)]">
            {lastMsg}
          </div>
        </div>
      ) : (
        <div className="p-3.5 rounded-xl bg-[var(--surface-sunken)] border border-[var(--divider)] space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex gap-1.5">
              {HTML_CASES.map((c, i) => (
                <button
                  key={c.name}
                  type="button"
                  onClick={() => {
                    setHtmlCaseIdx(i);
                    setStackStep(0);
                  }}
                  className={`text-xs px-2.5 py-1 rounded-lg cursor-pointer ${
                    htmlCaseIdx === i ? 'btn-primary' : 'btn-ghost'
                  }`}
                >
                  {c.name}
                </button>
              ))}
            </div>
            <div className="flex gap-1.5">
              <button
                type="button"
                disabled={stackStep >= activeHtml.tokens.length || !!stackHistory.errMsg}
                onClick={() => setStackStep((s) => s + 1)}
                className="btn-primary text-xs px-2.5 py-1"
              >
                读取下一标签 ({stackStep}/{activeHtml.tokens.length})
              </button>
              <button type="button" onClick={() => setStackStep(0)} className="btn-ghost text-xs px-2 py-1">
                重置
              </button>
            </div>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {activeHtml.tokens.map((tok, i) => (
              <span
                key={i}
                className={`mono text-xs px-2 py-1 rounded border ${
                  i === stackStep - 1
                    ? 'bg-[var(--action)] text-white border-[var(--action)] font-bold'
                    : i < stackStep
                      ? 'bg-[var(--surface)] text-[var(--text-muted)] border-[var(--divider)] opacity-60'
                      : 'bg-[var(--surface)] text-[var(--text)] border-[var(--divider)]'
                }`}
              >
                {tok}
              </span>
            ))}
          </div>

          <div className="p-3 rounded-xl bg-[var(--surface)] border border-[var(--divider)]">
            <div className="text-xs font-semibold text-[var(--text-muted)] mb-2 flex items-center gap-1.5">
              <Layers className="w-3.5 h-3.5" /> 当前标签栈（顶部在右，后进先出 LIFO）：
            </div>
            <div className="flex items-center gap-1.5 min-h-[38px]">
              {stackHistory.st.length === 0 ? (
                <span className="text-xs text-[var(--text-muted)]">
                  {stackStep === activeHtml.tokens.length && !stackHistory.errMsg ? '栈空且全部配对成功！✓' : '空栈'}
                </span>
              ) : (
                stackHistory.st.map((item, i) => (
                  <span
                    key={i}
                    className="mono text-xs px-2.5 py-1 rounded-lg bg-[var(--action-subtle)] text-[var(--action)] border border-[var(--action)]/30 font-semibold"
                  >
                    {item}
                  </span>
                ))
              )}
            </div>
            {stackHistory.errMsg && (
              <div className="mt-2 p-2 rounded-lg bg-[var(--error-bg)] text-[var(--error)] text-xs font-medium">
                {stackHistory.errMsg}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
