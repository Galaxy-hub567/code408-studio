import React, { useMemo, useState } from 'react';
import { BookMarked, Download, NotebookPen, Save, Search, Table2 } from 'lucide-react';
import type { ChapterData, DistillationNote, GlossaryTerm } from '../types';

interface NotebookGlossaryViewProps {
  initialTab?: 'notes' | 'glossary' | 'cheatsheet';
  chapters: ChapterData[];
  glossary: GlossaryTerm[];
  initialSearch?: string;
  notesMap: Record<string, DistillationNote>;
  onSaveNote: (cid: string, note: Partial<DistillationNote>) => Promise<void>;
  onJumpChapter: (cid: string) => void;
  onToast: (msg: string, kind?: 'ok' | 'info' | 'err') => void;
}

const SORT_CHEATSHEET = [
  ['直接插入排序', 'O(n)', 'O(n²)', 'O(n²)', 'O(1)', '稳定', '否（最后一趟前不保证）'],
  ['希尔排序', '—', '约 O(n^1.3)', 'O(n²)', 'O(1)', '不稳定', '否'],
  ['冒泡排序', 'O(n)', 'O(n²)', 'O(n²)', 'O(1)', '稳定', '是（每趟定 1 最值）'],
  ['快速排序', 'O(n log n)', 'O(n log n)', 'O(n²)', 'O(log n)~O(n)', '不稳定', '是（每趟定 1 枢轴）'],
  ['简单选择排序', 'O(n²)', 'O(n²)', 'O(n²)', 'O(1)', '不稳定', '是（每趟定 1 最值）'],
  ['堆排序', 'O(n log n)', 'O(n log n)', 'O(n log n)', 'O(1)', '不稳定', '是（适合 Top-K！）'],
  ['2路归并排序', 'O(n log n)', 'O(n log n)', 'O(n log n)', 'O(n)', '稳定', '否（Timsort 底层之一）'],
  ['基数排序', 'O(d(n+r))', 'O(d(n+r))', 'O(d(n+r))', 'O(r)', '稳定', '不基于比较'],
];

