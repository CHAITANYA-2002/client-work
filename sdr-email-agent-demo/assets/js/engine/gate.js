// The 11-check compliance & deliverability gate. Pure: same input, same verdict.
// Every check is evaluated (so the UI can show all eleven), then the verdict is
// picked by priority: escalate > block > hold > send.

import { fmtLocal, isBusinessHours, nextBusinessOpen, tzCity, DAY } from "./clock.js";
import { COMPETITOR_DOMAINS } from "../data/prospects.js";

export const CHECKS = [
  { id: "suppression", name: "Suppression list" },
  { id: "dnc", name: "Do-not-contact" },
  { id: "email", name: "Email verified" },
  { id: "personalization", name: "Personalization bar" },
  { id: "lock", name: "Conversation lock" },
  { id: "sentiment", name: "Sentiment" },
  { id: "compliance", name: "CAN-SPAM / GDPR" },
  { id: "budget", name: "Deliverability budget" },
  { id: "cap", name: "Touch cap" },
  { id: "window", name: "Send window" },
  { id: "content", name: "Content QA" },
];

export const THRESHOLDS = Object.freeze({
  minFitNoHook: 65,
  minFit: 40,
  maxBounceRate: 0.03,
  maxComplaintRate: 0.003,
  maxTouches: 5,
});

const BANNED = [
  [/\bas (we )?discussed\b/i, "fake familiarity (\"as discussed\")"],
  [/\bper our (last )?(call|conversation|chat)\b/i, "fake prior conversation"],
  [/\bguarantee(d|s)?\b/i, "guarantee claim"],
  [/\b100% (free|guaranteed|results)\b/i, "absolute claim"],
  [/\brisk[- ]free\b/i, "risk-free claim"],
  [/\b(act now|limited time|last chance|urgent)\b/i, "pressure tactic"],
  [/\bfree money\b/i, "spam phrase"],
];

const ok = (detail) => ({ status: "pass", detail });
const block = (detail) => ({ status: "block", detail });
const hold = (detail, until = null) => ({ status: "hold", detail, until });
const escalate = (detail) => ({ status: "escalate", detail });

function emailDomain(email) {
  return String(email || "").split("@")[1]?.toLowerCase() || "";
}

function checkSuppression({ prospect }) {
  const f = prospect.flags || {};
  if (f.complained) return escalate("Filed a spam complaint, alert a human");
  if (f.unsubscribed) return block("Unsubscribed, suppressed permanently");
  if (f.bounced) return block("Hard bounce on record");
  return ok("Not on the suppression list");
}

function checkDnc({ prospect }) {
  const f = prospect.flags || {};
  if (f.customer) return block("Existing customer, route to Success");
  if (f.openDeal) return block("Open deal in CRM, owned by an AE");
  if (f.competitor || COMPETITOR_DOMAINS.includes(emailDomain(prospect.email))) {
    return block("Competitor domain, never contact");
  }
  return ok("No CRM conflicts");
}

function checkEmail({ prospect }) {
  if (prospect.estatus === "verified") return ok("Mailbox verified");
  if (prospect.estatus === "risky") return block("Catch-all / risky mailbox, protect the domain");
  return block(`Email ${prospect.estatus || "unverified"}, skip`);
}

function checkPersonalization({ prospect }) {
  const hasHook = Boolean(prospect.trigger && prospect.trigger.detail);
  const fit = Number(prospect.fit) || 0;
  if (fit < THRESHOLDS.minFit) return block(`Fit ${fit} is below ${THRESHOLDS.minFit}, refuse to spray`);
  if (!hasHook && fit < THRESHOLDS.minFitNoHook) {
    return block(`No hook and fit ${fit} < ${THRESHOLDS.minFitNoHook}, refuse to spray`);
  }
  return hasHook ? ok(`Hook: ${prospect.trigger.detail}`) : ok(`No hook, fit ${fit}: honest firmographic opener`);
}

function checkLock({ enrollment }) {
  if (enrollment && ["replied", "booked", "paused"].includes(enrollment.status)) {
    return hold("A human replied, automation paused");
  }
  return ok("No open conversation");
}

function checkSentiment({ enrollment }) {
  if (enrollment && enrollment.lastReplyLabel === "negative") return escalate("Hostile reply, a human takes over");
  return ok("No negative signals");
}

