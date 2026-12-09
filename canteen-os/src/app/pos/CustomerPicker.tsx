"use client";

import { useEffect, useState } from "react";
import { useT } from "@/components/Lang";
import { Search, UserRound, WalletMinimal, X } from "lucide-react";
import { postJson, rupees } from "@/lib/client";

export type PickedCustomer = {
  id: number;
  emp_code: string;
  name: string;
  dept: string;
  kind: string;
  wallet: number;
};

type Hit = {
  id: number;
  emp_code: string;
  name: string;
  dept: string;
  kind: string;
  wallet: number;
};

export function CustomerPicker({
  value,
  onChange,
}: {
  value: PickedCustomer | null;
  onChange: (c: PickedCustomer | null) => void;
}) {
  const { t } = useT();
  const [term, setTerm] = useState("");
  const [hits, setHits] = useState<Hit[]>([]);
  const [open, setOpen] = useState(false);
  const [topping, setTopping] = useState(false);

  useEffect(() => {
    if (term.trim().length < 2) {
      setHits([]);
      return;
    }
    const t = setTimeout(async () => {
      const res = await fetch(`/api/customers?q=${encodeURIComponent(term)}`);
      if (res.ok) setHits((await res.json()).customers);
    }, 180);
    return () => clearTimeout(t);
  }, [term]);

  async function pick(hit: Hit) {
    const res = await fetch(`/api/customers/${hit.id}`);
    const extra = res.ok ? await res.json() : { wallet: hit.wallet };
    onChange({ ...hit, wallet: extra.wallet ?? hit.wallet });
    setTerm("");
    setOpen(false);
  }

  if (value) {
    return (
      <div>
        <div className="flex items-center gap-3 rounded-xl border border-leaf/30 bg-leaf-soft px-3 py-2.5">
          <span className="grid h-9 w-9 place-items-center rounded-full bg-leaf text-sm font-bold text-white">
            {value.name.slice(0, 1)}
          </span>
          <div className="min-w-0 flex-1 text-sm">
            <div className="truncate font-semibold">
              {value.name}{" "}
              <span className="font-mono text-xs text-mute">
                {value.emp_code}
              </span>
            </div>
            <div className="text-xs text-ink-2">
              {value.kind === "employee" ? (
                <>
                  {t("Wallet balance")} <b className="num">{rupees(value.wallet)}</b>
                </>
              ) : (
                value.dept
              )}
            </div>
          </div>
          {value.kind === "employee" && (
            <button
              onClick={() => setTopping((t) => !t)}
              className="flex items-center gap-1 rounded-lg border border-leaf/30 bg-card px-2 py-1 text-xs font-semibold text-leaf"
            >
              <WalletMinimal size={13} /> {t("Top up")}
            </button>
          )}
          <button
            onClick={() => onChange(null)}
            className="rounded-lg p-1.5 text-mute hover:bg-card"
            aria-label="Remove customer"
          >
            <X size={16} />
          </button>
        </div>
        {topping && (
          <TopUp
            customer={value}
            onDone={(wallet) => {
              onChange({ ...value, wallet });
              setTopping(false);
            }}
          />
        )}
      </div>
    );
  }

  return (
    <div className="relative">
      <div className="flex items-center gap-2 rounded-xl border border-line bg-card px-3">
        <UserRound size={16} className="text-mute" />
        <input
          value={term}
          onChange={(e) => {
            setTerm(e.target.value);
            setOpen(true);
          }}
          onFocus={() => setOpen(true)}
          placeholder={t("Walk-in · or search employee ID / name")}
          className="w-full bg-transparent py-2.5 text-sm outline-none"
        />
        <Search size={15} className="text-mute" />
      </div>
      {open && hits.length > 0 && (
        <ul className="absolute z-20 mt-1 max-h-72 w-full overflow-auto rounded-xl border border-line bg-card p-1 shadow-xl">
          {hits.map((h) => (
            <li key={h.id}>
              <button
                onClick={() => pick(h)}
                className="flex w-full items-center justify-between gap-2 rounded-lg px-3 py-2 text-left text-sm hover:bg-paper"
              >
                <span className="min-w-0">
                  <span className="block truncate font-semibold">{h.name}</span>
                  <span className="text-xs text-mute">
                    <span className="font-mono">{h.emp_code}</span> · {h.dept}
                  </span>
                </span>
                {h.kind === "employee" && (
                  <span className="num text-xs font-semibold text-leaf">
                    {rupees(h.wallet)}
                  </span>
                )}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function TopUp({
  customer,
  onDone,
}: {
  customer: PickedCustomer;
  onDone: (wallet: number) => void;
}) {
  const { t } = useT();
  const [amount, setAmount] = useState(500);
  const [mode, setMode] = useState<"UPI" | "Cash" | "Card">("UPI");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function save() {
    setBusy(true);
    setError(null);
    try {
      const res = await postJson<{ wallet: number }>(
        `/api/customers/${customer.id}`,
        { amount, mode },
      );
      onDone(res.wallet);
    } catch (e) {
      setError(e instanceof Error ? e.message : t("Could not top up."));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mt-2 rounded-xl border border-line bg-card p-3 text-sm">
      <div className="text-xs font-semibold text-mute">
        {t("Add money to {name}'s wallet", { name: customer.name.split(" ")[0] })}
      </div>
      <div className="mt-2 grid grid-cols-4 gap-1.5">
        {[200, 500, 1000, 2000].map((a) => (
          <button
            key={a}
            onClick={() => setAmount(a)}
            className={`num rounded-lg border py-1.5 font-semibold ${amount === a ? "border-leaf bg-leaf-soft text-leaf" : "border-line"}`}
          >
            ₹{a}
          </button>
        ))}
      </div>
      <div className="mt-2 flex items-center gap-1.5">
        <input
          type="number"
          min={10}
          max={20000}
          value={amount}
          onChange={(e) =>
            setAmount(Math.max(0, Math.round(Number(e.target.value) || 0)))
          }
          className="field num w-24 py-1.5"
          aria-label="Amount in rupees"
        />
        {(["UPI", "Cash", "Card"] as const).map((m) => (
          <button
            key={m}
            onClick={() => setMode(m)}
            className={`rounded-lg border px-2.5 py-1.5 text-xs font-semibold ${mode === m ? "border-ink bg-ink text-white" : "border-line"}`}
          >
            {t(m)}
          </button>
        ))}
      </div>
      {error && <p className="mt-2 text-xs text-chili">{error}</p>}
      <button
        onClick={save}
        disabled={busy || amount < 10 || amount > 20000}
        className="btn btn-primary mt-2 w-full py-2"
      >
        {busy ? t("Adding…") : t("Received ₹{amount} by {mode} · add to wallet", { amount, mode: t(mode) })}
      </button>
    </div>
  );
}
