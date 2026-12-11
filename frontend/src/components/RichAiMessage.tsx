import React, { useEffect, useId, useRef, useState } from 'react';
import { Check, Code2, Copy, Download, Maximize2, Network, X, ZoomIn, ZoomOut } from 'lucide-react';
import type { GlossaryTerm } from '../types';
import { MathText } from './MathText';

interface RichAiMessageProps {
  text: string;
  glossary?: GlossaryTerm[];
  onJumpChapter?: (cid: string) => void;
}

function sanitizeMermaid(raw: string): string {
  let code = raw.trim();
  code = code.replace(/<br\s*\/?>/gi, ' · ').replace(/<\/?(?:b|strong|i|em|span|div|small)[^>]*>/gi, '');
  code = code.replace(/(\b[A-Za-z][A-Za-z0-9_-]*)\[([^\]"\n]+)\]/g, (_m, id: string, label: string) => {
    return `${id}["${label.replace(/"/g, "'").trim()}"]`;
  });
  code = code.replace(/(\b[A-Za-z][A-Za-z0-9_-]*)\(([^)"\n]+)\)/g, (_m, id: string, label: string) => {
    if (label.startsWith('(') || label.startsWith('[')) return _m;
    return `${id}("${label.replace(/"/g, "'").trim()}")`;
  });
  return code;
}

function downloadSvgAsPng(svgMarkup: string, filename = 'Code408-Diagram.png', dark = false) {
  try {
    const doc = new DOMParser().parseFromString(svgMarkup, 'image/svg+xml');
    const svgEl = doc.querySelector('svg');
    if (!svgEl) return;
    let w = 1000, h = 680;
    const vb = svgEl.getAttribute('viewBox');
    if (vb) {
      const parts = vb.trim().split(/[\s,]+/).map(Number);
      if (parts.length === 4 && parts[2] > 0 && parts[3] > 0) {
        w = Math.ceil(parts[2]);
        h = Math.ceil(parts[3]);
      }
    }
    svgEl.setAttribute('width', String(w));
    svgEl.setAttribute('height', String(h));
    if (!svgEl.getAttribute('xmlns')) svgEl.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
    const url = URL.createObjectURL(new Blob([new XMLSerializer().serializeToString(svgEl)], { type: 'image/svg+xml;charset=utf-8' }));
    const img = new Image();
    img.onload = () => {
      const scale = 2, pad = 24;
      const canvas = document.createElement('canvas');
      canvas.width = (w + pad * 2) * scale;
      canvas.height = (h + pad * 2) * scale;
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.scale(scale, scale);
        ctx.fillStyle = dark ? '#131314' : '#FFFFFF';
        ctx.fillRect(0, 0, w + pad * 2, h + pad * 2);
        ctx.drawImage(img, pad, pad, w, h);
        const a = document.createElement('a');
        a.href = canvas.toDataURL('image/png');
        a.download = filename;
        a.click();
      }
      URL.revokeObjectURL(url);
    };
    img.onerror = () => URL.revokeObjectURL(url);
    img.src = url;
  } catch {}
}

const MermaidBlock: React.FC<{ code: string }> = ({ code }) => {
  const uid = useId().replace(/[^a-zA-Z0-9]/g, '');
  const [svg, setSvg] = useState('');
  const [err, setErr] = useState('');
  const [showRaw, setShowRaw] = useState(false);
  const [copied, setCopied] = useState(false);
  const [lightbox, setLightbox] = useState(false);
  const [zoom, setZoom] = useState(1);
  const mountedRef = useRef(true);
  const [isDark, setIsDark] = useState<boolean>(
    () => typeof document !== 'undefined' && document.documentElement.classList.contains('dim')
  );

  useEffect(() => {
    if (typeof document === 'undefined') return;
    const obs = new MutationObserver(() => {
      setIsDark(document.documentElement.classList.contains('dim'));
    });
    obs.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });
    return () => obs.disconnect();
  }, []);

  useEffect(() => {
    mountedRef.current = true;
    let cancelled = false;
    (async () => {
      try {
        const mermaid = (await import('mermaid')).default;
        mermaid.initialize({
          startOnLoad: false,
          securityLevel: 'strict',
          theme: 'base',
          fontFamily: '"Inter", "Microsoft YaHei UI", system-ui, sans-serif',
          flowchart: { htmlLabels: false, useMaxWidth: true, curve: 'basis', padding: 12 },
          themeVariables: isDark
            ? { background: '#18191B', primaryColor: '#1E293B', primaryTextColor: '#E8EAED', primaryBorderColor: '#8AB4F8', lineColor: '#A8C7FA', secondaryColor: '#242629', tertiaryColor: '#1E1F20', clusterBkg: '#1E1F20', clusterBorder: '#3C4043', edgeLabelBackground: '#18191B', fontSize: '12.5px' }
            : { background: '#FFFFFF', primaryColor: '#E8F0FE', primaryTextColor: '#1F1F1F', primaryBorderColor: '#1A73E8', lineColor: '#5F6368', clusterBkg: '#F8F9FA', clusterBorder: '#E0E3E7', fontSize: '12.5px' },
        });
        const res = await mermaid.render(`mmd_${uid}_${Date.now().toString(36)}`, sanitizeMermaid(code));
        if (!cancelled && mountedRef.current) {
          setSvg(res.svg);
          setErr('');
        }
      } catch (e: any) {
        if (!cancelled && mountedRef.current) {
          setErr(String(e?.message || e || 'Mermaid 渲染失败'));
          setSvg('');
        }
      }
    })();
    return () => {
      cancelled = true;
      mountedRef.current = false;
    };
  }, [code, uid, isDark]);

  return (
    <div className="my-2.5 rounded-lg border border-[var(--divider)] bg-[var(--surface)] overflow-hidden">
      <div className="px-2.5 py-1.5 bg-[var(--rail)] border-b border-[var(--divider)] flex items-center justify-between gap-1.5 text-[11px]">
        <span className="inline-flex items-center gap-1.5 font-medium text-[var(--text-secondary)] truncate min-w-0">
          <Network className="w-3.5 h-3.5 text-[var(--action)] shrink-0" />
          <span className="truncate">Mermaid 图表</span>
        </span>
        <div className="flex items-center gap-0.5 shrink-0">
          {svg && (
            <>
              <button type="button" onClick={() => { setZoom(1); setLightbox(true); }} className="px-1.5 py-0.5 rounded hover:bg-[var(--surface-sunken)] text-[var(--text-secondary)] inline-flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer">
                <Maximize2 className="w-3 h-3 shrink-0" /> 放大
              </button>
              <button type="button" onClick={() => downloadSvgAsPng(svg, 'Code408-Diagram.png', isDark)} className="px-1.5 py-0.5 rounded hover:bg-[var(--surface-sunken)] text-[var(--text-secondary)] inline-flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer">
                <Download className="w-3 h-3 shrink-0" /> PNG
              </button>
            </>
          )}
          <button type="button" onClick={() => setShowRaw((v) => !v)} className="px-1.5 py-0.5 rounded hover:bg-[var(--surface-sunken)] text-[var(--text-secondary)] inline-flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer">
            <Code2 className="w-3 h-3 shrink-0" /> {showRaw ? '图' : '源码'}
          </button>
          <button
            type="button"
            onClick={() => {
              navigator.clipboard?.writeText(code);
              setCopied(true);
              setTimeout(() => setCopied(false), 1500);
            }}
            className="px-1.5 py-0.5 rounded hover:bg-[var(--surface-sunken)] text-[var(--text-secondary)] inline-flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer"
          >
            {copied ? <Check className="w-3 h-3 text-[var(--success)]" /> : <Copy className="w-3 h-3" />}
          </button>
        </div>
      </div>

      {svg && !showRaw ? (
        <div className="p-3 overflow-x-auto bg-[var(--surface)]" dangerouslySetInnerHTML={{ __html: svg }} />
      ) : (
        <div className="p-3 bg-[var(--code-bg)] text-[#CBD7E4] mono text-[11.5px] overflow-x-auto">
          {err && <div className="text-amber-300 mb-1.5 text-[11px]">图表回退源码视图：{err}</div>}
          <pre className="m-0 whitespace-pre">{code}</pre>
        </div>
      )}

      {lightbox && svg && (
        <div className="fixed inset-0 z-50 bg-black/65 flex items-center justify-center p-6" onClick={() => setLightbox(false)}>
          <div className="bg-[var(--surface)] border border-[var(--divider)] rounded-xl max-w-[92vw] max-h-[88vh] flex flex-col overflow-hidden" onClick={(e) => e.stopPropagation()}>
            <div className="px-4 py-2 border-b border-[var(--divider)] flex items-center justify-between gap-4 bg-[var(--rail)]">
              <span className="text-xs font-semibold">全屏矢量图预览</span>
              <div className="flex items-center gap-1.5">
                <button type="button" onClick={() => setZoom((z) => Math.max(0.5, z - 0.25))} className="btn-ghost p-1"><ZoomOut className="w-3.5 h-3.5" /></button>
                <span className="mono text-xs w-12 text-center">{Math.round(zoom * 100)}%</span>
                <button type="button" onClick={() => setZoom((z) => Math.min(2.5, z + 0.25))} className="btn-ghost p-1"><ZoomIn className="w-3.5 h-3.5" /></button>
                <button type="button" onClick={() => downloadSvgAsPng(svg, 'Code408-Diagram.png', isDark)} className="btn-primary text-xs px-2.5 py-1">导出高清 PNG</button>
                <button type="button" onClick={() => setLightbox(false)} className="btn-ghost p-1"><X className="w-4 h-4" /></button>
              </div>
            </div>
            <div className="p-6 overflow-auto flex-1">
              <div style={{ transform: `scale(${zoom})`, transformOrigin: 'top left' }} dangerouslySetInnerHTML={{ __html: svg }} />
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export const RichAiMessage: React.FC<RichAiMessageProps> = ({ text, glossary = [], onJumpChapter }) => {
  if (!text) return null;
  const blocks = text.split(/(```[a-zA-Z0-9_-]*\n[\s\S]*?```)/g);

  return (
    <div className="space-y-2 text-[13.5px] leading-relaxed text-[var(--text)]">
      {blocks.map((blk, bi) => {
        if (!blk.trim()) return null;
        if (blk.startsWith('```') && blk.endsWith('```')) {
          const lines = blk.slice(3, -3).split('\n');
          const lang = (lines[0] || '').trim().toLowerCase();
          const body = lines.slice(1).join('\n').trim();
          if (lang === 'mermaid') return <MermaidBlock key={bi} code={body} />;
          return (
            <div key={bi} className="rounded-lg border border-[var(--code-border)] bg-[var(--code-bg)] overflow-hidden my-2">
              {lang && <div className="px-3 py-1 bg-[var(--code-surface)] border-b border-[var(--code-border)] mono text-[10.5px] text-[var(--code-muted)] uppercase">{lang}</div>}
              <pre className="p-3 m-0 mono text-[12px] text-[var(--code-text)] overflow-x-auto whitespace-pre">{body}</pre>
            </div>
          );
        }

        // Parse lines into tables, headings, blockquotes, lists, paragraphs
        const lines = blk.split('\n');
        const out: React.ReactNode[] = [];
        let i = 0;
        while (i < lines.length) {
          const ln = lines[i];
          if (!ln.trim()) { i++; continue; }

          // Markdown table
          if (ln.includes('|') && i + 1 < lines.length && /^\s*\|?[\s:-]+\|/.test(lines[i + 1])) {
            const parseRow = (r: string) => r.trim().replace(/^\|/, '').replace(/\|$/, '').split('|').map((c) => c.trim());
            const headers = parseRow(ln);
            i += 2;
            const rows: string[][] = [];
            while (i < lines.length && lines[i].includes('|') && lines[i].trim()) {
              rows.push(parseRow(lines[i]));
              i++;
            }
            out.push(
              <div key={`tbl-${bi}-${i}`} className="overflow-x-auto my-2 rounded-lg border border-[var(--divider)]">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-[var(--rail)] border-b border-[var(--divider)]">
                      {headers.map((h, hi) => (
                        <th key={hi} className="px-2.5 py-1.5 font-semibold text-[var(--text)] border-r last:border-r-0 border-[var(--divider)]">
                          <MathText text={h} glossary={glossary} onJumpChapter={onJumpChapter} />
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {rows.map((row, ri) => (
                      <tr key={ri} className="border-b last:border-b-0 border-[var(--divider)] hover:bg-[var(--rail)]/60">
                        {row.map((cell, ci) => (
                          <td key={ci} className="px-2.5 py-1.5 text-[var(--text-secondary)] border-r last:border-r-0 border-[var(--divider)]">
                            <MathText text={cell} glossary={glossary} onJumpChapter={onJumpChapter} />
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            );
            continue;
          }

          // Heading
          const hm = ln.match(/^(#{1,4})\s+(.+)$/);
          if (hm) {
            const lvl = hm[1].length;
            out.push(
              <div key={`h-${bi}-${i}`} className={`font-semibold text-[var(--text)] pt-1.5 ${lvl <= 2 ? 'text-[15px]' : 'text-[13.5px]'}`}>
                <MathText text={hm[2]} glossary={glossary} onJumpChapter={onJumpChapter} />
              </div>
            );
            i++;
            continue;
          }

          // Blockquote
          if (ln.trimStart().startsWith('>')) {
            const qLines: string[] = [];
            while (i < lines.length && lines[i].trimStart().startsWith('>')) {
              qLines.push(lines[i].replace(/^\s*>\s?/, ''));
              i++;
            }
            const joined = qLines.join('\n');
            const isWarn = joined.includes('⚠') || joined.includes('坑');
            out.push(
              <div
                key={`bq-${bi}-${i}`}
                className={`px-3 py-2 rounded-lg border-l-2 text-xs leading-relaxed whitespace-pre-line ${
                  isWarn ? 'bg-[var(--attention-bg)] border-l-[var(--attention)]' : 'bg-[var(--rail)] border-l-[var(--action)]'
                }`}
              >
                <MathText text={joined} glossary={glossary} onJumpChapter={onJumpChapter} />
              </div>
            );
            continue;
          }

          // Bullet / numbered list
          if (/^\s*([-*]|\d+\.)\s+/.test(ln)) {
            const items: string[] = [];
            while (i < lines.length && /^\s*([-*]|\d+\.)\s+/.test(lines[i])) {
              items.push(lines[i].replace(/^\s*([-*]|\d+\.)\s+/, ''));
              i++;
            }
            out.push(
              <ul key={`ul-${bi}-${i}`} className="m-0 pl-4 space-y-1 text-[13px] text-[var(--text-secondary)]">
                {items.map((it, ii) => (
                  <li key={ii}>
                    <MathText text={it} glossary={glossary} onJumpChapter={onJumpChapter} />
                  </li>
                ))}
              </ul>
            );
            continue;
          }

          // Regular paragraph
          const pLines: string[] = [];
          while (
            i < lines.length &&
            lines[i].trim() &&
            !lines[i].match(/^#{1,4}\s+/) &&
            !lines[i].trimStart().startsWith('>') &&
            !/^\s*([-*]|\d+\.)\s+/.test(lines[i]) &&
            !(lines[i].includes('|') && i + 1 < lines.length && /^\s*\|?[\s:-]+\|/.test(lines[i + 1]))
          ) {
            pLines.push(lines[i]);
            i++;
          }
          out.push(
            <p key={`p-${bi}-${i}`} className="m-0 text-[var(--text-secondary)] whitespace-pre-line">
              <MathText text={pLines.join('\n')} glossary={glossary} onJumpChapter={onJumpChapter} />
            </p>
          );
        }

        return <React.Fragment key={bi}>{out}</React.Fragment>;
      })}
    </div>
  );
};
