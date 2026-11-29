import { test } from "node:test";
import assert from "node:assert/strict";
import { classifyReply, extractReferral, extractReturnDay } from "../assets/js/engine/classifier.js";
import { PROSPECTS } from "../assets/js/data/prospects.js";

const label = (t) => classifyReply(t).label;

test("classifies the core reply types", () => {
  assert.equal(label("This is interesting. Send some times and let's talk."), "interested");
  assert.equal(label("We already use Zapier for this."), "objection");
  assert.equal(label("Can you send me a one-pager first?"), "send_info");
  assert.equal(label("Not right now. Circle back in Q3."), "not_now");
  assert.equal(label("I'm not the right person, talk to Sam Ortiz."), "wrong_person");
  assert.equal(label("I'm out of office until the 14th."), "ooo");
  assert.equal(label("Please unsubscribe me."), "unsubscribe");
});

test("negation: 'not interested' never reads as interested", () => {
  assert.equal(label("Thanks but not interested."), "not_interested");
});

test("a threat outranks a plain stop request", () => {
  assert.equal(label("Stop emailing me or I'll report you for harassment."), "negative");
  assert.equal(label("Stop emailing me."), "unsubscribe");
});

test("empty or meaningless text goes to a human", () => {
  assert.equal(label(""), "unclear");
  assert.equal(label("ok"), "unclear");
});

test("returns signals and a bounded confidence", () => {
  const r = classifyReply("Let's book a call, Thursday works.");
  assert.ok(r.signals.length > 0);
  assert.ok(r.confidence > 0.6 && r.confidence < 1);
});

test("extracts referral names and return days", () => {
  assert.equal(extractReferral("You should talk to Sam Ortiz, who runs RevOps."), "Sam Ortiz");
  assert.equal(extractReferral("no names here"), null);
  assert.equal(extractReturnDay("out until the 7th"), 7);
});

test("every scripted demo reply classifies as intended", () => {
  const expected = {
    priya: "interested", marcus: "objection", aisha: "send_info", dev: "not_now", elena: "interested",
    ryan: "objection", hannah: "send_info", kenji: "not_now", olivia: "wrong_person", daniel: "ooo",
    grace: "interested", victor: "interested", nadia: "negative", anders: "interested", robert: "send_info",
  };
  for (const p of PROSPECTS.filter((x) => x.script)) {
    assert.equal(label(p.script.text), expected[p.id], `${p.id}: "${p.script.text}"`);
  }
});
