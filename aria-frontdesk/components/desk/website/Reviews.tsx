"use client";

import { Star } from "lucide-react";
import { useState } from "react";
import { desk } from "@/lib/client";
import { cx, Empty, Panel, Switch, useAct } from "../../ui";
import { useDesk } from "../DeskShell";

export interface ReviewRow {
  id: string;
  name: string;
  body: string;
  rating: number;
  source: string;
  published: boolean;
}

const SOURCE: Record<string, string> = { sample: "Sample", visit: "After a visit", typed: "Added by the clinic" };

/** Patient words for the website. Ratings left after a visit arrive here to approve. */
export function ReviewsTab({ reviews, onSaved }: { reviews: ReviewRow[]; onSaved: () => void }) {
  const d = useDesk();
  const { run, busy } = useAct();
  const [open, setOpen] = useState<ReviewRow | "new" | null>(null);
  const owner = d.session.role === "owner";
  const toggle = async (r: ReviewRow, published: boolean) => {
    if (await run(() => desk("saveReview", { ...r, published }), published ? "Shown on the website" : "Hidden")) onSaved();
  };
  return (
    <div className="mt-5">
      <div className="flex flex-wrap items-center gap-3">
        <p className="mr-auto max-w-2xl text-sm text-pencil">Only real words from real patients, with their permission. Sample reviews are marked Sample on the website; hide them once you have your own.</p>
        {owner && <button className="btn-main" onClick={() => setOpen("new")}>Add a review</button>}
      </div>
      {reviews.length === 0 ? <Empty title="No reviews yet">When a patient rates a visit 4 or 5, their words come here for you to approve.</Empty> : (
        <ul className="sheet mt-4 divide-y divide-line">
          {reviews.map((r) => (
            <li key={r.id} className="flex flex-wrap items-start gap-3 px-4 py-3">
              <div className="min-w-[220px] flex-1">
                <p className="flex flex-wrap items-center gap-2 font-semibold">
                  {r.name}
                  <span className="flex text-brass" aria-label={`${r.rating} of 5`}>{Array.from({ length: 5 }, (_, i) => <Star key={i} className={cx("h-3.5 w-3.5", i < r.rating ? "fill-brass" : "text-line")} />)}</span>
                  <span className={cx("tag", r.source === "sample" ? "bg-brass-wash text-brass-text" : "bg-mist text-pencil")}>{SOURCE[r.source] ?? r.source}</span>
                </p>
                <p className="mt-1 text-sm">{r.body}</p>
              </div>
              {owner && (
                <div className="flex items-center gap-3">
                  <Switch label={`Show ${r.name}'s review`} on={r.published} disabled={busy} onChange={(v) => toggle(r, v)} />
                  <button className="text-sm text-pencil underline" onClick={() => setOpen(r)}>Edit</button>
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
      {open && <ReviewEditor r={open === "new" ? null : open} onClose={() => setOpen(null)} onSaved={onSaved} />}
    </div>
  );
}

function ReviewEditor({ r, onClose, onSaved }: { r: ReviewRow | null; onClose: () => void; onSaved: () => void }) {
  const { run, busy } = useAct();
  const [f, setF] = useState({ name: r?.name ?? "", body: r?.body ?? "", rating: r?.rating ?? 5, published: r?.published ?? true });
  const done = (ok: boolean) => {
    if (!ok) return;
    onSaved();
    onClose();
  };
  return (
    <Panel title={r ? "Edit review" : "Add a review"} onClose={onClose}>
      <form className="space-y-4" onSubmit={async (e) => { e.preventDefault(); done(await run(() => desk("saveReview", { id: r?.id, ...f }), "Saved")); }}>
        <label className="block"><span className="label">Patient&apos;s name as shown</span><input required minLength={2} maxLength={40} className="field" placeholder="Neha S." value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></label>
        <label className="block"><span className="label">What they said</span><textarea required minLength={5} maxLength={300} rows={4} className="field" value={f.body} onChange={(e) => setF({ ...f, body: e.target.value })} /></label>
        <div>
          <span className="label">Stars</span>
          <div className="flex gap-1">{[1, 2, 3, 4, 5].map((n) => <button key={n} type="button" aria-label={`${n} stars`} aria-pressed={f.rating === n} onClick={() => setF({ ...f, rating: n })}><Star className={cx("h-7 w-7", n <= f.rating ? "fill-brass text-brass" : "text-line")} /></button>)}</div>
        </div>
        <div className="flex items-center justify-between"><span className="text-sm">Show on the website</span><Switch label="Show on the website" on={f.published} onChange={(published) => setF({ ...f, published })} /></div>
        <div className="flex flex-wrap gap-2 border-t border-line pt-4">
          <button className="btn-main" disabled={busy}>Save</button>
          {r && <button type="button" disabled={busy} className="btn-danger" onClick={async () => done(await run(() => desk("removeReview", { id: r.id }), "Removed"))}>Remove</button>}
        </div>
      </form>
    </Panel>
  );
}
