"use client";

import { AlertTriangle, BellRing, CalendarCheck, CalendarX2, CheckCheck, Hourglass, IndianRupee, MessageCircle, Package, PhoneCall, PhoneMissed, Receipt, Star, Undo2 } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { ApptPanel } from "@/components/desk/ApptPanel";
import { useDesk } from "@/components/desk/DeskShell";
import { NewBooking } from "@/components/desk/NewBooking";
import { TodayExtras, type Extras, type Risk } from "@/components/desk/TodayExtras";
import type { DeskAppt } from "@/components/desk/types";
import { CHANNEL, cx, Empty, Loading, LoadError, SOURCE, StatusTag, useAct } from "@/components/ui";
import { ago, desk, usePoll } from "@/lib/client";
import { fmtDate, fmtMin, fmtWhen } from "@/lib/core/time";
import type { Report } from "@/lib/server/reports";

interface Today {
  schedule: DeskAppt[];
  attention: { id: string; channel: string; reason: string; urgent: boolean; last_at: number; name: string | null }[];
  feed: { id: string; kind: string; body: string; amount: number; created_at: number }[];
  offers: { id: string; service_id: string; day: string; start_min: number; offered_at: number; name: string | null }[];
  waiting: number;
  last24: { n: number; total: number } | null;
  report: (Omit<Report, "recovered"> & { recovered: Report["recovered"] | null }) | null;
  risk: Risk[];
  extras: Extras;
}

const ICON: Record<string, [typeof Star, string]> = {
  booked: [CalendarCheck, "text-kept"],
  confirmed: [CheckCheck, "text-kept"],
  moved: [Undo2, "text-brass-text"],
  cancelled: [CalendarX2, "text-lost"],
  offer: [Hourglass, "text-brass-text"],
  handoff: [MessageCircle, "text-plum"],
  urgent: [AlertTriangle, "text-lost"],
  missed: [PhoneMissed, "text-brass-text"],
  rating: [Star, "text-brass-text"],
  review: [Star, "text-pencil"],
  reminder: [BellRing, "text-pencil"],
  call: [PhoneCall, "text-kept"],
  bill: [Receipt, "text-pencil"],
  paid: [IndianRupee, "text-kept"],
  stock: [Package, "text-lost"],
};

