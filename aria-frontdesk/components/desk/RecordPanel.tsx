"use client";

import { Plus, Trash2 } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { desk } from "@/lib/client";
import { fmtDate } from "@/lib/core/time";
import { cx, Loading, LoadError, Panel, useAct } from "../ui";
import { useDesk } from "./DeskShell";
import type { RecordData } from "./types";

const EMPTY: RecordData = { complaint: "", findings: "", diagnosis: "", advice: "", meds: [], tests: "", followUpDays: 0 };
const WHEN = ["Morning", "Night", "Morning and night", "After food", "Three times a day", "When needed"];
const FIELDS = [["name", "Medicine", "Medicine"], ["dose", "Dose", "1 tablet"], ["when", "When to take", "Night"], ["days", "For how long", "10 days"]] as const;

type TextKey = "complaint" | "findings" | "diagnosis" | "advice" | "tests";

interface Loaded {
  record: { data: RecordData } | null;
  history: { day: string; provider_id: string; data: RecordData }[];
  packages: { service_id: string; total: number; used: number }[];
}

/** The doctor's note. The medicines part becomes the patient's prescription. */
export function RecordPanel({ appt, onClose, onChanged }: { appt: { id: string; provider_id: string; patient_name: string; token?: string }; onClose: () => void; onChanged: () => void }) {
  const d = useDesk();
  const { run, busy } = useAct();
  const [got, setGot] = useState<Loaded | null>(null);
  const [f, setF] = useState<RecordData>(EMPTY);
  const [error, setError] = useState<string | null>(null);
  const canWrite = d.session.role === "owner" || d.session.providerId === appt.provider_id;

  const load = useCallback(async () => {
    try {
      const r = await desk<Loaded>("record", { apptId: appt.id });
      setF({ ...EMPTY, ...r.record?.data });
      setGot(r);
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not load.");
    }
  }, [appt.id]);
  useEffect(() => void load(), [load]);

  const text = (k: TextKey, label: string) => (
    <label className="block"><span className="label">{label}</span><textarea rows={2} disabled={!canWrite} className="field" value={f[k]} onChange={(e) => setF({ ...f, [k]: e.target.value })} /></label>
  );
  const med = (i: number, p: Partial<RecordData["meds"][number]>) => setF({ ...f, meds: f.meds.map((m, n) => (n === i ? { ...m, ...p } : m)) });
  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    const ok = await run(() => desk("saveRecord", { apptId: appt.id, data: { ...f, meds: f.meds.filter((m) => m.name.trim()) } }), "Saved. The patient can see the prescription.");
    if (!ok) return;
    onChanged();
    await load();
  };

  if (!got) return <Panel title={appt.patient_name} onClose={onClose} wide>{error ? <LoadError error={error} retry={load} /> : <Loading />}</Panel>;
  return (
    <Panel title={appt.patient_name} onClose={onClose} wide>
      {got.packages.map((p) => <p key={p.service_id} className="mb-3 rounded-lg bg-brass-wash px-3 py-2 text-sm text-brass-text">Prepaid: {d.svc(p.service_id)?.name}, sitting {p.used + 1} of {p.total}</p>)}
      {!canWrite && <p className="mb-3 rounded-lg bg-mist px-3 py-2 text-sm text-pencil">Only the doctor can write this note.</p>}
      <form className="space-y-4" onSubmit={save}>
        {text("complaint", "What they came for")}
        <div className="grid gap-4 sm:grid-cols-2">{d.session.role !== "frontdesk" && text("findings", "What you found (stays private)")}{text("diagnosis", "Diagnosis")}</div>
        <div>
          <span className="label">Medicines</span>
          <ul className="space-y-2">
            {f.meds.map((m, i) => (
              <li key={i} className="flex items-start gap-2 rounded-lg border border-line p-2">
                <div className="grid flex-1 gap-2 sm:grid-cols-[1.6fr_1fr_1.3fr_.9fr]">
                  {FIELDS.map(([k, label, hint]) => <input key={k} aria-label={label} placeholder={hint} list={k === "when" ? "med-when" : undefined} disabled={!canWrite} className="field" value={m[k]} onChange={(e) => med(i, { [k]: e.target.value })} />)}
                </div>
                {canWrite && <button type="button" aria-label="Remove medicine" className="rounded-lg p-2 text-pencil hover:bg-mist" onClick={() => setF({ ...f, meds: f.meds.filter((_, n) => n !== i) })}><Trash2 className="h-4 w-4" /></button>}
              </li>
            ))}
          </ul>
          <datalist id="med-when">{WHEN.map((w) => <option key={w} value={w} />)}</datalist>
          {canWrite && f.meds.length < 15 && <button type="button" className="btn-quiet mt-1 px-2" onClick={() => setF({ ...f, meds: [...f.meds, { name: "", dose: "", when: "", days: "" }] })}><Plus className="h-4 w-4" /> Add medicine</button>}
        </div>
        <div className="grid gap-4 sm:grid-cols-2">{text("advice", "Advice to the patient")}{text("tests", "Tests to get done")}</div>
        <div>
          <span className="label">See again after</span>
          <div className="flex flex-wrap gap-2">
            {[0, 7, 15, 30, 90].map((n) => <button key={n} type="button" disabled={!canWrite} aria-pressed={f.followUpDays === n} onClick={() => setF({ ...f, followUpDays: n })} className={cx(f.followUpDays === n ? "btn-main" : "btn-line", "px-3")}>{n === 0 ? "Not needed" : `${n} days`}</button>)}
          </div>
        </div>
        <div className="flex flex-wrap gap-2 border-t border-line pt-4">
          {canWrite && <button className="btn-main" disabled={busy}>Save note</button>}
          {got.record && appt.token && <a className="btn-line" href={`/m/${appt.token}/print?what=rx`} target="_blank" rel="noreferrer">Print prescription</a>}
        </div>
      </form>
      {got.history.length > 0 && (
        <section className="mt-8">
          <h3 className="font-semibold">Earlier visits</h3>
          <ul className="mt-2 divide-y divide-line border-y border-line text-sm">
            {got.history.map((h) => (
              <li key={h.day + h.provider_id} className="py-2.5">
                <p className="font-medium">{fmtDate(h.day, d.cfg.locale)}, {d.prov(h.provider_id)?.short}</p>
                <p className="text-pencil">{[h.data.diagnosis || h.data.complaint, h.data.meds.map((m) => m.name).join(", ")].filter(Boolean).join(". ")}</p>
              </li>
            ))}
          </ul>
        </section>
      )}
    </Panel>
  );
}
