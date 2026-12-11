import React, { useEffect, useMemo, useRef, useState } from 'react';
import { BookOpen, Code2, Cpu, GitBranch, Search, X } from 'lucide-react';
import type { ChapterData, CodeTreeItem, EvolutionData, GlossaryTerm } from '../types';

interface CommandPaletteProps {
  open: boolean;
  onClose: () => void;
  chapters: ChapterData[];
  glossary: GlossaryTerm[];
  codeFiles: CodeTreeItem[];
  evolution: EvolutionData | null;
  onSelectChapter: (cid: string) => void;
  onSelectCode: (path: string, start?: number, end?: number) => void;
  onSelectEvolution: () => void;
  onSelectGlossary: (q: string) => void;
}

interface SearchHit {
  id: string;
  group: string;
  title: string;
  sub: string;
  icon: 'chapter' | 'code' | 'glossary' | 'evolution';
  action: () => void;
}

export const CommandPalette: React.FC<CommandPaletteProps> = ({
  open,
  onClose,
  chapters,
  glossary,
  codeFiles,
  evolution,
  onSelectChapter,
  onSelectCode,
  onSelectEvolution,
  onSelectGlossary,
}) => {
  const [query, setQuery] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (open) {
      setQuery('');
      setTimeout(() => inputRef.current?.focus(), 20);
    }
  }, [open]);

  const hits = useMemo<SearchHit[]>(() => {
    const q = query.trim().toLowerCase();
    const out: SearchHit[] = [];

    for (const ch of chapters) {
      const hay = `${ch.short_title} ${ch.title} ${ch.dio_highlight} ${ch.wangdao_pages}`.toLowerCase();
      if (!q || hay.includes(q)) {
        out.push({
          id: `ch-${ch.id}`,
          group: '408 章节工作台',
          title: `${ch.short_title} · ${ch.title}`,
          sub: `${ch.wangdao_pages} ｜ ${ch.dio_highlight}`,
          icon: 'chapter',
          action: () => {
            onSelectChapter(ch.id);
            onClose();
          },
        });
      }
      for (const a of ch.code_anchors) {
        const ah = `${a.file} ${a.symbol} ${a.summary} ${ch.short_title}`.toLowerCase();
        if (q && ah.includes(q)) {
          out.push({
            id: `anc-${ch.id}-${a.start_line}`,
            group: 'D.I.O 真实源码锚点',
            title: `${a.symbol} (${a.file} L${a.start_line}–L${a.end_line})`,
            sub: `${ch.short_title} · ${a.summary}`,
            icon: 'code',
            action: () => {
              onSelectCode(a.file, a.start_line, a.end_line);
              onClose();
            },
          });
        }
      }
    }

    for (const f of codeFiles) {
      const hay = `${f.path} ${f.desc}`.toLowerCase();
      if (!q || hay.includes(q)) {
        out.push({
          id: `file-${f.path}`,
          group: 'D.I.O 源码文件',
          title: f.path,
          sub: `${f.desc}（${f.lines} 行 · ${f.annotation_count} 个 408 锚点）`,
          icon: 'code',
          action: () => {
            onSelectCode(f.path);
            onClose();
          },
        });
      }
    }

    if (evolution) {
      for (const r of evolution.repairs) {
        const hay = `${r.title} ${r.version} ${r.solution} ${r.current_pain}`.toLowerCase();
        if (q && hay.includes(q)) {
          out.push({
            id: `rep-${r.id}`,
            group: '未来架构修补预测',
            title: `[${r.version}] ${r.title}`,
            sub: r.current_pain,
            icon: 'evolution',
            action: () => {
              onSelectEvolution();
              onClose();
            },
          });
        }
      }
    }

    for (const g of glossary) {
      const hay = `${g.zh} ${g.en} ${g.abbr} ${g.plain} ${g.dio_note}`.toLowerCase();
      if (q && hay.includes(q)) {
        out.push({
          id: `g-${g.zh}`,
          group: '408 × D.I.O 术语词典',
          title: `${g.zh} (${g.en})`,
          sub: `${g.chapter_label} · ${g.plain}`,
          icon: 'glossary',
          action: () => {
            onSelectGlossary(g.zh);
            onClose();
          },
        });
      }
    }

    return out.slice(0, 18);
  }, [query, chapters, codeFiles, evolution, glossary, onClose, onSelectChapter, onSelectCode, onSelectEvolution, onSelectGlossary]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 bg-black/50 backdrop-blur-[2px] flex items-start justify-center pt-[10vh] p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-2xl rounded-2xl bg-[var(--surface)] border border-[var(--divider)] shadow-[var(--shadow-3)] overflow-hidden animate-rise"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-3 px-4 py-3 border-b border-[var(--divider)]">
          <Search className="w-4 h-4 text-[var(--action)] shrink-0" />
          <input
            ref={inputRef}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Escape') onClose();
              if (e.key === 'Enter' && hits[0]) hits[0].action();
            }}
            placeholder="全局交叉快搜：输入 408 概念（如 KMP / B+树 / 小顶堆）或 D.I.O 函数/文件名（如 OrderedDict / catalog.py）…"
            className="w-full bg-transparent outline-none text-sm text-[var(--text)] placeholder:text-[var(--text-muted)]"
          />
          <button type="button" onClick={onClose} className="p-1 rounded hover:bg-[var(--surface-sunken)] cursor-pointer">
            <X className="w-4 h-4 text-[var(--text-muted)]" />
          </button>
        </div>

        <div className="max-h-[55vh] overflow-y-auto p-2">
          {hits.length === 0 ? (
            <div className="py-10 text-center text-sm text-[var(--text-muted)]">没有找到匹配项，试试搜 `deque`、`B+树`、`KMP` 或 `catalog.py`</div>
          ) : (
            hits.map((h) => (
              <button
                key={h.id}
                type="button"
                onClick={h.action}
                className="w-full text-left px-3 py-2.5 rounded-xl hover:bg-[var(--surface-sunken)] flex items-start gap-3 transition-colors cursor-pointer"
              >
                <span className="mt-0.5 p-1.5 rounded-lg bg-[var(--action-subtle)] text-[var(--action)] shrink-0">
                  {h.icon === 'chapter' ? (
                    <BookOpen className="w-3.5 h-3.5" />
                  ) : h.icon === 'code' ? (
                    <Code2 className="w-3.5 h-3.5" />
                  ) : h.icon === 'evolution' ? (
                    <GitBranch className="w-3.5 h-3.5" />
                  ) : (
                    <Cpu className="w-3.5 h-3.5" />
                  )}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-sm text-[var(--text)] truncate">{h.title}</span>
                    <span className="text-[10px] px-1.5 py-0.5 rounded bg-[var(--surface-sunken)] text-[var(--text-muted)] shrink-0">
                      {h.group}
                    </span>
                  </span>
                  <span className="block text-xs text-[var(--text-muted)] truncate mt-0.5">{h.sub}</span>
                </span>
              </button>
            ))
          )}
        </div>
      </div>
    </div>
  );
};
