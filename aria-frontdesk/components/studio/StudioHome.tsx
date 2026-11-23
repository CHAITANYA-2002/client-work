"use client";

import { Trash2 } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { ApiError, call, usePoll } from "@/lib/client";
import type { Region, Vertical } from "@/lib/core/types";
import { cx, Loading, LoadError, Mark, ToastHost, useAct } from "../ui";

interface Demo {
  slug: string;
  name: string;
  brand: string;
  vertical: Vertical;
  city: string;
  region: Region;
  preset: boolean;
  blurb: string;
}

const KIND: Record<Vertical, string> = { medspa: "Med spa", dental: "Dental", skin: "Skin and hair" };
const COLOURS = ["#5B3650", "#1F5673", "#7A2E3B", "#2F6B4F", "#3D3A6B", "#8A4B14", "#1F2A44"];

export function StudioHome() {
  return (
    <ToastHost>
      <div className="min-h-screen bg-mist">
        <header className="bg-plum-deep text-white">
          <div className="wrap flex items-center gap-3 py-4">
            <Link href="/" className="mr-auto flex items-center gap-2.5 font-display text-xl"><span className="flex h-8 w-8 items-center justify-center rounded-lg bg-brass text-plum-deep"><Mark className="h-5 w-5" /></span> Aria</Link>
            <span className="text-sm text-white/70">Demo studio</span>
          </div>
        </header>
        <main className="wrap py-10">
          <h1 className="font-display text-4xl font-medium">Which clinic would you like to see?</h1>
          <p className="mt-2 max-w-2xl text-pencil">Each one has its own patients, calendar, prices and messages. Nothing here is a real person, so try anything.</p>
          <div className="mt-8 grid gap-8 lg:grid-cols-[1fr_1.15fr]">
            <Body />
          </div>
        </main>
      </div>
    </ToastHost>
  );
}

function Create() {
  const router = useRouter();
  const { run, busy } = useAct();
  const [f, setF] = useState({ clinicName: "", vertical: "dental" as Vertical, region: "in" as Region, city: "", phone: "", address: "", brand: COLOURS[1], hinglish: true });
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    await run(async () => {
      const r = await call<{ slug: string }>("/api/demo/create", f);
      router.push(`/studio/${r.slug}`);
    });
  };
  return (
    <form onSubmit={submit} className="sheet space-y-4 p-6">
      <h2 className="font-display text-2xl font-medium">Make a demo for a client</h2>
      <label className="block"><span className="label">Clinic name</span><input required minLength={3} className="field" placeholder="Sharma Dental Care" value={f.clinicName} onChange={(e) => setF({ ...f, clinicName: e.target.value })} /></label>
      <div className="grid grid-cols-2 gap-3">
        <label className="block"><span className="label">Kind of clinic</span><select className="field" value={f.vertical} onChange={(e) => setF({ ...f, vertical: e.target.value as Vertical })}>{(Object.keys(KIND) as Vertical[]).map((k) => <option key={k} value={k}>{KIND[k]}</option>)}</select></label>
        <label className="block"><span className="label">Country</span><select className="field" value={f.region} onChange={(e) => setF({ ...f, region: e.target.value as Region, hinglish: e.target.value === "in" })}><option value="in">India, ₹, WhatsApp</option><option value="us">USA, $, text messages</option></select></label>
        <label className="block"><span className="label">City</span><input className="field" value={f.city} placeholder={f.region === "in" ? "Jaipur" : "Charleston"} onChange={(e) => setF({ ...f, city: e.target.value })} /></label>
        <label className="block"><span className="label">Phone (optional)</span><input className="field" value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value })} /></label>
      </div>
      <label className="block"><span className="label">Address (optional)</span><input className="field" value={f.address} onChange={(e) => setF({ ...f, address: e.target.value })} /></label>
      <fieldset>
        <legend className="label">Their colour</legend>
        <div className="flex flex-wrap items-center gap-2">
          {COLOURS.map((c) => <button key={c} type="button" aria-label={`Colour ${c}`} aria-pressed={f.brand === c} onClick={() => setF({ ...f, brand: c })} className={cx("h-9 w-9 rounded-full", f.brand === c && "ring-2 ring-ink ring-offset-2")} style={{ background: c }} />)}
          <input type="color" aria-label="Another colour" className="h-9 w-12 rounded-lg border border-line" value={f.brand} onChange={(e) => setF({ ...f, brand: e.target.value })} />
        </div>
      </fieldset>
      <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={f.hinglish} onChange={(e) => setF({ ...f, hinglish: e.target.checked })} /> Aria also speaks Hindi and Hinglish</label>
      <button className="btn-main w-full" disabled={busy}>{busy ? "Filling the calendar" : "Make the demo"}</button>
    </form>
  );
}

