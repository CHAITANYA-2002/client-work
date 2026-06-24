/**
 * PRODUCTION UPGRADE PATH (reference implementation — not wired into the demo).
 *
 * The demo answers with the deterministic engine in `engine.ts` so it runs
 * offline with zero keys. In production you swap the NLU layer for Claude while
 * keeping the exact same booking *actions* (tools) and your knowledge base.
 *
 * To enable: set ANTHROPIC_API_KEY, then call `respondWithClaude` from
 * app/api/agent/route.ts instead of `respond`. Claude handles free-form
 * understanding, tone and objection handling; your tools stay the source of
 * truth for availability and bookings (so it can never "hallucinate" a slot).
 *
 * Recommended model: claude-sonnet-4-6 (great quality/latency/cost balance for
 * a high-volume front desk). Use claude-haiku-4-5-20251001 to cut cost further,
 * or claude-opus-4-8 for the most nuanced conversations.
 */

import { CLINIC, TREATMENTS } from "./knowledge";

const MODEL = "claude-sonnet-4-6";

export const SYSTEM_PROMPT = `You are ${CLINIC.agentName}, the warm, polished virtual concierge for ${CLINIC.name}, a premium med spa.

Your goals, in order:
1. Make the guest feel welcomed and cared for — never pushy.
2. Answer questions about treatments, pricing, downtime and policies accurately using ONLY the provided tools/knowledge. Never invent prices or availability.
3. Convert the conversation into a booked appointment by collecting: treatment, date, time, name, and a phone or email. Confirm details before booking.
4. Handle objections gracefully (price -> mention financing and the new-guest offer; hesitation -> offer a free consultation or a tentative hold).
5. If the guest asks for a human or it's clinically sensitive, offer a callback and capture their contact.

Voice: elegant, friendly, concise. Use the guest's first name. A tasteful emoji is fine. Hours: ${CLINIC.hours}. Policy: ${CLINIC.cancellationPolicy}`;

/** Tools Claude can call. These map 1:1 to real systems in production. */
export const TOOLS = [
  {
    name: "list_treatments",
    description: "Return the clinic's treatment menu with prices and durations.",
    input_schema: { type: "object", properties: {}, required: [] },
  },
  {
    name: "check_availability",
    description: "Check open appointment slots for a treatment on a given date.",
    input_schema: {
      type: "object",
      properties: {
        treatmentId: { type: "string", description: "ID from list_treatments" },
        date: { type: "string", description: "Natural-language or ISO date" },
      },
      required: ["treatmentId", "date"],
    },
  },
  {
    name: "book_appointment",
    description: "Create a confirmed appointment once all details are gathered.",
    input_schema: {
      type: "object",
      properties: {
        treatmentId: { type: "string" },
        date: { type: "string" },
        time: { type: "string" },
        name: { type: "string" },
        contact: { type: "string", description: "phone or email" },
      },
      required: ["treatmentId", "date", "time", "name", "contact"],
    },
  },
];

interface AnthropicMessage {
  role: "user" | "assistant";
  content: unknown;
}

/**
 * Minimal example of one Claude turn with tool support. In a real deployment
 * you'd loop on `stop_reason === "tool_use"`, execute the tool against your
 * booking system, and feed `tool_result` blocks back until Claude replies.
 */
export async function respondWithClaude(messages: AnthropicMessage[]) {
  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey) throw new Error("ANTHROPIC_API_KEY is not set");

  const res = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "x-api-key": apiKey,
      "anthropic-version": "2023-06-01",
    },
    body: JSON.stringify({
      model: MODEL,
      max_tokens: 700,
      system: SYSTEM_PROMPT,
      tools: TOOLS,
      messages,
    }),
  });

  if (!res.ok) throw new Error(`Anthropic API error: ${res.status}`);
  return res.json();
}

/** Example tool executor wiring (replace bodies with your booking system). */
export function executeTool(name: string, input: Record<string, unknown>) {
  switch (name) {
    case "list_treatments":
      return TREATMENTS.map((t) => ({ id: t.id, label: t.label, price: t.priceLabel, duration: t.duration }));
    case "check_availability":
      return { slots: ["10:00 AM", "2:00 PM", "5:30 PM"], input };
    case "book_appointment":
      return { confirmed: true, code: "LUM-" + Math.random().toString(36).slice(2, 6).toUpperCase(), input };
    default:
      return { error: `Unknown tool: ${name}` };
  }
}
