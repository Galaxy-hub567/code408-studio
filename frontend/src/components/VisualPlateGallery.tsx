import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Bot,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Cpu,
  Download,
  Eye,
  EyeOff,
  HelpCircle,
  Maximize2,
  Play,
  Sparkles,
  X,
  XCircle,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import type { VisualPlate } from '../data/visualPlates';

interface VisualPlateGalleryProps {
  plates: VisualPlate[];
  columns?: 1 | 2;
  onAskAi?: (label: string, prompt: string) => void;
  onOpenSim?: () => void;
}

const InteractivePlateCard: React.FC<{
  plate: VisualPlate;
  onOpenLightbox: () => void;
  onAskAi?: (label: string, prompt: string) => void;
  onOpenSim?: () => void;
}> = ({ plate, onOpenLightbox, onAskAi, onOpenSim }) => {
  const [showPins, setShowPins] = useState(true);
  const [selectedSpotIdx, setSelectedSpotIdx] = useState<number>(0);
  const [quizOpen, setQuizOpen] = useState(false);
  const [pickedOpt, setPickedOpt] = useState<number | null>(null);

  const spots = plate.hotspots || [];
  const activeSpot = spots[selectedSpotIdx] || null;
  const quiz = plate.mini_quiz;
  const answered = pickedOpt !== null;
  const isRight = answered && pickedOpt === quiz.answer_index;

  return (
    <article className="studio-panel overflow-hidden flex flex-col">
      {/* Interactive Visual Canvas with Clickable Hotspot Pins */}
      <div className="relative aspect-video bg-[#F7F6F2] overflow-hidden select-none group">
        <img
          src={plate.src}
          alt={plate.title}
          loading="lazy"
          onClick={onOpenLightbox}
          className="w-full h-full object-cover cursor-zoom-in"
        />

        {/* Interactive Pulsing Hotspot Pins */}
        {showPins &&
          spots.map((spot, idx) => {
            const active = idx === selectedSpotIdx;
            return (
              <button
                key={spot.id}
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setSelectedSpotIdx(idx);
                }}
                style={{ left: `${spot.x}%`, top: `${spot.y}%` }}
                title={`点击查看要点 ${spot.label}：${spot.title}`}
                className={`absolute -translate-x-1/2 -translate-y-1/2 w-7 h-7 rounded-full font-bold text-xs flex items-center justify-center transition-all cursor-pointer shadow-md border-2 border-white ${
                  active
                    ? 'bg-[#1A73E8] text-white scale-115 ring-4 ring-[#1A73E8]/30 z-20'
                    : 'bg-[#1B1C1D]/85 text-white hover:bg-[#1A73E8] hover:scale-110 z-10'
                }`}
              >
                {spot.label}
              </button>
            );
          })}

        {/* Floating Minimalist Top-Right Controls */}
        <div className="absolute top-3 right-3 flex items-center gap-1.5 z-20">
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              setShowPins((v) => !v);
            }}
            className="px-2.5 py-1 rounded-full bg-black/62 hover:bg-black/80 text-white text-[11px] font-medium inline-flex items-center gap-1 backdrop-blur-sm cursor-pointer"
            title={showPins ? '隐藏图上交互标注点' : '显示图上交互标注点'}
          >
            {showPins ? <EyeOff className="w-3 h-3" /> : <Eye className="w-3 h-3" />}
            {showPins ? '隐标注' : '显标注'}
          </button>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onOpenLightbox();
            }}
            className="px-2.5 py-1 rounded-full bg-black/62 hover:bg-black/80 text-white text-[11px] font-medium inline-flex items-center gap-1 backdrop-blur-sm cursor-pointer"
            title="全屏放大精读"
          >
            <Maximize2 className="w-3 h-3" /> 放大
          </button>
        </div>
      </div>

      {/* Interactive Guided Walkthrough & Detail Strip */}
      <div className="p-5 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="space-y-1">
            <h3 className="text-[15.5px] font-semibold text-[var(--text)] m-0 leading-snug">{plate.title}</h3>
            <div className="flex flex-wrap items-center gap-1.5">
              {plate.tags.slice(0, 3).map((t) => (
                <span key={t} className="studio-chip">
                  {t}
                </span>
              ))}
            </div>
          </div>

          {spots.length > 1 && (
            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                onClick={() => {
                  setShowPins(true);
                  setSelectedSpotIdx((i) => (i - 1 + spots.length) % spots.length);
                }}
                className="btn-ghost p-1.5"
                title="上一个图解要点"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
              </button>
              <span className="text-xs text-[var(--text-muted)] num px-1">
                导览 {selectedSpotIdx + 1}/{spots.length}
              </span>
              <button
                type="button"
                onClick={() => {
                  setShowPins(true);
                  setSelectedSpotIdx((i) => (i + 1) % spots.length);
                }}
                className="btn-ghost p-1.5"
                title="下一个图解要点"
              >
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
          )}
        </div>

        {/* Active Hotspot Interactive Explanation Box */}
        {activeSpot && (
          <div className="p-3.5 rounded-xl bg-[var(--canvas)] border border-[var(--divider)] space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <div className="text-xs font-semibold text-[var(--action)] flex items-center gap-1.5">
                <span className="w-5 h-5 rounded-full bg-[var(--action)] text-[var(--on-action)] text-[11px] font-bold inline-flex items-center justify-center shrink-0">
                  {activeSpot.label}
                </span>
                <span>{activeSpot.title}</span>
              </div>
              {onAskAi && (
                <button
                  type="button"
                  onClick={() =>
                    onAskAi(
                      `拆解图解要点：${activeSpot.title}`,
                      `我正在看图解《${plate.title}》的第 ${activeSpot.label} 个核心要点【${activeSpot.title}】（${activeSpot.detail}）。请结合 408 真题考法和当前项目源码，给我再举一个直观例子并列出最容易踩的 1 个坑。`
                    )
                  }
                  className="text-[11px] text-[var(--action)] hover:underline inline-flex items-center gap-1 shrink-0 cursor-pointer"
                >
                  <Bot className="w-3 h-3" /> 问 GPT-5
                </button>
              )}
            </div>
            <p className="text-[13px] text-[var(--text)] leading-relaxed m-0">{activeSpot.detail}</p>
            {activeSpot.exam_tip && (
              <div className="text-xs text-[var(--text-muted)] leading-relaxed">
                <span className="font-medium text-[var(--attention)]">408 考点：</span>
                {activeSpot.exam_tip}
              </div>
            )}
            {activeSpot.code_hint && (
              <div className="text-xs text-[var(--text-secondary)]">
                <span className="font-medium text-[var(--success)]">工程落点：</span>
                {activeSpot.code_hint}
              </div>
            )}
          </div>
        )}

        {/* Action Row: Interactive Mini-Quiz Toggle & Live Simulator Jump */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
          <button
            type="button"
            onClick={() => setQuizOpen((v) => !v)}
            className={`text-xs px-3.5 py-1.5 inline-flex items-center gap-1.5 ${
              quizOpen ? 'btn-primary' : 'btn-ghost'
            }`}
          >
            <HelpCircle className="w-3.5 h-3.5" />
            {quizOpen ? '收起看图快测' : '看图自测（1 题秒验）'}
          </button>

          <div className="flex items-center gap-2">
            {onOpenSim && (
              <button
                type="button"
                onClick={onOpenSim}
                className="btn-ghost text-xs px-3 py-1.5 inline-flex items-center gap-1.5"
              >
                <Cpu className="w-3.5 h-3.5 text-[var(--action)]" /> 动手步进仿真
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                setShowPins(true);
                setSelectedSpotIdx((i) => (i + 1) % Math.max(1, spots.length));
              }}
              className="text-xs text-[var(--text-muted)] hover:text-[var(--text)] inline-flex items-center gap-1 cursor-pointer"
            >
              <Play className="w-3 h-3" /> 下一个要点
            </button>
          </div>
        </div>

        {/* Interactive Mini-Quiz Panel */}
        {quizOpen && (
          <div className="p-4 rounded-xl border border-[var(--divider)] bg-[var(--canvas)] space-y-3 animate-rise">
            <div className="text-[13px] font-medium text-[var(--text)] flex items-start gap-1.5">
              <Sparkles className="w-4 h-4 text-[var(--action)] shrink-0 mt-0.5" />
              <span>{quiz.question}</span>
            </div>
            <div className="grid grid-cols-1 gap-1.5">
              {quiz.options.map((opt, oi) => {
                const isPicked = pickedOpt === oi;
                const isAns = oi === quiz.answer_index;
                let cls = 'border-[var(--divider)] bg-[var(--surface)] hover:border-[var(--control-border)] text-[var(--text)]';
                if (answered) {
                  if (isAns) cls = 'border-[var(--success)] bg-[var(--success-bg)] text-[var(--success)] font-medium';
                  else if (isPicked) cls = 'border-[var(--error)] bg-[var(--error-bg)] text-[var(--error)]';
                  else cls = 'border-[var(--divider)] bg-[var(--surface)] text-[var(--text-muted)] opacity-70';
                }
                return (
                  <button
                    key={oi}
                    type="button"
                    onClick={() => setPickedOpt(oi)}
                    className={`text-left text-xs px-3 py-2 rounded-lg border transition-colors cursor-pointer flex items-center justify-between gap-2 ${cls}`}
                  >
                    <span>
                      {String.fromCharCode(65 + oi)}. {opt}
                    </span>
                    {answered && isAns && <CheckCircle2 className="w-4 h-4 shrink-0" />}
                    {answered && isPicked && !isAns && <XCircle className="w-4 h-4 shrink-0" />}
                  </button>
                );
              })}
            </div>
            {answered && (
              <div className={`text-xs leading-relaxed p-2.5 rounded-lg ${isRight ? 'bg-[var(--success-bg)] text-[var(--success)]' : 'bg-[var(--attention-bg)] text-[var(--attention)]'}`}>
                <strong>{isRight ? '答对了！' : '再看一眼图解：'}</strong>
                {quiz.explain}
              </div>
            )}
          </div>
        )}
      </div>
    </article>
  );
};

