"use client";

import { useEffect, useState } from "react";
import { desk } from "@/lib/client";
import { fmtDate, fmtMin, fmtWhen } from "@/lib/core/time";
import type { ApptStatus } from "@/lib/core/types";
import { CHANNEL, Panel, SOURCE, StatusTag, useAct } from "../ui";
import { useDesk } from "./DeskShell";
import { BillPanel } from "./BillPanel";
import { RecordPanel } from "./RecordPanel";
import { SlotPicker } from "./SlotPicker";
import type { DeskAppt, Invoice } from "./types";

const NEXT: Partial<Record<ApptStatus, [ApptStatus, string][]>> = {
  booked: [["confirmed", "Mark confirmed"], ["arrived", "Patient is here"]],
  confirmed: [["arrived", "Patient is here"]],
  arrived: [["completed", "Visit done"]],
};

export function ApptPanel({ appt, onClose, onChanged }: { appt: DeskAppt; onClose: () => void; onChanged: () => void }) {
  const d = useDesk();
  const { run, busy } = useAct();
  const [moving, setMoving] = useState(false);
  const [sure, setSure] = useState(false);
  const [side, setSide] = useState<"note" | "bill" | null>(null);
  const service = d.svc(appt.service_id);
  const started = appt.day < d.now.date || (appt.day === d.now.date && appt.start_min <= d.now.min);
  const live = appt.status === "booked" || appt.status === "confirmed";
  const canEdit = d.session.role !== "provider" || d.session.providerId === appt.provider_id;

  const set = async (status: ApptStatus, done: string) => {
    const ok = await run(() => desk("apptStatus", { id: appt.id, status }), done);
    if (ok) {
      onChanged();
      onClose();
    }
  };

  const rows: [string, string][] = [
    ["When", `${fmtDate(appt.day, d.cfg.locale)}, ${fmtMin(appt.start_min)} to ${fmtMin(appt.end_min)}`],
    ["With", d.prov(appt.provider_id)?.name ?? ""],
    ["Price", d.money(appt.price)],
    ["Phone", appt.patient_phone || "Not given"],
    ["Code", appt.code],
    ["Came from", `${SOURCE[appt.source] ?? appt.source}${appt.channel !== "desk" ? `, ${CHANNEL[appt.channel] ?? appt.channel}` : ""}${appt.after_hours ? ", after hours" : ""}`],
  ];

  const seen = appt.status === "arrived" || appt.status === "completed";
  if (side === "note") return <RecordPanel appt={appt} onClose={() => setSide(null)} onChanged={onChanged} />;
  if (side === "bill") return <VisitBill appt={appt} onClose={() => setSide(null)} onChanged={onChanged} />;

  return (
    <Panel title={appt.patient_name} onClose={onClose}>
      <div className="flex items-center justify-between gap-3">
        <p className="text-lg font-semibold">{service?.name}</p>
        <StatusTag status={appt.status} />
      </div>
      {appt.note && <p className="mt-2 rounded-lg bg-brass-wash px-3 py-2 text-sm text-brass-text">{appt.note}</p>}
      <dl className="mt-4 divide-y divide-line border-y border-line text-sm">
        {rows.map(([k, v]) => (
          <div key={k} className="flex justify-between gap-6 py-2.5">
            <dt className="text-pencil">{k}</dt>
            <dd className="text-right font-medium">{v}</dd>
          </div>
        ))}
      </dl>

      {canEdit && !moving && (
        <div className="mt-5 flex flex-wrap gap-2">
          {(NEXT[appt.status] ?? []).filter(([s]) => s === "confirmed" || (s === "arrived" ? appt.day === d.now.date : appt.day <= d.now.date)).map(([s, label]) => (
            <button key={s} disabled={busy} onClick={() => set(s, `${appt.patient_name}: ${label.toLowerCase()}`)} className="btn-main">{label}</button>
          ))}
          {live && d.session.role !== "provider" && <button className="btn-line" onClick={() => setMoving(true)}>Move</button>}
          {live && started && <button disabled={busy} onClick={() => set("no_show", "Marked as a no-show")} className="btn-danger">Didn&apos;t come</button>}
          {live && !sure && <button className="btn-danger" onClick={() => setSure(true)}>Cancel booking</button>}
        </div>
      )}
      {seen && !moving && (
        <div className="mt-3 flex flex-wrap gap-2">
          <button className="btn-line" onClick={() => setSide("note")}>Visit note and prescription</button>
          {d.session.role !== "provider" && appt.price > 0 && <button className="btn-line" onClick={() => setSide("bill")}>{appt.invoice_id ? "Bill and payment" : "Make bill"}</button>}
        </div>
      )}
      {sure && live && (
        <div className="mt-4 rounded-lg border border-lost/30 bg-lost-wash p-4">
          <p className="text-sm font-medium">
            Cancel {appt.patient_name}&apos;s booking {fmtWhen(appt.day, appt.start_min, d.now.date, d.cfg.locale)}?
          </p>
          {d.cfg.automations.fill && !started && <p className="mt-1 text-sm text-pencil">Aria will offer the slot to the waitlist straight away.</p>}
          <div className="mt-3 flex gap-2">
            <button disabled={busy} onClick={() => set("cancelled", "Booking cancelled")} className="btn bg-lost text-white">Cancel booking</button>
            <button onClick={() => setSure(false)} className="btn-line">Keep it</button>
          </div>
        </div>
      )}
      {moving && service && (
        <div className="mt-5">
          <h3 className="mb-2 font-semibold">Move to</h3>
          <SlotPicker
            serviceId={service.id}
            movingId={appt.id}
            startDate={appt.day < d.now.date ? d.now.date : appt.day}
            busy={busy}
            action="Move booking"
            onPick={async (p) => {
              const ok = await run(() => desk("moveAppt", { id: appt.id, ...p }), `Moved to ${fmtWhen(p.date, p.min, d.now.date, d.cfg.locale)}. Confirmation sent.`);
              if (ok) {
                onChanged();
                onClose();
              }
            }}
          />
          <button onClick={() => setMoving(false)} className="btn-quiet mt-2">Don&apos;t move</button>
        </div>
      )}
      <p className={appt.token ? "mt-6 text-xs text-pencil" : "hidden"}>
        Patient&apos;s own link: <a className="underline" href={`/m/${appt.token}`} target="_blank" rel="noreferrer">view, move or cancel</a>
      </p>
    </Panel>
  );
}

/** Opens the visit's existing bill, or a new one. */
function VisitBill({ appt, onClose, onChanged }: { appt: DeskAppt; onClose: () => void; onChanged: () => void }) {
  const [inv, setInv] = useState<Invoice | null | undefined>(appt.invoice_id ? undefined : null);
  useEffect(() => {
    if (!appt.invoice_id) return;
    desk<Invoice>("bill", { id: appt.invoice_id }).then(setInv).catch(() => setInv(null));
  }, [appt.invoice_id]);
  if (inv === undefined) return null;
  return <BillPanel patient={{ id: appt.patient_id, name: appt.patient_name }} apptId={appt.id} serviceId={appt.service_id} price={appt.price} token={appt.token} invoice={inv ?? undefined} onClose={onClose} onChanged={onChanged} />;
}
