"use client";

import { Phone, PhoneOff } from "lucide-react";
import { useRef } from "react";
import { call } from "@/lib/client";
import type { PublicClinic } from "@/lib/server/ops/public";
import type { ChatMsg } from "../chat/ChatBody";
import { AriaFace } from "../site/AriaFace";
import { CallScreen } from "../voice/CallScreen";

/** A patient's own phone: ringing the clinic, or picking up when Aria calls. */
export function VoiceCall({ c, patientId, name, callId, onEnd }: { c: PublicClinic; patientId: string; name: string; callId?: string; onEnd: () => void }) {
  const id = useRef<string | null>(callId ?? null);
  return (
    <CallScreen
      lang={c.hinglish ? "dv" : "en"}
      title={`${c.shortName}, ${name}`}
      start={async () => {
        const r = await call<{ callId: string; messages: ChatMsg[] }>(`/api/pub/${c.slug}/phoneCall`, { patientId, callId });
        id.current = r.callId;
        return r.messages;
      }}
      say={async (text) => (await call<{ messages: ChatMsg[] }>(`/api/pub/${c.slug}/phoneSay`, { patientId, callId: id.current, text })).messages}
      end={() => (id.current ? call(`/api/pub/${c.slug}/phoneHangup`, { patientId, callId: id.current }) : Promise.resolve())}
      onClose={onEnd}
    />
  );
}

export function IncomingCall({ c, patientId, callId, onAnswer, onDone }: { c: PublicClinic; patientId: string; callId: string; onAnswer: () => void; onDone: () => void }) {
  const decline = async () => {
    await call(`/api/pub/${c.slug}/phoneHangup`, { patientId, callId }).catch(() => undefined);
    onDone();
  };
  return (
    <section aria-label={`${c.shortName} is calling`} role="alertdialog" className="flex h-full flex-col items-center justify-between bg-[#241820] px-6 py-10 text-center text-white">
      <div>
        <p className="text-sm text-white/70">Incoming call</p>
        <p className="mt-1 text-2xl font-semibold">{c.shortName}</p>
        <p className="text-sm text-white/70">{c.phone}</p>
      </div>
      <AriaFace className="h-32 w-32" listening />
      <div className="flex gap-12">
        <button className="flex flex-col items-center gap-2 text-sm" onClick={decline}>
          <span className="flex h-16 w-16 items-center justify-center rounded-full bg-lost"><PhoneOff className="h-7 w-7" /></span>Decline
        </button>
        <button className="flex flex-col items-center gap-2 text-sm" onClick={onAnswer}>
          <span className="flex h-16 w-16 animate-bounce items-center justify-center rounded-full bg-kept"><Phone className="h-7 w-7" /></span>Answer
        </button>
      </div>
    </section>
  );
}
