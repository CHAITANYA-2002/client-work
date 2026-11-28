"use client";

import { useState } from "react";
import { desk } from "@/lib/client";
import type { CaseData } from "@/lib/server/ops/website";
import { BeforeAfter } from "../../site/BeforeAfter";
import { cx, Empty, Panel, Switch, useAct } from "../../ui";
import { useDesk } from "../DeskShell";
import { PhotoPick } from "./PhotoPick";

export interface CaseRow {
  id: string;
  data: CaseData;
  before_img: string;
  after_img: string;
  published: boolean;
}

const ART: [CaseData["art"], string][] = [["pimples", "Pimples"], ["spots", "Dark spots"], ["hair", "Hair"], ["lines", "Lines"], ["teeth", "Stained teeth"], ["gap", "Missing tooth"]];
const WORDS = { before: "Before", after: "After", drag: "slide to compare" };

/** Before-and-after cases on the website. Drawings until the clinic adds real, consented photos. */
export function ResultsTab({ cases, onSaved }: { cases: CaseRow[]; onSaved: () => void }) {
  const d = useDesk();
  const [open, setOpen] = useState<CaseRow | "new" | null>(null);
  const owner = d.session.role === "owner";
  return (
    <div className="mt-5">
      <div className="flex flex-wrap items-center gap-3">
        <p className="mr-auto max-w-2xl text-sm text-pencil">Cases marked Sample use drawings. Add the patient&apos;s own photos only with their written consent, and check your medical council&apos;s rules on showing results.</p>
        {owner && <button className="btn-main" onClick={() => setOpen("new")}>Add a result</button>}
      </div>
      {cases.length === 0 ? <Empty title="No results yet">Add a case to show patients what treatment can do.</Empty> : (
        <ul className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {cases.map((c) => (
            <li key={c.id} className={cx("sheet overflow-hidden", !c.published && "opacity-60")}>
              <BeforeAfter art={c.data.art} before={c.before_img || undefined} after={c.after_img || undefined} alt={c.data.title} words={WORDS} />
              <div className="p-3">
                <p className="flex items-start justify-between gap-2 font-semibold">{c.data.title}{c.data.sample ? <span className="tag bg-brass-wash text-brass-text">Sample</span> : c.data.consent && <span className="tag bg-kept-wash text-kept">Consent on file</span>}</p>
                <p className="text-sm text-pencil">{c.published ? "On the website" : "Hidden"}</p>
                {owner && <button className="btn-line mt-2 min-h-[34px] px-3 py-1" onClick={() => setOpen(c)}>Edit</button>}
              </div>
            </li>
          ))}
        </ul>
      )}
      {open && <CaseEditor c={open === "new" ? null : open} onClose={() => setOpen(null)} onSaved={onSaved} />}
    </div>
  );
}

function CaseEditor({ c, onClose, onSaved }: { c: CaseRow | null; onClose: () => void; onSaved: () => void }) {
  const d = useDesk();
  const { run, busy } = useAct();
  const [data, setData] = useState({
    title: c?.data.title ?? "", titleDv: c?.data.titleDv ?? "", story: c?.data.story ?? "", storyDv: c?.data.storyDv ?? "",
    serviceId: c?.data.serviceId ?? "", sittings: c?.data.sittings ?? "", weeks: c?.data.weeks ?? "", art: c?.data.art ?? "pimples", consent: c?.data.consent ?? false,
  });
  const [img, setImg] = useState({ before: c?.before_img ?? "", after: c?.after_img ?? "" });
  const [published, setPublished] = useState(c?.published ?? true);
  const real = Boolean(img.before || img.after);
  const text = (k: "title" | "titleDv" | "story" | "storyDv" | "sittings" | "weeks", label: string, rows = 0) => (
    <label className="block"><span className="label">{label}</span>
      {rows ? <textarea rows={rows} className="field" value={data[k]} onChange={(e) => setData({ ...data, [k]: e.target.value })} /> : <input className="field" value={data[k]} onChange={(e) => setData({ ...data, [k]: e.target.value })} />}
    </label>
  );
  const done = (ok: boolean) => {
    if (!ok) return;
    onSaved();
    onClose();
  };
  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    done(await run(() => desk("saveCase", { id: c?.id, data, beforeImg: img.before, afterImg: img.after, published }), "Saved"));
  };
  return (
    <Panel title={c ? "Edit result" : "Add a result"} onClose={onClose} wide>
      <form className="space-y-4" onSubmit={save}>
        <div className="grid grid-cols-2 gap-3">
          <PhotoPick label="Before photo" value={img.before} onChange={(before) => setImg({ ...img, before })} />
          <PhotoPick label="After photo" value={img.after} onChange={(after) => setImg({ ...img, after })} />
        </div>
        {!real && (
          <label className="block"><span className="label">Drawing to show until photos are added</span>
            <select className="field" value={data.art} onChange={(e) => setData({ ...data, art: e.target.value as CaseData["art"] })}>{ART.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select>
          </label>
        )}
        <div className="grid gap-4 sm:grid-cols-2">
          {text("title", "Title")}
          {text("titleDv", "Title in Hindi")}
          {text("story", "What was done", 2)}
          {text("storyDv", "What was done, in Hindi", 2)}
          {text("sittings", "Visits")}
          {text("weeks", "Weeks")}
        </div>
        <label className="block"><span className="label">Treatment it links to</span>
          <select className="field" value={data.serviceId} onChange={(e) => setData({ ...data, serviceId: e.target.value })}>
            <option value="">None</option>
            {d.services.filter((s) => s.active).map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
          </select>
        </label>
        {real && (
          <label className="flex items-start gap-3 rounded-lg bg-brass-wash p-3 text-sm">
            <input type="checkbox" className="mt-1 h-4 w-4" checked={data.consent} onChange={(e) => setData({ ...data, consent: e.target.checked })} />
            <span>The patient agreed in writing to these photos being shown, and their face or name can&apos;t identify them.</span>
          </label>
        )}
        <div className="flex items-center justify-between"><span className="text-sm">Show on the website</span><Switch label="Show on the website" on={published} onChange={setPublished} /></div>
        <div className="flex flex-wrap gap-2 border-t border-line pt-4">
          <button className="btn-main" disabled={busy}>Save</button>
          {c && <button type="button" disabled={busy} className="btn-danger" onClick={async () => done(await run(() => desk("removeCase", { id: c.id }), "Removed"))}>Remove</button>}
        </div>
      </form>
    </Panel>
  );
}
