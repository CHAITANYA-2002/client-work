// Writes the outreach. Deterministic templates driven by real prospect fields:
// the hook comes from the researched trigger, the angle changes every touch,
// and nothing is claimed that the data doesn't support.

const ADDRESS = "535 Mission St, San Francisco, CA 94105";

export const SENDERS = {
  SaaS: { name: "Maya", org: "FlowOps", email: "maya@chaitanyakhurana.com" },
  PE: { name: "Maya", org: "Northgate Capital", email: "maya@northgate.example" },
  Recruiting: { name: "Maya", org: "Brightpath Talent", email: "maya@brightpath.example" },
  CRE: { name: "Maya", org: "Keystone CRE Advisors", email: "maya@keystonecre.example" },
};

export const CADENCE = {
  SaaS: { days: [0, 3, 6, 10, 14], labels: ["Intro", "Value", "Proof", "New angle", "Breakup"] },
  campaign: { days: [0, 4, 9], labels: ["Intro", "Follow-up", "Breakup"] },
};

export function cadenceFor(prospect) {
  return prospect.vertical === "SaaS" || !SENDERS[prospect.vertical] ? CADENCE.SaaS : CADENCE.campaign;
}

export function senderFor(prospect) {
  return SENDERS[prospect.vertical] || SENDERS.SaaS;
}

export function footerFor(prospect) {
  const s = senderFor(prospect);
  return `${s.org}, Inc. · ${ADDRESS} · Not relevant? Unsubscribe in one click and you'll never hear from me again.`;
}

export const firstName = (p) => String(p.name || "there").trim().split(/\s+/)[0];

function hookLine(p) {
  const t = p.trigger;
  if (!t || !t.detail) return null;
  const lines = {
    funding: `Saw that ${p.company} ${t.detail}. Congrats, that's a big milestone and a well-earned one.`,
    hiring: `Noticed ${p.company} ${t.detail}. That's a great growth signal, and also a lot of process to document and hand off before anyone new is productive.`,
    crm_switch: `I saw ${p.company} ${t.detail}. The switch is the easy part. The month after, when routing rules and handoffs quietly break, is the hard part.`,
    launch: `Saw that ${p.company} ${t.detail}, congrats. Launches usually bring a spike in ops volume and a fresh round of "wait, who owns this handoff now?"`,
    referral: `${t.detail}, since you own RevOps at ${p.company}. I promised I'd keep it short.`,
  };
  return lines[t.type] || `I noticed ${p.company} ${t.detail}, which is usually when ops work starts to pile up.`;
}

function subjectFor(p, step) {
  const f = firstName(p);
  const byType = {
    funding: `congrats on the raise, ${f}, quick ops question`,
    hiring: `${p.company}'s hiring push, ${f}`,
    crm_switch: `the messy month after a CRM switch`,
    launch: `after the launch, ${f}`,
    referral: `${p.trigger?.by || "a colleague"} suggested I reach out, ${f}`,
  };
  const type = p.trigger?.type;
  const fallback = p.trigger?.detail ? `quick idea for ${p.company}, ${f}` : `no clever hook, ${f}, just a relevant idea`;
  return [
    byType[type] || fallback,
    `what if you needed fewer hires, ${f}?`,
    `how a team like ${p.company} cleaned this up`,
    `a number worth checking, ${f}`,
    `should I close this out, ${f}?`,
  ][step - 1];
}