function checkCompliance({ prospect, draft }) {
  if (!draft) return ok("No draft yet");
  const text = `${draft.footer || ""}`.toLowerCase();
  if (!text.includes("unsubscribe")) return block("Missing one-click opt-out");
  if (!/\d{5}/.test(text)) return block("Missing physical mailing address");
  const basis = prospect.region === "EU" ? "GDPR legitimate interest (B2B)" : "CAN-SPAM";
  return ok(`Opt-out + postal address present · ${basis}`);
}

function checkBudget({ domain, now }) {
  if (!domain) return ok("No sending domain needed");
  const sent = Math.max(domain.sentTotal, 1);
  const bounce = domain.bounces / sent;
  const complaint = domain.complaints / sent;
  if (domain.paused) return hold(`${domain.id} auto-paused, waiting on human review`);
  if (domain.sentTotal >= 10 && bounce > THRESHOLDS.maxBounceRate) {
    return hold(`Bounce rate ${(bounce * 100).toFixed(1)}% over ${THRESHOLDS.maxBounceRate * 100}%`);
  }
  if (domain.sentTotal >= 10 && complaint > THRESHOLDS.maxComplaintRate) {
    return hold(`Complaint rate ${(complaint * 100).toFixed(2)}% over limit`);
  }
  if (domain.sentToday >= domain.cap) {
    const tomorrow = (Math.floor(now / DAY) + 1) * DAY;
    return hold(`${domain.id} hit today's cap (${domain.cap}), queued for tomorrow`, tomorrow);
  }
  return ok(`${domain.sentToday}/${domain.cap} sent today on ${domain.id}`);
}

function checkCap({ enrollment }) {
  const step = enrollment ? enrollment.step : 1;
  const max = enrollment?.maxStep || THRESHOLDS.maxTouches;
  if (step > max) return block("Sequence complete after the breakup, stop");
  return ok(`Touch ${step} of ${max}`);
}

function checkWindow({ prospect, now }) {
  const local = fmtLocal(now, prospect.tz);
  if (isBusinessHours(now, prospect.tz)) return ok(`${local} in ${tzCity(prospect.tz)}, inside hours`);
  const until = nextBusinessOpen(now, prospect.tz);
  return hold(`${local} in ${tzCity(prospect.tz)}, hold until ${fmtLocal(until, prospect.tz)}`, until);
}

function checkContent({ draft, enrollment }) {
  if (!draft) return ok("No draft yet");
  const isReply = Boolean(enrollment && enrollment.inThread);
  if (!isReply && /^\s*(re|fwd?)\s*:/i.test(draft.subject || "")) return block("Fake \"Re:\" thread on a cold email");
  const text = `${draft.subject || ""}\n${(draft.paragraphs || []).join("\n")}`;
  for (const [re, label] of BANNED) {
    if (re.test(text)) return block(`Not allowed: ${label}`);
  }
  return ok("Truthful, no tricks or pressure");
}

const RUNNERS = {
  suppression: checkSuppression,
  dnc: checkDnc,
  email: checkEmail,
  personalization: checkPersonalization,
  lock: checkLock,
  sentiment: checkSentiment,
  compliance: checkCompliance,
  budget: checkBudget,
  cap: checkCap,
  window: checkWindow,
  content: checkContent,
};

function verdict(checks) {
  const first = (status) => checks.find((c) => c.status === status);
  const esc = first("escalate");
  if (esc) return { type: "escalate", reason: esc.detail, check: esc.id };
  const blk = first("block");
  if (blk) return { type: "block", reason: blk.detail, check: blk.id };
  const holds = checks.filter((c) => c.status === "hold");
  if (holds.length) {
    const timed = holds.filter((c) => c.until);
    const until = timed.length ? Math.max(...timed.map((c) => c.until)) : null;
    const lead = holds.find((c) => !c.until) || holds[0];
    return { type: "hold", reason: lead.detail, check: lead.id, until };
  }
  return { type: "send", reason: "All 11 checks passed" };
}

// In-thread replies answer a human who wrote to us: cadence-only checks don't apply.
const REPLY_EXEMPT = new Set(["personalization", "lock", "cap", "window"]);

export function runGate(input) {
  const isReply = input.mode === "reply";
  const checks = CHECKS.map((c, i) => {
    const result = isReply && REPLY_EXEMPT.has(c.id) ? ok("In-thread reply, not applicable") : RUNNERS[c.id](input);
    return { ...c, n: i + 1, ...result };
  });
  return { checks, verdict: verdict(checks) };
}
