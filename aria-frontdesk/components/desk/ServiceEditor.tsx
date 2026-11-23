"use client";

import { useState } from "react";
import { desk } from "@/lib/client";
import type { Service } from "@/lib/core/types";
import { Panel, Switch, useAct } from "../ui";
import { useDesk } from "./DeskShell";

export function ServiceEditor() {
  const d = useDesk();
  const [edit, setEdit] = useState<Service | null>(null);
  const blank: Service = {
    id: "", name: "", aliases: [], category: "Other", durationMin: 30, price: 0, priceLabel: "", providerIds: d.providers.slice(0, 1).map((p) => p.id),
    blurb: "", downtime: "No downtime.", recallDays: null, active: true,
  };
  return (
    <div className="sheet">
      <div className="flex items-center justify-between border-b border-line px-4 py-3">
        <p className="text-sm text-pencil">Aria quotes these prices and books these lengths, word for word.</p>
        <button className="btn-line" onClick={() => setEdit(blank)}>Add treatment</button>
      </div>
      <ul className="divide-y divide-line">
        {d.services.map((s) => (
          <li key={s.id}>
            <button onClick={() => setEdit(s)} className={`flex w-full items-center gap-4 px-4 py-2.5 text-left text-sm hover:bg-mist ${s.active ? "" : "opacity-50"}`}>
              <span className="min-w-0 flex-1"><span className="font-medium">{s.name}</span>{!s.active && " (off)"}<span className="block text-pencil">{s.durationMin} min with {s.providerIds.map((p) => d.prov(p)?.short).join(", ")}</span></span>
              <span className="text-right">{s.priceLabel}</span>
            </button>
          </li>
        ))}
      </ul>
      {edit && <Editor key={edit.id || "new"} s={edit} isNew={!edit.id} onClose={() => setEdit(null)} />}
    </div>
  );
}

function Editor({ s, isNew, onClose }: { s: Service; isNew: boolean; onClose: () => void }) {
  const d = useDesk();
  const { run, busy } = useAct();
  const [f, setF] = useState(s);
  const [aliases, setAliases] = useState(s.aliases.join(", "));
  const save = async () => {
    const id = isNew ? f.name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 28) || "treatment" : f.id;
    if (isNew && d.services.some((x) => x.id === id)) {
      await run(() => Promise.reject(new Error("A treatment with this name already exists.")));
      return;
    }
    const body = { ...f, id, priceLabel: f.priceLabel.trim() || (f.price === 0 ? "free" : d.money(f.price)), aliases: aliases.split(",").map((a) => a.trim().toLowerCase()).filter((a) => a.length >= 2) };
    if (await run(async () => { await desk("saveService", body); await d.refreshBoot(); }, `${f.name} saved`)) onClose();
  };
  return (
    <Panel title={isNew ? "Add treatment" : f.name} onClose={onClose}>
      <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); void save(); }}>
        <label className="block"><span className="label">Name</span><input required className="field" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></label>
        <label className="block"><span className="label">Other words patients use, separated by commas</span><input className="field" value={aliases} onChange={(e) => setAliases(e.target.value)} /></label>
        <div className="grid grid-cols-2 gap-3">
          <label className="block"><span className="label">Price ({d.cfg.currency})</span><input type="number" min={0} className="field" value={f.price} onChange={(e) => setF({ ...f, price: Math.round(Number(e.target.value)), priceLabel: "" })} /></label>
          <label className="block"><span className="label">Length, minutes</span><select className="field" value={f.durationMin} onChange={(e) => setF({ ...f, durationMin: Number(e.target.value) })}>{Array.from({ length: 12 }, (_, i) => (i + 1) * 15).map((n) => <option key={n}>{n}</option>)}</select></label>
        </div>
        <label className="block"><span className="label">Price as Aria says it</span><input className="field" placeholder={f.price === 0 ? "free" : d.money(f.price)} value={f.priceLabel} onChange={(e) => setF({ ...f, priceLabel: e.target.value })} /></label>
        <label className="block"><span className="label">What Aria says about it</span><textarea rows={3} className="field" value={f.blurb} onChange={(e) => setF({ ...f, blurb: e.target.value })} /></label>
        <label className="block"><span className="label">Recovery</span><input className="field" value={f.downtime} onChange={(e) => setF({ ...f, downtime: e.target.value })} /></label>
        <label className="block"><span className="label">Invite back after, days (leave empty for never)</span><input type="number" min={7} max={730} className="field" value={f.recallDays ?? ""} onChange={(e) => setF({ ...f, recallDays: e.target.value ? Number(e.target.value) : null })} /></label>
        <fieldset>
          <legend className="label">Who does it</legend>
          <div className="space-y-1.5">
            {d.providers.map((p) => (
              <label key={p.id} className="flex items-center gap-2 text-sm">
                <input type="checkbox" checked={f.providerIds.includes(p.id)} onChange={(e) => setF({ ...f, providerIds: e.target.checked ? [...f.providerIds, p.id] : f.providerIds.filter((x) => x !== p.id) })} />
                {p.name}
              </label>
            ))}
          </div>
        </fieldset>
        <div className="flex items-center justify-between"><span className="text-sm font-medium">Offered to patients</span><Switch label="Offered to patients" on={f.active} onChange={(v) => setF({ ...f, active: v })} /></div>
        <button className="btn-main w-full" disabled={busy || f.providerIds.length === 0}>Save treatment</button>
      </form>
    </Panel>
  );
}
