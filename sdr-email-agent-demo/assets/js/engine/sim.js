// The outbound simulation. Every public function takes a state and returns a NEW
// state (callers never see mutation). Internally each call works on a clone.

import { DAY, HOUR, MINUTE, SIM_START, HOME_TZ, fmtLocalLong, isBusinessHours, localParts, nextBusinessOpen, tzCity, utcDayKey } from "./clock.js";
import { runGate } from "./gate.js";
import { cadenceFor, composeHandoff, composeReply, composeTouch, firstName } from "./composer.js";
import { classifyReply } from "./classifier.js";
import { PROSPECTS, SENDING_DOMAINS, AES } from "../data/prospects.js";

const MAX_EVENTS = 400;
const OPEN = new Set(["queued", "active", "scheduled"]);

const clone = (s) => structuredClone(s);
const nid = (s, prefix) => `${prefix}${s.seq++}`;

function log(s, level, pid, text) {
  s.events.push({ id: nid(s, "ev"), at: s.now, level, pid, text });
  if (s.events.length > MAX_EVENTS) s.events.splice(0, s.events.length - MAX_EVENTS);
}

function newEnrollment(p, domainId, nextAt) {
  return {
    pid: p.id, step: 1, maxStep: cadenceFor(p).days.length, status: "queued", nextAt, domain: domainId,
    lastReplyLabel: null, holdReason: null, inThread: false, approvedDraft: null, pendingReply: null, lastSubject: null, replyScheduled: false,
  };
}

export function createState(prospects = PROSPECTS, domains = SENDING_DOMAINS) {
  const s = {
    version: 2, now: SIM_START, seq: 1, prospects: {}, enrollments: {}, domains: {},
    approvals: [], sent: [], inbox: [], meetings: [], pendingReplies: [], events: [], lastGate: null,
    counters: { researched: 0, sent: 0, replies: 0, meetings: 0, blocked: 0, held: 0, escalated: 0 },
    settings: { humanApproval: true },
  };
  domains.forEach((d) => {
    s.domains[d.id] = { ...d, sentToday: 0, sentTotal: 0, bounces: 0, complaints: 0, paused: false, dayKey: utcDayKey(SIM_START) };
  });
  prospects.forEach((p, i) => {
    s.prospects[p.id] = p;
    s.enrollments[p.id] = newEnrollment(p, domains[i % domains.length].id, SIM_START + (i + 1) * 15 * MINUTE);
  });
  log(s, "info", null, `List built: ${prospects.length} prospects matched the ICP. Research starts now.`);
  return s;
}

/* ---------------- sending ---------------- */

function queueApproval(s, e, draft, gate, kind) {
  s.approvals.push({ id: nid(s, "ap"), pid: e.pid, kind, draft, checks: gate.checks, createdAt: s.now });
  if (kind === "touch") e.status = "awaiting";
  log(s, "info", e.pid, `Drafted ${draft.label} for ${s.prospects[e.pid].name}, waiting for your approval`);
}

function scheduleScriptedReply(s, p, e) {
  const sc = p.script;
  if (!sc || e.replyScheduled || sc.afterStep !== e.step) return;
  s.pendingReplies.push({ pid: p.id, at: s.now + sc.delayH * HOUR, text: sc.text });
  e.replyScheduled = true;
}

function doSend(s, e, draft) {
  const p = s.prospects[e.pid];
  const d = s.domains[e.domain];
  d.sentToday += 1;
  d.sentTotal += 1;
  s.counters.sent += 1;
  s.sent.push({ id: nid(s, "m"), pid: p.id, step: draft.step, kind: draft.kind, subject: draft.subject, at: s.now, domain: d.id, draft });
  log(s, "good", p.id, `Sent ${draft.label} to ${p.name} via ${d.id}`);
  e.approvedDraft = null;
  e.holdReason = null;
  if (draft.kind !== "touch") return;

  e.lastSubject = draft.subject;
  scheduleScriptedReply(s, p, e);
  if (e.step >= e.maxStep) {
    e.status = "completed";
    log(s, "muted", p.id, `Sequence complete for ${p.name}. Breakup sent, no more touches.`);
    return;
  }
  const days = cadenceFor(p).days;
  e.nextAt = s.now + (days[e.step] - days[e.step - 1]) * DAY;
  e.step += 1;
  e.status = "active";
}

