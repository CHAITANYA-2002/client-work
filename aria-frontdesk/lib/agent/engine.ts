import {
  AgentResponse,
  AgentState,
  BookingDraft,
  Scenario,
} from "./types";
import { CLINIC, findFaq, findTreatment, TREATMENTS } from "./knowledge";
import { confirmationCode } from "../utils";
import { WEEK_HOURS } from "../data/dashboard";

/* ------------------------------------------------------------------ *
 * Small NLU helpers — deliberately lightweight so the demo runs       *
 * offline. In production this layer is handled by Claude with the     *
 * same booking state machine underneath.                              *
 * ------------------------------------------------------------------ */

const AFFIRM =
  /\b(yes|yep|yeah|yup|sure|ok|okay|sounds good|looks good|please|definitely|absolutely|let'?s do it|go ahead|book it|lock it( in)?|hold it|confirm|that works|that'?s right|sounds right|correct|perfect|great|do it|i do|of course)\b/i;
const DENY =
  /\b(no|nope|not now|not today|later|can'?t|cannot|another time|maybe later|i'?ll pass|pass|busy)\b/i;
const BOOK_WORDS =
  /\b(book|appointment|appt|schedule|reserve|reschedul|come in|get in|sign me up|set up|availab|opening|slot|when can)\b/i;
const PRICE_WORDS = /\b(price|cost|how much|pricing|rate|fee|expensive|charge)\b/i;
const HUMAN_WORDS =
  /\b(human|real person|speak to someone|call me|representative|front desk|manager|talk to a person)\b/i;
const OBJ_PRICE = /\b(expensive|too much|pricey|afford|out of my budget|cheaper|a lot of money)\b/i;
const OBJ_THINK =
  /\b(think about it|not sure|just looking|maybe|browsing|undecided|get back to you|do my research)\b/i;
const GREETING = /\b(hi|hello|hey|hiya|good morning|good afternoon|good evening)\b/i;

const WEEKDAYS = [
  "sunday",
  "monday",
  "tuesday",
  "wednesday",
  "thursday",
  "friday",
  "saturday",
];

function titleCase(s: string) {
  return s
    .trim()
    .split(/\s+/)
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase())
    .join(" ");
}

function fmtDate(d: Date) {
  return d.toLocaleDateString("en-US", {
    weekday: "short",
    month: "short",
    day: "numeric",
  });
}

function nextWeekday(base: Date, targetDow: number) {
  const d = new Date(base);
  let diff = (targetDow - d.getDay() + 7) % 7;
  if (diff === 0) diff = 7; // always future
  d.setDate(d.getDate() + diff);
  return d;
}

function extractDate(low: string): string | undefined {
  const base = new Date();
  if (/\btoday\b/.test(low)) return `Today (${fmtDate(base)})`;
  if (/\b(tomorrow|tmrw)\b/.test(low)) {
    const d = new Date(base);
    d.setDate(d.getDate() + 1);
    return `Tomorrow (${fmtDate(d)})`;
  }
  if (/\b(this )?weekend\b/.test(low)) return fmtDate(nextWeekday(base, 6));
  if (/\bnext week\b/.test(low)) return fmtDate(nextWeekday(base, 1));
  for (let i = 0; i < WEEKDAYS.length; i++) {
    const name = WEEKDAYS[i];
    if (low.includes(name) || low.includes(name.slice(0, 3))) {
      return fmtDate(nextWeekday(base, i));
    }
  }
  const ord = low.match(/\bthe (\d{1,2})(st|nd|rd|th)?\b/);
  if (ord) {
    const day = parseInt(ord[1], 10);
    const d = new Date(base);
    d.setDate(day);
    if (d < base) d.setMonth(d.getMonth() + 1);
    return fmtDate(d);
  }
  return undefined;
}

