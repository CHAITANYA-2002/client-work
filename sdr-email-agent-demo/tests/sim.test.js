import { test } from "node:test";
import assert from "node:assert/strict";
import { createState, advance, approve, approveAll, reject, injectReply, setApprovalMode, bounceSpike, resumeDomain, addProspect, isSettled } from "../assets/js/engine/sim.js";
import { composeTouch, composeReply, composeHandoff, cadenceFor } from "../assets/js/engine/composer.js";
import { scoreICP } from "../assets/js/engine/icp.js";
import { PROSPECTS } from "../assets/js/data/prospects.js";

const autopilot = () => setApprovalMode(createState(), false);
const runDays = (s, days) => advance(s, days * 24);

test("advance never mutates the input state", () => {
  const s0 = createState();
  const snapshot = JSON.stringify(s0);
  advance(s0, 24);
  assert.equal(JSON.stringify(s0), snapshot);
});

test("autopilot runs the full two-week motion", () => {
  const s = runDays(autopilot(), 20);
  assert.ok(isSettled(s), "every enrollment reaches a terminal state");
  assert.equal(s.counters.researched, PROSPECTS.length + 1, "all prospects + the referral researched");
  assert.ok(s.counters.meetings >= 5, `meetings booked: ${s.counters.meetings}`);
  const st = (id) => s.enrollments[id].status;
  assert.equal(st("brad"), "suppressed");
  assert.equal(st("owen"), "suppressed");
  assert.equal(st("greg"), "suppressed");
  assert.equal(st("tova"), "skipped");
  assert.equal(st("carl"), "skipped");
  assert.equal(st("nadia"), "escalated");
  assert.equal(st("priya"), "booked");
  assert.equal(st("kenji"), "nurture");
  assert.equal(st("tom"), "completed");
  assert.ok(s.prospects["ref-sam-ortiz"], "referral enrolled");
});

test("gate never lets a suppressed prospect receive mail", () => {
  const s = runDays(autopilot(), 20);
  const blocked = new Set(["brad", "owen", "greg", "tova", "carl"]);
  assert.ok(s.sent.every((m) => !blocked.has(m.pid)));
});

test("every send lands inside the prospect's business hours", async () => {
  const { isBusinessHours } = await import("../assets/js/engine/clock.js");
  const s = runDays(autopilot(), 20);
  for (const m of s.sent.filter((x) => x.kind === "touch")) {
    assert.ok(isBusinessHours(m.at, s.prospects[m.pid].tz), `${m.pid} at ${new Date(m.at).toISOString()}`);
  }
});

test("warm-up domain cap is respected each day", () => {
  const s = runDays(autopilot(), 1);
  const d = s.domains["go.chaitanyakhurana.com"];
  assert.ok(d.sentToday <= d.cap);
});

test("human approval mode queues drafts until approved", () => {
  let s = runDays(createState(), 1);
  assert.ok(s.approvals.length > 0);
  const before = s.counters.sent;
  s = approveAll(s);
  assert.ok(s.counters.sent > before || s.approvals.length === 0);
});

test("editing a draft into a pressure claim is blocked by the gate", () => {
  const s = runDays(createState(), 1);
  const ap = s.approvals[0];
  const { result, state } = approve(s, ap.id, { paragraphs: ["Guaranteed results, act now."] });
  assert.equal(result.type, "block");
  assert.ok(state.approvals.some((a) => a.id === ap.id), "draft stays in the queue");
});

test("approve-all skips drafts the gate already stopped", () => {
  const s = runDays(createState(), 1);
  const ap = s.approvals[0];
  const { state } = approve(s, ap.id, { subject: "Re: our call" });
  const after = approveAll(state);
  assert.deepEqual(after.approvals.map((a) => a.id), [ap.id]);
  assert.ok(after.approvals[0].blocked);
});

test("rejecting a draft stops that prospect", () => {
  const s = runDays(createState(), 1);
  const ap = s.approvals.find((a) => a.kind === "touch");
  const out = reject(s, ap.id);
  assert.equal(out.enrollments[ap.pid].status, "skipped");
});

test("injected replies are classified and acted on", () => {
  let s = runDays(autopilot(), 2);
  s = injectReply(s, "tom", "Please remove me from your list.");
  assert.equal(s.enrollments.tom.status, "suppressed");
  assert.equal(s.inbox.at(-1).cls.label, "unsubscribe");
});

