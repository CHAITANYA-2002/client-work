"use client";

import { Maximize2, MonitorSmartphone, QrCode, RotateCcw, Smartphone } from "lucide-react";
import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { brandStyle, call, desk } from "@/lib/client";
import type { PublicClinic } from "@/lib/server/ops/public";
import type { Inject } from "../chat/ChatBody";
import { SiteChat } from "../chat/SiteChat";
import { PhoneSim } from "../phone/PhoneSim";
import { cx, Loading, Mark, Panel, ToastHost, useAct, useToast } from "../ui";
import { storyFor, type Left, type StepAction } from "./story";

export function StudioRoom(props: { c: PublicClinic; shareUrl: string; qr: string }) {
  return (
    <ToastHost>
      <Room {...props} />
    </ToastHost>
  );
}

function Room({ c, shareUrl, qr }: { c: PublicClinic; shareUrl: string; qr: string }) {
  const steps = useMemo(() => storyFor(c), [c]);
  const [i, setI] = useState(0);
  const step = steps[i];
  const [left, setLeft] = useState<Left>("site");
  const [person, setPerson] = useState<string | null>(null);
  const [inject, setInject] = useState<Inject | undefined>();
  const [ready, setReady] = useState(false);
  const [share, setShare] = useState(false);
  const [calling, setCalling] = useState(false);
  const [mobile, setMobile] = useState<"patient" | "desk">("patient");
  const frame = useRef<HTMLIFrameElement>(null);
  const { run, busy } = useAct();
  const toast = useToast();

  // sign in to the desk as the owner so the right-hand side works at once
  useEffect(() => {
    call("/api/demo/login", { slug: c.slug, staffId: "owner" })
      .then(() => setReady(true))
      .catch((e: Error) => toast(e.message, true));
  }, [c.slug, toast]);

  const showDesk = (path: string) => {
    const w = frame.current?.contentWindow;
    if (!w) return;
    try {
      if (w.location.pathname.replace(/\/$/, "") !== path) w.location.href = path;
    } catch {
      if (frame.current) frame.current.src = path;
    }
  };

  const go = (n: number) => {
    const s = steps[n];
    setI(n);
    setLeft(s.left);
    if (s.left === "phone" && s.action) setPerson(null);
    showDesk(s.desk);
  };

  const act = (a: StepAction) =>
    run(async () => {
      if (a === "cancel") {
        const r = await call<{ cancelledBy: string; service: string; when: string; offeredTo: { id: string; name: string } | null }>("/api/demo/storyCancel", { slug: c.slug });
        setLeft("phone");
        setPerson(r.offeredTo?.id ?? null);
        toast(r.offeredTo ? `${r.cancelledBy} cancelled ${r.service}. Aria is asking ${r.offeredTo.name}.` : `${r.cancelledBy} cancelled ${r.service}.`);
      }
      if (a === "reminder") {
        await desk("clock", { minutes: 1440 });
        const r = await call<{ patient: { id: string; name: string } | null }>("/api/demo/storyReminder", { slug: c.slug });
        setLeft("phone");
        setPerson(r.patient?.id ?? null);
        toast(r.patient ? `It's a day later. This is ${r.patient.name}'s phone.` : "It's a day later. Pick anyone on the phone.");
      }
      if (a === "winback") {
        const r = await call<{ sent: number; patient: { id: string; name: string } | null }>("/api/demo/storyWinback", { slug: c.slug });
        setLeft("phone");
        setPerson(r.patient?.id ?? null);
        toast(r.sent ? `${r.sent} messages sent. This is ${r.patient?.name}'s phone.` : "Everyone due has been messaged already.");
      }
      if (a === "callConfirm") {
        const r = await call<{ patient: { id: string; name: string } }>("/api/demo/storyCall", { slug: c.slug });
        setLeft("phone");
        setPerson(r.patient.id);
        toast(`Aria is calling ${r.patient.name}. Pick up on the phone.`);
      }
      if (a === "missed") {
        const r = await call<{ patientId: string }>(`/api/pub/${c.slug}/missedCall`);
        setLeft("phone");
        setPerson(r.patientId);
      }
    });

  const reset = () =>
    run(async () => {
      await call("/api/demo/reset", { slug: c.slug });
      setPerson(null);
      setI(0);
      setLeft("site");
      if (frame.current) frame.current.src = "/desk";
    }, "Fresh demo, back to the start");

  const canType = left === "site" || person !== null;

  return (
    <div style={brandStyle(c.brand)} className="flex h-[100dvh] flex-col bg-mist">
      <header className="flex flex-wrap items-center gap-x-3 gap-y-1 bg-plum-deep px-4 py-2 text-white">
        <Link href="/studio" aria-label="All demo clinics" className="flex h-8 w-8 items-center justify-center rounded-lg bg-brass text-plum-deep"><Mark className="h-5 w-5" /></Link>
        <p className="mr-auto font-display text-lg">{c.clinicName}</p>
        <button onClick={() => setShare(true)} className="inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm hover:bg-white/10"><QrCode className="h-4 w-4" /> Their phone</button>
        <a href="/desk" target="_blank" rel="noreferrer" className="hidden items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm hover:bg-white/10 sm:inline-flex"><Maximize2 className="h-4 w-4" /> Desk full screen</a>
        <button disabled={busy} onClick={reset} className="inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm hover:bg-white/10 disabled:opacity-50"><RotateCcw className="h-4 w-4" /> Start fresh</button>
      </header>

      <nav aria-label="Story" className="thin-scroll flex overflow-x-auto border-b border-line bg-white">
        {steps.map((s, n) => (
          <button key={s.id} aria-current={n === i ? "step" : undefined} onClick={() => go(n)} className={cx("flex items-center gap-2 whitespace-nowrap border-b-2 px-3.5 py-2.5 text-sm font-semibold", n === i ? "border-brand text-ink" : "border-transparent text-pencil hover:text-ink")}>
            <span className={cx("flex h-5 w-5 items-center justify-center rounded-full text-[11px]", n === i ? "bg-brand text-white" : n < i ? "bg-kept-wash text-kept" : "bg-mist")}>{n + 1}</span>
            {s.title}
          </button>
        ))}
      </nav>

      <section aria-label="What to say" className="flex flex-wrap items-center gap-x-5 gap-y-2 border-b border-line bg-brass-wash px-4 py-2.5">
        <div className="min-w-[260px] flex-1">
          <p className="font-medium">{step.say}</p>
          <p className="text-sm text-brass-text">{step.hint}</p>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          {step.action && <button disabled={busy || !ready} onClick={() => act(step.action!.run)} className="btn-main">{step.action.label}</button>}
          {step.lines.map((l) => (
            <button key={l} disabled={!canType} title={canType ? "Send this as the patient" : "First press the button, or pick a patient on the phone"} onClick={() => setInject((x) => ({ text: l, n: (x?.n ?? 0) + 1, to: left }))} className="rounded-full border border-brass bg-white px-3 py-1.5 text-[13px] font-medium hover:bg-brass/20 disabled:opacity-40">
              “{l}”
            </button>
          ))}
          {i < steps.length - 1 && <button className="btn-line" onClick={() => go(i + 1)}>Next: {steps[i + 1].title}</button>}
        </div>
      </section>

      <div className="flex border-b border-line bg-white lg:hidden">
        {(["patient", "desk"] as const).map((m) => <button key={m} aria-pressed={mobile === m} onClick={() => setMobile(m)} className={cx("flex-1 py-2 text-sm font-semibold", mobile === m ? "bg-plum text-white" : "text-pencil")}>{m === "patient" ? "Patient" : "Clinic desk"}</button>)}
      </div>

      <div className="flex min-h-0 flex-1 gap-4 p-3 lg:p-4">
        <div className={cx("w-full shrink-0 flex-col lg:flex lg:w-[360px]", mobile === "patient" ? "flex" : "hidden")}>
          <div className="mb-2 flex rounded-lg border border-line bg-white p-0.5 text-sm">
            {([["site", "Website chat", MonitorSmartphone], ["phone", c.messaging === "whatsapp" ? "Patient's WhatsApp" : "Patient's texts", Smartphone]] as const).map(([k, l, Icon]) => (
              <button key={k} aria-pressed={left === k} onClick={() => setLeft(k)} className={cx("flex flex-1 items-center justify-center gap-1.5 rounded-md px-2 py-1.5 font-semibold", left === k ? "bg-plum text-white" : "text-pencil")}><Icon className="h-4 w-4" /> {l}</button>
            ))}
          </div>
          <div className="min-h-0 flex-1">
            {/* both stay mounted so switching keeps each conversation */}
            <div className={cx("h-full", left !== "site" && "hidden")}>
              <SiteChat slug={c.slug} agent={c.agentName} clinic={c.shortName} hinglish={c.hinglish} lang={c.hinglish ? undefined : "en"} calling={calling} onCalling={setCalling} inject={inject?.to === "site" ? inject : undefined} className="flex h-full flex-col overflow-hidden rounded-2xl border border-line bg-white shadow-lg" />
            </div>
            <div className={cx("h-full", left !== "phone" && "hidden")}>
              <PhoneSim c={c} person={person} onPerson={setPerson} inject={inject?.to === "phone" ? inject : undefined} />
            </div>
          </div>
        </div>
        <div className={cx("min-w-0 flex-1 overflow-hidden rounded-2xl border border-line bg-white shadow-lg lg:block", mobile === "desk" ? "block" : "hidden")}>
          {ready ? <iframe ref={frame} src="/desk" title="Clinic front desk" className="h-full w-full" allow="microphone" /> : <Loading label="Opening the desk" />}
        </div>
      </div>

      {share && (
        <Panel title="Let them try it" onClose={() => setShare(false)}>
          <p className="text-pencil">Ask the client to scan this and book on their own phone. The booking appears on your screen.</p>
          <div className="mx-auto mt-5 w-56" dangerouslySetInnerHTML={{ __html: qr }} />
          <p className="mt-3 break-all text-center text-sm font-medium">{shareUrl}</p>
          {shareUrl.startsWith("http://") && <p className="mt-4 rounded-lg bg-brass-wash px-3 py-2 text-sm text-brass-text">Running from this laptop: their phone must be on the same Wi-Fi.</p>}
        </Panel>
      )}
    </div>
  );
}
