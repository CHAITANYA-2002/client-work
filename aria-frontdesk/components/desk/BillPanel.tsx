"use client";

import { Plus, Trash2 } from "lucide-react";
import { useState } from "react";
import { desk } from "@/lib/client";
import { cx, Panel, useAct } from "../ui";
import { useDesk } from "./DeskShell";
import type { Invoice } from "./types";

interface Who {
  patient: { id: string; name: string };
  apptId?: string;
  serviceId?: string;
  price?: number;
  token?: string | null;
  onClose: () => void;
  onChanged: () => void;
}

const METHODS = [["upi", "UPI"], ["cash", "Cash"], ["card", "Card"]] as const;

/** Make a bill, then take the money for it, in one place. */
export function BillPanel({ invoice, ...who }: Who & { invoice?: Invoice }) {
  const [inv, setInv] = useState<Invoice | null>(invoice ?? null);
  return inv ? <TakePayment {...who} inv={inv} setInv={setInv} /> : <MakeBill {...who} onMade={setInv} />;
}

const whole = (v: string, min = 0) => (v === "" ? min : Math.max(min, Math.round(Number(v) || 0)));

function MakeBill({ patient, apptId, serviceId, price, onClose, onChanged, onMade }: Who & { onMade: (i: Invoice) => void }) {
  const d = useDesk();
  const { run, busy } = useAct();
  const [lines, setLines] = useState([{ name: (serviceId && d.svc(serviceId)?.name) || "Consultation", qty: 1, price: price ?? 0 }]);
  const [discount, setDiscount] = useState(0);
  const sub = lines.reduce((s, l) => s + l.qty * l.price, 0);
  const gst = Math.round(((sub - discount) * d.cfg.site.gstPct) / 100);
  const set = (i: number, p: Partial<(typeof lines)[number]>) => setLines((l) => l.map((x, n) => (n === i ? { ...x, ...p } : x)));
  const named = (i: number, name: string) => {
    const s = d.services.find((x) => x.name === name);
    set(i, s ? { name, price: s.price } : { name });
  };
  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    void run(async () => {
      onMade(await desk<Invoice>("makeBill", { patientId: patient.id, apptId, items: lines, discount }));
      onChanged();
    }, "Bill made");
  };
  return (
    <Panel title={`Bill for ${patient.name}`} onClose={onClose}>
      <form onSubmit={submit}>
        <ul className="space-y-3">
          {lines.map((l, i) => (
            <li key={i} className="rounded-lg border border-line p-3">
              <div className="flex gap-2">
                <input aria-label="Item" required list="bill-items" className="field" value={l.name} onChange={(e) => named(i, e.target.value)} />
                {lines.length > 1 && <button type="button" aria-label="Remove line" className="rounded-lg p-2 text-pencil hover:bg-mist" onClick={() => setLines(lines.filter((_, n) => n !== i))}><Trash2 className="h-4 w-4" /></button>}
              </div>
              <div className="mt-2 grid grid-cols-2 gap-2">
                <label><span className="label">How many</span><input type="number" min={1} max={100} className="field" value={l.qty || ""} onChange={(e) => set(i, { qty: whole(e.target.value, 0) })} /></label>
                <label><span className="label">Price each</span><input type="number" min={0} className="field" value={l.price} onChange={(e) => set(i, { price: whole(e.target.value) })} /></label>
              </div>
            </li>
          ))}
        </ul>
        <datalist id="bill-items">{d.services.map((s) => <option key={s.id} value={s.name} />)}</datalist>
        <button type="button" className="btn-quiet mt-2 px-2" onClick={() => setLines([...lines, { name: "", qty: 1, price: 0 }])}><Plus className="h-4 w-4" /> Add medicine or treatment</button>
        <label className="mt-3 block"><span className="label">Discount</span><input type="number" min={0} max={sub} className="field" value={discount} onChange={(e) => setDiscount(whole(e.target.value))} /></label>
        <dl className="mt-4 space-y-1 border-t border-line pt-3 text-sm">
          <Row k="Subtotal" v={d.money(sub)} />
          {discount > 0 && <Row k="Discount" v={`- ${d.money(discount)}`} />}
          {gst > 0 && <Row k={`GST ${d.cfg.site.gstPct}%`} v={d.money(gst)} />}
          <Row k="Total" v={d.money(sub - discount + gst)} big />
        </dl>
        <button className="btn-main mt-4 w-full" disabled={busy || discount > sub || lines.some((l) => l.qty < 1)}>Make bill</button>
      </form>
    </Panel>
  );
}