export const VisualPlateGallery: React.FC<VisualPlateGalleryProps> = ({
  plates,
  columns = 2,
  onAskAi,
  onOpenSim,
}) => {
  const [activeIdx, setActiveIdx] = useState<number | null>(null);
  const [zoom, setZoom] = useState(1);

  const activePlate = activeIdx !== null ? plates[activeIdx] : null;

  useEffect(() => {
    if (activeIdx === null) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setActiveIdx(null);
      else if (e.key === 'ArrowRight') {
        setZoom(1);
        setActiveIdx((i) => (i === null ? null : (i + 1) % plates.length));
      } else if (e.key === 'ArrowLeft') {
        setZoom(1);
        setActiveIdx((i) => (i === null ? null : (i - 1 + plates.length) % plates.length));
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [activeIdx, plates.length]);

  if (!plates.length) return null;

  return (
    <>
      <div className={columns === 2 ? 'grid grid-cols-1 md:grid-cols-2 gap-6' : 'space-y-6'}>
        {plates.map((plate, idx) => (
          <InteractivePlateCard
            key={plate.id}
            plate={plate}
            onOpenLightbox={() => {
              setZoom(1);
              setActiveIdx(idx);
            }}
            onAskAi={onAskAi}
            onOpenSim={onOpenSim}
          />
        ))}
      </div>

      {/* Fullscreen High-Res Lightbox (portaled to document.body for dead-center viewport placement) */}
      {activePlate &&
        activeIdx !== null &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            role="dialog"
            aria-modal="true"
            aria-label={activePlate.title}
            className="fixed inset-0 z-50 bg-black/78 backdrop-blur-sm flex items-center justify-center p-4 sm:p-8"
            onClick={() => setActiveIdx(null)}
          >
            <div
              className="bg-[var(--surface)] border border-[var(--divider)] rounded-2xl w-full max-w-[1180px] max-h-[92vh] flex flex-col overflow-hidden animate-rise"
              style={{ boxShadow: 'var(--shadow-3)' }}
              onClick={(e) => e.stopPropagation()}
            >
              <div className="px-5 py-3 border-b border-[var(--divider)] flex items-center justify-between gap-4 bg-[var(--rail)] shrink-0">
                <div className="min-w-0">
                  <div className="text-sm font-semibold text-[var(--text)] truncate">{activePlate.title}</div>
                  <div className="text-xs text-[var(--text-muted)] truncate">{activePlate.subtitle}</div>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  {plates.length > 1 && (
                    <>
                      <button
                        type="button"
                        onClick={() => {
                          setZoom(1);
                          setActiveIdx((activeIdx - 1 + plates.length) % plates.length);
                        }}
                        className="btn-ghost p-1.5"
                        title="上一张 (←)"
                      >
                        <ChevronLeft className="w-4 h-4" />
                      </button>
                      <span className="text-xs text-[var(--text-muted)] num px-1">
                        {activeIdx + 1}/{plates.length}
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          setZoom(1);
                          setActiveIdx((activeIdx + 1) % plates.length);
                        }}
                        className="btn-ghost p-1.5"
                        title="下一张 (→)"
                      >
                        <ChevronRight className="w-4 h-4" />
                      </button>
                    </>
                  )}
                  <button type="button" onClick={() => setZoom((z) => Math.max(0.75, z - 0.25))} className="btn-ghost p-1.5" title="缩小">
                    <ZoomOut className="w-4 h-4" />
                  </button>
                  <span className="mono text-xs w-11 text-center text-[var(--text-secondary)]">{Math.round(zoom * 100)}%</span>
                  <button type="button" onClick={() => setZoom((z) => Math.min(2.25, z + 0.25))} className="btn-ghost p-1.5" title="放大">
                    <ZoomIn className="w-4 h-4" />
                  </button>
                  <a
                    href={activePlate.src}
                    download={`${activePlate.id}.webp`}
                    className="btn-ghost text-xs px-3 py-1.5 inline-flex items-center gap-1 no-underline"
                  >
                    <Download className="w-3.5 h-3.5" /> 下载原图
                  </a>
                  <button type="button" onClick={() => setActiveIdx(null)} className="btn-ghost p-1.5" title="关闭 (Esc)">
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </div>

              <div className="flex-1 min-h-[360px] max-h-[74vh] overflow-auto p-5 bg-[#F7F6F2] flex items-center justify-center">
                <img
                  src={activePlate.src}
                  alt={activePlate.title}
                  style={{ width: zoom === 1 ? '100%' : `${Math.round(zoom * 100)}%`, maxWidth: zoom === 1 ? '1080px' : 'none' }}
                  className="block h-auto rounded-xl shadow-sm transition-all duration-150"
                />
              </div>

              <div className="px-5 py-3 border-t border-[var(--divider)] bg-[var(--surface)] text-xs text-[var(--text-secondary)] leading-relaxed shrink-0">
                {activePlate.caption}
              </div>
            </div>
          </div>,
          document.body
        )}
    </>
  );
};
