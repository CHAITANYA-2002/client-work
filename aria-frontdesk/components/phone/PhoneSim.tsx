"use client";

import { ChevronLeft, Phone, PhoneMissed, Search } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { brandStyle, call, usePoll } from "@/lib/client";
import type { PublicClinic } from "@/lib/server/ops/public";
import { ChatBody, useInject, type ChatMsg, type Inject } from "../chat/ChatBody";
import { cx, Loading, Mark } from "../ui";
import { IncomingCall, VoiceCall } from "./VoiceCall";

interface Person {
  id: string;
  name: string;
  phone: string;
  last_body: string | null;
  last_author: string | null;
}

/** A patient's phone. Every text Aria sends in this clinic lands here. */
export function PhoneSim({ c, person, onPerson, frame = true, inject }: { c: PublicClinic; person: string | null; onPerson: (id: string | null) => void; frame?: boolean; inject?: Inject }) {
  return (
    <div style={brandStyle(c.brand)} className={cx("flex flex-col overflow-hidden bg-mist", frame ? "h-full w-full rounded-[36px] border-[9px] border-[#1d1519] shadow-2xl" : "h-full w-full")}>
      {person ? <ThreadView key={person} c={c} id={person} inject={inject} onBack={() => onPerson(null)} /> : <People c={c} onPick={onPerson} />}
    </div>
  );
}

function People({ c, onPick }: { c: PublicClinic; onPick: (id: string) => void }) {
  const { data, error } = usePoll<Person[]>(() => call(`/api/pub/${c.slug}/phonePeople`), 3000, [c.slug]);
  const [find, setFind] = useState("");
  const [busy, setBusy] = useState(false);
  const list = (data ?? []).filter((p) => p.name.toLowerCase().includes(find.toLowerCase()));
  const missed = async () => {
    setBusy(true);
    try {
      const r = await call<{ patientId: string }>(`/api/pub/${c.slug}/missedCall`);
      onPick(r.patientId);
    } finally {
      setBusy(false);
    }
  };
  return (
    <>
      <div className="bg-white px-4 pb-3 pt-4">
        <p className="text-lg font-bold">Whose phone is this?</p>
        <p className="text-xs text-pencil">Pick a patient to see their {c.messaging === "whatsapp" ? "WhatsApp" : "texts"}.</p>
        <label className="mt-2 flex items-center gap-2 rounded-full bg-mist px-3 py-2 text-sm"><Search className="h-4 w-4 text-pencil" /><input className="w-full bg-transparent outline-none" placeholder="Search" aria-label="Search people" value={find} onChange={(e) => setFind(e.target.value)} /></label>
      </div>
      <button disabled={busy} onClick={missed} className="flex items-center gap-3 border-y border-line bg-brass-wash px-4 py-3 text-left text-sm disabled:opacity-60">
        <PhoneMissed className="h-5 w-5 shrink-0 text-brass-text" />
        <span><span className="block font-semibold">A new caller rings and nobody answers</span><span className="text-xs text-pencil">See Aria text them back</span></span>
      </button>
      <ul className="thin-scroll min-h-0 flex-1 overflow-y-auto bg-white">
        {!data && !error && <Loading />}
        {error && <li className="p-4 text-sm text-lost">{error}</li>}
        {list.map((p) => (
          <li key={p.id}>
            <button onClick={() => onPick(p.id)} className="flex w-full items-center gap-3 border-b border-line px-4 py-2.5 text-left hover:bg-mist">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-plum-wash text-sm font-semibold text-plum">{p.name.charAt(0)}</span>
              <span className="min-w-0"><span className="block font-semibold">{p.name}</span><span className="block truncate text-xs text-pencil">{p.last_body ?? "No messages yet"}</span></span>
            </button>
          </li>
        ))}
      </ul>
    </>
  );
}

interface ThreadData {
  patient: { id: string; name: string; phone: string; optedOut: boolean };
  messages: ChatMsg[];
  aiOn: boolean;
  ringing: string | null;
}

function ThreadView({ c, id, onBack, inject }: { c: PublicClinic; id: string; onBack: () => void; inject?: Inject }) {
  const [data, setData] = useState<ThreadData | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [calling, setCalling] = useState<{ callId?: string } | null>(null);
  const sending = useRef(false);

  const load = useCallback(async () => {
    if (sending.current) return;
    try {
      const r = await call<ThreadData>(`/api/pub/${c.slug}/phoneThread`, { patientId: id });
      if (!sending.current) setData(r);
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Can't load.");
    }
  }, [c.slug, id]);

  useEffect(() => {
    void load();
    const t = setInterval(() => document.visibilityState === "visible" && void load(), 2500);
    return () => clearInterval(t);
  }, [load]);

  const send = async (text: string) => {
    if (sending.current) return;
    sending.current = true;
    setBusy(true);
    setData((d) => d && { ...d, messages: [...d.messages, { id: `tmp-${Date.now()}`, author: "patient", body: text, quick: [], at: Date.now() }] });
    try {
      const r = await call<{ messages: ChatMsg[] }>(`/api/pub/${c.slug}/phoneSend`, { patientId: id, text });
      setData((d) => d && { ...d, messages: r.messages });
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : "That didn't send.");
    } finally {
      sending.current = false;
      setBusy(false);
    }
  };

  useInject(inject, send);

  if (!data) return error ? <p className="p-6 text-center text-sm text-lost">{error}<button className="btn-line mt-3" onClick={onBack}>Back</button></p> : <Loading />;
  if (calling) return <VoiceCall c={c} patientId={id} name={data.patient.name.split(" ")[0]} callId={calling.callId} onEnd={() => { setCalling(null); void load(); }} />;
  if (data.ringing) {
    const callId = data.ringing;
    return <IncomingCall c={c} patientId={id} callId={callId} onAnswer={() => setCalling({ callId })} onDone={() => { setData({ ...data, ringing: null }); void load(); }} />;
  }

  return (
    <>
      <header className="flex items-center gap-2 border-b border-line bg-white px-2 py-2.5">
        <button onClick={onBack} aria-label="Back to people" className="rounded-lg p-1.5 hover:bg-mist"><ChevronLeft className="h-5 w-5" /></button>
        <span className="flex h-9 w-9 items-center justify-center rounded-full bg-brand text-white"><Mark className="h-5 w-5" /></span>
        <div className="mr-auto min-w-0 leading-tight">
          <p className="truncate text-sm font-semibold">{c.shortName}</p>
          <p className="truncate text-[11px] text-pencil">{data.patient.name}&apos;s {c.messaging === "whatsapp" ? "WhatsApp" : "texts"}</p>
        </div>
        <button onClick={() => setCalling({})} aria-label={`Call ${c.shortName}`} title={`Call ${c.shortName}`} className="rounded-full p-2 text-kept hover:bg-kept-wash"><Phone className="h-5 w-5" /></button>
      </header>
      {data.messages.length === 0 && <p className="px-6 py-6 text-center text-sm text-pencil">No messages yet. Text the clinic as {data.patient.name.split(" ")[0]}, or tap the phone to call.</p>}
      <ChatBody messages={data.messages} onSend={send} agent={c.agentName} tone="phone" busy={busy} aiOn={data.aiOn} error={error} placeholder={`Text as ${data.patient.name.split(" ")[0]}`} />
    </>
  );
}
