"use client";

import { useEffect, useState } from "react";
import { brandStyle, call } from "@/lib/client";
import { fmtWhen } from "@/lib/core/time";
import type { ApptStatus } from "@/lib/core/types";
import type { ManageInput, ManageView } from "@/lib/server/manage";
import { StatusTag } from "../ui";
import { DaySlots } from "./BookOnline";
import { VisitExtras } from "./VisitExtras";

export function ManageBooking({ token, start }: { token: string; start: ManageView }) {
  const [v, setV] = useState(start);
  const [mode, setMode] = useState<"view" | "move" | "cancel">("view");
  const [pick, setPick] = useState<{ date: string; min: number; providerId: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<{ text: string; bad?: boolean } | null>(null);
  const { appt, clinic } = v;
  const waiting = appt.day === v.today && !mode.startsWith("m") && !["cancelled", "no_show"].includes(appt.status) && !(appt.status === "completed" && v.bill && v.bill.due === 0);

  // while they sit in the waiting room, the token count keeps itself current
  useEffect(() => {
    if (!waiting) return;
    const t = setInterval(() => {
      if (document.visibilityState !== "visible") return;
      fetch(`/api/manage/${token}`)
        .then((r) => r.json())
        .then((j: { success: boolean; data?: ManageView }) => j.success && j.data && setV(j.data))
        .catch(() => undefined);
    }, v.queue && !v.queue.inRoom ? 8000 : 20000);
    return () => clearInterval(t);
  }, [waiting, token, Boolean(v.queue && !v.queue.inRoom)]); // eslint-disable-line react-hooks/exhaustive-deps

  const act = async (input: ManageInput, done: string) => {
    setBusy(true);
    setNote(null);
    try {
      setV(await call<ManageView>(`/api/manage/${token}`, input));
      setMode("view");
      setPick(null);
      setNote({ text: done });
    } catch (e) {
      setNote({ text: e instanceof Error ? e.message : "That didn't work.", bad: true });
    } finally {
      setBusy(false);
    }
  };

  return (
    <main style={brandStyle(clinic.brand)} className="min-h-screen bg-mist px-4 py-8 sm:py-14">
      <div className="mx-auto max-w-lg overflow-hidden rounded-2xl border border-line bg-white">
        <header className="bg-brand px-6 py-5 text-white">
          <p className="font-display text-xl font-medium">{clinic.name}</p>
          <p className="text-sm text-white/85">{clinic.address}</p>
        </header>
        <div className="px-6 py-6">
          {note && <p role="status" className={`mb-4 rounded-lg px-3 py-2 text-sm ${note.bad ? "bg-lost-wash text-lost" : "bg-kept-wash text-kept"}`}>{note.text}</p>}
          <div className="flex items-start justify-between gap-4">
            <div>
              <p className="text-sm text-pencil">Your visit</p>
              <h1 className="font-display text-2xl font-medium">{appt.service}</h1>
            </div>
            <StatusTag status={appt.status as ApptStatus} />
          </div>
          <p className={`mt-3 text-lg font-semibold first-letter:uppercase ${appt.status === "cancelled" ? "line-through" : ""}`}>{appt.when}</p>
          <p className="text-pencil">{appt.provider ? `With ${appt.provider}. ` : ""}Code {appt.code}</p>

          {mode === "view" && appt.canChange && (
            <div className="mt-6 flex flex-wrap gap-2">
              {appt.status === "booked" && <button disabled={busy} className="btn-brand" onClick={() => act({ action: "confirm" }, "Thank you, you're confirmed.")}>I&apos;ll be there</button>}
              <button className="btn-line" onClick={() => setMode("move")}>Change the time</button>
              <button className="btn-danger" onClick={() => setMode("cancel")}>Cancel visit</button>
            </div>
          )}
          {mode === "view" && !appt.canChange && <a className="btn-brand mt-6" href={`/c/${clinic.slug}`}>Book another visit</a>}

          {mode === "move" && (
            <div className="mt-6">
              <h2 className="mb-2 font-semibold">Choose a new time</h2>
              <DaySlots days={v.days} today={v.today} locale={clinic.locale} value={pick} onPick={setPick} />
              <div className="mt-4 flex gap-2">
                <button disabled={!pick || busy} className="btn-brand" onClick={() => pick && act({ action: "move", ...pick }, "Your visit has been moved.")}>{pick ? `Move to ${fmtWhen(pick.date, pick.min, v.today, clinic.locale)}` : "Choose a time"}</button>
                <button className="btn-line" onClick={() => setMode("view")}>Back</button>
              </div>
            </div>
          )}
          {mode === "cancel" && (
            <div className="mt-6 rounded-lg bg-lost-wash p-4">
              <p className="font-medium">Cancel this visit?</p>
              <p className="mt-1 text-sm text-pencil">{clinic.policy}</p>
              <div className="mt-3 flex flex-wrap gap-2">
                <button disabled={busy} className="btn bg-lost text-white" onClick={() => act({ action: "cancel" }, "Your visit is cancelled.")}>Cancel visit</button>
                <button className="btn-line" onClick={() => setMode("move")}>Move it instead</button>
                <button className="btn-quiet" onClick={() => setMode("view")}>Keep it</button>
              </div>
            </div>
          )}
          <VisitExtras v={v} token={token} />
          <p className="mt-8 border-t border-line pt-4 text-sm text-pencil">Questions? Call {clinic.phone} or <a className="font-semibold text-brand underline" href={`/c/${clinic.slug}?chat=1`}>chat with us</a>.</p>
        </div>
      </div>
    </main>
  );
}
