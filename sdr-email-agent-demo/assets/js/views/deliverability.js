// Deliverability: sending domains as a budget. Caps, warm-up, bounce/complaint guards, auto-pause.

import { esc, toast } from "../ui/dom.js";
import { bounceSpike, resumeDomain } from "../engine/sim.js";
import { THRESHOLDS } from "../engine/gate.js";
import { DAY, SIM_START, localParts, HOME_TZ } from "../engine/clock.js";
import { store } from "../store.js";

const rate = (n, d) => (d ? (n / d) * 100 : 0);

function domainCard(d) {
  const used = d.cap ? Math.min(100, (d.sentToday / d.cap) * 100) : 0;
  const br = rate(d.bounces, Math.max(d.sentTotal, 1));
  const cr = rate(d.complaints, Math.max(d.sentTotal, 1));
  const capTone = used >= 100 ? "warn" : "";
  const brTone = br > THRESHOLDS.maxBounceRate * 100 ? "bad" : br > 2 ? "warn" : "";
  return `<div class="card"><h3>📮 ${esc(d.id)} <span class="r"><span class="health${d.paused ? " paused" : ""}">${d.paused ? "Auto-paused" : "Healthy"}</span></span></h3>
    <div class="small muted">${esc(d.warmup)} · daily cap ${d.cap}${d.rampPerDay ? `, ramping +${d.rampPerDay}/day to 40` : ""}</div>
    <div class="dstat"><div><b>${d.sentToday}/${d.cap}</b><span>sent today</span></div><div><b>${d.sentTotal}</b><span>sent total</span></div>
      <div><b>${br.toFixed(1)}%</b><span>bounce (limit ${THRESHOLDS.maxBounceRate * 100}%)</span></div></div>
    <div class="small" style="margin-bottom:4px">Today's budget</div><div class="meter ${capTone}"><i style="width:${used}%"></i></div>
    <div class="small" style="margin:10px 0 4px">Bounce rate vs. auto-pause line</div><div class="meter ${brTone}"><i style="width:${Math.min(100, (br / (THRESHOLDS.maxBounceRate * 100)) * 100)}%"></i></div>
    <div class="small muted" style="margin-top:6px">Complaints ${cr.toFixed(2)}% (limit ${(THRESHOLDS.maxComplaintRate * 100).toFixed(1)}%)</div>
    <div class="bar-actions">${d.paused
      ? `<button class="btn good sm" data-resume="${esc(d.id)}">Review &amp; resume</button>`
      : `<button class="btn danger sm" data-spike="${esc(d.id)}">Simulate a bounce spike</button>`}</div></div>`;
}

function perDay(s) {
  const days = Math.max(1, Math.min(16, Math.ceil((s.now - SIM_START) / DAY)));
  const counts = Array.from({ length: days }, () => 0);
  s.sent.forEach((m) => {
    const i = Math.floor((m.at - SIM_START) / DAY);
    if (i >= 0 && i < days) counts[i] += 1;
  });
  const max = Math.max(1, ...counts);
  return `<div class="chart">${counts.map((c, i) => {
    const d = localParts(SIM_START + i * DAY, HOME_TZ);
    return `<div class="b"><em>${c || ""}</em><i style="height:${(c / max) * 100}%"></i><span>${d.weekday[0]}${d.day}</span></div>`;
  }).join("")}</div>`;
}

function holdsHTML(s) {
  const held = Object.values(s.enrollments).filter((e) => e.holdReason && ["active", "scheduled"].includes(e.status));
  if (!held.length) return `<div class="muted small">Nothing is being held right now.</div>`;
  const why = { window: "Outside their business hours", budget: "Domain cap or pause", lock: "Conversation open" };
  return held.map((e) => `<div class="ev hold"><span class="tm">${esc(e.domain.split(".")[0])}</span><span class="dot"></span>
    <span class="tx"><button class="plink" data-pid="${esc(e.pid)}">${esc(s.prospects[e.pid].name)}</button> · ${esc(why[e.holdReason] || e.holdReason)}</span></div>`).join("");
}

export function mountDeliverability(el) {
  el.innerHTML = `<div class="vhead"><div><h1>Deliverability</h1><p>One burned domain ends outbound. The agent spends sending reputation like a budget: verify first, cap per day, warm up slowly, and pause itself on a bounce or complaint spike.</p></div></div>
    <div class="grid g2" id="dl-domains"></div>
    <div class="split" style="margin-top:14px"><div class="card"><h3>📊 Sends per day <span class="r small muted">all domains, sim days</span></h3><div id="dl-chart"></div></div>
      <div class="card"><h3>⏸ Held right now</h3><div id="dl-holds"></div></div></div>`;
  el.addEventListener("click", (e) => {
    const spike = e.target.closest("[data-spike]");
    const resume = e.target.closest("[data-resume]");
    if (spike) {
      store.set(bounceSpike(store.get(), spike.dataset.spike));
      toast(`${spike.dataset.spike} auto-paused: bounce rate over 3%. Sends on it are held.`, "bad");
    }
    if (resume) {
      store.set(resumeDomain(store.get(), resume.dataset.resume));
      toast(`${resume.dataset.resume} resumed after review.`, "good");
    }
  });
  return (s) => {
    el.querySelector("#dl-domains").innerHTML = Object.values(s.domains).map(domainCard).join("");
    el.querySelector("#dl-chart").innerHTML = perDay(s);
    el.querySelector("#dl-holds").innerHTML = holdsHTML(s);
  };
}
