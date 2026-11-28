"use client";

import { PhoneCall, PhoneIncoming, PhoneMissed, PhoneOutgoing } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { useDesk } from "@/components/desk/DeskShell";
import { cx, Empty, Loading, LoadError, Panel, useAct } from "@/components/ui";
import { ago, desk, usePoll } from "@/lib/client";
import { fmtWhen } from "@/lib/core/time";

interface CallLine {
  id: string;
  name: string | null;
  phone: string | null;
  direction: "in" | "out";
  via: string;
  purpose: string;
  status: "ringing" | "active" | "completed" | "missed";
  outcome: string;
  lines: number;
  conv_id: string | null;
  started_at: number;
  ended_at: number;
}

interface Risk {
  id: string;
  day: string;
  start_min: number;
  price: number;
  name: string;
  phone: string;
  calls: number;
  service: string;
  provider: string;
  unreachable: boolean;
}

interface CallsData {
  rows: CallLine[];
  risk: Risk[];
  counts: { answered: number; booked: number; missed: number; after: number } | null;
  live: boolean;
  maxTries: number;
}

const GOOD = ["Booked", "Confirmed", "Moved to a new time"];

const isLive = (c: CallLine) => c.status === "ringing" || c.status === "active";

function tone(c: CallLine): string {
  if (isLive(c)) return "bg-kept text-white";
  if (c.status === "missed") return "bg-lost-wash text-lost";
  if (GOOD.includes(c.outcome)) return "bg-kept-wash text-kept";
  return c.outcome.includes("person") ? "bg-brass-wash text-brass-text" : "bg-mist text-pencil";
}

function label(c: CallLine): string {
  if (c.status === "ringing") return "Ringing";
  return c.status === "active" ? "Talking" : c.outcome || "Ended";
}

