"use client";

import { useEffect, useState } from "react";
import { desk } from "@/lib/client";
import { fmtWhen } from "@/lib/core/time";
import { Panel, useAct } from "../ui";
import { useDesk } from "./DeskShell";
import { SlotPicker } from "./SlotPicker";
import type { DeskPatient } from "./types";

export interface NewBookingStart {
  date: string;
  min?: number;
  providerId?: string;
  patient?: { id: string; name: string };
}

export function NewBooking({ start, onClose, onDone }: { start: NewBookingStart; onClose: () => void; onDone: () => void }) {
  const d = useDesk();
  const { run, busy } = useAct();
  const options = d.services.filter((s) => s.active && (!start.providerId || s.providerIds.includes(start.providerId)));
  const [serviceId, setServiceId] = useState(options[0]?.id ?? "");
  const [patient, setPatient] = useState<{ id: string; name: string } | null>(start.patient ?? null);
  const [search, setSearch] = useState("");
  const [found, setFound] = useState<DeskPatient[]>([]);
  const [fresh, setFresh] = useState({ name: "", phone: "" });
  const [isNew, setIsNew] = useState(false);

  useEffect(() => {
    if (search.trim().length < 2) {
      setFound([]);
      return;
    }
    const t = setTimeout(() => {
      desk<{ rows: DeskPatient[] }>("patients", { search: search.trim() }).then((r) => setFound(r.rows.slice(0, 6))).catch(() => setFound([]));
    }, 250);
    return () => clearTimeout(t);
  }, [search]);

  return (
    <Panel title="New booking" onClose={onClose}>
      <div className="space-y-5">
        <div>
          <span className="label">Patient</span>
          {patient ? (
            <div className="flex items-center justify-between rounded-lg border border-line px-3 py-2">
              <span className="font-medium">{patient.name}</span>
              <button className="text-sm text-plum underline" onClick={() => setPatient(null)}>Change</button>
            </div>
          ) : isNew ? (
            <div className="space-y-2">
              <input className="field" placeholder="Full name" aria-label="Full name" value={fresh.name} onChange={(e) => setFresh({ ...fresh, name: e.target.value })} />
              <input className="field" placeholder="Phone number" aria-label="Phone number" inputMode="tel" value={fresh.phone} onChange={(e) => setFresh({ ...fresh, phone: e.target.value })} />
              <button className="text-sm text-plum underline" onClick={() => setIsNew(false)}>Find an existing patient</button>
            </div>
          ) : (
            <div>
              <input className="field" placeholder="Search name or phone" aria-label="Search patients" value={search} onChange={(e) => setSearch(e.target.value)} />
              {found.length > 0 && (
                <ul className="mt-1 divide-y divide-line rounded-lg border border-line">
                  {found.map((p) => (
                    <li key={p.id}>
                      <button className="flex w-full justify-between px-3 py-2 text-left text-sm hover:bg-mist" onClick={() => setPatient(p)}>
                        <span className="font-medium">{p.name}</span>
                        <span className="text-pencil">{p.phone}</span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
              <button className="mt-2 text-sm text-plum underline" onClick={() => { setIsNew(true); setFresh({ ...fresh, name: search }); }}>Add a new patient</button>
            </div>
          )}
        </div>
        <label className="block">
          <span className="label">Treatment</span>
          <select className="field" value={serviceId} onChange={(e) => setServiceId(e.target.value)}>
            {options.map((s) => <option key={s.id} value={s.id}>{s.name} ({s.durationMin} min, {s.priceLabel})</option>)}
          </select>
        </label>
        <div>
          <span className="label">Time</span>
          <SlotPicker
            serviceId={serviceId}
            providerId={start.providerId}
            startDate={start.date}
            startMin={start.min}
            busy={busy}
            action="Book"
            onPick={async (p) => {
              const ok = await run(
                () => desk("book", { patientId: patient?.id, name: isNew ? fresh.name : undefined, phone: isNew ? fresh.phone : undefined, serviceId, ...p }),
                `Booked for ${fmtWhen(p.date, p.min, d.now.date, d.cfg.locale)}. Confirmation sent.`
              );
              if (ok) {
                onDone();
                onClose();
              }
            }}
          />
        </div>
      </div>
    </Panel>
  );
}
