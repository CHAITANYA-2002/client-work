"use client";

import { PhoneOutgoing } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { desk } from "@/lib/client";
import { addDays, fmtWhen } from "@/lib/core/time";
import { cx, useAct } from "../ui";
import { useDesk } from "./DeskShell";

export interface Risk {
  id: string;
  day: string;
  start_min: number;
  price: number;
  name: string;
  service: string;
  calls: number;
  unreachable: boolean;
}

export interface Extras {
  tasks: { id: string; title: string; who: string; due: string; done: boolean }[];
  low: { name: string; qty: number; unit: string }[];
  cash: { got: number; spent: number; due: number } | null;
}

/** The running-the-clinic side of Today: who might not come, money, jobs, stock. */
export function TodayExtras({ risk, extras, refresh }: { risk: Risk[]; extras: Extras; refresh: () => Promise<void> }) {
  const d = useDesk();
  const { run, busy } = useAct();
  const [task, setTask] = useState("");
  const atStake = risk.reduce((s, r) => s + r.price, 0);
  const soon = risk.slice(0, 4);
  const add = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!(await run(() => desk("addTask", { title: task, who: d.session.role, due: d.now.date }), "Added"))) return;
    setTask("");
    await refresh();
  };
  return (
    <>
      {risk.length > 0 && (
        <section className="sheet overflow-hidden border-brass">
          <div className="flex items-center justify-between gap-3 border-b border-line px-4 py-3">
            <h2 className="font-semibold">Not confirmed ({risk.length})</h2>
            <span className="text-sm font-semibold tabular-nums text-brass-text">{d.money(atStake)} at stake</span>
          </div>
          <ul className="divide-y divide-line">
            {soon.map((r) => (
              <li key={r.id} className="flex items-center gap-3 px-4 py-2.5 text-sm">
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-medium">{r.name}</span>
                  <span className="block truncate text-pencil first-letter:uppercase">{fmtWhen(r.day, r.start_min, d.now.date, d.cfg.locale)}, {r.service}</span>
                </span>
                {r.unreachable ? <span className="tag bg-lost-wash text-lost">Couldn&apos;t reach</span> : (
                  <button disabled={busy} className="btn-line min-h-[34px] px-2.5 py-1" onClick={async () => { await run(() => desk("callNow", { apptId: r.id }), `Aria is ringing ${r.name}`); await refresh(); }}>
                    <PhoneOutgoing className="h-4 w-4" /> Call
                  </button>
                )}
              </li>
            ))}
          </ul>
          <Link href="/desk/calls" className="block border-t border-line px-4 py-2.5 text-sm font-semibold text-plum hover:bg-mist">All calls{risk.length > soon.length ? ` and ${risk.length - soon.length} more` : ""}</Link>
        </section>
      )}

      {extras.cash && (
        <Link href="/desk/billing" className="grid grid-cols-3 divide-x divide-line rounded-xl border border-line bg-white text-center hover:border-pencil/40">
          {([["Collected today", extras.cash.got], ["Spent today", extras.cash.spent], ["Still to collect", extras.cash.due]] as [string, number][]).map(([l, v]) => (
            <div key={l} className="px-2 py-3">
              <p className={cx("font-display text-xl font-medium tabular-nums", l === "Still to collect" && v > 0 && "text-lost")}>{d.money(v)}</p>
              <p className="text-xs text-pencil">{l}</p>
            </div>
          ))}
        </Link>
      )}

      <section className="sheet">
        <h2 className="border-b border-line px-4 py-3 font-semibold">To do</h2>
        <ul className="divide-y divide-line">
          {extras.tasks.map((t) => (
            <li key={t.id} className="flex items-center gap-3 px-4 py-2 text-sm">
              <input type="checkbox" aria-label={t.title} className="h-4 w-4" checked={t.done} disabled={busy} onChange={async (e) => { await run(() => desk("doneTask", { id: t.id, done: e.target.checked })); await refresh(); }} />
              <span className={cx("flex-1", t.done && "text-pencil line-through")}>{t.title}</span>
              {!t.done && t.due < d.now.date && <span className="tag bg-lost-wash text-lost">Late</span>}
              {!t.done && t.due === addDays(d.now.date, 1) && <span className="tag bg-mist text-pencil">Tomorrow</span>}
            </li>
          ))}
        </ul>
        <form onSubmit={add} className="flex gap-2 border-t border-line px-4 py-3">
          <input className="field" aria-label="New task" placeholder="Add something to do today" maxLength={120} value={task} onChange={(e) => setTask(e.target.value)} />
          <button className="btn-line" disabled={busy || task.trim().length < 2}>Add</button>
        </form>
      </section>

      {extras.low.length > 0 && (
        <Link href="/desk/stock" className="block rounded-xl border border-lost/25 bg-white px-4 py-3 text-sm hover:bg-mist">
          <p className="font-semibold text-lost">Running low</p>
          <p className="mt-0.5 text-pencil">{extras.low.map((s) => `${s.name} (${s.qty} ${s.unit})`).join(", ")}</p>
        </Link>
      )}
    </>
  );
}
