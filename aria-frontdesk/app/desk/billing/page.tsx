"use client";

import { useEffect, useState } from "react";
import { BillPanel } from "@/components/desk/BillPanel";
import { DayBook } from "@/components/desk/DayBook";
import { useDesk } from "@/components/desk/DeskShell";
import type { Invoice, QueueRow } from "@/components/desk/types";
import { cx, Empty, Loading, LoadError } from "@/components/ui";
import { desk, usePoll } from "@/lib/client";
import { fmtDate } from "@/lib/core/time";

interface Bills {
  rows: Invoice[];
  unbilled: QueueRow[];
  due: number;
  dueCount: number;
}

const FILTERS = [["today", "Today"], ["due", "Not fully paid"], ["all", "All bills"]] as const;

export default function BillingPage() {
  const [tab, setTab] = useState<"bills" | "day">("bills");
  return (
    <div className="mx-auto max-w-6xl">
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="mr-auto font-display text-3xl font-medium">Billing</h1>
        <div className="flex rounded-lg border border-line bg-white p-0.5">
          {([["bills", "Bills"], ["day", "Day book"]] as const).map(([k, l]) => <button key={k} aria-pressed={tab === k} onClick={() => setTab(k)} className={cx("rounded-md px-4 py-1.5 text-sm font-semibold", tab === k ? "bg-plum text-white" : "text-pencil")}>{l}</button>)}
        </div>
      </div>
      {tab === "bills" ? <BillsTab /> : <DayBook />}
    </div>
  );
}

function BillsTab() {
  const d = useDesk();
  const [filter, setFilter] = useState<(typeof FILTERS)[number][0]>("today");
  const [search, setSearch] = useState("");
  const [query, setQuery] = useState("");
  useEffect(() => {
    const t = setTimeout(() => setQuery(search.trim()), 350);
    return () => clearTimeout(t);
  }, [search]);
  const { data, error, refresh } = usePoll<Bills>(() => desk<Bills>("bills", { filter, search: query }), 5000, [filter, query]);
  const [open, setOpen] = useState<Invoice | null>(null);
  const [make, setMake] = useState<QueueRow | null>(null);
  return (
    <>
      {data && <p className="mt-1 text-pencil">{data.dueCount === 0 ? "Nobody owes anything." : `${d.money(data.due)} still to collect on ${data.dueCount} ${data.dueCount === 1 ? "bill" : "bills"}.`}</p>}
      {data && data.unbilled.length > 0 && (
        <section className="mt-5 rounded-xl border border-brass bg-brass-wash">
          <h2 className="px-4 pt-3 font-semibold">Came today, not billed yet</h2>
          <ul className="divide-y divide-brass/30">
            {data.unbilled.map((r) => (
              <li key={r.id} className="flex items-center gap-3 px-4 py-2.5 text-sm">
                <span className="min-w-0 flex-1"><span className="font-medium">{r.patient_name}</span> <span className="text-brass-text">{d.svc(r.service_id)?.name}</span></span>
                <span className="font-semibold tabular-nums">{d.money(r.price)}</span>
                <button className="btn-main min-h-[34px] px-3 py-1" onClick={() => setMake(r)}>Make bill</button>
              </li>
            ))}
          </ul>
        </section>
      )}
      <div className="mt-5 flex flex-wrap items-center gap-2">
        {FILTERS.map(([k, l]) => <button key={k} aria-pressed={filter === k} onClick={() => setFilter(k)} className={cx("rounded-lg px-3 py-1.5 text-sm font-semibold", filter === k ? "bg-plum text-white" : "bg-white text-pencil ring-1 ring-line")}>{l}</button>)}
        <input className="field ml-auto max-w-xs" placeholder="Search name or bill number" aria-label="Search bills" value={search} onChange={(e) => setSearch(e.target.value)} />
      </div>
      <div className="sheet mt-4 overflow-x-auto">
        {!data ? (error ? <LoadError error={error} retry={refresh} /> : <Loading />) : data.rows.length === 0 ? <Empty title="No bills here">Make one from the queue when a visit is done.</Empty> : (
          <table className="w-full min-w-[560px] text-left text-sm">
            <thead className="border-b border-line text-pencil"><tr>{["Bill", "Patient", "For", "Total", "Left to pay"].map((h) => <th key={h} className="px-4 py-2.5 font-medium">{h}</th>)}</tr></thead>
            <tbody className="divide-y divide-line">
              {data.rows.map((i) => (
                <tr key={i.id} className={cx("cursor-pointer hover:bg-mist", i.void && "opacity-50")} onClick={() => setOpen(i)}>
                  <td className="px-4 py-2.5">
                    <button className="font-semibold hover:underline" onClick={(e) => { e.stopPropagation(); setOpen(i); }}>{i.number}</button>
                    <span className="block text-xs text-pencil">{fmtDate(i.day, d.cfg.locale)}</span>
                  </td>
                  <td className="px-4 py-2.5">{i.patient_name}</td>
                  <td className="max-w-[240px] truncate px-4 py-2.5 text-pencil">{i.items.map((x) => x.name).join(", ")}</td>
                  <td className="px-4 py-2.5 tabular-nums">{d.money(i.total)}</td>
                  <td className="px-4 py-2.5">{i.void ? <span className="tag bg-mist text-pencil">Cancelled</span> : i.paid >= i.total ? <span className="tag bg-kept-wash text-kept">Paid</span> : <span className="font-semibold tabular-nums text-lost">{d.money(i.total - i.paid)}</span>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
      {open && <BillPanel key={open.id} patient={{ id: open.patient_id, name: open.patient_name ?? "Patient" }} invoice={open} token={open.token} onClose={() => setOpen(null)} onChanged={refresh} />}
      {make && <BillPanel patient={{ id: make.patient_id, name: make.patient_name }} apptId={make.id} serviceId={make.service_id} price={make.price} token={make.token} onClose={() => setMake(null)} onChanged={refresh} />}
    </>
  );
}