function extractTime(low: string): string | undefined {
  const m = low.match(/\b(1[0-2]|0?[1-9])(?::([0-5][0-9]))?\s*(am|pm)\b/);
  if (m) {
    const h = parseInt(m[1], 10);
    const min = m[2] ?? "00";
    return `${h}:${min} ${m[3].toUpperCase()}`;
  }
  if (/\bnoon\b/.test(low)) return "12:00 PM";
  if (/\bmorning\b/.test(low)) return "10:00 AM";
  if (/\bafternoon\b/.test(low)) return "2:00 PM";
  if (/\bevening\b/.test(low)) return "5:30 PM";
  const at = low.match(/\bat (\d{1,2})\b/);
  if (at) {
    const h = parseInt(at[1], 10);
    const ampm = h >= 8 && h <= 11 ? "AM" : "PM";
    return `${h}:00 ${ampm}`;
  }
  return undefined;
}

function extractName(text: string): string | undefined {
  const m = text.match(
    /(?:my name is|i am|i'?m|this is|it'?s|name'?s)\s+([a-z][a-z'.-]+(?:\s+[a-z][a-z'.-]+)?)/i
  );
  if (m) return titleCase(m[1]);
  return undefined;
}

function plausibleName(text: string): boolean {
  const t = text.trim();
  return /^[a-z][a-z'.-]*(\s+[a-z][a-z'.-]*){0,2}$/i.test(t) && t.length <= 40;
}

function extractContact(text: string): string | undefined {
  const email = text.match(/[\w.+-]+@[\w-]+\.[\w.-]+/);
  if (email) return email[0];
  const phone = text.match(/(\+?\d[\d\s().-]{7,}\d)/);
  if (phone) return phone[0].trim();
  return undefined;
}

/* ------------------------------------------------------------------ *
 * Availability — keeps Aria from offering or accepting a slot that's  *
 * already on the calendar (seeded bookings + ones made in the chat).  *
 * `taken` is a map of day-of-month -> booked hours, sent by the UI.   *
 * ------------------------------------------------------------------ */

type Taken = Record<string, number[]>;

function domFromDate(dateStr?: string): number | null {
  if (!dateStr) return null;
  const nums = dateStr.match(/\d{1,2}/g);
  return nums ? parseInt(nums[nums.length - 1], 10) : null;
}

function takenHoursFor(dateStr: string | undefined, taken?: Taken): number[] {
  const dom = domFromDate(dateStr);
  if (dom == null || !taken) return [];
  return taken[String(dom)] ?? [];
}

function slotLabel(h: number): string {
  const ampm = h < 12 ? "AM" : "PM";
  const hr = h % 12 === 0 ? 12 : h % 12;
  return `${hr}:00 ${ampm}`;
}

function weekdayOf(dateStr?: string): string | null {
  if (!dateStr) return null;
  const m = dateStr.match(/\b(Sun|Mon|Tue|Wed|Thu|Fri|Sat)\b/);
  return m ? m[1] : null;
}

/** Clinic hours as [open, close) in 24h. null = closed that day (Sundays). */
function clinicWindow(dateStr?: string): { open: number; close: number } | null {
  const wd = weekdayOf(dateStr);
  if (wd === "Sun") return null; // closed Sundays
  if (wd === "Sat") return { open: 10, close: 17 }; // Sat 10am–5pm
  return { open: 9, close: 19 }; // Mon–Fri 9am–7pm
}

/** A nicely-spread set of open hours for a day, excluding booked + out-of-hours. */
function freeSlotLabels(dateStr: string | undefined, taken?: Taken, n = 3): string[] {
  const win = clinicWindow(dateStr);
  if (!win) return [];
  const th = takenHoursFor(dateStr, taken);
  const cut = isToday(dateStr) ? new Date().getHours() : -1; // hide slots already passed today
  const inWin = (h: number) => h >= win.open && h < win.close && h > cut;
  const preferred = [10, 12, 14, 15, 17].filter((h) => WEEK_HOURS.includes(h) && inWin(h));
  const free: number[] = preferred.filter((h) => !th.includes(h));
  for (const h of WEEK_HOURS) {
    if (inWin(h) && !th.includes(h) && !free.includes(h)) free.push(h);
  }
  return Array.from(new Set(free))
    .sort((a, b) => a - b)
    .slice(0, n)
    .map(slotLabel);
}

function timeHour(timeStr?: string): number | null {
  if (!timeStr) return null;
  const m = timeStr.match(/(\d{1,2})(?::(\d{2}))?\s*(am|pm)/i);
  if (!m) return null;
  let h = parseInt(m[1], 10) % 12;
  if (/pm/i.test(m[3])) h += 12;
  return h;
}

function isTaken(dateStr: string | undefined, timeStr: string | undefined, taken?: Taken): boolean {
  const h = timeHour(timeStr);
  if (h == null) return false;
  return takenHoursFor(dateStr, taken).includes(h);
}

/** True if the time falls outside the clinic's open hours for that day. */
function outOfHours(dateStr: string | undefined, timeStr: string | undefined): boolean {
  const win = clinicWindow(dateStr);
  if (!win) return true; // closed day
  const h = timeHour(timeStr);
  if (h == null) return false;
  return h < win.open || h >= win.close;
}

function isToday(dateStr?: string): boolean {
  return !!dateStr && /^today/i.test(dateStr.trim());
}

/** True if a "today" booking is for an hour that's already passed. */
function isPastToday(dateStr: string | undefined, timeStr: string | undefined): boolean {
  if (!isToday(dateStr)) return false;
  const h = timeHour(timeStr);
  if (h == null) return false;
  return h <= new Date().getHours();
}

/* ------------------------------------------------------------------ *
 * Greeting per scenario                                               *
 * ------------------------------------------------------------------ */

export function greeting(scenario: Scenario): AgentResponse {
  const base: AgentState = {
    scenario,
    stage: scenario === "patient" ? "open" : "collecting",
    booking: {},
  };

  if (scenario === "cancellation") {
    const today = `Today (${fmtDate(new Date())})`;
    return {
      messages: [
        "Hi Jordan! It's Aria from Lumière Aesthetics ✨",
        "Quick heads-up — a 1:00 PM HydraFacial slot just opened today (someone rescheduled). You'd asked about it last week, so I wanted to offer it to you first before it goes out to the waitlist. Want me to hold it for you?",
      ],
      state: {
        ...base,
        lastIntent: "offer_slot",
        booking: {
          treatment: "hydrafacial",
          treatmentLabel: "HydraFacial",
          date: today,
          time: "1:00 PM",
          provider: "Mia Lawson, Aesthetician",
          price: 199,
        },
      },
      quickReplies: ["Yes, hold it for me", "What's the price again?", "Can't today — another time?"],
    };
  }

  if (scenario === "revive") {
    return {
      messages: [
        "Hi Mia! It's Aria from Lumière Aesthetics 💫",
        "I was reviewing our books and realized we never got you in after you reached out back in March — I'd love to make that right. As a welcome-back, new guests get 15% off their first treatment. Could I find you a time this week?",
      ],
      state: {
        ...base,
        lastIntent: "offer_book",
        booking: { offer: "15% new-guest welcome-back" },
      },
      quickReplies: ["Yes please!", "What treatments do you offer?", "How much is Botox?"],
    };
  }

  return {
    messages: [
      "Hi there! 👋 I'm Aria, the virtual concierge at Lumière Aesthetics. I can answer questions or get you booked in — even after hours. What brings you in today?",
    ],
    state: base,
    quickReplies: ["Book an appointment", "See treatments & pricing", "I'm not sure what I need"],
  };
}

/* ------------------------------------------------------------------ *
 * Slot helpers                                                        *
 * ------------------------------------------------------------------ */

function nextMissing(b: BookingDraft): keyof BookingDraft | null {
  if (!b.treatment) return "treatment";
  if (!b.date) return "date";
  if (!b.time) return "time";
  if (!b.name) return "name";
  if (!b.contact) return "contact";
  return null;
}

function applyTreatment(b: BookingDraft, id: string) {
  const tr = TREATMENTS.find((t) => t.id === id);
  if (!tr) return;
  b.treatment = tr.id;
  b.treatmentLabel = tr.label;
  b.provider = tr.provider;
  b.price = tr.priceFrom;
}

function summary(b: BookingDraft) {
  const tr = TREATMENTS.find((t) => t.id === b.treatment);
  const priceLine = tr ? `\n• Price: ${tr.priceLabel}` : "";
  const offerLine = b.offer ? `\n• Offer applied: ${b.offer} 🎉` : "";
  return `Here's what I have:\n• Treatment: ${b.treatmentLabel}\n• When: ${b.date} at ${b.time}\n• With: ${b.provider}\n• Under: ${b.name} (${b.contact})${priceLine}${offerLine}\n\nShall I lock it in?`;
}

function menuText() {
  const lines = TREATMENTS.filter((t) => t.id !== "consult")
    .slice(0, 7)
    .map((t) => `• ${t.label} — ${t.priceLabel}`)
    .join("\n");
  return `Here are some of our most-loved treatments:\n${lines}\n\nNot sure where to start? Our consultation is always free. What sounds good?`;
}

/* ------------------------------------------------------------------ *
 * Main entry                                                          *
 * ------------------------------------------------------------------ */

export function respond(input: string, prev: AgentState, taken?: Taken): AgentResponse {
  const text = input.trim();
  const low = text.toLowerCase();
  // clone state so callers stay immutable
  const state: AgentState = {
    ...prev,
    booking: { ...prev.booking },
  };
  const b = state.booking;

  /* 1. Human handoff ------------------------------------------------ */
  if (HUMAN_WORDS.test(low)) {
    state.stage = "handoff";
    state.lastIntent = "handoff";
    return {
      messages: [
        "Of course — I'll have a team member reach out personally. What's the best number or email to reach you, and I'll make sure they call you first thing?",
      ],
      state,
      event: { type: "handoff" },
      quickReplies: ["Actually, you can help", "Here's my number"],
    };
  }

  /* 1b. Start a fresh booking after one was just completed ---------- */
  if (
    prev.stage === "booked" &&
    (BOOK_WORDS.test(low) || /\b(another|second|add|more|also)\b/.test(low) || !!findTreatment(low))
  ) {
    // keep the guest's details, clear the appointment specifics
    b.treatment = b.treatmentLabel = b.provider = b.price = b.date = b.time = b.offer = undefined;
    state.stage = "collecting";
  }

  /* 2. Confirmation stage ------------------------------------------- */
  if (state.stage === "confirm") {
    if (AFFIRM.test(low) && !DENY.test(low)) {
      const code = confirmationCode();
      state.stage = "booked";
      state.lastIntent = "booked";
      return {
        messages: [
          `Done! 🎉 You're booked for a ${b.treatmentLabel} on ${b.date} at ${b.time} with ${b.provider}.`,
          `Your confirmation is ${code}. I've texted ${b.name} the details and I'll send a reminder the day before — plus a quick confirm the morning of, so nothing slips through the cracks.`,
          "Looking forward to pampering you at Lumière! Anything else I can take care of?",
        ],
        state,
        event: {
          type: "booking_confirmed",
          payload: { ...b, code },
        },
        quickReplies: ["That's all, thanks!", "Add a second treatment"],
      };
    }
    if (DENY.test(low) || /\bchange|edit|different|wrong\b/.test(low)) {
      // let them adjust the time first (most common)
      b.time = undefined;
      state.stage = "collecting";
      state.lastIntent = "ask_time";
      return {
        messages: ["No problem — what would you like to change? Just tell me a new day or time and I'll update it."],
        state,
        quickReplies: ["Tomorrow at 10am", "Friday afternoon", "Pick a different treatment"],
      };
    }
  }

  /* 2b. Polite close (when not mid-booking) ------------------------- */
  if (
    /\b(thank|thanks|that'?s all|nothing else|all good|we'?re good|no thanks|bye|goodbye)\b/.test(low) &&
    state.stage !== "collecting" &&
    state.stage !== "confirm"
  ) {
    state.lastIntent = "closing";
    return {
      messages: [
        "You're so welcome! 💛 Have a beautiful day — we can't wait to pamper you at Lumière. I'm right here if you need anything at all.",
      ],
      state,
    };
  }

  /* 3. Entity extraction & merge ------------------------------------ */
  const tr = findTreatment(low);
  if (tr) {
    // Honor an explicit treatment choice — when there's none yet, when we just
    // asked, or when the guest clearly selects one (e.g. "book a consult").
    const selecting =
      !b.treatment ||
      state.lastIntent === "ask_treatment" ||
      BOOK_WORDS.test(low) ||
      /consult/.test(low);
    if (selecting) applyTreatment(b, tr.id);
  }
  const d = extractDate(low);
  if (d) b.date = d;
  const tm = extractTime(low);
  if (tm) b.time = tm;

  let name = extractName(text);
  if (
    !name &&
    state.lastIntent === "ask_name" &&
    plausibleName(text) &&
    !PRICE_WORDS.test(low) &&
    !AFFIRM.test(low) &&
    !DENY.test(low) &&
    !BOOK_WORDS.test(low) &&
    !HUMAN_WORDS.test(low) &&
    !findTreatment(low) &&
    !findFaq(low) &&
    !text.includes("?")
  ) {
    name = titleCase(text);
  }
  if (name && !b.name) b.name = name;

  let contact = extractContact(text);
  if (!contact && state.lastIntent === "ask_contact" && /\d/.test(text)) {
    contact = text.trim();
  }
  if (contact && !b.contact) b.contact = contact;

  const affirm = AFFIRM.test(low) && !DENY.test(low);
  const offeredBooking = state.lastIntent === "offer_book" || state.lastIntent === "offer_slot";

  /* 3b. Closed day & "give me another time" ------------------------- */
  if (d && clinicWindow(d) === null) {
    b.date = undefined;
    b.time = undefined;
    state.stage = "collecting";
    state.lastIntent = "ask_date";
    return {
      messages: [`Ah, we're closed on Sundays — our hours are ${CLINIC.hours}. What other day works for you?`],
      state,
      quickReplies: ["Tomorrow", "This weekend", "Next week"],
    };
  }
  // declined a pending slot ("can't today", "another time", "no") while a slot was on the table
  if (
    DENY.test(low) &&
    !affirm &&
    !tm &&
    prev.booking.time &&
    state.stage === "collecting" &&
    ["offer_slot", "offer_book", "ask_time"].includes(prev.lastIntent ?? "")
  ) {
    // honor a genuinely different day if they named one; otherwise start the day over
    if (d && d !== prev.booking.date) {
      b.date = d;
      b.time = undefined;
      state.lastIntent = "ask_time";
      const free = freeSlotLabels(b.date, taken);
      if (free.length) {
        return { messages: [`Sure — here's what's open on ${b.date}:`], state, quickReplies: free };
      }
      b.date = undefined;
      state.lastIntent = "ask_date";
      return {
        messages: [`Sure — that day's actually full. What other day works for you?`],
        state,
        quickReplies: ["Tomorrow", "This weekend", "Next week"],
      };
    }
    b.date = undefined;
    b.time = undefined;
    state.lastIntent = "ask_date";
    return {
      messages: ["No problem at all — what day works better for you?"],
      state,
      quickReplies: ["Tomorrow", "This weekend", "Next week"],
    };
  }

  /* 4. Objections (handled before pushing the booking) -------------- */
  if (OBJ_PRICE.test(low)) {
    state.lastIntent = "offer_book";
    return {
      messages: [
        "Totally understand — investing in yourself should feel good, not stressful.",
        `Two things that help: ${CLINIC.financing} And as a new guest, you'd get ${CLINIC.firstTimeOffer}`,
        "Would a free consultation be a nice no-pressure start? I can also recommend the best-value option for your goals.",
      ],
      state,
      quickReplies: ["Book a free consult", "Tell me about financing", "What's your most popular?"],
    };
  }
  if (OBJ_THINK.test(low) && !BOOK_WORDS.test(low)) {
    state.lastIntent = "offer_book";
    return {
      messages: [
        "Absolutely no pressure at all 💛 Take all the time you need.",
        "If it helps, I can pencil in a tentative spot (free to move or cancel) so you have it if you decide — or send you a few before-and-afters. What's easier?",
      ],
      state,
      quickReplies: ["Hold a tentative spot", "Send me info", "Actually, let's book"],
    };
  }

  /* 5. Pure pricing / info questions -------------------------------- */
  if (PRICE_WORDS.test(low) && !BOOK_WORDS.test(low) && !affirm) {
    // answer for the treatment mentioned, or the one already in progress
    const ctx = tr ?? (b.treatment ? TREATMENTS.find((t) => t.id === b.treatment) : undefined);
    if (ctx) {
      state.lastIntent = "offer_book";
      return {
        messages: [
          `Our ${ctx.label} is ${ctx.priceLabel}. ${ctx.blurb}`,
          `Downtime: ${ctx.downtime} Would you like me to find you a time?`,
        ],
        state,
        quickReplies: [`Book ${ctx.label.split(" /")[0]}`, "See full menu", "Is it painful?"],
      };
    }
    state.lastIntent = "offer_book";
    return {
      messages: [menuText()],
      state,
      quickReplies: ["Book an appointment", "Free consultation", "How much is Botox?"],
    };
  }

  const faq = findFaq(low);
  if (faq && !BOOK_WORDS.test(low) && !affirm) {
    state.lastIntent = "offer_book";
    return {
      messages: [faq.answer, "Anything else I can answer — or shall I get you booked in?"],
      state,
      quickReplies: ["Book now", "See treatments", "Talk to a person"],
    };
  }

  /* 6. Greeting / menu when idle ------------------------------------ */
  if (GREETING.test(low) && state.stage === "open" && !tr) {
    state.lastIntent = "greeted";
    return {
      messages: ["Hi! Lovely to meet you 😊 Are you looking to book something specific, or would you like to see what we offer?"],
      state,
      quickReplies: ["Book an appointment", "See treatments & pricing", "I'm not sure what I need"],
    };
  }

  if (/(see treatments|menu|what.*offer|services|options|treatments)/.test(low) && !BOOK_WORDS.test(low)) {
    state.lastIntent = "offer_book";
    return {
      messages: [menuText()],
      state,
      quickReplies: ["Book Botox", "Book a HydraFacial", "Free consultation"],
    };
  }

  if (/(not sure|don'?t know|help me decide|recommend|what should)/.test(low)) {
    applyTreatment(b, "consult");
    state.stage = "collecting";
    state.lastIntent = "ask_date";
    return {
      messages: [
        "That's exactly what our complimentary consultation is for — a quick, no-pressure chat to map out the best plan for your goals (and pricing) with Dr. Carter.",
        "It's free and takes about 20 minutes. What day works for you this week?",
      ],
      state,
      quickReplies: ["Tomorrow", "This weekend", "Next week"],
    };
  }

  /* 7. Booking flow ------------------------------------------------- */
  const slotJustFilled = !!d || !!tm || (tr && state.stage !== "open");
  const wantsBook =
    state.stage === "collecting" ||
    state.stage === "confirm" ||
    BOOK_WORDS.test(low) ||
    (affirm && offeredBooking) ||
    slotJustFilled;

  if (wantsBook) {
    state.stage = "collecting";

    // guard 1 — never book a day we're closed
    if (b.date && clinicWindow(b.date) === null) {
      b.date = undefined;
      b.time = undefined;
      state.lastIntent = "ask_date";
      return {
        messages: [`We're closed on Sundays — our hours are ${CLINIC.hours}. What other day works for you?`],
        state,
        quickReplies: ["Tomorrow", "This weekend", "Next week"],
      };
    }
    // guard 2 — never book outside clinic hours
    if (b.date && b.time && outOfHours(b.date, b.time)) {
      const attempted = b.time;
      const free = freeSlotLabels(b.date, taken);
      b.time = undefined;
      state.lastIntent = "ask_time";
      return {
        messages: [
          `We're not open at ${attempted} that day — our hours are ${CLINIC.hours}.`,
          free.length ? "Here's a time that works:" : "What other day works for you?",
        ],
        state,
        quickReplies: free.length ? free : ["Tomorrow", "This weekend", "Next week"],
      };
    }
    // guard 2b — never book a time that already passed today
    if (b.date && b.time && isPastToday(b.date, b.time)) {
      const attempted = b.time;
      const free = freeSlotLabels(b.date, taken);
      b.time = undefined;
      state.lastIntent = "ask_time";
      return {
        messages: [
          `${attempted} has already passed today — I wouldn't want to book you in the past!`,
          free.length ? "Here's what's still open today:" : "Want me to look at tomorrow instead?",
        ],
        state,
        quickReplies: free.length ? free : ["Tomorrow", "This weekend", "Next week"],
      };
    }
    // guard 3 — never offer or accept a slot that's already booked
    if (b.date && b.time && isTaken(b.date, b.time, taken)) {
      const attempted = b.time;
      const free = freeSlotLabels(b.date, taken);
      b.time = undefined;
      state.lastIntent = "ask_time";
      if (free.length === 0) {
        const full = b.date;
        b.date = undefined;
        state.lastIntent = "ask_date";
        return {
          messages: [`Ah — ${attempted} on ${full} is already taken, and I'd never double-book you. That day's actually full now — what other day works?`],
          state,
          quickReplies: ["Tomorrow", "This weekend", "Next week"],
        };
      }
      return {
        messages: [`Ah — ${attempted} on ${b.date} is already booked, and I'd never double-book you. Here's what's genuinely open:`],
        state,
        quickReplies: free,
      };
    }

    const missing = nextMissing(b);

    if (missing === "treatment") {
      state.lastIntent = "ask_treatment";
      return {
        messages: ["Wonderful — I'd love to get you in. Which treatment were you interested in? (Or I can book a free consultation if you'd like a recommendation.)"],
        state,
        quickReplies: ["Botox", "HydraFacial", "Lip Filler", "Free consultation"],
      };
    }
    if (missing === "date") {
      state.lastIntent = "ask_date";
      return {
        messages: [`Great choice — ${b.treatmentLabel} it is. What day works best for you?`],
        state,
        quickReplies: ["Today", "Tomorrow", "This weekend"],
      };
    }
    if (missing === "time") {
      const free = freeSlotLabels(b.date, taken);
      if (free.length === 0) {
        const full = b.date;
        b.date = undefined;
        state.lastIntent = "ask_date";
        return {
          messages: [`Hmm — ${full} is fully booked, and I'd never squeeze you into a taken slot. What other day works for you?`],
          state,
          quickReplies: ["Tomorrow", "This weekend", "Next week"],
        };
      }
      state.lastIntent = "ask_time";
      return {
        messages: [`Perfect, ${b.date}. Here are the openings I have — which works best?`],
        state,
        quickReplies: free,
      };
    }
    if (missing === "name") {
      state.lastIntent = "ask_name";
      return {
        messages: [`Lovely — ${b.date} at ${b.time} is available. And what name should I put it under?`],
        state,
      };
    }
    if (missing === "contact") {
      state.lastIntent = "ask_contact";
      return {
        messages: [`Thanks, ${b.name?.split(" ")[0]}! Last thing — what's the best mobile number or email for your confirmation and reminders?`],
        state,
      };
    }

    // everything collected → confirm
    state.stage = "confirm";
    state.lastIntent = "confirm";
    return {
      messages: [summary(b)],
      state,
      quickReplies: ["Yes, confirm", "Change the time"],
    };
  }

  /* 8. Affirm with nothing pending — gently guide to booking -------- */
  if (affirm) {
    state.stage = "collecting";
    state.lastIntent = "ask_treatment";
    return {
      messages: ["Wonderful! Which treatment can I book for you — or would a free consultation be the best start?"],
      state,
      quickReplies: ["Botox", "HydraFacial", "Free consultation"],
    };
  }

  /* 9. Fallback ----------------------------------------------------- */
  state.lastIntent = "fallback";
  return {
    messages: [
      "I want to make sure I help with the right thing 💛 I can share treatment info and pricing, or book you in (even right now). What would you like to do?",
    ],
    state,
    quickReplies: ["Book an appointment", "See treatments & pricing", "Talk to a person"],
  };
}
