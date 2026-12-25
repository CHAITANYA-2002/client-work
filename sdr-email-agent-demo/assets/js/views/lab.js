// Gate lab: build any prospect and watch the real engine score, write and gate it live.
// Plus a playground for the reply classifier.

import { esc, renderChecks, renderMail, renderVerdict, toast } from "../ui/dom.js";
import { runGate } from "../engine/gate.js";
import { composeTouch, cadenceFor } from "../engine/composer.js";
import { scoreICP } from "../engine/icp.js";
import { classifyReply } from "../engine/classifier.js";
import { HOUR, localParts, nextBusinessOpen } from "../engine/clock.js";
import { addProspect } from "../engine/sim.js";
import { classificationHTML, highlight, SAMPLE_REPLIES } from "./inbox.js";
import { store } from "../store.js";

const TZS = ["America/Los_Angeles", "America/Chicago", "America/New_York", "Europe/London", "Europe/Berlin", "Asia/Kolkata", "Asia/Tokyo", "Australia/Sydney"];
const EU = new Set(["Europe/London", "Europe/Berlin"]);
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[a-z]{2,}$/i;
const FLAGS = [["unsubscribed", "Unsubscribed"], ["complained", "Spam complaint"], ["customer", "Existing customer"], ["openDeal", "Open deal"], ["competitor", "Competitor"]];

const BASE = { name: "Riya Kapoor", title: "VP Revenue Operations", company: "Tin Harbour", email: "riya@tinharbour.example", estatus: "verified", vertical: "SaaS", size: 240, tz: "America/New_York", ttype: "funding", tdetail: "closed a $25M Series B last month", when: "business", step: "1" };
const PRESETS = {
  "Perfect fit": {},
  "No hook, low fit": { title: "Analyst", size: 40, ttype: "", tdetail: "" },
  "Catch-all email": { email: "info@tinharbour.example", estatus: "risky" },
  "Existing customer": { flags: ["customer"] },
  "3am in Tokyo": { tz: "Asia/Tokyo", when: "night" },
  "Competitor": { email: "dana@flowrival.example", name: "Dana Fox", company: "FlowRival" },
  "Spam complaint": { flags: ["complained"] },
};

const DRAFT_NOTE = {
  send: "This is the exact email that would go out:",
  hold: "Written and ready. The gate holds it and sends it the moment it clears:",
  block: "The draft the agent wrote. The gate stops it, so it is never sent:",
  escalate: "The draft the agent wrote. A human takes over instead, so it is never sent:",
};

const field = (id, label, input, cls = "") => `<div class="field ${cls}"><label for="lb-${id}">${label}</label>${input}</div>`;
const opts = (list, val) => list.map(([v, l]) => `<option value="${esc(v)}"${v === val ? " selected" : ""}>${esc(l)}</option>`).join("");

