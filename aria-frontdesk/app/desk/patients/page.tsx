"use client";

import Link from "next/link";
import { useState } from "react";
import { useDesk } from "@/components/desk/DeskShell";
import { NewBooking } from "@/components/desk/NewBooking";
import type { DeskAppt, DeskPatient } from "@/components/desk/types";
import { CHANNEL, cx, Empty, Loading, LoadError, Panel, StatusTag, Switch, useAct } from "@/components/ui";
import { ago, desk, usePoll } from "@/lib/client";
import { fmtDate, fmtMin } from "@/lib/core/time";

const TABS = [["all", "Everyone"], ["active", "Patients"], ["lead", "New enquiries"], ["dormant", "Went quiet"]] as const;
type Tab = (typeof TABS)[number][0];

export default function PatientsPage() {
  const d = useDesk();
  const [tab, setTab] = useState<Tab>("all");
  const [search, setSearch] = useState("");
  const [open, setOpen] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const [importing, setImporting] = useState(false);
  const { data, error, refresh } = usePoll<{ rows: DeskPatient[]; counts: { status: string; n: number }[] }>(() => desk("patients", { search, status: tab }), 8000, [search, tab]);
  const edit = d.session.role !== "provider";
  const count = (k: Tab) => (k === "all" ? data?.counts.reduce((s, c) => s + c.n, 0) : data?.counts.find((c) => c.status === k)?.n) ?? 0;

  return (
    <div className="mx-auto max-w-6xl">
      <div className="flex flex-wrap items-center gap-2">
        <h1 className="mr-auto font-display text-3xl font-medium">Patients</h1>
        {d.session.role === "owner" && <a className="btn-line" href="/api/export?kind=patients">Download list</a>}
        {edit && <button className="btn-line" onClick={() => setImporting(true)}>Import old enquiries</button>}
        {edit && <button className="btn-main" onClick={() => setAdding(true)}>Add patient</button>}
      </div>
      <div className="mt-4 flex flex-wrap items-center gap-2">
        {TABS.map(([k, l]) => (
          <button key={k} aria-pressed={tab === k} onClick={() => setTab(k)} className={cx("rounded-lg px-3 py-1.5 text-sm font-semibold", tab === k ? "bg-plum text-white" : "bg-white text-pencil ring-1 ring-line")}>
            {l} {data ? count(k) : ""}
          </button>
        ))}
        <input className="field ml-auto max-w-xs" placeholder="Search name, phone or email" aria-label="Search patients" value={search} onChange={(e) => setSearch(e.target.value)} />
      </div>
      <div className="sheet mt-4 overflow-x-auto">
        {!data ? (
          error ? <LoadError error={error} retry={refresh} /> : <Loading />
        ) : data.rows.length === 0 ? (
          <Empty title="Nobody matches">Clear the search, or add this person as a new patient.</Empty>
        ) : (
          <table className="w-full min-w-[640px] text-left text-sm">
            <thead className="border-b border-line text-pencil">
              <tr>{["Name", "Phone", "Asked about", "Visits", "Spent", "Next visit"].map((h) => <th key={h} className="px-4 py-2.5 font-medium">{h}</th>)}</tr>
            </thead>
            <tbody className="divide-y divide-line">
              {data.rows.map((p) => (
                <tr key={p.id} className="cursor-pointer hover:bg-mist" onClick={() => setOpen(p.id)}>
                  <td className="px-4 py-2.5">
                    <button className="font-semibold hover:underline" onClick={(e) => { e.stopPropagation(); setOpen(p.id); }}>{p.name}</button>
                    {p.opted_out && <span className="tag ml-2 bg-mist text-pencil">No messages</span>}
                  </td>
                  <td className="whitespace-nowrap px-4 py-2.5 tabular-nums">{p.phone}</td>
                  <td className="px-4 py-2.5 text-pencil">{p.interest ? d.svc(p.interest)?.name : ""}</td>
                  <td className="px-4 py-2.5 tabular-nums">{p.visits}</td>
                  <td className="px-4 py-2.5 tabular-nums">{p.spent ? d.money(p.spent) : ""}</td>
                  <td className="whitespace-nowrap px-4 py-2.5">{p.next_day ? fmtDate(p.next_day, d.cfg.locale) : ""}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
      {open && <PatientPanel id={open} onClose={() => setOpen(null)} onChanged={refresh} />}
      {adding && (
        <Panel title="Add patient" onClose={() => setAdding(false)}>
          <PatientForm onSaved={() => { setAdding(false); void refresh(); }} />
        </Panel>
      )}
      {importing && <ImportPanel onClose={() => setImporting(false)} onDone={refresh} />}
    </div>
  );
}

function PatientForm({ p, onSaved }: { p?: DeskPatient; onSaved: () => void }) {
  const { run, busy } = useAct();
  const [f, setF] = useState({ name: p?.name ?? "", phone: p?.phone ?? "", email: p?.email ?? "", notes: p?.notes ?? "", opted_out: p?.opted_out ?? false });
  return (
    <form className="space-y-4" onSubmit={async (e) => { e.preventDefault(); if (await run(() => desk("savePatient", { id: p?.id, ...f }), "Saved")) onSaved(); }}>
      <label className="block"><span className="label">Name</span><input className="field" required value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></label>
      <label className="block"><span className="label">Phone</span><input className="field" inputMode="tel" value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value })} /></label>
      <label className="block"><span className="label">Email</span><input className="field" type="email" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} /></label>
      <label className="block"><span className="label">Notes for the team</span><textarea className="field" rows={3} value={f.notes} onChange={(e) => setF({ ...f, notes: e.target.value })} /></label>
      <div className="flex items-center justify-between">
        <span className="text-sm">Receives messages</span>
        <Switch label="Receives messages" on={!f.opted_out} onChange={(v) => setF({ ...f, opted_out: !v })} />
      </div>
      <button className="btn-main w-full" disabled={busy}>Save</button>
    </form>
  );
}

function PatientPanel({ id, onClose, onChanged }: { id: string; onClose: () => void; onChanged: () => void }) {
  const d = useDesk();
  const { data, error, refresh } = usePoll<{ patient: DeskPatient; appts: DeskAppt[]; convs: { id: string; channel: string; status: string; last_at: number }[] }>(() => desk("patient", { id }), 10000, [id]);
  const [editing, setEditing] = useState(false);
  const [booking, setBooking] = useState(false);
  const [wait, setWait] = useState("");
  const { run, busy } = useAct();
  const edit = d.session.role !== "provider";
  if (booking && data) return <NewBooking start={{ date: d.now.date, patient: data.patient }} onClose={() => setBooking(false)} onDone={() => { void refresh(); onChanged(); }} />;
  return (
    <Panel title={data?.patient.name ?? "Patient"} onClose={onClose}>
      {!data ? (error ? <LoadError error={error} retry={refresh} /> : <Loading />) : editing ? (
        <PatientForm p={data.patient} onSaved={() => { setEditing(false); void refresh(); onChanged(); }} />
      ) : (
        <>
          <p className="text-pencil">{data.patient.phone}{data.patient.email && `, ${data.patient.email}`}</p>
          {data.patient.notes && <p className="mt-2 rounded-lg bg-brass-wash px-3 py-2 text-sm text-brass-text">{data.patient.notes}</p>}
          {edit && (
            <>
              <div className="mt-4 flex gap-2">
                <button className="btn-main" onClick={() => setBooking(true)}>Book</button>
                <button className="btn-line" onClick={() => setEditing(true)}>Edit</button>
              </div>
              <div className="mt-3 flex gap-2">
                <select aria-label="Waitlist treatment" className="field" value={wait} onChange={(e) => setWait(e.target.value)}>
                  <option value="">Add to waitlist for…</option>
                  {d.services.filter((s) => s.active).map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
                </select>
                <button className="btn-line" disabled={!wait || busy} onClick={async () => { if (await run(() => desk("waitAdd", { patientId: id, serviceId: wait }), "Added to the waitlist")) setWait(""); }}>Add</button>
              </div>
            </>
          )}
          <h3 className="mt-6 font-semibold">Visits</h3>
          {data.appts.length === 0 ? <p className="mt-1 text-sm text-pencil">No visits yet.</p> : (
            <ul className="mt-2 divide-y divide-line border-y border-line">
              {data.appts.map((a) => (
                <li key={a.id} className="flex items-center justify-between gap-3 py-2 text-sm">
                  <span><span className="font-medium">{d.svc(a.service_id)?.name}</span><span className="block text-pencil">{fmtDate(a.day, d.cfg.locale)}, {fmtMin(a.start_min)}{a.rating ? `, rated ${a.rating}/5` : ""}</span></span>
                  <StatusTag status={a.status} />
                </li>
              ))}
            </ul>
          )}
          {edit && data.convs.length > 0 && (
            <>
              <h3 className="mt-6 font-semibold">Conversations</h3>
              <ul className="mt-2 space-y-1 text-sm">
                {data.convs.map((c) => <li key={c.id}><Link className="text-plum underline" href={`/desk/inbox?c=${c.id}`}>{CHANNEL[c.channel]}</Link> <span className="text-pencil">{ago(c.last_at, d.nowMs)}</span></li>)}
              </ul>
            </>
          )}
        </>
      )}
    </Panel>
  );
}

function ImportPanel({ onClose, onDone }: { onClose: () => void; onDone: () => void }) {
  const { run, busy } = useAct();
  const [text, setText] = useState("");
  const [result, setResult] = useState<{ added: number; skipped: number } | null>(null);
  return (
    <Panel title="Import old enquiries" onClose={onClose}>
      <p className="text-sm text-pencil">Paste one person per line: name, phone, what they asked about. Duplicates and lines without a phone number are skipped. Win-back can then reach out to them.</p>
      <textarea className="field mt-3 font-mono text-xs" rows={10} aria-label="Enquiries" placeholder={"Asha Rao, 5550102222, facial\nTom Hill, 5550103333, laser"} value={text} onChange={(e) => setText(e.target.value)} />
      <label className="btn-line mt-2 cursor-pointer">
        Choose a CSV file
        <input type="file" accept=".csv,.txt" className="sr-only" onChange={async (e) => { const f = e.target.files?.[0]; if (f) setText((await f.text()).slice(0, 190_000)); }} />
      </label>
      <button className="btn-main mt-3 w-full" disabled={busy || !text.trim()} onClick={() => run(async () => { setResult(await desk("importLeads", { text })); onDone(); }, "Import finished")}>Import</button>
      {result && <p className="mt-3 rounded-lg bg-kept-wash px-3 py-2 text-sm text-kept">{result.added} added, {result.skipped} skipped.</p>}
    </Panel>
  );
}
