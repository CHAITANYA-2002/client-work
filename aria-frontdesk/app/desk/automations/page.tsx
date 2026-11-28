"use client";

import { useState } from "react";
import { useDesk } from "@/components/desk/DeskShell";
import { Loading, LoadError, Switch, useAct } from "@/components/ui";
import { desk, usePoll } from "@/lib/client";
import type { AutomationKey } from "@/lib/core/types";

interface Data {
  info: Record<AutomationKey, { name: string; what: string }>;
  on: Record<AutomationKey, boolean>;
  sent: { kind: string; n: number }[];
  booked: { source: string; n: number; total: number }[];
  audience: { winback: number; recall: number };
}

const ORDER: AutomationKey[] = ["reminder24", "reminder2", "callConfirm", "fill", "missedCall", "winback", "recall", "review"];
const SENT: Partial<Record<AutomationKey, string>> = { reminder24: "reminder", callConfirm: "call", fill: "offer", missedCall: "missed", winback: "winback", recall: "recall", review: "review" };
const SRC: Partial<Record<AutomationKey, string>> = { fill: "cancellation_fill", missedCall: "missed_call", winback: "winback", recall: "recall" };

export default function AutomationsPage() {
  const d = useDesk();
  const { data, error, refresh } = usePoll<Data>(() => desk<Data>("automations"), 5000);
  const { run, busy } = useAct();
  const [size, setSize] = useState(5);
  if (!data) return error ? <LoadError error={error} retry={refresh} /> : <Loading />;
  const owner = d.session.role === "owner";
  const sent = (k: AutomationKey) => data.sent.find((s) => s.kind === SENT[k])?.n ?? 0;
  const won = (k: AutomationKey) => data.booked.find((b) => b.source === SRC[k]);

  return (
    <div className="mx-auto max-w-4xl">
      <h1 className="font-display text-3xl font-medium">Automations</h1>
      <p className="mt-1 max-w-2xl text-pencil">
        Messages Aria starts by herself. Win-back and recall stay between 9 AM and 8 PM, and anyone who replies STOP is never messaged again.
        {!owner && " Only the owner can switch these on or off."}
      </p>
      <ul className="sheet mt-5 divide-y divide-line">
        {ORDER.map((k) => {
          const w = won(k);
          const camp = k === "winback" || k === "recall" ? k : null;
          return (
            <li key={k} className="flex flex-wrap items-center gap-x-5 gap-y-3 px-5 py-4">
              <Switch
                label={data.info[k].name}
                on={data.on[k]}
                disabled={!owner || busy}
                onChange={async (v) => { await run(() => desk("toggle", { key: k, on: v }), `${data.info[k].name} is ${v ? "on" : "off"}`); await refresh(); }}
              />
              <div className="min-w-[220px] flex-1">
                <p className="font-semibold">{data.info[k].name}</p>
                <p className="text-sm text-pencil">{data.info[k].what}</p>
              </div>
              <div className="text-right text-sm tabular-nums">
                {w && w.n > 0 && <p className="font-semibold text-kept">{w.n} booked, {d.money(w.total)}</p>}
                {SENT[k] && k !== "reminder2" && <p className="text-pencil">{sent(k)} sent</p>}
              </div>
              {camp && (
                <div className="flex w-full flex-wrap items-center gap-2 rounded-lg bg-mist px-3 py-2 text-sm">
                  <span className="mr-auto">{data.audience[camp]} people are due a message</span>
                  <label className="flex items-center gap-2">Send to
                    <select className="field w-20 py-1" value={size} onChange={(e) => setSize(Number(e.target.value))}>{[3, 5, 10, 25].map((n) => <option key={n}>{n}</option>)}</select>
                  </label>
                  <button
                    className="btn-main min-h-[36px] py-1.5"
                    disabled={busy || data.audience[camp] === 0}
                    onClick={() => run(async () => {
                      const r = await desk<{ sent: number }>("campaign", { key: camp, limit: size });
                      await refresh();
                      if (r.sent === 0) throw new Error("Nobody could be messaged right now.");
                    }, "Messages sent. Replies arrive in the inbox.")}
                  >
                    Send now
                  </button>
                </div>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
