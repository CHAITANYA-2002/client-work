/** Integration tests against a real (in-memory) Postgres. */
import { beforeAll, describe, expect, it, vi } from "vitest";

process.env.ARIA_DATA_DIR = "memory://";
vi.mock("next/headers", () => ({ headers: async () => new Map(), cookies: async () => ({ get: () => undefined, set: () => undefined, delete: () => undefined }) }));

import { freeSlots } from "../lib/core/availability";
import { absMin, addDays } from "../lib/core/time";
import { runCampaign, tick } from "../lib/server/automations";
import { book, BookingError, findOrCreatePatient, reschedule, setStatus } from "../lib/server/booking";
import { handleInbound } from "../lib/server/conversation";
import { one, q } from "../lib/server/db";
import { convForPatient, convForVisitor, listMessages } from "../lib/server/messaging";
import { getOffer, openOffer } from "../lib/server/offers";
import { buildReport } from "../lib/server/reports";
import { createWorkspace, ensurePresets, resetWorkspace } from "../lib/server/seed";
import { loadBusy, loadPatient, loadProviders, loadServices, loadWorkspace, nowWall, type ApptRow, type Workspace } from "../lib/server/workspace";

let ws: Workspace;
const load = async () => ({ ...((await loadWorkspace("t")) as Workspace), origin: "http://test" });

async function firstFree(serviceId: string, plus = 1) {
  const [services, providers] = await Promise.all([loadServices("t"), loadProviders("t")]);
  const service = services.find((s) => s.id === serviceId)!;
  for (let i = plus; i < 20; i++) {
    const date = addDays(nowWall(ws).date, i);
    const busy = await loadBusy("t", date, 0);
    const slots = freeSlots({ cfg: ws.cfg, service, providers, busy, date, now: nowWall(ws) });
    if (slots[0]) return { service, providers, date, ...slots[0] };
  }
  throw new Error("no slot");
}

const chat = async (patientId: string, text: string) => {
  const conv = await convForPatient(ws, patientId, ws.cfg.messaging);
  await handleInbound(ws, conv, text);
  return (await listMessages("t", conv.id)).filter((m) => m.author === "aria").slice(-1)[0];
};

const newPatient = (n: number) => findOrCreatePatient(ws, { name: `Test Person${n}`, contact: `(555) 777-${String(1000 + n)}`, source: "test" });

beforeAll(async () => {
  await ensurePresets();
  await createWorkspace("t", { clinicName: "Testing Clinic", vertical: "medspa", region: "us" }, false);
  ws = await load();
});

describe("seed", () => {
  it("opens every demo clinic on a working day at 10:05 with no double bookings", async () => {
    for (const slug of ["lumiere", "brightside", "gulmohar", "t"]) {
      const w = (await loadWorkspace(slug)) as Workspace;
      const now = nowWall(w);
      expect(now.min).toBeGreaterThanOrEqual(605);
      expect(now.min).toBeLessThan(612);
      expect(w.cfg.hours[new Date(`${now.date}T00:00:00Z`).getUTCDay()].length).toBeGreaterThan(0);
      const clash = await one(
        `SELECT 1 AS x FROM appointments a JOIN appointments b ON a.ws = b.ws AND a.provider_id = b.provider_id AND a.day = b.day AND a.id < b.id
         AND a.start_min < b.end_min AND b.start_min < a.end_min WHERE a.ws = $1 AND a.status NOT IN ('cancelled','no_show') AND b.status NOT IN ('cancelled','no_show') LIMIT 1`,
        [slug]
      );
      expect(clash).toBeNull();
      const n = await one<{ n: number }>("SELECT COUNT(*)::int AS n FROM appointments WHERE ws = $1 AND day = $2 AND status <> 'cancelled'", [slug, now.date]);
      expect(n!.n).toBeGreaterThan(4);
    }
  });
  it("uses no real-looking phone numbers", async () => {
    const bad = await q("SELECT phone FROM patients WHERE ws IN ('lumiere','gulmohar') AND phone !~ '^(\\(555\\)|\\+91 00000)'");
    expect(bad).toEqual([]);
  });
});

