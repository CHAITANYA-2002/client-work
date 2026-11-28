"use client";

import { Printer } from "lucide-react";
import type { ManageView } from "@/lib/server/manage";

/** The patient's token in the queue, their bill and their prescription. */
export function VisitExtras({ v, token }: { v: ManageView; token: string }) {
  return (
    <>
      {v.queue && <Queue q={v.queue} />}
      {v.bill && <Bill b={v.bill} token={token} />}
      {v.record && <Prescription r={v.record} token={token} />}
    </>
  );
}

function Queue({ q }: { q: NonNullable<ManageView["queue"]> }) {
  return (
    <section aria-label="Your token" className="mt-6 rounded-xl bg-brand px-5 py-5 text-center text-white">
      <p className="text-sm text-white/80">Your token</p>
      <p className="font-display text-7xl font-medium tabular-nums">{q.token}</p>
      <p className="mt-1 text-lg font-semibold">
        {q.inRoom ? "Please go in now" : q.ahead === 0 ? "You are next" : `${q.ahead} ${q.ahead === 1 ? "person" : "people"} before you`}
      </p>
      {q.now !== null && !q.inRoom && <p className="text-sm text-white/80">Now seeing token {q.now}</p>}
      <p className="mt-2 text-xs text-white/70">This updates by itself. Keep this page open.</p>
    </section>
  );
}

function Bill({ b, token }: { b: NonNullable<ManageView["bill"]>; token: string }) {
  return (
    <section id="bill" aria-label="Your bill" className="mt-6 rounded-xl border border-line">
      <div className="flex items-center justify-between border-b border-line px-4 py-3">
        <h2 className="font-semibold">Bill {b.number}</h2>
        <a className="flex items-center gap-1 text-sm text-pencil underline" href={`/m/${token}/print?what=bill`} target="_blank" rel="noreferrer"><Printer className="h-4 w-4" /> Print</a>
      </div>
      <dl className="divide-y divide-line px-4 text-sm">
        {b.items.map((x, i) => <div key={i} className="flex justify-between gap-4 py-2"><dt>{x.name}{x.qty > 1 ? ` x ${x.qty}` : ""}</dt><dd className="tabular-nums">{x.price}</dd></div>)}
        {b.discount && <div className="flex justify-between py-2"><dt>Discount</dt><dd className="tabular-nums">- {b.discount}</dd></div>}
        {b.tax && <div className="flex justify-between py-2"><dt>GST</dt><dd className="tabular-nums">{b.tax}</dd></div>}
        <div className="flex justify-between py-2 font-semibold"><dt>Total</dt><dd className="tabular-nums">{b.total}</dd></div>
        {b.due > 0 && b.dueText !== b.total && <div className="flex justify-between py-2 text-kept"><dt>Paid</dt><dd className="tabular-nums">{b.paid}</dd></div>}
      </dl>
      {b.due > 0 ? (
        <div className="border-t border-line px-4 py-4 text-center">
          <p className="text-lg font-semibold">To pay: {b.dueText}</p>
          {b.upi && (
            <>
              <div className="mx-auto mt-3 w-44" dangerouslySetInnerHTML={{ __html: b.upi.qr }} />
              {b.upi.sample ? (
                <p className="mt-2 rounded-lg bg-brass-wash px-3 py-2 text-sm text-brass-text">Sample QR for the demo. It takes no payment. The clinic adds its own UPI ID to make this real.</p>
              ) : (
                <>
                  <p className="mt-2 text-sm text-pencil">Scan with any UPI app, or tap below on this phone.</p>
                  <a className="btn-brand mt-3" href={b.upi.link}>Pay with UPI</a>
                </>
              )}
            </>
          )}
        </div>
      ) : (
        <p className="border-t border-line px-4 py-3 text-center font-semibold text-kept">Paid. Thank you.</p>
      )}
    </section>
  );
}

function Prescription({ r, token }: { r: NonNullable<ManageView["record"]>; token: string }) {
  return (
    <section aria-label="Your prescription" className="mt-6 rounded-xl border border-line">
      <div className="flex items-center justify-between border-b border-line px-4 py-3">
        <h2 className="font-semibold">Prescription</h2>
        <a className="flex items-center gap-1 text-sm text-pencil underline" href={`/m/${token}/print?what=rx`} target="_blank" rel="noreferrer"><Printer className="h-4 w-4" /> Print</a>
      </div>
      <div className="space-y-3 px-4 py-4 text-sm">
        {r.diagnosis && <p><span className="text-pencil">For: </span>{r.diagnosis}</p>}
        {r.meds.length > 0 && (
          <ol className="space-y-2">
            {r.meds.map((m, i) => (
              <li key={i} className="rounded-lg bg-mist px-3 py-2">
                <p className="font-semibold">{m.name}</p>
                <p className="text-pencil">{[m.dose, m.when, m.days && `for ${m.days}`].filter(Boolean).join(", ")}</p>
              </li>
            ))}
          </ol>
        )}
        {r.advice && <p className="whitespace-pre-line"><span className="text-pencil">Advice: </span>{r.advice}</p>}
        {r.tests && <p><span className="text-pencil">Tests: </span>{r.tests}</p>}
        {r.followUp && <p className="font-semibold">Come back on {r.followUp}</p>}
        <p className="border-t border-line pt-3 text-xs text-pencil">{r.doctor}{r.degrees && `, ${r.degrees}`}{r.regNo && `. Reg. no. ${r.regNo}`}</p>
      </div>
    </section>
  );
}
