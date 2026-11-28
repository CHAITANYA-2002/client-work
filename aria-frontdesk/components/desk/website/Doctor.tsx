"use client";

import { useState } from "react";
import type { SiteProfile } from "@/lib/core/site";
import { desk } from "@/lib/client";
import { useAct } from "../../ui";
import { useDesk } from "../DeskShell";
import { PhotoPick } from "./PhotoPick";

type Text = Exclude<keyof SiteProfile, "years" | "gstPct" | "photo">;

/** What the clinic's page says about the doctor, and how patients pay. */
export function DoctorTab({ site, onSaved }: { site: SiteProfile; onSaved: () => void }) {
  const d = useDesk();
  const { run, busy } = useAct();
  const [f, setF] = useState<SiteProfile>(site);
  const owner = d.session.role === "owner";
  const india = d.cfg.region === "in";
  const field = (k: Text, label: string, opts: { rows?: number; hint?: string; dv?: boolean } = {}) => (
    <label className="block">
      <span className="label">{label}</span>
      {opts.rows ? (
        <textarea rows={opts.rows} lang={opts.dv ? "hi" : undefined} disabled={!owner} className="field" value={f[k]} onChange={(e) => setF({ ...f, [k]: e.target.value })} />
      ) : (
        <input disabled={!owner} className="field" value={f[k]} onChange={(e) => setF({ ...f, [k]: e.target.value })} />
      )}
      {opts.hint && <span className="mt-1 block text-xs text-pencil">{opts.hint}</span>}
    </label>
  );
  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (await run(() => desk("saveSite", f), "Saved. The website shows it now.")) onSaved();
  };
  return (
    <form onSubmit={save} className="mt-5 space-y-5">
      {!owner && <p className="rounded-lg bg-mist px-3 py-2 text-sm text-pencil">Only the owner can change this.</p>}
      <section className="sheet grid gap-5 p-5 md:grid-cols-[220px_1fr]">
        <PhotoPick label="Doctor's photo" tall value={f.photo} disabled={!owner} onChange={(photo) => setF({ ...f, photo })} />
        <div className="grid gap-4 sm:grid-cols-2">
          {field("doctorName", "Name")}
          {field("doctorTitle", "Shown as", { hint: "Dermatologist, Dentist" })}
          {field("degrees", "Degrees")}
          {field("regNo", "Registration number", { hint: india ? "State medical council number. Shown under the name." : undefined })}
          <label className="block"><span className="label">Years of practice</span><input type="number" min={0} max={70} disabled={!owner} className="field" value={f.years} onChange={(e) => setF({ ...f, years: Math.max(0, Math.round(Number(e.target.value) || 0)) })} /></label>
          {field("languages", "Speaks")}
        </div>
      </section>
      <section className="sheet grid gap-4 p-5 md:grid-cols-2">
        {field("about", "About, in English", { rows: 4 })}
        {field("aboutDv", "About, in Hindi", { rows: 4, dv: true })}
        {field("quote", "A line in the doctor's words", { rows: 2 })}
        {field("quoteDv", "The same line in Hindi", { rows: 2, dv: true })}
      </section>
      <section className="sheet grid gap-4 p-5 md:grid-cols-2">
        {field("mapUrl", "Google Maps link", { hint: "Open the clinic on Google Maps, tap Share, copy the link." })}
        {field("googleReviewUrl", "Google review link", { hint: "After a good visit, Aria sends this link to ask for a review." })}
        {field("instagram", "Instagram", { hint: "@yourclinic" })}
        {india && field("upiId", "UPI ID for payments", { hint: "name@bank. Patients scan a QR on their bill and pay you directly." })}
        {india && field("gstin", "GSTIN")}
        {india && <label className="block"><span className="label">GST on bills, %</span><input type="number" min={0} max={28} disabled={!owner} className="field" value={f.gstPct} onChange={(e) => setF({ ...f, gstPct: Math.min(28, Math.max(0, Number(e.target.value) || 0)) })} /></label>}
        {field("rxFooter", "Line at the bottom of prescriptions")}
      </section>
      {owner && <button className="btn-main" disabled={busy}>Save</button>}
    </form>
  );
}
