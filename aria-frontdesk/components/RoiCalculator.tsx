"use client";

import { useMemo, useState } from "react";
import { motion } from "framer-motion";
import { TrendingUp, RefreshCw, CalendarX, UserCheck } from "lucide-react";
import { formatCurrency } from "@/lib/utils";

/* Recovery assumptions — conservative, and stated openly under the result. */
const FILL_RATE = 0.6; // share of cancellations Aria re-fills
const REVIVE_RATE = 0.35; // share of lost leads Aria re-books
const NOSHOW_PREVENT = 0.7; // share of no-shows prevented by reminders
const BOOK_RATE = 0.3; // share of leads that become appointments
const ARIA_COST = 800; // blended monthly cost (mid of $500–1,000)

function Slider({
  label,
  value,
  min,
  max,
  step = 1,
  onChange,
  format,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  onChange: (v: number) => void;
  format: (v: number) => string;
}) {
  return (
    <div>
      <div className="mb-1.5 flex items-center justify-between">
        <label className="text-sm font-medium text-ink">{label}</label>
        <span className="rounded-md bg-cream px-2 py-0.5 text-sm font-semibold text-plum">
          {format(value)}
        </span>
      </div>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        className="h-2 w-full cursor-pointer appearance-none rounded-full bg-line accent-champagne-dark"
      />
    </div>
  );
}

export function RoiCalculator() {
  const [avgValue, setAvgValue] = useState(600);
  const [leads, setLeads] = useState(120);
  const [noShow, setNoShow] = useState(20);
  const [cancellations, setCancellations] = useState(15);
  const [lostPct, setLostPct] = useState(30);

  const r = useMemo(() => {
    const revive = leads * (lostPct / 100) * REVIVE_RATE * avgValue;
    const fill = cancellations * FILL_RATE * avgValue;
    const appts = leads * BOOK_RATE;
    const noShowSaved = appts * (noShow / 100) * NOSHOW_PREVENT * avgValue;
    const monthly = revive + fill + noShowSaved;
    return {
      revive,
      fill,
      noShowSaved,
      monthly,
      annual: monthly * 12,
      roi: monthly / ARIA_COST,
    };
  }, [avgValue, leads, noShow, cancellations, lostPct]);

  const max = Math.max(r.revive, r.fill, r.noShowSaved, 1);
  const lines = [
    { icon: RefreshCw, label: "Revived dead leads", value: r.revive, color: "bg-champagne" },
    { icon: CalendarX, label: "Filled cancellations", value: r.fill, color: "bg-plum-soft" },
    { icon: UserCheck, label: "Prevented no-shows", value: r.noShowSaved, color: "bg-sage" },
  ];

  return (
    <div className="grid gap-6 lg:grid-cols-2">
      {/* inputs */}
      <div className="card p-6">
        <p className="eyebrow">Your numbers</p>
        <h3 className="mt-1 font-display text-2xl text-plum-deep">Tell me about your clinic</h3>
        <div className="mt-6 space-y-5">
          <Slider label="Avg. revenue per appointment" value={avgValue} min={150} max={3000} step={50} onChange={setAvgValue} format={(v) => formatCurrency(v)} />
          <Slider label="New leads per month" value={leads} min={20} max={500} step={5} onChange={setLeads} format={(v) => `${v}`} />
          <Slider label="Current no-show rate" value={noShow} min={0} max={40} onChange={setNoShow} format={(v) => `${v}%`} />
          <Slider label="Cancellations per month" value={cancellations} min={0} max={60} onChange={setCancellations} format={(v) => `${v}`} />
          <Slider label="Leads lost to slow / no follow-up" value={lostPct} min={0} max={70} onChange={setLostPct} format={(v) => `${v}%`} />
        </div>
      </div>

      {/* result */}
      <div className="card relative overflow-hidden bg-plum p-6 text-cream">
        <div className="pointer-events-none absolute -right-16 -top-16 h-48 w-48 rounded-full bg-champagne/20 blur-2xl" />
        <p className="text-xs font-semibold uppercase tracking-[0.22em] text-champagne-light">
          Estimated revenue Aria recovers
        </p>
        <div className="mt-2 flex items-end gap-3">
          <motion.span
            key={Math.round(r.monthly)}
            initial={{ opacity: 0.4, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            className="font-display text-5xl font-semibold leading-none"
          >
            {formatCurrency(r.monthly)}
          </motion.span>
          <span className="pb-1 text-cream/70">/ month</span>
        </div>
        <p className="mt-1 text-sm text-cream/70">
          ≈ {formatCurrency(r.annual)} per year recovered
        </p>

        <div className="mt-6 space-y-3">
          {lines.map((l) => (
            <div key={l.label}>
              <div className="mb-1 flex items-center justify-between text-sm">
                <span className="flex items-center gap-2 text-cream/85">
                  <l.icon className="h-4 w-4 text-champagne-light" /> {l.label}
                </span>
                <span className="font-semibold">{formatCurrency(l.value)}</span>
              </div>
              <div className="h-2 overflow-hidden rounded-full bg-cream/15">
                <motion.div
                  className={`h-full rounded-full ${l.color}`}
                  initial={{ width: 0 }}
                  animate={{ width: `${(l.value / max) * 100}%` }}
                  transition={{ duration: 0.5 }}
                />
              </div>
            </div>
          ))}
        </div>

        <div className="mt-6 flex items-center justify-between rounded-xl2 bg-cream/10 px-4 py-3">
          <span className="flex items-center gap-2 text-sm text-cream/85">
            <TrendingUp className="h-4 w-4 text-champagne-light" /> Return on Aria
          </span>
          <span className="font-display text-2xl font-semibold text-champagne-light">
            {r.roi >= 1 ? `${r.roi.toFixed(0)}×` : `${(r.roi * 100).toFixed(0)}%`}
          </span>
        </div>
        <p className="mt-3 text-[11px] leading-relaxed text-cream/55">
          Assumes Aria fills {FILL_RATE * 100}% of cancellations, re-books {REVIVE_RATE * 100}% of
          lost leads, prevents {NOSHOW_PREVENT * 100}% of no-shows, and a {ARIA_COST.toLocaleString("en-US", { style: "currency", currency: "USD" })}/mo
          plan. Adjust the sliders to match your clinic.
        </p>
      </div>
    </div>
  );
}