export default function TodayPage() {
  const d = useDesk();
  const { data, error, refresh } = usePoll<Today>(() => desk<Today>("today"), 3000);
  const [open, setOpen] = useState<DeskAppt | null>(null);
  const [adding, setAdding] = useState(false);
  const { run, busy } = useAct();

  if (!data) return error ? <LoadError error={error} retry={refresh} /> : <Loading />;

  const left = data.schedule.filter((a) => ["booked", "confirmed"].includes(a.status));
  const unconfirmed = left.filter((a) => a.status === "booked").length;
  const value = data.schedule.filter((a) => a.status !== "no_show").reduce((s, a) => s + a.price, 0);
  const rec = data.report?.recovered;
  const owner = d.session.role === "owner";

  return (
    <div className="mx-auto max-w-6xl">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-3xl font-medium">{fmtDate(d.now.date, d.cfg.locale, { weekday: "long", day: "numeric", month: "long" })}</h1>
          <p className="mt-1 text-pencil">
            {left.length} {left.length === 1 ? "visit" : "visits"} to come, {unconfirmed} not confirmed yet. Today&apos;s book is worth {d.money(value)}.
          </p>
        </div>
        {d.session.role !== "provider" && <button className="btn-main" onClick={() => setAdding(true)}>New booking</button>}
      </div>

      {data.attention.length > 0 && d.session.role !== "provider" && (
        <section aria-label="Needs a person" className="mt-5 rounded-xl border border-lost/25 bg-white">
          <h2 className="border-b border-line px-4 py-2.5 text-sm font-semibold text-lost">Needs a person ({data.attention.length})</h2>
          <ul className="divide-y divide-line">
            {data.attention.map((c) => (
              <li key={c.id}>
                <Link href={`/desk/inbox?c=${c.id}`} className="flex items-center gap-3 px-4 py-2.5 text-sm hover:bg-mist">
                  {c.urgent && <span className="tag bg-lost text-white">Urgent</span>}
                  <span className="font-semibold">{c.name ?? "Website visitor"}</span>
                  <span className="truncate text-pencil">{c.reason}, {CHANNEL[c.channel]}</span>
                  <span className="ml-auto whitespace-nowrap text-xs text-pencil">{ago(c.last_at, d.nowMs)}</span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      <div className="mt-5 grid gap-5 lg:grid-cols-[1.35fr_1fr]">
        <section className="sheet overflow-hidden">
          <h2 className="border-b border-line px-4 py-3 font-semibold">Today&apos;s book</h2>
          {data.schedule.length === 0 ? (
            <Empty title="Nothing booked today">New bookings appear here the moment Aria or the desk makes them.</Empty>
          ) : (
            <ul className="divide-y divide-line">
              {data.schedule.map((a) => {
                const overdue = ["booked", "confirmed"].includes(a.status) && a.start_min < d.now.min - 10;
                const next = a.status === "arrived" ? ({ s: "completed", l: "Done" } as const) : ["booked", "confirmed"].includes(a.status) && a.start_min - d.now.min < 45 ? ({ s: "arrived", l: "Here" } as const) : null;
                return (
                  <li key={a.id} className={cx("flex items-center gap-3 px-4 py-2.5", a.status === "completed" && "opacity-60")}>
                    <span className="w-[74px] shrink-0 text-sm font-semibold tabular-nums">{fmtMin(a.start_min)}</span>
                    <span className="h-9 w-1 shrink-0 rounded-full" style={{ background: d.prov(a.provider_id)?.color }} />
                    <button onClick={() => setOpen(a)} className="min-w-0 flex-1 text-left">
                      <span className={cx("block truncate font-medium", a.status === "no_show" && "line-through decoration-lost")}>{a.patient_name}</span>
                      <span className="block truncate text-sm text-pencil">
                        {d.svc(a.service_id)?.name}, {d.prov(a.provider_id)?.short}
                        {a.by_aria && a.source !== "online" ? `. ${SOURCE[a.source]}` : ""}
            
                      </span>
                    </button>
                    <span className={cx(next && "hidden sm:inline")}>{overdue ? <span className="tag bg-brass-wash text-brass-text">Late?</span> : <StatusTag status={a.status} />}</span>
                    {next && (
                      <button
                        disabled={busy}
                        onClick={async () => {
                          await run(() => desk("apptStatus", { id: a.id, status: next.s }), `${a.patient_name}: ${next.l === "Here" ? "arrived" : "visit done"}`);
                          await refresh();
                        }}
                        className="btn-line min-h-[34px] px-3 py-1"
                      >
                        {next.l}
                      </button>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        <div className="space-y-5">
          <TodayExtras risk={data.risk} extras={data.extras} refresh={refresh} />
          {data.offers.length > 0 && (
            <section className="sheet border-dashed border-brass">
              <h2 className="border-b border-line px-4 py-3 font-semibold">Filling now</h2>
              <ul className="divide-y divide-line">
                {data.offers.map((o) => (
                  <li key={o.id} className="px-4 py-3 text-sm">
                    <p className="font-medium">{d.svc(o.service_id)?.name}, {fmtWhen(o.day, o.start_min, d.now.date, d.cfg.locale)}</p>
                    <p className="mt-0.5 flex items-center gap-2 text-pencil">
                      <span className="h-2 w-2 animate-dot rounded-full bg-brass" /> Offered to {o.name}, {ago(o.offered_at, d.nowMs)}
                    </p>
                  </li>
                ))}
              </ul>
            </section>
          )}

          {owner && rec && data.report && (
            <section className="rounded-xl bg-plum-deep px-5 py-5 text-white">
              <p className="text-sm text-white/70">Recovered by Aria, last 30 days</p>
              <p className="mt-1 font-display text-4xl font-medium tabular-nums">{d.money(rec.total)}</p>
              <dl className="mt-4 space-y-1.5 text-sm">
                {([
                  ["Cancelled slots refilled", rec.fills, rec.fillsValue],
                  ["Old enquiries brought back", rec.winbacks, rec.winbacksValue],
                  ["Due patients rebooked", rec.recalls, rec.recallsValue],
                  ["Missed calls turned into visits", rec.missed, rec.missedValue],
                  ["Moved instead of missed", rec.saved, rec.savedValue],
                ] as [string, number, number][]).map(([l, n, v]) => (
                  <div key={l} className="flex justify-between gap-3">
                    <dt className="text-white/75">{l} <span className="text-white/50">({n})</span></dt>
                    <dd className="font-semibold tabular-nums">{d.money(v)}</dd>
                  </div>
                ))}
              </dl>
              <Link href="/desk/reports" className="mt-4 inline-block text-sm font-semibold text-brass underline underline-offset-4">See how this is counted</Link>
            </section>
          )}

          {owner && data.report && (
            <dl className="grid grid-cols-3 divide-x divide-line rounded-xl border border-line bg-white text-center">
              {([
                [String(data.last24?.n ?? 0), "booked by Aria in 24 h"],
                [`${data.report.noShow.rate.toFixed(0)}%`, `no-shows, was ${data.report.noShow.baseline}%`],
                [String(data.waiting), "on the waitlist"],
              ] as [string, string][]).map(([v, l]) => (
                <div key={l} className="px-2 py-3">
                  <dd className="font-display text-2xl font-medium tabular-nums">{v}</dd>
                  <dt className="text-xs leading-tight text-pencil">{l}</dt>
                </div>
              ))}
            </dl>
          )}

          <section className={cx("sheet", d.session.role === "provider" && "hidden")}>
            <h2 className="border-b border-line px-4 py-3 font-semibold">What&apos;s happening</h2>
            {data.feed.length === 0 ? (
              <Empty title="Quiet so far">Bookings, confirmations and cancellations show up here as they happen.</Empty>
            ) : (
              <ul className="thin-scroll max-h-[420px] divide-y divide-line overflow-y-auto">
                {data.feed.map((f) => {
                  const [Icon, tone] = ICON[f.kind] ?? [MessageCircle, "text-pencil"];
                  return (
                    <li key={f.id} className="flex animate-rise gap-3 px-4 py-2.5 text-sm">
                      <Icon className={cx("mt-0.5 h-4 w-4 shrink-0", tone)} />
                      <p className="min-w-0 flex-1">{f.body}{["booked", "paid"].includes(f.kind) && f.amount > 0 && <span className="font-semibold text-kept"> {d.money(f.amount)}</span>}</p>
                      <span className="whitespace-nowrap text-xs text-pencil">{ago(f.created_at, d.nowMs)}</span>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
        </div>
      </div>

      {open && <ApptPanel appt={open} onClose={() => setOpen(null)} onChanged={refresh} />}
      {adding && <NewBooking start={{ date: d.now.date }} onClose={() => setAdding(false)} onDone={refresh} />}
    </div>
  );
}
