import { createContext, useContext, useState, useCallback, type ReactNode } from 'react';

type ToastVariant = 'success' | 'error' | 'info';
interface ToastItem { id: number; message: string; variant: ToastVariant }
interface ToastCtx { toast: (message: string, variant?: ToastVariant) => void }

const Ctx = createContext<ToastCtx | null>(null);
let seq = 0;

const ICON_PATH: Record<ToastVariant, string> = {
  success: 'M5 13l4 4L19 7',
  error: 'M6 18L18 6M6 6l12 12',
  info: 'M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z',
};
const ACCENT: Record<ToastVariant, string> = {
  success: 'border-l-emerald-500 text-emerald-500',
  error: 'border-l-rose-500 text-rose-500',
  info: 'border-l-primary-500 text-primary-500',
};

function Toaster({ items, onClose }: { items: ToastItem[]; onClose: (id: number) => void }) {
  return (
    <div className="fixed bottom-5 right-5 z-[200] flex flex-col gap-2 pointer-events-none">
      {items.map((t) => (
        <div
          key={t.id}
          className={`pointer-events-auto flex items-center gap-3 min-w-[260px] max-w-sm pl-3 pr-3 py-3 rounded-xl shadow-lg border border-neutral-200 dark:border-neutral-800 border-l-4 bg-white dark:bg-neutral-900 animate-dropdown-in ${ACCENT[t.variant]}`}
        >
          <svg className="w-5 h-5 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d={ICON_PATH[t.variant]} />
          </svg>
          <span className="text-sm font-medium text-neutral-800 dark:text-neutral-100 flex-1">{t.message}</span>
          <button onClick={() => onClose(t.id)} aria-label="Dismiss" className="text-neutral-300 hover:text-neutral-500 dark:hover:text-neutral-300 text-lg leading-none">×</button>
        </div>
      ))}
    </div>
  );
}

export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<ToastItem[]>([]);
  const remove = useCallback((id: number) => setItems((l) => l.filter((t) => t.id !== id)), []);
  const toast = useCallback((message: string, variant: ToastVariant = 'success') => {
    const id = ++seq;
    setItems((l) => [...l, { id, message, variant }]);
    setTimeout(() => remove(id), 3400);
  }, [remove]);
  return (
    <Ctx.Provider value={{ toast }}>
      {children}
      <Toaster items={items} onClose={remove} />
    </Ctx.Provider>
  );
}

export function useToast(): ToastCtx {
  const c = useContext(Ctx);
  if (!c) throw new Error('useToast must be used within a ToastProvider');
  return c;
}
