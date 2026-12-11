import React, { useEffect, useState } from 'react';
import { Database, FlaskConical, Play, Search, Zap } from 'lucide-react';
import { api } from '../api';
import type { BenchmarkResult, ExplainSqlResult, SqlPreset } from '../types';

interface LiveLabViewProps {
  initialAction?: { kind: 'explain_sql' | 'benchmark'; preset_id?: string; exp_id?: string } | null;
  onRefreshOverview: () => void;
  onToast: (msg: string, kind?: 'ok' | 'info' | 'err') => void;
}

export const LiveLabView: React.FC<LiveLabViewProps> = ({ initialAction, onRefreshOverview, onToast }) => {
  const [presets, setPresets] = useState<SqlPreset[]>([]);
  const [dbMeta, setDbMeta] = useState<{ connected: boolean; catalog_rows: number; indexes: Array<{ name: string; sql: string }> } | null>(null);
  const [customSql, setCustomSql] = useState(
    "SELECT id, key, title, sort_order FROM catalog_items WHERE status = 'published' AND type = 'blog' ORDER BY sort_order ASC LIMIT 6"
  );
  const [sqlResult, setSqlResult] = useState<ExplainSqlResult | null>(null);
  const [sqlLoading, setSqlLoading] = useState(false);

  const [searchWord, setSearchWord] = useState('多巴胺');
  const [benchResult, setBenchResult] = useState<BenchmarkResult | null>(null);
  const [benchLoading, setBenchLoading] = useState<string | null>(null);

  useEffect(() => {
    api.getLabPresets().then((res) => {
      setPresets(res.sql_presets);
      setDbMeta(res.db_meta);
    }).catch(() => {});
  }, []);

  useEffect(() => {
    if (!initialAction) return;
    if (initialAction.kind === 'explain_sql' && initialAction.preset_id) {
      runExplain({ preset_id: initialAction.preset_id });
    } else if (initialAction.kind === 'benchmark' && initialAction.exp_id) {
      runBench(initialAction.exp_id);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialAction]);

  const runExplain = async (payload: { preset_id?: string; sql?: string }) => {
    setSqlLoading(true);
    try {
      const res = await api.explainSql(payload);
      setSqlResult(res);
      setCustomSql(res.sql);
      onRefreshOverview();
    } catch (e) {
      onToast(e instanceof Error ? e.message : '执行失败', 'err');
    } finally {
      setSqlLoading(false);
    }
  };

  const runBench = async (exp_id: string, n?: number) => {
    setBenchLoading(exp_id);
    try {
      const res = await api.runBenchmark({ exp_id, n, query: searchWord });
      setBenchResult(res);
      onRefreshOverview();
      onToast(`实测完成：加速约 ${res.speedup}×！`, 'ok');
    } catch (e) {
      onToast(e instanceof Error ? e.message : '基准测试失败', 'err');
    } finally {
      setBenchLoading(null);
    }
  };

  return (
    <div className="space-y-6 animate-rise">
      {/* Header */}
      <div className="card-paper p-5 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-[var(--text)] m-0 flex items-center gap-2">
            <FlaskConical className="w-5 h-5 text-[var(--dio-mint)]" /> 本地实时实验台（真跑你的 dio_v12.db 与 Python 基准！）
          </h1>
          <p className="text-xs text-[var(--text-muted)] m-0 mt-1">
            所有数据库查询严格以 SQLite <code className="mono">mode=ro</code> 只读打开，绝对不会修改你的生产或本地项目库！
          </p>
        </div>
        {dbMeta && (
          <div className="px-3 py-2 rounded-xl bg-[var(--dio-mint-tint)] text-xs text-[var(--dio-mint-deep)] font-semibold flex items-center gap-2">
            <Database className="w-4 h-4" />
            {dbMeta.connected
              ? `已只读挂载 dio_v12.db · catalog_items 共 ${dbMeta.catalog_rows} 行 · ${dbMeta.indexes.length} 个真实索引`
              : '未检测到本地 dio_v12.db'}
          </div>
        )}
      </div>

      {/* SECTION 1: Live EXPLAIN QUERY PLAN */}
      <section className="card-paper p-5 space-y-4">
        <div>
          <h2 className="text-base font-bold text-[var(--text)] m-0 flex items-center gap-2">
            <Database className="w-4 h-4 text-[var(--action)]" /> 实验组 A：真实 SQLite <code className="mono text-xs px-1.5 py-0.5 rounded bg-[var(--surface-sunken)]">EXPLAIN QUERY PLAN</code>（第 7 章 B+ 树复合索引实证）
          </h2>
          <p className="text-xs text-[var(--text-muted)] m-0 mt-0.5">
            点击下面 5 个经典 SQL 场景，或自己改写 <code className="mono">SELECT</code> 语句，亲眼看 SQLite 什么时候走 <code className="mono">SEARCH USING INDEX</code>，什么时候退化成 <code className="mono">SCAN</code> 全表扫描！
          </p>
        </div>

        <div className="grid md:grid-cols-2 xl:grid-cols-3 gap-2">
          {presets.map((p) => (
            <button
              key={p.id}
              type="button"
              onClick={() => runExplain({ preset_id: p.id })}
              className="p-3 rounded-xl border border-[var(--divider)] bg-[var(--surface-sunken)]/50 hover:border-[var(--action)] text-left transition-all cursor-pointer"
            >
              <div className="text-xs font-bold text-[var(--text)]">{p.title}</div>
              <div className="mono text-[10.5px] text-[var(--action)] mt-1 truncate">{p.expect}</div>
            </button>
          ))}
        </div>

        <div className="space-y-2">
          <div className="flex items-center justify-between text-xs text-[var(--text-muted)]">
            <span>自定义只读 SELECT 查询（自动在前面拼接 EXPLAIN QUERY PLAN 执行）：</span>
            <button
              type="button"
              disabled={sqlLoading}
              onClick={() => runExplain({ sql: customSql })}
              className="btn-primary text-xs px-3.5 py-1.5 inline-flex items-center gap-1"
            >
              <Play className="w-3.5 h-3.5" /> {sqlLoading ? '分析中…' : '运行 EXPLAIN QUERY PLAN'}
            </button>
          </div>
          <textarea
            rows={2}
            value={customSql}
            onChange={(e) => setCustomSql(e.target.value)}
            className="w-full p-3 rounded-xl bg-[var(--code-bg)] text-[#A5D6FF] mono text-xs border border-[var(--code-border)] focus:outline-none"
          />
        </div>

        {sqlResult && (
          <div className="p-4 rounded-xl bg-[var(--surface-sunken)] border border-[var(--divider)] space-y-3 animate-rise">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span
                className={`px-3 py-1 rounded-full text-xs font-bold ${
                  sqlResult.uses_index && !sqlResult.uses_temp_sort
                    ? 'bg-[var(--success-bg)] text-[var(--success)]'
                    : sqlResult.full_scan
                      ? 'bg-[var(--error-bg)] text-[var(--error)]'
                      : 'bg-[var(--attention-bg)] text-[var(--attention)]'
                }`}
              >
                诊断结论：{sqlResult.verdict}
              </span>
              <span className="mono text-xs text-[var(--text-muted)] num">
                真实返回 {sqlResult.row_count} 行 · 实测耗时 {sqlResult.elapsed_us} µs
              </span>
            </div>

            <div className="rounded-lg bg-[var(--code-bg)] p-3 mono text-xs text-[#E6EDF3] space-y-1">
              <div className="text-[10px] text-[#7E90A4] uppercase">SQLite EXPLAIN QUERY PLAN 真实输出：</div>
              {sqlResult.plan.map((r, i) => (
                <div key={i} className={r.detail.includes('USING INDEX') ? 'text-emerald-300 font-bold' : r.detail.includes('SCAN') ? 'text-rose-300 font-bold' : 'text-amber-300'}>
                  → {r.detail}
                </div>
              ))}
            </div>

            {sqlResult.preset?.why && (
              <div className="text-xs text-[var(--text)] bg-[var(--surface)] p-3 rounded-lg border border-[var(--divider)]">
                <strong>408 原理剖析：</strong> {sqlResult.preset.why}
              </div>
            )}

            {sqlResult.sample_rows.length > 0 && (
              <div className="text-xs">
                <div className="text-[11px] text-[var(--text-muted)] mb-1">真实命中数据样本（前 6 条）：</div>
                <div className="flex flex-wrap gap-1.5">
                  {sqlResult.sample_rows.map((row, idx) => (
                    <span key={idx} className="mono text-[11px] px-2 py-1 rounded bg-[var(--surface)] border border-[var(--divider)]">
                      {String(row.key || row.title || JSON.stringify(row))}
                    </span>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </section>

      {/* SECTION 2: 4 Live Python Benchmarks */}
      <section className="card-paper p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-bold text-[var(--text)] m-0 flex items-center gap-2">
              <Zap className="w-4 h-4 text-[var(--dio-amber)]" /> 实验组 B：4 组真实 Python 性能对比实验（用实测毫秒验证大 O 复杂度！）
            </h2>
            <p className="text-xs text-[var(--text-muted)] m-0 mt-0.5">
              点击任意按钮，后端立刻在你的本机 Python 3.12 上真跑两种数据结构并算出现实加速比！
            </p>
          </div>
          <label className="flex items-center gap-1.5 text-xs">
            <Search className="w-3.5 h-3.5 text-[var(--text-muted)]" />
            <span className="text-[var(--text-muted)]">倒排索引检索词：</span>
            <input
              value={searchWord}
              onChange={(e) => setSearchWord(e.target.value)}
              className="w-24 px-2 py-1 rounded-lg border border-[var(--divider)] bg-[var(--surface-sunken)] text-xs"
            />
          </label>
        </div>

        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {[
            { id: 'deque_vs_list', ch: '第 3 章 · 队列', title: 'list.pop(0) vs deque.popleft()', sub: '模拟 15,000 次滑窗限流过期出队', n: 15000 },
            { id: 'hash_vs_linear', ch: '第 7 章 · 散列表', title: 'list 查重 vs set 散列查重', sub: '模拟 4,000 条资源幂等查重', n: 4000 },
            { id: 'heap_vs_sort', ch: '第 8 章 · 小顶堆', title: 'sorted()[:8] vs 小顶堆 Top-8', sub: '模拟 60,000 遥测目标求热门前 8', n: 60000 },
            { id: 'inverted_vs_scan', ch: '第 4/7 章 · 真实 13 万字', title: '全文线性扫 vs 倒排词索引', sub: '直接读 dio_v12.db 全部 59 条真资源！', n: 60 },
          ].map((exp) => (
            <button
              key={exp.id}
              type="button"
              disabled={benchLoading !== null}
              onClick={() => runBench(exp.id, exp.n)}
              className="p-3.5 rounded-xl border border-[var(--divider)] bg-[var(--surface-sunken)]/55 hover:border-[var(--action)] text-left flex flex-col justify-between gap-2 cursor-pointer transition-all"
            >
              <div>
                <span className="text-[10.5px] font-bold px-2 py-0.5 rounded-full bg-[var(--action-subtle)] text-[var(--action)]">
                  {exp.ch}
                </span>
                <div className="font-bold text-sm text-[var(--text)] mt-2">{exp.title}</div>
                <div className="text-[11px] text-[var(--text-muted)] mt-0.5">{exp.sub}</div>
              </div>
              <div className="text-xs font-semibold text-[var(--action)] flex items-center gap-1 pt-1">
                <Play className="w-3.5 h-3.5" /> {benchLoading === exp.id ? '正在本机真跑…' : '立即运行实测'}
              </div>
            </button>
          ))}
        </div>

        {benchResult && (
          <div className="p-4 rounded-xl bg-[var(--surface-sunken)] border border-[var(--divider)] space-y-3 animate-rise">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <div className="font-bold text-sm text-[var(--text)]">{benchResult.title}</div>
                <div className="mono text-[11px] text-[var(--text-muted)]">对应源码：{benchResult.dio_ref}</div>
              </div>
              <span className="px-3 py-1 rounded-full bg-[var(--success-bg)] text-[var(--success)] font-bold text-sm num">
                实测加速 {benchResult.speedup}×
              </span>
            </div>

            <div className="space-y-2.5">
              {benchResult.metrics.map((m, idx) => {
                const maxMs = Math.max(...benchResult.metrics.map((x) => x.ms), 0.01);
                const pct = Math.max(4, Math.round((m.ms / maxMs) * 100));
                return (
                  <div key={idx} className="space-y-1">
                    <div className="flex justify-between text-xs">
                      <span className="font-semibold text-[var(--text)]">
                        {m.name} <span className="font-normal text-[var(--text-muted)]">({m.complexity})</span>
                      </span>
                      <span className={`mono font-bold num ${idx === 0 ? 'text-[var(--error)]' : 'text-[var(--success)]'}`}>
                        {m.ms} ms
                      </span>
                    </div>
                    <div className="h-3 rounded-full bg-[var(--surface)] overflow-hidden border border-[var(--divider)]">
                      <div
                        className={`h-full rounded-full transition-all duration-300 ${idx === 0 ? 'bg-[var(--dio-coral)]' : 'bg-[var(--dio-mint)]'}`}
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>

            {benchResult.matched_titles && benchResult.matched_titles.length > 0 && (
              <div className="text-xs bg-[var(--surface)] p-2.5 rounded-lg border border-[var(--divider)]">
                <div className="text-[11px] text-[var(--text-muted)] mb-1">
                  真实命中《{benchResult.query}》（共 {benchResult.matched_count} 篇，全扫与倒排结果 100% 一致={String(benchResult.verified_equal)}，一次性建表仅 {benchResult.index_build_ms} ms）：
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {benchResult.matched_titles.map((t, i) => (
                    <span key={i} className="px-2 py-0.5 rounded bg-[var(--dio-mint-tint)] text-[var(--dio-mint-deep)] text-[11px]">
                      {t}
                    </span>
                  ))}
                </div>
              </div>
            )}

            <div className="p-3 rounded-lg bg-[var(--surface)] border border-[var(--divider)] text-xs text-[var(--text)] leading-relaxed">
              <strong>实验结论：</strong> {benchResult.takeaway}
            </div>
          </div>
        )}
      </section>
    </div>
  );
};