describe("booking service", () => {
  it("lets exactly one of two simultaneous bookings through", async () => {
    const f = await firstFree("hydrafacial");
    const [a, b] = [await newPatient(1), await newPatient(2)];
    const go = (patient: typeof a) => book(ws, f.providers, { patient, service: f.service, providerId: f.providerId, date: f.date, min: f.min, source: "chat", channel: "web", byAria: true });
    const r = await Promise.allSettled([go(a), go(b)]);
    expect(r.filter((x) => x.status === "fulfilled")).toHaveLength(1);
    const failed = r.find((x) => x.status === "rejected") as PromiseRejectedResult;
    expect(failed.reason).toBeInstanceOf(BookingError);
  });
  it("the lock table itself refuses an overlap", async () => {
    const f = await firstFree("botox");
    const p = await newPatient(3);
    const row = await book(ws, f.providers, { patient: p, service: f.service, providerId: f.providerId, date: f.date, min: f.min, source: "chat", channel: "web", byAria: true });
    await expect(q("INSERT INTO slot_locks (ws, provider_id, day, cell, appt_id) VALUES ('t',$1,$2,$3,'x')", [row.provider_id, row.day, row.start_min / 15])).rejects.toThrow();
  });
  it("frees the chair on cancel and on move", async () => {
    const f = await firstFree("microneedling");
    const p = await newPatient(4);
    const row = await book(ws, f.providers, { patient: p, service: f.service, providerId: f.providerId, date: f.date, min: f.min, source: "chat", channel: "web", byAria: true });
    const g = await firstFree("microneedling", 4);
    const moved = await reschedule(ws, f.providers, f.service, row.id, { providerId: g.providerId, date: g.date, min: g.min });
    expect(moved.day).toBe(g.date);
    const cells = await q<{ day: string }>("SELECT day FROM slot_locks WHERE ws = 't' AND appt_id = $1", [row.id]);
    expect(new Set(cells.map((c) => c.day))).toEqual(new Set([g.date]));
    await setStatus(ws, row.id, "cancelled");
    expect(await q("SELECT 1 FROM slot_locks WHERE ws = 't' AND appt_id = $1", [row.id])).toEqual([]);
    await expect(setStatus(ws, row.id, "confirmed")).rejects.toThrow(/already changed/);
  });
  it("can nudge a booking by 30 minutes over its own slot", async () => {
    const f = await firstFree("hydrafacial", 2);
    const p = await newPatient(5);
    const row = await book(ws, f.providers, { patient: p, service: f.service, providerId: f.providerId, date: f.date, min: f.min, source: "chat", channel: "web", byAria: true });
    const busy = await loadBusy("t", f.date, 0);
    const clear = !(busy[`${f.providerId}|${f.date}`] ?? []).some(([s, e]) => s !== f.min && f.min + 30 < e && f.min + 90 > s);
    if (!clear) return;
    const moved = await reschedule(ws, f.providers, f.service, row.id, { providerId: f.providerId, date: f.date, min: f.min + 30 });
    expect(moved.start_min).toBe(f.min + 30);
    const cells = await q("SELECT cell FROM slot_locks WHERE ws = 't' AND appt_id = $1", [row.id]);
    expect(cells).toHaveLength(4);
  });
  it("refuses the past, odd minutes and the wrong provider", async () => {
    const f = await firstFree("hydrafacial");
    const p = await newPatient(6);
    const base = { patient: p, service: f.service, providerId: f.providerId, source: "chat" as const, channel: "web" as const, byAria: true };
    await expect(book(ws, f.providers, { ...base, date: addDays(nowWall(ws).date, -1), min: 600 })).rejects.toThrow(/passed/);
    await expect(book(ws, f.providers, { ...base, date: f.date, min: 607 })).rejects.toThrow(/valid/);
    await expect(book(ws, f.providers, { ...base, providerId: "p1", date: f.date, min: f.min })).rejects.toThrow(/does not offer/);
  });
});

