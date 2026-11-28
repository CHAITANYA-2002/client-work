"use client";

import { Tv } from "lucide-react";
import { useState } from "react";
import { BillPanel } from "@/components/desk/BillPanel";
import { useDesk } from "@/components/desk/DeskShell";
import { RecordPanel } from "@/components/desk/RecordPanel";
import type { QueueRow } from "@/components/desk/types";
import { cx, Empty, Loading, LoadError, Panel, StatusTag, useAct } from "@/components/ui";
import { desk, usePoll } from "@/lib/client";
import { fmtMin } from "@/lib/core/time";

const SMALL = "min-h-[36px] px-3 py-1";

export default function QueuePage() {
  const d = useDesk();
  const { data, error, refresh } = usePoll<QueueRow[]>(() => desk<QueueRow[]>("queue"), 3000);
  const [walk, setWalk] = useState(false);
  const [note, setNote] = useState<QueueRow | null>(null);
  const [bill, setBill] = useState<QueueRow | null>(null);
  const { run, busy } = useAct();
  if (!data) return error ? <LoadError error={error} retry={refresh} /> : <Loading />;
  const staff = d.session.role !== "provider";

  const move = async (r: QueueRow, to: "in" | "room" | "done" | "back", said: string) => {
    await run(() => desk("queueMove", { id: r.id, to }), said);
    await refresh();
  };

  const coming = data.filter((r) => r.status === "booked" || r.status === "confirmed").sort((a, b) => a.start_min - b.start_min);
  const waiting = data.filter((r) => r.status === "arrived" && !Number(r.room_at));
  const inside = data.filter((r) => r.status === "arrived" && Number(r.room_at));
  const done = data.filter((r) => r.status === "completed");
  const waited = (r: QueueRow) => Math.max(0, Math.round((d.nowMs - Number(r.checkin_at)) / 60_000));

  return (
    <div className="mx-auto max-w-6xl">
      <div className="flex flex-wrap items-center gap-2">
        <div className="mr-auto">
          <h1 className="font-display text-3xl font-medium">Queue</h1>
          <p className="mt-1 text-pencil">{waiting.length} waiting, {inside.length} with the doctor, {done.length} finished today.</p>
        </div>
        <a className="btn-line" href={`/q/${d.slug}`} target="_blank" rel="noreferrer"><Tv className="h-4 w-4" /> Waiting room screen</a>
        {staff && <button className="btn-main" onClick={() => setWalk(true)}>Add a walk-in</button>}
      </div>

      <div className="mt-5 grid gap-5 lg:grid-cols-3">
        <Column title={`Coming (${coming.length})`} empty="Nobody left to come today.">
          {coming.map((r) => (
            <Card key={r.id} r={r} side={<span className="text-sm font-semibold tabular-nums">{fmtMin(r.start_min)}</span>}>
              <StatusTag status={r.status} />
              <button disabled={busy} className={cx("btn-main ml-auto", SMALL)} onClick={() => move(r, "in", `${r.patient_name} checked in`)}>Check in</button>
            </Card>
          ))}
        </Column>
        <Column title={`Waiting (${waiting.length})`} empty="The waiting room is empty.">
          {waiting.map((r) => (
            <Card key={r.id} r={r} side={<Token n={r.token_no} />}>
              <span className={cx("text-sm", waited(r) > 25 ? "font-semibold text-lost" : "text-pencil")}>{waited(r)} min wait</span>
              <button disabled={busy} className={cx("btn-main ml-auto", SMALL)} onClick={() => move(r, "room", `Token ${r.token_no} called in`)}>Call in</button>
            </Card>
          ))}
        </Column>
        <Column title={`With the doctor (${inside.length})`} empty="Nobody is inside right now.">
          {inside.map((r) => (
            <Card key={r.id} r={r} side={<Token n={r.token_no} on />}>
              <button className={cx("btn-line", SMALL)} onClick={() => setNote(r)}>{r.has_record ? "See note" : "Write note"}</button>
              <button disabled={busy} className="btn-quiet min-h-[36px] px-2 py-1" onClick={() => move(r, "back", "Back to waiting")}>Back</button>
              <button disabled={busy} className={cx("btn-main ml-auto", SMALL)} onClick={() => move(r, "done", `${r.patient_name}: visit done`)}>Done</button>
            </Card>
          ))}
        </Column>
      </div>

      <section className="sheet mt-5 overflow-hidden">
        <h2 className="border-b border-line px-4 py-3 font-semibold">Finished today</h2>
        {done.length === 0 ? <Empty title="No visits finished yet" /> : (
          <ul className="divide-y divide-line">
            {done.map((r) => (
              <li key={r.id} className="flex flex-wrap items-center gap-3 px-4 py-2.5 text-sm">
                <span className="w-16 tabular-nums text-pencil">{fmtMin(r.start_min)}</span>
                <span className="min-w-[140px] flex-1"><span className="font-medium">{r.patient_name}</span> <span className="text-pencil">{d.svc(r.service_id)?.name}</span></span>
                <button className={cx("btn-line", SMALL)} onClick={() => setNote(r)}>{r.has_record ? "Prescription" : "Write note"}</button>
                {staff && r.price > 0 && (r.invoice_id ? <span className="tag bg-kept-wash text-kept">Billed</span> : <button className={cx("btn-main", SMALL)} onClick={() => setBill(r)}>Make bill</button>)}
              </li>
            ))}
          </ul>
        )}
      </section>

      {walk && <WalkIn onClose={() => setWalk(false)} onDone={refresh} />}
      {note && <RecordPanel appt={note} onClose={() => setNote(null)} onChanged={refresh} />}
      {bill && <BillPanel patient={{ id: bill.patient_id, name: bill.patient_name }} apptId={bill.id} serviceId={bill.service_id} price={bill.price} token={bill.token} onClose={() => setBill(null)} onChanged={refresh} />}
    </div>
  );
}

