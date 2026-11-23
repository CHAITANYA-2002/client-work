import { describe, expect, it } from "vitest";
import { newState, respond, type BrainCtx } from "../lib/agent/brain";
import type { AgentReply, AgentState, ApptLite, Region, Vertical } from "../lib/core/types";
import { buildClinic } from "../lib/packs";

// Monday 23 Nov 2026, 10:05
const NOW = { date: "2026-11-23", min: 605 };

function makeCtx(over: Partial<BrainCtx> = {}, vertical: Vertical = "medspa", region: Region = "us"): BrainCtx {
  const { cfg, services, providers } = buildClinic({ clinicName: "Test Clinic", vertical, region });
  return { cfg, services, providers, now: NOW, busy: {}, channel: "web", upcoming: [], ...over };
}

function talk(ctx: BrainCtx, lines: string[], start?: AgentState): AgentReply {
  let state = start ?? newState();
  let reply: AgentReply | undefined;
  for (const line of lines) {
    reply = respond(ctx, state, line);
    state = reply.state;
  }
  return reply!;
}

const appt = (o: Partial<ApptLite> = {}): ApptLite => ({
  id: "a1", code: "TES-4K2P", serviceId: "hydrafacial", providerId: "p3", date: "2026-11-25", startMin: 840, endMin: 900, status: "booked", ...o,
});

const patient = { id: "pt1", name: "Jordan Miles", phone: "5550101234", email: "", optedOut: false };

