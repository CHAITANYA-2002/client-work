"use client";

import { CalendarCheck } from "lucide-react";
import { useEffect, useState } from "react";
import { call } from "@/lib/client";
import { clockLabel, fmtDayLabel, fmtWhen } from "@/lib/core/time";
import type { PublicClinic } from "@/lib/server/ops/public";
import { cx, Loading, Panel } from "../ui";
import type { SiteLang } from "./words";

interface Day {
  date: string;
  slots: { min: number; providerId: string }[];
}

const T = {
  en: {
    none: "No free times in the next three weeks. Please call us.", title: "Book a visit", booked: "You're booked", treatment: "Treatment", when: "When",
    checking: "Checking the calendar", name: "Your name", contact: "Mobile number or email", choose: "Choose a time", book: (w: string) => `Book ${w}`,
    with: "with", code: "Your code is", sent: (to: string) => `We've sent it to ${to}.`, see: "See or change it", close: "Close", failed: "That didn't work.",
  },
  dv: {
    none: "अगले तीन हफ़्ते में कोई समय खाली नहीं है। कृपया फ़ोन कीजिए।", title: "समय बुक करें", booked: "आपका समय पक्का हो गया", treatment: "इलाज", when: "कब",
    checking: "खाली समय देख रहे हैं", name: "आपका नाम", contact: "मोबाइल नंबर", choose: "समय चुनिए", book: (w: string) => `बुक करें: ${w}`,
    with: "डॉक्टर:", code: "आपका कोड है", sent: (to: string) => `यह ${to} पर भेज दिया है।`, see: "देखें या बदलें", close: "बंद करें", failed: "नहीं हो पाया।",
  },
};

export function DaySlots({ days, today, locale, value, onPick, lang = "en" }: { days: Day[]; today: string; locale: string; value: { date: string; min: number } | null; onPick: (v: { date: string; min: number; providerId: string }) => void; lang?: SiteLang }) {
  const [date, setDate] = useState(days[0]?.date ?? "");
  const day = days.find((x) => x.date === date) ?? days[0];
  if (!day) return <p className="rounded-lg bg-mist px-4 py-6 text-center text-sm">{T[lang].none}</p>;
  return (
    <div>
      <div className="thin-scroll flex gap-2 overflow-x-auto pb-2">
        {days.map((x) => (
          <button key={x.date} type="button" aria-pressed={x.date === day.date} onClick={() => setDate(x.date)} className={cx("whitespace-nowrap rounded-lg border px-3 py-2 text-sm font-medium", x.date === day.date ? "border-brand bg-brand text-white" : "border-line hover:border-brand")}>
            {fmtDayLabel(x.date, today, locale, lang)}
          </button>
        ))}
      </div>
      <div className="mt-2 grid grid-cols-3 gap-2 sm:grid-cols-4">
        {day.slots.map((s) => {
          const on = value?.date === day.date && value.min === s.min;
          return (
            <button key={s.min} type="button" aria-pressed={on} onClick={() => onPick({ date: day.date, min: s.min, providerId: s.providerId })} className={cx("rounded-lg border py-2.5 text-sm font-medium tabular-nums", on ? "border-brand bg-brand text-white" : "border-line hover:border-brand")}>
              {clockLabel(s.min, lang)}
            </button>
          );
        })}
      </div>
    </div>
  );
}

export function BookOnline({ c, startService, via, lang = "en", onClose }: { c: PublicClinic; startService: string; via?: string; lang?: SiteLang; onClose: () => void }) {
  const t = T[lang];
  const [serviceId, setServiceId] = useState(c.services.some((s) => s.id === startService) ? startService : c.services[0]?.id ?? "");
  const [days, setDays] = useState<Day[] | null>(null);
  const [pick, setPick] = useState<{ date: string; min: number; providerId: string } | null>(null);
  const [name, setName] = useState("");
  const [contact, setContact] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<{ code: string; token: string } | null>(null);
  const [reload, setReload] = useState(0);
  const service = c.services.find((s) => s.id === serviceId);
  const label = (s: PublicClinic["services"][number]) => (lang === "dv" && s.dv ? `${s.dv.name}, ${s.priceDv}` : `${s.name}, ${s.priceLabel}`);
  const when = (p: { date: string; min: number }) => fmtWhen(p.date, p.min, c.now.date, c.locale, lang);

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
      setDone(await call(`/api/pub/${c.slug}/book`, { serviceId, ...pick, name, contact, via }));
    } catch (err) {
      setError(err instanceof Error ? err.message : t.failed);
      setReload((r) => r + 1);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Panel title={done ? t.booked : t.title} onClose={onClose}>
      {done && pick && service ? (
        <div>
          <p className="flex items-center gap-2 font-semibold text-kept"><CalendarCheck className="h-5 w-5" /> {lang === "dv" && service.dv ? service.dv.name : service.name}</p>
          <p className="mt-2 text-lg first-letter:uppercase">{when(pick)}, {t.with} {c.providers.find((p) => p.id === pick.providerId)?.name}</p>
          <p className="mt-2">{t.code} <span className="font-semibold tabular-nums">{done.code}</span>. {t.sent(contact)}</p>
          <div className="mt-5 flex gap-2">
            <a className="btn-brand" href={`/m/${done.token}`}>{t.see}</a>
            <button className="btn-line" onClick={onClose}>{t.close}</button>
          </div>
        </div>
      ) : (
        <form className="space-y-5" onSubmit={submit}>
          <label className="block">
            <span className="label">{t.treatment}</span>
            <select className="field" value={serviceId} onChange={(e) => setServiceId(e.target.value)}>
              {c.services.map((s) => <option key={s.id} value={s.id}>{label(s)}</option>)}
            </select>
          </label>
          <div>
            <span className="label">{t.when}</span>
            {!days ? <Loading label={t.checking} /> : <DaySlots key={serviceId + reload} days={days} today={c.now.date} locale={c.locale} value={pick} onPick={setPick} lang={lang} />}
          </div>
          <label className="block"><span className="label">{t.name}</span><input required minLength={2} autoComplete="name" className="field text-base" value={name} onChange={(e) => setName(e.target.value)} /></label>
          <label className="block"><span className="label">{t.contact}</span><input required inputMode={lang === "dv" ? "tel" : undefined} autoComplete="tel" className="field text-base" value={contact} onChange={(e) => setContact(e.target.value)} /></label>
          {error && <p role="alert" className="rounded-lg bg-lost-wash px-3 py-2 text-sm text-lost">{error}</p>}
          <button className="btn-brand min-h-[48px] w-full text-base" disabled={busy || !pick}>{pick ? t.book(when(pick)) : t.choose}</button>
          <p className="text-xs text-pencil">{c.policy}</p>
        </form>
      )}
    </Panel>
  );
}
