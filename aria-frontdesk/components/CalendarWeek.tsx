"use client";

import { useEffect, useState } from "react";
import { Sparkles, X } from "lucide-react";
import {
  WEEK_DAYS,
  WEEK_HOURS,
  WEEK_CALENDAR,
  PROVIDERS,
  hourLabel,
  type WeekAppt,
} from "@/lib/data/dashboard";
import {
  getBookings,
  clearBookings,
  placeBooking,
  BOOKINGS_EVENT,
  type StoredBooking,
} from "@/lib/bookings";
import { cn, formatCurrency } from "@/lib/utils";

const staticByCell = new Map<string, WeekAppt>();
for (const a of WEEK_CALENDAR) staticByCell.set(`${a.day}-${a.hour}`, a);

export function CalendarWeek() {
  const [live, setLive] = useState<StoredBooking[]>([]);

  useEffect(() => {
    const load = () => setLive(getBookings());
    load();
    window.addEventListener(BOOKINGS_EVENT, load);
    window.addEventListener("storage", load);
    return () => {
      window.removeEventListener(BOOKINGS_EVENT, load);
      window.removeEventListener("storage", load);
    };
  }, []);

  // place live bookings into the grid (those that fall in this week / hours)
  const liveByCell = new Map<string, StoredBooking>();
  for (const b of live) {
    const p = placeBooking(b);
    if (p) liveByCell.set(`${p.day}-${p.hour}`, b);
  }

  const booked = WEEK_CALENDAR.filter((a) => a.kind !== "open");
  const ariaWins = WEEK_CALENDAR.filter((a) => a.kind === "aria").length;
  const openCount = WEEK_CALENDAR.filter((a) => a.kind === "open").length;
  const weekValue =
    booked.reduce((s, a) => s + (a.value ?? 0), 0) +
    live.reduce((s, b) => s + (b.price ?? 0), 0);

  return (
    <div className="card p-5">
      {/* header */}
      <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h3 className="font-display text-lg text-plum-deep">This week&apos;s calendar</h3>
          <p className="text-xs text-muted">
            Jun 22 – 27, 2026 · {booked.length + live.length} appointments · {formatCurrency(weekValue)} booked
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3 text-xs text-muted">
          <Legend swatch="bg-champagne" label={`Booked by Aria (${ariaWins})`} />
          <Legend swatch="bg-plum" label="Standard booking" />
          <Legend swatch="border-2 border-dashed border-champagne bg-ivory" label={`Open · Aria filling (${openCount})`} />
        </div>
      </div>

      {/* live bookings banner */}
      {live.length > 0 && (
        <div className="mb-4 rounded-xl2 border border-champagne/50 bg-champagne/10 px-4 py-3">
          <div className="flex items-center justify-between gap-3">
            <p className="flex items-center gap-2 text-sm font-semibold text-plum-deep">
              <Sparkles className="h-4 w-4 text-champagne-dark" />
              {live.length} new booking{live.length > 1 ? "s" : ""} Aria just confirmed from chat
            </p>
            <button
              onClick={() => clearBookings()}
              className="flex items-center gap-1 rounded-full border border-line bg-ivory px-2.5 py-1 text-xs text-muted transition-colors hover:border-champagne hover:text-plum"
            >
              <X className="h-3 w-3" /> Clear demo bookings
            </button>
          </div>
          <ul className="mt-2 space-y-1 text-xs text-ink">
            {live.map((b, i) => (
              <li key={b.code ?? i} className="flex flex-wrap items-center gap-x-1.5">
                <span className="text-champagne-dark">✦</span>
                <span className="font-semibold">{b.name || "Guest"}</span>
                <span className="text-muted">· {b.treatmentLabel ?? "Appointment"}</span>
                <span className="text-muted">· {b.date} at {b.time}</span>
                {b.code && <span className="text-muted">· {b.code}</span>}
                {!placeBooking(b) && (
                  <span className="text-champagne-dark">(outside this week — in your booking system)</span>
                )}
              </li>
            ))}
          </ul>
        </div>
      )}

      {/* grid */}
      <div className="scroll-soft overflow-x-auto">
        <div className="grid min-w-[860px] grid-cols-[64px_repeat(6,minmax(128px,1fr))] gap-1.5">
          {/* column headers */}
          <div className="sticky left-0 z-10 bg-ivory" />
          {WEEK_DAYS.map((d) => (
            <div
              key={d.dow}
              className={cn(
                "rounded-xl2 px-2 py-2 text-center",
                d.today ? "bg-plum text-cream" : "bg-cream text-ink"
              )}
            >
              <p className="text-[11px] font-semibold uppercase tracking-wide opacity-80">{d.dow}</p>
              <p className="font-display text-lg leading-none">{d.date}</p>
              {d.today && <p className="mt-0.5 text-[10px] font-medium text-champagne-light">Today</p>}
            </div>
          ))}

          {/* rows */}
          {WEEK_HOURS.map((h) => (
            <div key={h} className="contents">
              <div className="sticky left-0 z-10 flex items-start justify-end bg-ivory pr-2 pt-2 text-[11px] font-medium text-muted">
                {hourLabel(h)}
              </div>
              {WEEK_DAYS.map((d, di) => (
                <Cell
                  key={`${di}-${h}`}
                  appt={staticByCell.get(`${di}-${h}`)}
                  live={liveByCell.get(`${di}-${h}`)}
                  today={d.today}
                />
              ))}
            </div>
          ))}
        </div>
      </div>

      <p className="mt-4 flex items-center gap-1.5 text-xs text-muted">
        <Sparkles className="h-3.5 w-3.5 text-champagne-dark" />
        Aria recovered <span className="font-semibold text-plum">{ariaWins} of {booked.length}</span> appointments this week — cancellations filled, leads revived, after-hours bookings captured.
      </p>
    </div>
  );
}

