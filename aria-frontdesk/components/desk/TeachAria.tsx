"use client";

import { Send } from "lucide-react";
import { useState } from "react";
import { ago, desk, usePoll } from "@/lib/client";
import type { AgentState, Faq } from "@/lib/core/types";
import { cx, useAct } from "../ui";
import { useDesk } from "./DeskShell";

type Draft = { id?: string; question: string; keywords: string; answer: string; unansweredId?: string };
const BLANK: Draft = { question: "", keywords: "", answer: "" };

export function TeachAria() {
  const d = useDesk();
  const { data: missed, refresh } = usePoll<{ id: string; body: string; created_at: number }[]>(() => desk("unanswered"), 6000);
  const { run, busy } = useAct();
  const [f, setF] = useState<Draft>(BLANK);

  const save = async () => {
    const ok = await run(async () => {
      await desk("teach", { id: f.id, question: f.question, answer: f.answer, unansweredId: f.unansweredId, keywords: f.keywords.split(",").map((k) => k.trim().toLowerCase()).filter((k) => k.length >= 2) });
      await Promise.all([d.refreshBoot(), refresh()]);
    }, "Aria knows this now");
    if (ok) setF(BLANK);
  };
  const edit = (x: Faq) => setF({ id: x.id, question: x.question, keywords: x.keywords.join(", "), answer: x.answer });

  return (
    <div className="grid gap-5 lg:grid-cols-[1.2fr_1fr]">
      <div className="space-y-5">
        <section className="sheet">
          <h2 className="border-b border-line px-4 py-3 font-semibold">Questions Aria couldn&apos;t answer</h2>
          {!missed || missed.length === 0 ? <p className="px-4 py-5 text-sm text-pencil">None waiting. When a patient asks something new, it lands here.</p> : (
            <ul className="divide-y divide-line">
              {missed.map((m) => (
                <li key={m.id} className="flex items-center gap-3 px-4 py-2.5 text-sm">
                  <span className="min-w-0 flex-1">{m.body}<span className="block text-xs text-pencil">{ago(m.created_at, d.nowMs)}</span></span>
                  <button className="btn-line min-h-[34px] py-1" onClick={() => setF({ ...BLANK, question: m.body, unansweredId: m.id })}>Teach</button>
                  <button className="text-xs text-pencil underline" onClick={async () => { await run(() => desk("dismiss", { id: m.id })); await refresh(); }}>Ignore</button>
                </li>
              ))}
            </ul>
          )}
        </section>

        <form className="sheet space-y-3 p-4" onSubmit={(e) => { e.preventDefault(); void save(); }}>
          <h2 className="font-semibold">{f.id ? "Change an answer" : "Teach an answer"}</h2>
          <label className="block"><span className="label">When someone asks</span><input required className="field" value={f.question} onChange={(e) => setF({ ...f, question: e.target.value })} /></label>
          <label className="block"><span className="label">Words to listen for (optional, Aria picks them from the question)</span><input className="field" placeholder="gift card, voucher" value={f.keywords} onChange={(e) => setF({ ...f, keywords: e.target.value })} /></label>
          <label className="block"><span className="label">Aria answers</span><textarea required rows={3} className="field" value={f.answer} onChange={(e) => setF({ ...f, answer: e.target.value })} /></label>
          <div className="flex gap-2">
            <button className="btn-main" disabled={busy}>Save answer</button>
            {(f.id || f.unansweredId) && <button type="button" className="btn-quiet" onClick={() => setF(BLANK)}>Discard</button>}
          </div>
        </form>

        <section className="sheet">
          <h2 className="border-b border-line px-4 py-3 font-semibold">What Aria knows ({d.cfg.faqs.length})</h2>
          <ul className="divide-y divide-line">
            {d.cfg.faqs.map((x) => (
              <li key={x.id} className="px-4 py-3 text-sm">
                <p className="flex items-start justify-between gap-3"><span className="font-medium">{x.question}</span>
                  <span className="flex gap-3 text-xs"><button className="text-plum underline" onClick={() => edit(x)}>Edit</button><button className="text-pencil underline hover:text-lost" onClick={async () => { await run(() => desk("forget", { id: x.id }), "Removed"); await d.refreshBoot(); }}>Remove</button></span>
                </p>
                <p className="mt-0.5 text-pencil">{x.answer}</p>
              </li>
            ))}
          </ul>
        </section>
      </div>
      <TryIt />
    </div>
  );
}

function TryIt() {
  const d = useDesk();
  const { run, busy } = useAct();
  const [log, setLog] = useState<{ who: "you" | "aria"; text: string; note?: string }[]>([]);
  const [state, setState] = useState<AgentState | undefined>();
  const [quick, setQuick] = useState<string[]>([]);
  const [text, setText] = useState("");
  const send = async (t: string) => {
    if (!t.trim()) return;
    setText("");
    setLog((l) => [...l, { who: "you", text: t }]);
    await run(async () => {
      const r = await desk<{ messages: string[]; quick: string[]; state: AgentState; trace: { intent: string; understood: string[] } }>("tryAria", { text: t, state });
      setState(r.state);
      setQuick(r.quick);
      const note = `${r.trace.intent.replace(/_/g, " ")}${r.trace.understood.length ? ` (${r.trace.understood.join(", ")})` : ""}`;
      setLog((l) => [...l, ...r.messages.map((m, i) => ({ who: "aria" as const, text: m, note: i === 0 ? note : undefined }))]);
    });
  };
  return (
    <section className="sheet flex h-[560px] flex-col lg:sticky lg:top-20">
      <div className="flex items-center justify-between border-b border-line px-4 py-3">
        <h2 className="font-semibold">Try {d.cfg.agentName}</h2>
        <button className="text-xs text-plum underline" onClick={() => { setLog([]); setState(undefined); setQuick([]); }}>Start over</button>
      </div>
      <div className="thin-scroll flex-1 space-y-2 overflow-y-auto bg-mist p-3 text-sm">
        {log.length === 0 && <p className="py-8 text-center text-pencil">Type what a patient would. Nothing is booked or saved from here.</p>}
        {log.map((l, i) => (
          <div key={i} className={cx("flex flex-col", l.who === "you" ? "items-end" : "items-start")}>
            <p className={cx("max-w-[85%] whitespace-pre-line rounded-2xl px-3 py-2", l.who === "you" ? "bg-plum text-white" : "border border-line bg-white")}>{l.text}</p>
            {l.note && <p className="mt-0.5 text-[11px] text-pencil">Understood: {l.note}</p>}
          </div>
        ))}
      </div>
      {quick.length > 0 && <div className="flex flex-wrap gap-1.5 border-t border-line px-3 pt-2">{quick.slice(0, 5).map((q) => <button key={q} className="rounded-full border border-line px-3 py-1 text-xs font-medium hover:bg-mist" onClick={() => send(q)}>{q}</button>)}</div>}
      <form className="flex gap-2 p-3" onSubmit={(e) => { e.preventDefault(); void send(text); }}>
        <input className="field" aria-label="Message to try" placeholder="e.g. do you have Saturday slots?" value={text} onChange={(e) => setText(e.target.value)} />
        <button className="btn-main px-3" disabled={busy} aria-label="Send"><Send className="h-4 w-4" /></button>
      </form>
    </section>
  );
}