function Unlock({ onDone }: { onDone: () => void }) {
  const [pin, setPin] = useState("");
  const [bad, setBad] = useState<string | null>(null);
  return (
    <form className="sheet space-y-3 self-start p-6 lg:order-last" onSubmit={async (e) => {
      e.preventDefault();
      try {
        await call("/api/demo/unlock", { pin });
        onDone();
      } catch (err) {
        setBad(err instanceof ApiError ? err.message : "That didn't work.");
      }
    }}>
      <h2 className="font-display text-2xl font-medium">For our team</h2>
      <p className="text-sm text-pencil">Enter the studio PIN to make a demo in a client&apos;s name.</p>
      <input type="password" className="field" aria-label="Studio PIN" value={pin} onChange={(e) => setPin(e.target.value)} />
      {bad && <p className="text-sm text-lost">{bad}</p>}
      <button className="btn-main">Open the studio</button>
    </form>
  );
}

function Body() {
  const { data, error, refresh } = usePoll<{ open: boolean; demos: Demo[] }>(() => call("/api/demo/list"), 15000);
  if (!data) return error ? <LoadError error={error} retry={refresh} /> : <Loading label="Getting the clinics ready" />;
  return (
    <>
      {data.open ? <Create /> : <Unlock onDone={refresh} />}
      <List demos={data.demos} refresh={refresh} />
    </>
  );
}

function List({ demos, refresh }: { demos: Demo[]; refresh: () => Promise<void> }) {
  const { run, busy } = useAct();
  const [sure, setSure] = useState<string | null>(null);
  return (
    <section aria-label="Demo clinics" className="space-y-3">
      {demos.map((x) => (
        <article key={x.slug} className="flex overflow-hidden rounded-xl border border-line bg-white">
          <span className="w-2.5 shrink-0" style={{ background: x.brand }} />
          <div className="flex flex-1 flex-wrap items-center gap-3 px-5 py-4">
            <div className="mr-auto min-w-[200px]">
              <h3 className="font-display text-xl font-medium">{x.name}</h3>
              <p className="text-sm text-pencil">{x.preset ? x.blurb : `${KIND[x.vertical]}, ${x.city}`}</p>
              <p className="mt-1 flex gap-4 text-sm"><Link className="text-plum underline" href={`/c/${x.slug}`}>Patient site</Link><Link className="text-plum underline" href={`/login?clinic=${x.slug}`}>Staff sign-in</Link></p>
            </div>
            {!x.preset && (sure === x.slug ? (
              <span className="flex items-center gap-2 text-sm">
                <button disabled={busy} className="btn-danger min-h-[34px] py-1" onClick={async () => { await run(() => call("/api/demo/remove", { slug: x.slug }), `${x.name} removed`); setSure(null); await refresh(); }}>Remove</button>
                <button className="btn-quiet min-h-[34px] py-1" onClick={() => setSure(null)}>Keep</button>
              </span>
            ) : <button aria-label={`Remove ${x.name}`} className="rounded-lg p-2 text-pencil hover:bg-mist hover:text-lost" onClick={() => setSure(x.slug)}><Trash2 className="h-4 w-4" /></button>)}
            <Link href={`/studio/${x.slug}`} className="btn-main">Present</Link>
          </div>
        </article>
      ))}
    </section>
  );
}
