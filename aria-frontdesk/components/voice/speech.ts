"use client";

/** Browser speech: Chrome and Edge do both halves, Safari speaks and mostly listens. */
export type VoiceLang = "en" | "dv";

interface Recogniser {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal: boolean }> }) => void) | null;
  onend: (() => void) | null;
  onerror: ((e: { error: string }) => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}

const CODE: Record<VoiceLang, string> = { en: "en-IN", dv: "hi-IN" };

export function canListen(): boolean {
  if (typeof window === "undefined") return false;
  const w = window as unknown as { SpeechRecognition?: unknown; webkitSpeechRecognition?: unknown };
  return Boolean(w.SpeechRecognition ?? w.webkitSpeechRecognition);
}

export interface Listener {
  stop: () => void;
  cancel: () => void;
}

export function listen(
  lang: VoiceLang,
  on: { partial: (t: string) => void; done: (t: string) => void; fail: (why: "blocked" | "nomic" | "offline" | "other") => void }
): Listener | null {
  const w = window as unknown as { SpeechRecognition?: new () => Recogniser; webkitSpeechRecognition?: new () => Recogniser };
  const R = w.SpeechRecognition ?? w.webkitSpeechRecognition;
  if (!R) return null;
  const r = new R();
  r.lang = CODE[lang];
  r.interimResults = true;
  r.continuous = false;
  let text = "";
  let failed = false;
  r.onresult = (e) => {
    const parts = Array.from({ length: e.results.length }, (_, i) => e.results[i][0].transcript);
    text = parts.join(" ").trim();
    on.partial(text);
  };
  r.onerror = (e) => {
    if (e.error === "no-speech" || e.error === "aborted") return;
    failed = true;
    on.fail(e.error === "not-allowed" || e.error === "service-not-allowed" ? "blocked" : e.error === "audio-capture" ? "nomic" : e.error === "network" ? "offline" : "other");
  };
  r.onend = () => {
    if (!failed) on.done(text);
  };
  try {
    r.start();
  } catch {
    return null;
  }
  return {
    stop: () => r.stop(),
    cancel: () => {
      r.onend = null;
      r.onresult = null;
      r.abort();
    },
  };
}

function voices(): Promise<SpeechSynthesisVoice[]> {
  const now = speechSynthesis.getVoices();
  if (now.length) return Promise.resolve(now);
  return new Promise((resolve) => {
    const done = () => resolve(speechSynthesis.getVoices());
    speechSynthesis.addEventListener("voiceschanged", done, { once: true });
    setTimeout(done, 900);
  });
}

const FRIENDLY = /swara|kalpana|neerja|heera|aria|jenny|zira|raveena|samantha|lekha|google|female/i;

export async function pickVoice(lang: VoiceLang): Promise<SpeechSynthesisVoice | null> {
  if (typeof window === "undefined" || !("speechSynthesis" in window)) return null;
  const all = await voices();
  const want = lang === "dv" ? (v: SpeechSynthesisVoice) => v.lang.replace("_", "-").startsWith("hi") : (v: SpeechSynthesisVoice) => v.lang.replace("_", "-") === "en-IN";
  const fit = all.filter(want);
  const pool = fit.length ? fit : lang === "en" ? all.filter((v) => v.lang.startsWith("en")) : [];
  return pool.find((v) => FRIENDLY.test(v.name)) ?? pool[0] ?? null;
}

/** Codes and links read badly out loud; say what a person would. */
export function speakable(text: string, lang: VoiceLang): string {
  return text
    .replace(/https?:\/\/\S+/g, lang === "dv" ? "जो मैंने आपको भेज दिया है" : "which I have sent you")
    .replace(/\b([A-Z]{3})-([A-Z0-9]{4,6})\b/g, (_, a: string, b: string) => `${a.split("").join(" ")}, ${b.split("").join(" ")}`)
    .replace(/\n+/g, ". ");
}

/** Says each text in turn. Resolves when finished, or after a sensible wait where no sound device exists. */
export async function speak(texts: string[], lang: VoiceLang, onEach?: (i: number) => void): Promise<boolean> {
  if (typeof window === "undefined" || !("speechSynthesis" in window) || texts.length === 0) return false;
  const voice = await pickVoice(lang);
  if (!voice) {
    // no voice for this language on this device: leave time to read instead
    for (let i = 0; i < texts.length; i++) {
      onEach?.(i);
      await new Promise((r) => setTimeout(r, Math.min(900 + texts[i].length * 28, 4500)));
    }
    return false;
  }
  for (let i = 0; i < texts.length; i++) {
    onEach?.(i);
    await new Promise<void>((resolve) => {
      const u = new SpeechSynthesisUtterance(speakable(texts[i], lang));
      u.lang = voice.lang;
      u.voice = voice;
      u.rate = lang === "dv" ? 0.98 : 1.02;
      const guard = setTimeout(resolve, 3000 + texts[i].length * 95);
      u.onend = () => {
        clearTimeout(guard);
        resolve();
      };
      u.onerror = u.onend;
      speechSynthesis.speak(u);
    });
  }
  return true;
}

export function hush(): void {
  if (typeof window !== "undefined" && "speechSynthesis" in window) speechSynthesis.cancel();
}
