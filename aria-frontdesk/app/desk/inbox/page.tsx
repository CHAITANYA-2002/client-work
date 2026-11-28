"use client";

import { ArrowLeft, Bot, Send, User } from "lucide-react";
import { useSearchParams } from "next/navigation";
import { Suspense, useEffect, useRef, useState } from "react";
import { useDesk } from "@/components/desk/DeskShell";
import { NewBooking } from "@/components/desk/NewBooking";
import type { DeskAppt, DeskConv, DeskMessage, DeskPatient } from "@/components/desk/types";
import { CHANNEL, cx, Empty, Loading, LoadError, StatusTag, useAct } from "@/components/ui";
import { ago, desk, usePoll } from "@/lib/client";
import { fmtDate, fmtMin } from "@/lib/core/time";

const FILTERS = [["all", "All"], ["needs_human", "Needs a person"], ["booked", "Booked"], ["open", "Open"], ["closed", "Closed"]] as const;
type Filter = (typeof FILTERS)[number][0];

const CONV: Record<DeskConv["status"], [string, string]> = {
  needs_human: ["Needs a person", "bg-lost-wash text-lost"],
  booked: ["Booked", "bg-kept-wash text-kept"],
  open: ["Open", "bg-mist text-pencil"],
  closed: ["Closed", "bg-mist text-pencil"],
};

export default function InboxPage() {
  return (
    <Suspense fallback={<Loading />}>
      <InboxView />
    </Suspense>
  );
}