function saasTouch(p, step) {
  const f = firstName(p);
  const hook = hookLine(p);
  const bodies = {
    1: hook
      ? [
          hook,
          "Here's the pattern I keep seeing at that moment: the plan wants everything scaled yesterday, hiring trails revenue by a quarter, and RevOps becomes the shock absorber for lead routing, data fixes and chased handoffs.",
          `That's the glue work FlowOps automates, so the team at ${p.company} can keep pace without hiring people just to copy-paste between tools.`,
          "Worth a quick look at how a few teams handled this? I can send a two-minute example, no call required.",
        ]
      : [
          "I'll be straight with you. I don't have a slick personalized hook. What I do have is a genuinely relevant reason to reach out.",
          `Companies around ${p.company}'s size (${p.size} people) tend to hit the same wall: ops becomes the bottleneck. Too much manual routing, too much data cleanup, never quite enough people.`,
          "That's the gap FlowOps was built for, automating the repetitive work so your team spends its time where a human is actually needed.",
          "If that's a fair description of your week, it's probably worth 15 minutes. If not, no hard feelings, just ignore this one.",
        ],
    2: [
      "A different thought than my last note.",
      "A big chunk of what a growing ops team spends its days on (routing, status-chasing, cleaning messy data) is repetitive work that FlowOps simply runs. A few teams used it to scale output without scaling headcount one for one.",
      "I'm not saying don't hire. I'm saying you might need two strong people instead of five who are stretched thin.",
      "Open to a 15-minute walkthrough? Happy to work around your calendar.",
    ],
    3: [
      `A RevOps team about ${p.company}'s size rebuilt their routing and data sync inside FlowOps in about a week instead of dragging it across a quarter.`,
      "What made it work wasn't the tool, it was starting with the three handoffs that broke most often and making each one auditable.",
      "I'd be glad to send you the short write-up on exactly how they did it. Want me to?",
    ],
    4: [
      "Trying a different angle, since automation might not be the thing you feel first.",
      "What most ops leaders feel first is the leaks: leads and tasks that quietly slip between tools and never get picked back up. It rarely shows on a dashboard, but it's real capacity walking out the door.",
      `If "wait, where did that go?" moments sound familiar at ${p.company}, I'd love to show you where they tend to hide. Fifteen minutes?`,
    ],
    5: [
      "I've reached out a few times and haven't heard back. No worries at all. That usually means it isn't a priority right now, or I've landed in the wrong inbox.",
      "I don't want to be the person clogging your inbox, so this is my last note.",
      "If automating ops ever climbs the list, just reply and I'll pick it right back up. Otherwise, I wish you and the team well.",
    ],
  };
  return { greeting: `Hi ${f},`, paragraphs: bodies[step] };
}

function campaignTouch(p, step) {
  const f = firstName(p);
  const d = p.trigger?.detail || "";
  const copy = {
    PE: {
      subjects: [`a question about ${p.company}'s next chapter`, `no offer, just a conversation, ${f}`, `closing the loop, ${f}`],
      1: [
        `I'll keep this short and direct. I lead sourcing at a growth-focused fund, and ${p.company} stood out: it ${d}.`,
        "To be clear about what this is: not an offer and not a number. The founders we end up backing often start these conversations years before anything happens, simply so they know who's in their corner.",
        "Would you be open to a short, no-obligation intro call?",
      ],
      2: [
        "Following up once, with something useful rather than a bump.",
        "Founders tell us the most valuable thing early on is a candid read on how investors would see their business, well before they need capital. Happy to share that with no strings attached.",
        "Worth 20 minutes sometime in the next few weeks?",
      ],
    },
    Recruiting: {
      subjects: [`a senior role that might be worth your time, ${f}`, `the real details, ${f}`, `last note from me, ${f}`],
      1: [
        "I know you're not out looking, so I'll be quick and specific.",
        `I noticed ${d.replace(/^has /, "you've ")} at ${p.company}, and that depth is exactly what a client of mine is building a new platform team around. Senior, high-ownership, a team I'd put my name behind.`,
        "I won't oversell the comp or call it a rocketship. If you're even a little curious, I'll send the real details and you decide. \"Not right now\" is a perfectly good answer too.",
      ],
      2: [
        "One follow-up, then I'll leave it with you.",
        "The team, scope and numbers are all written up, no fluff. Happy to send them over confidentially if it's useful.",
        "Want me to?",
      ],
    },
    CRE: {
      subjects: [`a quick question about your building, ${f}`, `local market snapshot, ${f}`, `closing the loop, ${f}`],
      1: [
        `I work with owners of Class B office properties in the area, and I understand ${p.company} ${d}.`,
        "I won't pretend the office market is easy right now, which is exactly why a number of owners are quietly exploring their options.",
        "I'm not reaching out with an offer or a valuation. Would a short call help, or should I send a one-page market snapshot first?",
      ],
      2: [
        "Following up with something concrete: I put together a one-page snapshot of recent leasing and sales in your submarket.",
        "No obligation either way. Want me to send it over?",
      ],
    },
  }[p.vertical];
  const breakup = [
    "I've reached out a couple of times and don't want to crowd your inbox, so this is my last note.",
    "If the timing ever changes, just reply and I'll pick it right back up.",
  ];
  return {
    subject: copy.subjects[step - 1],
    greeting: `Hi ${f},`,
    paragraphs: step === 3 ? breakup : copy[step],
  };
}

