// Meetings: what the agent booked, on whose calendar, with the AE handoff brief.

import { esc, renderMail } from "../ui/dom.js";
import { fmtLocal, localParts, tzCity } from "../engine/clock.js";

function card(s, m) {
  const p = s.prospects[m.pid];
  const d = localParts(m.at, p.tz);
  const past = m.at < s.now;
  return `<div class="card mt"><div class="mt-date"><span>${d.weekday}</span><b>${d.day}</b><span>${d.month}</span></div>
    <div><div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap"><h4><button class="plink" data-pid="${esc(p.id)}">${esc(p.name)}</button> · ${esc(p.company)}</h4>
      <span class="pill ${past ? "" : "book"}">${past ? "Held" : "Upcoming"}</span></div>
      <div class="small muted">${fmtLocal(m.at, p.tz)} ${esc(tzCity(p.tz))} for them · ${fmtLocal(m.at, m.aeTz)} ${esc(tzCity(m.aeTz))} for ${esc(m.ae)}</div>
      <details><summary>Read the handoff brief the AE got</summary><div style="margin-top:10px">${renderMail({ ...m.brief, from: "", fromEmail: "", to: "" }, { internal: true })}</div></details>
    </div></div>`;
}

export function mountMeetings(el) {
  el.innerHTML = `<div class="vhead"><div><h1>Meetings</h1><p>The agent's job ends here: a booked call on a human AE's calendar, in hours that work for both sides, with a full brief.</p></div></div>
    <div class="grid" id="mt-list"></div>`;
  let key = "";
  return (s) => {
    const k = `${s.meetings.length}:${Math.floor(s.now / 3.6e6 / 6)}`;
    if (k === key) return;
    key = k;
    const items = [...s.meetings].sort((a, b) => a.at - b.at);
    el.querySelector("#mt-list").innerHTML = items.length
      ? items.map((m) => card(s, m)).join("")
      : `<div class="card empty"><div class="ei">📅</div>No meetings yet. Interested replies get booked here automatically.</div>`;
  };
}
