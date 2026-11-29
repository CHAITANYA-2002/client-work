// Boot: navigation, top bar, drawer, toasts. Views subscribe through the store.

import { store, SPEEDS, HORIZON_DAYS } from "./store.js";
import { setApprovalMode } from "./engine/sim.js";
import { fmtLocalLong, simDay, HOME_TZ, SIM_START, DAY } from "./engine/clock.js";
import { $, $$, esc, toast } from "./ui/dom.js";
import { mountConsole } from "./views/console.js";
import { mountApprovals } from "./views/approvals.js";
import { mountInbox } from "./views/inbox.js";
import { mountProspects, drawerHTML } from "./views/prospects.js";
import { mountMeetings } from "./views/meetings.js";
import { mountDeliverability } from "./views/deliverability.js";
import { mountLab } from "./views/lab.js";
import { mountPlaybook } from "./views/playbook.js";

const VIEWS = {
  console: mountConsole, approvals: mountApprovals, inbox: mountInbox, prospects: mountProspects,
  meetings: mountMeetings, deliverability: mountDeliverability, lab: mountLab,
};
const updaters = {};
let active = "console";
let drawerPid = null;

/* ---------- top bar ---------- */
function renderTopbar(s) {
  const day = Math.min(HORIZON_DAYS, simDay(s.now));
  const progress = Math.min(100, ((s.now - SIM_START) / (HORIZON_DAYS * DAY)) * 100);
  $("#clock").innerHTML = `<span class="t">${esc(fmtLocalLong(s.now, HOME_TZ))} PT</span><span class="d">Sim day ${day} of ${HORIZON_DAYS} · San Francisco HQ</span>`;
  $("#daybar").innerHTML = `<div class="track"><div class="fill" style="width:${progress}%"></div></div><div class="lbl"><span>Mon 30 Nov</span><span>${store.finished() ? "Run complete" : store.waiting() ? `${s.approvals.length} approvals pending` : `${Math.round(progress)}%`}</span></div>`;
  const run = $("#btn-run");
  run.textContent = store.isRunning() ? "❚❚ Pause" : store.finished() ? "✓ Done" : store.waiting() ? "⏸ Waiting on you" : store.started() ? "▶ Resume" : "▶ Run";
  run.disabled = store.finished();
  $$("#speed button").forEach((b) => b.classList.toggle("on", b.dataset.speed === store.speed()));
  $("#approval-mode").checked = s.settings.humanApproval;
}

function renderBadges(s) {
  $("#count-approvals").textContent = s.approvals.length || "";
  $("#count-inbox").textContent = s.inbox.length || "";
  $("#count-meetings").textContent = s.meetings.length || "";
}

/* ---------- navigation ---------- */
function show(view) {
  if (!VIEWS[view] && view !== "playbook") view = "console";
  active = view;
  $$(".nav-btn").forEach((b) => b.classList.toggle("active", b.dataset.view === view));
  $$(".view").forEach((v) => v.classList.toggle("active", v.id === `view-${view}`));
  if (updaters[view]) updaters[view](store.get());
  if (location.hash !== `#${view}`) history.replaceState(null, "", `#${view}`);
  window.scrollTo({ top: 0 });
}

/* ---------- drawer ---------- */
function openDrawer(pid) {
  drawerPid = pid;
  $("#drawer").innerHTML = drawerHTML(store.get(), pid);
  $("#drawer").classList.add("open");
  $("#scrim").classList.add("open");
}
function closeDrawer() {
  drawerPid = null;
  $("#drawer").classList.remove("open");
  $("#scrim").classList.remove("open");
}

/* ---------- notifications from the run ---------- */
function notify(s, prev, meta) {
  if (meta.waiting) {
    toast(`⏸ The agent is waiting on you: ${s.approvals.length} drafts need approval. It resumes the moment you approve.`);
  }
  if (meta.done) {
    toast(`Run complete: ${s.counters.meetings} meetings booked, ${s.counters.sent} emails sent, ${s.counters.blocked + s.counters.escalated} stopped by the gate.`, "good");
  }
  if (!meta.tick || !prev) return;
  const lastSeen = prev.events.at(-1)?.id;
  const idx = s.events.findIndex((e) => e.id === lastSeen);
  const fresh = s.events.slice(idx + 1);
  fresh.filter((e) => e.level === "book").slice(-1).forEach((e) => toast(`📅 ${e.text.split(".")[0]}`, "book"));
  fresh.filter((e) => e.level === "bad").slice(-1).forEach((e) => toast(`🚨 ${e.text}`, "bad"));
  if (!prev.approvals.length && s.approvals.length && s.settings.humanApproval) {
    toast(`✍️ ${s.approvals.length} draft${s.approvals.length > 1 ? "s" : ""} waiting for your approval`);
  }
}

function onState(s, prev, meta) {
  renderTopbar(s);
  renderBadges(s);
  if (updaters[active] && !meta.control) updaters[active](s);
  if (drawerPid && !meta.control) {
    const top = $("#drawer").scrollTop;
    $("#drawer").innerHTML = drawerHTML(s, drawerPid);
    $("#drawer").scrollTop = top;
  }
  notify(s, prev, meta);
}

function bindChrome() {
  $(".side").addEventListener("click", (e) => {
    const b = e.target.closest(".nav-btn");
    if (b) show(b.dataset.view);
  });
  $("#btn-run").addEventListener("click", () => (store.isRunning() ? store.pause() : store.run()));
  $("#btn-step").addEventListener("click", () => store.step(6));
  $("#speed").addEventListener("click", (e) => {
    const b = e.target.closest("[data-speed]");
    if (b) store.setSpeed(b.dataset.speed);
  });
  $("#approval-mode").addEventListener("change", (e) => store.set(setApprovalMode(store.get(), e.target.checked)));
  $("#btn-reset").addEventListener("click", () => {
    if (!confirm("Reset the simulation to Monday 08:00? Your approvals, replies and lab prospects will be cleared.")) return;
    store.reset();
    toast("Fresh run. Monday, 08:00, 24 prospects.");
  });
  document.addEventListener("click", (e) => {
    if (e.target.closest("[data-close]") || e.target.id === "scrim") return closeDrawer();
    const target = e.target.closest("[data-pid]");
    if (target && !e.target.closest("select, input, textarea")) openDrawer(target.dataset.pid);
  });
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") closeDrawer();
    const typing = e.target.closest("input, textarea, select, [contenteditable]");
    if (e.code === "Space" && !typing && !e.target.closest("button")) {
      e.preventDefault();
      if (store.isRunning()) store.pause();
      else store.run();
    }
  });
  window.addEventListener("hashchange", () => show(location.hash.slice(1)));
}

function boot() {
  $("#speed").innerHTML = Object.keys(SPEEDS).map((k) => `<button data-speed="${k}">${k}</button>`).join("");
  Object.entries(VIEWS).forEach(([name, mount]) => {
    updaters[name] = mount($(`#view-${name}`));
  });
  mountPlaybook($("#view-playbook"));
  bindChrome();
  store.subscribe(onState);
  renderTopbar(store.get());
  renderBadges(store.get());
  show(location.hash.slice(1) || "console");
}

boot();
