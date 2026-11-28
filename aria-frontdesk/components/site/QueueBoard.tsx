"use client";

import { Volume2, VolumeX } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { brandStyle, call, usePoll } from "@/lib/client";
import { hush, speak } from "../voice/speech";

interface Room {
  id: string;
  name: string;
  color: string;
  now: number | null;
  waiting: number[];
}

/** For the TV in the waiting room. Tokens only, never names. */
export function QueueBoard({ slug, clinic, brand, hinglish }: { slug: string; clinic: string; brand: string; hinglish: boolean }) {
  const { data } = usePoll<{ rooms: Room[] }>(() => call(`/api/pub/${slug}/queueBoard`), 3000, [slug]);
  const [sound, setSound] = useState(false);
  const before = useRef<Record<string, number | null> | null>(null);

  // call out a token the moment it is asked in
  useEffect(() => {
    if (!data) return;
    const now = Object.fromEntries(data.rooms.map((r) => [r.id, r.now]));
    const was = before.current;
    before.current = now;
    if (!was || !sound) return;
    const fresh = data.rooms.filter((r) => r.now !== null && was[r.id] !== r.now);
    if (fresh.length) void speak(fresh.map((r) => (hinglish ? `टोकन नंबर ${r.now}, कृपया ${r.name} के कमरे में आइए` : `Token ${r.now}, please go in to ${r.name}`)), hinglish ? "dv" : "en");
  }, [data, sound, hinglish]);

  useEffect(() => hush, []);

  return (
    <main style={brandStyle(brand)} className="flex min-h-screen flex-col bg-plum-deep text-white">
      <header className="flex items-center justify-between gap-4 bg-brand px-6 py-4">
        <p className="font-display text-2xl sm:text-3xl">{clinic}</p>
        <button onClick={() => setSound((v) => !v)} aria-pressed={sound} className="flex items-center gap-2 rounded-full bg-white/15 px-4 py-2 text-sm font-semibold">{sound ? <Volume2 className="h-5 w-5" /> : <VolumeX className="h-5 w-5" />}{sound ? "Announcing" : "Sound off"}</button>
      </header>
      <div className="grid flex-1 gap-px bg-white/10 sm:grid-cols-2 lg:grid-cols-3">
        {data?.rooms.map((r) => (
          <section key={r.id} className="flex flex-col items-center justify-center bg-plum-deep px-6 py-8 text-center">
            <p className="text-2xl font-semibold">{r.name}</p>
            <p className="mt-4 text-lg text-white/60">{hinglish ? "अभी" : "Now seeing"}</p>
            <p className="font-display text-[110px] font-medium leading-none tabular-nums text-brass sm:text-[150px]">{r.now ?? "–"}</p>
            <p className="mt-5 text-lg text-white/60">{hinglish ? "अगले" : "Next"}</p>
            <p className="mt-1 text-3xl font-semibold tabular-nums">{r.waiting.length ? r.waiting.slice(0, 5).join("   ") : "–"}</p>
          </section>
        ))}
      </div>
    </main>
  );
}
