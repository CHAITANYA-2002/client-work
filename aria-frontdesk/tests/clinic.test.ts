/** Calls, the queue, billing and the website, against a real (in-memory) Postgres. */
import { createHmac } from "node:crypto";
import { beforeAll, describe, expect, it, vi } from "vitest";

process.env.ARIA_DATA_DIR = "memory://";
vi.mock("next/headers", () => ({ headers: async () => new Map([["host", "test"]]), cookies: async () => ({ get: () => undefined, set: () => undefined, delete: () => undefined }) }));

import { addDays } from "../lib/core/time";
import type { Role } from "../lib/core/types";
import { getAppt } from "../lib/server/booking";
import { answerCall, atRisk, endCall, getCall, startConfirmCall, sweepCalls } from "../lib/server/calls";
import { handleInbound } from "../lib/server/conversation";
import { one, q } from "../lib/server/db";
import { listMessages, getConv } from "../lib/server/messaging";
import { checkIn, clinicOps } from "../lib/server/ops/clinic";
import { publicOps } from "../lib/server/ops/public";
import { publicCases, websiteOps } from "../lib/server/ops/website";
import type { DeskCtx, Op } from "../lib/server/rpc";
import { viewByToken } from "../lib/server/manage";
import { ensurePresets } from "../lib/server/seed";
import { dialable, speakable, twiml, validSignature } from "../lib/server/voice";
import { loadPatient, loadWorkspace, nowWall, type ApptRow, type Workspace } from "../lib/server/workspace";

let ws: Workspace;

const desk = (role: Role, providerId: string | null = null): DeskCtx => ({ ws, session: { ws: ws.slug, staffId: role, name: `Test ${role}`, role, providerId, exp: Date.now() + 60_000 } });
async function run<C>(o: Op<C>, ctx: C, input: unknown = {}) {
  if (o.roles && "session" in (ctx as object) && !o.roles.includes((ctx as unknown as DeskCtx).session.role)) throw new Error("role refused");
  return o.run(ctx, o.input.parse(input) as never) as Promise<never>;
}

/** A visit tomorrow that isn't confirmed, for a patient not already on a call. */
async function unconfirmed(): Promise<ApptRow> {
  const free = "NOT EXISTS (SELECT 1 FROM calls c WHERE c.ws = a.ws AND c.patient_id = a.patient_id AND c.status IN ('ringing','active'))";
  const now = nowWall(ws);
  await q(
    `UPDATE appointments SET status = 'booked' WHERE ws = $1 AND id = (
       SELECT a.id FROM appointments a JOIN patients p ON p.ws = a.ws AND p.id = a.patient_id
       WHERE a.ws = $1 AND a.day >= $2 AND a.day <= $3 AND (a.day > $2 OR a.start_min > $4 + 60) AND a.status IN ('booked','confirmed') AND p.phone <> '' AND NOT p.opted_out AND ${free} ORDER BY a.status, a.day DESC, a.start_min DESC LIMIT 1)`,
    [ws.slug, now.date, addDays(now.date, 1), now.min]
  );
  for (const r of await atRisk(ws)) {
    const ok = await one(`SELECT 1 AS x FROM appointments a WHERE a.ws = $1 AND a.id = $2 AND ${free}`, [ws.slug, r.id]);
    if (ok) return (await getAppt(ws.slug, r.id))!;
  }
  throw new Error("nobody left to call");
}

beforeAll(async () => {
  await ensurePresets();
  ws = { ...((await loadWorkspace("gulmohar")) as Workspace), origin: "http://test" };
});

