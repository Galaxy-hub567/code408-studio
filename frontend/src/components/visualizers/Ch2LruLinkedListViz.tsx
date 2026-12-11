import React, { useState } from 'react';
import { ArrowLeftRight, Plus, RotateCcw, Trash2 } from 'lucide-react';

interface LruNode {
  ip: string;
  hits: number;
}

const PRESET_IPS = ['10.0.0.1', '10.0.0.8', '10.0.0.3', '192.168.1.9', '172.16.0.4'];

export const Ch2LruLinkedListViz: React.FC = () => {
  const [cap, setCap] = useState(4);
  const [nodes, setNodes] = useState<LruNode[]>([
    { ip: '10.0.0.1', hits: 2 },
    { ip: '10.0.0.8', hits: 1 },
    { ip: '10.0.0.3', hits: 4 },
  ]);
  const [customIp, setCustomIp] = useState('192.168.1.9');
  const [lastHighlight, setLastHighlight] = useState<string>('10.0.0.3');
  const [evictedIp, setEvictedIp] = useState<string | null>(null);
  const [log, setLog] = useState<string[]>([
    '初始：散列表直达 3 个双向链表结点（左端最老，右端最新）',
  ]);

  const accessIp = (ip: string) => {
    const clean = ip.trim();
    if (!clean) return;
    setEvictedIp(null);
    setNodes((prev) => {
      const idx = prev.findIndex((n) => n.ip === clean);
      if (idx >= 0) {
        const target = { ...prev[idx], hits: prev[idx].hits + 1 };
        const next = [...prev.slice(0, idx), ...prev.slice(idx + 1), target];
        setLastHighlight(clean);
        setLog((l) => [
          `命中散列表 "${clean}" → move_to_end() 修改 4 根 prior/next 指针移至队尾（严格 O(1)）`,
          ...l.slice(0, 5),
        ]);
        return next;
      }
      const appended = [...prev, { ip: clean, hits: 1 }];
      if (appended.length > cap) {
        const kicked = appended[0];
        setEvictedIp(kicked.ip);
        setLastHighlight(clean);
        setLog((l) => [
          `新 IP "${clean}" 尾插后超上限 ${cap} → popitem(last=False) 摘掉表头最老 "${kicked.ip}"（严格 O(1)）`,
          ...l.slice(0, 5),
        ]);
        return appended.slice(1);
      }
      setLastHighlight(clean);
      setLog((l) => [
        `新 IP "${clean}" 写入散列表并尾插双向链表（O(1)）`,
        ...l.slice(0, 5),
      ]);
      return appended;
    });
  };

  const reset = () => {
    setNodes([
      { ip: '10.0.0.1', hits: 2 },
      { ip: '10.0.0.8', hits: 1 },
      { ip: '10.0.0.3', hits: 4 },
    ]);
    setLastHighlight('10.0.0.3');
    setEvictedIp(null);
    setLog(['已重置为 3 个初始 IP 结点']);
  };

  return (
    <div className="space-y-3.5">
      <div className="p-3.5 rounded-xl bg-[var(--surface-sunken)] border border-[var(--divider)] space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <div className="text-xs font-bold text-[var(--text)]">
              OrderedDict 底层解剖：散列表（O(1) 定位）+ 双向链表（O(1) 移动/淘汰）
            </div>
            <div className="text-[11px] text-[var(--text-muted)]">
              对应源码：middleware_security.py L129–L146（演示缩小上限 max_tracked_ips = {cap}）
            </div>
          </div>
          <div className="flex items-center gap-2">
            <label className="text-xs flex items-center gap-1.5">
              <span>上限</span>
              <select
                value={cap}
                onChange={(e) => {
                  const nextCap = Number(e.target.value);
                  setCap(nextCap);
                  setNodes((p) => p.slice(-nextCap));
                }}
                className="px-2 py-1 rounded border border-[var(--divider)] bg-[var(--surface)] text-xs"
              >
                <option value={3}>3 槽</option>
                <option value={4}>4 槽</option>
                <option value={5}>5 槽</option>
              </select>
            </label>
            <button type="button" onClick={reset} className="btn-ghost text-xs px-2 py-1 inline-flex items-center gap-1">
              <RotateCcw className="w-3.5 h-3.5" /> 重置
            </button>
          </div>
        </div>

        {/* Action controls */}
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-[11px] text-[var(--text-muted)] mr-1">点击模拟 IP 来访：</span>
          {PRESET_IPS.map((ip) => (
            <button
              key={ip}
              type="button"
              onClick={() => accessIp(ip)}
              className="mono text-[11px] px-2 py-1 rounded-lg bg-[var(--surface)] border border-[var(--divider)] hover:border-[var(--action)] hover:text-[var(--action)] cursor-pointer transition-colors"
            >
              访问 {ip}
            </button>
          ))}
          <form
            className="flex items-center gap-1 ml-auto"
            onSubmit={(e) => {
              e.preventDefault();
              accessIp(customIp);
            }}
          >
            <input
              value={customIp}
              onChange={(e) => setCustomIp(e.target.value)}
              className="mono text-xs w-28 px-2 py-1 rounded-lg border border-[var(--divider)] bg-[var(--surface)]"
              placeholder="自定义 IP"
            />
            <button type="submit" className="btn-primary text-xs px-2.5 py-1 inline-flex items-center gap-1">
              <Plus className="w-3 h-3" /> 触发
            </button>
          </form>
        </div>

        {/* Visual Diagram: Hash Table + Doubly Linked List */}
        <div className="grid md:grid-cols-[190px_1fr] gap-3 items-stretch">
          {/* Hash Map */}
          <div className="p-2.5 rounded-xl bg-[var(--surface)] border border-[var(--divider)]">
            <div className="text-[11px] font-bold text-[var(--dio-sky-deep)] mb-2">
              ① 散列表 dict（O(1) 直达指针）
            </div>
            <div className="space-y-1.5">
              {nodes.map((n, i) => (
                <div
                  key={n.ip}
                  onClick={() => accessIp(n.ip)}
                  className={`px-2 py-1 rounded border text-[11px] mono flex items-center justify-between cursor-pointer ${
                    n.ip === lastHighlight
                      ? 'bg-[var(--action-subtle)] border-[var(--action)] text-[var(--action)] font-semibold'
                      : 'bg-[var(--surface-sunken)] border-[var(--divider)] text-[var(--text-secondary)]'
                  }`}
                >
                  <span>"{n.ip}"</span>
                  <span>→ #{i + 1}</span>
                </div>
              ))}
            </div>
          </div>

          {/* Doubly Linked List */}
          <div className="p-2.5 rounded-xl bg-[var(--surface)] border border-[var(--divider)] flex flex-col justify-between">
            <div className="flex items-center justify-between text-[11px] mb-2">
              <span className="font-bold text-[var(--dio-mint-deep)]">
                ② 双向链表（按活跃度从最老 → 最新排布）
              </span>
              <span className="text-[var(--text-muted)] num">
                {nodes.length} / {cap} 槽位
              </span>
            </div>

            <div className="flex items-center gap-1.5 overflow-x-auto py-3">
              <div className="px-2 py-1.5 rounded border border-dashed border-[var(--error)]/50 bg-[var(--error-bg)] text-[10px] text-[var(--error)] shrink-0 text-center">
                HEAD<br />淘汰口
              </div>
              {nodes.map((n, idx) => (
                <React.Fragment key={n.ip}>
                  <ArrowLeftRight className="w-4 h-4 text-[var(--text-muted)] shrink-0" />
                  <button
                    type="button"
                    onClick={() => accessIp(n.ip)}
                    className={`p-2 rounded-xl border min-w-[104px] text-left cursor-pointer transition-all shrink-0 ${
                      n.ip === lastHighlight
                        ? 'bg-[var(--action-subtle)] border-[var(--action)] ring-2 ring-[var(--action)]/25'
                        : idx === 0
                          ? 'bg-[var(--attention-bg)] border-[var(--attention)]/50'
                          : 'bg-[var(--surface-sunken)] border-[var(--divider)]'
                    }`}
                  >
                    <div className="flex items-center justify-between text-[10px] text-[var(--text-muted)] mb-0.5">
                      <span>#{idx + 1}</span>
                      <span>{idx === 0 ? '最老' : idx === nodes.length - 1 ? '最新' : '活跃'}</span>
                    </div>
                    <div className="mono text-xs font-bold text-[var(--text)]">{n.ip}</div>
                    <div className="text-[10px] text-[var(--text-muted)] mt-0.5 num">访问 {n.hits} 次 · 点我刷新</div>
                  </button>
                </React.Fragment>
              ))}
              <ArrowLeftRight className="w-4 h-4 text-[var(--text-muted)] shrink-0" />
              <div className="px-2 py-1.5 rounded border border-dashed border-[var(--success)]/50 bg-[var(--success-bg)] text-[10px] text-[var(--success)] shrink-0 text-center">
                TAIL<br />新访口
              </div>
            </div>

            {evictedIp && (
              <div className="mt-1 px-2.5 py-1.5 rounded-lg bg-[var(--error-bg)] text-[var(--error)] text-xs flex items-center gap-1.5">
                <Trash2 className="w-3.5 h-3.5 shrink-0" />
                <span>刚刚触发 LRU 淘汰：最老表头 <strong className="mono">{evictedIp}</strong> 已被 O(1) 摘除！</span>
              </div>
            )}
          </div>
        </div>

        {/* Operation Log */}
        <div className="p-2.5 rounded-lg bg-[var(--surface)] border border-[var(--divider)] space-y-1">
          <div className="text-[11px] font-semibold text-[var(--text-muted)]">指针操作日志：</div>
          {log.map((line, i) => (
            <div key={i} className={`text-xs ${i === 0 ? 'text-[var(--text)] font-medium' : 'text-[var(--text-muted)]'}`}>
              • {line}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
