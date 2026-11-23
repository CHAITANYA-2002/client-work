"use client";

import { X } from "lucide-react";
import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import type { ApptStatus } from "@/lib/core/types";

export function cx(...c: (string | false | null | undefined)[]): string {
  return c.filter(Boolean).join(" ");
}

/* ---------------- toast ---------------- */

type Toast = { id: number; text: string; bad?: boolean };
const ToastCtx = createContext<(text: string, bad?: boolean) => void>(() => undefined);
export const useToast = () => useContext(ToastCtx);

export function ToastHost({ children }: { children: React.ReactNode }) {
  const [list, setList] = useState<Toast[]>([]);
  const push = useCallback((text: string, bad?: boolean) => {
    const id = Date.now() + Math.random();
    setList((l) => [...l.slice(-2), { id, text, bad }]);
    setTimeout(() => setList((l) => l.filter((t) => t.id !== id)), 4200);
  }, []);
  return (
    <ToastCtx.Provider value={push}>
      {children}
      <div className="pointer-events-none fixed inset-x-0 bottom-20 z-[70] flex flex-col items-center gap-2 px-4 md:bottom-6" role="status" aria-live="polite">
        {list.map((t) => (
          <div key={t.id} className={cx("animate-rise rounded-lg px-4 py-2.5 text-sm font-medium text-white shadow-lg", t.bad ? "bg-lost" : "bg-plum-deep")}>
            {t.text}
          </div>
        ))}
      </div>
    </ToastCtx.Provider>
  );
}

/** Run something, show what happened. Returns true when it worked. */
export function useAct() {
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const run = useCallback(
    async (fn: () => Promise<unknown>, done?: string): Promise<boolean> => {
      setBusy(true);
      try {
        await fn();
        if (done) toast(done);
        return true;
      } catch (e) {
        toast(e instanceof Error ? e.message : "That didn't work.", true);
        return false;
      } finally {
        setBusy(false);
      }
    },
    [toast]
  );
  return { run, busy };
}

/* ---------------- panel / modal ---------------- */

export function Panel({ title, onClose, children, wide }: { title: string; onClose: () => void; children: React.ReactNode; wide?: boolean }) {
  const ref = useRef<HTMLDivElement>(null);
  const close = useRef(onClose);
  close.current = onClose;
  useEffect(() => {
    const before = document.activeElement as HTMLElement | null;
    ref.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") close.current();
    };
    document.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = "";
      before?.focus?.();
    };
  }, []);
  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-plum-deep/30" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div ref={ref} tabIndex={-1} role="dialog" aria-modal="true" aria-label={title} className={cx("thin-scroll flex h-full w-full animate-slide flex-col overflow-y-auto bg-white shadow-2xl outline-none", wide ? "max-w-2xl" : "max-w-md")}>
        <div className="sticky top-0 z-10 flex items-center justify-between border-b border-line bg-white px-5 py-4">
          <h2 className="font-display text-xl font-medium">{title}</h2>
          <button onClick={onClose} aria-label="Close" className="rounded-lg p-2 text-pencil hover:bg-mist">
            <X className="h-5 w-5" />
          </button>
        </div>
        <div className="flex-1 px-5 py-5">{children}</div>
      </div>
    </div>
  );
}

/* ---------------- small pieces ---------------- */

export function Empty({ title, children }: { title: string; children?: React.ReactNode }) {
  return (
    <div className="px-6 py-10 text-center">
      <p className="font-medium">{title}</p>
      {children && <p className="mx-auto mt-1 max-w-sm text-sm text-pencil">{children}</p>}
    </div>
  );
}

export function Loading({ label = "Loading" }: { label?: string }) {
  return (
    <div className="flex items-center justify-center gap-1.5 py-12 text-sm text-pencil" role="status">
      {label}
      {[0, 1, 2].map((i) => (
        <span key={i} className="h-1.5 w-1.5 animate-dot rounded-full bg-pencil" style={{ animationDelay: `${i * 0.18}s` }} />
      ))}
    </div>
  );
}

export function LoadError({ error, retry }: { error: string; retry: () => void }) {
  return (
    <div className="px-6 py-10 text-center">
      <p className="font-medium text-lost">{error}</p>
      <button onClick={retry} className="btn-line mt-3">Try again</button>
    </div>
  );
}

export const STATUS: Record<ApptStatus, { label: string; tone: string }> = {
  booked: { label: "Booked", tone: "bg-white text-ink ring-1 ring-line" },
  confirmed: { label: "Confirmed", tone: "bg-kept-wash text-kept" },
  arrived: { label: "Here now", tone: "bg-plum text-white" },
  completed: { label: "Done", tone: "bg-mist text-pencil" },
  no_show: { label: "No-show", tone: "bg-lost-wash text-lost" },
  cancelled: { label: "Cancelled", tone: "bg-lost-wash text-lost" },
};

export function StatusTag({ status }: { status: ApptStatus }) {
  return <span className={cx("tag", STATUS[status].tone)}>{STATUS[status].label}</span>;
}

export const SOURCE: Record<string, string> = {
  chat: "Aria chat",
  online: "Online form",
  staff: "Front desk",
  cancellation_fill: "Filled cancellation",
  winback: "Win-back",
  recall: "Recall",
  missed_call: "Missed call",
};

export const CHANNEL: Record<string, string> = {
  web: "Website",
  sms: "Text message",
  whatsapp: "WhatsApp",
  instagram: "Instagram",
  phone: "Phone call",
  desk: "Front desk",
};

export function Switch({ on, onChange, label, disabled }: { on: boolean; onChange: (v: boolean) => void; label: string; disabled?: boolean }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      aria-label={label}
      disabled={disabled}
      onClick={() => onChange(!on)}
      className={cx("relative h-6 w-11 shrink-0 rounded-full transition-colors disabled:opacity-50", on ? "bg-kept" : "bg-[#C6C8D3]")}
    >
      <span className={cx("absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-all", on ? "left-[22px]" : "left-0.5")} />
    </button>
  );
}

export function Mark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden fill="currentColor">
      <path d="M12 2.5c1.7 3.8 5.2 7.3 9 9-3.8 1.7-7.3 5.2-9 9-1.7-3.8-5.2-7.3-9-9 3.8-1.7 7.3-5.2 9-9Z" />
    </svg>
  );
}