describe("booking", () => {
  it("books end to end", () => {
    const r = talk(makeCtx(), ["book botox tomorrow at 2pm", "Sam Lee", "555 010 1234", "yes"]);
    expect(r.actions[0]).toMatchObject({ type: "book", serviceId: "botox", date: "2026-11-24", min: 840, name: "Sam Lee", contact: "5550101234" });
  });
  it("understands everything in one line", () => {
    const r = talk(makeCtx(), ["Hi I'm Priya Nair, can I get a HydraFacial on Dec 4 at 3:30pm, my number is 555-010-7777"]);
    expect(r.state.ask).toBe("confirm");
    expect(r.state.draft).toMatchObject({ serviceId: "hydrafacial", date: "2026-12-04", min: 930, name: "Priya Nair", contact: "5550107777" });
  });
  it("accepts a half-hour and resolves a bare time to opening hours", () => {
    expect(talk(makeCtx(), ["botox tomorrow at 2:30"]).state.draft.min).toBe(870);
    expect(talk(makeCtx(), ["botox tomorrow", "4"]).state.draft.min).toBe(960);
  });
  it("offers times inside the part of day asked for", () => {
    const r = talk(makeCtx(), ["hydrafacial tomorrow afternoon"]);
    expect(r.state.ask).toBe("time");
    expect(r.quick.filter((q) => /AM|PM/.test(q)).every((q) => q.endsWith("PM"))).toBe(true);
  });
  it("never books Sunday", () => {
    const r = talk(makeCtx(), ["book botox on sunday at 2pm"]);
    expect(r.messages.join(" ")).toMatch(/closed/i);
    expect(r.state.draft.date).toBeUndefined();
  });
  it("never offers a taken slot", () => {
    const busy = { "p1|2026-11-24": [[0, 1440]] as [number, number][], "p2|2026-11-24": [[0, 1440]] as [number, number][] };
    const r = talk(makeCtx({ busy }), ["book botox tomorrow at 2pm"]);
    expect(r.messages.join(" ")).toMatch(/full/i);
    expect(r.quick).toContain("Join the waitlist");
  });
  it("suggests the closest times when one is taken", () => {
    const busy = { "p3|2026-11-24": [[840, 900]] as [number, number][] };
    const r = talk(makeCtx({ busy }), ["hydrafacial tomorrow 2pm"]);
    expect(r.messages.join(" ")).toMatch(/isn't free/);
    expect(r.quick).toContain("1:00 PM");
  });
  it("does not book the past", () => {
    expect(talk(makeCtx(), ["botox today at 9am"]).state.draft.min).toBeUndefined();
  });
  it("rejects a broken phone number", () => {
    const r = talk(makeCtx(), ["book botox tomorrow 2pm", "Sam", "12"]);
    expect(r.state.ask).toBe("contact");
    expect(r.messages[0]).toMatch(/full number/);
  });
  it("changes the treatment at the confirm step", () => {
    const r = talk(makeCtx(), ["book botox tomorrow 2pm", "Sam Lee", "5550101234", "Change something", "Different treatment", "HydraFacial"]);
    expect(r.state.draft.serviceId).toBe("hydrafacial");
  });
  it("accepts a new time while confirming", () => {
    const r = talk(makeCtx(), ["book botox tomorrow 2pm", "Sam Lee", "5550101234", "actually make it 4pm"]);
    expect(r.state.ask).toBe("confirm");
    expect(r.state.draft.min).toBe(960);
  });
  it("keeps its place after a side question", () => {
    const r = talk(makeCtx(), ["book botox tomorrow 2pm", "does it hurt?"]);
    expect(r.messages[0]).toMatch(/numbing/);
    expect(r.state.ask).toBe("name");
    expect(r.state.draft.min).toBe(840);
  });
  it("books with a named provider", () => {
    const r = talk(makeCtx(), ["botox with Dr. Carter tomorrow 2pm", "Sam", "5550101234"]);
    expect(r.state.draft.providerId).toBe("p1");
  });
  it("skips name and number on a known phone", () => {
    const r = talk(makeCtx({ channel: "sms", patient }), ["botox tomorrow 2pm"]);
    expect(r.state.ask).toBe("confirm");
  });
  it("finds the earliest slot", () => {
    const r = talk(makeCtx(), ["what's the earliest you can do a hydrafacial"]);
    expect(r.state.draft.date).toBe("2026-11-23");
    expect(r.state.ask).toBe("time");
  });
  it("shows more times and other days", () => {
    const more = talk(makeCtx(), ["hydrafacial tomorrow", "Other times"]);
    expect(more.quick.length).toBeGreaterThan(5);
    expect(talk(makeCtx(), ["hydrafacial tomorrow", "Another day"]).state.ask).toBe("date");
  });
  it("joins the waitlist", () => {
    const busy = { "p3|2026-11-24": [[0, 1440]] as [number, number][] };
    const r = talk(makeCtx({ busy }), ["hydrafacial tomorrow", "Join the waitlist", "Sam Lee", "5550101234"]);
    expect(r.actions[0]).toMatchObject({ type: "waitlist", serviceId: "hydrafacial", date: "2026-11-24", name: "Sam Lee" });
  });
});

describe("words that used to confuse v1", () => {
  it("month is not Monday, money is not Monday", () => {
    const r = talk(makeCtx(), ["Do you offer botox? I don't have much money this month"]);
    expect(r.state.draft.date).toBeUndefined();
  });
  it("give/five is not an IV drip", () => {
    expect(talk(makeCtx(), ["can you give me an appointment for five people"]).state.draft.serviceId).toBeUndefined();
  });
  it("call me Sarah is a name, not a handoff", () => {
    const r = talk(makeCtx(), ["book botox tomorrow 2pm", "call me Sarah"]);
    expect(r.state.draft.name).toBe("Sarah");
    expect(r.actions.some((a) => a.type === "handoff")).toBe(false);
  });
  it("last name is not a question about results lasting", () => {
    const r = talk(makeCtx(), ["book hydrafacial friday 3pm", "my last name is Friedman"]);
    expect(r.state.draft.name).toBe("Friedman");
    expect(r.state.draft.date).toBe("2026-11-27");
  });
  it("reads a calendar date", () => {
    expect(talk(makeCtx(), ["book hydrafacial on December 12 at 3pm"]).state.draft.date).toBe("2026-12-12");
  });
  it("yes after booking does not start another booking", () => {
    const r = talk(makeCtx(), ["book botox friday 2pm", "Sam", "5550101234", "yes", "yes"]);
    expect(r.state.mode).toBe("idle");
  });
});

describe("existing bookings", () => {
  it("cancels on a known phone after checking", () => {
    const ctx = makeCtx({ channel: "sms", patient, upcoming: [appt()] });
    expect(talk(ctx, ["I want to cancel my appointment"]).state.ask).toBe("cancel_confirm");
    expect(talk(ctx, ["I want to cancel my appointment", "Cancel it"]).actions[0]).toEqual({ type: "cancel", apptId: "a1" });
  });
  it("moves instead of cancelling", () => {
    const ctx = makeCtx({ channel: "sms", patient, upcoming: [appt()] });
    const r = talk(ctx, ["I can't make it", "Move it", "friday 11am"]);
    expect(r.actions[0]).toMatchObject({ type: "reschedule", apptId: "a1", date: "2026-11-27", min: 660 });
  });
  it("reschedules in one line", () => {
    const ctx = makeCtx({ channel: "sms", patient, upcoming: [appt()] });
    expect(talk(ctx, ["reschedule my appointment to friday 4pm"]).actions[0]).toMatchObject({ type: "reschedule", date: "2026-11-27", min: 960 });
  });
  it("asks for the code on the website, and refuses a wrong one", () => {
    expect(talk(makeCtx(), ["cancel my appointment"]).state.ask).toBe("code");
    expect(talk(makeCtx(), ["cancel my appointment", "ABC-9999"]).messages[0]).toMatch(/can't find/);
  });
  it("accepts a valid code", () => {
    const r = talk(makeCtx({ byCode: appt() }), ["cancel my appointment, code TES-4K2P"]);
    expect(r.state.ask).toBe("cancel_confirm");
  });
  it("tells you when you're booked", () => {
    const r = talk(makeCtx({ patient, upcoming: [appt()] }), ["when is my appointment?"]);
    expect(r.messages[0]).toMatch(/TES-4K2P/);
  });
  it("confirms from a reminder", () => {
    const ctx = makeCtx({ channel: "sms", patient, upcoming: [appt()] });
    const start: AgentState = { ...newState(), ask: "reminder", apptId: "a1" };
    expect(talk(ctx, ["C"], start).actions[0]).toEqual({ type: "confirm", apptId: "a1" });
    expect(talk(ctx, ["yes I'll be there"], start).actions[0]).toEqual({ type: "confirm", apptId: "a1" });
    expect(talk(ctx, ["R"], start).state.mode).toBe("reschedule");
  });
  it("handles running late", () => {
    const ctx = makeCtx({ channel: "sms", patient, upcoming: [appt({ date: NOW.date, startMin: 660 })] });
    expect(talk(ctx, ["running late, 10 mins"]).actions[0]).toMatchObject({ type: "late" });
  });
});

describe("cancellation offers", () => {
  const offer = { id: "o1", serviceId: "hydrafacial", providerId: "p3", date: NOW.date, min: 780, open: true };
  const start: AgentState = { ...newState(), ask: "offer", offerId: "o1", source: "cancellation_fill" };
  it("accepts", () => {
    expect(talk(makeCtx({ patient, channel: "sms", offer }), ["Yes please"], start).actions[0]).toEqual({ type: "offer", offerId: "o1", accept: true });
  });
  it("answers the price without losing the offer", () => {
    const r = talk(makeCtx({ patient, channel: "sms", offer }), ["how much is it again?"], { ...start, draft: { serviceId: "hydrafacial" } });
    expect(r.state.ask).toBe("offer");
    expect(r.messages[0]).toMatch(/\$199/);
  });
  it("declines, or books another day", () => {
    const ctx = makeCtx({ patient, channel: "sms", offer });
    expect(talk(ctx, ["No thanks"], start).actions[0]).toMatchObject({ accept: false });
    const r = talk(ctx, ["can't today, tomorrow?"], start);
    expect(r.state.draft.date).toBe("2026-11-24");
  });
  it("says so when the slot is gone", () => {
    const r = talk(makeCtx({ patient, channel: "sms", offer: { ...offer, open: false } }), ["yes"], start);
    expect(r.messages[0]).toMatch(/taken/);
  });
});

describe("safety and people", () => {
  it.each([
    "I had filler yesterday and my lip is turning white and very painful",
    "my face is swollen and I can't breathe",
    "bleeding won't stop after extraction",
    "treatment ke baad mera chehra bahut sooj gaya hai",
  ])("treats as urgent: %s", (line) => {
    const r = talk(makeCtx(), [line]);
    expect(r.actions[0]).toMatchObject({ type: "handoff", urgent: true });
    expect(r.messages[0]).toMatch(/911/);
  });
  it("never answers a medical question itself", () => {
    const r = talk(makeCtx(), ["I'm pregnant, is botox ok?"]);
    expect(r.trace.intent).toBe("medical_question");
    expect(r.actions[0]).toMatchObject({ type: "handoff" });
  });
  it("captures a callback number", () => {
    const r = talk(makeCtx(), ["talk to a person", "Here's my number", "9876543210"]);
    expect(r.actions[0]).toMatchObject({ type: "identify", contact: "9876543210" });
    expect(r.messages[0]).toMatch(/passed that on/);
  });
  it("respects STOP and START", () => {
    expect(talk(makeCtx({ patient }), ["STOP"]).actions[0]).toEqual({ type: "optout" });
    expect(talk(makeCtx({ patient }), ["START"]).actions[0]).toEqual({ type: "optin" });
  });
  it("says it is an AI when asked", () => {
    expect(talk(makeCtx(), ["are you a real person?"]).messages[0]).toMatch(/AI assistant/);
  });
  it("hands over after three misses, and logs the question", () => {
    const r = talk(makeCtx(), ["qwerty zxcv", "asdf ghjk", "uiop bnm"]);
    expect(r.actions.map((a) => a.type)).toEqual(expect.arrayContaining(["unanswered", "handoff"]));
  });
  it("low ratings reach a person", () => {
    const r = talk(makeCtx({ patient }), ["2, waited an hour"], { ...newState(), ask: "review" });
    expect(r.actions.map((a) => a.type)).toEqual(["rating", "handoff"]);
  });
});

describe("questions", () => {
  it("prices one treatment or all of them", () => {
    expect(talk(makeCtx(), ["how much is botox?"]).messages[0]).toMatch(/\$12 per unit/);
    expect(talk(makeCtx(), ["treatments and prices"]).messages[0]).toMatch(/HydraFacial, \$199/);
  });
  it("yes after a price starts the booking", () => {
    const r = talk(makeCtx(), ["how much is botox?", "yes please"]);
    expect(r.state.draft.serviceId).toBe("botox");
    expect(r.state.ask).toBe("date");
  });
  it("answers price and books from one message", () => {
    const r = talk(makeCtx(), ["how much is a hydrafacial and can I come friday?"]);
    expect(r.messages[0]).toMatch(/\$199/);
    expect(r.state.draft.date).toBe("2026-11-27");
  });
  it("answers hours, address, parking, policy", () => {
    expect(talk(makeCtx(), ["are you open on sunday?"]).messages[0]).toMatch(/Mon–Fri/);
    expect(talk(makeCtx(), ["where are you located?"]).messages[0]).toMatch(/Magnolia/);
    expect(talk(makeCtx(), ["is there parking"]).messages[0]).toMatch(/parking/i);
    expect(talk(makeCtx(), ["what's your cancellation policy"]).messages[0]).toMatch(/24 hours/);
  });
  it("uses what the clinic taught, singular or plural", () => {
    const c = makeCtx();
    const faqs = [...c.cfg.faqs, { id: "t1", question: "Do you sell gift cards?", keywords: ["gift", "cards"], answer: "Yes, from $50." }];
    expect(talk({ ...c, cfg: { ...c.cfg, faqs } }, ["can I buy a gift card?"]).messages[0]).toBe("Yes, from $50.");
  });
  it("handles price objections and indecision", () => {
    expect(talk(makeCtx(), ["that's too expensive"]).trace.intent).toBe("price_objection");
    expect(talk(makeCtx(), ["I'm not sure what I need"]).state.draft.serviceId).toBe("consult");
  });
});

describe("Hinglish and Hindi", () => {
  const ctx = makeCtx({}, "skin", "in");
  it("books in Hinglish", () => {
    const r = talk(ctx, ["kal 5 baje laser hair removal ka appointment chahiye", "mera naam Pooja hai", "9829012345", "haan"]);
    expect(r.actions[0]).toMatchObject({ type: "book", serviceId: "laser", date: "2026-11-24", min: 1020, name: "Pooja" });
    expect(r.messages[0]).toMatch(/Booking ho gayi/);
  });
  it("understands Devanagari", () => {
    const r = talk(ctx, ["कल शाम को फेशियल बुक करना है"]);
    expect(r.state.draft).toMatchObject({ serviceId: "hydra", date: "2026-11-24" });
    expect(r.state.lang).toBe("hi");
  });
  it("respects the afternoon break in a split shift", () => {
    const r = talk(ctx, ["kal 3 baje laser"]);
    expect(r.state.draft.min).toBeUndefined();
  });
  it("prices and cancels in Hinglish", () => {
    expect(talk(ctx, ["laser ka kitna lagega?"]).messages[0]).toMatch(/₹3,000/);
    expect(talk(ctx, ["mujhe appointment cancel karna hai"]).state.ask).toBe("code");
  });
  it("stays English when the clinic has Hinglish off", () => {
    expect(talk(makeCtx(), ["kal botox chahiye"]).state.lang).toBe("en");
  });
});

describe("dental pack", () => {
  const ctx = makeCtx({}, "dental", "us");
  it("books a toothache visit", () => {
    const r = talk(ctx, ["I have a bad toothache, can you see me today?"]);
    expect(r.state.draft).toMatchObject({ serviceId: "toothache", date: "2026-11-23" });
  });
  it("treats a knocked out tooth as urgent", () => {
    expect(talk(ctx, ["my son's tooth got knocked out"]).actions[0]).toMatchObject({ urgent: true });
  });
  it("answers insurance", () => {
    expect(talk(ctx, ["do you take insurance?"]).messages[0]).toMatch(/cover/);
  });
});

describe("found in review", () => {
  const two = [appt(), appt({ id: "a2", code: "TES-9ZZ2AB", serviceId: "botox", providerId: "p1", date: "2026-11-27", startMin: 600, endMin: 630 })];
  const sms = (over: Partial<BrainCtx> = {}) => makeCtx({ channel: "sms", patient, upcoming: [appt()], ...over });

  it("don't cancel means keep", () => {
    const r = talk(sms(), ["I need to cancel", "No, please don't cancel it"]);
    expect(r.actions).toEqual([]);
    expect(r.messages[0]).toMatch(/kept/);
  });
  it("yes to 'move or cancel?' cancels nothing", () => {
    expect(talk(sms(), ["I need to cancel", "yes"]).actions).toEqual([]);
  });
  it.each(["No problem, I'll be there", "yes can't wait!", "no worries see you then"])("a friendly reminder reply confirms: %s", (line) => {
    expect(talk(sms(), [line], { ...newState(), ask: "reminder", apptId: "a1" }).actions[0]).toEqual({ type: "confirm", apptId: "a1" });
  });
  it.each([
    ["I'm working until 5, can I book botox tomorrow at 6pm?", undefined],
    ["this is my first time, botox friday 2pm", undefined],
    ["I'm flexible, botox Friday at 2pm", undefined],
    ["Hi, I'm Priya Nair, botox friday 2pm", "Priya Nair"],
  ])("names: %s", (line, name) => {
    expect(talk(makeCtx(), [line]).state.draft.name).toBe(name);
  });
  it("a changed day is not a name, and long names are fine", () => {
    const r = talk(makeCtx(), ["botox tomorrow 2pm", "Friday instead"]);
    expect(r.state.draft.name).toBeUndefined();
    expect(r.state.draft.date).toBe("2026-11-27");
    expect(talk(makeCtx(), ["botox tomorrow 2pm", "Sai Venkata Ramana Murthy"]).state.draft.name).toBe("Sai Venkata Ramana Murthy");
  });
  it("can change the name on a known phone", () => {
    const r = talk(makeCtx({ patient, channel: "sms" }), ["botox tomorrow 2pm", "Change something", "the name", "Priya Sharma"]);
    expect(r.state.draft.name).toBe("Priya Sharma");
    expect(r.state.ask).toBe("confirm");
  });
  it("a booking request is not a rating", () => {
    const r = talk(makeCtx({ patient, channel: "sms" }), ["Can I book botox tomorrow at 2 pm?"], { ...newState(), ask: "review" });
    expect(r.actions.some((a) => a.type === "rating")).toBe(false);
    expect(r.state.draft.min).toBe(840);
  });
  it.each(["I can't see any morning times", "My acne scars are terrible, can you help?", "what is your refund policy?", "ok let me know if you have parking"])("not an alarm: %s", (line) => {
    const r = talk(makeCtx(), [line]);
    expect(["emergency", "complaint", "waitlist"]).not.toContain(r.trace.intent);
  });
  it("amounts are not dates, 'not Friday' is not Friday, dates are not phones", () => {
    expect(talk(makeCtx(), ["I want 2-3 sessions of laser"]).state.draft.date).toBeUndefined();
    expect(talk(makeCtx(), ["botox, not friday"]).state.draft.date).toBeUndefined();
    const r = talk(makeCtx({}, "skin", "in"), ["25-11-2026 11 baje laser"]);
    expect(r.state.draft.contact).toBeUndefined();
    expect(r.state.draft).toMatchObject({ date: "2026-11-25", min: 660 });
  });
  it("running 10 minutes late", () => {
    const ctx = sms({ upcoming: [appt({ date: NOW.date, startMin: 660 })] });
    expect(talk(ctx, ["running 10 minutes late"]).actions[0]).toMatchObject({ type: "late" });
  });
  it("leaves the waitlist when asked to book instead", () => {
    const r = talk(makeCtx(), ["put me on the waitlist for botox", "No, just book me Friday at 2pm", "Ann Lee", "5550101234", "yes"]);
    expect(r.actions[0]).toMatchObject({ type: "book", serviceId: "botox", date: "2026-11-27" });
  });
  it("remembers the waitlist when the treatment comes second", () => {
    const r = talk(makeCtx({ patient, channel: "sms" }), ["Can I join the waitlist?", "Botox"]);
    expect(r.actions[0]).toMatchObject({ type: "waitlist", serviceId: "botox" });
  });
  it("cancels the visit that was named", () => {
    const r = talk(sms({ upcoming: two }), ["when is my appointment", "cancel my botox", "Cancel it"]);
    expect(r.actions[0]).toEqual({ type: "cancel", apptId: "a2" });
  });
  it("picks by day when there are two", () => {
    const r = talk(sms({ upcoming: two }), ["cancel my appointment", "the friday one", "cancel it"]);
    expect(r.actions[0]).toEqual({ type: "cancel", apptId: "a2" });
  });
  it("cancelling halfway through a move cancels the visit", () => {
    const r = talk(sms(), ["reschedule", "actually just cancel it", "cancel it"]);
    expect(r.actions[0]).toEqual({ type: "cancel", apptId: "a1" });
  });
  it("moving keeps the treatment, and can overlap its own slot", () => {
    const busy = { "p3|2026-11-25": [[840, 900]] as [number, number][] };
    const r = talk(sms({ busy }), ["reschedule", "same day but 2:30pm"]);
    expect(r.actions[0]).toMatchObject({ type: "reschedule", date: "2026-11-25", min: 870 });
    const other = talk(sms({ busy }), ["reschedule", "friday 2pm for botox"]);
    expect(other.messages[0]).toMatch(/HydraFacial is now/);
  });
  it("reads Hindi digits in a phone number", () => {
    const r = talk(makeCtx({}, "skin", "in"), ["कल 5 बजे लेजर", "राधा शर्मा", "९८२९०१२३४५"]);
    expect(r.state.draft.contact).toBe("9829012345");
  });
});
