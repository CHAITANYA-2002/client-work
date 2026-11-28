"use client";

import { Keyboard, Mic, PhoneOff, Send, Square } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import type { ChatMsg } from "../chat/ChatBody";
import { AriaFace } from "../site/AriaFace";
import { cx } from "../ui";
import { canListen, hush, listen, speak, type Listener, type VoiceLang } from "./speech";

type Phase = "connecting" | "talking" | "listening" | "thinking" | "ready" | "ended";

const T = {
  en: {
    connecting: "Connecting", talking: "Aria is talking", listening: "Listening. Speak now", thinking: "One moment", ready: "Tap the mic and speak", ended: "Call ended",
    type: "Type instead", send: "Send", end: "End call", speak: "Speak", stop: "Done speaking", placeholder: "Type here",
    blocked: "The microphone is blocked. Allow it in your browser, or tap an answer below.", nomic: "No microphone found. Tap an answer, or type.",
    offline: "Listening needs the internet. Tap an answer, or type.", other: "I couldn't listen just now. Tap an answer, or type.", none: "This browser can't listen. Tap an answer, or type. Aria will still talk.",
  },
  dv: {
    connecting: "कॉल लग रही है", talking: "आर्या बोल रही है", listening: "सुन रही हूँ, बोलिए", thinking: "एक सेकंड", ready: "माइक दबाकर बोलिए", ended: "कॉल खत्म",
    type: "लिखकर बताएँ", send: "भेजें", end: "कॉल काटें", speak: "बोलिए", stop: "बोल लिया", placeholder: "यहाँ लिखिए",
    blocked: "माइक बंद है। ब्राउज़र में माइक चालू करें, या नीचे से जवाब दबाएँ।", nomic: "माइक नहीं मिला। नीचे से जवाब दबाएँ या लिखें।",
    offline: "सुनने के लिए इंटरनेट चाहिए। नीचे से जवाब दबाएँ या लिखें।", other: "अभी सुनाई नहीं दिया। नीचे से जवाब दबाएँ या लिखें।", none: "यह ब्राउज़र सुन नहीं सकता। जवाब दबाएँ या लिखें, आर्या बोलेगी।",
  },
} as const;

/**
 * A voice call with Aria. She talks, then listens on her own, like a phone.
 * Every answer she expects is also a button, so it works without a microphone.
 */
