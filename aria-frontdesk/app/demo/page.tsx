"use client";

import { useState } from "react";
import { MessageSquare, CalendarX, RefreshCw, RotateCcw, Lightbulb, Target } from "lucide-react";
import { ChatWidget } from "@/components/ChatWidget";
import { Scenario } from "@/lib/agent/types";
import { cn } from "@/lib/utils";

const scenarios: {
  id: Scenario;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  tag: string;
  desc: string;
  tryThese: string[];
  proves: string;
}[] = [
  {
    id: "patient",
    label: "Inbound patient",
    icon: MessageSquare,
    tag: "Website chat",
    desc: "A visitor lands on the clinic site after hours. Aria answers questions, handles objections and books them in — no human needed.",
    tryThese: [
      "How much is Botox?",
      "I'm not sure what I need",
      "Do fillers hurt?",
      "Book me a HydraFacial tomorrow afternoon",
    ],
    proves: "Captures and converts leads 24/7, even when your front desk is closed or busy.",
  },
  {
    id: "cancellation",
    label: "Fill a cancellation",
    icon: CalendarX,
    tag: "Outbound SMS",
    desc: "A 2pm slot just opened from a last-minute reschedule. Aria instantly texts the right lead to fill it before it goes to waste.",
    tryThese: ["Yes, hold it for me", "What's the price again?", "Can't today — another time?"],
    proves: "Turns empty, last-minute slots into paid appointments automatically.",
  },
  {
    id: "revive",
    label: "Revive a dead lead",
    icon: RefreshCw,
    tag: "Outbound SMS",
    desc: "A lead from 90 days ago never booked. Aria reaches back out with a warm, on-brand win-back offer.",
    tryThese: ["Yes please!", "What treatments do you offer?", "How much is Botox?"],
    proves: "Recovers revenue from leads you already paid to acquire but never converted.",
  },
];

export default function DemoPage() {
  const [scenario, setScenario] = useState<Scenario>("patient");
  // one reset counter per scenario, so each conversation is independent
  const [resetKeys, setResetKeys] = useState<Record<Scenario, number>>({
    patient: 0,
    cancellation: 0,
    revive: 0,
  });
  const active = scenarios.find((s) => s.id === scenario)!;

  return (
    <div className="container-x py-12">
      <div className="mx-auto max-w-2xl text-center">
        <p className="eyebrow">Live agent demo</p>
        <h1 className="mt-2 font-display text-4xl text-plum-deep">Talk to Aria yourself</h1>
        <p className="mt-3 text-muted">
          Pick a scenario and chat — exactly how a patient would. This runs on a built-in demo brain
          with sample data, no setup required.
        </p>
      </div>

      {/* scenario tabs */}
      <div className="mt-8 flex flex-wrap justify-center gap-2">
        {scenarios.map((s) => {
          const on = s.id === scenario;
          return (
            <button
              key={s.id}
              onClick={() => setScenario(s.id)}
              className={cn(
                "flex items-center gap-2 rounded-full border px-4 py-2 text-sm font-medium transition-all",
                on
                  ? "border-plum bg-plum text-cream shadow-soft"
                  : "border-line bg-ivory text-ink hover:border-champagne"
              )}
            >
              <s.icon className="h-4 w-4" />
              {s.label}
            </button>
          );
        })}
      </div>

      <div className="mt-8 grid items-start gap-8 lg:grid-cols-[1fr_0.8fr]">
        {/* chat — one widget per scenario stays mounted so switching tabs keeps each conversation */}
        <div>
          {scenarios.map((s) => (
            <div key={s.id} className={s.id === scenario ? "block" : "hidden"}>
              <ChatWidget key={`${s.id}-${resetKeys[s.id]}`} scenario={s.id} />
            </div>
          ))}
          <button
            onClick={() => setResetKeys((p) => ({ ...p, [scenario]: p[scenario] + 1 }))}
            className="mt-3 inline-flex items-center gap-2 text-sm text-muted hover:text-plum"
          >
            <RotateCcw className="h-4 w-4" /> Restart this conversation
          </button>
        </div>

        {/* explainer */}
        <aside className="space-y-5">
          <div className="card p-6">
            <span className="stat-chip bg-champagne/20 text-champagne-dark">{active.tag}</span>
            <h2 className="mt-3 font-display text-2xl text-plum-deep">{active.label}</h2>
            <p className="mt-2 text-sm leading-relaxed text-muted">{active.desc}</p>
          </div>

          <div className="card p-6">
            <p className="flex items-center gap-2 eyebrow">
              <Lightbulb className="h-4 w-4" /> Try saying
            </p>
            <ul className="mt-3 space-y-2">
              {active.tryThese.map((t) => (
                <li
                  key={t}
                  className="rounded-xl2 border border-line bg-cream px-3 py-2 text-sm text-ink"
                >
                  “{t}”
                </li>
              ))}
            </ul>
            <p className="mt-3 text-xs text-muted">
              Tip: tap the suggestion chips inside the chat to move fast.
            </p>
          </div>

          <div className="card bg-plum p-6 text-cream">
            <p className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.22em] text-champagne-light">
              <Target className="h-4 w-4" /> What this proves
            </p>
            <p className="mt-2 text-sm leading-relaxed text-cream/85">{active.proves}</p>
          </div>
        </aside>
      </div>
    </div>
  );
}