describe("confirmation calls", () => {
  it("rings once, confirms by voice and records the outcome", async () => {
    const a = await unconfirmed();
    const p = (await loadPatient(ws.slug, a.patient_id))!;
    const id = await startConfirmCall(ws, a, p);
    expect(id).toBeTruthy();
    // a second call to the same person while the first rings is refused
    expect(await startConfirmCall(ws, a, p)).toBeNull();
    expect(((await getAppt(ws.slug, a.id)) as ApptRow & { calls: number }).calls).toBe((a as ApptRow & { calls: number }).calls + 1);

    const conv = (await answerCall(ws, (await getCall(ws.slug, id!))!))!;
    const hello = (await listMessages(ws.slug, conv.id)).slice(-1)[0];
    expect(hello.body).toContain(p.name.split(" ")[0]);
    expect(hello.meta.quick?.[0]).toBe("हाँ, आऊँगा");
    await handleInbound(ws, (await getConv(ws.slug, conv.id))!, hello.meta.quick![0]);
    expect((await getAppt(ws.slug, a.id))!.status).toBe("confirmed");
    expect(await endCall(ws, (await getCall(ws.slug, id!))!)).toBe("Confirmed");
  });

  it("a call nobody picks up becomes a text and a missed call on the desk", async () => {
    const a = await unconfirmed();
    const p = (await loadPatient(ws.slug, a.patient_id))!;
    const id = (await startConfirmCall(ws, a, p))!;
    await q("UPDATE calls SET ring_until = 1 WHERE ws = $1 AND id = $2", [ws.slug, id]);
    await sweepCalls(ws);
    expect((await getCall(ws.slug, id))!.status).toBe("missed");
    const text = await one<{ body: string }>(
      "SELECT m.body FROM messages m JOIN conversations c ON c.ws = m.ws AND c.id = m.conv_id WHERE m.ws = $1 AND c.patient_id = $2 AND m.author = 'aria' ORDER BY m.id DESC LIMIT 1",
      [ws.slug, p.id]
    );
    expect(text!.body).toMatch(/call/i);
  });

  it("the desk can start a call, and staff only", async () => {
    const a = await unconfirmed();
    const r = await run(websiteOps.callNow, desk("frontdesk"), { apptId: a.id });
    expect(r).toMatchObject({ patientId: a.patient_id });
    await expect(run(websiteOps.callNow, desk("provider", a.provider_id), { apptId: a.id })).rejects.toThrow();
  });

  it("a website call belongs to the browser that started it", async () => {
    const mine = "a".repeat(32);
    const { callId } = await run<{ ws: Workspace }>(publicOps.webCall, { ws }, { visitor: mine, lang: "dv" }) as { callId: string };
    await expect(run(publicOps.webCallSay, { ws }, { visitor: "b".repeat(32), callId, text: "hello" })).rejects.toThrow(/ended/);
    const said = await run(publicOps.webCallSay, { ws }, { visitor: mine, callId, text: "दाम कितना है" }) as { messages: unknown[] };
    expect(said.messages.length).toBeGreaterThan(0);
    await run(publicOps.webCallEnd, { ws }, { visitor: mine, callId });
    expect((await getCall(ws.slug, callId))!.status).toBe("completed");
  });
});

describe("queue", () => {
  it("hands out distinct tokens even at the same moment", async () => {
    const today = nowWall(ws).date;
    const rows = await q<ApptRow>("SELECT * FROM appointments WHERE ws = $1 AND day = $2 AND status IN ('booked','confirmed') ORDER BY start_min LIMIT 3", [ws.slug, today]);
    expect(rows.length).toBeGreaterThan(1);
    const got = await Promise.all(rows.map((r) => checkIn(ws, r.id)));
    const all = await q<{ token_no: number }>("SELECT token_no FROM appointments WHERE ws = $1 AND day = $2 AND token_no IS NOT NULL", [ws.slug, today]);
    expect(new Set(all.map((x) => x.token_no)).size).toBe(all.length);
    expect(got.every((g) => g.token_no > 0)).toBe(true);
    // checking in twice is refused, not renumbered
    await expect(checkIn(ws, rows[0].id)).rejects.toThrow();
  });

  it("the public board shows tokens, never names", async () => {
    const board = await run(publicOps.queueBoard, { ws }) as { rooms: unknown[] };
    const text = JSON.stringify(board.rooms);
    const names = await q<{ name: string }>("SELECT name FROM patients WHERE ws = $1 LIMIT 20", [ws.slug]);
    for (const n of names) expect(text).not.toContain(n.name);
  });

  it("a walk-in gets the next gap today and a token", async () => {
    const r = await run(clinicOps.walkIn, desk("frontdesk"), { name: "Walk In", phone: "+91 00000 99999", serviceId: "consult" }) as { token: number };
    expect(r.token).toBeGreaterThan(0);
  });
});

