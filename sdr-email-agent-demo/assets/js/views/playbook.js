// Playbook: the original explainer, rendered once. Content is static and trusted.

import { CRM, CAD, SRC_TABLES, OWN_TABLES, FOOT, SC, DEC, VMETA, RLABEL } from "../data/playbook.js";
import { esc } from "../ui/dom.js";

const crmById = Object.fromEntries(CRM.map((c) => [c.id, c]));
const fitCls = (f) => (f >= 85 ? "hi" : f >= 65 ? "mid" : "lo");
const vClass = (v) => (VMETA[v] ? VMETA[v][1] : "std");
const $ = (id) => document.getElementById(id);

function renderStatic() {
  $("scenarioCount").textContent = SC.length;
  $("cadbody").innerHTML = CAD.map((r) =>
    `<tr><td>${r[0]}</td><td><b>${r[1]}</b></td><td class="when">${r[2]}</td><td>${r[3]}</td><td><span class="pill ${r[4]}">${r[4] === "data" ? "BENCHMARK" : "STD"}</span></td></tr>`).join("");

  const tblHTML = (tb, own) => `<div class="tbl${own ? " own" : ""}"><div class="tname">${own ? "🔧" : "▦"} ${tb.t}</div>${tb.f
    .map(([fn, ft]) => `<div class="fld ${ft === "pk" ? "pk" : ""} ${ft === "fk" ? "fk" : ""}"><span class="fn">${esc(fn)}</span><span class="ft">${ft && ft !== "pk" && ft !== "fk" ? esc(ft) : ft === "fk" ? "FK" : ""}</span></div>`)
    .join("")}</div>`;
  const order = ["Prospecting", "Intent &amp; signals", "Sequencing", "Comms", "Pipeline"];
  $("srcTables").innerHTML = order.flatMap((g) => SRC_TABLES.filter((t) => t.g === g)).map((t) => tblHTML(t, false)).join("");
  $("ownTables").innerHTML = OWN_TABLES.map((t) => tblHTML(t, true)).join("");

  $("dtbody").innerHTML = CRM.map((c) => `<tr><td><b>${c.name}</b><br><span style="color:var(--muted);font-size:11px">${c.email}</span></td>
    <td>${c.title}</td><td>${c.company}</td><td><span class="pill ${vClass(c.vertical)}">${c.vertical}</span></td><td>${c.size}</td>
    <td><span class="fit ${fitCls(c.fit)}">${c.fit}</span></td><td style="white-space:normal;max-width:210px">${c.trigger}</td>
    <td><span class="badge b-${c.stage}">${c.stage}</span>${c.touch && c.touch !== "gate" ? ` <span style="color:var(--muted);font-size:11px">${c.touch}</span>` : ""}</td>
    <td>${/risky|invalid/.test(c.estatus) ? `<span class="pill bad">${c.estatus}</span>` : `<span class="pill good">${c.estatus}</span>`}</td>
    <td>${c.tz.split("/")[1] || c.tz}</td></tr>`).join("");
  const cnt = (arr) => CRM.filter((c) => arr.includes(c.stage)).length;
  $("c-seq").textContent = cnt(["sequence"]);
  $("c-rep").textContent = cnt(["replied"]);
  $("c-book").textContent = cnt(["booked"]);
  $("c-sup").textContent = cnt(["suppressed"]);
}

