import React, { useState } from 'react';
import { Database, ArrowRight } from 'lucide-react';

type QueryCase = 'prefix_hit' | 'broken_prefix' | 'like_scan';

const LEAVES = [
  { id: 'L1', status: 'draft', type: 'blog', sort: 10, key: 'blog:draft-1' },
  { id: 'L2', status: 'published', type: 'app', sort: 10, key: 'app:forest' },
  { id: 'L3', status: 'published', type: 'blog', sort: 10, key: 'blog:adhd-intro' },
  { id: 'L4', status: 'published', type: 'blog', sort: 20, key: 'blog:dopamine' },
  { id: 'L5', status: 'published', type: 'blog', sort: 30, key: 'blog:timer' },
  { id: 'L6', status: 'published', type: 'video', sort: 10, key: 'video:2min' },
];

export const Ch7BPlusIndexViz: React.FC = () => {
  const [qCase, setQCase] = useState<QueryCase>('prefix_hit');

  const info = {
    prefix_hit: {
      sql: "WHERE status='published' AND type='blog' ORDER BY sort_order",
      plan: 'SEARCH catalog_items USING INDEX ix_catalog_status_type_sort (免排序!)',
      io: '仅 2 次树路由 + 顺叶子链表读 3 条',
      hitIds: ['L3', 'L4', 'L5'],
      rootHit: true,
      branchHit: 'mid',
      isScan: false,
      explain: '完美命中复合索引 (status, type, sort_order) 最左前缀！从根节点 2 步直达首个 (published, blog, 10)，顺着叶子双向链表连续拿完 3 条，连排序都省了！',
    },
    broken_prefix: {
      sql: 'WHERE sort_order = 10   -- 跳过了最左列 status 和 type！',
      plan: 'SCAN catalog_items (或回退单独 sort_order 索引回表)',
      io: '打破复合索引最左前缀，无法走 (status, type, sort_order) 树路由',
      hitIds: ['L1', 'L2', 'L3', 'L6'],
      rootHit: false,
      branchHit: 'none',
      isScan: true,
      explain: '看叶子层就知道为什么会失效：sort_order=10 的记录散落在 draft、app、blog、video 各个角落，在复合索引里根本不连续！必须从最左列开始匹配！',
    },
    like_scan: {
      sql: "WHERE summary LIKE '%多巴胺%'   -- 前导通配符 %",
      plan: 'SCAN catalog_items (全表 O(N) 逐行扫描)',
      io: '必须读完全部 6/6 条（未来 10 万条即扫 10 万行！）',
      hitIds: ['L4'],
      rootHit: false,
      branchHit: 'none',
      isScan: true,
      explain: 'B+ 树按前缀字典序组织，LIKE "%多巴胺%" 开头不确定，无法决定往左子树还是右子树走，只能全表 SCAN——这就是 v1.4 引入倒排索引的原因！',
    },
  }[qCase];

  return (
    <div className="space-y-3">
      <div className="p-3.5 rounded-xl bg-[var(--surface-sunken)] border border-[var(--divider)] space-y-3">
        <div className="flex flex-wrap gap-1.5">
          {([
            ['prefix_hit', '① 最左前缀命中（最优）'],
            ['broken_prefix', '② 跳过 status 打破最左前缀'],
            ['like_scan', '③ LIKE "%多巴胺%" 退化全表 SCAN'],
          ] as const).map(([k, label]) => (
            <button
              key={k}
              type="button"
              onClick={() => setQCase(k)}
              className={`text-xs px-2.5 py-1.5 rounded-lg cursor-pointer ${qCase === k ? 'btn-primary' : 'btn-ghost'}`}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="p-2.5 rounded-lg bg-[var(--code-bg)] text-[#A5D6FF] mono text-xs">
          SELECT * FROM catalog_items {info.sql}
        </div>

        {/* B+ Tree visual */}
        <div className="p-3 rounded-xl bg-[var(--surface)] border border-[var(--divider)] space-y-3">
          {/* Root */}
          <div className="flex justify-center">
            <div
              className={`px-4 py-1.5 rounded-lg border text-xs mono font-semibold ${
                info.rootHit
                  ? 'bg-[var(--action)] text-white border-[var(--action)]'
                  : 'bg-[var(--surface-sunken)] text-[var(--text-muted)] border-[var(--divider)] opacity-60'
              }`}
            >
              根路由页：[ ("published", "blog", 10) | ("published", "video", 10) ]
            </div>
          </div>

          <div className="text-center text-[11px] text-[var(--text-muted)]">
            {info.isScan
              ? '❌ 无法走根路由二分下探 → 退化为逐叶全表扫描 O(N)'
              : '↓ 沿索引键比较 1 次直接路由至中间子树叶子起点（非叶结点不存正文，树极矮！）'}
          </div>

          {/* Leaves linked list */}
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
            {LEAVES.map((leaf, i) => {
              const hit = info.hitIds.includes(leaf.id);
              const scanned = info.isScan;
              return (
                <React.Fragment key={leaf.id}>
                  <div
                    className={`p-2 rounded-xl border min-w-[118px] text-[11px] shrink-0 transition-all ${
                      hit && !info.isScan
                        ? 'bg-[var(--success-bg)] border-[var(--success)] ring-2 ring-[var(--success)]/25'
                        : scanned
                          ? hit
                            ? 'bg-[var(--attention-bg)] border-[var(--attention)]'
                            : 'bg-[var(--error-bg)]/50 border-[var(--error)]/40'
                          : 'bg-[var(--surface-sunken)] border-[var(--divider)] opacity-55'
                    }`}
                  >
                    <div className="mono font-bold text-[var(--text)]">
                      ({leaf.status === 'published' ? 'pub' : 'draft'}, {leaf.type}, {leaf.sort})
                    </div>
                    <div className="mono text-[10px] text-[var(--text-muted)] truncate mt-0.5">{leaf.key}</div>
                    <div className="text-[10px] mt-1 font-semibold">
                      {hit && !info.isScan
                        ? '✓ 叶子链命中'
                        : scanned
                          ? hit
                            ? '⚠ 全扫后命中'
                            : '× 被迫白扫'
                          : '未访问（省 I/O）'}
                    </div>
                  </div>
                  {i < LEAVES.length - 1 && <ArrowRight className="w-3.5 h-3.5 text-[var(--text-muted)] shrink-0" />}
                </React.Fragment>
              );
            })}
          </div>
        </div>

        <div className="grid sm:grid-cols-2 gap-2 text-xs">
          <div className="p-2.5 rounded-lg bg-[var(--surface)] border border-[var(--divider)] flex items-center gap-2">
            <Database className={`w-4 h-4 shrink-0 ${info.isScan ? 'text-[var(--error)]' : 'text-[var(--success)]'}`} />
            <div>
              <div className="text-[10px] text-[var(--text-muted)]">SQLite 执行计划</div>
              <div className={`mono font-semibold ${info.isScan ? 'text-[var(--error)]' : 'text-[var(--success)]'}`}>
                {info.plan}
              </div>
            </div>
          </div>
          <div className="p-2.5 rounded-lg bg-[var(--surface)] border border-[var(--divider)]">
            <div className="text-[10px] text-[var(--text-muted)]">I/O 成本</div>
            <div className="font-semibold text-[var(--text)]">{info.io}</div>
          </div>
        </div>

        <div className="text-xs text-[var(--text-secondary)] bg-[var(--surface)] px-3 py-2 rounded-lg border border-[var(--divider)]">
          {info.explain}
        </div>
      </div>
    </div>
  );
};