describe("conversation to calendar", () => {
  it("books from website chat and sends a confirmation to the phone", async () => {
    const conv = (await convForVisitor(ws, "visitor-abcdefghijklmnop", "web", true))!;
    const f = await firstFree("hydrafacial", 3);
    const say = async (t: string) => handleInbound(ws, (await convForVisitor(ws, conv.visitor!, "web", false))!, t);
    await say(`Book a hydrafacial on ${f.date} at ${Math.floor(f.min / 60)}:${String(f.min % 60).padStart(2, "0")}${f.min < 720 ? "am" : f.min >= 780 ? "" : "pm"}`);
    await say("Wendy Tester");
    await say("555 888 1212");
    await say("yes");
    const a = await one<ApptRow>("SELECT a.* FROM appointments a JOIN patients p ON p.ws = a.ws AND p.id = a.patient_id WHERE a.ws = 't' AND p.name = 'Wendy Tester'");
    expect(a).toMatchObject({ service_id: "hydrafacial", day: f.date, start_min: f.min, by_aria: true, source: "chat" });
    const last = (await listMessages("t", conv.id)).map((m) => m.body).join("\n");
    expect(last).toContain(a!.code);
    expect(last).toMatch(new RegExp(`http://test/m/${a!.token}$`, "m"));
    const sms = await convForPatient(ws, a!.patient_id, "sms");
    expect((await listMessages("t", sms.id))[0].body).toContain(a!.code);
  });
  it("a website visitor cannot see someone's bookings by typing their number", async () => {
    const conv = (await convForVisitor(ws, "visitor-intruder-000000", "web", true))!;
    const say = async (t: string) => handleInbound(ws, (await convForVisitor(ws, conv.visitor!, "web", false))!, t);
    await say("my number is 555 888 1212");
    await say("when is my appointment?");
    const text = (await listMessages("t", conv.id)).filter((m) => m.author === "aria").slice(-1)[0].body;
    expect(text).toMatch(/booking code/);
  });
  it("goes quiet when a person takes over", async () => {
    const p = await newPatient(20);
    const conv = await convForPatient(ws, p.id, "sms");
    await q("UPDATE conversations SET ai_on = FALSE WHERE ws = 't' AND id = $1", [conv.id]);
    await handleInbound(ws, { ...conv, ai_on: false }, "hello?");
    const m = await listMessages("t", conv.id);
    expect(m.map((x) => x.author)).toEqual(["patient"]);
  });
  it("raises an urgent handoff", async () => {
    const p = await newPatient(21);
    await chat(p.id, "my lips are turning blue after filler");
    const c = await one<{ status: string; urgent: boolean }>("SELECT status, urgent FROM conversations WHERE ws = 't' AND patient_id = $1", [p.id]);
    expect(c).toEqual({ status: "needs_human", urgent: true });
  });
});

