import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Bot,
  Code2,
  FolderGit2,
  FolderUp,
  GitCommitHorizontal,
  Github,
  HardDrive,
  KeyRound,
  Layers,
  Network,
  Plus,
  Trash2,
} from 'lucide-react';
import { api } from '../api';
import type { CodeRef, GitDiffResult, ProjectItem, RuntimeMode } from '../types';

interface ProjectsHubViewProps {
  projects: ProjectItem[];
  activeProjectId: string;
  runtimeMode: RuntimeMode;
  onSelectProject: (pid: string) => void;
  onProjectsChanged: (selectId?: string) => void;
  onJumpCode: (pid: string, ref: CodeRef) => void;
  onAskAi: (label: string, prompt: string) => void;
  onToast: (msg: string, kind?: 'ok' | 'info' | 'err') => void;
}

const CH_LABELS: Array<[string, string]> = [
  ['ch1', '第1章 复杂度'],
  ['ch2', '第2章 线性表'],
  ['ch3', '第3章 栈队列'],
  ['ch4', '第4章 串匹配'],
  ['ch5', '第5章 树结构'],
  ['ch6', '第6章 图遍历'],
  ['ch7', '第7章 查找索引'],
  ['ch8', '第8章 排序堆'],
];

export const ProjectsHubView: React.FC<ProjectsHubViewProps> = ({
  projects,
  activeProjectId,
  runtimeMode,
  onSelectProject,
  onProjectsChanged,
  onJumpCode,
  onAskAi,
  onToast,
}) => {
  const [importTab, setImportTab] = useState<'github' | 'upload' | 'local_dir' | 'snippet'>('github');
  const [ghUrl, setGhUrl] = useState('');
  const [ghToken, setGhToken] = useState('');
  const [localPath, setLocalPath] = useState('D:\\AntigravityProjects\\dio-408-study-lab');
  const [projName, setProjName] = useState('');
  const [snippetFile, setSnippetFile] = useState('solution.py');
  const [snippetCode, setSnippetCode] = useState('');
  const [busy, setBusy] = useState(false);

  // Git Diff incremental complexity auditor
  const [diffPath, setDiffPath] = useState('D:\\AntigravityProjects\\dio-408-study-lab');
  const [diffRef, setDiffRef] = useState('HEAD~1');
  const [diffBusy, setDiffBusy] = useState(false);
  const [diffRes, setDiffRes] = useState<GitDiffResult | null>(null);
  const [engineLabel, setEngineLabel] = useState<string>('');

  useEffect(() => {
    api
      .getHealthInfo()
      .then((h) => setEngineLabel(h.ast_engine?.label || ''))
      .catch(() => {});
  }, [runtimeMode]);

  const activeProj = projects.find((p) => p.id === activeProjectId) || projects[0];

  const handleRunGitDiff = async () => {
    setDiffBusy(true);
    try {
      const res = await api.analyzeGitDiff(diffPath, diffRef);
      setDiffRes(res);
      onToast(`Git 增量体检完成：变更 ${(res.changed_files || []).length} 文件，检出 ${res.alert_count || 0} 处 408 复杂度关注点`, 'ok');
    } catch (e: any) {
      onToast(e?.message || 'Git Diff 体检失败', 'err');
    } finally {
      setDiffBusy(false);
    }
  };

  const handleImport = async () => {
    setBusy(true);
    try {
      let created: ProjectItem;
      if (importTab === 'github') {
        created = await api.importProject({
          source_type: 'github',
          url: ghUrl,
          github_token: ghToken.trim() || undefined,
          name: projName,
        });
      } else if (importTab === 'local_dir') {
        created = await api.importProject({ source_type: 'local_dir', path: localPath, name: projName });
      } else {
        created = await api.importProject({ source_type: 'snippet', filename: snippetFile, code: snippetCode, name: projName });
      }
      onToast(`成功导入并剖析《${created.name}》：发现 ${created.anchor_count} 个 408 交互点！`, 'ok');
      setProjName('');
      setGhUrl('');
      setGhToken('');
      setSnippetCode('');
      onProjectsChanged(created.id);
    } catch (e: any) {
      onToast(e?.message || '导入项目失败', 'err');
    } finally {
      setBusy(false);
    }
  };

  const handleFolderUpload = async (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    setBusy(true);
    try {
      const allowed = /\.(py|ts|tsx|js|jsx|c|cpp|h|java|go|rs|sql)$/i;
      const skip = /(node_modules|\.git|__pycache__|dist\/|build\/|\.min\.)/i;
      const picked: Array<{ path: string; content: string }> = [];
      let rootName = '';
      for (const f of Array.from(fileList)) {
        const rel = (f as any).webkitRelativePath || f.name;
        if (!rootName && rel.includes('/')) rootName = rel.split('/')[0];
        if (!allowed.test(rel) || skip.test(rel) || f.size > 160000 || f.size < 20) continue;
        picked.push({ path: rel, content: await f.text() });
        if (picked.length >= 60) break;
      }
      if (picked.length === 0) throw new Error('所选文件夹中未发现支持的源码文件（.py/.ts/.js/.c/.cpp/.java/.go/.sql）');
      const created = await api.importProject({ source_type: 'upload', name: projName || rootName || '本地上传项目', files: picked });
      onToast(`已分析 ${created.file_count} 个文件，检测到 ${created.anchor_count} 个 408 数据结构交互点！`, 'ok');
      setProjName('');
      onProjectsChanged(created.id);
    } catch (e: any) {
      onToast(e?.message || '上传分析失败', 'err');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="max-w-[1180px] mx-auto p-6 space-y-6 animate-rise">
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-4 pb-4 border-b border-[var(--divider)]">
        <div>
          <h1 className="text-xl font-semibold text-[var(--text)] m-0">任意项目 × 408 数据结构自动剖析中心</h1>
          <p className="text-xs text-[var(--text-muted)] m-0 mt-1">
            导入任何 GitHub 公开仓库、上传本地项目目录或扫描硬盘工程，引擎将自动定位该代码库与 408 全部 8 章的精确交互行号与复杂度瓶颈。
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {engineLabel && (
            <span className="studio-chip mono text-[11px] text-[var(--action)]">{engineLabel}</span>
          )}
          <span className="text-xs text-[var(--text-muted)] num">当前共管理 {projects.length} 个项目</span>
        </div>
      </div>

      {/* Add Project Panel */}
      <section className="studio-panel overflow-hidden">
        <div className="px-4 py-2.5 bg-[var(--rail)] border-b border-[var(--divider)] flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1.5">
            {(
              [
                ['github', 'GitHub 仓库 URL', Github],
                ['upload', '上传本地文件夹 / 多文件', FolderUp],
                ['local_dir', '扫描本机路径 (AST 深度)', HardDrive],
                ['snippet', '粘贴单文件代码', Code2],
              ] as const
            ).map(([k, lbl, Icon]) => (
              <button
                key={k}
                type="button"
                onClick={() => setImportTab(k)}
                className={`px-3 py-1.5 rounded-md text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer ${
                  importTab === k ? 'bg-[var(--surface)] text-[var(--action)] border border-[var(--divider)] shadow-xs' : 'text-[var(--text-secondary)] hover:bg-[var(--surface-hover)]'
                }`}
              >
                <Icon className="w-3.5 h-3.5" /> {lbl}
              </button>
            ))}
          </div>
          <input
            value={projName}
            onChange={(e) => setProjName(e.target.value)}
            placeholder="自定义项目名称（选填）"
            className="px-2.5 py-1 rounded-md border border-[var(--divider)] bg-[var(--surface)] text-xs w-48"
          />
        </div>

        <div className="p-4 space-y-3">
          {importTab === 'github' && (
            <div className="space-y-2.5">
              <div className="flex flex-wrap gap-2">
                <input
                  value={ghUrl}
                  onChange={(e) => setGhUrl(e.target.value)}
                  placeholder="粘贴任意公开 GitHub 仓库地址，例如 https://github.com/pallets/flask"
                  className="flex-1 min-w-[260px] px-3 py-2 rounded-lg border border-[var(--divider)] bg-[var(--rail)] mono text-xs"
                />
                <button type="button" disabled={busy || !ghUrl.trim()} onClick={handleImport} className="btn-primary text-xs px-4 py-2 inline-flex items-center gap-1.5">
                  <Plus className="w-3.5 h-3.5" /> {busy ? '拉取并剖析中…' : '导入并自动匹配 408'}
                </button>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-[11px] text-[var(--text-muted)] inline-flex items-center gap-1">
                  <KeyRound className="w-3 h-3" /> 私有仓库 PAT（选填，仅本次内存请求，绝不落盘）：
                </span>
                <input
                  type="password"
                  value={ghToken}
                  onChange={(e) => setGhToken(e.target.value)}
                  placeholder="ghp_...（公开仓库留空即可）"
                  className="px-2.5 py-1 rounded-md border border-[var(--divider)] bg-[var(--rail)] mono text-[11px] w-64"
                />
              </div>
              <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-[var(--text-muted)]">
                <span>一键试玩经典开源项目：</span>
                {[
                  ['Flask (Python Web)', 'https://github.com/pallets/flask'],
                  ['FastAPI (路由树/依赖图)', 'https://github.com/fastapi/fastapi'],
                  ['D.I.O Lab v1.2', 'https://github.com/Galaxy-hub567/dio-lab-v12'],
                ].map(([label, url]) => (
                  <button key={label} type="button" onClick={() => setGhUrl(url)} className="px-2 py-0.5 rounded bg-[var(--surface-sunken)] hover:text-[var(--action)] cursor-pointer">
                    {label}
                  </button>
                ))}
              </div>
            </div>
          )}

          {importTab === 'upload' && (
            <div className="p-6 rounded-lg border border-dashed border-[var(--control-border)] bg-[var(--rail)] text-center space-y-2">
              <FolderUp className="w-6 h-6 mx-auto text-[var(--action)]" />
              <div className="text-xs font-medium text-[var(--text)]">选择任意本地项目文件夹或多个源码文件（纯浏览器解析，云端永久网址也可用）</div>
              <div className="flex justify-center gap-2 pt-1">
                <label className="btn-primary text-xs px-4 py-2 inline-flex items-center gap-1.5 cursor-pointer">
                  选择整个项目文件夹
                  <input
                    type="file"
                    multiple
                    {...({ webkitdirectory: '' } as any)}
                    className="hidden"
                    onChange={(e) => handleFolderUpload(e.target.files)}
                  />
                </label>
                <label className="btn-ghost text-xs px-4 py-2 inline-flex items-center gap-1.5 cursor-pointer">
                  多选源码文件
                  <input type="file" multiple accept=".py,.ts,.tsx,.js,.jsx,.c,.cpp,.h,.java,.go,.rs,.sql" className="hidden" onChange={(e) => handleFolderUpload(e.target.files)} />
                </label>
              </div>
            </div>
          )}

          {importTab === 'local_dir' && (
            <div className="space-y-2">
              <div className="flex flex-wrap gap-2">
                <input
                  value={localPath}
                  onChange={(e) => setLocalPath(e.target.value)}
                  placeholder="输入本地文件夹绝对路径，如 D:\AntigravityProjects\zju-psych-exam-trainer"
                  className="flex-1 min-w-[260px] px-3 py-2 rounded-lg border border-[var(--divider)] bg-[var(--rail)] mono text-xs"
                />
                <button type="button" disabled={busy || !localPath.trim()} onClick={handleImport} className="btn-primary text-xs px-4 py-2">
                  {busy ? 'AST 扫描中…' : '扫描并解析 408 锚点'}
                </button>
              </div>
              {runtimeMode === 'cloud_standalone' && (
                <div className="text-[11px] text-[var(--attention)]">
                  提示：当前为纯云端静态模式，直接扫描本地硬盘路径需先启动 `start_study_lab.bat`；云端请改用「上传本地文件夹」或「GitHub URL」。
                </div>
              )}
            </div>
          )}

          {importTab === 'snippet' && (
            <div className="space-y-2">
              <div className="flex items-center gap-2">
                <input value={snippetFile} onChange={(e) => setSnippetFile(e.target.value)} className="px-2.5 py-1.5 rounded-md border border-[var(--divider)] bg-[var(--rail)] mono text-xs w-44" />
                <button type="button" disabled={busy || !snippetCode.trim()} onClick={handleImport} className="btn-primary text-xs px-4 py-1.5">
                  立即剖析这段代码
                </button>
              </div>
              <textarea
                rows={5}
                value={snippetCode}
                onChange={(e) => setSnippetCode(e.target.value)}
                placeholder="粘贴任意 Python / JS / TS / C / C++ / SQL 代码，立即识别其中的 408 数据结构与复杂度瓶颈…"
                className="w-full p-3 rounded-lg border border-[var(--divider)] bg-[var(--code-bg)] text-[var(--code-text)] mono text-xs"
              />
            </div>
          )}
        </div>
      </section>

      {/* Project Roster + Active Project 408 Coverage Breakdown */}
      <div className="grid lg:grid-cols-[280px_1fr] gap-5 items-start">
        <div className="studio-panel p-2 space-y-1">
          <div className="px-2.5 py-1.5 text-[11px] font-semibold text-[var(--text-muted)] uppercase tracking-wider">已收录项目列表</div>
          {projects.map((p) => {
            const active = p.id === activeProj?.id;
            return (
              <div
                key={p.id}
                onClick={() => onSelectProject(p.id)}
                className={`px-3 py-2.5 rounded-lg cursor-pointer flex items-start justify-between gap-2 transition-colors ${
                  active ? 'bg-[var(--action-subtle)] text-[var(--action)]' : 'hover:bg-[var(--rail)] text-[var(--text)]'
                }`}
              >
                <div className="min-w-0">
                  <div className="font-semibold text-xs truncate flex items-center gap-1.5">
                    <FolderGit2 className="w-3.5 h-3.5 shrink-0" /> {p.name}
                  </div>
                  <div className="text-[11px] text-[var(--text-muted)] mt-0.5 num">
                    {p.file_count} 文件 · 命中 {p.matched_chapters.length}/8 章 · {p.anchor_count} 锚点
                  </div>
                </div>
                {!p.builtin && (
                  <button
                    type="button"
                    onClick={async (e) => {
                      e.stopPropagation();
                      await api.deleteProject(p.id);
                      onToast(`已移除项目 ${p.name}`, 'info');
                      onProjectsChanged('dio-lab');
                    }}
                    className="p-1 rounded hover:bg-[var(--error-bg)] text-[var(--text-muted)] hover:text-[var(--error)] cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            );
          })}
        </div>

        {activeProj && (
          <div className="studio-panel p-5 space-y-5">
            <div className="flex flex-wrap items-start justify-between gap-3 pb-3 border-b border-[var(--divider)]">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-base font-semibold text-[var(--text)]">{activeProj.name}</span>
                  {activeProj.ast_engine && (
                    <span className="studio-chip mono text-[10.5px]">{activeProj.ast_engine}</span>
                  )}
                </div>
                <div className="mono text-[11px] text-[var(--text-muted)] mt-0.5">{activeProj.source_label}</div>
              </div>
              <button
                type="button"
                onClick={() =>
                  onAskAi(
                    `GPT-5 深度总结：${activeProj.name} × 408 全景映射`,
                    `请针对项目【${activeProj.name}】（扫描到 ${activeProj.file_count} 文件、${activeProj.total_lines} 行、各章锚点数：${JSON.stringify(activeProj.chapter_counts)}），输出一份旗舰级交叉学习剖析：\n1. 用 Mermaid flowchart LR 画出「408 八章 ↔ 本项目核心模块 ↔ 未来架构演进」全景图；\n2. 用 Markdown 表格列出最值得优先解剖的 5 个源码落点及复杂度；\n3. 给出针对本项目的 2 周交叉学习顺序建议。`
                  )
                }
                className="btn-primary text-xs px-3.5 py-2 inline-flex items-center gap-1.5"
              >
                <Bot className="w-3.5 h-3.5" /> 让 GPT-5 深度剖析此项目 × 408
              </button>
            </div>

            {/* 8-Chapter Interaction Matrix */}
            <div className="space-y-2">
              <div className="text-xs font-semibold text-[var(--text)] flex items-center gap-1.5">
                <Layers className="w-3.5 h-3.5 text-[var(--action)]" /> 本项目与 408 全 8 章交互强度分布
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {CH_LABELS.map(([cid, lbl]) => {
                  const cnt = activeProj.chapter_counts?.[cid] || 0;
                  return (
                    <div key={cid} className="p-2.5 rounded-lg border border-[var(--divider)] bg-[var(--rail)]">
                      <div className="flex items-center justify-between text-xs">
                        <span className="text-[var(--text-secondary)]">{lbl}</span>
                        <span className={`mono font-bold num ${cnt > 0 ? 'text-[var(--action)]' : 'text-[var(--text-muted)]'}`}>{cnt}</span>
                      </div>
                      <div className="h-1.5 rounded-full bg-[var(--divider)] mt-2 overflow-hidden">
                        <div className="h-full bg-[var(--action)] rounded-full" style={{ width: `${Math.min(100, cnt * 14)}%` }} />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Cross-File Call Graph */}
            {activeProj.call_graph && activeProj.call_graph.length > 0 && (
              <div className="space-y-2">
                <div className="text-xs font-semibold text-[var(--text)] flex items-center gap-1.5">
                  <Network className="w-3.5 h-3.5 text-[var(--action)]" /> Tree-sitter 跨文件函数调用图（{activeProj.call_graph.length} 条有向边）
                </div>
                <div className="max-h-[200px] overflow-y-auto border border-[var(--divider)] rounded-lg divide-y divide-[var(--divider)]">
                  {activeProj.call_graph.slice(0, 24).map((edge, idx) => (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => onJumpCode(activeProj.id, { file: edge.caller_file, start_line: Math.max(1, edge.line - 2), end_line: edge.line + 10 })}
                      className="w-full text-left px-3 py-2 hover:bg-[var(--rail)] flex flex-wrap items-center justify-between gap-2 text-[11.5px] cursor-pointer"
                    >
                      <span className="mono text-[var(--text)]">
                        <span className="text-[var(--text-muted)]">{edge.caller_file.split('/').pop()}:</span>
                        <strong>{edge.caller}</strong>
                        <span className="mx-1.5 text-[var(--action)]">→</span>
                        <span className="text-[var(--text-muted)]">{edge.target_file.split('/').pop()}:</span>
                        <strong className="text-[var(--action)]">{edge.callee}()</strong>
                      </span>
                      <span className="mono text-[10.5px] text-[var(--text-muted)]">L{edge.line}</span>
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Detected Complexity Hotspots */}
            {activeProj.hotspots && activeProj.hotspots.length > 0 && (
              <div className="space-y-2">
                <div className="text-xs font-semibold text-[var(--attention)] flex items-center gap-1.5">
                  <AlertTriangle className="w-3.5 h-3.5" /> AST 自动检出的复杂度热点（嵌套循环）
                </div>
                <div className="space-y-1.5">
                  {activeProj.hotspots.slice(0, 6).map((h, i) => (
                    <div key={i} className="p-2.5 rounded-lg border border-[var(--divider)] bg-[var(--rail)] flex flex-wrap items-center justify-between gap-2 text-xs">
                      <div>
                        <span className="font-semibold text-[var(--text)]">{h.title}</span>
                        <span className="block text-[11px] text-[var(--text-muted)] mt-0.5">{h.advice}</span>
                      </div>
                      <button
                        type="button"
                        onClick={() => onJumpCode(activeProj.id, { file: h.file, start_line: Math.max(1, h.line - 3), end_line: h.line + 12 })}
                        className="btn-ghost text-[11px] px-2.5 py-1 mono"
                      >
                        {h.file}:{h.line} →
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Detected Line-Level Anchors Table */}
            {activeProj.anchors && activeProj.anchors.length > 0 && (
              <div className="space-y-2">
                <div className="text-xs font-semibold text-[var(--text)]">自动定位的源码 × 408 精确行号锚点（点击直达源码高亮）</div>
                <div className="max-h-[340px] overflow-y-auto border border-[var(--divider)] rounded-lg divide-y divide-[var(--divider)]">
                  {activeProj.anchors.slice(0, 40).map((a, idx) => (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => onJumpCode(activeProj.id, { file: a.file, start_line: a.start_line, end_line: a.end_line })}
                      className="w-full text-left px-3 py-2.5 hover:bg-[var(--rail)] flex flex-wrap items-center justify-between gap-2 text-xs cursor-pointer"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2">
                          <span className="font-semibold text-[var(--action)] shrink-0">{a.chapter_short}</span>
                          <span className="font-medium text-[var(--text)] truncate">{a.symbol}</span>
                        </div>
                        <div className="text-[11px] text-[var(--text-muted)] truncate mt-0.5">{a.summary}</div>
                      </div>
                      <span className="mono text-[11px] text-[var(--text-secondary)] shrink-0">
                        {a.file} L{a.start_line}
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </div>
      {/* Git Diff Incremental Complexity Auditor */}
      <section className="studio-panel p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <div className="text-sm font-semibold text-[var(--text)] flex items-center gap-1.5">
              <GitCommitHorizontal className="w-4 h-4 text-[var(--action)]" /> Git 增量提交 408 复杂度体检 (`git diff`)
            </div>
            <div className="text-xs text-[var(--text-muted)] mt-0.5">
              自动扫描最近一次或多次提交中新增的嵌套循环、线性头删 `pop(0)`、无索引 `LIKE &apos;%...&apos;` 与 `SELECT *`，提交前把性能坑扼杀在摇篮里。
            </div>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <input
            value={diffPath}
            onChange={(e) => setDiffPath(e.target.value)}
            placeholder="本地 Git 仓库路径，如 D:\AntigravityProjects\dio-408-study-lab"
            className="flex-1 min-w-[240px] px-3 py-1.5 rounded-lg border border-[var(--divider)] bg-[var(--rail)] mono text-xs"
          />
          <select
            value={diffRef}
            onChange={(e) => setDiffRef(e.target.value)}
            className="px-2.5 py-1.5 rounded-lg border border-[var(--divider)] bg-[var(--surface)] mono text-xs"
          >
            <option value="HEAD~1">对比 HEAD~1（最近 1 次提交）</option>
            <option value="HEAD~3">对比 HEAD~3（最近 3 次提交）</option>
            <option value="HEAD~5">对比 HEAD~5（最近 5 次提交）</option>
            <option value="HEAD">对比工作区未提交修改</option>
          </select>
          <button type="button" disabled={diffBusy} onClick={handleRunGitDiff} className="btn-primary text-xs px-4 py-1.5">
            {diffBusy ? '分析 Diff 中…' : '执行增量体检'}
          </button>
        </div>

        {diffRes && (
          <div className="pt-2 space-y-2 animate-rise">
            <div className="flex flex-wrap items-center gap-2 text-xs text-[var(--text-secondary)]">
              <span className="studio-chip num">变更文件 {(diffRes.changed_files || []).length}</span>
              <span className="studio-chip text-[var(--success)] num">+{diffRes.added_lines || 0} 行</span>
              <span className="studio-chip text-[var(--error)] num">-{diffRes.removed_lines || 0} 行</span>
              <span className="studio-chip text-[var(--attention)] num">408 复杂度提醒 {diffRes.alert_count || 0} 处</span>
              {diffRes.ast_engine && <span className="studio-chip mono text-[10.5px]">{diffRes.ast_engine}</span>}
            </div>
            {(diffRes.alerts || []).length === 0 ? (
              <div className="p-3 rounded-lg bg-[var(--success-bg)] text-[var(--success)] text-xs">
                ✓ 本次变更未发现明显的高复杂度反模式（嵌套循环 / 队头搬移 / 前导通配符扫描）。
              </div>
            ) : (
              <div className="space-y-2 max-h-[260px] overflow-y-auto">
                {(diffRes.alerts || []).slice(0, 30).map((al, j) => (
                  <div key={j} className="p-3 rounded-lg border border-[var(--divider)] bg-[var(--rail)] space-y-1 text-xs">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-semibold text-[var(--attention)]">
                        [{(al.chapter_id || 'ch1').toUpperCase()}] {al.title}
                      </span>
                      <span className="mono text-[10.5px] text-[var(--text-muted)] shrink-0">
                        {al.file}:L{al.line}
                      </span>
                    </div>
                    <div className="text-[11.5px] text-[var(--text-secondary)] leading-relaxed">{al.advice}</div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </section>
    </div>
  );
};
