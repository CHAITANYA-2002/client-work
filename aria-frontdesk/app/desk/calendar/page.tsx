"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { ApptPanel } from "@/components/desk/ApptPanel";
import { useDesk } from "@/components/desk/DeskShell";
import { NewBooking, type NewBookingStart } from "@/components/desk/NewBooking";
import type { DeskAppt } from "@/components/desk/types";
import { cx, Loading, LoadError, useAct } from "@/components/ui";
import { desk, usePoll } from "@/lib/client";
import { addDays, dow, fmtDate, fmtMin, fmtWhen } from "@/lib/core/time";
import type { Provider, Range } from "@/lib/core/types";

interface CalData {
  appts: DeskAppt[];
  offers: { id: string; service_id: string; provider_id: string; day: string; start_min: number; end_min: number; name: string | null }[];
  hours: { date: string; ranges: Range[] }[];
}

const PX = 1.5; // pixels per minute

export default function CalendarPage() {
  const d = useDesk();
  const [date, setDate] = useState(d.now.date);
  const [view, setView] = useState<"day" | "week">("day");
  const [open, setOpen] = useState<DeskAppt | null>(null);
  const [adding, setAdding] = useState<NewBookingStart | null>(null);
  const { run } = useAct();
  const from = view === "day" ? date : addDays(date, -((dow(date) + 6) % 7));
  const days = view === "day" ? 1 : 7;
  const { data, error, refresh } = usePoll<CalData>(() => desk<CalData>("calendar", { from, days }), 3500, [from, days]);

  // follow the demo clock when it rolls into a new day
  const [seen, setSeen] = useState(d.now.date);
  useEffect(() => {
    if (d.now.date !== seen) {
      if (date === seen) setDate(d.now.date);
      setSeen(d.now.date);
    }
  }, [d.now.date, seen, date]);

  const canEdit = d.session.role !== "provider";
  const move = (id: string, providerId: string, min: number) =>
    run(async () => { await desk("moveAppt", { id, providerId, date, min }); await refresh(); }, `Moved to ${fmtWhen(date, min, d.now.date, d.cfg.locale)}. Confirmation sent.`);

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <h1 className="mr-auto font-display text-2xl font-medium">
          {view === "day" ? fmtDate(date, d.cfg.locale, { weekday: "long", day: "numeric", month: "long" }) : `Week of ${fmtDate(from, d.cfg.locale, { day: "numeric", month: "long" })}`}
        </h1>
        <button className="btn-line px-3" aria-label="Earlier" onClick={() => setDate(addDays(date, view === "day" ? -1 : -7))}><ChevronLeft className="h-4 w-4" /></button>
        <button className="btn-line" onClick={() => setDate(d.now.date)}>Today</button>
        <button className="btn-line px-3" aria-label="Later" onClick={() => setDate(addDays(date, view === "day" ? 1 : 7))}><ChevronRight className="h-4 w-4" /></button>
        <div className="flex rounded-lg border border-line bg-white p-0.5">
          {(["day", "week"] as const).map((v) => (
            <button key={v} aria-pressed={view === v} onClick={() => setView(v)} className={cx("rounded-md px-3 py-1.5 text-sm font-semibold capitalize", view === v ? "bg-plum text-white" : "text-pencil")}>{v}</button>
          ))}
        </div>
        {canEdit && <button className="btn-main" onClick={() => setAdding({ date: date < d.now.date ? d.now.date : date })}>New booking</button>}
      </div>
      <Legend />
      {!data ? (
        error ? <LoadError error={error} retry={refresh} /> : <Loading />
      ) : view === "day" ? (
        <DayView data={data} date={date} canEdit={canEdit} onOpen={setOpen} onAdd={setAdding} onMove={move} />
      ) : (
        <WeekView data={data} from={from} onOpen={setOpen} onDay={(x) => { setDate(x); setView("day"); }} />
      )}
      {open && <ApptPanel appt={open} onClose={() => setOpen(null)} onChanged={refresh} />}
      {adding && <NewBooking start={adding} onClose={() => setAdding(null)} onDone={refresh} />}
    </div>
  );
}

function Legend() {
  return (
    <ul className="mb-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-pencil">
      <li className="flex items-center gap-1.5"><span className="h-3 w-4 rounded border-2 border-pencil/60 bg-white" /> Booked</li>
      <li className="flex items-center gap-1.5"><span className="h-3 w-4 rounded bg-plum/25" /> Confirmed</li>
      <li className="flex items-center gap-1.5"><span className="h-3 w-4 rounded bg-plum" /> Here now</li>
      <li className="flex items-center gap-1.5"><span className="h-3 w-4 rounded border-2 border-dashed border-brass bg-brass-wash" /> Aria is filling this</li>
      <li className="flex items-center gap-1.5"><span className="text-brass-text">✦</span> Booked by Aria</li>
    </ul>
  );
}

