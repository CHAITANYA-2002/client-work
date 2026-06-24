# Aria — The AI Front Desk for Med Spas, Dental & Aesthetic Clinics

> A booking + lead-nurture AI agent that **books 24/7, fills cancellations, revives dead leads, and cuts no-shows** — packaged as a sales-ready demo.

This is a fully interactive product demo built to *sell* the service to clinic owners. Everything runs on sample data with **no API key required**.

---

## The business case (why a clinic buys this)

Med spas, dental and cosmetic clinics have **high lifetime value ($2k–20k/client)** and spend heavily on ads — but a busy front desk leaks money in three places:

| Leak | What happens | Aria's fix |
| --- | --- | --- |
| **Slow replies** | Leads book with whoever answers first | Instant 24/7 replies on web, SMS, IG |
| **Empty cancellations** | A $600 slot opens at 2pm, nobody fills it | Auto-offers the slot to the waitlist |
| **No-shows & dead leads** | 20% no-show, no follow-up | Confirm/reschedule + win-back campaigns |

**Pitch:** *"Filled cancellations + fewer no-shows = pure money."* The on-site ROI calculator turns that into a number for the prospect on the call.

Pricing model this demo is built around: **$1,500–3,000 setup + $500–1,000/mo**.

---

## What's in the demo

Three surfaces, matching how you'd run a sales call:

1. **Landing page (`/`)** — problem framing, the 3 money levers, channels, and a live **ROI calculator** (the closer).
2. **Live agent demo (`/demo`)** — actually chat with Aria across three scenarios:
   - **Inbound patient** — answers questions, handles objections, books 24/7.
   - **Fill a cancellation** — outbound SMS offering a freed-up slot.
   - **Revive a dead lead** — outbound win-back with a new-guest offer.
3. **Owner dashboard (`/dashboard`)** — revenue recovered, cancellations filled, no-shows prevented, leads revived, channel mix, revival funnel, today's schedule, live conversations, and active automations.

---

## Tech stack

- **Next.js 14** (App Router) + **TypeScript**
- **Tailwind CSS** (custom premium palette + Playfair/Inter)
- **Framer Motion** (micro-interactions)
- **Recharts** (dashboard charts)
- **lucide-react** (icons)

### Architecture
```
app/
  page.tsx            Landing + ROI calculator
  demo/page.tsx       Scenario switcher + chat
  dashboard/page.tsx  Owner analytics
  api/agent/route.ts  Conversation endpoint
components/           Navbar, Footer, ChatWidget, RoiCalculator, Logo
lib/
  agent/engine.ts     Deterministic NLU + booking state machine (the demo brain)
  agent/knowledge.ts  Clinic info, treatment menu, FAQ
  agent/claude.ts     Production upgrade path (Claude tool-use) — reference
  agent/types.ts      Shared types
  data/dashboard.ts   Sample analytics
```

The chat brain is a **slot-filling state machine** (treatment → date → time → name → contact → confirm) with lightweight intent detection, entity extraction (dates/times/names/contacts), objection handling and scenario-specific outbound flows. It's deterministic so a demo never breaks mid-pitch.

---

## Run it

```bash
npm install
npm run dev
```

Open <http://localhost:3000>.

---

## Going to production (the real build)

The demo is deliberately swappable into a live deployment:

1. **Swap the NLU layer** — call `respondWithClaude` (see `lib/agent/claude.ts`) instead of the offline engine. Claude handles understanding/tone; your **tools stay the source of truth** for availability and bookings, so it can't invent a slot. Recommended model: `claude-sonnet-4-6`.
2. **Connect channels** — Twilio (SMS / missed-call text-back), Meta API (Instagram/Facebook DM), a website widget.
3. **Connect the calendar/PMS** — e.g. Boulevard, Mindbody, Jane, Acuity, Dentrix — for real availability + writing bookings.
4. **Connect the CRM** — import dormant leads for win-back; log every conversation and outcome.
5. **Automations** — schedulers for confirm/reminder (24h + 2h), cancellation-fill triggers, and recall ("time for your touch-up").
6. **Compliance** — HIPAA-aware data handling, SMS opt-in/opt-out (TCPA), audit logging.

---

## Note

All patients, conversations, prices and analytics shown are **fictional sample data** for demonstration. Lumière Aesthetics is a fictional clinic.