function InboxView() {
  const d = useDesk();
  const wanted = useSearchParams().get("c");
  const [filter, setFilter] = useState<Filter>("all");
  const [search, setSearch] = useState("");
  const [sel, setSel] = useState<string | null>(wanted);
  const { data, error, refresh } = usePoll<DeskConv[]>(() => desk<DeskConv[]>("inbox", { filter, search }), 3000, [filter, search]);

  useEffect(() => setSel(wanted), [wanted]);

  return (
    <div className="-mx-4 -my-5 flex h-[calc(100vh-136px)] border-line bg-white sm:-mx-6 md:h-[calc(100vh-56px)]">
      <section aria-label="Conversations" className={cx("flex w-full shrink-0 flex-col border-r border-line md:w-[340px]", sel && "hidden md:flex")}>
        <div className="space-y-2 border-b border-line p-3">
          <input className="field" placeholder="Search name or phone" aria-label="Search conversations" value={search} onChange={(e) => setSearch(e.target.value)} />
          <div className="thin-scroll flex gap-1 overflow-x-auto pb-1">
            {FILTERS.map(([k, l]) => (
              <button key={k} aria-pressed={filter === k} onClick={() => setFilter(k)} className={cx("whitespace-nowrap rounded-md px-2.5 py-1 text-xs font-semibold", filter === k ? "bg-plum text-white" : "text-pencil hover:bg-mist")}>
                {l}{k === "needs_human" && d.needsHuman > 0 ? ` (${d.needsHuman})` : ""}
              </button>
            ))}
          </div>
        </div>
        <div className="thin-scroll flex-1 overflow-y-auto">
          {!data ? (
            error ? <LoadError error={error} retry={refresh} /> : <Loading />
          ) : data.length === 0 ? (
            <Empty title="No conversations here">Try another filter, or open the patient phone and send a message.</Empty>
          ) : (
            <ul>
              {data.map((c) => (
                <li key={c.id}>
                  <button onClick={() => setSel(c.id)} aria-current={sel === c.id} className={cx("block w-full border-b border-line px-4 py-3 text-left", sel === c.id ? "bg-plum-wash" : "hover:bg-mist")}>
                    <span className="flex items-baseline justify-between gap-2">
                      <span className={cx("truncate", c.unread > 0 ? "font-bold" : "font-semibold")}>{c.name ?? "Website visitor"}</span>
                      <span className="whitespace-nowrap text-xs text-pencil">{ago(c.last_at, d.nowMs)}</span>
                    </span>
                    <span className="mt-0.5 block truncate text-sm text-pencil">
                      {c.last_author === "patient" ? "" : c.last_author === "aria" ? "Aria: " : c.last_author === "staff" ? "You: " : ""}{c.last_body}
                    </span>
                    <span className="mt-1.5 flex items-center gap-1.5">
                      <span className={cx("tag", c.urgent ? "bg-lost text-white" : CONV[c.status][1])}>{c.urgent ? "Urgent" : c.status === "needs_human" && c.reason ? c.reason : CONV[c.status][0]}</span>
                      <span className="text-xs text-pencil">{CHANNEL[c.channel]}</span>
                      {!c.ai_on && <span className="tag bg-brass-wash text-brass-text">Aria paused</span>}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </section>
      <div className={cx("min-w-0 flex-1", !sel && "hidden md:block")}>
        {sel ? <Thread key={sel} id={sel} onBack={() => setSel(null)} onChange={refresh} /> : <Empty title="Pick a conversation">You can read everything Aria said, see what she understood, and step in at any point.</Empty>}
      </div>
    </div>
  );
}

interface ThreadData {
  conv: DeskConv & { lang: string; verified: boolean };
  messages: DeskMessage[];
  patient: DeskPatient | null;
  appts: DeskAppt[];
}

function Thread({ id, onBack, onChange }: { id: string; onBack: () => void; onChange: () => void }) {
  const d = useDesk();
  const { data, error, refresh } = usePoll<ThreadData>(() => desk<ThreadData>("thread", { id }), 2500, [id]);
  const { run, busy } = useAct();
  const [text, setText] = useState("");
  const [booking, setBooking] = useState(false);
  const end = useRef<HTMLDivElement>(null);
  const count = data?.messages.length ?? 0;

  useEffect(() => {
    end.current?.scrollIntoView({ block: "end" });
  }, [count]);

  if (!data) return error ? <LoadError error={error} retry={refresh} /> : <Loading />;
  const { conv, messages, patient, appts } = data;

  const act = (action: string, done: string) => run(async () => { await desk("convAction", { id, action }); await refresh(); onChange(); }, done);
  const send = async () => {
    const t = text.trim();
    if (!t) return;
    const ok = await run(() => desk("reply", { id, text: t }));
    if (ok) {
      setText("");
      await refresh();
      onChange();
    }
  };
  const wa = patient?.phone && d.cfg.region === "in" && !d.demo ? `https://wa.me/${patient.phone.replace(/\D/g, "")}` : null;

  return (
    <div className="flex h-full">
      <section aria-label="Conversation" className="flex min-w-0 flex-1 flex-col">
        <header className="flex flex-wrap items-center gap-2 border-b border-line px-4 py-2.5">
          <button onClick={onBack} aria-label="Back to conversations" className="rounded-lg p-1.5 hover:bg-mist md:hidden"><ArrowLeft className="h-5 w-5" /></button>
          <div className="mr-auto min-w-0">
            <p className="truncate font-semibold">{patient?.name ?? "Website visitor"}</p>
            <p className="text-xs text-pencil">{CHANNEL[conv.channel]}{conv.lang === "hi" ? ", Hinglish" : conv.lang === "dv" ? ", Hindi" : ""}{patient?.opted_out ? ", opted out of messages" : ""}</p>
          </div>
          {conv.ai_on ? (
            <button disabled={busy} onClick={() => act("takeover", "Aria is paused here")} className="btn-line min-h-[36px] py-1.5"><User className="h-4 w-4" /> Take over</button>
          ) : (
            <button disabled={busy} onClick={() => act("handback", "Aria is back on")} className="btn-brass min-h-[36px] py-1.5"><Bot className="h-4 w-4" /> Hand back to Aria</button>
          )}
          {conv.status === "closed"
            ? <button disabled={busy} onClick={() => act("reopen", "Reopened")} className="btn-quiet min-h-[36px] py-1.5">Reopen</button>
            : <button disabled={busy} onClick={() => act("close", "Closed")} className="btn-quiet min-h-[36px] py-1.5">Close</button>}
        </header>
        {conv.status === "needs_human" && (
          <p className={cx("px-4 py-2 text-sm font-medium", conv.urgent ? "bg-lost text-white" : "bg-lost-wash text-lost")}>
            {conv.urgent ? "Urgent: call this person now. " : ""}{conv.reason}. {patient?.phone ? `Phone: ${patient.phone}` : ""}
          </p>
        )}
        <div className="thin-scroll flex-1 space-y-3 overflow-y-auto bg-mist px-4 py-4">
          {messages.map((m) => <Bubble key={m.id} m={m} nowMs={d.nowMs} />)}
          <div ref={end} />
        </div>
        <form className="flex items-end gap-2 border-t border-line p-3" onSubmit={(e) => { e.preventDefault(); void send(); }}>
          <textarea
            rows={1}
            className="field max-h-28 min-h-[42px] resize-y"
            placeholder={conv.ai_on ? "Reply yourself (this pauses Aria here)" : "Type your reply"}
            aria-label="Your reply"
            value={text}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                void send();
              }
            }}
          />
          <button type="submit" disabled={busy || !text.trim()} className="btn-main" aria-label="Send reply"><Send className="h-4 w-4" /></button>
        </form>
      </section>

      <aside aria-label="Patient details" className="thin-scroll hidden w-72 shrink-0 overflow-y-auto border-l border-line p-4 xl:block">
        {patient ? (
          <>
            <p className="font-display text-xl font-medium">{patient.name}</p>
            <p className="text-sm text-pencil">{patient.phone}{patient.email ? `, ${patient.email}` : ""}</p>
            {!conv.verified && <p className="mt-2 rounded-lg bg-brass-wash px-3 py-2 text-sm text-brass-text">Says they are {patient.name}. The number was typed on the website and isn&apos;t verified, so earlier visits stay hidden here.</p>}
            {wa && <a href={wa} target="_blank" rel="noreferrer" className="mt-2 inline-block text-sm font-semibold text-kept underline">Open in WhatsApp</a>}
            {patient.interest && <p className="mt-3 text-sm"><span className="text-pencil">Asked about </span>{d.svc(patient.interest)?.name}</p>}
            {patient.notes && <p className="mt-2 rounded-lg bg-brass-wash px-3 py-2 text-sm text-brass-text">{patient.notes}</p>}
            <button onClick={() => setBooking(true)} className="btn-line mt-4 w-full">Book for {patient.name.split(" ")[0]}</button>
            <h3 className="mt-6 text-sm font-semibold">Visits</h3>
            {appts.length === 0 ? <p className="mt-1 text-sm text-pencil">No visits yet.</p> : (
              <ul className="mt-2 space-y-2">
                {appts.map((a) => (
                  <li key={a.id} className="text-sm">
                    <p className="flex justify-between gap-2"><span className="font-medium">{d.svc(a.service_id)?.name}</span><StatusTag status={a.status} /></p>
                    <p className="text-pencil">{fmtDate(a.day, d.cfg.locale)}, {fmtMin(a.start_min)}</p>
                  </li>
                ))}
              </ul>
            )}
          </>
        ) : (
          <Empty title="Not identified yet">Their details appear here as soon as they give a name and number.</Empty>
        )}
      </aside>
      {booking && patient && <NewBooking start={{ date: d.now.date, patient }} onClose={() => setBooking(false)} onDone={refresh} />}
    </div>
  );
}

function Bubble({ m, nowMs }: { m: DeskMessage; nowMs: number }) {
  if (m.author === "system") return <p className="text-center text-xs text-pencil">{m.body}</p>;
  const mine = m.author !== "patient";
  const t = m.meta.trace;
  return (
    <div className={cx("flex flex-col", mine ? "items-end" : "items-start")}>
      <div className={cx("max-w-[80%] whitespace-pre-line rounded-2xl px-3.5 py-2 text-sm", m.author === "patient" ? "rounded-bl-sm border border-line bg-white" : m.author === "aria" ? "rounded-br-sm bg-plum text-white" : "rounded-br-sm bg-kept text-white")}>
        {m.body}
      </div>
      <p className="mt-1 text-[11px] text-pencil">{m.author === "aria" ? "Aria" : m.author === "staff" ? m.meta.staff ?? "Team" : "Patient"}, {ago(m.created_at, nowMs)}</p>
      {t && (t.understood.length > 0 || t.intent) && (
        <p className="mt-0.5 max-w-[80%] text-right text-[11px] text-pencil">
          Understood: {t.intent.replace(/_/g, " ")}{t.understood.length > 0 ? ` (${t.understood.join(", ")})` : ""}
        </p>
      )}
    </div>
  );
}