function blockStatus(check) {
  if (check === "suppression" || check === "dnc") return "suppressed";
  if (check === "cap") return "completed";
  return "skipped";
}

function handleDue(s, e) {
  const p = s.prospects[e.pid];
  if (e.status === "queued") {
    s.counters.researched += 1;
    const hook = p.trigger?.detail ? `trigger: ${p.company} ${p.trigger.detail}` : "no trigger event found";
    log(s, "info", p.id, `Researched ${p.name} (${p.title}, ${p.company}) · fit ${p.fit} · ${hook}`);
    e.status = "active";
  }
  const draft = e.approvedDraft || composeTouch(p, e.step);
  const gate = runGate({ prospect: p, enrollment: e, draft, domain: s.domains[e.domain], now: s.now });
  const v = gate.verdict;
  s.lastGate = { pid: p.id, at: s.now, step: e.step, subject: draft.subject, checks: gate.checks, verdict: v };

  if (v.type === "escalate") {
    e.status = "escalated";
    s.counters.escalated += 1;
    log(s, "bad", p.id, `Escalated ${p.name} to a human: ${v.reason}`);
  } else if (v.type === "block") {
    e.status = blockStatus(v.check);
    if (v.check !== "cap") s.counters.blocked += 1;
    log(s, "warn", p.id, `Gate blocked ${p.name}: ${v.reason}`);
  } else if (v.type === "hold") {
    e.nextAt = v.until || s.now + 2 * HOUR;
    if (e.holdReason !== v.check) {
      s.counters.held += 1;
      log(s, "hold", p.id, `Held ${p.name}: ${v.reason}`);
    }
    e.holdReason = v.check;
  } else if (e.approvedDraft || !s.settings.humanApproval) {
    doSend(s, e, draft);
  } else {
    e.holdReason = null;
    queueApproval(s, e, draft, gate, "touch");
  }
}

/* ---------------- replies & booking ---------------- */

export function aeFor(p) {
  return AES.find((a) => a.regions.includes(p.region)) || AES[0];
}

function findSlot(s, p, ae, from) {
  let t = Math.ceil((from + DAY) / HOUR) * HOUR;
  for (let i = 0; i < 24 * 14; i += 1, t += HOUR) {
    const fits = isBusinessHours(t, p.tz, 9, 18) && isBusinessHours(t, ae.tz, 8, 17) && localParts(t, p.tz).hour !== 12;
    if (fits && !s.meetings.some((m) => m.at === t && m.ae === ae.name)) return t;
  }
  return nextBusinessOpen(from + DAY, p.tz);
}

function book(s, p, e, replyText) {
  const ae = aeFor(p);
  const at = findSlot(s, p, ae, s.now);
  const whenLabel = `${fmtLocalLong(at, p.tz)} ${tzCity(p.tz)} time`;
  const meeting = { id: nid(s, "mt"), pid: p.id, ae: ae.name, aeTz: ae.tz, at, whenLabel };
  meeting.brief = composeHandoff(p, meeting, { step: Math.max(1, e.step - 1), replyText });
  s.meetings.push(meeting);
  s.counters.meetings += 1;
  log(s, "book", p.id, `Booked ${p.name} for ${whenLabel} on ${ae.name}'s calendar. Handoff brief sent.`);
  return meeting;
}