test("a suppressed or escalated contact never triggers automation again", () => {
  let s = runDays(autopilot(), 6);
  assert.equal(s.enrollments.nadia.status, "escalated");
  const meetings = s.meetings.length;
  s = injectReply(s, "nadia", "Actually, let's book a call.");
  assert.equal(s.enrollments.nadia.status, "escalated");
  assert.equal(s.meetings.length, meetings);
});

test("bounce spike pauses the domain, resume restores it", () => {
  let s = bounceSpike(createState(), "mail.chaitanyakhurana.com");
  assert.ok(s.domains["mail.chaitanyakhurana.com"].paused);
  s = runDays(setApprovalMode(s, false), 1);
  assert.ok(s.sent.every((m) => m.domain !== "mail.chaitanyakhurana.com"));
  s = resumeDomain(s, "mail.chaitanyakhurana.com");
  assert.equal(s.domains["mail.chaitanyakhurana.com"].paused, false);
});

test("lab prospects can be added mid-run", () => {
  const p = { ...PROSPECTS[0], id: "lab-1", name: "Lab Person" };
  const s = addProspect(createState(), p);
  assert.equal(s.enrollments["lab-1"].status, "queued");
});

test("composer writes a compliant, specific email every step", () => {
  for (const p of PROSPECTS) {
    cadenceFor(p).days.forEach((_, i) => {
      const d = composeTouch(p, i + 1);
      assert.ok(d.subject && d.paragraphs.length >= 2, `${p.id} step ${i + 1}`);
      assert.match(d.footer, /Unsubscribe/);
      assert.ok(!d.paragraphs.some((x) => /undefined|null/.test(x)), `${p.id} step ${i + 1} has a hole`);
    });
  }
  const r = composeReply(PROSPECTS[0], "wrong_person", { referral: "Sam Ortiz" });
  assert.ok(r.paragraphs.join(" ").includes("Sam Ortiz"));
  const h = composeHandoff(PROSPECTS[0], { whenLabel: "Tue 10:00" }, { step: 1, replyText: "yes" });
  assert.match(h.subject, /Handoff/);
});

test("ICP score is explainable and bounded", () => {
  const r = scoreICP(PROSPECTS[0]);
  assert.ok(r.score > 80 && r.score <= 100);
  assert.ok(r.reasons.length >= 4);
  assert.ok(scoreICP({ title: "Intern", size: 10, vertical: "Retail" }).score < 30);
});

test("a held reply never pushes a booked prospect back into the cold sequence", () => {
  let s = runDays(createState(), 1);
  s = approveAll(s);
  s = runDays(s, 2);
  const ap = s.approvals.find((a) => a.kind === "reply" && s.enrollments[a.pid].status === "booked");
  assert.ok(ap, "an interested reply awaits approval");
  s = bounceSpike(s, s.enrollments[ap.pid].domain);
  s = approve(s, ap.id).state;
  assert.equal(s.enrollments[ap.pid].status, "booked");
  s = resumeDomain(s, s.enrollments[ap.pid].domain);
  s = runDays(s, 2);
  assert.equal(s.enrollments[ap.pid].status, "booked");
  assert.ok(!s.approvals.some((a) => a.pid === ap.pid && a.kind === "touch"));
  assert.ok(s.sent.some((m) => m.pid === ap.pid && m.kind === "reply"), "held reply goes out after resume");
});

test("an out-of-office reply never reopens a finished conversation", () => {
  let s = runDays(autopilot(), 6);
  assert.equal(s.enrollments.priya.status, "booked");
  s = injectReply(s, "priya", "I'm out of office until the 20th.");
  assert.equal(s.enrollments.priya.status, "booked");
});

test("a typed reply overrides the prospect's scripted reply", () => {
  let s = runDays(autopilot(), 1);
  assert.ok(s.pendingReplies.some((r) => r.pid === "hannah") || s.enrollments.hannah.step === 1);
  s = injectReply(s, "hannah", "Please unsubscribe me.");
  s = runDays(s, 5);
  assert.equal(s.enrollments.hannah.status, "suppressed");
  assert.ok(!s.meetings.some((m) => m.pid === "hannah"));
});

test("adding the same lab prospect twice does not restart them", () => {
  const p = { ...PROSPECTS[0], id: "lab-x", name: "Lab X" };
  const once = addProspect(createState(), p);
  assert.equal(addProspect(once, p), once);
});
