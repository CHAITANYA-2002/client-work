// Inbox: every reply, how it was classified, the phrases that decided it, and what the agent did.

import { esc, homeTime, toast } from "../ui/dom.js";
import { injectReply } from "../engine/sim.js";
import { LABELS } from "../engine/classifier.js";
import { store } from "../store.js";

const TONE = { good: "good", info: "info", warn: "warn", bad: "bad", muted: "" };
export const SAMPLE_REPLIES = [
  "Sure, let's talk. Does Thursday work?",
  "We already have a vendor for this, thanks.",
  "Please take me off your list.",
  "Send me a case study first.",
  "Not the right person, try reaching out to Maria Lopez.",
  "Out of office until the 9th.",
  "This is spam. I'll report you.",
];

// Marks every matched phrase. Works on raw-text ranges (merged when they overlap), escapes last.
export function highlight(text, signals) {
  const raw = String(text);
  const lower = raw.toLowerCase();
  const ranges = [];
  new Set(signals).forEach((sig) => {
    const i = lower.indexOf(String(sig).toLowerCase());
    if (i >= 0) ranges.push([i, i + sig.length]);
  });
  ranges.sort((a, b) => a[0] - b[0]);
  const merged = ranges.reduce((acc, r) => {
    const last = acc.at(-1);
    return last && r[0] <= last[1] ? [...acc.slice(0, -1), [last[0], Math.max(last[1], r[1])]] : [...acc, r];
  }, []);
  let out = "";
  let pos = 0;
  merged.forEach(([a, b]) => {
    out += `${esc(raw.slice(pos, a))}<mark>${esc(raw.slice(a, b))}</mark>`;
    pos = b;
  });
  return out + esc(raw.slice(pos));
}

export function classificationHTML(cls) {
  const conf = Math.round(cls.confidence * 100);
  const alts = (cls.alternatives || []).map((a) => `${LABELS[a.label].name} (${a.score})`).join(", ");
  return `<dl class="kv">
    <dt>Classified as</dt><dd><span class="pill ${TONE[cls.tone]}">${esc(cls.name)}</span></dd>
    <dt>Confidence</dt><dd>${conf}%<div class="conf"><i style="width:${conf}%"></i></div></dd>
    <dt>Signals</dt><dd>${cls.signals.length ? cls.signals.map((x) => `<span class="pill">${esc(x)}</span>`).join(" ") : "none matched"}</dd>
    ${alts ? `<dt>Also considered</dt><dd class="muted">${esc(alts)}</dd>` : ""}
    <dt>Agent's move</dt><dd>${esc(cls.action)}</dd></dl>`;
}

function contactedOptions(s) {
  const ids = [...new Set(s.sent.map((m) => m.pid))];
  return ids.map((id) => `<option value="${esc(id)}">${esc(s.prospects[id].name)} · ${esc(s.prospects[id].company)}</option>`).join("");
}

export function mountInbox(el) {
  el.innerHTML = `<div class="vhead"><div><h1>Inbox</h1><p>Every human reply stops the sequence instantly. The agent reads it, labels it, shows its reasoning, and takes the next step.</p></div></div>
    <div class="card" style="margin-bottom:14px"><h3>✍️ Reply as a prospect <span class="r small muted">try to trip it up</span></h3>
      <div class="grid" style="grid-template-columns:260px 1fr auto;align-items:start" id="ib-form">
        <select class="input" id="ib-who" aria-label="Prospect"></select>
        <textarea class="input" id="ib-text" rows="2" placeholder="Type a reply, e.g. 'Not interested, thanks.'" aria-label="Reply text"></textarea>
        <button class="btn primary" id="ib-send">Deliver reply</button>
      </div>
      <div class="chips" style="margin-top:10px">${SAMPLE_REPLIES.map((t) => `<button class="chip" data-sample="${esc(t)}">${esc(t)}</button>`).join("")}</div>
    </div>
    <div class="two-pane"><div class="card" style="padding:8px"><div class="list" id="ib-list"></div></div><div id="ib-detail"></div></div>`;
  let selected = null;

  el.addEventListener("click", (e) => {
    const sample = e.target.closest("[data-sample]");
    if (sample) el.querySelector("#ib-text").value = sample.dataset.sample;
    const item = e.target.closest("[data-in]");
    if (item) {
      selected = item.dataset.in;
      update(store.get());
    }
    if (e.target.closest("#ib-send")) {
      const pid = el.querySelector("#ib-who").value;
      const text = el.querySelector("#ib-text").value.trim().slice(0, 1000);
      if (!pid) return toast("Run the agent first: you can only reply as someone who was emailed.");
      if (!text) return toast("Type a reply first.");
      const next = injectReply(store.get(), pid, text);
      selected = next.inbox.at(-1).id;
      store.set(next);
      el.querySelector("#ib-text").value = "";
      toast(`Classified: ${next.inbox.at(-1).cls.name}`, "good");
    }
  });

  let optionsKey = "";
  function update(s) {
    const items = [...s.inbox].reverse();
    if (!items.some((r) => r.id === selected)) selected = items[0]?.id || null;
    const key = s.sent.length;
    if (key !== optionsKey) {
      const sel = el.querySelector("#ib-who");
      const keep = sel.value;
      sel.innerHTML = contactedOptions(s) || `<option value="">Nobody emailed yet</option>`;
      if (keep) sel.value = keep;
      optionsKey = key;
    }
    el.querySelector("#ib-list").innerHTML = items.length
      ? items.map((r) => {
          const p = s.prospects[r.pid];
          return `<button class="li${r.id === selected ? " active" : ""}" data-in="${r.id}"><div class="top">${esc(p.name)}<span class="pill ${TONE[r.cls.tone]}">${esc(r.cls.name)}</span></div>
            <div class="sub">${esc(r.text)}</div><div class="sub">${homeTime(r.at)} PT${r.source === "you" ? " · typed by you" : ""}</div></button>`;
        }).join("")
      : `<div class="empty small">No replies yet.</div>`;
    const r = s.inbox.find((x) => x.id === selected);
    el.querySelector("#ib-detail").innerHTML = r
      ? `<div class="card"><h3>💬 ${esc(s.prospects[r.pid].name)}, ${esc(s.prospects[r.pid].company)}</h3>
          <div class="quote">${highlight(r.text, r.cls.signals)}</div>
          <div style="margin-top:14px">${classificationHTML(r.cls)}</div>
          <div class="verdict ${r.cls.label === "negative" ? "escalate" : r.cls.label === "interested" ? "send" : "hold"}" style="margin-top:14px">
            <span class="vi">${r.cls.label === "interested" ? "📅" : r.cls.label === "negative" ? "🚨" : "➜"}</span><div>What happened<div class="small" style="font-weight:500">${esc(r.outcome)}</div></div></div></div>`
      : `<div class="card empty"><div class="ei">💬</div>Replies show up here as prospects answer.</div>`;
  }
  return update;
}
