"use client";

import { CalendarCheck, Mic, Send, Square, Volume2, VolumeX } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { cx } from "../ui";
import { canListen, hush, listen, speak, type Listener, type VoiceLang } from "../voice/speech";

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

const WORDS = {
  en: { name: "Your name", phone: "Your mobile number", aloud: "Read replies aloud", speak: "Speak", stop: "Done speaking", listening: "Listening. Speak now", noMic: "The microphone isn't available. Please type instead." },
  dv: { name: "आपका नाम", phone: "आपका मोबाइल नंबर", aloud: "जवाब बोलकर सुनाएँ", speak: "बोलिए", stop: "बोल लिया", listening: "सुन रही हूँ, बोलिए", noMic: "माइक नहीं चल रहा। कृपया लिखकर बताएँ।" },
};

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
  messages, onSend, agent, placeholder, tone = "site", busy, aiOn = true, error, ask, lang, big,
}: {
  messages: ChatMsg[];
  onSend: (text: string) => void;
  agent: string;
  placeholder: string;
  tone?: "site" | "phone";
  busy: boolean;
  aiOn?: boolean;
  error?: string | null;
  /** what Aria is waiting for, so the right box can be shown */
  ask?: string | null;
  /** turns on the microphone and reading aloud */
  lang?: VoiceLang;
  /** larger text and buttons */
  big?: boolean;
}) {
  const [text, setText] = useState("");
  const [shown, setShown] = useState<number | null>(null);
  const box = useRef<HTMLDivElement>(null);
  const [aloud, setAloud] = useState(false);
  const [hearing, setHearing] = useState(false);
  const [micNote, setMicNote] = useState(false);
  const mic = useRef<Listener | null>(null);
  const read = useRef(0);
  const w = WORDS[lang ?? "en"];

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

  const [canMic, setCanMic] = useState(false);
  useEffect(() => setCanMic(canListen()), []);

  const visible = messages.slice(0, shown ?? 0);
  const pending = shown !== null && shown < messages.length && messages[shown].author !== "patient";
  const typing = aiOn && (busy || pending);
  const last = visible[visible.length - 1];
  const quick = !typing && shown === messages.length && last && last.author === "aria" ? last.quick : [];

  useEffect(() => {
    const el = box.current;
    if (el) el.scrollTo({ top: el.scrollHeight, behavior: "smooth" });
  }, [visible.length, typing, quick.length]);

  // read new replies aloud once the listener asked for it
  useEffect(() => {
    if (!lang || !aloud) {
      read.current = shown ?? 0;
      return;
    }
    const fresh = visible.slice(read.current).filter((m) => m.author !== "patient");
    read.current = visible.length;
    if (fresh.length) void speak(fresh.map((m) => m.body), lang);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible.length, aloud, lang]);

  useEffect(() => () => {
    mic.current?.cancel();
    hush();
  }, []);

  const send = (t: string) => {
    const v = t.trim();
    if (!v || busy) return;
    setText("");
    hush();
    onSend(v);
  };

  const toggleMic = () => {
    if (!lang) return;
    if (hearing) {
      mic.current?.stop();
      return;
    }
    hush();
    setMicNote(false);
    mic.current = listen(lang, {
      partial: setText,
      done: (said) => {
        setHearing(false);
        if (said) {
          setAloud(true);
          send(said);
        }
      },
      fail: () => {
        setHearing(false);
        setMicNote(true);
      },
    });
    if (mic.current) setHearing(true);
    else setMicNote(true);
  };

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div ref={box} className="thin-scroll min-h-0 flex-1 space-y-2.5 overflow-y-auto px-3.5 py-4" role="log" aria-live="polite" aria-label={`Conversation with ${agent}`}>
        {visible.map((m) => (
          <div key={m.id} className={cx("flex animate-rise flex-col", m.author === "patient" ? "items-end" : "items-start")}>
            {m.author === "staff" && <span className="mb-0.5 text-[11px] font-medium text-kept">{m.staff ?? "Clinic team"}</span>}
            <div
              className={cx(
                "max-w-[84%] whitespace-pre-line rounded-2xl px-3.5 py-2 leading-snug",
                big ? "text-[17px]" : "text-[14px]",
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
        <div className={cx("thin-scroll flex flex-wrap gap-2 overflow-y-auto px-3 pb-3", big ? "max-h-44" : "max-h-28")}>
          {quick.map((q) => (
            <button key={q} disabled={busy} onClick={() => send(q)} className={cx("rounded-full border-2 border-brand/30 bg-white font-semibold text-brand hover:border-brand hover:bg-brand hover:text-white disabled:opacity-50", big ? "min-h-[46px] px-4 py-2 text-[16px]" : "px-3 py-1.5 text-[13px]")}>{q}</button>
          ))}
        </div>
      )}
      {micNote && <p className="px-4 pb-1 text-xs text-lost">{w.noMic}</p>}
      {hearing && <p className="px-4 pb-1 text-sm font-medium text-kept" role="status">{w.listening}</p>}
      <form className="flex items-center gap-2 border-t border-line bg-white px-3 py-2.5" onSubmit={(e) => { e.preventDefault(); send(text); }}>
        {lang && (
          <button type="button" onClick={() => { if (aloud) hush(); setAloud((v) => !v); }} aria-pressed={aloud} aria-label={w.aloud} title={w.aloud} className={cx("flex h-11 w-11 shrink-0 items-center justify-center rounded-full", aloud ? "bg-brand/10 text-brand" : "text-pencil hover:bg-mist")}>{aloud ? <Volume2 className="h-5 w-5" /> : <VolumeX className="h-5 w-5" />}</button>
        )}
        <input value={text} maxLength={1000} onChange={(e) => setText(e.target.value)} placeholder={ask === "name" ? w.name : ask === "contact" || ask === "handoff_contact" ? w.phone : placeholder} inputMode={ask === "contact" || ask === "handoff_contact" ? "tel" : "text"} autoComplete={ask === "name" ? "name" : ask === "contact" ? "tel" : "off"} aria-label="Your message" className={cx("min-w-0 flex-1 rounded-full border bg-white px-4 py-2.5 focus:border-brand focus:outline-none", big ? "text-[17px]" : "text-[15px]", ask === "name" || ask === "contact" ? "border-2 border-brand" : "border-line")} />
        {lang && canMic && !text.trim() ? (
          <button type="button" onClick={toggleMic} disabled={busy} aria-label={hearing ? w.stop : w.speak} className={cx("flex h-12 w-12 shrink-0 items-center justify-center rounded-full text-white disabled:opacity-40", hearing ? "bg-kept" : "bg-brand")}>{hearing ? <Square className="h-5 w-5" /> : <Mic className="h-6 w-6" />}</button>
        ) : (
        <button type="submit" disabled={busy || !text.trim()} aria-label="Send" className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-brand text-white disabled:opacity-40"><Send className="h-5 w-5" /></button>)}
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
