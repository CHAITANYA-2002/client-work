import { test } from "node:test";
import assert from "node:assert/strict";
import { runGate, CHECKS } from "../assets/js/engine/gate.js";
import { composeTouch } from "../assets/js/engine/composer.js";
import { SIM_START, HOUR } from "../assets/js/engine/clock.js";

const base = {
  id: "x", name: "Test Person", title: "VP RevOps", company: "Acme", vertical: "SaaS", size: 200,
  tz: "America/Los_Angeles", region: "US", email: "t@acme.example", estatus: "verified", fit: 90,
  trigger: { type: "funding", detail: "raised a Series B" }, flags: {},
};
const domain = { id: "mail.test", cap: 40, sentToday: 0, sentTotal: 0, bounces: 0, complaints: 0, paused: false };
const enrollment = { step: 1, status: "active" };
const run = (overrides = {}, ctx = {}) => {
  const prospect = { ...base, ...overrides };
  return runGate({ prospect, enrollment, draft: composeTouch(prospect, 1), domain, now: SIM_START + HOUR, ...ctx });
};
const check = (g, id) => g.checks.find((c) => c.id === id);

test("evaluates all 11 checks and sends a clean prospect", () => {
  const g = run();
  assert.equal(g.checks.length, 11);
  assert.equal(CHECKS.length, 11);
  assert.equal(g.verdict.type, "send");
  assert.ok(g.checks.every((c) => c.status === "pass"));
});

test("unsubscribed and DNC prospects are blocked", () => {
  assert.equal(run({ flags: { unsubscribed: true } }).verdict.check, "suppression");
  assert.equal(run({ flags: { customer: true } }).verdict.check, "dnc");
  assert.equal(run({ email: "x@flowrival.example" }).verdict.type, "block");
});

test("spam complaint escalates instead of blocking", () => {
  assert.equal(run({ flags: { complained: true } }).verdict.type, "escalate");
});

test("risky email is skipped", () => {
  const g = run({ estatus: "risky" });
  assert.equal(g.verdict.type, "block");
  assert.equal(g.verdict.check, "email");
});

test("personalization bar: no hook + low fit refuses, no hook + good fit passes", () => {
  assert.equal(run({ trigger: null, fit: 60 }).verdict.check, "personalization");
  assert.equal(run({ trigger: null, fit: 72 }).verdict.type, "send");
  assert.equal(run({ fit: 30 }).verdict.check, "personalization");
});

test("outside business hours holds until the next local open", () => {
  const g = run({ tz: "Asia/Tokyo" });
  assert.equal(g.verdict.type, "hold");
  assert.equal(check(g, "window").status, "hold");
  assert.ok(g.verdict.until > SIM_START);
});

test("domain cap and auto-pause hold the send", () => {
  const full = run({}, { domain: { ...domain, cap: 5, sentToday: 5 } });
  assert.equal(full.verdict.check, "budget");
  const paused = run({}, { domain: { ...domain, paused: true } });
  assert.equal(paused.verdict.type, "hold");
});

test("touch cap stops the sequence after the last step", () => {
  const prospect = { ...base };
  const g = runGate({ prospect, enrollment: { step: 6, status: "active" }, draft: composeTouch(prospect, 5), domain, now: SIM_START + HOUR });
  assert.equal(g.verdict.check, "cap");
});

test("content QA blocks fake threads and pressure claims", () => {
  const prospect = { ...base };
  const draft = composeTouch(prospect, 1);
  const fake = runGate({ prospect, enrollment, draft: { ...draft, subject: "Re: our call" }, domain, now: SIM_START + HOUR });
  assert.equal(fake.verdict.check, "content");
  const pushy = runGate({ prospect, enrollment, draft: { ...draft, paragraphs: ["Results guaranteed, act now!"] }, domain, now: SIM_START + HOUR });
  assert.equal(pushy.verdict.check, "content");
});

test("compliance requires opt-out and a postal address", () => {
  const prospect = { ...base };
  const draft = { ...composeTouch(prospect, 1), footer: "Thanks" };
  const g = runGate({ prospect, enrollment, draft, domain, now: SIM_START + HOUR });
  assert.equal(g.verdict.check, "compliance");
});

test("in-thread replies skip cadence-only checks", () => {
  const prospect = { ...base, tz: "Asia/Tokyo" };
  const g = runGate({ prospect, enrollment: { step: 2, status: "replied", inThread: true }, draft: composeTouch(prospect, 1), domain, now: SIM_START + HOUR, mode: "reply" });
  assert.equal(g.verdict.type, "send");
});

test("negative sentiment escalates", () => {
  const prospect = { ...base };
  const g = runGate({ prospect, enrollment: { step: 2, status: "active", lastReplyLabel: "negative" }, draft: composeTouch(prospect, 2), domain, now: SIM_START + HOUR });
  assert.equal(g.verdict.type, "escalate");
});