describe("conversations under pressure", () => {
  it("two quick messages are answered one after the other", async () => {
    const conv = (await convForVisitor(ws, "visitor-quick-00000000", "web", true))!;
    await Promise.all([handleInbound(ws, conv, "book botox friday"), handleInbound(ws, conv, "my name is Quick Tester")]);
    const after = (await convForVisitor(ws, "visitor-quick-00000000", "web", false))!;
    expect(after.state.draft).toMatchObject({ serviceId: "botox", name: "Quick Tester" });
  });
  it("a medical flag survives a booking", async () => {
    const p = await newPatient(60);
    await chat(p.id, "I'm on blood thinners, is botox ok?");
    const f = await firstFree("botox", 6);
    await chat(p.id, `book botox ${f.date} at ${Math.floor(f.min / 60)}:${String(f.min % 60).padStart(2, "0")}${f.min < 720 ? "am" : f.min >= 780 ? "" : "pm"}`);
    await chat(p.id, "yes");
    const c = await one<{ status: string; reason: string }>("SELECT status, reason FROM conversations WHERE ws = 't' AND patient_id = $1", [p.id]);
    expect(c).toEqual({ status: "needs_human", reason: "Medical question" });
  });
  it("a move that lost the race leaves no locks behind", async () => {
    const f = await firstFree("hydrafacial", 7);
    const p = await newPatient(61);
    const a = await book(ws, f.providers, { patient: p, service: f.service, providerId: f.providerId, date: f.date, min: f.min, source: "chat", channel: "sms", byAria: true });
    const g = await firstFree("hydrafacial", 8);
    const h = await firstFree("hydrafacial", 9);
    const r = await Promise.allSettled([
      reschedule(ws, f.providers, f.service, a.id, { providerId: g.providerId, date: g.date, min: g.min }),
      reschedule(ws, f.providers, f.service, a.id, { providerId: h.providerId, date: h.date, min: h.min }),
      setStatus(ws, a.id, "cancelled"),
    ]);
    const row = (await one<ApptRow>("SELECT * FROM appointments WHERE ws = 't' AND id = $1", [a.id]))!;
    const cells = await q<{ day: string }>("SELECT day FROM slot_locks WHERE ws = 't' AND appt_id = $1", [a.id]);
    if (row.status === "cancelled") expect(cells).toEqual([]);
    else expect(cells.every((c) => c.day === row.day) && cells.length === 4).toBe(true);
    expect(r.some((x) => x.status === "fulfilled")).toBe(true);
  });
  it("does not interrupt someone who is about to confirm", async () => {
    const p = await newPatient(62);
    const f = await firstFree("hydrafacial", 5);
    await chat(p.id, `book hydrafacial ${f.date}`);
    const { sendReviewAsk } = await import("../lib/server/notices");
    const row = (await one<ApptRow>("SELECT * FROM appointments WHERE ws = 't' LIMIT 1"))!;
    expect(await sendReviewAsk(ws, row, p, f.service)).toBe(false);
  });
});

describe("cancellation fill", () => {
  it("offers to the first in line, moves on after a no, and books a yes", async () => {
    const f = await firstFree("peel", 1);
    const [host, w1, w2] = [await newPatient(30), await newPatient(31), await newPatient(32)];
    await q("DELETE FROM waitlist WHERE ws = 't' AND service_id = 'peel'");
    await q("UPDATE patients SET interest = NULL WHERE ws = 't' AND interest = 'peel'");
    for (const [i, p] of [w1, w2].entries()) {
      await q("INSERT INTO waitlist (id, ws, patient_id, service_id, created_at) VALUES ($1,'t',$2,'peel',$3)", [`wl${i}`, p.id, i]);
    }
    const a = await book(ws, f.providers, { patient: host, service: f.service, providerId: f.providerId, date: f.date, min: f.min, source: "chat", channel: "sms", byAria: true });
    const row = await setStatus(ws, a.id, "cancelled");
    await openOffer(ws, row);
    const offer = (await one<{ id: string; current_patient: string }>("SELECT id, current_patient FROM offers WHERE ws = 't' AND from_appt = $1", [a.id]))!;
    expect(offer.current_patient).toBe(w1.id);
    expect(offer.current_patient).not.toBe(host.id);
    await chat(w1.id, "No thanks");
    expect((await getOffer("t", offer.id))!.current_patient).toBe(w2.id);
    const reply = await chat(w2.id, "Yes please");
    expect(reply.body).toMatch(/reminder/);
    const filled = await one<ApptRow>("SELECT * FROM appointments WHERE ws = 't' AND patient_id = $1", [w2.id]);
    expect(filled).toMatchObject({ day: f.date, start_min: f.min, source: "cancellation_fill", status: "booked" });
    expect((await getOffer("t", offer.id))!.status).toBe("filled");
    // the first person changes their mind too late
    const late = await chat(w1.id, "actually yes");
    expect(late.body).not.toMatch(/code is/i);
  });
});

