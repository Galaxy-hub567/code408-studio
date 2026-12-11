import React from 'react';
import {
  ArrowRight,
  Bot,
  Check,
  Code2,
  Cpu,
  FlaskConical,
  Plus,
} from 'lucide-react';
import type { ChapterData, OverviewData, ProjectItem, RuntimeMode } from '../types';
import { getFeaturedPlateForChapter } from '../data/visualPlates';

interface DashboardViewProps {
  overview: OverviewData;
  chapters: ChapterData[];
  activeProject: ProjectItem | null;
  runtimeMode: RuntimeMode;
  onOpenChapter: (cid: string, tab?: 'code' | 'viz' | 'quiz') => void;
  onOpenProjects: () => void;
  onOpenLab: () => void;
  onOpenPractice: (mode?: string) => void;
  onAskAi: (label: string, prompt: string) => void;
  onToggleRoadmap: (itemId: string, done: boolean) => void;
}

export const DashboardView: React.FC<DashboardViewProps> = ({
  overview,
  chapters,
  activeProject,
  runtimeMode,
  onOpenChapter,
  onOpenProjects,
  onOpenLab,
  onOpenPractice,
  onAskAi,
  onToggleRoadmap,
}) => {
  const { summary } = overview;
  const allMilestones = chapters
    .flatMap((ch) => ch.weeks.map((w) => ({ ...w, chapterId: ch.id, chapterShort: ch.short_title })))
    .sort((a, b) => a.week - b.week);
  const doneCount = allMilestones.filter((m) => overview.roadmap_checks[m.id]).length;

  return (
    <div className="max-w-[1120px] mx-auto px-6 lg:px-10 py-10 space-y-12 animate-rise">
      {/* Spacious Google AI Studio Editorial Hero */}
      <header className="space-y-6 pb-8 border-b border-[var(--divider)]">
        <div className="flex flex-wrap items-end justify-between gap-6">
          <div className="space-y-2 max-w-2xl">
            <div className="text-xs font-medium text-[var(--text-muted)] flex items-center gap-2">
              <span className={`w-2 h-2 rounded-full ${runtimeMode === 'cloud_standalone' ? 'bg-[var(--action)]' : 'bg-[var(--success)]'}`} />
              <span>
                {runtimeMode === 'local_server'
                  ? '本地旗舰引擎 + GPT-5 订阅直连'
                  : runtimeMode === 'cloud_with_bridge'
                    ? '永久云端 + 本机 GPT-5 订阅桥接'
                    : '永久云端独立运行'}
              </span>
              <span>·</span>
              <span className="text-[var(--text)]">{activeProject?.name || 'D.I.O Lab v1.2.3'}</span>
            </div>
            <h1 className="text-3xl sm:text-[34px] font-semibold tracking-tight text-[var(--text)] leading-tight m-0">
              408 数据结构 × 真实工程交叉学习
            </h1>
            <p className="text-[15px] text-[var(--text-secondary)] m-0 leading-relaxed">
              以 2027 王道与严蔚敏双教材为主线，实时对照真实项目源码与手算仿真器，随时唤出你的 GPT-5 订阅深度剖析。
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button type="button" onClick={onOpenProjects} className="btn-ghost text-xs px-4 py-2.5 inline-flex items-center gap-1.5">
              <Plus className="w-3.5 h-3.5" /> 导入任意项目
            </button>
            <button type="button" onClick={() => onOpenChapter('ch7', 'code')} className="btn-primary text-xs px-5 py-2.5 inline-flex items-center gap-1.5">
              进入交叉精学 <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* Clean Open-Canvas KPI Row (Zero cramped bordered spreadsheet strip) */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-6 pt-2">
          <div>
            <div className="text-xs text-[var(--text-muted)]">去重已练 / 常规题库</div>
            <div className="text-2xl font-semibold num text-[var(--text)] mt-1">
              {summary.practiced_unique}{' '}
              <span className="text-sm font-normal text-[var(--text-muted)]">/ {summary.normal_total} 题</span>
            </div>
          </div>
          <div>
            <div className="text-xs text-[var(--text-muted)]">独立盲测池</div>
            <div className="text-2xl font-semibold num text-[var(--text)] mt-1">
              {summary.blind_total}{' '}
              <span className="text-sm font-normal text-[var(--text-muted)]">题隔离</span>
            </div>
          </div>
          <div>
            <div className="text-xs text-[var(--text-muted)]">待复习错题</div>
            <div className={`text-2xl font-semibold num mt-1 ${summary.pending_wrong > 0 ? 'text-[var(--error)]' : 'text-[var(--success)]'}`}>
              {summary.pending_wrong}
            </div>
          </div>
          <div>
            <div className="text-xs text-[var(--text-muted)]">隔天验证掌握</div>
            <div className="text-2xl font-semibold num text-[var(--text)] mt-1">
              {summary.mastered_chapters}{' '}
              <span className="text-sm font-normal text-[var(--text-muted)]">/ 8 章</span>
            </div>
          </div>
        </div>
      </header>

      {/* 2-Column Google AI Studio Gallery-Style Chapter Grid */}
      <section className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-semibold text-[var(--text)] m-0">
              全 8 章双轨学习图谱
            </h2>
            <p className="text-xs text-[var(--text-muted)] m-0 mt-1">
              当前对照工程：{activeProject?.name || 'D.I.O Lab v1.2.3'} · 掌握度需单章 ≥ 2 题答对且跨自然日复测 0 错题
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button type="button" onClick={onOpenLab} className="btn-ghost text-xs px-3.5 py-2 inline-flex items-center gap-1.5">
              <FlaskConical className="w-3.5 h-3.5" /> 实时实验台
            </button>
            <button type="button" onClick={() => onOpenPractice('dio_code')} className="btn-ghost text-xs px-3.5 py-2 inline-flex items-center gap-1.5">
              <Code2 className="w-3.5 h-3.5" /> 源码诊断专练
            </button>
            <button
              type="button"
              onClick={() =>
                onAskAi(
                  `GPT-5 为我规划今日交叉学习`,
                  `我现在在学习 408 数据结构，当前项目是【${activeProject?.name || 'D.I.O Lab'}】，已练 ${summary.practiced_unique}/${summary.normal_total} 题，待复习错题 ${summary.pending_wrong} 道。请帮我规划今天 60 分钟的精确「教材手算 + 源码解剖 + 测验」执行清单。`
                )
              }
              className="btn-ghost text-xs px-3.5 py-2 inline-flex items-center gap-1.5 text-[var(--action)]"
            >
              <Bot className="w-3.5 h-3.5" /> GPT-5 排今日计划
            </button>
          </div>
        </div>

        <div className="grid md:grid-cols-2 gap-7">
          {overview.chapters.map((ch) => {
            const anchorCnt = activeProject?.chapter_counts?.[ch.id] ?? 0;
            const plate = getFeaturedPlateForChapter(ch.id);
            const statusLabel = {
              mastered: '已掌握',
              needs_retest_day: '待隔天测',
              in_progress: '学习中',
              not_started: '未开始',
            }[ch.status];

            return (
              <div
                key={ch.id}
                onClick={() => onOpenChapter(ch.id, 'code')}
                className="flex flex-col gap-3.5 cursor-pointer group"
              >
                {/* Google AI Studio Gallery Card: floating 16:9 Nano Banana visual plate directly on canvas */}
                {plate && (
                  <div className="relative aspect-video rounded-2xl overflow-hidden border border-[var(--divider)] bg-[#F7F6F2] transition-all duration-200 group-hover:border-[var(--control-border)] group-hover:shadow-md">
                    <img
                      src={plate.src}
                      alt={plate.title}
                      loading="lazy"
                      className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.02]"
                    />
                  </div>
                )}

                <div className="px-0.5 space-y-2">
                  <div className="flex items-start justify-between gap-3">
                    <h3 className="text-[16.5px] font-semibold text-[var(--text)] group-hover:text-[var(--action)] transition-colors m-0 leading-snug">
                      {ch.short_title} · {ch.title.split('（')[0]}
                    </h3>
                    <ArrowRight className="w-4 h-4 text-[var(--text-muted)] group-hover:text-[var(--action)] group-hover:translate-x-0.5 transition-all shrink-0 mt-1" />
                  </div>

                  {/* Max 3 monochrome muted metadata chips (AI Studio Gallery rule!) */}
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="studio-chip">王道 {ch.wangdao_pages.split('（')[0]}</span>
                    <span className="studio-chip num">{anchorCnt} 源码锚点</span>
                    <span className="studio-chip">{statusLabel}</span>
                  </div>

                  <p className="text-[13.5px] text-[var(--text-secondary)] leading-relaxed m-0 line-clamp-2">
                    {ch.dio_highlight}
                  </p>

                  <div className="pt-1 flex items-center justify-between text-xs">
                    <span className="text-[var(--text-muted)] num">
                      已练 {ch.practiced_unique}/{ch.normal_total} 题
                    </span>
                    <div className="flex items-center gap-3.5" onClick={(e) => e.stopPropagation()}>
                      <button
                        type="button"
                        onClick={() => onOpenChapter(ch.id, 'viz')}
                        className="text-[var(--text-secondary)] hover:text-[var(--action)] inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Cpu className="w-3.5 h-3.5" /> 图解与仿真
                      </button>
                      <button
                        type="button"
                        onClick={() => onOpenChapter(ch.id, 'code')}
                        className="text-[var(--action)] font-medium hover:underline cursor-pointer"
                      >
                        进入精学 →
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* 12-Week Double-Helix Roadmap */}
      <section className="space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-lg font-semibold text-[var(--text)] m-0">12 周双螺旋打卡计划</h2>
            <p className="text-xs text-[var(--text-muted)] m-0 mt-1">
              每周同时完成「教材手算任务」与「真实工程源码实验」
            </p>
          </div>
          <span className="studio-chip num">
            已完成 {doneCount} / {allMilestones.length} 周
          </span>
        </div>

        <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-4">
          {allMilestones.map((m) => {
            const checked = Boolean(overview.roadmap_checks[m.id]);
            return (
              <div
                key={m.id}
                onClick={() => onToggleRoadmap(m.id, !checked)}
                className={`studio-panel p-5 cursor-pointer transition-colors flex items-start gap-3.5 ${
                  checked ? 'bg-[var(--success-bg)]/40 border-[var(--success)]/30' : 'hover:border-[var(--control-border)]'
                }`}
              >
                <span
                  className={`mt-0.5 w-5 h-5 rounded-full flex items-center justify-center shrink-0 border ${
                    checked
                      ? 'bg-[var(--success)] border-[var(--success)] text-white'
                      : 'border-[var(--control-border)] bg-[var(--canvas)]'
                  }`}
                >
                  {checked && <Check className="w-3 h-3" />}
                </span>
                <div className="min-w-0 space-y-1">
                  <div className="flex items-center gap-2 text-xs">
                    <span className="mono font-semibold text-[var(--action)]">W{m.week}</span>
                    <span className="text-[var(--text-muted)]">{m.chapterShort}</span>
                  </div>
                  <div className={`text-sm font-medium leading-snug ${checked ? 'line-through text-[var(--text-muted)]' : 'text-[var(--text)]'}`}>
                    {m.title}
                  </div>
                  <div className="text-xs text-[var(--text-muted)] leading-relaxed">{m.deliverable}</div>
                </div>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
};
