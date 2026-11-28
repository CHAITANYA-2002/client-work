"use client";

import { Phone, RotateCcw, X } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { call, newVisitor, visitorId } from "@/lib/client";
import { AriaFace } from "../site/AriaFace";
import { WORDS, type SiteLang } from "../site/words";
import { cx } from "../ui";
import { CallScreen } from "../voice/CallScreen";
import { ChatBody, useInject, type ChatMsg, type Inject } from "./ChatBody";

interface View {
  messages: ChatMsg[];
  aiOn: boolean;
  ask: string | null;
  steps: { service: boolean; date: boolean; time: boolean; name: boolean; contact: boolean } | null;
}

const EMPTY: View = { messages: [], aiOn: true, ask: null, steps: null };

/** Aria on the clinic's site: chat and voice in one panel, wired to the live agent. */
export function SiteChat({
  slug, agent, clinic, hinglish, lang, via, className, inject, big, calling, onCalling, onClose,
}: {
  slug: string;
  agent: string;
  clinic: string;
  hinglish: boolean;
  lang?: SiteLang;
  via?: string;
  className?: string;
  inject?: Inject;
  big?: boolean;
  /** show the voice call instead of the chat */
  calling?: boolean;
  onCalling?: (on: boolean) => void;
  onClose?: () => void;
}) {
  const tongue: SiteLang = lang ?? "en";
  const voice: SiteLang = hinglish ? lang ?? "dv" : "en";
  const w = WORDS[tongue];
  // each language keeps its own conversation, so switching never mixes them
  const key = `aria.visitor.${slug}${lang === "dv" ? ".dv" : ""}`;
  const [visitor, setVisitor] = useState<string | null>(null);
  const [view, setView] = useState<View>(EMPTY);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const sending = useRef(false);
  const callId = useRef<string | null>(null);

  useEffect(() => setVisitor(visitorId(key)), [key]);

  const load = useCallback(async () => {
    if (!visitor || sending.current) return;
    try {
      const r = await call<View>(`/api/pub/${slug}/chatLoad`, { visitor, lang, via });
      if (!sending.current) setView(r);
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Can't open the chat.");
    }
  }, [slug, visitor, lang, via]);

  // pick up replies from the clinic team
  useEffect(() => {
    void load();
    const t = setInterval(() => {
      if (document.visibilityState === "visible") void load();
    }, 4000);
    return () => clearInterval(t);
  }, [load]);

  const send = async (text: string) => {
    const v = visitor ?? visitorId(key);
    if (sending.current) return;
    sending.current = true;
    setBusy(true);
    setView((x) => ({ ...x, messages: [...x.messages, { id: `tmp-${Date.now()}`, author: "patient", body: text, quick: [], at: Date.now() }] }));
    try {
      setView(await call<View>(`/api/pub/${slug}/chatSend`, { visitor: v, text, lang, via }));
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : "That didn't send. Try again.");
    } finally {
      sending.current = false;
      setBusy(false);
    }
  };

  useInject(inject, send);

  const restart = () => {
    const v = newVisitor();
    try {
      localStorage.setItem(key, v);
    } catch {
      // private window: the new id still works for this page
    }
    setView(EMPTY);
    setVisitor(v);
  };

  if (calling && visitor) {
    return (
      <div className={className}>
        <CallScreen
          lang={voice}
          title={clinic}
          start={async () => {
            const r = await call<{ callId: string; messages: ChatMsg[] }>(`/api/pub/${slug}/webCall`, { visitor, lang: voice, via });
            callId.current = r.callId;
            return r.messages;
          }}
          say={async (text) => (await call<{ messages: ChatMsg[] }>(`/api/pub/${slug}/webCallSay`, { visitor, callId: callId.current, text })).messages}
          end={() => (callId.current ? call(`/api/pub/${slug}/webCallEnd`, { visitor, callId: callId.current }) : Promise.resolve())}
          onClose={() => onCalling?.(false)}
        />
      </div>
    );
  }

  const done = view.steps ? [view.steps.service, view.steps.date, view.steps.time, view.steps.name, view.steps.contact] : null;

  return (
    <section aria-label={`${agent}, ${clinic}`} className={className}>
      <header className="flex items-center gap-3 bg-brand px-4 py-3 text-white">
        <AriaFace className="h-11 w-11 shrink-0" talking={busy} />
        <div className="mr-auto min-w-0 leading-tight">
          <p className={cx("font-semibold", big && "text-lg")}>{lang === "dv" ? "आर्या" : agent}</p>
          <p className="truncate text-xs text-white/80">{view.aiOn ? w.online : `${clinic}, ${w.team}`}</p>
        </div>
        {onCalling && (
          <button onClick={() => onCalling(true)} aria-label={w.talk} className="flex items-center gap-1.5 whitespace-nowrap rounded-full bg-white px-3 py-2 text-sm font-semibold text-brand"><Phone className="h-4 w-4" /><span className={big ? "" : "hidden"}>{w.talk}</span></button>
        )}
        <button onClick={restart} aria-label={w.newChat} title={w.newChat} className="rounded-lg p-2 hover:bg-white/10"><RotateCcw className="h-4 w-4" /></button>
        {onClose && <button onClick={onClose} aria-label={w.close} className="rounded-lg p-2 hover:bg-white/10"><X className="h-5 w-5" /></button>}
      </header>
      {done && (
        <ol className="flex gap-1 border-b border-line bg-white px-4 py-2" aria-label="Progress">
          {w.progress.map((p, i) => (
            <li key={p} className="flex-1 text-center">
              <span className={cx("block h-1.5 rounded-full", done[i] ? "bg-kept" : "bg-line")} />
              <span className={cx("mt-1 block text-[11px] font-medium", done[i] ? "text-kept" : "text-pencil")}>{p}</span>
            </li>
          ))}
        </ol>
      )}
      <ChatBody
        key={visitor ?? "none"}
        messages={view.messages}
        onSend={send}
        agent={agent}
        busy={busy}
        aiOn={view.aiOn}
        error={error}
        ask={view.ask}
        lang={voice}
        big={big}
        placeholder={lang === "dv" ? "यहाँ लिखिए या माइक दबाइए" : hinglish ? "Hindi ya English mein likhiye" : "Ask anything, or book a visit"}
      />
    </section>
  );
}
