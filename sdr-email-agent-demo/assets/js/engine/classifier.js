// Reply classifier: weighted phrase rules with negation handling.
// Explainable on purpose: every label comes with the exact phrases that fired.

const RULES = {
  negative: [
    [/\b(harass(ment|ing)?|report you|legal action|lawyer|attorney|sue you|scam(mer)?)\b/i, 5],
    [/\bstop (emailing|contacting|spamming) me( immediately)?\b.*\b(or|report)\b/i, 4],
    [/\b(f\*+k|wtf|piss off|go away)\b/i, 4],
  ],
  unsubscribe: [
    [/\b(unsubscribe|opt[ -]?out|remove me|take me off)\b/i, 4],
    [/\bstop (emailing|contacting) me\b/i, 3],
    [/\bdo not (email|contact) me\b/i, 4],
  ],
  ooo: [
    [/\bout of (the )?office\b/i, 5],
    [/\b(ooo|on (annual |parental |sick )?leave|on vacation|on holiday)\b/i, 4],
    [/\blimited access to (my )?email\b/i, 3],
    [/\b(automatic|auto)[- ]?reply\b/i, 3],
  ],
  wrong_person: [
    [/\bnot the (right|best) (person|contact)\b/i, 5],
    [/\bwrong (person|contact|inbox)\b/i, 5],
    [/\b(you should|better to|try) (talk|speak|reach out|reaching out|contact)\w* (to|with)?\b/i, 3],
    [/\bnot my (area|department|team)\b/i, 4],
  ],
  not_now: [
    [/\bnot (right )?now\b/i, 3],
    [/\b(circle|check) back\b/i, 3],
    [/\b(next|in) (quarter|year|few months)\b/i, 3],
    [/\bq[1-4]\b/i, 3],
    [/\b(bad|wrong) timing\b/i, 3],
    [/\bnot a priority\b/i, 3],
    [/\bmid[- ]planning\b/i, 1],
  ],
  send_info: [
    [/\bsend (me |over )?(some |more |the |a |an )?(info|information|details|one[- ]?pager|deck|overview|case study|write[- ]?up|snapshot|market snapshot)\b/i, 5],
    [/\bmore info(rmation)?\b/i, 3],
    [/\bshare it with (my|the) team\b/i, 1],
  ],
  objection: [
    [/\b(already|currently) (use|using|have|run)\b/i, 4],
    [/\b(happy|fine) with (our|what we|the current)\b/i, 3],
    [/\bbuilt (it |most of this |this )?in[- ]house\b/i, 4],
    [/\b(too expensive|no budget|price is)\b/i, 3],
    [/\bnot sure what you'?d add\b/i, 2],
  ],
  not_interested: [
    [/\bnot interested\b/i, 5],
    [/\bno thanks?\b/i, 3],
    [/\bwe('re| are) (all )?(set|good)\b/i, 3],
  ],
  interested: [
    [/\b(interested|intrigued|curious)\b/i, 3],
    [/\b(send|share) (over )?(some|a few) times\b/i, 5],
    [/\b(let'?s|happy to|glad to) (talk|chat|connect|book|do it|set up|meet)\b/i, 4],
    [/\b(book|schedule|set up) (a |the )?(call|meeting|demo|time)\b/i, 4],
    [/\bwhat does your calendar look like\b/i, 4],
    [/\b(monday|tuesday|wednesday|thursday|friday|next week)\b.*\b(works|good|free|open)\b/i, 3],
    [/\bsounds good\b/i, 2],
    [/\byou got me\b/i, 2],
  ],
};

export const LABELS = {
  interested: { name: "Interested", tone: "good", action: "Book on the AE's calendar and send a confirmation" },
  send_info: { name: "Send info", tone: "info", action: "Draft a concise one-pager reply with a soft next step" },
  objection: { name: "Objection", tone: "warn", action: "Draft an honest reply that gives a clean out" },
  not_now: { name: "Not now", tone: "info", action: "Stop touches, schedule a nurture re-engage" },
  wrong_person: { name: "Wrong person", tone: "info", action: "Thank them, capture the referral, enroll the new contact" },
  ooo: { name: "Out of office", tone: "muted", action: "Pause without counting it, resume after they're back" },
  unsubscribe: { name: "Unsubscribe", tone: "bad", action: "Suppress permanently and confirm nothing else is sent" },
  not_interested: { name: "Not interested", tone: "muted", action: "Close the sequence politely, no further touches" },
  negative: { name: "Hostile / legal", tone: "bad", action: "Stop, suppress and escalate to a human. Never auto-reply" },
  unclear: { name: "Needs a human", tone: "muted", action: "Route to a person to read and decide" },
};

const PRIORITY = ["negative", "unsubscribe", "ooo", "not_interested", "wrong_person", "not_now", "send_info", "objection", "interested"];

function scoreLabel(text, rules) {
  let score = 0;
  const signals = [];
  for (const [re, weight] of rules) {
    const m = text.match(re);
    if (m) {
      score += weight;
      signals.push(m[0]);
    }
  }
  return { score, signals };
}

export function extractReferral(text) {
  const m = String(text).match(/\b(?:talk|speak|reach out|write|email)(?:ing)? (?:to|with) ([A-Z][a-z]+(?: [A-Z][a-z]+)?)/);
  return m ? m[1] : null;
}

export function extractReturnDay(text) {
  const m = String(text).match(/\buntil (?:the )?(\d{1,2})(?:st|nd|rd|th)?\b/i);
  return m ? Number(m[1]) : null;
}

export function classifyReply(input) {
  const text = String(input || "").trim();
  if (!text) return { label: "unclear", confidence: 0, signals: [], ...LABELS.unclear };

  const scores = Object.fromEntries(Object.entries(RULES).map(([label, rules]) => [label, scoreLabel(text, rules)]));
  // "not interested" contains "interested": negation wins.
  if (scores.not_interested.score > 0) scores.interested = { score: 0, signals: [] };
  // A threat outranks a plain stop request.
  if (scores.negative.score > 0) scores.unsubscribe = { score: 0, signals: [] };

  const ranked = Object.entries(scores)
    .filter(([, v]) => v.score > 0)
    .sort((a, b) => b[1].score - a[1].score || PRIORITY.indexOf(a[0]) - PRIORITY.indexOf(b[0]));

  if (!ranked.length) return { label: "unclear", confidence: 0.4, signals: [], ...LABELS.unclear };

  const [label, top] = ranked[0];
  const runnerUp = ranked[1] ? ranked[1][1].score : 0;
  const margin = (top.score - runnerUp) / (top.score + 1);
  const confidence = Math.min(0.99, Number((0.62 + margin * 0.4 + Math.min(top.score, 10) * 0.012).toFixed(2)));
  return {
    label,
    confidence,
    signals: top.signals,
    alternatives: ranked.slice(1, 3).map(([l, v]) => ({ label: l, score: v.score })),
    referral: label === "wrong_person" ? extractReferral(text) : null,
    returnDay: label === "ooo" ? extractReturnDay(text) : null,
    ...LABELS[label],
  };
}
