"use client";

import { CalendarCheck, Send } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { cx } from "../ui";

export interface ChatMsg {
  id: string;
  author: "patient" | "aria" | "staff";
  body: string;
  quick: string[];
  card?: Record<string, string>;
  staff?: string;
  at: number;
}

/** The presenter can send a line for the patient with one tap. */
export interface Inject {
  text: string;
  n: number;
  to: "site" | "phone";
}

export function useInject(inject: Inject | undefined, send: (t: string) => void) {
  const done = useRef(inject?.n ?? 0);
  const fn = useRef(send);
  fn.current = send;
  useEffect(() => {
    if (!inject || inject.n === done.current) return;
    done.current = inject.n;
    fn.current(inject.text);
  }, [inject]);
}

// a full stop after a link belongs to the sentence, not the address
const LINK = /(https?:\/\/[^\s]*[^\s.,!?)])/g;

function Text({ body }: { body: string }) {
  return (
    <>
      {body.split(LINK).map((part, i) =>
        /^https?:\/\//.test(part) ? (
          <a key={i} href={part} target="_blank" rel="noreferrer" className="underline underline-offset-2">your booking page</a>
        ) : (
          <span key={i}>{part}</span>
        )
      )}
    </>
  );
}

/**
 * Message list, quick replies and composer. The parent supplies messages and
 * sends text; this component paces Aria's replies so they feel typed.
 */
export function ChatBody({
  messages, onSend, agent, placeholder, tone = "site", busy, aiOn = true, error,
}: {
  messages: ChatMsg[];
  onSend: (text: string) => void;
  agent: string;
  placeholder: string;
  tone?: "site" | "phone";
  busy: boolean;
  aiOn?: boolean;
  error?: string | null;
}) {
  const [text, setText] = useState("");
  const [shown, setShown] = useState<number | null>(null);
  const box = useRef<HTMLDivElement>(null);

  // first load shows everything; later messages arrive one at a time
  useEffect(() => {
    if (shown === null || messages.length < shown) {
      if (messages.length > 0) setShown(messages.length);
      return;
    }
    if (shown >= messages.length) return;
    const next = messages[shown];
    const wait = next.author === "patient" ? 0 : Math.min(350 + next.body.length * 6, 1100);
    const t = setTimeout(() => setShown((s) => (s ?? 0) + 1), wait);
    return () => clearTimeout(t);
  }, [messages, shown]);

  const visible = messages.slice(0, shown ?? 0);
  const pending = shown !== null && shown < messages.length && messages[shown].author !== "patient";
  const typing = aiOn && (busy || pending);
  const last = visible[visible.length - 1];
  const quick = !typing && shown === messages.length && last && last.author === "aria" ? last.quick : [];

  useEffect(() => {
    const el = box.current;
    if (el) el.scrollTo({ top: el.scrollHeight, behavior: "smooth" });
  }, [visible.length, typing, quick.length]);

  const send = (t: string) => {
    const v = t.trim();
    if (!v || busy) return;
    setText("");
    onSend(v);
  };

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div ref={box} className="thin-scroll min-h-0 flex-1 space-y-2.5 overflow-y-auto px-3.5 py-4" role="log" aria-live="polite" aria-label={`Conversation with ${agent}`}>
        {visible.map((m) => (
          <div key={m.id} className={cx("flex animate-rise flex-col", m.author === "patient" ? "items-end" : "items-start")}>
            {m.author === "staff" && <span className="mb-0.5 text-[11px] font-medium text-kept">{m.staff ?? "Clinic team"}</span>}
            <div
              className={cx(
                "max-w-[84%] whitespace-pre-line rounded-2xl px-3.5 py-2 text-[14px] leading-snug",
                m.author === "patient" ? "rounded-br-md bg-brand text-white" : m.author === "staff" ? "rounded-bl-md bg-kept-wash text-ink" : tone === "phone" ? "rounded-bl-md bg-white text-ink shadow-sm" : "rounded-bl-md bg-mist text-ink"
              )}
            >
              <Text body={m.body} />
            </div>
            {m.card && <Card card={m.card} />}
          </div>
        ))}
        {typing && (
          <div className={cx("inline-flex items-center gap-1 rounded-2xl rounded-bl-md px-3.5 py-3", tone === "phone" ? "bg-white shadow-sm" : "bg-mist")} aria-label={`${agent} is typing`}>
            {[0, 1, 2].map((i) => <span key={i} className="h-1.5 w-1.5 animate-dot rounded-full bg-pencil" style={{ animationDelay: `${i * 0.2}s` }} />)}
          </div>
        )}
        {error && <p className="rounded-lg bg-lost-wash px-3 py-2 text-sm text-lost">{error}</p>}
      </div>
      {quick.length > 0 && (
        <div className="thin-scroll flex max-h-28 flex-wrap gap-1.5 overflow-y-auto px-3 pb-2">
          {quick.map((q) => (
            <button key={q} disabled={busy} onClick={() => send(q)} className="rounded-full border border-brand/40 bg-white px-3 py-1.5 text-[13px] font-medium text-brand hover:bg-brand hover:text-white disabled:opacity-50">{q}</button>
          ))}
        </div>
      )}
      <form className="flex items-center gap-2 border-t border-line bg-white px-3 py-2.5" onSubmit={(e) => { e.preventDefault(); send(text); }}>
        <input value={text} maxLength={1000} onChange={(e) => setText(e.target.value)} placeholder={placeholder} aria-label="Your message" className="min-w-0 flex-1 rounded-full border border-line bg-white px-4 py-2.5 text-[15px] focus:border-brand focus:outline-none" />
        <button type="submit" disabled={busy || !text.trim()} aria-label="Send" className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-brand text-white disabled:opacity-40"><Send className="h-4 w-4" /></button>
      </form>
    </div>
  );
}

function Card({ card }: { card: Record<string, string> }) {
  return (
    <div className="mt-2 w-full max-w-[84%] rounded-xl border border-kept/30 bg-white p-3 text-[13px]">
      <p className="flex items-center gap-1.5 font-semibold text-kept"><CalendarCheck className="h-4 w-4" /> In the calendar</p>
      <p className="mt-1 font-semibold">{card.treatment}</p>
      <p className="text-pencil">{card.when}, {card.with}</p>
      <p className="mt-1 flex items-center justify-between"><span className="tabular-nums">{card.code}</span><a className="font-semibold text-brand underline" href={card.link} target="_blank" rel="noreferrer">Manage</a></p>
    </div>
  );
}
