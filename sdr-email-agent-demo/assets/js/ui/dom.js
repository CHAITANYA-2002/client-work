// Small DOM helpers shared by every view.

import { fmtLocal, HOME_TZ } from "../engine/clock.js";

const ESC = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
export const esc = (v) => String(v ?? "").replace(/[&<>"']/g, (c) => ESC[c]);

export const $ = (sel, root = document) => root.querySelector(sel);
export const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];

export const initials = (name) => String(name).split(/\s+/).map((w) => w[0]).slice(0, 2).join("").toUpperCase();
export const pct = (n, d) => (d ? Math.round((n / d) * 100) : 0);
export const homeTime = (ms) => fmtLocal(ms, HOME_TZ);
export const fitCls = (f) => (f >= 85 ? "hi" : f >= 65 ? "mid" : "lo");

// Enrollment status → label, pill tone, board column.
export const STAGES = {
  queued: { label: "Queued", tone: "", col: "pipeline" },
  active: { label: "In sequence", tone: "accent", col: "pipeline" },
  scheduled: { label: "Approved, scheduled", tone: "hold", col: "pipeline" },
  awaiting: { label: "Awaiting approval", tone: "warn", col: "approval" },
  replied: { label: "Replied", tone: "info", col: "replied" },
  booked: { label: "Meeting booked", tone: "book", col: "booked" },
  nurture: { label: "Nurture", tone: "info", col: "nurture" },
  completed: { label: "Sequence done", tone: "", col: "done" },
  closed: { label: "Closed", tone: "", col: "done" },
  skipped: { label: "Skipped by gate", tone: "warn", col: "blocked" },
  suppressed: { label: "Suppressed", tone: "bad", col: "blocked" },
  escalated: { label: "Escalated", tone: "bad", col: "blocked" },
};

export const stagePill = (status) => {
  const s = STAGES[status] || { label: status, tone: "" };
  return `<span class="pill ${s.tone}">${esc(s.label)}</span>`;
};

export const VERDICT = {
  send: { icon: "✅", label: "Cleared to send" },
  hold: { icon: "⏸", label: "Held" },
  block: { icon: "🛑", label: "Blocked" },
  escalate: { icon: "🚨", label: "Escalated to a human" },
};

export function toast(message, tone = "") {
  const host = $("#toasts");
  if (!host) return;
  const el = document.createElement("div");
  el.className = `toast ${tone}`;
  el.textContent = message;
  host.appendChild(el);
  setTimeout(() => el.remove(), 3800);
  while (host.children.length > 4) host.firstChild.remove();
}

export function renderChecks(checks, animate = false) {
  return `<div class="checks${animate ? " anim" : ""}">${checks
    .map((c, i) => `<div class="chk ${c.status}" style="animation-delay:${i * 45}ms"><div class="n">${c.n}</div>
      <div><b>${esc(c.name)}</b><span>${esc(c.detail)}</span></div></div>`)
    .join("")}</div>`;
}

export function renderVerdict(v) {
  const meta = VERDICT[v.type];
  return `<div class="verdict ${v.type}"><span class="vi">${meta.icon}</span><div>${meta.label}<div class="small" style="font-weight:500;opacity:.85">${esc(v.reason)}</div></div></div>`;
}

export function renderMail(d, { editable = false, internal = false } = {}) {
  const body = (d.paragraphs || []).map((p) => `<p>${esc(p)}</p>`).join("");
  const subject = editable ? `<input class="input edit-subj" data-edit="subject" value="${esc(d.subject)}" aria-label="Subject">` : `<div class="mail-subj">${esc(d.subject)}</div>`;
  const text = editable
    ? `<textarea class="input" data-edit="body" rows="12" aria-label="Email body">${esc((d.paragraphs || []).join("\n\n"))}</textarea>`
    : body;
  return `<div class="mail${internal ? " internal" : ""}"><div class="mail-head">
      <div class="mail-from"><div class="avatar">${internal ? "⚙" : "M"}</div><div>
        <div class="nm">${esc(internal ? "FlowOps SDR Agent → AE (internal)" : d.from)}</div>
        <div class="ad">${esc(internal ? "Never sent to the prospect" : `${d.fromEmail} → ${d.to}`)}</div></div></div>
      <div style="margin-top:10px">${subject}</div></div>
    <div class="mail-body">${d.greeting ? `<p>${esc(d.greeting)}</p>` : ""}${text}
      ${d.signoff ? `<p style="white-space:pre-line">${esc(d.signoff)}</p>` : ""}
      ${d.footer ? `<div class="mail-foot">${esc(d.footer)}</div>` : ""}</div></div>`;
}

export function eventRow(ev, prospects, tz = HOME_TZ) {
  const p = ev.pid ? prospects[ev.pid] : null;
  let text = esc(ev.text);
  if (p) text = text.replace(esc(p.name), `<button class="plink" data-pid="${esc(p.id)}">${esc(p.name)}</button>`);
  return `<div class="ev ${ev.level}"><span class="tm">${fmtLocal(ev.at, tz)}</span><span class="dot"></span><span class="tx">${text}</span></div>`;
}