function sidePanel(s, c) {
  const dec = DEC[s.decision];
  const row = (k, v) => `<div class="row"><span class="k">${k}</span><span class="v">${v}</span></div>`;
  return `<div class="side"><div class="card"><h4>The prospect</h4><div class="seen">
      ${row("Name", c.name)}${row("Role", `${c.title}, ${c.company}`)}
      ${row("Vertical", `<span class="pill ${vClass(c.vertical)}">${c.vertical}</span> · ${c.size} ppl`)}
      ${row("ICP fit", `<span class="fit ${fitCls(c.fit)}">${c.fit}</span> / 100`)}${row("Email", c.estatus)}${row("Timezone", c.tz)}
    </div></div>
    <div class="card"><h4>What the agent saw / did</h4><div class="seen">${s.seen.map((r) => row(esc(r[0]), esc(r[1]))).join("")}</div></div>
    <div class="card"><h4>Guardrails applied</h4><div class="gchips">${s.guards.map((g) => `<span class="pill std">${esc(g)}</span>`).join("")}</div></div>
    <div class="decision ${s.decision}"><span class="di">${dec[1]}</span><div><b>${dec[2]}</b><br><span style="font-weight:500;font-size:12px;opacity:.85">${dec[3]}</span></div></div>
  </div>`;
}

function mainColumn(s, c) {
  if (!s.email) {
    const o = s.card;
    return `<div class="outcome ${o.type}"><div class="oi">${o.icon}</div><h3>${o.title}</h3>${o.quote ? `<div class="quote">${esc(o.quote)}</div>` : ""}<p>${o.detail}</p></div>`;
  }
  const e = s.email;
  const isInt = e.internal;
  return `<div class="email ${isInt ? "internal" : ""}"><div class="ehead">
      <div class="efrom"><div class="eav ${isInt ? "int" : ""}">${isInt ? "⚙" : "M"}</div><div>
        <div class="nm">${isInt ? "FlowOps SDR Agent" : "Maya · FlowOps"}</div>
        <div class="ad">${isInt ? "FlowOps SDR Agent → Jordan (AE) · internal" : `maya@chaitanyakhurana.com → ${c.email}`}</div></div></div>
      <div class="esub">${esc(e.subject)}</div><div class="eprev">${esc(e.preview)}</div></div>
    <div class="ebody">${isInt ? '<div class="intnote">🔒 Internal note, never sent to the prospect</div>' : ""}${e.body}
      ${e.cta ? `<p><span class="cta">${esc(e.cta)} →</span> <span class="ctaurl">${esc(e.url)}</span></p>` : ""}
      <div class="esign">${isInt ? "Thanks,<br>The FlowOps SDR Agent" : "Best,<br>Maya, FlowOps"}</div>
      ${e.foot ? `<div class="cfoot">${FOOT}</div>` : ""}</div></div>`;
}

function renderScenario(id) {
  const s = SC.find((x) => x.id === id);
  const c = crmById[s.who];
  document.querySelectorAll("#rail .item").forEach((i) => i.classList.toggle("active", i.dataset.id === id));
  $("mailview").innerHTML = `<div style="margin-bottom:12px"><span class="pill data">TRIGGER</span> <b style="font-size:14px">${esc(s.trigger)}</b>
    <div class="sub" style="margin-top:4px">⏱ ${esc(s.timing)}</div></div><div class="detail">${mainColumn(s, c)}${sidePanel(s, c)}</div>`;
}

function renderRail() {
  let last = "";
  $("rail").innerHTML = SC.map((s) => {
    const head = s.group !== last ? `<div class="railgroup">${s.group}</div>` : "";
    last = s.group;
    return `${head}<button class="item" data-id="${s.id}"><span class="dot ${s.decision}"></span>${RLABEL[s.id] || s.id}</button>`;
  }).join("");
  $("rail").addEventListener("click", (e) => {
    const it = e.target.closest(".item");
    if (it) renderScenario(it.dataset.id);
  });
  renderScenario(SC[0].id);
}

export function mountPlaybook(root) {
  renderStatic();
  renderRail();
  root.querySelectorAll(".pb-tab").forEach((t) => t.addEventListener("click", () => {
    root.querySelectorAll(".pb-tab").forEach((x) => x.classList.toggle("active", x === t));
    root.querySelectorAll(".pb .panel").forEach((p) => p.classList.toggle("active", p.id === t.dataset.pb));
  }));
}