describe("billing", () => {
  it("adds GST, refuses paying more than is owed, and keeps the day book right", async () => {
    await q("UPDATE workspaces SET config = jsonb_set(config, '{site,gstPct}', '18') WHERE slug = $1", [ws.slug]);
    ws = { ...((await loadWorkspace("gulmohar")) as Workspace), origin: "http://test" };
    const p = await one<{ id: string }>("SELECT id FROM patients WHERE ws = $1 LIMIT 1", [ws.slug]);
    const bill = await run(clinicOps.makeBill, desk("frontdesk"), { patientId: p!.id, items: [{ name: "Cream", qty: 2, price: 500 }], discount: 100 }) as { id: string; tax: number; total: number };
    expect(bill.tax).toBe(162);
    expect(bill.total).toBe(1062);
    await expect(run(clinicOps.pay, desk("frontdesk"), { invoiceId: bill.id, amount: 2000, method: "cash" })).rejects.toThrow(/more than/);
    await run(clinicOps.pay, desk("frontdesk"), { invoiceId: bill.id, amount: 62, method: "upi" });
    const paid = await run(clinicOps.pay, desk("frontdesk"), { invoiceId: bill.id, amount: 1000, method: "cash" }) as { paid: number };
    expect(paid.paid).toBe(1062);
    await expect(run(clinicOps.voidBill, desk("owner"), { id: bill.id })).rejects.toThrow(/payment/);
    const day = await run(clinicOps.daybook, desk("owner"), { day: nowWall(ws).date }) as { byMethod: { method: string; total: number }[] };
    expect(day.byMethod.find((m) => m.method === "upi")!.total).toBeGreaterThanOrEqual(62);
  });

  it("one visit gets one bill, even from two desks at once", async () => {
    const a = await one<ApptRow>("SELECT * FROM appointments WHERE ws = $1 AND day = $2 AND status = 'arrived' AND price > 0 AND NOT EXISTS (SELECT 1 FROM invoices i WHERE i.ws = appointments.ws AND i.appt_id = appointments.id) LIMIT 1", [ws.slug, nowWall(ws).date]);
    const make = () => run(clinicOps.makeBill, desk("frontdesk"), { patientId: a!.patient_id, apptId: a!.id, items: [{ name: "Visit", qty: 1, price: a!.price }] });
    const r = await Promise.allSettled([make(), make()]);
    expect(r.filter((x) => x.status === "fulfilled")).toHaveLength(1);
  });

  it("a clinician can't see the money", async () => {
    await expect(run(clinicOps.bills, desk("provider", "p1"), {})).rejects.toThrow("role refused");
  });

  it("only the doctor writes prescriptions", async () => {
    const a = await one<ApptRow>("SELECT * FROM appointments WHERE ws = $1 AND day = $2 AND status = 'arrived' LIMIT 1", [ws.slug, nowWall(ws).date]);
    const data = { diagnosis: "Acne", meds: [{ name: "Gel", dose: "thin layer", when: "Night", days: "30 days" }] };
    await expect(run(clinicOps.saveRecord, desk("frontdesk"), { apptId: a!.id, data })).rejects.toThrow(/doctor/);
    await run(clinicOps.saveRecord, desk("provider", a!.provider_id), { apptId: a!.id, data });
    const rec = await run(clinicOps.record, desk("owner"), { apptId: a!.id }) as { record: { data: { meds: unknown[] } } };
    expect(rec.record.data.meds).toHaveLength(1);
    // the private findings stay with the doctor: not for the desk, not on the patient page
    await run(clinicOps.saveRecord, desk("owner"), { apptId: a!.id, data: { ...data, findings: "PRIVATE-NOTE" } });
    const atDesk = await run(clinicOps.record, desk("frontdesk"), { apptId: a!.id }) as { record: { data: { findings: string } } };
    expect(atDesk.record.data.findings).toBe("");
    const page = await viewByToken(a!.token);
    expect(JSON.stringify(page)).not.toContain("PRIVATE-NOTE");
    expect(page.record!.meds).toHaveLength(1);
  });
});