function Token({ n, on }: { n: number | null; on?: boolean }) {
  return <span className={cx("flex h-10 min-w-10 items-center justify-center rounded-lg px-1.5 font-display text-xl font-medium tabular-nums", on ? "bg-plum text-white" : "bg-brass-wash text-brass-text")}>{n ?? "–"}</span>;
}

function Column({ title, empty, children }: { title: string; empty: string; children: React.ReactNode[] }) {
  return (
    <section className="sheet self-start overflow-hidden">
      <h2 className="border-b border-line px-4 py-3 font-semibold">{title}</h2>
      {children.length === 0 ? <p className="px-4 py-8 text-center text-sm text-pencil">{empty}</p> : <ul className="divide-y divide-line">{children}</ul>}
    </section>
  );
}

function Card({ r, side, children }: { r: QueueRow; side: React.ReactNode; children: React.ReactNode }) {
  const d = useDesk();
  return (
    <li className="px-4 py-3">
      <div className="flex items-center gap-3">
        {side}
        <div className="min-w-0 flex-1">
          <p className="truncate font-medium">{r.patient_name}</p>
          <p className="truncate text-sm text-pencil">{d.svc(r.service_id)?.name}, {d.prov(r.provider_id)?.short}</p>
        </div>
      </div>
      <div className="mt-2 flex items-center gap-2">{children}</div>
    </li>
  );
}

function WalkIn({ onClose, onDone }: { onClose: () => void; onDone: () => void }) {
  const d = useDesk();
  const { run, busy } = useAct();
  const list = d.services.filter((s) => s.active);
  const [f, setF] = useState({ name: "", phone: "", serviceId: list[0]?.id ?? "", providerId: "" });
  const [got, setGot] = useState<{ token: number; min: number; provider?: string } | null>(null);
  const able = d.providers.filter((p) => d.svc(f.serviceId)?.providerIds.includes(p.id));
  if (got) {
    return (
      <Panel title="Add a walk-in" onClose={onClose}>
        <div className="text-center">
          <p className="text-pencil">Token for {f.name}</p>
          <p className="font-display text-8xl font-medium tabular-nums text-plum">{got.token}</p>
          <p className="mt-2">{got.provider}, about {fmtMin(got.min)}</p>
          <button className="btn-main mt-6" onClick={onClose}>Done</button>
        </div>
      </Panel>
    );
  }
  return (
    <Panel title="Add a walk-in" onClose={onClose}>
      <form className="space-y-4" onSubmit={async (e) => { e.preventDefault(); await run(async () => { setGot(await desk("walkIn", { ...f, providerId: f.providerId || undefined })); onDone(); }); }}>
        <label className="block"><span className="label">Name</span><input required minLength={2} className="field" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></label>
        <label className="block"><span className="label">Phone</span><input required inputMode="tel" className="field" value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value })} /></label>
        <label className="block"><span className="label">Here for</span><select className="field" value={f.serviceId} onChange={(e) => setF({ ...f, serviceId: e.target.value, providerId: "" })}>{list.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</select></label>
        <label className="block"><span className="label">Doctor</span><select className="field" value={f.providerId} onChange={(e) => setF({ ...f, providerId: e.target.value })}><option value="">Whoever is free first</option>{able.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select></label>
        <button className="btn-main w-full" disabled={busy}>Give a token</button>
      </form>
    </Panel>
  );
}
