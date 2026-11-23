"use client";

import { CalendarCheck } from "lucide-react";
import { useEffect, useState } from "react";
import { call } from "@/lib/client";
import { fmtDayLabel, fmtMin, fmtWhen } from "@/lib/core/time";
import type { PublicClinic } from "@/lib/server/ops/public";
import { cx, Loading, Panel } from "../ui";

interface Day {
  date: string;
  slots: { min: number; providerId: string }[];
}

export function DaySlots({ days, today, locale, value, onPick }: { days: Day[]; today: string; locale: string; value: { date: string; min: number } | null; onPick: (v: { date: string; min: number; providerId: string }) => void }) {
  const [date, setDate] = useState(days[0]?.date ?? "");
  const day = days.find((x) => x.date === date) ?? days[0];
  if (!day) return <p className="rounded-lg bg-mist px-4 py-6 text-center text-sm">No free times in the next three weeks. Please call us.</p>;
  return (
    <div>
      <div className="thin-scroll flex gap-2 overflow-x-auto pb-2">
        {days.map((x) => (
          <button key={x.date} type="button" aria-pressed={x.date === day.date} onClick={() => setDate(x.date)} className={cx("whitespace-nowrap rounded-lg border px-3 py-2 text-sm font-medium", x.date === day.date ? "border-brand bg-brand text-white" : "border-line hover:border-brand")}>
            {fmtDayLabel(x.date, today, locale)}
          </button>
        ))}
      </div>
      <div className="mt-2 grid grid-cols-3 gap-2 sm:grid-cols-4">
        {day.slots.map((s) => {
          const on = value?.date === day.date && value.min === s.min;
          return (
            <button key={s.min} type="button" aria-pressed={on} onClick={() => onPick({ date: day.date, min: s.min, providerId: s.providerId })} className={cx("rounded-lg border py-2 text-sm font-medium tabular-nums", on ? "border-brand bg-brand text-white" : "border-line hover:border-brand")}>
              {fmtMin(s.min)}
            </button>
          );
        })}
      </div>
    </div>
  );
}

export function BookOnline({ c, startService, onClose }: { c: PublicClinic; startService: string; onClose: () => void }) {
  const [serviceId, setServiceId] = useState(startService);
  const [days, setDays] = useState<Day[] | null>(null);
  const [pick, setPick] = useState<{ date: string; min: number; providerId: string } | null>(null);
  const [name, setName] = useState("");
  const [contact, setContact] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<{ code: string; token: string } | null>(null);
  const [reload, setReload] = useState(0);
  const service = c.services.find((s) => s.id === serviceId);

  useEffect(() => {
    let live = true;
    setDays(null);
    setPick(null);
    call<Day[]>(`/api/pub/${c.slug}/days`, { serviceId })
      .then((x) => live && setDays(x))
      .catch((e: Error) => live && (setError(e.message), setDays([])));
    return () => {
      live = false;
    };
  }, [c.slug, serviceId, reload]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pick) return;
    setBusy(true);
    setError(null);
    try {
      setDone(await call(`/api/pub/${c.slug}/book`, { serviceId, ...pick, name, contact }));
    } catch (err) {
      setError(err instanceof Error ? err.message : "That didn't work.");
      setReload((r) => r + 1);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Panel title={done ? "You're booked" : "Book a visit"} onClose={onClose}>
      {done && pick && service ? (
        <div>
          <p className="flex items-center gap-2 font-semibold text-kept"><CalendarCheck className="h-5 w-5" /> {service.name}</p>
          <p className="mt-2 text-lg">{fmtWhen(pick.date, pick.min, c.now.date, c.locale)} with {c.providers.find((p) => p.id === pick.providerId)?.name}</p>
          <p className="mt-2">Your code is <span className="font-semibold tabular-nums">{done.code}</span>. We&apos;ve sent it to {contact}.</p>
          <div className="mt-5 flex gap-2">
            <a className="btn-brand" href={`/m/${done.token}`}>See or change it</a>
            <button className="btn-line" onClick={onClose}>Close</button>
          </div>
        </div>
      ) : (
        <form className="space-y-5" onSubmit={submit}>
          <label className="block">
            <span className="label">Treatment</span>
            <select className="field" value={serviceId} onChange={(e) => setServiceId(e.target.value)}>
              {c.services.map((s) => <option key={s.id} value={s.id}>{s.name}, {s.priceLabel}</option>)}
            </select>
          </label>
          <div>
            <span className="label">When</span>
            {!days ? <Loading label="Checking the calendar" /> : <DaySlots key={serviceId + reload} days={days} today={c.now.date} locale={c.locale} value={pick} onPick={setPick} />}
          </div>
          <label className="block"><span className="label">Your name</span><input required minLength={2} autoComplete="name" className="field" value={name} onChange={(e) => setName(e.target.value)} /></label>
          <label className="block"><span className="label">Mobile number or email</span><input required autoComplete="tel" className="field" value={contact} onChange={(e) => setContact(e.target.value)} /></label>
          {error && <p role="alert" className="rounded-lg bg-lost-wash px-3 py-2 text-sm text-lost">{error}</p>}
          <button className="btn-brand w-full" disabled={busy || !pick}>{pick ? `Book ${fmtWhen(pick.date, pick.min, c.now.date, c.locale)}` : "Choose a time"}</button>
          <p className="text-xs text-pencil">{c.policy}</p>
        </form>
      )}
    </Panel>
  );
}