export const NotebookGlossaryView: React.FC<NotebookGlossaryViewProps> = ({
  initialTab = 'notes',
  chapters,
  glossary,
  initialSearch = '',
  notesMap,
  onSaveNote,
  onJumpChapter,
  onToast,
}) => {
  const [tab, setTab] = useState<'notes' | 'glossary' | 'cheatsheet'>(initialTab);
  const [activeChId, setActiveChId] = useState('ch1');
  const [search, setSearch] = useState(initialSearch);
  const [chFilter, setChFilter] = useState('all');

  const [drafts, setDrafts] = useState<Record<string, DistillationNote>>(() => ({ ...notesMap }));

  const currentDraft: DistillationNote = drafts[activeChId] || notesMap[activeChId] || {
    chapter_id: activeChId,
    one_liner: '',
    logic_vs_storage: '',
    core_ops_complexity: '',
    pitfalls: '',
    dio_mapping: '',
    next_question: '',
    user_raw_scratch: '',
  };

  const updateField = (field: keyof DistillationNote, val: string) => {
    setDrafts((prev) => ({
      ...prev,
      [activeChId]: { ...currentDraft, chapter_id: activeChId, [field]: val },
    }));
  };

  const filteredGlossary = useMemo(() => {
    const q = search.trim().toLowerCase();
    return glossary.filter((g) => {
      if (chFilter !== 'all' && g.chapter_id !== chFilter) return false;
      if (!q) return true;
      return `${g.zh} ${g.en} ${g.abbr} ${g.plain} ${g.dio_note}`.toLowerCase().includes(q);
    });
  }, [glossary, search, chFilter]);

  return (
    <div className="space-y-4 animate-rise">
      <div className="card-paper p-3.5 flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap gap-1.5">
          <button type="button" onClick={() => setTab('notes')} className={`text-xs px-3 py-1.5 rounded-lg inline-flex items-center gap-1.5 cursor-pointer ${tab === 'notes' ? 'btn-primary' : 'btn-ghost'}`}>
            <NotebookPen className="w-3.5 h-3.5" /> 6 条式蒸馏笔记总册
          </button>
          <button type="button" onClick={() => setTab('glossary')} className={`text-xs px-3 py-1.5 rounded-lg inline-flex items-center gap-1.5 cursor-pointer ${tab === 'glossary' ? 'btn-primary' : 'btn-ghost'}`}>
            <BookMarked className="w-3.5 h-3.5" /> 408 × D.I.O 双语术语表 ({glossary.length})
          </button>
          <button type="button" onClick={() => setTab('cheatsheet')} className={`text-xs px-3 py-1.5 rounded-lg inline-flex items-center gap-1.5 cursor-pointer ${tab === 'cheatsheet' ? 'btn-primary' : 'btn-ghost'}`}>
            <Table2 className="w-3.5 h-3.5" /> 考前速查表（排序/页码对照）
          </button>
        </div>

        <a
          href="/api/notes/export"
          download="DIO_408_Distillation_Notes.md"
          className="btn-ghost text-xs px-3 py-1.5 inline-flex items-center gap-1.5 no-underline"
        >
          <Download className="w-3.5 h-3.5 text-[var(--action)]" /> 导出 Markdown 博士生复盘包
        </a>
      </div>

      {/* 6-POINT NOTEBOOK */}
      {tab === 'notes' && (
        <div className="grid lg:grid-cols-[240px_1fr] gap-4 items-start">
          <div className="card-paper p-2.5 space-y-1">
            {chapters.map((ch) => {
              const n = notesMap[ch.id];
              const filled = n
                ? (['one_liner', 'logic_vs_storage', 'core_ops_complexity', 'pitfalls', 'dio_mapping', 'next_question'] as const).filter(
                    (k) => (n[k] || '').trim()
                  ).length
                : 0;
              return (
                <button
                  key={ch.id}
                  type="button"
                  onClick={() => setActiveChId(ch.id)}
                  className={`w-full text-left px-3 py-2 rounded-xl text-xs flex items-center justify-between cursor-pointer ${
                    activeChId === ch.id
                      ? 'bg-[var(--action-subtle)] text-[var(--action)] font-bold'
                      : 'hover:bg-[var(--surface-sunken)] text-[var(--text)]'
                  }`}
                >
                  <span className="truncate">{ch.short_title} {ch.title.split('（')[0]}</span>
                  <span className="num text-[10.5px] opacity-75">{filled}/6</span>
                </button>
              );
            })}
          </div>

          <div className="card-paper p-5 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h2 className="text-base font-bold text-[var(--text)] m-0">
                  {chapters.find((c) => c.id === activeChId)?.short_title} · {chapters.find((c) => c.id === activeChId)?.title}
                </h2>
                <p className="text-xs text-[var(--text-muted)] m-0">按你的学习协议，用大白话写下 6 条精华，保留个人原始思考与易错点</p>
              </div>
              <button
                type="button"
                onClick={async () => {
                  await onSaveNote(activeChId, currentDraft);
                  onToast('蒸馏笔记已持久化保存！', 'ok');
                }}
                className="btn-primary text-xs px-4 py-2 inline-flex items-center gap-1.5"
              >
                <Save className="w-3.5 h-3.5" /> 保存本章笔记
              </button>
            </div>

            {(
              [
                ['one_liner', '1. 一句话人话定义'],
                ['logic_vs_storage', '2. 逻辑结构 vs 存储结构'],
                ['core_ops_complexity', '3. 核心操作与时空复杂度'],
                ['pitfalls', '4. 我最容易错的 1~2 个点'],
                ['dio_mapping', '5. 在 D.I.O Lab 中的真实落点与未来演进取舍'],
                ['next_question', '6. 下次做题或改后端代码前，我要先问自己的问题'],
                ['user_raw_scratch', '个人原始手算轨迹 / 找博士生讨论的问题草稿'],
              ] as const
            ).map(([k, label]) => (
              <label key={k} className="block space-y-1">
                <span className="text-xs font-semibold text-[var(--text-secondary)]">{label}</span>
                <textarea
                  rows={k === 'user_raw_scratch' ? 3 : 2}
                  value={currentDraft[k] || ''}
                  onChange={(e) => updateField(k, e.target.value)}
                  className="w-full p-2.5 rounded-xl border border-[var(--divider)] bg-[var(--surface-sunken)]/45 text-xs text-[var(--text)] focus:outline-none focus:border-[var(--action)]"
                />
              </label>
            ))}
          </div>
        </div>
      )}

      {/* GLOSSARY */}
      {tab === 'glossary' && (
        <div className="space-y-3">
          <div className="flex flex-wrap gap-2">
            <div className="relative flex-1 min-w-[220px]">
              <Search className="w-4 h-4 text-[var(--text-muted)] absolute left-3 top-2.5" />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="搜术语中英文、缩写或 D.I.O 对应点（如 LRU / KMP / B+树 / Timsort）…"
                className="w-full pl-9 pr-3 py-2 rounded-xl border border-[var(--divider)] bg-[var(--surface)] text-xs"
              />
            </div>
            <select
              value={chFilter}
              onChange={(e) => setChFilter(e.target.value)}
              className="px-3 py-2 rounded-xl border border-[var(--divider)] bg-[var(--surface)] text-xs"
            >
              <option value="all">全部 8 章</option>
              {chapters.map((c) => (
                <option key={c.id} value={c.id}>{c.short_title}</option>
              ))}
            </select>
          </div>

          <div className="grid md:grid-cols-2 gap-3">
            {filteredGlossary.map((g) => (
              <div key={g.zh} className="card-paper p-4 space-y-2">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="font-bold text-sm text-[var(--text)]">
                      {g.zh} {g.abbr ? <span className="mono text-xs text-[var(--action)]">({g.abbr})</span> : null}
                    </div>
                    <div className="mono text-[11px] text-[var(--text-muted)]">{g.en}</div>
                  </div>
                  <button
                    type="button"
                    onClick={() => onJumpChapter(g.chapter_id)}
                    className="text-[10.5px] px-2 py-0.5 rounded-full bg-[var(--action-subtle)] text-[var(--action)] font-semibold shrink-0 cursor-pointer"
                  >
                    {g.chapter_label} · {g.textbook}
                  </button>
                </div>
                <p className="text-xs text-[var(--text-secondary)] m-0 leading-relaxed">{g.plain}</p>
                <div className="p-2 rounded-lg bg-[var(--dio-mint-tint)]/75 text-[11.5px] text-[var(--text)]">
                  <strong className="text-[var(--dio-mint-deep)]">D.I.O 落点：</strong> {g.dio_note}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* CHEATSHEET */}
      {tab === 'cheatsheet' && (
        <div className="space-y-4">
          <div className="card-paper p-4 space-y-2 overflow-x-auto">
            <h2 className="text-sm font-bold text-[var(--text)] m-0">408 必背八大内部排序总表（不稳定口诀：『快些选堆』）</h2>
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-[var(--surface-sunken)] text-[var(--text-secondary)]">
                  {['算法', '最好时间', '平均时间', '最坏时间', '辅助空间', '稳定性', '每趟定最终位？'].map((h) => (
                    <th key={h} className="p-2 border border-[var(--divider)]">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {SORT_CHEATSHEET.map((row) => (
                  <tr key={row[0]} className="hover:bg-[var(--surface-sunken)]/40">
                    {row.map((cell, ci) => (
                      <td
                        key={ci}
                        className={`p-2 border border-[var(--divider)] ${
                          ci === 0 ? 'font-bold' : ci === 5 ? (cell === '不稳定' ? 'text-[var(--error)] font-semibold' : 'text-[var(--success)] font-semibold') : ''
                        }`}
                      >
                        {cell}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="card-paper p-4 space-y-2 overflow-x-auto">
            <h2 className="text-sm font-bold text-[var(--text)] m-0">双教材精确页码换算表（2027 王道 PDF 页序 = 书印页码 + 11）</h2>
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-[var(--surface-sunken)] text-[var(--text-secondary)]">
                  <th className="p-2 border border-[var(--divider)]">章节</th>
                  <th className="p-2 border border-[var(--divider)]">2027 王道页码</th>
                  <th className="p-2 border border-[var(--divider)]">严蔚敏（C语言版）页码</th>
                  <th className="p-2 border border-[var(--divider)]">D.I.O 真实源码落点</th>
                </tr>
              </thead>
              <tbody>
                {chapters.map((ch) => (
                  <tr key={ch.id} className="hover:bg-[var(--surface-sunken)]/40">
                    <td className="p-2 border border-[var(--divider)] font-bold">
                      <button type="button" onClick={() => onJumpChapter(ch.id)} className="text-[var(--action)] hover:underline cursor-pointer">
                        {ch.short_title} {ch.title}
                      </button>
                    </td>
                    <td className="p-2 border border-[var(--divider)]">{ch.wangdao_pages}</td>
                    <td className="p-2 border border-[var(--divider)]">{ch.yan_pages}</td>
                    <td className="p-2 border border-[var(--divider)] text-[var(--text-secondary)]">{ch.dio_highlight}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};
