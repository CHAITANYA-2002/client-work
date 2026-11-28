"use client";

import { useEffect, useState } from "react";
import { ago, desk, usePoll } from "@/lib/client";
import { addDays, fmtDate } from "@/lib/core/time";
import { cx, Empty, Loading, LoadError, Panel, useAct } from "../ui";
import { useDesk } from "./DeskShell";

interface Day {
  pays: { id: string; amount: number; method: string; by_name: string; created_at: number; number: string; patient_name: string }[];
  exps: { id: string; category: string; note: string; amount: number; method: string; day: string }[];
  byMethod: { method: string; total: number }[];
  week: { day: string; total: number }[];
}

const METHOD: Record<string, string> = { cash: "Cash", upi: "UPI", card: "Card" };
const CATEGORY = ["Medicines", "Salary", "Rent", "Electricity", "Equipment", "Marketing", "Other"] as const;

/** What came in and went out on one day, and what the cash drawer should hold. */
export function DayBook() {
  const d = useDesk();
  const [day, setDay] = useState(d.now.date);
  useEffect(() => setDay(d.now.date), [d.now.date]);
  const { data, error, refresh } = usePoll<Day>(() => desk<Day>("daybook", { day }), 6000, [day]);
  const [adding, setAdding] = useState(false);
  const { run, busy } = useAct();
  if (!data) return error ? <LoadError error={error} retry={refresh} /> : <Loading />;
  const got = data.byMethod.reduce((s, m) => s + m.total, 0);
  const spent = data.exps.reduce((s, e) => s + e.amount, 0);
  const cashIn = data.byMethod.find((m) => m.method === "cash")?.total ?? 0;
  const cashOut = data.exps.filter((e) => e.method === "cash").reduce((s, e) => s + e.amount, 0);
  const max = Math.max(1, ...data.week.map((w) => w.total));
  const today = day === d.now.date;
  const sums: [string, number][] = [["Collected", got], ["Spent", spent], ["Left over", got - spent], ["Cash that should be in the drawer", cashIn - cashOut]];
  return (
    <>
      <div className="mt-4 flex flex-wrap items-center gap-2">
        <button className="btn-line" onClick={() => setDay(addDays(day, -1))}>Day before</button>
        <p className="px-2 font-semibold">{today ? "Today" : fmtDate(day, d.cfg.locale)}</p>
        <button className="btn-line" disabled={day >= d.now.date} onClick={() => setDay(addDays(day, 1))}>Day after</button>
        {today && <button className="btn-main ml-auto" onClick={() => setAdding(true)}>Add an expense</button>}
      </div>
      <dl className="mt-4 grid grid-cols-2 gap-px overflow-hidden rounded-xl border border-line bg-line lg:grid-cols-4">
        {sums.map(([l, v]) => (
          <div key={l} className="bg-white px-4 py-4">
            <dd className={cx("font-display text-2xl font-medium tabular-nums", v < 0 && "text-lost")}>{d.money(v)}</dd>
            <dt className="text-[13px] text-pencil">{l}</dt>
          </div>
        ))}
      </dl>
      <div className="mt-5 grid gap-5 lg:grid-cols-2">
        <section className="sheet self-start overflow-hidden">
          <h2 className="border-b border-line px-4 py-3 font-semibold">Money in {data.byMethod.length > 0 && <span className="font-normal text-pencil">({data.byMethod.map((m) => `${METHOD[m.method]} ${d.money(m.total)}`).join(", ")})</span>}</h2>
          {data.pays.length === 0 ? <Empty title="No payments this day" /> : (
            <ul className="divide-y divide-line">
              {data.pays.map((p) => (
                <li key={p.id} className="flex items-center gap-3 px-4 py-2.5 text-sm">
                  <span className="min-w-0 flex-1"><span className="font-medium">{p.patient_name}</span><span className="block text-xs text-pencil">{p.number}, {METHOD[p.method]}, taken by {p.by_name}, {ago(p.created_at, d.nowMs)}</span></span>
                  <span className="font-semibold tabular-nums text-kept">{d.money(p.amount)}</span>
                </li>
              ))}
            </ul>
          )}
        </section>
        <section className="sheet self-start overflow-hidden">
          <h2 className="border-b border-line px-4 py-3 font-semibold">Money out</h2>
          {data.exps.length === 0 ? <Empty title="No expenses this day" /> : (
            <ul className="divide-y divide-line">
              {data.exps.map((e) => (
                <li key={e.id} className="flex items-center gap-3 px-4 py-2.5 text-sm">
                  <span className="min-w-0 flex-1"><span className="font-medium">{e.category}</span><span className="block text-xs text-pencil">{[e.note, METHOD[e.method]].filter(Boolean).join(", ")}</span></span>
                  <span className="font-semibold tabular-nums">{d.money(e.amount)}</span>
                  {today && <button disabled={busy} className="text-xs text-pencil underline" onClick={async () => { await run(() => desk("removeExpense", { id: e.id }), "Expense removed"); await refresh(); }}>Remove</button>}
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
      {data.week.length > 1 && (
        <section className="sheet mt-5 px-5 py-4">
          <h2 className="mb-3 font-semibold">Collected, last two weeks</h2>
          <div className="flex h-36 items-end gap-1.5">
            {data.week.map((w) => {
              const name = `${fmtDate(w.day, d.cfg.locale)}: ${d.money(w.total)}`;
              return (
                <button key={w.day} onClick={() => setDay(w.day)} title={name} aria-label={name} className="flex h-full flex-1 flex-col justify-end">
                  <span className={cx("block w-full rounded-t", w.day === day ? "bg-brass" : "bg-plum")} style={{ height: `${Math.max(3, (w.total / max) * 100)}%` }} />
                  <span className="mt-1 block text-center text-[10px] text-pencil">{Number(w.day.slice(8))}</span>
                </button>
              );
            })}
          </div>
        </section>
      )}
      {adding && <ExpensePanel onClose={() => setAdding(false)} onDone={refresh} />}
    </>
  );
}

function ExpensePanel({ onClose, onDone }: { onClose: () => void; onDone: () => void }) {
  const d = useDesk();
  const { run, busy } = useAct();
  const [f, setF] = useState({ category: "Medicines", note: "", amount: "", method: "cash" });
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!(await run(() => desk("addExpense", { ...f, amount: Math.round(Number(f.amount)) }), "Expense added"))) return;
    onDone();
    onClose();
  };
  return (
    <Panel title="Add an expense" onClose={onClose}>
      <form className="space-y-4" onSubmit={submit}>
        <label className="block"><span className="label">What for</span><select className="field" value={f.category} onChange={(e) => setF({ ...f, category: e.target.value })}>{CATEGORY.map((c) => <option key={c}>{c}</option>)}</select></label>
        <label className="block"><span className="label">Amount</span><input required type="number" min={1} className="field" value={f.amount} onChange={(e) => setF({ ...f, amount: e.target.value })} /></label>
        <label className="block"><span className="label">Note</span><input className="field" maxLength={100} value={f.note} onChange={(e) => setF({ ...f, note: e.target.value })} /></label>
        <div className="flex gap-2">{(d.cfg.region === "in" ? ["cash", "upi", "card"] : ["cash", "card"]).map((m) => <button key={m} type="button" aria-pressed={f.method === m} onClick={() => setF({ ...f, method: m })} className={f.method === m ? "btn-main" : "btn-line"}>{METHOD[m]}</button>)}</div>
        <button className="btn-main w-full" disabled={busy}>Save expense</button>
      </form>
    </Panel>
  );
}
