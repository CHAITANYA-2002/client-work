"use client";

import { Mic, MicOff, PhoneOff, Send } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { call } from "@/lib/client";
import type { PublicClinic } from "@/lib/server/ops/public";
import type { ChatMsg } from "../chat/ChatBody";
import { cx, Mark } from "../ui";

/* Browser speech: free, on-device or vendor service. Chrome and Edge support both halves. */
interface Recogniser {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal: boolean }> }) => void) | null;
  onend: (() => void) | null;
  onerror: ((e: { error: string }) => void) | null;
  start: () => void;
  abort: () => void;
}

function makeRecogniser(lang: string): Recogniser | null {
  const w = window as unknown as { SpeechRecognition?: new () => Recogniser; webkitSpeechRecognition?: new () => Recogniser };
  const R = w.SpeechRecognition ?? w.webkitSpeechRecognition;
  if (!R) return null;
  const r = new R();
  r.lang = lang;
  r.interimResults = true;
  r.continuous = false;
  return r;
}

/** Codes and links read badly out loud; say something a person would. */
function speakable(text: string): string {
  return text
    .replace(/https?:\/\/\S+/g, "I have sent it to you")
    .replace(/\b([A-Z]{3})-([A-Z0-9]{4,6})\b/g, (_, a: string, b: string) => `${a.split("").join(" ")}, ${b.split("").join(" ")}`)
    .replace(/\n+/g, ". ");
}

type Phase = "ringing" | "speaking" | "listening" | "thinking" | "idle";

