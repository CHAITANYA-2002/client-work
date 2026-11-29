// Console: the live view of the agent working the list.

import { esc, eventRow, initials, pct, renderChecks, renderVerdict, STAGES } from "../ui/dom.js";
import { fmtLocal, tzCity } from "../engine/clock.js";
import { store } from "../store.js";

const COLUMNS = [
  ["pipeline", "In sequence", "var(--accent)"],
  ["approval", "Needs approval", "var(--warn)"],
  ["replied", "Replied", "#c026d3"],
  ["booked", "Booked", "var(--book)"],
  ["nurture", "Nurture", "var(--hold)"],
  ["done", "Finished", "#94a3b8"],
  ["blocked", "Stopped by gate", "var(--bad)"],
];

const KPI_DEFS = [
  ["researched", "Prospects researched", "var(--accent)"],
  ["sent", "Emails sent", "var(--cyan)"],
  ["replyRate", "Reply rate", "#c026d3"],
  ["meetings", "Meetings booked", "var(--book)"],
  ["blocked", "Stopped by the gate", "var(--warn)"],
  ["held", "Held for timing / budget", "var(--hold)"],
];

function metrics(s) {
  const contacted = new Set(s.sent.filter((m) => m.kind === "touch").map((m) => m.pid));
  const replied = new Set(s.inbox.filter((r) => r.cls.label !== "ooo").map((r) => r.pid));
  return {
    researched: s.counters.researched,
    sent: s.counters.sent,
    replyRate: `${pct(replied.size, contacted.size)}%`,
    meetings: s.counters.meetings,
    blocked: s.counters.blocked + s.counters.escalated,
    held: s.counters.held,
    funnel: [
      ["Targeted", Object.keys(s.prospects).length],
      ["Contacted", contacted.size],
      ["Replied", replied.size],
      ["Booked", s.meetings.length],
    ],
    subs: {
      researched: `of ${Object.keys(s.prospects).length} on the list`,
      sent: `${s.sent.filter((m) => m.kind !== "touch").length} of them replies`,
      replyRate: `${replied.size} of ${contacted.size} · replies scripted to cover every type`,
      meetings: "handed to AEs with a brief",
      blocked: `${s.counters.escalated} escalated to a human`,
      held: "never sent at 3am or over cap",
    },
  };
}

function heroHTML() {
  return `<div class="hero" id="hero"><div><h2>Two weeks of outbound, live, in about a minute.</h2>
    <p>Press Run and watch the agent research 24 prospects, write every touch, run each one through the 11-check gate,
    read the replies and book meetings. You approve the drafts. Nothing here is pre-recorded: every decision is computed.</p>
    <div class="steps"><span>🎯 Target</span><span>🔎 Research</span><span>✉️ Write</span><span>🛡 Gate</span><span>💬 Classify</span><span>📅 Book</span></div></div>
    <button class="btn primary" data-act="run">▶ Run the agent</button></div>`;
}

function kpisHTML(m, prev) {
  return KPI_DEFS.map(([k, label, color]) => {
    const bump = prev && String(prev[k]) !== String(m[k]) ? " bump" : "";
    return `<div class="kpi${bump}" style="--k:${color}"><div class="v">${esc(m[k])}</div><div class="l">${label}</div><div class="s">${esc(m.subs[k])}</div></div>`;
  }).join("");
}

function gateHTML(s, animate) {
  const g = s.lastGate;
  if (!g) {
    return `<h3>🛡 Live gate</h3><div class="empty"><div class="ei">🛡</div>The gate lights up the moment the agent tries its first send.</div>`;
  }
  const p = s.prospects[g.pid];
  return `<h3>🛡 Live gate <span class="r small">${fmtLocal(g.at, p.tz)} in ${esc(tzCity(p.tz))}</span></h3>
    <div class="gate-head"><div class="avatar">${initials(p.name)}</div>
      <div class="who"><b><button class="plink" data-pid="${esc(p.id)}">${esc(p.name)}</button></b><span>${esc(p.title)}, ${esc(p.company)} · touch ${g.step}</span></div>
      <div class="subj">“${esc(g.subject)}”</div></div>
    ${renderChecks(g.checks, animate)}${renderVerdict(g.verdict)}`;
}

function funnelHTML(m) {
  const max = Math.max(1, m.funnel[0][1]);
  return `<h3>📈 Funnel</h3><div class="funnel">${m.funnel
    .map(([l, n]) => `<div class="fn-row"><span>${l}</span><div class="bar"><i style="width:${(n / max) * 100}%"></i></div><b>${n}</b></div>`)
    .join("")}</div>`;
}

function boardHTML(s) {
  const byCol = Object.fromEntries(COLUMNS.map(([k]) => [k, []]));
  Object.values(s.enrollments).forEach((e) => {
    const col = (STAGES[e.status] || STAGES.active).col;
    byCol[col].push(e);
  });
  return COLUMNS.map(([k, label, color]) => `<div class="col"><h4>${label}<span class="c">${byCol[k].length}</span></h4>${byCol[k]
    .map((e) => {
      const p = s.prospects[e.pid];
      return `<button class="tile" style="--t:${color}" data-pid="${esc(p.id)}"><b>${esc(p.name)}</b><span>${esc(p.company)} · ${esc(STAGES[e.status]?.label || e.status)}</span></button>`;
    })
    .join("")}</div>`).join("");
}

function feedHTML(s) {
  const evs = s.events.slice(-80).reverse();
  return evs.length ? evs.map((ev) => eventRow(ev, s.prospects)).join("") : `<div class="empty">The activity feed fills as the agent works.</div>`;
}

export function mountConsole(el) {
  el.innerHTML = `<div class="vhead"><div><h1>Agent console</h1><p>Everything the SDR agent is doing right now, and why.</p></div></div>
    <div id="c-hero"></div>
    <div class="kpis" id="c-kpis"></div>
    <div class="split" style="margin-bottom:14px">
      <div class="grid"><div class="card" id="c-gate"></div><div class="card" id="c-funnel"></div></div>
      <div class="card"><h3>⚡ Activity <span class="r small muted">newest first</span></h3><div class="feed" id="c-feed"></div></div>
    </div>
    <div class="card"><h3>🗂 Pipeline board <span class="r small muted">click anyone for their full timeline</span></h3><div class="board" id="c-board"></div></div>`;
  el.addEventListener("click", (e) => {
    if (e.target.closest('[data-act="run"]')) store.run();
  });
  let prevMetrics = null;
  let lastGateKey = "";
  return function update(s) {
    el.querySelector("#c-hero").innerHTML = store.started() ? "" : heroHTML();
    const m = metrics(s);
    el.querySelector("#c-kpis").innerHTML = kpisHTML(m, prevMetrics);
    prevMetrics = m;
    const gateKey = s.lastGate ? `${s.lastGate.pid}:${s.lastGate.at}:${s.lastGate.step}` : "";
    el.querySelector("#c-gate").innerHTML = gateHTML(s, gateKey !== lastGateKey);
    lastGateKey = gateKey;
    el.querySelector("#c-funnel").innerHTML = funnelHTML(m);
    el.querySelector("#c-feed").innerHTML = feedHTML(s);
    el.querySelector("#c-board").innerHTML = boardHTML(s);
  };
}
