import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from 'react';
import { CheckCircle2, Info, XCircle } from 'lucide-react';
import { cn } from '@/lib/cn';

type Kind = 'success' | 'error' | 'info';
interface Toast { id: number; kind: Kind; message: string }
interface Api { push: (kind: Kind, message: string) => void }
const Ctx = createContext<Api | null>(null);
let seq = 0;

export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<Toast[]>([]);
  const push = useCallback((kind: Kind, message: string) => {
    const id = ++seq;
    setItems((s) => [...s, { id, kind, message }]);
    window.setTimeout(() => setItems((s) => s.filter((t) => t.id !== id)), 4000);
  }, []);
  const api = useMemo(() => ({ push }), [push]);
  const Icon = { success: CheckCircle2, error: XCircle, info: Info };
  const tone = { success: 'text-success', error: 'text-danger', info: 'text-accent' };
  return (
    <Ctx.Provider value={api}>
      {children}
      <div className="pointer-events-none fixed inset-x-0 bottom-20 z-[60] flex flex-col items-center gap-2 px-4 md:bottom-6" aria-live="polite">
        {items.map((t) => {
          const I = Icon[t.kind];
          return (
            <div key={t.id} className="pointer-events-auto flex w-full max-w-sm items-center gap-3 rounded-card border border-border bg-surface-2 px-4 py-3 text-sm shadow-xl">
              <I className={cn('h-5 w-5 shrink-0', tone[t.kind])} aria-hidden />
              <span>{t.message}</span>
            </div>
          );
        })}
      </div>
    </Ctx.Provider>
  );
}

export function useToast() {
  const c = useContext(Ctx);
  if (!c) throw new Error('useToast must be used inside ToastProvider');
  return {
    success: (m: string) => c.push('success', m),
    error: (m: string) => c.push('error', m),
    info: (m: string) => c.push('info', m),
  };
}