function resumeAfterOoo(s, returnDay) {
  if (!returnDay) return s.now + 5 * DAY;
  let t = s.now;
  for (let i = 0; i < 40; i += 1, t += DAY) {
    if (localParts(t, HOME_TZ).day === returnDay) return t + DAY;
  }
  return s.now + 5 * DAY;
}

function addReferral(s, p, name) {
  const id = `ref-${name.toLowerCase().replace(/[^a-z]+/g, "-")}`;
  if (s.prospects[id]) return;
  const domain = p.email.split("@")[1];
  const ref = {
    id, name, title: "Head of RevOps", company: p.company, vertical: p.vertical, size: p.size, tz: p.tz, region: p.region,
    email: `${name.split(" ")[0].toLowerCase()}@${domain}`, estatus: "verified", fit: Math.min(95, p.fit + 20),
    trigger: { type: "referral", by: firstName(p), detail: `${p.name} suggested I reach out` }, flags: {}, script: null, referredBy: p.id,
  };
  s.prospects[id] = ref;
  s.enrollments[id] = newEnrollment(ref, s.enrollments[p.id].domain, s.now + 2 * HOUR);
  log(s, "good", id, `Referral captured: ${name} at ${p.company}, enrolled with a warm intro`);
}

// A reply the gate holds (paused domain, cap) waits on the enrollment and goes out
// once it clears. It never changes the conversation's status.
function holdReply(s, e, draft, v) {
  e.pendingReply = { draft, at: v.until || s.now + HOUR };
  log(s, "hold", e.pid, `Reply to ${s.prospects[e.pid].name} held: ${v.reason}`);
}

function sendHeldReplies(s) {
  Object.values(s.enrollments)
    .filter((e) => e.pendingReply && e.pendingReply.at <= s.now)
    .forEach((e) => {
      const p = s.prospects[e.pid];
      const { draft } = e.pendingReply;
      const v = runGate({ prospect: p, enrollment: e, draft, domain: s.domains[e.domain], now: s.now, mode: "reply" }).verdict;
      if (v.type === "send") {
        e.pendingReply = null;
        doSend(s, e, draft);
      } else if (v.type === "hold") {
        e.pendingReply = { draft, at: v.until || s.now + HOUR };
      } else {
        e.pendingReply = null;
        log(s, "warn", p.id, `Held reply to ${p.name} dropped: ${v.reason}`);
      }
    });
}

function draftReply(s, p, e, label, ctx) {
  const draft = composeReply(p, label, { subject: e.lastSubject, ...ctx });
  const gate = runGate({ prospect: p, enrollment: e, draft, domain: s.domains[e.domain], now: s.now, mode: "reply" });
  if (s.settings.humanApproval) queueApproval(s, e, draft, gate, "reply");
  else if (gate.verdict.type === "send") doSend(s, e, draft);
  else if (gate.verdict.type === "hold") holdReply(s, e, draft, gate.verdict);
}

