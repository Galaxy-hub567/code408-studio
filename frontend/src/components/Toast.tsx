import React, { useCallback, useState } from 'react';
import { CheckCircle2, Info, AlertCircle } from 'lucide-react';

export interface ToastItem {
  id: number;
  kind: 'ok' | 'info' | 'err';
  text: string;
}

export function useToast() {
  const [items, setItems] = useState<ToastItem[]>([]);
  const push = useCallback((text: string, kind: 'ok' | 'info' | 'err' = 'info') => {
    const id = Date.now() + Math.floor(Math.random() * 1000);
    setItems((prev) => [...prev.slice(-3), { id, kind, text }]);
    window.setTimeout(() => {
      setItems((prev) => prev.filter((x) => x.id !== id));
    }, 3200);
  }, []);

  const node = (
    <div className="fixed bottom-5 right-5 z-50 flex flex-col gap-2 pointer-events-none">
      {items.map((t) => (
        <div
          key={t.id}
          className={`pointer-events-auto flex items-center gap-2 px-3.5 py-2.5 rounded-xl border shadow-[var(--shadow-2)] text-sm font-medium animate-rise ${
            t.kind === 'ok'
              ? 'bg-[var(--success-bg)] text-[var(--success)] border-[var(--success)]/30'
              : t.kind === 'err'
                ? 'bg-[var(--error-bg)] text-[var(--error)] border-[var(--error)]/30'
                : 'bg-[var(--surface)] text-[var(--text)] border-[var(--divider)]'
          }`}
        >
          {t.kind === 'ok' ? (
            <CheckCircle2 className="w-4 h-4 shrink-0" />
          ) : t.kind === 'err' ? (
            <AlertCircle className="w-4 h-4 shrink-0" />
          ) : (
            <Info className="w-4 h-4 shrink-0 text-[var(--action)]" />
          )}
          <span>{t.text}</span>
        </div>
      ))}
    </div>
  );

  return { push, node };
}
