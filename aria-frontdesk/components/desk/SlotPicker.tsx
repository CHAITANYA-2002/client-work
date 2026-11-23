"use client";

import { useEffect, useState } from "react";
import { desk } from "@/lib/client";
import { addDays, fmtDate, fmtMin } from "@/lib/core/time";
import { cx, Loading } from "../ui";
import { useDesk } from "./DeskShell";

interface Slot {
  min: number;
  providerId: string;
}

export function SlotPicker({
  serviceId, providerId, startDate, startMin, movingId, busy, action, onPick,
}: {
  serviceId: string;
  providerId?: string;
  startDate: string;
  startMin?: number;
  movingId?: string;
  busy: boolean;
  action: string;
  onPick: (p: { date: string; min: number; providerId: string }) => void;
}) {
  const d = useDesk();
  const [date, setDate] = useState(startDate);
  const [slots, setSlots] = useState<Slot[] | null>(null);
  const [pick, setPick] = useState<Slot | null>(null);

  useEffect(() => {
    let live = true;
    setSlots(null);
    setPick(null);
    desk<Slot[]>("slots", { serviceId, date, providerId, movingId })
      .then((s) => {
        if (!live) return;
        setSlots(s);
        if (startMin !== undefined) setPick(s.find((x) => x.min === startMin) ?? null);
      })
      .catch(() => live && setSlots([]));
    return () => {
      live = false;
    };
  }, [serviceId, providerId, date, startMin, movingId]);

  return (
    <div>
      <div className="flex items-center gap-2">
        <button type="button" className="btn-line px-3" disabled={date <= d.now.date} onClick={() => setDate(addDays(date, -1))} aria-label="Day before">‹</button>
        <input type="date" aria-label="Date" className="field" value={date} min={d.now.date} max={addDays(d.now.date, 60)} onChange={(e) => e.target.value && setDate(e.target.value)} />
        <button type="button" className="btn-line px-3" onClick={() => setDate(addDays(date, 1))} aria-label="Day after">›</button>
      </div>
      <p className="mt-2 text-sm text-pencil">{fmtDate(date, d.cfg.locale, { weekday: "long", day: "numeric", month: "long" })}</p>
      {!slots ? (
        <Loading label="Checking the calendar" />
      ) : slots.length === 0 ? (
        <p className="py-4 text-sm">Nothing free this day. Try another.</p>
      ) : (
        <div className="thin-scroll mt-2 grid max-h-56 grid-cols-3 gap-1.5 overflow-y-auto sm:grid-cols-4">
          {slots.map((s) => (
            <button
              type="button"
              key={s.min}
              aria-pressed={pick?.min === s.min}
              onClick={() => setPick(s)}
              className={cx("rounded-lg border px-2 py-1.5 text-sm font-medium tabular-nums", pick?.min === s.min ? "border-plum bg-plum text-white" : "border-line hover:border-plum-soft")}
            >
              {fmtMin(s.min)}
            </button>
          ))}
        </div>
      )}
      <button type="button" disabled={!pick || busy} onClick={() => pick && onPick({ date, min: pick.min, providerId: pick.providerId })} className="btn-main mt-4 w-full">
        {pick ? `${action}, ${fmtMin(pick.min)} with ${d.prov(pick.providerId)?.short}` : "Choose a time"}
      </button>
    </div>
  );
}