export function CallScreen({
  lang, title, start, say, end, onClose, className,
}: {
  lang: VoiceLang;
  title: string;
  start: () => Promise<ChatMsg[]>;
  say: (text: string) => Promise<ChatMsg[]>;
  end: () => Promise<unknown>;
  onClose: () => void;
  className?: string;
}) {
  const t = T[lang];
  const [phase, setPhase] = useState<Phase>("connecting");
  const [caption, setCaption] = useState("");
  const [you, setYou] = useState("");
  const [chips, setChips] = useState<string[]>([]);
  const [note, setNote] = useState<string | null>(null);
  const [typing, setTyping] = useState(false);
  const [text, setText] = useState("");
  const [secs, setSecs] = useState(0);
  const turn = useRef(0);
  const alive = useRef(true);
  const mic = useRef<Listener | null>(null);
  const noMic = useRef(false);
  const api = useRef({ start, say, end });
  const ended = useRef(false);
  api.current = { start, say, end };

  const stopMic = () => {
    mic.current?.cancel();
    mic.current = null;
  };

  const hear = useCallback((my: number) => {
    if (!alive.current || my !== turn.current) return;
    if (noMic.current || !canListen()) {
      if (!canListen()) setNote(T[lang].none);
      setPhase("ready");
      return;
    }
    setYou("");
    setPhase("listening");
    mic.current = listen(lang, {
      partial: setYou,
      done: (said) => {
        mic.current = null;
        if (!alive.current || my !== turn.current) return;
        if (said) void send(said);
        else setPhase("ready");
      },
      fail: (why) => {
        mic.current = null;
        noMic.current = true;
        setNote(T[lang][why]);
        setPhase("ready");
      },
    });
    if (!mic.current) setPhase("ready");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lang]);

  const play = useCallback(async (msgs: ChatMsg[], my: number) => {
    const lines = msgs.filter((m) => m.author !== "patient");
    if (!alive.current || my !== turn.current || lines.length === 0) {
      if (my === turn.current) setPhase("ready");
      return;
    }
    setChips(lines[lines.length - 1].quick);
    setPhase("talking");
    await speak(lines.map((m) => m.body), lang, (i) => my === turn.current && setCaption(lines[i].body));
    if (alive.current && my === turn.current) hear(my);
  }, [hear, lang]);

  const send = useCallback(async (said: string) => {
    const my = ++turn.current;
    stopMic();
    hush();
    setYou(said);
    setChips([]);
    setNote(null);
    setPhase("thinking");
    try {
      await play(await api.current.say(said), my);
    } catch (e) {
      if (my !== turn.current) return;
      setNote(e instanceof Error ? e.message : "The line dropped.");
      setPhase("ready");
    }
  }, [play]);

  useEffect(() => {
    alive.current = true;
    const my = ++turn.current;
    const timer = setTimeout(async () => {
      try {
        await play(await api.current.start(), my);
      } catch (e) {
        setNote(e instanceof Error ? e.message : "The call didn't connect.");
        setPhase("ended");
      }
    }, 900);
    return () => {
      alive.current = false;
      turn.current++;
      clearTimeout(timer);
      stopMic();
      hush();
      // closed without pressing End: still hang up, so the desk doesn't show it as talking
      if (!ended.current) void api.current.end().catch(() => undefined);
    };
  }, [play]);

  useEffect(() => {
    if (phase === "connecting" || phase === "ended") return;
    const i = setInterval(() => setSecs((s) => s + 1), 1000);
    return () => clearInterval(i);
  }, [phase === "connecting" || phase === "ended"]); // eslint-disable-line react-hooks/exhaustive-deps

  const hangUp = async () => {
    turn.current++;
    stopMic();
    hush();
    setPhase("ended");
    ended.current = true;
    await api.current.end().catch(() => undefined);
    onClose();
  };

  const micTap = () => {
    if (phase === "listening") {
      mic.current?.stop();
      return;
    }
    // speaking over her is fine: she stops and listens
    hush();
    noMic.current = false;
    setNote(null);
    hear(++turn.current);
  };

  return (
    <section aria-label={title} className={cx("flex h-full w-full flex-col bg-[#241820] text-white", className)}>
      <header className="px-5 pt-5 text-center">
        <p className="text-sm text-white/70">{title}</p>
        <p className="mt-0.5 text-sm tabular-nums" role="status">
          {t[phase]}{phase !== "connecting" && phase !== "ended" && <span className="text-white/50">  {Math.floor(secs / 60)}:{String(secs % 60).padStart(2, "0")}</span>}
        </p>
      </header>
      <div className="flex min-h-0 flex-1 flex-col items-center justify-center overflow-y-auto px-5 py-4 text-center">
        <AriaFace className={cx("h-28 w-28 shrink-0 sm:h-36 sm:w-36", phase === "connecting" && "animate-dot")} talking={phase === "talking"} listening={phase === "listening"} />
        {/* big words, so it can be followed with the sound off */}
        <p className="mt-5 max-w-md whitespace-pre-line text-lg leading-relaxed sm:text-xl" aria-live="polite">{caption.replace(/https?:\/\/\S+/g, "").trim()}</p>
        {you && <p className="mt-3 max-w-md rounded-2xl bg-white/10 px-4 py-2 text-brass">{you}</p>}
        {note && <p className="mt-3 max-w-sm rounded-xl bg-white/10 px-3 py-2 text-sm text-white/85">{note}</p>}
      </div>
      {chips.length > 0 && phase !== "thinking" && (
        <div className="thin-scroll flex max-h-36 flex-wrap justify-center gap-2 overflow-y-auto px-4 pb-3">
          {chips.slice(0, 8).map((c) => (
            <button key={c} onClick={() => send(c)} className="min-h-[44px] rounded-full bg-white px-4 py-2 text-[15px] font-semibold text-ink hover:bg-brass">{c}</button>
          ))}
        </div>
      )}
      {typing && (
        <form className="flex gap-2 px-4 pb-2" onSubmit={(e) => { e.preventDefault(); if (text.trim()) { void send(text.trim()); setText(""); } }}>
          <input autoFocus value={text} maxLength={300} onChange={(e) => setText(e.target.value)} placeholder={t.placeholder} aria-label={t.placeholder} className="min-w-0 flex-1 rounded-full bg-white/10 px-4 py-3 outline-none placeholder:text-white/40" />
          <button aria-label={t.send} className="flex h-12 w-12 items-center justify-center rounded-full bg-white text-ink"><Send className="h-5 w-5" /></button>
        </form>
      )}
      <footer className="flex items-center justify-center gap-5 pb-6 pt-2">
        <button onClick={() => setTyping((v) => !v)} aria-pressed={typing} className="flex flex-col items-center gap-1 text-xs text-white/75"><span className="flex h-14 w-14 items-center justify-center rounded-full bg-white/10"><Keyboard className="h-6 w-6" /></span>{t.type}</button>
        <button onClick={micTap} disabled={phase === "connecting" || phase === "thinking" || phase === "ended"} className="flex flex-col items-center gap-1 text-xs text-white/90 disabled:opacity-40">
          <span className={cx("flex h-20 w-20 items-center justify-center rounded-full transition-colors", phase === "listening" ? "bg-kept" : "bg-white text-ink")}>{phase === "listening" ? <Square className="h-7 w-7" /> : <Mic className="h-9 w-9" />}</span>
          {phase === "listening" ? t.stop : t.speak}
        </button>
        <button onClick={hangUp} className="flex flex-col items-center gap-1 text-xs text-white/75"><span className="flex h-14 w-14 items-center justify-center rounded-full bg-lost"><PhoneOff className="h-6 w-6" /></span>{t.end}</button>
      </footer>
    </section>
  );
}
