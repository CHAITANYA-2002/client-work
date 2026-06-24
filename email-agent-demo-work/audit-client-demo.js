const fs = require("fs");
const vm = require("vm");

const file = process.argv[2] || "D:/Ck/Programming/code visualizer/email-agent-demo-work/client-demo.html";
const html = fs.readFileSync(file, "utf8");
const scriptStart = html.indexOf("<script>") + "<script>".length;
const scriptEnd = html.indexOf("</script>", scriptStart);
const script = html.slice(scriptStart, scriptEnd);
const renderStart = script.indexOf("/* ---------------- RENDER ---------------- */");
const definitions = script.slice(0, renderStart);
const errors = [];
const assert = (condition, message) => { if (!condition) errors.push(message); };
const duplicates = values => values.filter((value, index) => values.indexOf(value) !== index);

new vm.Script(script);

const context = {};
vm.createContext(context);
vm.runInContext(`${definitions}\nglobalThis.DATA={CRM,CAD,SRC_TABLES,OWN_TABLES,SC,DEC,GROUPMETA,IMPACT,RLABEL,STATE_META};`, context);
const { CRM, SC, DEC, GROUPMETA, RLABEL, STATE_META } = context.DATA;

assert(SC.length === 47, `Expected 47 scenarios, found ${SC.length}`);
assert(new Set(SC.map(s => s.id)).size === SC.length, `Duplicate scenario IDs: ${duplicates(SC.map(s => s.id)).join(", ")}`);
assert(new Set(CRM.map(c => c.id)).size === CRM.length, `Duplicate borrower IDs: ${duplicates(CRM.map(c => c.id)).join(", ")}`);

const borrowers = new Map(CRM.map(c => [c.id, c]));
const stateGroups = new Set(STATE_META.map(state => state[0]));
const requiredSituations = [
  "inq_answer", "inq_eligibility", "inq_escalate", "app_received", "kyc_nudge", "kyc_rejected", "app_abandoned",
  "offer_ready", "offer_expiring", "esign_pending", "disbursed", "disbursal_delay", "declined",
  "autopay_ok", "predue", "due_today", "payment_ok", "payment_reversed", "mandate_fail",
  "coll_d1", "coll_d7", "promise_to_pay", "coll_prebureau", "bureau_reported", "hardship_plan", "coll_recovered",
  "topup", "util", "limit_reached", "closure", "closure_complete", "checkin",
  "wb_reborrow", "wb_rate", "wb_service", "wb_unused",
  "x_dispute", "x_hardship", "x_secure", "x_reply", "gate_quiet", "gate_freq", "gate_dnd", "gate_negative", "gate_bounce", "gate_duplicate", "gate_data_conflict",
];

for (const id of requiredSituations) assert(SC.some(s => s.id === id), `Required situation missing: ${id}`);
assert(Object.keys(RLABEL).length === SC.length, `Expected ${SC.length} scenario labels, found ${Object.keys(RLABEL).length}`);

for (const scenario of SC) {
  const borrower = borrowers.get(scenario.who);
  assert(Boolean(borrower), `${scenario.id}: borrower ${scenario.who} does not exist`);
  assert(stateGroups.has(scenario.group), `${scenario.id}: unmapped lifecycle group ${scenario.group}`);
  assert(Boolean(GROUPMETA[scenario.group]), `${scenario.id}: missing group metadata`);
  assert(Boolean(DEC[scenario.decision]), `${scenario.id}: unsupported decision ${scenario.decision}`);
  assert(Boolean(RLABEL[scenario.id]), `${scenario.id}: missing client-facing label`);
  assert(Array.isArray(scenario.seen) && scenario.seen.length >= 3, `${scenario.id}: needs at least 3 source facts`);
  assert(Array.isArray(scenario.guards) && scenario.guards.length >= 3, `${scenario.id}: needs at least 3 guardrails`);
  assert(Boolean(scenario.trigger), `${scenario.id}: missing trigger`);
  assert(Boolean(scenario.timing), `${scenario.id}: missing timing`);
  assert(Boolean(scenario.email) !== Boolean(scenario.card), `${scenario.id}: must have exactly one email or control card`);

  if (scenario.email) {
    const email = scenario.email;
    for (const field of ["subject", "preview", "body", "cta", "url"]) assert(Boolean(email[field]), `${scenario.id}: email missing ${field}`);
    const firstName = borrower.name.split(" ")[0];
    assert(email.body.includes(`Hi ${firstName}`), `${scenario.id}: body is not personalised to ${firstName}`);
    assert((email.body.match(/<p>/g) || []).length >= 3, `${scenario.id}: email needs at least 3 paragraphs`);
    assert(!/[✅⬜]/u.test(email.body), `${scenario.id}: email body contains an emoji bullet`);
  }
}

for (const group of stateGroups) assert(SC.some(s => s.group === group), `Lifecycle state has no scenarios: ${group}`);
assert(!/content:\s*"(?:✅|⬜|•)"/u.test(html), "Email CSS still uses an emoji bullet marker");
assert(html.includes("const cleanCopy"), "Rendered-copy punctuation normalizer is missing");
assert(html.includes("statePipelineEl.addEventListener"), "Direct state navigation handler is missing");
assert(html.includes("class=\"live-run is-running\""), "Live event pipeline is missing");

if (errors.length) {
  console.error(JSON.stringify({ ok: false, errors }, null, 2));
  process.exit(1);
}

console.log(JSON.stringify({
  ok: true,
  scenarios: SC.length,
  borrowers: CRM.length,
  states: STATE_META.length,
  emails: SC.filter(s => s.email).length,
  controlledOutcomes: SC.filter(s => s.card).length,
  groups: Object.fromEntries(STATE_META.map(([group]) => [group, SC.filter(s => s.group === group).length])),
}, null, 2));
