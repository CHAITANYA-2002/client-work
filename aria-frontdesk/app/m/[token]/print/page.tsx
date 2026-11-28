import type { Metadata } from "next";
import { PrintNow } from "@/components/site/PrintNow";
import { fmtDate } from "@/lib/core/time";
import { viewByToken, type ManageView } from "@/lib/server/manage";
import { HttpError } from "@/lib/server/rpc";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Print", robots: { index: false } };

export default async function Page({ params, searchParams }: { params: Promise<{ token: string }>; searchParams: Promise<{ what?: string }> }) {
  const { token } = await params;
  const what = (await searchParams).what === "bill" ? "bill" : "rx";
  let v: ManageView;
  try {
    v = await viewByToken(token);
  } catch (e) {
    if (!(e instanceof HttpError)) throw e;
    return <main className="wrap py-24 text-center"><h1 className="font-display text-3xl font-medium">This link no longer works</h1></main>;
  }
  const empty = what === "bill" ? !v.bill : !v.record;
  return (
    <main className="mx-auto max-w-2xl bg-white px-8 py-10 text-ink print:p-0">
      <header className="flex items-start justify-between gap-6 border-b-2 border-ink pb-4">
        <div>
          <p className="font-display text-2xl font-medium">{v.clinic.name}</p>
          <p className="text-sm">{v.clinic.address}</p>
          <p className="text-sm">{v.clinic.phone}</p>
        </div>
        {what === "rx" && v.record && (
          <div className="text-right text-sm">
            <p className="font-semibold">{v.record.doctor}</p>
            {v.record.degrees && <p>{v.record.degrees}</p>}
            {v.record.regNo && <p>Reg. no. {v.record.regNo}</p>}
          </div>
        )}
      </header>
      <p className="mt-4 flex justify-between text-sm"><span>{v.appt.service}</span><span>{fmtDate(v.appt.day, v.clinic.locale)}, code {v.appt.code}</span></p>
      {empty && <p className="mt-10 text-center">Nothing to print yet.</p>}
      {what === "bill" && v.bill && (
        <section className="mt-6">
          <h1 className="text-xl font-semibold">Bill {v.bill.number}</h1>
          <table className="mt-3 w-full text-sm">
            <tbody className="divide-y divide-line">
              {v.bill.items.map((x, i) => <tr key={i}><td className="py-1.5">{x.name}{x.qty > 1 ? ` x ${x.qty}` : ""}</td><td className="py-1.5 text-right tabular-nums">{x.price}</td></tr>)}
              {v.bill.discount && <tr><td className="py-1.5">Discount</td><td className="py-1.5 text-right tabular-nums">- {v.bill.discount}</td></tr>}
              {v.bill.tax && <tr><td className="py-1.5">GST</td><td className="py-1.5 text-right tabular-nums">{v.bill.tax}</td></tr>}
              <tr className="font-semibold"><td className="py-1.5">Total</td><td className="py-1.5 text-right tabular-nums">{v.bill.total}</td></tr>
              <tr><td className="py-1.5">Paid</td><td className="py-1.5 text-right tabular-nums">{v.bill.paid}</td></tr>
              {v.bill.due > 0 && <tr className="font-semibold"><td className="py-1.5">Still to pay</td><td className="py-1.5 text-right tabular-nums">{v.bill.dueText}</td></tr>}
            </tbody>
          </table>
        </section>
      )}
      {what === "rx" && v.record && (
        <section className="mt-6 space-y-4 text-sm">
          {v.record.complaint && <p><b>Complaint:</b> {v.record.complaint}</p>}
          {v.record.diagnosis && <p><b>Diagnosis:</b> {v.record.diagnosis}</p>}
          {v.record.meds.length > 0 && (
            <div>
              <p className="font-display text-3xl">Rx</p>
              <ol className="mt-2 list-decimal space-y-1.5 pl-6">
                {v.record.meds.map((m, i) => <li key={i}><b>{m.name}</b> {[m.dose, m.when, m.days && `for ${m.days}`].filter(Boolean).join(", ")}</li>)}
              </ol>
            </div>
          )}
          {v.record.advice && <p className="whitespace-pre-line"><b>Advice:</b> {v.record.advice}</p>}
          {v.record.tests && <p><b>Tests:</b> {v.record.tests}</p>}
          {v.record.followUp && <p><b>Follow-up:</b> {v.record.followUp}</p>}
          <p className="pt-16 text-right">Signature</p>
          {v.record.footer && <p className="border-t border-line pt-2 text-xs">{v.record.footer}</p>}
        </section>
      )}
      {!empty && <PrintNow />}
    </main>
  );
}
