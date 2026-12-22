// Demo prospect list. Fictional people and companies.
// `script` is what the prospect will do in the simulation: reply after a given touch.
// Everything else (ICP fit, gate decisions, emails, classification, bookings) is computed live.

import { scoreICP } from "../engine/icp.js";

const NO_FLAGS = Object.freeze({});

function p(fields) {
  return { flags: NO_FLAGS, script: null, region: "US", ...fields };
}

const RAW = [
  p({ id: "priya", name: "Priya Nair", title: "VP RevOps", company: "Lumen Cloud", vertical: "SaaS", size: 220,
    tz: "America/Los_Angeles", email: "priya@lumencloud.example", estatus: "verified",
    trigger: { type: "funding", detail: "closed a $30M Series B last week" },
    script: { afterStep: 1, delayH: 7, text: "Ha, the timing is uncanny. We're drowning in handoff work since the raise. Can you send over a few times for next week?" } }),
  p({ id: "marcus", name: "Marcus Lee", title: "Director of Ops", company: "NorthBeam", vertical: "SaaS", size: 180,
    tz: "America/New_York", email: "marcus@northbeam.example", estatus: "verified",
    trigger: { type: "hiring", detail: "is hiring for five ops roles" },
    script: { afterStep: 2, delayH: 20, text: "Appreciate it, but we already use Zapier for most of this and the team is happy with it." } }),
  p({ id: "aisha", name: "Aisha Khan", title: "Head of RevOps", company: "Brightwave", vertical: "SaaS", size: 210,
    tz: "Europe/London", region: "EU", email: "aisha@brightwave.example", estatus: "verified",
    trigger: { type: "crm_switch", detail: "moved to a new CRM three weeks ago" },
    script: { afterStep: 3, delayH: 4, text: "Yes please, send the write-up. Post-migration cleanup is exactly where we are." } }),
  p({ id: "tom", name: "Tom Becker", title: "COO", company: "Cargoflow", vertical: "SaaS", size: 340,
    tz: "America/Chicago", email: "tom@cargoflow.example", estatus: "verified", trigger: null }),
  p({ id: "sara", name: "Sara Lindqvist", title: "RevOps Lead", company: "Nordia", vertical: "SaaS", size: 150,
    tz: "Europe/Stockholm", region: "EU", email: "sara@nordia.example", estatus: "verified", trigger: null }),
  p({ id: "dev", name: "Dev Patel", title: "Ops Manager", company: "Skylark", vertical: "SaaS", size: 120,
    tz: "Asia/Kolkata", region: "APAC", email: "dev@skylark.example", estatus: "verified", trigger: null,
    script: { afterStep: 1, delayH: 30, text: "Fair pitch, and honest. It's not a priority until Q3 though, can you circle back then?" } }),
  p({ id: "elena", name: "Elena Rossi", title: "RevOps Manager", company: "Veltio", vertical: "SaaS", size: 260,
    tz: "Europe/Rome", region: "EU", email: "elena@veltio.example", estatus: "verified",
    trigger: { type: "launch", detail: "launched a self-serve plan this month" },
    script: { afterStep: 1, delayH: 3, text: "This is interesting. Send some times and let's talk." } }),
  p({ id: "ryan", name: "Ryan Cole", title: "Ops Lead", company: "Hyperdesk", vertical: "SaaS", size: 190,
    tz: "America/New_York", email: "ryan@hyperdesk.example", estatus: "verified",
    trigger: { type: "hiring", detail: "posted a RevOps analyst role" },
    script: { afterStep: 2, delayH: 9, text: "Honestly we built most of this in-house with scripts. Not sure what you'd add." } }),
  p({ id: "hannah", name: "Hannah Wright", title: "Director RevOps", company: "Plotline", vertical: "SaaS", size: 230,
    tz: "America/Los_Angeles", email: "hannah@plotline.example", estatus: "verified",
    trigger: { type: "funding", detail: "announced a $12M Series A" },
    script: { afterStep: 1, delayH: 26, text: "Can you send me a one-pager first? I'll share it with my team." } }),
  p({ id: "kenji", name: "Kenji Tanaka", title: "Head of Ops", company: "Sora", vertical: "SaaS", size: 300,
    tz: "Asia/Tokyo", region: "APAC", email: "kenji@sora.example", estatus: "verified",
    trigger: { type: "launch", detail: "just shipped a new analytics product" },
    script: { afterStep: 1, delayH: 12, text: "Not right now, we're mid-planning. Circle back in Q3." } }),
  p({ id: "olivia", name: "Olivia Grant", title: "VP Marketing", company: "Brackets", vertical: "SaaS", size: 170,
    tz: "America/New_York", email: "olivia@brackets.example", estatus: "verified",
    trigger: { type: "hiring", detail: "is scaling its go-to-market team" },
    script: { afterStep: 1, delayH: 5, text: "I'm not the right person for this. You should talk to Sam Ortiz, who runs RevOps here." } }),
  p({ id: "daniel", name: "Daniel Mehta", title: "Ops Manager", company: "Quanta", vertical: "SaaS", size: 140,
    tz: "Asia/Kolkata", region: "APAC", email: "daniel@quanta.example", estatus: "verified",
    trigger: { type: "funding", detail: "raised a seed extension" },
    script: { afterStep: 1, delayH: 1, auto: true, text: "Thanks for your email. I'm out of office until the 3rd with limited access to email." } }),
  p({ id: "grace", name: "Grace Chen", title: "Head of RevOps", company: "Meridian", vertical: "SaaS", size: 200,
    tz: "America/Los_Angeles", email: "grace@meridian.example", estatus: "verified",
    trigger: { type: "crm_switch", detail: "switched CRMs last month" },
    script: { afterStep: 3, delayH: 6, text: "Okay, you got me. Let's book a call, Thursday afternoon works." } }),
  p({ id: "victor", name: "Victor Adeyemi", title: "COO", company: "Lendly", vertical: "SaaS", size: 280,
    tz: "America/New_York", email: "victor@lendly.example", estatus: "verified",
    trigger: { type: "hiring", detail: "is hiring a Head of Operations" },
    script: { afterStep: 2, delayH: 15, text: "Sounds good. Happy to chat, what does your calendar look like?" } }),
  p({ id: "lina", name: "Lina Schmidt", title: "RevOps Manager", company: "Aurelius", vertical: "SaaS", size: 160,
    tz: "Europe/Berlin", region: "EU", email: "lina@aurelius.example", estatus: "verified", trigger: null }),
  p({ id: "brad", name: "Brad Foster", title: "Ops Lead", company: "Tessell", vertical: "SaaS", size: 210,
    tz: "America/Chicago", email: "brad@tessell.example", estatus: "verified",
    trigger: { type: "funding", detail: "raised a Series A" }, flags: { unsubscribed: true } }),
  p({ id: "nadia", name: "Nadia Petrova", title: "Operations Director", company: "Vexa", vertical: "SaaS", size: 190,
    tz: "Europe/London", region: "EU", email: "nadia@vexa.example", estatus: "verified",
    trigger: { type: "hiring", detail: "is hiring two ops managers" },
    script: { afterStep: 1, delayH: 2, text: "Stop emailing me immediately or I'll report you for harassment." } }),
  p({ id: "owen", name: "Owen Wells", title: "Ops Manager", company: "Tidal", vertical: "SaaS", size: 240,
    tz: "America/New_York", email: "owen@tidal.example", estatus: "verified",
    trigger: { type: "launch", detail: "opened a second office" }, flags: { customer: true } }),
  p({ id: "tova", name: "Tova Berg", title: "Operations Lead", company: "Greylan", vertical: "SaaS", size: 130,
    tz: "Europe/Oslo", region: "EU", email: "info@greylan.example", estatus: "risky",
    trigger: { type: "hiring", detail: "is hiring an ops coordinator" } }),
  p({ id: "carl", name: "Carl Jensen", title: "Analyst", company: "Mistbridge", vertical: "SaaS", size: 45,
    tz: "Europe/Copenhagen", region: "EU", email: "carl@mistbridge.example", estatus: "verified", trigger: null }),
  p({ id: "greg", name: "Greg Lin", title: "Founder", company: "FlowRival", vertical: "SaaS", size: 60,
    tz: "America/Los_Angeles", email: "greg@flowrival.example", estatus: "verified",
    trigger: { type: "launch", detail: "launched a workflow product" }, flags: { competitor: true } }),
  p({ id: "anders", name: "Anders Holm", title: "Founder & CEO", company: "Pinewood Labs", vertical: "PE", size: 90,
    tz: "Europe/Oslo", region: "EU", email: "anders@pinewoodlabs.example", estatus: "verified",
    trigger: { type: "growth", detail: "is profitable, founder-owned and growing 40% a year" },
    script: { afterStep: 2, delayH: 18, text: "Not looking to sell, but happy to talk. Let's set up a call next week." } }),
  p({ id: "nina", name: "Nina Costa", title: "Staff Engineer", company: "Hawk Systems", vertical: "Recruiting", size: 500,
    tz: "America/Los_Angeles", email: "nina.costa@hawksystems.example", estatus: "verified",
    trigger: { type: "tenure", detail: "has been in the same role for five years" } }),
  p({ id: "robert", name: "Robert King", title: "Owner", company: "King Holdings", vertical: "CRE", size: 12,
    tz: "America/Chicago", email: "robert@kingholdings.example", estatus: "verified",
    trigger: { type: "market", detail: "owns a Class B office building in a softening submarket" },
    script: { afterStep: 1, delayH: 22, text: "Send me the market snapshot and I'll take a look." } }),
];

// Fit is never typed in by hand: it comes from the same explainable ICP scorer the UI shows.
export const PROSPECTS = RAW.map((p) => ({ ...p, fit: scoreICP(p).score }));

export const COMPETITOR_DOMAINS = ["flowrival.example", "opsbot.example", "autorev.example"];

export const SENDING_DOMAINS = [
  { id: "mail.chaitanyakhurana.com", cap: 40, warmup: "Warm", rampPerDay: 0 },
  { id: "go.chaitanyakhurana.com", cap: 5, warmup: "Warm-up week 2", rampPerDay: 3 },
];

// Account executives who take the booked meetings. EU and APAC go to London.
export const AES = [
  { name: "Jordan Blake", tz: "America/Los_Angeles", regions: ["US"] },
  { name: "Imogen Hart", tz: "Europe/London", regions: ["EU", "APAC"] },
];