function receiveReply(s, pid, text, source = "prospect") {
  const p = s.prospects[pid];
  const e = s.enrollments[pid];
  const cls = classifyReply(text);
  const item = { id: nid(s, "in"), pid, text, at: s.now, cls, source, outcome: "" };
  s.inbox.push(item);
  // Whatever they said, the script for this person has been overtaken by a real reply.
  s.pendingReplies = s.pendingReplies.filter((r) => r.pid !== pid);
  if (cls.label !== "ooo") {
    s.approvals = s.approvals.filter((a) => !(a.pid === pid && a.kind === "touch"));
    s.counters.replies += 1;
    e.inThread = true;
    e.lastReplyLabel = cls.label;
  }
  log(s, "reply", pid, `${p.name} replied · classified ${cls.name} (${Math.round(cls.confidence * 100)}%)`);

  // Once a contact is suppressed or escalated, automation never acts on them again.
  if (["suppressed", "escalated", "closed"].includes(e.status)) {
    item.outcome = "Contact is off-limits to automation. Routed to a human, no automated action";
    return;
  }

  const L = cls.label;
  if (L === "interested") {
    const m = book(s, p, e, text);
    e.status = "booked";
    item.outcome = `Booked ${m.whenLabel} with ${m.ae}`;
    draftReply(s, p, e, "interested", { meetingAt: m.whenLabel });
  } else if (L === "send_info" || L === "objection" || L === "wrong_person") {
    e.status = "replied";
    item.outcome = "Sequence paused, reply drafted";
    draftReply(s, p, e, L, { referral: cls.referral });
    if (L === "wrong_person" && cls.referral) {
      addReferral(s, p, cls.referral);
      item.outcome = `Referral to ${cls.referral} captured and enrolled`;
    }
  } else if (L === "not_now") {
    e.status = "nurture";
    e.nurtureAt = s.now + 75 * DAY;
    item.outcome = `Nurture: re-engage ${fmtLocalLong(e.nurtureAt, p.tz).split(",")[0]} on a fresh trigger`;
    draftReply(s, p, e, "not_now", {});
  } else if (L === "ooo") {
    if (OPEN.has(e.status) || e.status === "awaiting") {
      s.approvals = s.approvals.filter((a) => !(a.pid === pid && a.kind === "touch"));
      e.status = "active";
      e.nextAt = resumeAfterOoo(s, cls.returnDay);
      item.outcome = `Auto-reply: not counted, resume ${fmtLocalLong(e.nextAt, p.tz).split(",")[0]}`;
      log(s, "hold", pid, `Out-of-office for ${p.name}. Sequence paused, resumes ${fmtLocalLong(e.nextAt, p.tz)}`);
    } else {
      item.outcome = "Auto-reply: not counted, conversation state unchanged";
    }
  } else if (L === "unsubscribe") {
    e.status = "suppressed";
    s.prospects[pid] = { ...p, flags: { ...p.flags, unsubscribed: true } };
    item.outcome = "Suppressed permanently, nothing else will send";
    log(s, "warn", pid, `${p.name} opted out. Suppressed across every sequence.`);
  } else if (L === "not_interested") {
    e.status = "closed";
    item.outcome = "Closed politely, no further touches";
  } else if (L === "negative") {
    e.status = "escalated";
    s.counters.escalated += 1;
    s.prospects[pid] = { ...p, flags: { ...p.flags, unsubscribed: true } };
    item.outcome = "Escalated to a human. No auto-reply, contact suppressed";
    log(s, "bad", pid, `Hostile reply from ${p.name}. Escalated to a human, never answered by the bot.`);
  } else {
    e.status = "replied";
    item.outcome = "Routed to a human to read";
  }
}

/* ---------------- clock ---------------- */

function rollDomains(s) {
  const key = utcDayKey(s.now);
  Object.values(s.domains).forEach((d) => {
    if (d.dayKey === key) return;
    d.dayKey = key;
    d.sentToday = 0;
    if (d.rampPerDay && d.cap < 40) {
      d.cap = Math.min(40, d.cap + d.rampPerDay);
      d.warmup = d.cap >= 40 ? "Warm" : "Warming up";
    }
  });
}

function tickHour(s) {
  s.now += HOUR;
  rollDomains(s);
  const due = s.pendingReplies.filter((r) => r.at <= s.now);
  s.pendingReplies = s.pendingReplies.filter((r) => r.at > s.now);
  due.forEach((r) => receiveReply(s, r.pid, r.text));
  sendHeldReplies(s);
  Object.values(s.enrollments)
    .filter((e) => OPEN.has(e.status) && e.nextAt <= s.now)
    .sort((a, b) => a.nextAt - b.nextAt)
    .forEach((e) => handleDue(s, e));
}

export function advance(state, hours = 1) {
  const s = clone(state);
  for (let i = 0; i < hours; i += 1) tickHour(s);
  return s;
}

