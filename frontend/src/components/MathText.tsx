import React, { useEffect, useState } from 'react';
import katex from 'katex';
import { BookOpen, Code2, X } from 'lucide-react';
import type { GlossaryTerm } from '../types';

interface MathTextProps {
  text: string;
  glossary?: GlossaryTerm[];
  className?: string;
  disableGlossaryButtons?: boolean;
  onJumpChapter?: (chapterId: string) => void;
}

function renderMathAndText(
  segment: string,
  glossary: GlossaryTerm[],
  disableGlossaryButtons: boolean,
  onSelectTerm: (t: GlossaryTerm) => void,
  keyPrefix: string
): React.ReactNode[] {
  const tokens = segment.split(/(\$\$[^$]+\$\$|\$[^$\n]+\$|`[^`\n]+`)/g);
  const termMap = new Map<string, GlossaryTerm>();
  const keywords: string[] = [];
  if (!disableGlossaryButtons && glossary.length > 0) {
    for (const g of glossary) {
      if (g.zh && g.zh.length >= 2 && !termMap.has(g.zh)) {
        termMap.set(g.zh, g);
        keywords.push(g.zh);
      }
    }
    keywords.sort((a, b) => b.length - a.length);
  }
  const kwRegex =
    keywords.length > 0
      ? new RegExp(`(${keywords.slice(0, 70).map((k) => k.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|')})`, 'g')
      : null;

  return tokens.map((tok, i) => {
    if (!tok) return null;
    if (tok.startsWith('$$') && tok.endsWith('$$') && tok.length > 4) {
      const html = katex.renderToString(tok.slice(2, -2).trim(), { displayMode: true, throwOnError: false });
      return <span key={`${keyPrefix}-dm-${i}`} className="block my-2 overflow-x-auto" dangerouslySetInnerHTML={{ __html: html }} />;
    }
    if (tok.startsWith('$') && tok.endsWith('$') && tok.length > 2) {
      const html = katex.renderToString(tok.slice(1, -1).trim(), { displayMode: false, throwOnError: false });
      return <span key={`${keyPrefix}-im-${i}`} className="inline-block align-middle mx-0.5" dangerouslySetInnerHTML={{ __html: html }} />;
    }
    if (tok.startsWith('`') && tok.endsWith('`') && tok.length > 2) {
      return (
        <code
          key={`${keyPrefix}-c-${i}`}
          className="mono text-[0.88em] px-1.5 py-0.5 mx-0.5 rounded bg-[var(--surface-sunken)] text-[var(--action)] border border-[var(--divider)]"
        >
          {tok.slice(1, -1)}
        </code>
      );
    }
    if (!kwRegex) return <React.Fragment key={`${keyPrefix}-t-${i}`}>{tok}</React.Fragment>;
    const sub = tok.split(kwRegex);
    return (
      <React.Fragment key={`${keyPrefix}-g-${i}`}>
        {sub.map((sp, si) => {
          const term = termMap.get(sp);
          if (term) {
            return (
              <button
                key={`${keyPrefix}-${i}-${si}`}
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onSelectTerm(term);
                }}
                title={`${term.en}${term.abbr ? ` (${term.abbr})` : ''} — 点击查看 408 × D.I.O 术语卡`}
                className="inline-flex items-baseline px-1 py-0 mx-0.5 rounded bg-[var(--action-subtle)] text-[var(--action)] border-b border-dashed border-[var(--action)]/50 hover:bg-[var(--action)] hover:text-[var(--on-action)] cursor-pointer text-[0.95em] font-medium transition-colors"
              >
                {sp}
              </button>
            );
          }
          return <React.Fragment key={`${keyPrefix}-${i}-${si}`}>{sp}</React.Fragment>;
        })}
      </React.Fragment>
    );
  });
}

export const MathText: React.FC<MathTextProps> = ({
  text,
  glossary = [],
  className = '',
  disableGlossaryButtons = false,
  onJumpChapter,
}) => {
  const [activeTerm, setActiveTerm] = useState<GlossaryTerm | null>(null);

  useEffect(() => {
    if (!activeTerm) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setActiveTerm(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [activeTerm]);

  if (!text) return null;

  const blockTokens = text.split(/(```[a-zA-Z]*\n[\s\S]*?```)/g);

  return (
    <span className={className}>
      {blockTokens.map((blk, bi) => {
        if (blk.startsWith('```') && blk.endsWith('```')) {
          const lines = blk.slice(3, -3).split('\n');
          const lang = (lines[0] || '').trim();
          const codeBody = lines.slice(1).join('\n');
          return (
            <pre
              key={`blk-${bi}`}
              className="my-2.5 p-3 rounded-lg bg-[var(--code-bg)] text-[var(--code-text)] border border-[var(--code-border)] overflow-x-auto mono text-[12.5px] leading-relaxed whitespace-pre"
            >
              {lang && <div className="text-[10px] uppercase tracking-wider text-[var(--code-muted)] mb-1">{lang}</div>}
              {codeBody}
            </pre>
          );
        }

        // Outer split on **bold** so **$O(\log n)$ bold** renders BOTH bold and KaTeX cleanly!
        const boldParts = blk.split(/(\*\*[^*]+\*\*)/g);
        return (
          <React.Fragment key={`blk-${bi}`}>
            {boldParts.map((bp, pi) => {
              if (!bp) return null;
              const isBold = bp.startsWith('**') && bp.endsWith('**') && bp.length > 4;
              const inner = isBold ? bp.slice(2, -2) : bp;
              const rendered = renderMathAndText(inner, glossary, disableGlossaryButtons, setActiveTerm, `b-${bi}-${pi}`);
              return isBold ? (
                <strong key={`str-${bi}-${pi}`} className="font-semibold text-[var(--text)]">
                  {rendered}
                </strong>
              ) : (
                <React.Fragment key={`frg-${bi}-${pi}`}>{rendered}</React.Fragment>
              );
            })}
          </React.Fragment>
        );
      })}

      {activeTerm && (
        <span
          role="dialog"
          aria-modal="true"
          aria-label={activeTerm.zh}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 backdrop-blur-[2px] p-4"
          onClick={() => setActiveTerm(null)}
        >
          <span
            className="block max-w-md w-full rounded-2xl border border-[var(--divider)] bg-[var(--surface)] p-5 shadow-[var(--shadow-3)] text-left animate-rise"
            onClick={(e) => e.stopPropagation()}
          >
            <span className="flex items-start justify-between gap-3">
              <span>
                <span className="inline-flex items-center gap-1 text-xs font-semibold px-2.5 py-0.5 rounded-full bg-[var(--action-subtle)] text-[var(--action)]">
                  <BookOpen className="w-3 h-3" /> {activeTerm.chapter_label} · {activeTerm.textbook}
                </span>
                <span className="block text-lg font-bold mt-2 text-[var(--text)]">{activeTerm.zh}</span>
                <span className="block text-xs mono text-[var(--text-muted)]">
                  {activeTerm.en} {activeTerm.abbr ? `(${activeTerm.abbr})` : ''}
                </span>
              </span>
              <button
                type="button"
                onClick={() => setActiveTerm(null)}
                className="p-1.5 rounded-lg hover:bg-[var(--surface-sunken)] text-[var(--text-muted)] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </span>

            <span className="block mt-3 text-sm text-[var(--text-secondary)] leading-relaxed">
              {activeTerm.plain}
            </span>

            <span className="block mt-3 p-3 rounded-xl bg-[var(--dio-mint-tint)] border border-[var(--dio-mint)]/25 text-xs text-[var(--text)] leading-relaxed">
              <span className="flex items-center gap-1.5 font-semibold text-[var(--dio-mint-deep)] mb-1">
                <Code2 className="w-3.5 h-3.5" /> 在 D.I.O Lab 中的真实对应
              </span>
              {activeTerm.dio_note}
            </span>

            {onJumpChapter && (
              <span className="block mt-3 text-right">
                <button
                  type="button"
                  onClick={() => {
                    const cid = activeTerm.chapter_id;
                    setActiveTerm(null);
                    onJumpChapter(cid);
                  }}
                  className="btn-primary text-xs px-3 py-1.5"
                >
                  跳转至 {activeTerm.chapter_label} 交叉工作台 →
                </button>
              </span>
            )}
          </span>
        </span>
      )}
    </span>
  );
};