function blockStyle(a: DeskAppt, color: string): React.CSSProperties {
  switch (a.status) {
    case "booked": return { background: "#fff", border: `2px solid ${color}`, color: "#2A1D27" };
    case "confirmed": return { background: `${color}26`, border: `2px solid ${color}40`, color: "#2A1D27" };
    case "arrived": return { background: color, border: `2px solid ${color}`, color: "#fff" };
    default: return { background: "#F1F2F6", border: "2px solid #E1E2EA", color: "#6A6671" };
  }
}

/** Cancelled and missed visits only show where nobody has taken the chair since. */
function visible(appts: DeskAppt[]): DeskAppt[] {
  const live = appts.filter((a) => a.status !== "cancelled" && a.status !== "no_show");
  const gone = appts.filter((a) => a.status === "no_show" && !live.some((l) => l.provider_id === a.provider_id && l.day === a.day && l.start_min < a.end_min && a.start_min < l.end_min));
  return [...live, ...gone];
}

function DayView({ data, date, canEdit, onOpen, onAdd, onMove }: {
  data: CalData; date: string; canEdit: boolean;
  onOpen: (a: DeskAppt) => void; onAdd: (s: NewBookingStart) => void; onMove: (id: string, providerId: string, min: number) => void;
}) {
  const d = useDesk();
  const [drag, setDrag] = useState<{ id: string; grab: number; service: string } | null>(null);
  const ranges = data.hours[0]?.ranges ?? [];
  const appts = useMemo(() => visible(data.appts), [data.appts]);
  const start = Math.min(...(ranges.length ? ranges.map((r) => r[0]) : [540]), ...appts.map((a) => a.start_min));
  const end = Math.max(...(ranges.length ? ranges.map((r) => r[1]) : [1080]), ...appts.map((a) => a.end_min));
  const from = Math.floor(start / 60) * 60;
  const to = Math.ceil(end / 60) * 60;
  const hours = Array.from({ length: (to - from) / 60 + 1 }, (_, i) => from + i * 60);
  const provs = d.providers.filter((p) => p.active);
  const snap = (y: number) => Math.round((from + y / PX) / 15) * 15;

  if (ranges.length === 0 && appts.length === 0) {
    return <div className="sheet px-6 py-16 text-center text-pencil">The clinic is closed this day.</div>;
  }

  return (
    <div className="sheet thin-scroll overflow-auto" style={{ maxHeight: "calc(100vh - 200px)" }}>
      <div className="grid min-w-[640px]" style={{ gridTemplateColumns: `64px repeat(${provs.length}, minmax(170px, 1fr))` }}>
        <div className="sticky left-0 top-0 z-20 border-b border-line bg-white" />
        {provs.map((p) => (
          <div key={p.id} className="sticky top-0 z-10 border-b border-l border-line bg-white px-3 py-2">
            <p className="flex items-center gap-2 text-sm font-semibold"><span className="h-2.5 w-2.5 rounded-full" style={{ background: p.color }} />{p.short}</p>
            <p className="text-xs text-pencil">{p.title}</p>
          </div>
        ))}
        <div className="sticky left-0 z-[5] bg-white" style={{ height: (to - from) * PX }}>
          {hours.slice(0, -1).map((h) => (
            <span key={h} className="absolute right-2 -translate-y-1/2 text-[11px] tabular-nums text-pencil" style={{ top: (h - from) * PX + (h === from ? 8 : 0) }}>{fmtMin(h).replace(":00", "")}</span>
          ))}
        </div>
        {provs.map((p) => (
          <Column key={p.id} p={p} from={from} to={to} ranges={ranges} date={date}>
            {canEdit && (
              <button
                aria-label={`Add a booking with ${p.short}`}
                className="absolute inset-0 cursor-copy"
                onClick={(e) => {
                  const box = e.currentTarget.getBoundingClientRect();
                  const min = Math.floor((from + (e.clientY - box.top) / PX) / 30) * 30;
                  if (date > d.now.date || (date === d.now.date && min > d.now.min)) onAdd({ date, min, providerId: p.id });
                }}
                onDragOver={(e) => {
                  const ok = drag && d.svc(drag.service)?.providerIds.includes(p.id);
                  if (ok) e.preventDefault();
                }}
                onDrop={(e) => {
                  e.preventDefault();
                  if (!drag) return;
                  const box = e.currentTarget.getBoundingClientRect();
                  onMove(drag.id, p.id, snap(e.clientY - box.top - drag.grab));
                  setDrag(null);
                }}
              />
            )}
            {data.offers.filter((o) => o.provider_id === p.id && o.day === date).map((o) => (
              <div key={o.id} className="pointer-events-none absolute inset-x-1 overflow-hidden rounded-lg border-2 border-dashed border-brass bg-brass-wash px-2 py-1 text-xs" style={{ top: (o.start_min - from) * PX + 1, height: (o.end_min - o.start_min) * PX - 2 }}>
                <p className="truncate font-semibold text-brass-text">Offering to {o.name}</p>
                <p className="truncate text-brass-text/80">{d.svc(o.service_id)?.name}</p>
              </div>
            ))}
            {appts.filter((a) => a.provider_id === p.id && a.day === date).map((a) => {
              const h = (a.end_min - a.start_min) * PX - 2;
              const movable = canEdit && ["booked", "confirmed"].includes(a.status);
              return (
                <button
                  key={a.id}
                  draggable={movable}
                  onDragStart={(e) => {
                    const box = e.currentTarget.getBoundingClientRect();
                    setDrag({ id: a.id, grab: e.clientY - box.top, service: a.service_id });
                    e.dataTransfer.effectAllowed = "move";
                  }}
                  onDragEnd={() => setDrag(null)}
                  onClick={() => onOpen(a)}
                  className={cx("absolute inset-x-1 z-[2] flex flex-col justify-start overflow-hidden rounded-lg px-2 text-left text-xs leading-tight transition-shadow hover:z-10 hover:shadow-md", h < 34 ? "py-0" : "py-1", drag && "pointer-events-none", drag?.id === a.id && "opacity-50", a.status === "no_show" && "line-through")}
                  style={{ top: (a.start_min - from) * PX + 1, height: h, ...blockStyle(a, p.color) }}
                >
                  <span className="flex w-full items-baseline gap-1">
                    <span className="truncate font-semibold">{a.patient_name}</span>
                    {a.by_aria && <span aria-label="Booked by Aria" className="ml-auto opacity-80">✦</span>}
                  </span>
                  <span className="block w-full truncate opacity-80">{h < 34 ? "" : `${fmtMin(a.start_min)}, `}{d.svc(a.service_id)?.name}</span>
                </button>
              );
            })}
          </Column>
        ))}
      </div>
    </div>
  );
}