export function isSettled(state) {
  return !state.pendingReplies.length && !Object.values(state.enrollments).some((e) => OPEN.has(e.status) || e.pendingReply);
}

/* ---------------- human actions ---------------- */

export function approve(state, approvalId, edits = null) {
  const s = clone(state);
  const ap = s.approvals.find((a) => a.id === approvalId);
  if (!ap) return { state, result: { type: "missing" } };
  const p = s.prospects[ap.pid];
  const e = s.enrollments[ap.pid];
  const draft = edits ? { ...ap.draft, ...edits } : ap.draft;
  const mode = ap.kind === "reply" ? "reply" : "touch";
  const gate = runGate({ prospect: p, enrollment: e, draft, domain: s.domains[e.domain], now: s.now, mode });
  const v = gate.verdict;
  if (v.type === "block" || v.type === "escalate") {
    ap.draft = draft;
    ap.checks = gate.checks;
    ap.blocked = v.reason;
    log(s, "warn", p.id, `Gate stopped the draft for ${p.name}: ${v.reason}. Fix it or reject it.`);
    return { state: s, result: v };
  }
  s.approvals = s.approvals.filter((a) => a.id !== approvalId);
  if (v.type === "send") {
    doSend(s, e, draft);
  } else if (ap.kind === "reply") {
    holdReply(s, e, draft, v);
  } else {
    e.approvedDraft = draft;
    e.status = "scheduled";
    e.nextAt = v.until || s.now + HOUR;
    log(s, "hold", p.id, `Approved for ${p.name}. ${v.reason}`);
  }
  return { state: s, result: v };
}

// Bulk approval skips drafts the gate already stopped: those need a human edit.
export function approveAll(state) {
  return state.approvals.filter((ap) => !ap.blocked).reduce((acc, ap) => approve(acc, ap.id).state, state);
}

export function reject(state, approvalId) {
  const s = clone(state);
  const ap = s.approvals.find((a) => a.id === approvalId);
  if (!ap) return state;
  s.approvals = s.approvals.filter((a) => a.id !== approvalId);
  if (ap.kind === "touch") s.enrollments[ap.pid].status = "skipped";
  log(s, "muted", ap.pid, `You rejected the draft for ${s.prospects[ap.pid].name}. Nothing was sent.`);
  return s;
}

export function injectReply(state, pid, text) {
  const s = clone(state);
  if (!s.prospects[pid]) return state;
  receiveReply(s, pid, text, "you");
  return s;
}

export function setApprovalMode(state, humanApproval) {
  const s = clone(state);
  s.settings.humanApproval = humanApproval;
  log(s, "info", null, humanApproval ? "Human approval on: every draft waits for a person." : "Autopilot on: drafts that pass the gate send automatically.");
  return s;
}

export function bounceSpike(state, domainId) {
  const s = clone(state);
  const d = s.domains[domainId];
  d.sentTotal = Math.max(d.sentTotal, 20);
  d.bounces += Math.ceil(d.sentTotal * 0.07);
  d.paused = true;
  log(s, "bad", null, `Bounce spike on ${d.id}: ${((d.bounces / d.sentTotal) * 100).toFixed(1)}% > 3%. Domain auto-paused, every send on it is held.`);
  return s;
}

export function resumeDomain(state, domainId) {
  const s = clone(state);
  const d = s.domains[domainId];
  d.paused = false;
  d.bounces = 0;
  log(s, "good", null, `${d.id} reviewed and resumed. Bounced addresses suppressed, rate reset.`);
  return s;
}

export function addProspect(state, prospect) {
  if (state.enrollments[prospect.id]) return state;
  const s = clone(state);
  const domains = Object.keys(s.domains);
  s.prospects[prospect.id] = prospect;
  s.enrollments[prospect.id] = newEnrollment(prospect, domains[0], s.now);
  log(s, "info", prospect.id, `${prospect.name} added to the list from the Gate lab`);
  return s;
}
