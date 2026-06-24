"use client";

import { useEffect, useRef, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Send, CheckCircle2, CalendarCheck, Sparkles } from "lucide-react";
import { AgentResponse, AgentState, ChatMessage, Scenario } from "@/lib/agent/types";
import { greeting, respond } from "@/lib/agent/engine";
import { addBooking, takenHoursByDate } from "@/lib/bookings";
import { cn } from "@/lib/utils";

let idc = 0;
const uid = () => `m${++idc}-${Date.now()}`;

interface BookingCard {
  treatmentLabel?: string;
  date?: string;
  time?: string;
  provider?: string;
  code?: string;
}

const scenarioMeta: Record<Scenario, { who: string; context: string }> = {
  patient: { who: "Website visitor", context: "Inbound chat on the clinic website" },
  cancellation: { who: "Jordan (texting back)", context: "Aria filling a same-day cancellation via SMS" },
  revive: { who: "Mia (texting back)", context: "Aria reviving a 90-day-old dead lead via SMS" },
};

export function ChatWidget({
  scenario,
  onBooking,
}: {
  scenario: Scenario;
  onBooking?: (card: BookingCard) => void;
}) {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [agentState, setAgentState] = useState<AgentState | null>(null);
  const [quickReplies, setQuickReplies] = useState<string[]>([]);
  const [typing, setTyping] = useState(false);
  const [input, setInput] = useState("");
  const [card, setCard] = useState<BookingCard | null>(null);
  const [busy, setBusy] = useState(false);
  const scrollRef = useRef<HTMLDivElement>(null);

  // (re)initialise whenever the scenario changes
  useEffect(() => {
    let cancelled = false;
    setMessages([]);
    setQuickReplies([]);
    setCard(null);
    setAgentState(null);
    (async () => {
      // Offline engine runs in-browser — no API route (static export).
      const data: AgentResponse = greeting(scenario);
      if (cancelled) return;
      setAgentState(data.state);
      await reveal(data.messages);
      if (cancelled) return;
      setQuickReplies(data.quickReplies ?? []);
    })();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scenario]);

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: "smooth" });
  }, [messages, typing, card]);

  async function reveal(msgs: string[]) {
    for (let i = 0; i < msgs.length; i++) {
      setTyping(true);
      await wait(Math.min(420 + msgs[i].length * 12, 1300));
      setTyping(false);
      setMessages((m) => [...m, { id: uid(), role: "assistant", text: msgs[i] }]);
      await wait(180);
    }
  }

  async function send(text: string) {
    const value = text.trim();
    if (!value || busy || !agentState) return;
    setBusy(true);
    setQuickReplies([]);
    setInput("");
    setMessages((m) => [...m, { id: uid(), role: "user", text: value }]);
    await wait(200);

    const data: AgentResponse = respond(value, agentState, takenHoursByDate());
    setAgentState(data.state);
    await reveal(data.messages);

    if (data.event?.type === "booking_confirmed") {
      const c = data.event.payload as BookingCard;
      setCard(c);
      onBooking?.(c);
      // persist so it lands on the owner calendar (/dashboard)
      addBooking(data.event.payload as Record<string, unknown>);
    }
    setQuickReplies(data.quickReplies ?? []);
    setBusy(false);
  }

  const meta = scenarioMeta[scenario];

  return (
    <div className="flex h-[640px] flex-col overflow-hidden rounded-xl3 border border-line bg-ivory shadow-lift">
      {/* header */}
      <div className="flex items-center gap-3 border-b border-line bg-plum px-5 py-4 text-cream">
        <div className="relative flex h-10 w-10 items-center justify-center rounded-full bg-champagne text-plum-deep">
          <Sparkles className="h-5 w-5" />
          <span className="absolute -bottom-0.5 -right-0.5 h-3 w-3 rounded-full border-2 border-plum bg-sage" />
        </div>
        <div className="leading-tight">
          <p className="font-display text-lg font-semibold">Aria</p>
          <p className="text-xs text-cream/70">Lumière Aesthetics · replies in ~11 sec</p>
        </div>
        <span className="ml-auto rounded-full bg-cream/10 px-3 py-1 text-[11px] font-medium text-cream/80">
          {meta.context}
        </span>
      </div>

      {/* messages */}
      <div ref={scrollRef} className="scroll-soft flex-1 space-y-3 overflow-y-auto bg-grain px-4 py-5">
        <AnimatePresence initial={false}>
          {messages.map((m) => (
            <motion.div
              key={m.id}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              className={cn("flex", m.role === "user" ? "justify-end" : "justify-start")}
            >
              <div
                className={cn(
                  "max-w-[78%] whitespace-pre-line rounded-2xl px-4 py-2.5 text-sm leading-relaxed shadow-soft",
                  m.role === "user"
                    ? "rounded-br-sm bg-plum text-cream"
                    : "rounded-bl-sm border border-line bg-ivory text-ink"
                )}
              >
                {m.text}
              </div>
            </motion.div>
          ))}
        </AnimatePresence>

        {typing && (
          <div className="flex justify-start">
            <div className="flex items-center gap-1 rounded-2xl rounded-bl-sm border border-line bg-ivory px-4 py-3 shadow-soft">
              <span className="typing-dot animate-pulse-dot" />
              <span className="typing-dot animate-pulse-dot [animation-delay:0.2s]" />
              <span className="typing-dot animate-pulse-dot [animation-delay:0.4s]" />
            </div>
          </div>
        )}

        {card && (
          <motion.div
            initial={{ opacity: 0, scale: 0.96 }}
            animate={{ opacity: 1, scale: 1 }}
            className="mx-auto w-full max-w-[88%] rounded-xl2 border border-champagne/50 bg-gradient-to-br from-champagne/10 to-rose/20 p-4 shadow-soft"
          >
            <div className="flex items-center gap-2 text-plum-deep">
              <CalendarCheck className="h-5 w-5 text-champagne-dark" />
              <p className="font-display text-base font-semibold">Appointment confirmed</p>
            </div>
            <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-1.5 text-sm">
              <Row label="Treatment" value={card.treatmentLabel} />
              <Row label="When" value={`${card.date ?? ""} ${card.time ?? ""}`} />
              <Row label="With" value={card.provider} />
              <Row label="Confirmation" value={card.code} />
            </dl>
            <div className="mt-3 flex items-center gap-1.5 text-xs text-sage">
              <CheckCircle2 className="h-4 w-4" /> Added to calendar · reminders scheduled
            </div>
          </motion.div>
        )}
      </div>

      {/* quick replies */}
      {quickReplies.length > 0 && (
        <div className="flex flex-wrap gap-2 border-t border-line bg-cream/60 px-4 py-3">
          {quickReplies.map((q) => (
            <button
              key={q}
              onClick={() => send(q)}
              disabled={busy}
              className="rounded-full border border-champagne/50 bg-ivory px-3.5 py-1.5 text-xs font-medium text-plum transition-colors hover:bg-champagne hover:text-plum-deep disabled:opacity-50"
            >
              {q}
            </button>
          ))}
        </div>
      )}

      {/* composer */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          send(input);
        }}
        className="flex items-center gap-2 border-t border-line bg-ivory px-3 py-3"
      >
        <input
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder={`Reply as ${meta.who}…`}
          className="flex-1 rounded-full border border-line bg-cream px-4 py-2.5 text-sm outline-none focus:border-champagne"
        />
        <button
          type="submit"
          disabled={busy || !input.trim()}
          className="flex h-10 w-10 items-center justify-center rounded-full bg-plum text-cream transition-colors hover:bg-plum-deep disabled:opacity-40"
          aria-label="Send"
        >
          <Send className="h-4 w-4" />
        </button>
      </form>
    </div>
  );
}

function Row({ label, value }: { label: string; value?: string }) {
  return (
    <>
      <dt className="text-muted">{label}</dt>
      <dd className="text-right font-medium text-ink">{value || "—"}</dd>
    </>
  );
}

function wait(ms: number) {
  return new Promise((r) => setTimeout(r, ms));
}