function formHTML() {
  return `<div class="form-grid" id="lb-form">
    ${field("name", "Name", `<input class="input" id="lb-name" maxlength="60">`)}
    ${field("title", "Title", `<input class="input" id="lb-title" maxlength="60">`)}
    ${field("company", "Company", `<input class="input" id="lb-company" maxlength="60">`)}
    ${field("email", "Email", `<input class="input" id="lb-email" maxlength="80">`)}
    ${field("estatus", "Verification result", `<select class="input" id="lb-estatus">${opts([["verified", "Verified mailbox"], ["risky", "Catch-all / risky"], ["invalid", "Invalid"]])}</select>`)}
    ${field("vertical", "Vertical", `<select class="input" id="lb-vertical">${opts([["SaaS", "SaaS"], ["PE", "Private equity"], ["Recruiting", "Recruiting"], ["CRE", "Commercial real estate"], ["Retail", "Retail (off-ICP)"]])}</select>`)}
    ${field("size", "Employees", `<input class="input" id="lb-size" type="number" min="1" max="100000">`)}
    ${field("tz", "Timezone", `<select class="input" id="lb-tz">${opts(TZS.map((t) => [t, t.replace("_", " ")]))}</select>`)}
    ${field("ttype", "Trigger event", `<select class="input" id="lb-ttype">${opts([["", "None found"], ["funding", "Funding round"], ["hiring", "Hiring push"], ["crm_switch", "CRM switch"], ["launch", "Product launch"]])}</select>`)}
    ${field("tdetail", "Trigger detail (finishes “&lt;Company&gt; …”)", `<input class="input" id="lb-tdetail" maxlength="90" placeholder="closed a Series B last week">`)}
    ${field("when", "Send time", `<select class="input" id="lb-when">${opts([["business", "Their business hours"], ["night", "3am their time"], ["now", "Sim clock right now"]])}</select>`)}
    ${field("step", "Which touch", `<select class="input" id="lb-step">${opts([["1", "Touch 1 · Intro"], ["2", "Touch 2"], ["3", "Touch 3"], ["4", "Touch 4"], ["5", "Touch 5 · Breakup"], ["6", "Touch 6 (over the cap)"]])}</select>`)}
    <div class="field full"><label>Flags in CRM</label><div class="checks-inline">${FLAGS.map(([k, l]) => `<label><input type="checkbox" data-flag="${k}"> ${l}</label>`).join("")}</div></div>
  </div>`;
}

function fill(el, values) {
  const v = { ...BASE, ...values };
  Object.keys(BASE).forEach((k) => { el.querySelector(`#lb-${k}`).value = v[k]; });
  el.querySelectorAll("[data-flag]").forEach((c) => { c.checked = (values.flags || []).includes(c.dataset.flag); });
}

function sendTime(when, tz) {
  const now = store.get().now;
  if (when === "now") return now;
  if (when === "business") return nextBusinessOpen(now, tz) + 2 * HOUR;
  let t = Math.ceil(now / HOUR) * HOUR;
  while (localParts(t, tz).hour !== 3) t += HOUR;
  return t;
}

function readForm(el) {
  const g = (k) => el.querySelector(`#lb-${k}`).value.trim();
  const errors = [];
  if (!g("name")) errors.push("Name is required");
  if (!g("company")) errors.push("Company is required");
  const emailOk = EMAIL_RE.test(g("email"));
  if (!emailOk) errors.push("Email looks malformed, treated as invalid");
  const flags = Object.fromEntries([...el.querySelectorAll("[data-flag]")].map((c) => [c.dataset.flag, c.checked]));
  const tz = TZS.includes(g("tz")) ? g("tz") : TZS[0];
  const prospect = {
    id: `lab-${Date.now()}`, name: g("name") || "Unnamed", title: g("title"), company: g("company") || "Unknown Co",
    email: g("email"), estatus: emailOk ? g("estatus") : "invalid", vertical: g("vertical"),
    size: Math.max(1, Math.min(100000, Number(g("size")) || 1)), tz, region: EU.has(tz) ? "EU" : "US",
    trigger: g("ttype") ? { type: g("ttype"), detail: g("tdetail") || "made a notable change recently" } : null, flags, script: null,
  };
  prospect.fit = scoreICP(prospect).score;
  return { prospect, errors, when: g("when"), step: Number(g("step")) || 1 };
}