function TakePayment({ patient, token, inv, setInv, onClose, onChanged }: Who & { inv: Invoice; setInv: (i: Invoice) => void }) {
  const d = useDesk();
  const { run, busy } = useAct();
  const left = inv.total - inv.paid;
  const [amount, setAmount] = useState<number | null>(null);
  const india = d.cfg.region === "in";
  const take = (method: string, label: string) =>
    run(async () => {
      setInv(await desk<Invoice>("pay", { invoiceId: inv.id, amount: amount ?? left, method }));
      setAmount(null);
      onChanged();
    }, `Taken by ${label}`);
  return (
    <Panel title={`Bill ${inv.number}`} onClose={onClose}>
      <p className="text-lg font-semibold">{patient.name}</p>
      {inv.void && <span className="tag mt-1 bg-lost-wash text-lost">Cancelled</span>}
      <dl className="mt-3 divide-y divide-line border-y border-line text-sm">
        {inv.items.map((x, i) => <Row key={i} k={`${x.name}${x.qty > 1 ? ` x ${x.qty}` : ""}`} v={d.money(x.qty * x.price)} pad />)}
        {inv.discount > 0 && <Row k="Discount" v={`- ${d.money(inv.discount)}`} pad />}
        {inv.tax > 0 && <Row k="GST" v={d.money(inv.tax)} pad />}
        <Row k="Total" v={d.money(inv.total)} big pad />
        {inv.paid > 0 && <Row k="Paid" v={d.money(inv.paid)} pad />}
      </dl>
      {left > 0 && !inv.void && (
        <div className="mt-5">
          <label className="block">
            <span className="label">Taking now (of {d.money(left)} left)</span>
            <input type="number" min={1} max={left} className="field text-lg font-semibold" value={amount ?? left} onChange={(e) => setAmount(whole(e.target.value))} />
          </label>
          <div className="mt-3 grid grid-cols-3 gap-2">
            {METHODS.filter(([m]) => m !== "upi" || india).map(([m, l]) => <button key={m} disabled={busy || (amount ?? left) < 1} className="btn-main" onClick={() => take(m, l)}>{l}</button>)}
          </div>
          <p className="mt-3 text-xs text-pencil">This writes the payment in the day book.{token && india ? " The patient's page shows a UPI code they can scan." : ""}</p>
        </div>
      )}
      {left === 0 && !inv.void && <p className="mt-5 rounded-lg bg-kept-wash px-3 py-3 text-center font-semibold text-kept">Paid in full</p>}
      <div className="mt-5 flex flex-wrap gap-2">
        {token && <a className="btn-line" href={`/m/${token}`} target="_blank" rel="noreferrer">Patient&apos;s page</a>}
        {token && <a className="btn-line" href={`/m/${token}/print?what=bill`} target="_blank" rel="noreferrer">Print</a>}
        {d.session.role === "owner" && inv.paid === 0 && !inv.void && (
          <button disabled={busy} className="btn-danger" onClick={async () => { if (await run(() => desk("voidBill", { id: inv.id }), "Bill cancelled")) { onChanged(); onClose(); } }}>Cancel bill</button>
        )}
      </div>
    </Panel>
  );
}

function Row({ k, v, big, pad }: { k: string; v: string; big?: boolean; pad?: boolean }) {
  return (
    <div className={cx("flex justify-between gap-4", pad && "py-2", big && "text-base font-semibold")}>
      <dt className={big ? "" : "text-pencil"}>{k}</dt>
      <dd className="tabular-nums">{v}</dd>
    </div>
  );
}