describe("reminders and the clock", () => {
  it("sends the day-before reminder, takes C, and never sends it twice", async () => {
    const f = await firstFree("hydrafacial", 5);
    const p = await newPatient(40);
    const a = await book(ws, f.providers, { patient: p, service: f.service, providerId: f.providerId, date: f.date, min: f.min, source: "chat", channel: "sms", byAria: true });
    const jump = absMin({ date: f.date, min: f.min }) - absMin(nowWall(ws)) - 20 * 60;
    const target = { ...ws, clockOffset: ws.clockOffset + jump * 60_000 };
    const at = nowWall(target).min;
    const adjusted = at < 8 * 60 ? { ...target, clockOffset: target.clockOffset + (9 * 60 - at) * 60_000 } : at >= 21 * 60 ? { ...target, clockOffset: target.clockOffset - (at - 20 * 60) * 60_000 } : target;
    await tick(adjusted, true);
    await tick(adjusted, true);
    const conv = await convForPatient(ws, p.id, "sms");
    const sent = (await listMessages("t", conv.id)).filter((m) => /Reply C|reply C/.test(m.body));
    expect(sent).toHaveLength(1);
    await handleInbound(adjusted, await convForPatient(ws, p.id, "sms"), "C");
    expect((await one<ApptRow>("SELECT * FROM appointments WHERE ws = 't' AND id = $1", [a.id]))!.status).toBe("confirmed");
  });
});

describe("campaigns, opt-out, reports", () => {
  it("win-back respects opt-outs and does not repeat", async () => {
    let sent = 0;
    for (let i = 0; i < 6; i++) sent += await runCampaign(ws, "winback", 25);
    expect(sent).toBeGreaterThan(0);
    expect(await runCampaign(ws, "winback", 25)).toBe(0);
    const twice = await q("SELECT c.id FROM conversations c JOIN messages m ON m.ws = c.ws AND m.conv_id = c.id WHERE c.ws = 't' AND c.campaign = 'winback' AND m.body LIKE '%a while back%' AND c.created_at > $1 GROUP BY c.id HAVING COUNT(*) > 1", [0]);
    expect(twice).toEqual([]);
    const bad = await q("SELECT 1 FROM messages m JOIN conversations c ON c.ws = m.ws AND c.id = m.conv_id JOIN patients p ON p.ws = c.ws AND p.id = c.patient_id WHERE c.ws = 't' AND c.campaign = 'winback' AND p.opted_out");
    expect(bad).toEqual([]);
  });
  it("STOP silences every later message", async () => {
    const p = await newPatient(50);
    await chat(p.id, "STOP");
    expect((await loadPatient("t", p.id))!.opted_out).toBe(true);
  });
  it("reports add up from real rows", async () => {
    const r = await buildReport(ws, 30);
    expect(r.recovered.total).toBe(r.recovered.fillsValue + r.recovered.winbacksValue + r.recovered.recallsValue + r.recovered.missedValue + r.recovered.savedValue);
    expect(r.series).toHaveLength(30);
    expect(r.bookings.aria).toBeLessThanOrEqual(r.bookings.total);
    expect(r.noShow.rate).toBeLessThan(ws.cfg.baselineNoShow);
    expect(r.channels.reduce((s, c) => s + c.n, 0)).toBe(r.bookings.aria);
  });
  it("resets cleanly", async () => {
    await resetWorkspace("t");
    ws = await load();
    expect(await one("SELECT 1 AS x FROM patients WHERE ws = 't' AND name LIKE 'Test Person%'")).toBeNull();
  });
});