export default function CallsPage() {
  const d = useDesk();
  const { data, error, refresh } = usePoll<CallsData>(() => desk<CallsData>("calls"), 3000);
  const [openId, setOpen] = useState<string | null>(null);
  if (!data) return error ? <LoadError error={error} retry={refresh} /> : <Loading />;
  const k = data.counts;
  const open = data.rows.find((r) => r.id === openId) ?? null;

  return (
    <div className="mx-auto max-w-6xl">
      <h1 className="font-display text-3xl font-medium">Calls</h1>
      <p className="mt-1 text-pencil">
        Aria spoke to {k?.answered ?? 0} patients in the last 7 days. {k?.booked ?? 0} of those calls ended with a booked, confirmed or moved visit.
        {k?.missed ? ` ${k.missed} did not pick up and were sent a message instead.` : ""}
      </p>
      <div className="mt-5 grid gap-5 lg:grid-cols-[1.1fr_1fr]">
        <section className="sheet self-start overflow-hidden">
          <div className="border-b border-line px-4 py-3">
            <h2 className="font-semibold">Not confirmed yet ({data.risk.length})</h2>
            <p className="text-sm text-pencil">
              {d.cfg.automations.callConfirm ? `Aria messages first, then phones, ${data.maxTries} times at most. You can also start a call now.` : "Automatic calls are off. Turn them on in Automations, or start a call here."}
            </p>
          </div>
          {data.risk.length === 0 ? (
            <Empty title="Everyone is confirmed">No visit today or tomorrow is at risk.</Empty>
          ) : (
            <ul className="divide-y divide-line">{data.risk.map((r) => <RiskRow key={r.id} r={r} refresh={refresh} />)}</ul>
          )}
        </section>

        <section className="sheet self-start overflow-hidden">
          <h2 className="border-b border-line px-4 py-3 font-semibold">Call history</h2>
          {data.rows.length === 0 ? (
            <Empty title="No calls yet">Calls to and from patients are written out here, word for word.</Empty>
          ) : (
            <ul className="divide-y divide-line">
              {data.rows.map((c) => {
                const live = isLive(c);
                const Icon = c.status === "missed" ? PhoneMissed : live ? PhoneCall : c.direction === "in" ? PhoneIncoming : PhoneOutgoing;
                return (
                  <li key={c.id}>
                    <button onClick={() => setOpen(c.id)} className={cx("flex w-full items-center gap-3 px-4 py-2.5 text-left text-sm hover:bg-mist", live && "bg-kept-wash")}>
                      <Icon className={cx("h-4 w-4 shrink-0", c.status === "missed" ? "text-lost" : live ? "animate-dot text-kept" : "text-pencil")} />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate font-medium">{c.name ?? (c.phone || "Website visitor")}</span>
                        <span className="block text-xs text-pencil">{c.direction === "in" ? "They called" : "Aria called"}{c.via === "web" ? " from the website" : ""}, {ago(c.started_at, d.nowMs)}</span>
                      </span>
                      <span className={cx("tag", tone(c))}>{label(c)}</span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
          <p className="border-t border-line px-4 py-3 text-xs text-pencil">
            {data.live ? "Connected to the phone line: Aria answers and makes real calls." : "Calls in this demo ring on the patient's phone screen. To ring real numbers the clinic connects a phone line. Calls from the website already work without one."}
          </p>
        </section>
      </div>
      {open && <Transcript c={open} onClose={() => setOpen(null)} />}
    </div>
  );
}

function RiskRow({ r, refresh }: { r: Risk; refresh: () => Promise<void> }) {
  const d = useDesk();
  const { run, busy } = useAct();
  return (
    <li className="px-4 py-3">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="font-medium">{r.name}</p>
          <p className="text-sm text-pencil first-letter:uppercase">{fmtWhen(r.day, r.start_min, d.now.date, d.cfg.locale)}, {r.service}{r.provider && `, ${r.provider}`}</p>
        </div>
        <div className="shrink-0 text-right">
          <p className="font-semibold tabular-nums">{d.money(r.price)}</p>
          {r.calls > 0 && <span className={cx("tag", r.unreachable ? "bg-lost-wash text-lost" : "bg-brass-wash text-brass-text")}>{r.unreachable ? "Couldn't reach" : `Called ${r.calls} time`}</span>}
        </div>
      </div>
      <div className="mt-2 flex flex-wrap gap-2">
        <button disabled={busy || !r.phone} className="btn-main min-h-[36px] px-3 py-1" onClick={async () => { await run(() => desk("callNow", { apptId: r.id }), `Aria is ringing ${r.name}`); await refresh(); }}>
          <PhoneOutgoing className="h-4 w-4" /> Let Aria call
        </button>
        {r.phone && <a className="btn-line min-h-[36px] px-3 py-1" href={`tel:${r.phone.replace(/[^\d+]/g, "")}`}>Call myself</a>}
        <button disabled={busy} className="btn-quiet min-h-[36px] px-3 py-1" onClick={async () => { await run(() => desk("callDone", { apptId: r.id }), `${r.name} confirmed`); await refresh(); }}>They confirmed</button>
      </div>
    </li>
  );
}

function Transcript({ c, onClose }: { c: CallLine; onClose: () => void }) {
  const { data, error, refresh } = usePoll<{ lines: { id: string; author: string; body: string; created_at: number }[] }>(() => desk("callLines", { id: c.id }), 2500, [c.id]);
  return (
    <Panel title={c.name ?? "Website visitor"} onClose={onClose}>
      <p className="text-sm text-pencil">{c.direction === "in" ? "Incoming call" : "Outgoing call"}{c.outcome && `. ${c.outcome}`}</p>
      {!data ? (error ? <LoadError error={error} retry={refresh} /> : <Loading />) : data.lines.length === 0 ? (
        <Empty title="Nothing was said">{c.status === "missed" ? "They did not pick up. Aria left a message." : undefined}</Empty>
      ) : (
        <ul className="mt-4 space-y-3">
          {data.lines.map((l) => (
            <li key={l.id}>
              <p className="text-xs font-semibold text-pencil">{l.author === "patient" ? c.name ?? "Patient" : l.author === "aria" ? "Aria" : "Team"}</p>
              <p className={cx("mt-0.5 whitespace-pre-line rounded-lg px-3 py-2", l.author === "patient" ? "bg-mist" : "bg-plum-wash")}>{l.body}</p>
            </li>
          ))}
        </ul>
      )}
      {c.conv_id && <Link href={`/desk/inbox?c=${c.conv_id}`} className="btn-line mt-5">Open in inbox</Link>}
    </Panel>
  );
}
