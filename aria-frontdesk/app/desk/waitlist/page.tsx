"use client";

import { useDesk } from "@/components/desk/DeskShell";
import { cx, Empty, Loading, LoadError, useAct } from "@/components/ui";
import { ago, desk, usePoll } from "@/lib/client";
import { fmtDate, fmtWhen } from "@/lib/core/time";

interface Data {
  waiting: { id: string; name: string; phone: string; service_id: string; day: string | null; status: string; created_at: number }[];
  offers: { id: string; service_id: string; provider_id: string; day: string; start_min: number; price: number; status: "open" | "filled" | "expired"; name: string | null; asked: number; created_at: number }[];
}

export default function WaitlistPage() {
  const d = useDesk();
  const { data, error, refresh } = usePoll<Data>(() => desk<Data>("waitlist"), 3000);
  const { run, busy } = useAct();
  if (!data) return error ? <LoadError error={error} retry={refresh} /> : <Loading />;
  const groups = d.services.map((s) => ({ s, list: data.waiting.filter((w) => w.service_id === s.id) })).filter((g) => g.list.length > 0);
  const tone = { open: "bg-brass-wash text-brass-text", filled: "bg-kept-wash text-kept", expired: "bg-mist text-pencil" };
  const word = { open: "Offering now", filled: "Filled", expired: "Not filled" };

  return (
    <div className="mx-auto max-w-6xl">
      <h1 className="font-display text-3xl font-medium">Waitlist</h1>
      <p className="mt-1 max-w-2xl text-pencil">When a booking is cancelled or moved, Aria offers the slot to one person at a time. Each has 15 minutes before it goes to the next.</p>
      <div className="mt-5 grid gap-5 lg:grid-cols-2">
        <section>
          <h2 className="mb-2 font-semibold">Waiting ({data.waiting.length})</h2>
          {groups.length === 0 ? <div className="sheet"><Empty title="Nobody is waiting">Aria adds people here when the day they want is full. You can add someone from their patient page.</Empty></div> : (
            <div className="space-y-3">
              {groups.map(({ s, list }) => (
                <div key={s.id} className="sheet">
                  <h3 className="border-b border-line px-4 py-2 text-sm font-semibold">{s.name}</h3>
                  <ol className="divide-y divide-line">
                    {list.map((w, i) => (
                      <li key={w.id} className="flex items-center gap-3 px-4 py-2 text-sm">
                        <span className="w-5 text-right tabular-nums text-pencil">{i + 1}</span>
                        <span className="min-w-0 flex-1"><span className="font-medium">{w.name}</span> <span className="text-pencil">{w.day ? `wants ${fmtDate(w.day, d.cfg.locale)}` : `since ${ago(w.created_at, d.nowMs)}`}</span></span>
                        {w.status === "offered" && <span className="tag bg-brass-wash text-brass-text">Asked</span>}
                        <button disabled={busy} className="text-xs text-pencil underline hover:text-lost" onClick={async () => { await run(() => desk("waitRemove", { id: w.id }), `${w.name} removed`); await refresh(); }}>Remove</button>
                      </li>
                    ))}
                  </ol>
                </div>
              ))}
            </div>
          )}
        </section>
        <section className="order-first lg:order-none">
          <h2 className="mb-2 font-semibold">Freed slots</h2>
          <div className="sheet">
            {data.offers.length === 0 ? <Empty title="No cancellations yet">Cancel any upcoming booking and watch Aria refill it here.</Empty> : (
              <ul className="divide-y divide-line">
                {data.offers.map((o) => (
                  <li key={o.id} className="px-4 py-3 text-sm">
                    <p className="flex items-center justify-between gap-3">
                      <span className="font-medium">{d.svc(o.service_id)?.name}, {fmtWhen(o.day, o.start_min, d.now.date, d.cfg.locale)}</span>
                      <span className={cx("tag", tone[o.status])}>{word[o.status]}</span>
                    </p>
                    <p className="mt-0.5 text-pencil">
                      {o.status === "filled" ? `Taken by ${o.name}, ${d.money(o.price)} kept` : o.status === "open" ? `Waiting for ${o.name}` : "No one took it"}. {o.asked} asked, {ago(o.created_at, d.nowMs)}.
                    </p>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
