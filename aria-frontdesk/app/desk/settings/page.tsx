"use client";

import { useState } from "react";
import { useDesk } from "@/components/desk/DeskShell";
import { ServiceEditor } from "@/components/desk/ServiceEditor";
import { TeachAria } from "@/components/desk/TeachAria";
import { cx, Switch, useAct } from "@/components/ui";
import { desk } from "@/lib/client";
import type { Range, WeekHours } from "@/lib/core/types";

const TABS = [["teach", "Teach Aria"], ["clinic", "Clinic"], ["hours", "Hours"], ["services", "Treatments"], ["team", "Team"]] as const;
type Tab = (typeof TABS)[number][0];

export default function SettingsPage() {
  const d = useDesk();
  const owner = d.session.role === "owner";
  const [tab, setTab] = useState<Tab>("teach");
  return (
    <div className="mx-auto max-w-4xl">
      <h1 className="font-display text-3xl font-medium">Settings</h1>
      <div className="thin-scroll mt-4 flex gap-1 overflow-x-auto overflow-y-hidden border-b border-line" role="tablist">
        {TABS.filter(([k]) => owner || k === "teach").map(([k, l]) => (
          <button key={k} role="tab" aria-selected={tab === k} onClick={() => setTab(k)} className={cx("-mb-px whitespace-nowrap border-b-2 px-4 py-2 text-sm font-semibold", tab === k ? "border-plum text-plum" : "border-transparent text-pencil hover:text-ink")}>{l}</button>
        ))}
      </div>
      <div className="mt-5">
        {tab === "teach" && <TeachAria />}
        {tab === "clinic" && <ClinicForm key={d.slug} />}
        {tab === "hours" && <HoursForm />}
        {tab === "services" && <ServiceEditor />}
        {tab === "team" && <Team />}
      </div>
    </div>
  );
}

const FIELDS = ["clinicName", "shortName", "tagline", "phone", "address", "city", "brand", "agentName", "cancellationPolicy", "paymentInfo", "offer", "offerPct", "parking", "hinglish", "aiEnabled", "baselineNoShow", "hours", "closedDates"] as const;

function useClinic() {
  const d = useDesk();
  const { run, busy } = useAct();
  const base = Object.fromEntries(FIELDS.map((k) => [k, d.cfg[k]])) as Pick<typeof d.cfg, (typeof FIELDS)[number]>;
  const save = async (patch: Partial<typeof base>) => run(async () => { await desk("saveClinic", { ...base, ...patch }); await d.refreshBoot(); }, "Saved. Aria uses this from the next message.");
  return { d, base, save, busy };
}

function ClinicForm() {
  const { base, save, busy } = useClinic();
  const [f, setF] = useState(base);
  const text = (k: "clinicName" | "shortName" | "tagline" | "phone" | "address" | "city" | "agentName", l: string) => (
    <label className="block"><span className="label">{l}</span><input className="field" value={f[k]} onChange={(e) => setF({ ...f, [k]: e.target.value })} /></label>
  );
  const area = (k: "cancellationPolicy" | "paymentInfo" | "offer" | "parking", l: string) => (
    <label className="block"><span className="label">{l}</span><textarea rows={2} className="field" value={f[k]} onChange={(e) => setF({ ...f, [k]: e.target.value })} /></label>
  );
  return (
    <form className="sheet space-y-5 p-5" onSubmit={(e) => { e.preventDefault(); const { hours: _h, closedDates: _c, ...rest } = f; void save(rest); }}>
      <div className="flex items-center justify-between gap-4 rounded-lg bg-mist px-4 py-3">
        <div><p className="font-semibold">Aria answers patients</p><p className="text-sm text-pencil">Off means every message waits in the inbox for a person.</p></div>
        <Switch label="Aria answers patients" on={f.aiEnabled} onChange={(v) => { setF({ ...f, aiEnabled: v }); void save({ aiEnabled: v }); }} />
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        {text("clinicName", "Clinic name")}
        {text("shortName", "Short name, used in messages")}
        {text("tagline", "What you do")}
        {text("phone", "Phone")}
        {text("address", "Address")}
        {text("city", "City")}
        {text("agentName", "Assistant's name")}
        <label className="block"><span className="label">Brand colour</span><span className="flex gap-2"><input type="color" aria-label="Pick brand colour" className="h-10 w-14 rounded-lg border border-line" value={f.brand} onChange={(e) => setF({ ...f, brand: e.target.value })} /><input className="field" value={f.brand} onChange={(e) => setF({ ...f, brand: e.target.value })} /></span></label>
      </div>
      {area("cancellationPolicy", "Cancellation policy")}
      {area("paymentInfo", "Payment")}
      {area("offer", "Offer Aria can mention")}
      {area("parking", "Parking")}
      <div className="grid gap-4 sm:grid-cols-2">
        <label className="block"><span className="label">Win-back discount, %</span><input type="number" min={0} max={50} className="field" value={f.offerPct} onChange={(e) => setF({ ...f, offerPct: Number(e.target.value) })} /></label>
        <label className="block"><span className="label">Your no-show rate before Aria, %</span><input type="number" min={0} max={60} className="field" value={f.baselineNoShow} onChange={(e) => setF({ ...f, baselineNoShow: Number(e.target.value) })} /></label>
      </div>
      <div className="flex items-center justify-between"><span className="text-sm font-medium">Reply in Hindi / Hinglish when the patient does</span><Switch label="Hinglish replies" on={f.hinglish} onChange={(v) => setF({ ...f, hinglish: v })} /></div>
      <button className="btn-main" disabled={busy}>Save clinic</button>
    </form>
  );
}

const DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const toTime = (m: number) => `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
const toMin = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5));

function HoursForm() {
  const { base, save, busy } = useClinic();
  const [hours, setHours] = useState<WeekHours>(base.hours);
  const [closed, setClosed] = useState<string[]>(base.closedDates);
  const set = (day: number, ranges: Range[]) => setHours({ ...hours, [day]: ranges });
  const bad = DAYS.some((_, i) => (hours[i] ?? []).some(([s, e], n, all) => e <= s || (n > 0 && s < all[n - 1][1])));
  return (
    <form className="sheet p-5" onSubmit={(e) => { e.preventDefault(); void save({ hours, closedDates: closed }); }}>
      <p className="mb-3 text-sm text-pencil">Aria never books outside these hours. Add a second shift for a lunch break.</p>
      <ul className="divide-y divide-line">
        {[1, 2, 3, 4, 5, 6, 0].map((day) => (
          <li key={day} className="flex flex-wrap items-center gap-3 py-2.5">
            <span className="w-28 text-sm font-medium">{DAYS[day]}</span>
            {(hours[day] ?? []).length === 0 && <span className="text-sm text-pencil">Closed</span>}
            {(hours[day] ?? []).map(([s, e], i) => (
              <span key={i} className="flex items-center gap-1.5 text-sm">
                <input type="time" step={900} className="field w-28 py-1" aria-label={`${DAYS[day]} opens`} value={toTime(s)} onChange={(ev) => ev.target.value && set(day, hours[day].map((r, n) => (n === i ? [toMin(ev.target.value), r[1]] : r)))} />
                to
                <input type="time" step={900} className="field w-28 py-1" aria-label={`${DAYS[day]} closes`} value={toTime(e)} onChange={(ev) => ev.target.value && set(day, hours[day].map((r, n) => (n === i ? [r[0], toMin(ev.target.value)] : r)))} />
                <button type="button" className="px-1 text-pencil hover:text-lost" aria-label={`Remove ${DAYS[day]} shift`} onClick={() => set(day, hours[day].filter((_, n) => n !== i))}>×</button>
              </span>
            ))}
            {(hours[day] ?? []).length < 2 && (
              <button type="button" className="text-sm text-plum underline" onClick={() => { const last = (hours[day] ?? []).slice(-1)[0]; set(day, [...(hours[day] ?? []), last ? [Math.min(last[1] + 60, 1380), Math.min(last[1] + 240, 1440 - 15)] : [540, 1080]]); }}>
                {(hours[day] ?? []).length === 0 ? "Open this day" : "Add shift"}
              </button>
            )}
          </li>
        ))}
      </ul>
      <div className="mt-4">
        <span className="label">Holidays and closed dates</span>
        <div className="flex flex-wrap items-center gap-2">
          {closed.map((c) => <span key={c} className="tag bg-mist">{c}<button type="button" aria-label={`Remove ${c}`} onClick={() => setClosed(closed.filter((x) => x !== c))}>×</button></span>)}
          <input type="date" aria-label="Add a closed date" className="field w-40 py-1" onChange={(e) => { const v = e.target.value; if (v && !closed.includes(v)) setClosed([...closed, v].sort()); e.target.value = ""; }} />
        </div>
      </div>
      {bad && <p className="mt-3 text-sm text-lost">Check the times: each shift must end after it starts, and shifts can&apos;t overlap.</p>}
      <button className="btn-main mt-5" disabled={busy || bad}>Save hours</button>
    </form>
  );
}

function Team() {
  const d = useDesk();
  const { run, busy } = useAct();
  const [list, setList] = useState(d.providers);
  return (
    <div className="space-y-3">
      {list.map((p, i) => (
        <form key={p.id} className="sheet flex flex-wrap items-end gap-3 p-4" onSubmit={(e) => { e.preventDefault(); void run(async () => { await desk("saveProvider", { id: p.id, name: p.name, short: p.short, title: p.title }); await d.refreshBoot(); }, `${p.short} saved`); }}>
          <span className="mb-2 h-6 w-6 rounded-full" style={{ background: p.color }} />
          {(["name", "short", "title"] as const).map((k) => (
            <label key={k} className="min-w-[150px] flex-1"><span className="label">{{ name: "Full name", short: "Name in messages", title: "Title" }[k]}</span><input className="field" value={p[k]} onChange={(e) => setList(list.map((x, n) => (n === i ? { ...x, [k]: e.target.value } : x)))} /></label>
          ))}
          <button className="btn-line" disabled={busy}>Save</button>
        </form>
      ))}
    </div>
  );
}
