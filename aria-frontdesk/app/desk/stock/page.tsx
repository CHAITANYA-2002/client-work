"use client";

import { Minus, Plus } from "lucide-react";
import { useState } from "react";
import { useDesk } from "@/components/desk/DeskShell";
import { cx, Empty, Loading, LoadError, Panel, useAct } from "@/components/ui";
import { desk, usePoll } from "@/lib/client";
import { addDays, fmtDate } from "@/lib/core/time";

interface Item {
  id: string;
  name: string;
  unit: string;
  qty: number;
  min_qty: number;
  expiry: string;
}

const STEP = "flex h-10 w-10 items-center justify-center rounded-lg border border-line hover:bg-mist disabled:opacity-40";

export default function StockPage() {
  const d = useDesk();
  const { data, error, refresh } = usePoll<Item[]>(() => desk<Item[]>("stock"), 6000);
  const [edit, setEdit] = useState<Item | "new" | null>(null);
  const { run, busy } = useAct();
  if (!data) return error ? <LoadError error={error} retry={refresh} /> : <Loading />;
  const low = data.filter((s) => s.qty <= s.min_qty).length;
  const soon = addDays(d.now.date, 60);
  const doctor = d.session.role === "provider";
  const move = async (s: Item, by: number) => {
    await run(() => desk("moveStock", { id: s.id, by }));
    await refresh();
  };
  const expiry = (s: Item) => {
    if (!s.expiry) return "No expiry";
    const gone = s.expiry < d.now.date;
    return <span className={cx(gone ? "font-semibold text-lost" : s.expiry <= soon && "font-semibold text-brass-text")}>{gone ? "Expired" : "Use by"} {fmtDate(s.expiry, d.cfg.locale, { day: "numeric", month: "short", year: "numeric" })}</span>;
  };
  return (
    <div className="mx-auto max-w-4xl">
      <div className="flex flex-wrap items-center gap-2">
        <div className="mr-auto">
          <h1 className="font-display text-3xl font-medium">Stock</h1>
          <p className="mt-1 text-pencil">{low === 0 ? "Nothing is running low." : `${low} ${low === 1 ? "item is" : "items are"} running low. Order soon.`}</p>
        </div>
        {!doctor && <button className="btn-main" onClick={() => setEdit("new")}>Add item</button>}
      </div>
      <section className="sheet mt-5 overflow-hidden">
        {data.length === 0 ? <Empty title="No stock yet">Add medicines and supplies to be warned before they run out.</Empty> : (
          <ul className="divide-y divide-line">
            {data.map((s) => (
              <li key={s.id} className="flex flex-wrap items-center gap-3 px-4 py-3">
                <button className="min-w-[160px] flex-1 text-left" disabled={doctor} onClick={() => setEdit(s)}>
                  <span className="font-medium">{s.name}</span>
                  <span className="block text-sm text-pencil">{expiry(s)}</span>
                </button>
                {s.qty <= s.min_qty && <span className="tag bg-lost-wash text-lost">{s.qty === 0 ? "Finished" : "Low"}</span>}
                <span className="flex items-center gap-1">
                  <button aria-label={`Used one ${s.name}`} disabled={busy || s.qty === 0} className={STEP} onClick={() => move(s, -1)}><Minus className="h-4 w-4" /></button>
                  <span className="w-24 text-center font-semibold tabular-nums">{s.qty} <span className="text-sm font-normal text-pencil">{s.unit}</span></span>
                  <button aria-label={`Add one ${s.name}`} disabled={busy} className={STEP} onClick={() => move(s, 1)}><Plus className="h-4 w-4" /></button>
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>
      {edit && <Edit item={edit === "new" ? null : edit} onClose={() => setEdit(null)} onDone={refresh} />}
    </div>
  );
}

const whole = (v: string) => Math.max(0, Math.round(Number(v) || 0));

function Edit({ item, onClose, onDone }: { item: Item | null; onClose: () => void; onDone: () => void }) {
  const { run, busy } = useAct();
  const [f, setF] = useState({ name: item?.name ?? "", unit: item?.unit ?? "strips", qty: item?.qty ?? 0, minQty: item?.min_qty ?? 5, expiry: item?.expiry ?? "" });
  const then = (ok: boolean) => {
    if (!ok) return;
    onDone();
    onClose();
  };
  return (
    <Panel title={item ? item.name : "Add item"} onClose={onClose}>
      <form className="space-y-4" onSubmit={async (e) => { e.preventDefault(); then(await run(() => desk("saveStock", { id: item?.id, ...f }), "Saved")); }}>
        <label className="block"><span className="label">Name</span><input required minLength={2} className="field" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></label>
        <div className="grid grid-cols-3 gap-3">
          <label><span className="label">In stock</span><input type="number" min={0} className="field" value={f.qty} onChange={(e) => setF({ ...f, qty: whole(e.target.value) })} /></label>
          <label><span className="label">Counted in</span><input required className="field" value={f.unit} onChange={(e) => setF({ ...f, unit: e.target.value })} /></label>
          <label><span className="label">Warn at</span><input type="number" min={0} className="field" value={f.minQty} onChange={(e) => setF({ ...f, minQty: whole(e.target.value) })} /></label>
        </div>
        <label className="block"><span className="label">Use by</span><input type="date" className="field" value={f.expiry} onChange={(e) => setF({ ...f, expiry: e.target.value })} /></label>
        <button className="btn-main w-full" disabled={busy}>Save</button>
        {item && <button type="button" disabled={busy} className="btn-danger w-full" onClick={async () => then(await run(() => desk("removeStock", { id: item.id }), "Removed"))}>Remove item</button>}
      </form>
    </Panel>
  );
}
