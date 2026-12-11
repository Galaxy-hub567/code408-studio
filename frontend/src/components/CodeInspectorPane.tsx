import React, { useEffect, useRef, useState } from 'react';
import { Bot, Code2, Cpu, Layers, RefreshCw } from 'lucide-react';
import { api } from '../api';
import type { CodeFileData, FileAnnotation } from '../types';

interface CodeInspectorPaneProps {
  projectId?: string;
  filePath: string;
  highlightStart?: number;
  highlightEnd?: number;
  windowPadding?: number;
  fullFile?: boolean;
  onJumpChapter?: (chapterId: string) => void;
  onOpenViz?: (vizId: string) => void;
  onAskAiAboutCode?: (filePath: string, linesText: string, ann?: FileAnnotation | null) => void;
}

const PY_JS_KEYWORDS =
  /\b(def|class|return|if|elif|else|for|while|in|not|and|or|import|from|as|try|except|finally|with|lambda|None|True|False|function|const|let|var|async|await|continue|break|yield|select|where|order_by)\b/g;

function highlightCodeLine(text: string): React.ReactNode {
  const trimmed = text.trimStart();
  if (trimmed.startsWith('#') || trimmed.startsWith('//')) {
    return <span className="text-[#7D8590] italic">{text}</span>;
  }
  const commentIdx = text.indexOf('  # ');
  const mainPart = commentIdx >= 0 ? text.slice(0, commentIdx) : text;
  const commentPart = commentIdx >= 0 ? text.slice(commentIdx) : '';

  const tokens = mainPart.split(/("[^"\\]*(?:\\.[^"\\]*)*"|'[^'\\]*(?:\\.[^'\\]*)*')/g);
  return (
    <>
      {tokens.map((tok, i) => {
        if ((tok.startsWith('"') && tok.endsWith('"')) || (tok.startsWith("'") && tok.endsWith("'"))) {
          return <span key={i} className="text-[#A5D6FF]">{tok}</span>;
        }
        const sub = tok.split(PY_JS_KEYWORDS);
        return (
          <React.Fragment key={i}>
            {sub.map((s, si) =>
              si % 2 === 1 ? <span key={si} className="text-[#FF7B72]">{s}</span> : <React.Fragment key={si}>{s}</React.Fragment>
            )}
          </React.Fragment>
        );
      })}
      {commentPart && <span className="text-[#7D8590] italic">{commentPart}</span>}
    </>
  );
}

export const CodeInspectorPane: React.FC<CodeInspectorPaneProps> = ({
  projectId = 'dio-lab',
  filePath,
  highlightStart,
  highlightEnd,
  windowPadding = 12,
  fullFile = false,
  onJumpChapter,
  onOpenViz,
  onAskAiAboutCode,
}) => {
  const [data, setData] = useState<CodeFileData | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showFull, setShowFull] = useState(fullFile);
  const [selectedAnn, setSelectedAnn] = useState<FileAnnotation | null>(null);
  const scrollRef = useRef<HTMLDivElement>(null);

  const load = async (forceFull?: boolean) => {
    if (!filePath) return;
    setLoading(true);
    setError(null);
    const useFull = forceFull !== undefined ? forceFull : showFull;
    const start = !useFull && highlightStart ? Math.max(1, highlightStart - windowPadding) : 1;
    const end = !useFull && highlightEnd ? highlightEnd + windowPadding : 0;
    try {
      const res = await api.getCodeFile(filePath, start, end, projectId);
      setData(res);
      const matchingAnn =
        res.annotations.find(
          (a) => highlightStart && a.start_line <= highlightStart + 6 && a.end_line >= highlightStart - 6
        ) || res.annotations[0] || null;
      setSelectedAnn(matchingAnn);
    } catch (e) {
      setError(e instanceof Error ? e.message : '读取源码失败');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    setShowFull(fullFile);
    load(fullFile);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [projectId, filePath, highlightStart, highlightEnd, fullFile]);

  useEffect(() => {
    if (!data || !highlightStart || !scrollRef.current) return;
    const rowEl = scrollRef.current.querySelector(`[data-line="${highlightStart}"]`);
    if (rowEl) rowEl.scrollIntoView({ block: 'center', behavior: 'smooth' });
  }, [data, highlightStart]);

  const annStartingAt = new Map<number, FileAnnotation[]>();
  data?.annotations.forEach((a) => {
    const arr = annStartingAt.get(a.start_line) || [];
    arr.push(a);
    annStartingAt.set(a.start_line, arr);
  });

  const handleAskAi = () => {
    if (!data || !onAskAiAboutCode) return;
    const snippet = data.lines.slice(0, 70).map((l) => `${l.num}: ${l.text}`).join('\n');
    onAskAiAboutCode(data.path, snippet, selectedAnn);
  };

  return (
    <div className="min-w-0 max-w-full rounded-lg overflow-hidden border border-[var(--code-border)] bg-[var(--code-bg)] text-[var(--code-text)] flex flex-col">
      {/* Editor Header */}
      <div className="px-3.5 py-2 bg-[var(--code-surface)] border-b border-[var(--code-border)] flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <Code2 className="w-3.5 h-3.5 text-[#8AB4F8] shrink-0" />
          <span className="mono text-xs font-medium truncate text-[#E6EDF3]" title={filePath}>
            {filePath}
          </span>
          {highlightStart && highlightEnd && (
            <span className="mono text-[11px] px-1.5 py-0.5 rounded bg-[#8AB4F8]/15 text-[#AECBFA] shrink-0">
              L{highlightStart}–L{highlightEnd}
            </span>
          )}
        </div>

        <div className="flex items-center gap-1.5">
          {onAskAiAboutCode && data && (
            <button
              type="button"
              onClick={handleAskAi}
              className="text-[11px] px-2.5 py-1 rounded bg-[#8AB4F8]/15 hover:bg-[#8AB4F8]/25 text-[#AECBFA] border border-[#8AB4F8]/30 inline-flex items-center gap-1 cursor-pointer"
            >
              <Bot className="w-3 h-3" /> GPT-5 剖析这段代码
            </button>
          )}
          {highlightStart && (
            <button
              type="button"
              onClick={() => {
                const next = !showFull;
                setShowFull(next);
                load(next);
              }}
              className="text-[11px] px-2 py-1 rounded bg-white/5 hover:bg-white/10 text-[#C8D4E0] border border-white/10 cursor-pointer"
            >
              {showFull ? '聚焦片段' : `全文件 (${data?.total_lines || '…'})`}
            </button>
          )}
          <button type="button" onClick={() => load()} title="重新读取源码" className="p-1 rounded bg-white/5 hover:bg-white/10 text-[#C8D4E0] cursor-pointer">
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {/* 408 Anchors Ribbon */}
      {data && data.annotations.length > 0 && (
        <div className="px-3.5 py-1.5 bg-[#161B22] border-b border-[var(--code-border)] flex flex-wrap items-center gap-1.5">
          <span className="text-[11px] text-[#8B949E] flex items-center gap-1">
            <Layers className="w-3 h-3" /> 408 锚点：
          </span>
          {data.annotations.map((ann, i) => (
            <button
              key={`${ann.chapter_id}-${ann.start_line}-${i}`}
              type="button"
              onClick={() => setSelectedAnn(ann)}
              className={`text-[11px] px-2 py-0.5 rounded border cursor-pointer transition-colors ${
                selectedAnn === ann
                  ? 'bg-[#8AB4F8] text-[#062E6F] border-[#8AB4F8] font-semibold'
                  : 'bg-white/5 text-[#C9D1D9] border-white/10 hover:border-[#8AB4F8]/50'
              }`}
            >
              {ann.chapter_short} · {ann.symbol}
            </button>
          ))}
        </div>
      )}

      {/* Selected Anchor Details */}
      {selectedAnn && (
        <div className="px-3.5 py-2.5 bg-[#161D27] border-b border-[var(--code-border)] text-xs space-y-1.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className={`px-1.5 py-0.5 rounded text-[10px] font-semibold ${selectedAnn.mapping_type === 'true_underlying' ? 'bg-emerald-500/20 text-emerald-300' : 'bg-amber-500/20 text-amber-300'}`}>
                {selectedAnn.mapping_type === 'true_underlying' ? '真底层同源' : '概念同构'}
              </span>
              <span className="font-medium text-[#E6EDF3]">{selectedAnn.chapter_short} · {selectedAnn.symbol}</span>
            </div>
            <div className="flex items-center gap-1.5">
              {onOpenViz && selectedAnn.viz_id && (
                <button type="button" onClick={() => onOpenViz(selectedAnn.viz_id)} className="text-[11px] px-2 py-0.5 rounded bg-white/10 hover:bg-white/15 text-[#AECBFA] inline-flex items-center gap-1 cursor-pointer">
                  <Cpu className="w-3 h-3" /> 仿真器
                </button>
              )}
              {onJumpChapter && (
                <button type="button" onClick={() => onJumpChapter(selectedAnn.chapter_id)} className="text-[11px] px-2 py-0.5 rounded bg-white/5 hover:bg-white/15 text-[#C9D1D9] cursor-pointer">
                  本章讲义 →
                </button>
              )}
            </div>
          </div>
          <p className="text-[#C9D1D9] leading-relaxed m-0">{selectedAnn.summary.replace(/`/g, '')}</p>
          <div className="grid sm:grid-cols-2 gap-2 pt-0.5 text-[11px]">
            <div className="px-2.5 py-1.5 rounded bg-black/25 text-[#9BA7B4]">
              <span className="text-[#8AB4F8] font-medium">复杂度：</span>
              {selectedAnn.complexity.replace(/`/g, '')}
            </div>
            <div className="px-2.5 py-1.5 rounded bg-black/25 text-[#9BA7B4]">
              <span className="text-[#FDD663] font-medium">演进修补：</span>
              {selectedAnn.future_repair.replace(/`/g, '')}
            </div>
          </div>
        </div>
      )}

      {/* Code Viewport */}
      <div ref={scrollRef} className="overflow-auto max-h-[540px] py-2 mono text-[12px] leading-[1.65]">
        {error && <div className="p-4 text-rose-300 text-xs">{error}</div>}
        {!error && loading && !data && <div className="p-4 text-[#8B949E] text-xs">正在读取源码…</div>}
        {data?.lines.map((line) => {
          const inTarget = highlightStart !== undefined && highlightEnd !== undefined && line.num >= highlightStart && line.num <= highlightEnd;
          const inAnn = selectedAnn !== null && line.num >= selectedAnn.start_line && line.num <= selectedAnn.end_line;
          const badges = annStartingAt.get(line.num);
          return (
            <React.Fragment key={line.num}>
              {badges?.map((b, bi) => (
                <div
                  key={`b-${line.num}-${bi}`}
                  onClick={() => setSelectedAnn(b)}
                  className="mx-3 my-1 px-2.5 py-1 rounded bg-[#8AB4F8]/12 border border-[#8AB4F8]/30 text-[11px] text-[#AECBFA] flex items-center justify-between cursor-pointer hover:bg-[#8AB4F8]/20"
                >
                  <span>408 锚点 [{b.chapter_short}] {b.symbol} (L{b.start_line}–L{b.end_line})</span>
                  <span className="opacity-75">查看剖析</span>
                </div>
              ))}
              <div
                data-line={line.num}
                className={`flex px-3 ${
                  inTarget
                    ? 'bg-[var(--code-hl)] border-l-2 border-[var(--code-hl-border)]'
                    : inAnn
                      ? 'bg-emerald-500/8 border-l-2 border-emerald-400/60'
                      : 'border-l-2 border-transparent hover:bg-white/[0.03]'
                }`}
              >
                <span className="select-none w-10 shrink-0 text-right pr-3 text-[#6E7681] num">{line.num}</span>
                <span className="whitespace-pre text-[#E6EDF3]">{highlightCodeLine(line.text)}</span>
              </div>
            </React.Fragment>
          );
        })}
      </div>

      {data && (
        <div className="px-3.5 py-1.5 bg-[var(--code-surface)] border-t border-[var(--code-border)] text-[11px] text-[#7D8590] flex items-center justify-between">
          <span>L{data.start}–L{data.end} / 共 {data.total_lines} 行</span>
          <span>{data.mtime}</span>
        </div>
      )}
    </div>
  );
};
