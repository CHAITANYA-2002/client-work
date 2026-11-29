// Prospects table + the per-prospect drawer (profile, ICP reasons, timeline, emails).

import { esc, eventRow, fitCls, initials, renderMail, stagePill, STAGES } from "../ui/dom.js";
import { fmtLocal, fmtLocalLong, tzCity } from "../engine/clock.js";
import { scoreICP } from "../engine/icp.js";

const FILTERS = [
  ["all", "All"], ["pipeline", "In sequence"], ["approval", "Needs approval"], ["replied", "Replied"],
  ["booked", "Booked"], ["nurture", "Nurture"], ["done", "Finished"], ["blocked", "Stopped by gate"],
];

function nextLabel(s, e, p) {
  if (["queued", "active", "scheduled"].includes(e.status)) return `${fmtLocal(e.nextAt, p.tz)} local`;
  if (e.status === "awaiting") return "Your approval";
  const m = s.meetings.find((x) => x.pid === p.id);
  if (m) return `Call ${fmtLocal(m.at, p.tz)} local`;
  return "—";
}

function rowsHTML(s, q, filter) {
  const needle = q.trim().toLowerCase();
  return Object.values(s.enrollments)
    .filter((e) => filter === "all" || (STAGES[e.status]?.col || "pipeline") === filter)
    .map((e) => ({ e, p: s.prospects[e.pid] }))
    .filter(({ p }) => !needle || `${p.name} ${p.company} ${p.title} ${p.vertical}`.toLowerCase().includes(needle))
    .sort((a, b) => b.p.fit - a.p.fit)
    .map(({ e, p }) => `<tr data-pid="${esc(p.id)}">
      <td><b>${esc(p.name)}</b><div class="small muted">${esc(p.email)}</div></td>
      <td>${esc(p.title)}<div class="small muted">${esc(p.company)}</div></td>
      <td><span class="pill">${esc(p.vertical)}</span></td>
      <td><span class="fit ${fitCls(p.fit)}">${p.fit}</span></td>
      <td style="max-width:240px;white-space:normal" class="small">${esc(p.trigger?.detail ? `${p.company} ${p.trigger.detail}` : "No trigger found")}</td>
      <td>${stagePill(e.status)}</td>
      <td class="small">${e.step > e.maxStep ? e.maxStep : e.step}/${e.maxStep}</td>
      <td class="small mono">${esc(nextLabel(s, e, p))}</td>
      <td class="small muted">${esc(tzCity(p.tz))}</td></tr>`)
    .join("");
}

export function mountProspects(el) {
  el.innerHTML = `<div class="vhead"><div><h1>Prospects</h1><p>The live list: who the agent is working, where each one is, and what happens next, in their own timezone.</p></div></div>
    <div class="tools"><input class="input" id="pr-q" placeholder="Search name, company, title…" aria-label="Search prospects">
      <div class="chips" id="pr-f">${FILTERS.map(([k, l], i) => `<button class="chip${i ? "" : " on"}" data-f="${k}">${l}</button>`).join("")}</div></div>
    <div class="tbl-wrap"><table class="t"><thead><tr><th>Prospect</th><th>Role</th><th>Vertical</th><th>Fit</th><th>Trigger</th><th>Stage</th><th>Touch</th><th>Next</th><th>TZ</th></tr></thead>
    <tbody id="pr-body"></tbody></table></div>`;
  let filter = "all";
  let last = null;
  const render = () => {
    if (!last) return;
    const html = rowsHTML(last, el.querySelector("#pr-q").value, filter);
    el.querySelector("#pr-body").innerHTML = html || `<tr><td colspan="9" class="empty">No one matches.</td></tr>`;
  };
  el.querySelector("#pr-q").addEventListener("input", render);
  el.querySelector("#pr-f").addEventListener("click", (e) => {
    const b = e.target.closest("[data-f]");
    if (!b) return;
    filter = b.dataset.f;
    el.querySelectorAll("#pr-f .chip").forEach((c) => c.classList.toggle("on", c === b));
    render();
  });
  return (s) => {
    last = s;
    render();
  };
}

/* ---------------- drawer ---------------- */

export function drawerHTML(s, pid) {
  const p = s.prospects[pid];
  const e = s.enrollments[pid];
  if (!p || !e) return "";
  const icp = scoreICP(p);
  const evs = s.events.filter((ev) => ev.pid === pid).reverse();
  const mails = s.sent.filter((m) => m.pid === pid).reverse();
  const meeting = s.meetings.find((m) => m.pid === pid);
  const flags = Object.entries(p.flags || {}).filter(([, v]) => v).map(([k]) => `<span class="pill bad">${esc(k)}</span>`).join(" ");
  return `<div class="drawer-head"><div class="avatar">${initials(p.name)}</div><div><b style="font-size:16px">${esc(p.name)}</b>
      <div class="small muted">${esc(p.title)}, ${esc(p.company)} · ${esc(p.email)}</div></div><button class="x" data-close aria-label="Close">✕</button></div>
    <div class="drawer-body">
      <div class="card"><h3>Status</h3><div class="chips">${stagePill(e.status)}<span class="pill">Touch ${Math.min(e.step, e.maxStep)}/${e.maxStep}</span>
        <span class="pill">${esc(p.vertical)} · ${esc(p.size)} people</span><span class="pill">${esc(tzCity(p.tz))} · now ${fmtLocal(s.now, p.tz)}</span>
        <span class="pill ${p.estatus === "verified" ? "good" : "bad"}">email ${esc(p.estatus)}</span>${flags}</div>
        ${meeting ? `<div class="brief"><b>📅 ${esc(meeting.whenLabel)}</b> with ${esc(meeting.ae)}</div>` : ""}</div>
      <div class="card"><h3>Why this prospect · ICP fit ${icp.score}/100</h3><div class="icp">${icp.reasons
        .map((r) => `<div class="r"><span>${esc(r.label)}</span><b>+${r.points}</b></div>`).join("")}</div>
        <div class="small muted" style="margin-top:8px">Trigger: ${esc(p.trigger?.detail ? `${p.company} ${p.trigger.detail}` : "none found, honest opener only")}</div></div>
      <div class="card"><h3>Timeline</h3><div class="tl">${evs.length ? evs.map((ev) => eventRow(ev, s.prospects, p.tz)).join("") : `<div class="muted small">Nothing yet. The agent hasn't reached ${esc(p.name.split(" ")[0])}.</div>`}</div>
        <div class="small muted" style="margin-top:6px">Times shown in ${esc(tzCity(p.tz))} local time.</div></div>
      ${mails.map((m) => `<div><div class="small muted" style="margin:0 0 6px">Sent ${fmtLocalLong(m.at, p.tz)} local · via ${esc(m.domain)}</div>${renderMail(m.draft)}</div>`).join("")}
    </div>`;
}