export function VoiceCall({ c, patientId, name, onEnd }: { c: PublicClinic; patientId: string; name: string; onEnd: () => void }) {
  const [phase, setPhase] = useState<Phase>("ringing");
  const [lines, setLines] = useState<{ who: "you" | "aria"; text: string }[]>([]);
  const [heard, setHeard] = useState("");
  const [muted, setMuted] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const [typed, setTyped] = useState("");
  const [secs, setSecs] = useState(0);
  const alive = useRef(true);
  const rec = useRef<Recogniser | null>(null);
  const mutedRef = useRef(false);
  const seen = useRef<Set<string>>(new Set());
  const locale = c.hinglish ? "en-IN" : c.locale;

  const speak = useCallback((texts: string[]) => new Promise<void>((resolve) => {
    if (!("speechSynthesis" in window) || texts.length === 0) return resolve();
    const voices = speechSynthesis.getVoices();
    const base = locale.slice(0, 5);
    const voice = voices.find((v) => v.lang === base && /female|aria|jenny|zira|heera|neerja|samantha|google/i.test(v.name)) ?? voices.find((v) => v.lang === base) ?? voices.find((v) => v.lang.startsWith("en"));
    let left = texts.length;
    const done = () => { if (--left <= 0) resolve(); };
    // some browsers never fire onend without an audio device
    const guard = setTimeout(resolve, 2500 + texts.join(" ").length * 85);
    texts.forEach((t) => {
      const u = new SpeechSynthesisUtterance(speakable(t));
      u.lang = locale;
      u.rate = 1.05;
      if (voice) u.voice = voice;
      u.onend = () => { done(); if (left <= 0) clearTimeout(guard); };
      u.onerror = u.onend;
      speechSynthesis.speak(u);
    });
  }), [locale]);

  const listen = useCallback(() => {
    if (!alive.current || mutedRef.current) {
      setPhase("idle");
      return;
    }
    const r = makeRecogniser(locale);
    if (!r) {
      setNote("This browser can't listen. Type what you'd say instead, Aria still answers out loud.");
      setPhase("idle");
      return;
    }
    rec.current = r;
    let final = "";
    setHeard("");
    r.onresult = (e) => {
      const parts = Array.from({ length: e.results.length }, (_, i) => e.results[i]);
      final = parts.filter((p) => p.isFinal).map((p) => p[0].transcript).join(" ");
      setHeard(parts.map((p) => p[0].transcript).join(" "));
    };
    r.onerror = (e) => {
      if (e.error === "not-allowed" || e.error === "service-not-allowed") {
        mutedRef.current = true;
        setMuted(true);
        setNote("The microphone is blocked. Allow it in the browser, or type below.");
      } else if (e.error === "audio-capture") {
        mutedRef.current = true;
        setMuted(true);
        setNote("No microphone found. Type below instead.");
      } else if (e.error === "network") {
        mutedRef.current = true;
        setMuted(true);
        setNote("Speech recognition needs the internet. Type below instead.");
      }
    };
    r.onend = () => {
      if (!alive.current) return;
      if (final.trim()) void say(final.trim());
      else if (mutedRef.current) setPhase("idle");
      else setTimeout(listen, 300);
    };
    setPhase("listening");
    try {
      r.start();
    } catch {
      setPhase("idle");
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [locale]);

  const hear = useCallback(async (messages: ChatMsg[]) => {
    const fresh = messages.filter((m) => !seen.current.has(m.id) && m.author !== "patient");
    seen.current = new Set(messages.map((m) => m.id));
    if (!alive.current) return;
    setLines((l) => [...l, ...fresh.map((m) => ({ who: "aria" as const, text: m.body }))]);
    setPhase("speaking");
    await speak(fresh.map((m) => m.body));
    if (alive.current) listen();
  }, [listen, speak]);

  const say = useCallback(async (text: string) => {
    // stop listening and talking first, so she never hears herself
    if (rec.current) {
      rec.current.onend = null;
      rec.current.abort();
    }
    if ("speechSynthesis" in window) speechSynthesis.cancel();
    setHeard("");
    setLines((l) => [...l, { who: "you", text }]);
    setPhase("thinking");
    try {
      const r = await call<{ messages: ChatMsg[] }>(`/api/pub/${c.slug}/phoneSend`, { patientId, text, channel: "phone" });
      await hear(r.messages);
    } catch (e) {
      setNote(e instanceof Error ? e.message : "The line dropped. Try again.");
      setPhase("idle");
    }
  }, [c.slug, hear, patientId]);

  useEffect(() => {
    alive.current = true;
    const t = setTimeout(async () => {
      try {
        const before = await call<{ messages: ChatMsg[] }>(`/api/pub/${c.slug}/phoneThread`, { patientId, channel: "phone" });
        seen.current = new Set(before.messages.map((m) => m.id));
        const r = await call<{ messages: ChatMsg[] }>(`/api/pub/${c.slug}/phoneCall`, { patientId });
        await hear(r.messages);
      } catch (e) {
        setNote(e instanceof Error ? e.message : "The call didn't connect.");
      }
    }, 1400);
    return () => {
      alive.current = false;
      clearTimeout(t);
      if (rec.current) {
        rec.current.onend = null;
        rec.current.abort();
      }
      if ("speechSynthesis" in window) speechSynthesis.cancel();
    };
  }, [c.slug, hear, patientId]);

  useEffect(() => {
    if (phase === "ringing") return;
    const t = setInterval(() => setSecs((s) => s + 1), 1000);
    return () => clearInterval(t);
  }, [phase === "ringing"]); // eslint-disable-line react-hooks/exhaustive-deps

  const toggleMute = () => {
    const next = !muted;
    mutedRef.current = next;
    setMuted(next);
    setNote(null);
    if (next) rec.current?.abort();
    else if (phase === "idle") listen();
  };

  const label: Record<Phase, string> = {
    ringing: "Calling", speaking: `${c.agentName} is speaking`, listening: "Listening, talk now", thinking: "One moment", idle: muted ? "Microphone off" : "Ready",
  };

  return (
    <div className="flex h-full flex-col bg-plum-deep text-white">
      <div className="flex flex-col items-center px-4 pb-3 pt-7 text-center">
        <span className={cx("flex h-16 w-16 items-center justify-center rounded-full bg-brass text-plum-deep", (phase === "speaking" || phase === "ringing") && "animate-dot")}><Mark className="h-9 w-9" /></span>
        <p className="mt-3 text-lg font-semibold">{c.shortName}</p>
        <p className="text-sm text-white/70" role="status">{label[phase]}{phase !== "ringing" && `, ${Math.floor(secs / 60)}:${String(secs % 60).padStart(2, "0")}`}</p>
        <p className="text-xs text-white/50">{name} calling</p>
      </div>
      <div className="thin-scroll min-h-0 flex-1 space-y-2 overflow-y-auto px-4 py-2 text-sm">
        {lines.map((l, i) => <p key={i} className={cx("whitespace-pre-line", l.who === "you" ? "text-right text-brass" : "text-white/90")}>{l.text}</p>)}
        {heard && <p className="text-right italic text-brass/70">{heard}</p>}
      </div>
      {note && <p className="mx-4 rounded-lg bg-white/10 px-3 py-2 text-xs">{note}</p>}
      <form className="flex gap-2 px-4 pt-2" onSubmit={(e) => { e.preventDefault(); if (typed.trim() && phase !== "ringing") { void say(typed.trim()); setTyped(""); } }}>
        <input value={typed} onChange={(e) => setTyped(e.target.value)} placeholder="Or type what you'd say" aria-label="Type what you'd say" className="min-w-0 flex-1 rounded-full bg-white/10 px-4 py-2 text-sm outline-none placeholder:text-white/40" />
        <button aria-label="Say it" className="rounded-full bg-white/10 p-2.5"><Send className="h-4 w-4" /></button>
      </form>
      <div className="flex justify-center gap-6 py-4">
        <button onClick={toggleMute} aria-pressed={muted} aria-label={muted ? "Turn microphone on" : "Turn microphone off"} className={cx("rounded-full p-4", muted ? "bg-white text-plum-deep" : "bg-white/15")}>{muted ? <MicOff className="h-5 w-5" /> : <Mic className="h-5 w-5" />}</button>
        <button onClick={onEnd} aria-label="End call" className="rounded-full bg-lost p-4"><PhoneOff className="h-5 w-5" /></button>
      </div>
    </div>
  );
}