function resultHTML({ prospect, errors, when, step }) {
  const icp = scoreICP(prospect);
  const maxStep = cadenceFor(prospect).days.length;
  const draft = composeTouch(prospect, Math.min(step, maxStep));
  const now = sendTime(when, prospect.tz);
  const domain = { id: "mail.chaitanyakhurana.com", cap: 40, sentToday: 3, sentTotal: 120, bounces: 1, complaints: 0, paused: false };
  const gate = runGate({ prospect, enrollment: { step, status: "active", maxStep }, draft, domain, now });
  const ring = icp.score >= 85 ? "var(--good)" : icp.score >= 65 ? "var(--warn)" : "var(--muted)";
  return `${errors.length ? `<div class="verdict block" style="margin:0 0 12px"><span class="vi">⚠️</span><div>${errors.map(esc).join(" · ")}</div></div>` : ""}
    <div class="card" style="margin-bottom:12px"><h3>🎯 ICP fit, computed</h3><div style="display:flex;gap:16px;align-items:center">
      <div class="score-ring" style="background:conic-gradient(${ring} ${icp.score * 3.6}deg, var(--line) 0)"><span>${icp.score}</span></div>
      <div class="icp" style="flex:1">${icp.reasons.map((r) => `<div class="r"><span>${esc(r.label)}</span><b>+${r.points}</b></div>`).join("")}</div></div></div>
    <div class="card" style="margin-bottom:12px"><h3>🛡 The 11 checks</h3>${renderChecks(gate.checks, true)}${renderVerdict(gate.verdict)}</div>
    <div class="small muted" style="margin-bottom:6px">${DRAFT_NOTE[gate.verdict.type]}</div>
    ${renderMail(draft)}
    <div class="bar-actions"><button class="btn primary" data-act="add">+ Add to the live list</button><span class="small muted">Enrolls this prospect in the running simulation.</span></div>`;
}

export function mountLab(el) {
  el.innerHTML = `<div class="vhead"><div><h1>Gate lab</h1><p>Make up any prospect and the real engine runs on it: scores the fit, writes the touch, runs all 11 checks. Try to get a bad email past it.</p></div></div>
    <div class="chips" id="lb-presets" style="margin-bottom:12px">${Object.keys(PRESETS).map((k) => `<button class="chip" data-preset="${esc(k)}">${esc(k)}</button>`).join("")}</div>
    <div class="split"><div class="card sticky-card">${formHTML()}</div><div id="lb-result"></div></div>
    <div class="card" style="margin-top:14px"><h3>💬 Reply classifier playground</h3>
      <textarea class="input" id="lb-reply" rows="3" maxlength="1000" placeholder="Paste any reply a prospect might send…"></textarea>
      <div class="chips" style="margin:10px 0">${SAMPLE_REPLIES.map((t) => `<button class="chip" data-reply="${esc(t)}">${esc(t)}</button>`).join("")}</div>
      <div id="lb-cls"></div></div>`;
  fill(el, PRESETS["Perfect fit"]);
  let current = null;
  const run = () => {
    current = readForm(el);
    el.querySelector("#lb-result").innerHTML = resultHTML(current);
  };
  const classify = () => {
    const text = el.querySelector("#lb-reply").value;
    const cls = classifyReply(text);
    el.querySelector("#lb-cls").innerHTML = text.trim()
      ? `<div class="quote" style="margin-bottom:12px">${highlight(text, cls.signals)}</div>${classificationHTML(cls)}`
      : `<div class="muted small">Type or pick a reply to see how it's read.</div>`;
  };
  el.querySelector("#lb-form").addEventListener("input", run);
  el.querySelector("#lb-form").addEventListener("change", run);
  el.querySelector("#lb-reply").addEventListener("input", classify);
  el.addEventListener("click", (e) => {
    const preset = e.target.closest("[data-preset]");
    if (preset) {
      fill(el, PRESETS[preset.dataset.preset]);
      el.querySelectorAll("#lb-presets .chip").forEach((c) => c.classList.toggle("on", c === preset));
      run();
    }
    const reply = e.target.closest("[data-reply]");
    if (reply) {
      el.querySelector("#lb-reply").value = reply.dataset.reply;
      classify();
    }
    if (e.target.closest('[data-act="add"]') && current) {
      if (current.errors.some((x) => x.includes("required"))) return toast("Fill in a name and company first.", "bad");
      store.set(addProspect(store.get(), { ...current.prospect, id: `lab-${Date.now()}` }));
      toast(`${current.prospect.name} added. The agent will research them on the next tick.`, "good");
    }
  });
  run();
  classify();
  return () => {};
}