function Column({ p, from, to, ranges, date, children }: { p: Provider; from: number; to: number; ranges: Range[]; date: string; children: React.ReactNode }) {
  const d = useDesk();
  const shut: Range[] = [];
  let at = from;
  for (const [s, e] of ranges) {
    if (s > at) shut.push([at, s]);
    at = e;
  }
  if (at < to) shut.push([at, to]);
  const now = date === d.now.date && d.now.min > from && d.now.min < to ? (d.now.min - from) * PX : null;
  return (
    <div className="ruled relative border-l border-line" style={{ height: (to - from) * PX, "--rule": `${30 * PX}px` } as React.CSSProperties} data-provider={p.id}>
      {children}
      {shut.map(([s, e]) => (
        <div key={s} className="pointer-events-none absolute inset-x-0 bg-mist/90" style={{ top: (s - from) * PX, height: (e - s) * PX }} />
      ))}
      {now !== null && <div className="pointer-events-none absolute inset-x-0 z-[1] border-t-2 border-lost" style={{ top: now }} />}
    </div>
  );
}

function WeekView({ data, from, onOpen, onDay }: { data: CalData; from: string; onOpen: (a: DeskAppt) => void; onDay: (d: string) => void }) {
  const d = useDesk();
  const appts = useMemo(() => visible(data.appts), [data.appts]);
  return (
    <div className="thin-scroll overflow-x-auto">
      <div className="grid min-w-[860px] grid-cols-7 gap-2">
        {Array.from({ length: 7 }, (_, i) => addDays(from, i)).map((day) => {
          const list = appts.filter((a) => a.day === day && a.status !== "no_show").sort((a, b) => a.start_min - b.start_min);
          const open = (data.hours.find((h) => h.date === day)?.ranges.length ?? 0) > 0;
          return (
            <div key={day} className={cx("sheet min-h-[320px] overflow-hidden", day === d.now.date && "ring-2 ring-plum")}>
              <button onClick={() => onDay(day)} className="block w-full border-b border-line px-3 py-2 text-left hover:bg-mist">
                <span className="block text-sm font-semibold">{fmtDate(day, d.cfg.locale, { weekday: "short", day: "numeric" })}</span>
                <span className="block text-xs text-pencil">{open ? `${list.length} visits, ${d.money(list.reduce((s, a) => s + a.price, 0))}` : "Closed"}</span>
              </button>
              <ul className="thin-scroll max-h-[52vh] space-y-1 overflow-y-auto p-1.5">
                {data.offers.filter((o) => o.day === day).map((o) => (
                  <li key={o.id} className="rounded-md border-2 border-dashed border-brass bg-brass-wash px-2 py-1 text-xs text-brass-text">{fmtMin(o.start_min)} offering to {o.name?.split(" ")[0]}</li>
                ))}
                {list.map((a) => (
                  <li key={a.id}>
                    <button onClick={() => onOpen(a)} className="block w-full rounded-md px-2 py-1 text-left text-xs leading-tight" style={blockStyle(a, d.prov(a.provider_id)?.color ?? "#4A2F43")}>
                      <span className="block truncate font-semibold">{a.patient_name}</span>
                      <span className="block truncate opacity-75"><span className="tabular-nums">{fmtMin(a.start_min)}</span> {d.svc(a.service_id)?.name}</span>
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          );
        })}
      </div>
    </div>
  );
}
