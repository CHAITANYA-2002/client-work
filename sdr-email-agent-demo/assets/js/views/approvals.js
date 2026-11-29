// Approvals: every draft waits here for a human. Edits are re-checked by the gate.

import { esc, homeTime, renderChecks, renderMail, toast } from "../ui/dom.js";
import { approve, approveAll, reject } from "../engine/sim.js";
import { store } from "../store.js";

function listHTML(s, selected) {
  if (!s.approvals.length) return "";
  return s.approvals
    .map((a) => {
      const p = s.prospects[a.pid];
      const tone = a.blocked ? "bad" : a.kind === "reply" ? "info" : "accent";
      return `<button class="li${a.id === selected ? " active" : ""}" data-ap="${a.id}">
        <div class="top">${esc(p.name)}<span class="pill ${tone}">${a.blocked ? "Stopped by gate" : esc(a.draft.label)}</span></div>
        <div class="sub">${esc(a.draft.subject)}</div><div class="sub">${esc(p.company)} · drafted ${homeTime(a.createdAt)} PT</div></button>`;
    })
    .join("");
}

function detailHTML(s, ap) {
  const p = s.prospects[ap.pid];
  const reply = s.inbox.filter((r) => r.pid === ap.pid).at(-1);
  const context = ap.kind === "reply" && reply
    ? `<div class="card" style="margin-bottom:12px"><h3>💬 Replying to</h3><div class="quote">${esc(reply.text)}</div>
       <div class="small muted" style="margin-top:6px">Classified <b>${esc(reply.cls.name)}</b> · ${esc(reply.outcome)}</div></div>`
    : "";
  return `${context}${renderMail(ap.draft, { editable: true })}
    <div class="bar-actions">
      <button class="btn good" data-act="approve">✓ Approve &amp; send</button>
      <button class="btn danger" data-act="reject">Reject, don't send</button>
      <span class="small muted">Edit freely. Your edit is re-run through the gate before it goes, so "guaranteed" or a fake "Re:" will be stopped.</span>
    </div>
    <div class="card" style="margin-top:12px"><h3>🛡 Gate result for this draft <span class="r small muted">${esc(p.name)} · ${esc(p.tz)}</span></h3>${renderChecks(ap.checks)}</div>`;
}

function readEdits(el, ap) {
  const subject = el.querySelector('[data-edit="subject"]')?.value ?? ap.draft.subject;
  const body = el.querySelector('[data-edit="body"]')?.value ?? "";
  const paragraphs = body.split(/\n\s*\n/).map((x) => x.trim()).filter(Boolean);
  return { subject: subject.trim(), paragraphs: paragraphs.length ? paragraphs : ap.draft.paragraphs };
}

export function mountApprovals(el) {
  el.innerHTML = `<div class="vhead"><div><h1>Approvals</h1><p>The agent drafts, a human approves. Nothing goes to a prospect without passing the gate, twice.</p></div>
      <div class="actions"><button class="btn primary" data-act="all">Approve all</button></div></div>
    <div class="two-pane"><div class="card" style="padding:8px"><div class="list" id="ap-list"></div></div><div id="ap-detail"></div></div>`;
  let selected = null;
  let shownId = null;

  const renderDetail = (s) => {
    const ap = s.approvals.find((a) => a.id === selected);
    const host = el.querySelector("#ap-detail");
    if (!ap) {
      shownId = null;
      host.innerHTML = `<div class="card empty"><div class="ei">📭</div>${s.approvals.length ? "Pick a draft to review." : "Nothing waiting. Run the agent and drafts will land here."}</div>`;
      return;
    }
    if (shownId === ap.id && host.dataset.v === String(ap.checks.map((c) => c.status).join())) return;
    shownId = ap.id;
    host.dataset.v = ap.checks.map((c) => c.status).join();
    host.innerHTML = detailHTML(s, ap);
  };

  el.addEventListener("click", (e) => {
    const s = store.get();
    const item = e.target.closest("[data-ap]");
    if (item) {
      selected = item.dataset.ap;
      shownId = null;
      update(s);
      return;
    }
    const act = e.target.closest("[data-act]")?.dataset.act;
    if (act === "all") {
      const ready = s.approvals.filter((a) => !a.blocked).length;
      if (!ready) return toast(s.approvals.length ? "Only gate-stopped drafts left: edit or reject them." : "Nothing to approve yet.");
      const next = approveAll(s);
      const stopped = next.approvals.filter((a) => a.blocked).length - s.approvals.filter((a) => a.blocked).length;
      store.set(next);
      toast(`Approved ${ready - stopped} draft${ready - stopped === 1 ? "" : "s"}, each re-checked by the gate${stopped ? `. ${stopped} stopped` : ""}.`, "good");
    }
    const ap = s.approvals.find((a) => a.id === selected);
    if (!ap) return;
    if (act === "approve") {
      const { state, result } = approve(s, ap.id, readEdits(el, ap));
      shownId = null;
      store.set(state);
      if (result.type === "send") toast(`Sent to ${s.prospects[ap.pid].name}.`, "good");
      else if (result.type === "hold") toast(`Approved. ${result.reason}`);
      else toast(`The gate stopped your edit: ${result.reason}`, "bad");
    }
    if (act === "reject") {
      store.set(reject(s, ap.id));
      toast(`Rejected. Nothing was sent to ${s.prospects[ap.pid].name}.`);
    }
  });

  function update(s) {
    if (!s.approvals.some((a) => a.id === selected)) selected = s.approvals[0]?.id || null;
    el.querySelector("#ap-list").innerHTML = listHTML(s, selected) || `<div class="empty small">Queue is empty.</div>`;
    renderDetail(s);
  }
  return update;
}
