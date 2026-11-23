"use client";

import { useState } from "react";
import { fmtMoney } from "@/lib/core/time";

interface Inputs {
  value: number;
  visits: number;
  noShow: number;
  cancels: number;
  enquiries: number;
  unbooked: number;
  plan: number;
  fill: number;
  cut: number;
  win: number;
}

const START: Record<"USD" | "INR", Inputs> = {
  USD: { value: 300, visits: 320, noShow: 15, cancels: 30, enquiries: 120, unbooked: 55, plan: 800, fill: 35, cut: 35, win: 8 },
  INR: { value: 2000, visits: 400, noShow: 20, cancels: 40, enquiries: 150, unbooked: 55, plan: 12000, fill: 35, cut: 35, win: 8 },
};

export function estimate(i: Inputs) {
  const fills = i.cancels * (i.fill / 100) * i.value;
  const shows = i.visits * (i.noShow / 100) * (i.cut / 100) * i.value;
  const wins = i.enquiries * (i.unbooked / 100) * (i.win / 100) * i.value;
  const total = fills + shows + wins;
  return { fills, shows, wins, total, net: total - i.plan, times: i.plan > 0 ? total / i.plan : 0 };
}

export function RoiCalculator() {
  const [cur, setCur] = useState<"USD" | "INR">("USD");
  const [i, setI] = useState(START.USD);
  const r = estimate(i);
  const money = (n: number) => fmtMoney(Math.round(n), cur, cur === "INR" ? "en-IN" : "en-US");
  const set = (k: keyof Inputs) => (v: number) => setI({ ...i, [k]: v });
  const big = cur === "INR";

  return (
    <div className="grid overflow-hidden rounded-2xl border border-line bg-white lg:grid-cols-[1.1fr_1fr]">
      <div className="p-6 sm:p-8">
        <div className="mb-5 flex items-center justify-between">
          <h3 className="font-display text-2xl font-medium">Your clinic, per month</h3>
          <div className="flex rounded-lg border border-line p-0.5">
            {(["USD", "INR"] as const).map((c) => <button key={c} aria-pressed={cur === c} onClick={() => { setCur(c); setI(START[c]); }} className={`rounded-md px-3 py-1 text-sm font-semibold ${cur === c ? "bg-plum text-white" : "text-pencil"}`}>{c === "USD" ? "$" : "₹"}</button>)}
          </div>
        </div>
        <div className="space-y-4">
          <Slide label="Average value of a visit" v={i.value} min={big ? 300 : 50} max={big ? 20000 : 2000} step={big ? 100 : 10} on={set("value")} show={money} />
          <Slide label="Visits booked" v={i.visits} min={40} max={1500} step={10} on={set("visits")} show={String} />
          <Slide label="No-show rate" v={i.noShow} min={0} max={40} step={1} on={set("noShow")} show={(v) => `${v}%`} />
          <Slide label="Late cancellations" v={i.cancels} min={0} max={150} step={1} on={set("cancels")} show={String} />
          <Slide label="New enquiries" v={i.enquiries} min={0} max={800} step={5} on={set("enquiries")} show={String} />
          <Slide label="Enquiries that never book" v={i.unbooked} min={0} max={95} step={1} on={set("unbooked")} show={(v) => `${v}%`} />
        </div>
        <details className="mt-6 border-t border-line pt-4">
          <summary className="cursor-pointer text-sm font-semibold">Change what we assume about Aria</summary>
          <div className="mt-4 space-y-4">
            <Slide label="Cancelled slots she refills" v={i.fill} min={0} max={80} step={1} on={set("fill")} show={(v) => `${v}%`} />
            <Slide label="No-shows she prevents" v={i.cut} min={0} max={80} step={1} on={set("cut")} show={(v) => `${v}%`} />
            <Slide label="Lost enquiries she brings back" v={i.win} min={0} max={40} step={1} on={set("win")} show={(v) => `${v}%`} />
            <Slide label="Aria's monthly price" v={i.plan} min={big ? 2000 : 100} max={big ? 60000 : 3000} step={big ? 500 : 50} on={set("plan")} show={money} />
          </div>
        </details>
      </div>
      <div className="flex flex-col bg-plum-deep p-6 text-white sm:p-8">
        <p className="text-white/70">Could come back each month</p>
        <p className="mt-1 font-display text-5xl font-medium tabular-nums sm:text-6xl" aria-live="polite">{money(r.total)}</p>
        <dl className="mt-8 space-y-4">
          {([["Cancelled slots refilled", r.fills], ["No-shows prevented", r.shows], ["Lost enquiries brought back", r.wins]] as [string, number][]).map(([l, v]) => (
            <div key={l}>
              <div className="flex justify-between gap-4 text-sm"><dt className="text-white/80">{l}</dt><dd className="font-semibold tabular-nums">{money(v)}</dd></div>
              <div className="mt-1.5 h-1.5 rounded-full bg-white/10"><div className="h-1.5 rounded-full bg-brass transition-[width] duration-300" style={{ width: `${r.total ? (v / r.total) * 100 : 0}%` }} /></div>
            </div>
          ))}
        </dl>
        <p className="mt-auto pt-8 text-sm text-white/80">
          After Aria&apos;s {money(i.plan)}: <span className="font-semibold text-white">{money(r.net)}</span> a month
          {r.times >= 1 ? `, ${r.times.toFixed(1)} times her price.` : "."} This is an estimate from your numbers and the assumptions on the left, not a promise.
        </p>
      </div>
    </div>
  );
}

function Slide({ label, v, min, max, step, on, show }: { label: string; v: number; min: number; max: number; step: number; on: (v: number) => void; show: (v: number) => string }) {
  return (
    <label className="block">
      <span className="flex justify-between text-sm"><span>{label}</span><span className="font-semibold tabular-nums">{show(v)}</span></span>
      <input type="range" min={min} max={max} step={step} value={v} onChange={(e) => on(Number(e.target.value))} className="mt-1 w-full accent-plum" />
    </label>
  );
}
