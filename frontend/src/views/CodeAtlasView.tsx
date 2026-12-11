import React, { useEffect, useState } from 'react';
import { Code2, FolderOpen, Layers } from 'lucide-react';
import { api } from '../api';
import { CodeInspectorPane } from '../components/CodeInspectorPane';
import type { CodeRef, CodeTreeData, FileAnnotation } from '../types';

interface CodeAtlasViewProps {
  projectId: string;
  projectName: string;
  initialRef?: CodeRef | null;
  onJumpChapter: (cid: string) => void;
  onOpenViz: (vizId: string) => void;
  onAskAiAboutCode: (filePath: string, linesText: string, ann?: FileAnnotation | null) => void;
}

export const CodeAtlasView: React.FC<CodeAtlasViewProps> = ({
  projectId,
  projectName,
  initialRef,
  onJumpChapter,
  onOpenViz,
  onAskAiAboutCode,
}) => {
  const [tree, setTree] = useState<CodeTreeData | null>(null);
  const [selectedFile, setSelectedFile] = useState<string>(initialRef?.file || '');
  const [hlStart, setHlStart] = useState<number | undefined>(initialRef?.start_line);
  const [hlEnd, setHlEnd] = useState<number | undefined>(initialRef?.end_line);

  useEffect(() => {
    api.getCodeTree(projectId).then((t) => {
      setTree(t);
      if (initialRef?.file) {
        setSelectedFile(initialRef.file);
        setHlStart(initialRef.start_line);
        setHlEnd(initialRef.end_line);
      } else {
        const first = t.curated[0]?.path || t.extra[0]?.path || '';
        setSelectedFile(first);
        setHlStart(undefined);
        setHlEnd(undefined);
      }
    }).catch(() => {});
  }, [projectId, initialRef]);

  return (
    <div className="h-full flex flex-col">
      <div className="px-5 py-3 border-b border-[var(--divider)] bg-[var(--surface)] flex flex-wrap items-center justify-between gap-2 shrink-0">
        <div>
          <div className="text-sm font-semibold text-[var(--text)] flex items-center gap-2">
            <Code2 className="w-4 h-4 text-[var(--action)]" /> {projectName} · 源码图谱与 408 锚点浏览器
          </div>
          <div className="mono text-[11px] text-[var(--text-muted)]">{tree?.repo_path}</div>
        </div>
      </div>

      <div className="flex-1 min-h-0 grid lg:grid-cols-[270px_1fr] overflow-hidden">
        <aside className="border-r border-[var(--divider)] bg-[var(--rail)] overflow-y-auto p-2.5 space-y-3">
          <div>
            <div className="px-2 py-1 text-[10.5px] font-semibold text-[var(--text-muted)] uppercase tracking-wider flex items-center gap-1">
              <Layers className="w-3 h-3 text-[var(--action)]" /> 含 408 映射的核心文件
            </div>
            <div className="space-y-0.5 mt-1">
              {(tree?.curated || []).map((f) => (
                <button
                  key={f.path}
                  type="button"
                  onClick={() => {
                    setSelectedFile(f.path);
                    setHlStart(undefined);
                    setHlEnd(undefined);
                  }}
                  className={`w-full text-left px-2.5 py-2 rounded-lg text-xs cursor-pointer transition-colors ${
                    selectedFile === f.path
                      ? 'bg-[var(--action-subtle)] text-[var(--action)] font-medium'
                      : 'hover:bg-[var(--surface-hover)] text-[var(--text)]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-1.5">
                    <span className="mono truncate">{f.path.split('/').pop()}</span>
                    {f.annotation_count > 0 && (
                      <span className="text-[10px] px-1.5 rounded bg-[var(--surface)] border border-[var(--divider)] text-[var(--text-secondary)] num shrink-0">
                        {f.annotation_count}
                      </span>
                    )}
                  </div>
                  <div className="text-[11px] text-[var(--text-muted)] truncate mt-0.5">{f.desc}</div>
                </button>
              ))}
            </div>
          </div>

          {tree && tree.extra.length > 0 && (
            <div className="pt-2 border-t border-[var(--divider)]">
              <div className="px-2 py-1 text-[10.5px] font-semibold text-[var(--text-muted)] uppercase tracking-wider flex items-center gap-1">
                <FolderOpen className="w-3 h-3" /> 其他源码文件
              </div>
              <div className="space-y-0.5 mt-1">
                {tree.extra.map((f) => (
                  <button
                    key={f.path}
                    type="button"
                    onClick={() => {
                      setSelectedFile(f.path);
                      setHlStart(undefined);
                      setHlEnd(undefined);
                    }}
                    className={`w-full text-left px-2.5 py-1.5 rounded-md text-xs mono truncate cursor-pointer ${
                      selectedFile === f.path ? 'bg-[var(--action-subtle)] text-[var(--action)] font-medium' : 'hover:bg-[var(--surface-hover)] text-[var(--text-secondary)]'
                    }`}
                  >
                    {f.path}
                  </button>
                ))}
              </div>
            </div>
          )}
        </aside>

        <div className="overflow-y-auto p-4 bg-[var(--canvas)]">
          {selectedFile ? (
            <CodeInspectorPane
              projectId={projectId}
              filePath={selectedFile}
              highlightStart={hlStart}
              highlightEnd={hlEnd}
              fullFile={!hlStart}
              onJumpChapter={onJumpChapter}
              onOpenViz={onOpenViz}
              onAskAiAboutCode={onAskAiAboutCode}
            />
          ) : (
            <div className="py-16 text-center text-xs text-[var(--text-muted)]">请选择左侧源码文件</div>
          )}
        </div>
      </div>
    </div>
  );
};