function Cell({
  appt,
  live,
  today,
}: {
  appt?: WeekAppt;
  live?: StoredBooking;
  today?: boolean;
}) {
  // a booking made live in chat wins the slot
  if (live) {
    const first = (live.name || "Guest").split(" ")[0];
    return (
      <div className="min-h-[58px] rounded-xl2 border-2 border-plum bg-plum px-2 py-1.5 text-cream shadow-soft">
        <div className="flex items-center gap-1">
          <Sparkles className="h-3 w-3 shrink-0 text-champagne-light" />
          <p className="truncate text-[11.5px] font-semibold">{first}</p>
        </div>
        <p className="truncate text-[10.5px] text-cream/80">{live.treatmentLabel ?? "Appointment"}</p>
        <p className="text-[10px] font-semibold text-champagne-light">Just booked ✦</p>
      </div>
    );
  }

  if (!appt) {
    return <div className={cn("min-h-[58px] rounded-xl2 border border-dashed border-line/70", today && "bg-champagne/[0.04]")} />;
  }

  if (appt.kind === "open") {
    return (
      <div className="min-h-[58px] rounded-xl2 border-2 border-dashed border-champagne/70 bg-ivory px-2 py-1.5">
        <p className="text-[11px] font-semibold text-champagne-dark">Open slot</p>
        <p className="mt-0.5 flex items-center gap-1 text-[10px] text-muted">
          <span className="h-1.5 w-1.5 animate-pulse-dot rounded-full bg-sage" /> Aria offering…
        </p>
      </div>
    );
  }

  const aria = appt.kind === "aria";
  const prov = appt.provider ? PROVIDERS[appt.provider] : null;

  return (
    <div
      className={cn(
        "min-h-[58px] rounded-xl2 border px-2 py-1.5",
        aria ? "border-champagne/40 bg-champagne/15" : "border-line bg-cream/70",
        today && "ring-1 ring-plum/10"
      )}
    >
      <div className="flex items-center gap-1">
        {prov && <img src={prov.avatar} alt={appt.provider} className="h-4 w-4 shrink-0 rounded-full" />}
        <p className="truncate text-[11.5px] font-semibold text-ink">{appt.patient}</p>
        {aria && <Sparkles className="ml-auto h-3 w-3 shrink-0 text-champagne-dark" />}
      </div>
      <p className="mt-0.5 truncate text-[10.5px] text-muted">{appt.treatment}</p>
      {appt.value ? (
        <p className={cn("mt-0.5 text-[10px] font-semibold", aria ? "text-champagne-dark" : "text-plum")}>
          {formatCurrency(appt.value)}
        </p>
      ) : null}
    </div>
  );
}

function Legend({ swatch, label }: { swatch: string; label: string }) {
  return (
    <span className="flex items-center gap-1.5">
      <span className={cn("h-3 w-3 rounded", swatch)} />
      {label}
    </span>
  );
}
