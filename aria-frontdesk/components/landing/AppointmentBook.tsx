"use client";

import { useEffect, useState } from "react";
import { cx } from "../ui";

/**
 * The hero: one page of an appointment book, played once.
 * A visit is struck out, Aria pencils in the next person, and it turns to ink.
 */
const ROWS: { time: string; name: string; what: string; event?: "swap" | "night" | "gap" }[] = [
  { time: "10:00", name: "Hannah Walsh", what: "Consultation" },
  { time: "11:00", name: "Jordan Miles", what: "HydraFacial" },
  { time: "12:30", name: "", what: "", event: "gap" },
  { time: "2:00", name: "Camila Santos", what: "Microneedling, $450", event: "swap" },
  { time: "3:30", name: "Priya Nguyen", what: "Chemical peel" },
  { time: "5:00", name: "", what: "", event: "night" },
];

const BEATS = [900, 1500, 1300, 1600, 1500, 1500];

export function AppointmentBook() {
  const [beat, setBeat] = useState(0);
  useEffect(() => {
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) {
      setBeat(BEATS.length);
      return;
    }
    if (beat >= BEATS.length) return;
    const t = setTimeout(() => setBeat((b) => b + 1), BEATS[beat]);
    return () => clearTimeout(t);
  }, [beat]);

  const caption = [
    "Thursday, as your desk left it",
    "8:52 AM. Camila cancels by text",
    "8:52 AM. Aria offers the 2:00 to Grace, first on the waitlist",
    "8:55 AM. Grace says yes",
    "1:10 PM. A missed call, answered by text. Sam takes 12:30",
    "11:34 PM. Ava books your last slot from her sofa",
    "Full day. Nobody picked up a phone",
  ][beat];

  return (
    <div className="overflow-hidden rounded-2xl border border-line bg-white shadow-[0_30px_70px_-30px_rgba(45,27,40,.45)]">
      <div className="flex items-center justify-between border-b-2 border-plum px-5 py-3">
        <p className="font-display text-xl">Thursday</p>
        <p className="text-sm tabular-nums text-pencil">{4 + (beat >= 4 ? 1 : 0) + (beat >= 5 ? 1 : 0) - (beat >= 1 && beat < 3 ? 1 : 0)} of 6 booked</p>
      </div>
      <ul className="ruled" style={{ "--rule": "58px" } as React.CSSProperties}>
        {ROWS.map((r) => (
          <li key={r.time} className="flex h-[58px] items-center gap-4 px-5">
            <span className="w-12 text-sm tabular-nums text-pencil">{r.time}</span>
            <div className="relative min-w-0 flex-1">
              {!r.event && <Entry name={r.name} what={r.what} />}
              {r.event === "swap" && (beat < 2 ? (
                <div className="relative inline-block max-w-full">
                  <Entry name={r.name} what={r.what} dim={beat >= 1} />
                  {beat >= 1 && <span className="absolute left-0 top-1/2 h-0.5 w-full origin-left animate-strike bg-lost" />}
                </div>
              ) : beat < 3 ? <Pencilled text="Offering to Grace Moore" /> : <Entry name="Grace Moore" what="Microneedling, $450" fresh />)}
              {r.event === "gap" && (beat >= 4 ? <Entry name="Sam Turner" what="Botox" fresh /> : null)}
              {r.event === "night" && (beat >= 5 ? <Entry name="Ava Stone" what="HydraFacial" fresh /> : null)}
            </div>
          </li>
        ))}
      </ul>
      <p className="border-t border-line bg-plum-deep px-5 py-3 text-sm text-white" role="status">{caption}</p>
    </div>
  );
}

function Entry({ name, what, fresh, dim }: { name: string; what: string; fresh?: boolean; dim?: boolean }) {
  return (
    <p className={cx("truncate", fresh && "animate-rise", dim && "text-pencil")}>
      <span className="font-semibold">{name}</span> <span className="text-pencil">{what}</span>
      {fresh && <span className="ml-2 text-brass-text" aria-label="booked by Aria">✦</span>}
    </p>
  );
}

function Pencilled({ text }: { text: string }) {
  return <p className="inline-flex animate-rise items-center gap-2 rounded-lg border-2 border-dashed border-brass bg-brass-wash px-3 py-1 text-sm font-medium text-brass-text"><span className="h-1.5 w-1.5 animate-dot rounded-full bg-brass-text" />{text}</p>;
}