describe("website", () => {
  const tiny = "data:image/jpeg;base64,/9j/4AAQSkZJRg==";
  const data = { title: "Clear skin", titleDv: "", story: "", storyDv: "", serviceId: "", sittings: "3", weeks: "8", art: "pimples", consent: false };

  it("never shows a patient's photos without consent", async () => {
    await expect(run(websiteOps.saveCase, desk("owner"), { data, beforeImg: tiny, afterImg: "", published: true })).rejects.toThrow(/both/);
    await expect(run(websiteOps.saveCase, desk("owner"), { data, beforeImg: tiny, afterImg: tiny, published: true })).rejects.toThrow(/agreed/);
    await expect(run(websiteOps.saveCase, desk("owner"), { data, beforeImg: "https://evil.test/x.jpg", afterImg: tiny, published: false })).rejects.toThrow();
    await run(websiteOps.saveCase, desk("owner"), { data: { ...data, consent: true }, beforeImg: tiny, afterImg: tiny, published: true });
    const shown = await publicCases(ws);
    expect(shown.find((c) => c.title === "Clear skin")).toMatchObject({ photos: true, sample: false });
  });

  it("only the owner edits the website", async () => {
    await expect(run(websiteOps.saveReview, desk("frontdesk"), { name: "Neha S.", body: "Very kind doctor", rating: 5, published: true })).rejects.toThrow("role refused");
  });

  it("remembers where a booking came from", async () => {
    const days = await run(publicOps.days, { ws }, { serviceId: "consult" }) as { date: string; slots: { min: number; providerId: string }[] }[];
    const d = days.find((x) => x.date > nowWall(ws).date && x.slots.length)!;
    const r = await run(publicOps.book, { ws }, { serviceId: "consult", providerId: d.slots[0].providerId, date: d.date, min: d.slots[0].min, name: "Maps Visitor", contact: "+91 00000 12345", via: "google" }) as { code: string };
    const a = await one<{ via: string }>("SELECT via FROM appointments WHERE ws = $1 AND code = $2", [ws.slug, r.code]);
    expect(a!.via).toBe("google");
    expect(addDays(d.date, 0)).toBe(d.date);
  });
});

describe("phone line", () => {
  it("accepts only requests signed with the account token", () => {
    const url = "https://x.test/api/voice/gulmohar?call=1";
    const params = { CallSid: "CA1", SpeechResult: "हाँ" };
    const sig = createHmac("sha1", "secret").update(url + "CallSidCA1SpeechResultहाँ", "utf8").digest("base64");
    expect(validSignature(url, params, sig, "secret")).toBe(true);
    expect(validSignature(url, { ...params, SpeechResult: "no" }, sig, "secret")).toBe(false);
    expect(validSignature(url, params, null, "secret")).toBe(false);
    expect(validSignature(url, params, sig, "")).toBe(false);
  });

  it("never dials the made-up sample numbers", () => {
    expect(dialable("+91 00000 12345")).toBe(false);
    expect(dialable("(555) 010-1234")).toBe(false);
    expect(dialable("98290 12345")).toBe(true);
  });

  it("speaks codes letter by letter and escapes what it says", () => {
    expect(speakable("Your code is GUL-4K2P", "en")).toContain("G U L, 4 K 2 P");
    const x = twiml(["Tom & <Jerry>"], "en", "/a?b=1&c=2", false);
    expect(x).toContain("Tom &amp; &lt;Jerry&gt;");
    expect(x).toContain('action="/a?b=1&amp;c=2"');
  });
});