export function composeTouch(prospect, step) {
  const cadence = cadenceFor(prospect);
  const isCampaign = cadence === CADENCE.campaign;
  const part = isCampaign ? campaignTouch(prospect, step) : saasTouch(prospect, step);
  const sender = senderFor(prospect);
  return {
    kind: "touch",
    step,
    label: `Touch ${step} · ${cadence.labels[step - 1]}`,
    from: `${sender.name} · ${sender.org}`,
    fromEmail: sender.email,
    to: prospect.email,
    subject: part.subject || subjectFor(prospect, step),
    greeting: part.greeting,
    paragraphs: part.paragraphs,
    signoff: `Best,\n${sender.name}, ${sender.org}`,
    footer: footerFor(prospect),
  };
}

export function composeReply(prospect, label, ctx = {}) {
  const f = firstName(prospect);
  const sender = senderFor(prospect);
  const meetingLine = ctx.meetingAt ? `You're booked for ${ctx.meetingAt}, and the invite with a video link is on its way.` : "";
  const bodies = {
    interested: [
      "So glad this landed. Let's get something on the calendar.",
      meetingLine || "Grab any slot on the link below and I'll send the invite right over.",
      `To make it genuinely useful, I'll tailor it to ${prospect.company}'s setup. If you can reply with the main tools your team runs on, I'll build the walkthrough around them.`,
    ],
    objection: [
      "Totally fair, and I'm not here to talk you out of something that's working.",
      "Where teams usually outgrow their current setup is the heavier stuff: multi-step routing with clear ownership, data rules that hold up, and handoffs you can audit when something slips. Plenty of our customers run both side by side.",
      "If those core workflows are a recurring headache, it's worth a quick look. If you've got it covered, tell me and I'll leave it there.",
    ],
    send_info: [
      "Happy to. Here's the no-fluff version so you don't have to dig through a deck:",
      "• What it does: automates ops workflows (routing, handoffs, data hygiene) across the tools you already use.",
      "• Who it's for: RevOps and Ops teams at 50 to 500-person companies.",
      "• Why teams switch: less manual busywork, fewer dropped handoffs, no waiting on an engineering ticket.",
      "If it looks like a fit, a quick live look on your own workflows is far more useful than slides.",
    ],
    not_now: [
      "Totally fair, and thanks for the straight answer.",
      "I'll stop the follow-ups now. When the time comes I'll check back with something genuinely useful, not a \"circling back\" nudge.",
      "If anything changes sooner, just reply to this thread.",
    ],
    wrong_person: [
      "Thanks for letting me know, and sorry for landing in the wrong inbox.",
      ctx.referral
        ? `I'll reach out to ${ctx.referral} directly and mention you pointed me their way, so it's off your plate.`
        : "Would you mind pointing me to whoever owns ops workflows? Even a first name is plenty, I'll take it from there.",
    ],
  };
  return {
    kind: "reply",
    step: 0,
    label: `Reply · ${label.replace("_", " ")}`,
    from: `${sender.name} · ${sender.org}`,
    fromEmail: sender.email,
    to: prospect.email,
    subject: `re: ${ctx.subject || "your note"}`,
    greeting: `Hi ${f},`,
    paragraphs: (bodies[label] || bodies.objection).filter(Boolean),
    signoff: `Best,\n${sender.name}, ${sender.org}`,
    footer: footerFor(prospect),
    inThread: true,
  };
}

export function composeHandoff(prospect, meeting, ctx = {}) {
  return {
    kind: "handoff",
    subject: `[Handoff] ${prospect.name} · ${prospect.company} · ${meeting.whenLabel}`,
    paragraphs: [
      `Who: ${prospect.name}, ${prospect.title} at ${prospect.company} (${prospect.vertical}, ${prospect.size} people).`,
      `Why now: ${prospect.trigger?.detail ? `${prospect.company} ${prospect.trigger.detail}` : "strong firmographic fit, no trigger event"}.`,
      `How they engaged: replied after touch ${ctx.step || 1}: "${ctx.replyText || "interested"}"`,
      `ICP fit: ${prospect.fit}/100. Timezone: ${prospect.tz}.`,
      "Goal: tailored walkthrough on their own stack, then a scoped trial.",
      "Full thread, enrichment and gate history are in the CRM. It's yours to close.",
    ],
  };
}
