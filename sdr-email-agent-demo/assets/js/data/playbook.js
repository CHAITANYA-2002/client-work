// Playbook content: the hand-written scenario library and data model from the original demo.
// Static, trusted copy (HTML bodies are authored here, never user input).

/* ---------------- PROSPECT CRM ---------------- */
export const CRM = [
  { id:"priya", name:"Priya Nair", title:"VP RevOps", company:"Lumen Cloud", vertical:"SaaS", size:"220", tz:"America/Los_Angeles", email:"priya@lumencloud.example", estatus:"verified", fit:94, trigger:"closed $30M Series B last week", stage:"sequence", touch:"Touch 1", signal:"raised Series B, scaling ops" },
  { id:"marcus", name:"Marcus Lee", title:"Director of Ops", company:"NorthBeam", vertical:"SaaS", size:"180", tz:"America/New_York", email:"marcus@northbeam.example", estatus:"verified", fit:88, trigger:"hiring 5 ops roles", stage:"sequence", touch:"Touch 2", signal:"hiring spree across ops" },
  { id:"aisha", name:"Aisha Khan", title:"Head of RevOps", company:"Brightwave", vertical:"SaaS", size:"210", tz:"Europe/London", email:"aisha@brightwave.example", estatus:"verified", fit:91, trigger:"switched CRM 3 weeks ago", stage:"sequence", touch:"Touch 3", signal:"recent CRM migration" },
  { id:"tom", name:"Tom Becker", title:"COO", company:"Cargoflow", vertical:"SaaS", size:"340", tz:"America/Chicago", email:"tom@cargoflow.example", estatus:"verified", fit:80, trigger:"none, firmographic fit", stage:"sequence", touch:"Touch 4", signal:"strong fit, no trigger yet" },
  { id:"sara", name:"Sara Lindqvist", title:"RevOps Lead", company:"Nordia", vertical:"SaaS", size:"150", tz:"Europe/Stockholm", email:"sara@nordia.example", estatus:"verified", fit:76, trigger:"none", stage:"sequence", touch:"Touch 5 (breakup)", signal:"no engagement after 4 touches" },
  { id:"dev", name:"Dev Patel", title:"Ops Manager", company:"Skylark", vertical:"SaaS", size:"120", tz:"Asia/Kolkata", email:"dev@skylark.example", estatus:"verified", fit:72, trigger:"none, honest firmographic", stage:"sequence", touch:"Touch 1", signal:"mid-fit, no personal hook" },
  { id:"elena", name:"Elena Rossi", title:"RevOps Manager", company:"Veltio", vertical:"SaaS", size:"260", tz:"Europe/Rome", email:"elena@veltio.example", estatus:"verified", fit:90, trigger:"replied, interested", stage:"replied", touch:"reply", signal:"asked for times" },
  { id:"ryan", name:"Ryan Cole", title:"Ops Lead", company:"Hyperdesk", vertical:"SaaS", size:"190", tz:"America/New_York", email:"ryan@hyperdesk.example", estatus:"verified", fit:85, trigger:"replied, objection", stage:"replied", touch:"reply", signal:"\"we already use Zapier\"" },
  { id:"hannah", name:"Hannah Wright", title:"Director RevOps", company:"Plotline", vertical:"SaaS", size:"230", tz:"America/Los_Angeles", email:"hannah@plotline.example", estatus:"verified", fit:87, trigger:"replied, send info", stage:"replied", touch:"reply", signal:"asked for a one-pager" },
  { id:"kenji", name:"Kenji Tanaka", title:"Head of Ops", company:"Sora", vertical:"SaaS", size:"300", tz:"Asia/Tokyo", email:"kenji@sora.example", estatus:"verified", fit:83, trigger:"replied, not now (Q3)", stage:"nurture", touch:"nurture", signal:"circle back in Q3" },
  { id:"olivia", name:"Olivia Grant", title:"VP Marketing", company:"Brackets", vertical:"SaaS", size:"170", tz:"America/New_York", email:"olivia@brackets.example", estatus:"verified", fit:58, trigger:"replied, wrong person", stage:"replied", touch:"reply", signal:"not the right contact" },
  { id:"daniel", name:"Daniel Mehta", title:"Ops Manager", company:"Quanta", vertical:"SaaS", size:"140", tz:"Asia/Kolkata", email:"daniel@quanta.example", estatus:"verified", fit:79, trigger:"auto-reply, OOO", stage:"sequence", touch:"Touch 2", signal:"out of office till the 14th" },
  { id:"grace", name:"Grace Chen", title:"Head of RevOps", company:"Meridian", vertical:"SaaS", size:"200", tz:"America/Los_Angeles", email:"grace@meridian.example", estatus:"verified", fit:92, trigger:"meeting booked", stage:"booked", touch:"booked", signal:"booked Thu 3:00pm" },
  { id:"victor", name:"Victor Adeyemi", title:"COO", company:"Lendly", vertical:"SaaS", size:"280", tz:"America/New_York", email:"victor@lendly.example", estatus:"verified", fit:86, trigger:"no-show", stage:"booked", touch:"no-show", signal:"missed the booked call" },
  { id:"lina", name:"Lina Schmidt", title:"RevOps", company:"Aurelius", vertical:"SaaS", size:"160", tz:"Europe/Berlin", email:"lina@aurelius.example", estatus:"verified", fit:70, trigger:"never replied (90d)", stage:"nurture", touch:"re-engage", signal:"cold, new angle" },
  { id:"brad", name:"Brad Foster", title:"Ops Lead", company:"Tessell", vertical:"SaaS", size:"210", tz:"America/Chicago", email:"brad@tessell.example", estatus:"verified", fit:80, trigger:"unsubscribed", stage:"suppressed", touch:"gate", signal:"clicked unsubscribe" },
  { id:"nadia", name:"Nadia Petrova", title:"Ops", company:"Vexa", vertical:"SaaS", size:"190", tz:"Europe/London", email:"nadia@vexa.example", estatus:"verified", fit:77, trigger:"marked as spam", stage:"suppressed", touch:"gate", signal:"filed a spam complaint" },
  { id:"owen", name:"Owen Wells", title:"Ops Manager", company:"Tidal", vertical:"SaaS", size:"240", tz:"America/New_York", email:"owen@tidal.example", estatus:"verified", fit:88, trigger:"already a customer", stage:"suppressed", touch:"gate", signal:"active FlowOps customer" },
  { id:"tova", name:"Tova Berg", title:"Ops", company:"Greylan", vertical:"SaaS", size:"130", tz:"Europe/Oslo", email:"info@greylan.example", estatus:"risky (catch-all)", fit:74, trigger:"unverifiable email", stage:"targeted", touch:"gate", signal:"catch-all domain, risky send" },
  { id:"carl", name:"Carl Jensen", title:"Analyst", company:"Mistbridge", vertical:"SaaS", size:"45", tz:"Europe/Copenhagen", email:"carl@mistbridge.example", estatus:"verified", fit:38, trigger:"none, low fit", stage:"targeted", touch:"gate", signal:"low ICP fit, no hook" },
  { id:"greg", name:"Greg Lin", title:"Founder", company:"FlowRival", vertical:"SaaS", size:"60", tz:"America/Los_Angeles", email:"greg@flowrival.example", estatus:"verified", fit:0, trigger:"competitor domain", stage:"suppressed", touch:"gate", signal:"works at a competitor" },
  { id:"anders", name:"Anders Holm", title:"Founder & CEO", company:"Pinewood Labs", vertical:"PE", size:"90", tz:"Europe/Oslo", email:"anders@pinewoodlabs.example", estatus:"verified", fit:89, trigger:"profitable, founder-owned, 40% YoY", stage:"sequence", touch:"Touch 1", signal:"PE deal-sourcing target" },
  { id:"nina", name:"Nina Costa", title:"Staff Engineer", company:"Hawk Systems", vertical:"Recruiting", size:"500", tz:"America/Los_Angeles", email:"nina.costa@hawksystems.example", estatus:"verified", fit:84, trigger:"5 yrs at same role, open to senior moves", stage:"sequence", touch:"Touch 1", signal:"passive candidate outreach" },
  { id:"robert", name:"Robert King", title:"Owner", company:"King Holdings", vertical:"CRE", size:", ", tz:"America/Chicago", email:"robert@kingholdings.example", estatus:"verified", fit:81, trigger:"owns a Class-B office asset, market softening", stage:"sequence", touch:"Touch 1", signal:"CRE owner outreach" },
];

export const CAD = [
  ["🎯 Target","ICP score &amp; prioritize","Continuous","Rank prospects by fit; work the best first","std"],
  ["🔎 Research","Enrich + verify + find hook","Before Touch 1","Real personalization &amp; a deliverable address, or don't send","data"],
  ["✉️ Sequence","Touch 1, intro","Day 0","Personalized opener off a real trigger; soft CTA","data"],
  ["✉️ Sequence","Touch 2, value bump","Day 3","A relevant value angle; most replies start here","data"],
  ["✉️ Sequence","Touch 3, social proof","Day 6","A like-them example; lower the risk","std"],
  ["✉️ Sequence","Touch 4, new angle","Day 10","Different stakeholder / different pain","std"],
  ["✉️ Sequence","Touch 5, breakup","Day 14","Graceful close; often the best reply rate","data"],
  ["💬 Reply","Interested → book","On reply","Propose times, tailor the meeting","std"],
  ["💬 Reply","Objection → reply","On reply","Answer honestly, give an out, don't push","std"],
  ["💬 Reply","Send info → one-pager","On reply","Short, scannable, soft next step","std"],
  ["💬 Reply","Not now → nurture","On reply","Stop touches; re-enroll on a future trigger","std"],
  ["💬 Reply","Wrong person → referral","On reply","Ask for the right contact, take it off their plate","std"],
  ["💬 Reply","OOO → reschedule","On auto-reply","Pause &amp; resume after they're back","std"],
  ["📅 Book","Confirm &amp; tailor","On interest","Book on the AE's calendar; prep around their stack","std"],
  ["🤝 Handoff","Brief the AE","On booked","Internal brief: who, why-now, context, goal","std"],
  ["📅 Book","Reminder / no-show","Pre-meeting / after","Reduce no-shows; rescue the misses","std"],
  ["🌱 Nurture","Re-engage","On new trigger / 60-90d","One fresh angle, then leave it","std"],
  ["🛡 Gate","Suppress / skip / throttle","Always","Unsub, bounce, complaint, DNC, customer, competitor, risky email, low fit","data"],
  ["🛡 Gate","Hold for window","Always","Send within the prospect's business hours","std"],
  ["🛡 Gate","Escalate","On anger / legal","Route negativity &amp; threats to a human","std"],
];

export const SRC_TABLES = [
  { t:"accounts", g:"Prospecting", f:[["id","pk"],["name",""],["domain",""],["industry",""],["employee_count",""],["region",""],["funding_stage",""],["tech_stack",""]] },
  { t:"prospects", g:"Prospecting", f:[["id","pk"],["account_id","fk"],["first_name",""],["last_name",""],["title",""],["email",""],["email_status","verified/risky"],["seniority",""],["timezone",""]] },
  { t:"icp_scores", g:"Prospecting", f:[["prospect_id","fk"],["fit_score",""],["reasons",""]] },
  { t:"trigger_events", g:"Intent &amp; signals", f:[["id","pk"],["account_id","fk"],["type","funding/hiring/launch"],["detail",""],["source",""],["observed_at",""]] },
  { t:"sequences", g:"Sequencing", f:[["id","pk"],["name",""],["steps",""]] },
  { t:"sequence_steps", g:"Sequencing", f:[["id","pk"],["sequence_id","fk"],["step_no",""],["channel",""],["wait_days",""],["template",""]] },
  { t:"enrollments", g:"Sequencing", f:[["id","pk"],["prospect_id","fk"],["sequence_id","fk"],["current_step",""],["status","active/paused/replied"]] },
  { t:"messages", g:"Comms", f:[["id","pk"],["prospect_id","fk"],["enrollment_id","fk"],["direction","in/out"],["subject",""],["sent_at",""],["opened",""],["replied",""]] },
  { t:"replies", g:"Comms", f:[["id","pk"],["message_id","fk"],["prospect_id","fk"],["classification","interested/objection…"],["body",""]] },
  { t:"meetings", g:"Pipeline", f:[["id","pk"],["prospect_id","fk"],["ae_owner",""],["scheduled_at",""],["status","booked/held/no_show"]] },
  { t:"crm_contacts", g:"Pipeline", f:[["id","pk"],["prospect_id","fk"],["stage",""],["owner",""],["last_activity",""]] },
];
export const OWN_TABLES = [
  { t:"suppressions", f:[["id","pk"],["email",""],["domain",""],["reason","unsub/bounce/dnc/customer/competitor"]] },
  { t:"send_ledger", f:[["id","pk"],["prospect_id","fk"],["step_code","once-per-step"],["sent_at",""]] },
  { t:"deliverability", f:[["sending_domain","pk"],["daily_cap",""],["sent_today",""],["bounce_rate",""],["complaint_rate",""],["warmup_stage",""]] },
  { t:"consents", f:[["id","pk"],["prospect_id","fk"],["status",""],["basis","legit-interest/consent"],["opted_out_at",""]] },
];

export const FOOT = "FlowOps, Inc. · 535 Mission St, San Francisco, CA 94105 · Not relevant? Unsubscribe, one click and you'll never hear from me again.";

/* ---------------- SCENARIOS ---------------- */
export const SC = [
  /* ===== SEQUENCE ===== */
  { id:"t1_trigger", group:"Outreach sequence", who:"priya", decision:"draft",
    trigger:"New high-fit prospect, researched a fresh trigger (Series B)", timing:"Touch 1 · day 0",
    seen:[["ICP fit","94 (strong)"],["Trigger","$30M Series B (last week)"],["Email","verified"],["Role","VP RevOps"]],
    guards:["Real trigger hook","Soft CTA (no hard ask)","No false claims","CAN-SPAM footer"],
    email:{ subject:"congrats on the raise, Priya, quick ops question", preview:"scaling the team without drowning ops in busywork",
      body:`<p>Hi Priya,</p>
      <p>Saw the news that Lumen Cloud just closed its $30M Series B. Congrats, that's a big deal and a well-earned one.</p>
      <p>Here's the pattern I see right after a raise: the board wants everything scaled yesterday, but the hiring plan trails revenue by a couple of quarters. RevOps ends up as the shock absorber, and the team burns out on busywork like routing leads, fixing data, and chasing down handoffs.</p>
      <p>That's exactly the glue work FlowOps automates, so your team can keep pace with the growth without you having to hire five people just to copy-paste between tools.</p>
      <p>Worth a quick look at how a few RevOps teams handled this right after their own raise? I can send a two-minute example, no call required.</p>`,
      cta:"", url:"", foot:true } },

  { id:"t2_value", group:"Outreach sequence", who:"marcus", decision:"draft",
    trigger:"No reply to Touch 1, follow up with a value angle", timing:"Touch 2 · day 3",
    seen:[["ICP fit","88"],["Trigger","hiring 5 ops roles"],["Touch 1","no reply"],["Angle","value / capacity"]],
    guards:["Different angle (not a bump)","Soft CTA","No guilt, no pressure","CAN-SPAM footer"],
    email:{ subject:"5 ops hires is a lot of onboarding, Marcus", preview:"what if you only needed two of them?",
      body:`<p>Hi Marcus,</p>
      <p>Noticed NorthBeam is hiring across ops right now, five open roles by my count. That's a great growth signal, and also a mountain of process to document, train, and hand off before any of those folks are actually productive.</p>
      <p>Here's a thought before you fill all five: a big chunk of what those hires would spend their days on (lead routing, status-chasing, cleaning up messy data) is the repetitive stuff FlowOps just runs on its own. A few teams I work with used it to scale output without scaling headcount one for one.</p>
      <p>I'm not saying don't hire. I'm saying you might need two strong people instead of five who are stretched thin.</p>
      <p>Open to a 15-minute walkthrough? Happy to work around your calendar.</p>`,
      cta:"", url:"", foot:true } },

  { id:"t3_proof", group:"Outreach sequence", who:"aisha", decision:"draft",
    trigger:"Still no reply, lead with a like-them example", timing:"Touch 3 · day 6",
    seen:[["ICP fit","91"],["Trigger","CRM switch 3 weeks ago"],["Touch 1-2","no reply"],["Angle","social proof"]],
    guards:["Real, non-fabricated proof","Relevant to their trigger","Soft CTA","CAN-SPAM footer"],
    email:{ subject:"the messy month after a CRM switch", preview:"how teams your size clean up the broken handoffs fast",
      body:`<p>Hi Aisha,</p>
      <p>Switching CRMs is the easy part. The painful stretch is the month after, when every automation, routing rule, and handoff you'd carefully wired up quietly breaks, and ops spends weeks firefighting instead of building.</p>
      <p>I bring it up because I saw Brightwave moved CRMs a few weeks back, so you may be right in the thick of it.</p>
      <p>A RevOps team about your size, around 200 people, rebuilt their routing and data sync inside FlowOps in about a week instead of dragging it out over a full quarter. I'd be glad to send you the short write-up on exactly how they did it.</p>
      <p>If post-migration cleanup is sitting on your plate right now, want me to send it over?</p>`,
      cta:"", url:"", foot:true } },

  { id:"t4_angle", group:"Outreach sequence", who:"tom", decision:"draft",
    trigger:"No clean trigger, switch stakeholder and angle (COO)", timing:"Touch 4 · day 10",
    seen:[["ICP fit","80"],["Trigger","none (firmographic)"],["Role","COO (exec angle)"],["Angle","reclaimed capacity"]],
    guards:["No fabricated stat (soft framing)","Exec-relevant value","Soft CTA","CAN-SPAM footer"],
    email:{ subject:"a number worth checking, Tom", preview:"how much of your team's week disappears into busywork",
      body:`<p>Hi Tom,</p>
      <p>Quick one for a COO's inbox. Most ops teams I talk to lose a surprising slice of every week to manual glue work: moving data between tools, chasing statuses, and patching routing that broke. It almost never shows up on a dashboard, but it's very real capacity walking out the door.</p>
      <p>FlowOps automates that whole layer. The pitch isn't "here's a shiny new tool," it's "here's a day a week back for your team, every week."</p>
      <p>At Cargoflow's size, that adds up fast, and it's the kind of efficiency a board actually notices.</p>
      <p>If clawing that time back sounds worth exploring, I'd love to show you exactly where it tends to hide. Fifteen minutes?</p>`,
      cta:"", url:"", foot:true } },

  { id:"t5_breakup", group:"Outreach sequence", who:"sara", decision:"draft",
    trigger:"End of sequence, a graceful breakup", timing:"Touch 5 · day 14, then stop",
    seen:[["ICP fit","76"],["Touches","4, no reply"],["Next","close the loop, stop"],["Cap","sequence ends here"]],
    guards:["Graceful exit (no guilt)","Leaves the door open","Stops after this","CAN-SPAM footer"],
    email:{ subject:"should I close this out, Sara?", preview:"last note from me, promise",
      body:`<p>Hi Sara,</p>
      <p>I've reached out a couple of times about helping your ops team automate the manual glue work, and I haven't heard back. No worries at all. That almost always means one of two things: it just isn't a priority right now, or I've landed in the wrong inbox.</p>
      <p>Either way, I don't want to be the person clogging your inbox with "just bumping this."</p>
      <p>So this is my last note. If automating ops ever climbs back up the list, just reply to this email and I'll pick it right back up. Otherwise I'll get out of your hair and wish you and the team well.</p>
      <p>Thanks for reading this far.</p>`,
      cta:"", url:"", foot:true } },

  { id:"t1_nohook", group:"Outreach sequence", who:"dev", decision:"draft",
    trigger:"Decent fit, no personal hook, an honest firmographic opener", timing:"Touch 1 · day 0",
    seen:[["ICP fit","72 (mid)"],["Trigger","none found"],["Decision","relevant, not fake-personal"],["Email","verified"]],
    guards:["Honesty over fake personalization","Relevance bar still met","Soft CTA","CAN-SPAM footer"],
    email:{ subject:"no clever hook, Dev, just a relevant idea", preview:"the honest version of a cold email",
      body:`<p>Hi Dev,</p>
      <p>I'll be straight with you. I don't have a slick personalized hook about a recent post or a big announcement. What I do have is a genuinely relevant reason to reach out.</p>
      <p>Companies right around Skylark's size tend to hit the same wall: ops becomes the bottleneck. Too much manual routing, too much data cleanup, and never quite enough people to keep up with it all.</p>
      <p>That's the exact gap FlowOps was built to fill, automating the repetitive work so your team can spend its time on the things that actually need a human in the loop.</p>
      <p>If that's a fair description of your week, it's probably worth 15 minutes. If it's not, no hard feelings at all, just ignore this one.</p>`,
      cta:"", url:"", foot:true } },

  /* ===== REPLY HANDLING ===== */
  { id:"r_interested", group:"Reply handling", who:"elena", decision:"book",
    trigger:"Reply: \"This is interesting, send some times.\"", timing:"On reply, book it",
    seen:[["Classification","interested"],["Sequence","paused on reply"],["Action","propose times, book"],["Owner","AE Jordan"]],
    guards:["Reply stops sequence","Tailored, not generic","Books on AE calendar","Soft CAN-SPAM footer"],
    email:{ subject:"love it, here are a few times", preview:"I'll tailor the walkthrough to your stack",
      body:`<p>Hi Elena,</p>
      <p>So glad this landed, that's great to hear. Let's get something on the calendar.</p>
      <p>Here are a few options for a 20-minute walkthrough, and I'll tailor it to your actual stack so it isn't a canned demo:</p>
      <ul><li class="opt">Tuesday 2:00 or 4:30 PT</li><li class="opt">Wednesday 11:00 PT</li><li class="opt">Thursday 3:00 PT</li></ul>
      <p>Grab whichever is easiest and I'll send a calendar invite right over, or you can pick a slot directly with the link below. If none of those work, just reply with a couple of windows that do and I'll make it happen. Really looking forward to it.</p>`,
      cta:"Grab a time", url:"cal.chaitanyakhurana.com/jordan", foot:true } },

  { id:"r_objection", group:"Reply handling", who:"ryan", decision:"draft",
    trigger:"Reply: \"We already use Zapier.\"", timing:"On reply, handle the objection",
    seen:[["Classification","objection"],["Objection","incumbent tool (Zapier)"],["Tone","respectful, give an out"],["Sequence","paused"]],
    guards:["Reply stops sequence","Honest, not pushy","Gives a clean out","Soft CAN-SPAM footer"],
    email:{ subject:"re: you already use Zapier", preview:"honestly, a lot of our customers run both",
      body:`<p>Hi Ryan,</p>
      <p>Totally fair, and Zapier is genuinely great at what it does. Where teams usually start to outgrow it is the heavier ops stuff: multi-step routing with clear ownership, data-hygiene rules that actually hold up, and handoffs you can audit when something slips.</p>
      <p>Honestly, a lot of FlowOps customers run both side by side. Zapier for the long tail of little automations, FlowOps for the core revenue workflows that can't be allowed to break.</p>
      <p>I'm not here to talk you out of something that's working. If those messy core workflows are a recurring headache, it's worth a quick look. If Zapier has it all covered, tell me and I'll happily leave it there. Which one is it?</p>`,
      cta:"", url:"", foot:true } },

  { id:"r_sendinfo", group:"Reply handling", who:"hannah", decision:"draft",
    trigger:"Reply: \"Send me a one-pager.\"", timing:"On reply, send concise info",
    seen:[["Classification","send info"],["Want","a one-pager"],["Action","short summary, soft CTA"],["Sequence","paused"]],
    guards:["Concise, scannable","Truthful claims only","Soft next step","Soft CAN-SPAM footer"],
    email:{ subject:"re: the one-pager you asked for", preview:"the short version, no PDF maze",
      body:`<p>Hi Hannah,</p>
      <p>Happy to. Here's the no-fluff version so you don't have to dig through a deck:</p>
      <ul><li class="bullet"><b>What it does:</b> automates ops workflows (routing, handoffs, data hygiene) across the tools you already use</li>
      <li class="bullet"><b>Who it's for:</b> RevOps and Ops teams at 50 to 500-person companies</li>
      <li class="bullet"><b>Why teams switch:</b> less manual busywork, fewer dropped handoffs, and no waiting on an engineering ticket</li></ul>
      <p>I've attached the full one-pager too. If it looks like a fit, the best next step is a quick live look at it running on your own workflows, way more useful than slides. And if it's not a fit, no worries at all.</p>`,
      cta:"", url:"", foot:true } },

  { id:"r_notnow", group:"Reply handling", who:"kenji", decision:"draft",
    trigger:"Reply: \"Circle back in Q3.\"", timing:"On reply, acknowledge and nurture",
    seen:[["Classification","not now (Q3)"],["Action","stop touches, schedule nurture"],["Re-enroll","early Q3 / on trigger"],["Sequence","paused"]],
    guards:["Respect the timeline","Stop the bumps","Re-enroll later","Soft CAN-SPAM footer"],
    email:{ subject:"re: let's talk in Q3", preview:"stopping the follow-ups until then",
      body:`<p>Hi Kenji,</p>
      <p>Totally fair, Q3 it is. And I appreciate the straight answer, honestly, it's more than most people give me.</p>
      <p>I'll stop the follow-ups so I'm not cluttering your inbox between now and then. When Q3 rolls around I'll check back in with something genuinely useful, not just a "circling back" nudge.</p>
      <p>And of course, if anything changes sooner and ops jumps up the priority list, you know where to find me. Just reply to this thread. Talk in a few months.</p>`,
      cta:"", url:"", foot:true } },

  { id:"r_referral", group:"Reply handling", who:"olivia", decision:"draft",
    trigger:"Reply: \"I'm not the right person.\"", timing:"On reply, ask for the referral",
    seen:[["Classification","wrong person"],["Action","request the right contact"],["Then","enroll the referral"],["Sequence","paused"]],
    guards:["Graceful, low-effort ask","No pressure","Creates a referral lead","Soft CAN-SPAM footer"],
    email:{ subject:"re: not the right person", preview:"a name is all I need",
      body:`<p>Hi Olivia,</p>
      <p>Thanks for letting me know, and sorry for landing in the wrong inbox. That one's on me.</p>
      <p>Would you mind pointing me to whoever owns ops or RevOps workflows over there? I'll take it from here and stop bugging you about it.</p>
      <p>If it's easier, even just a first name or a quick "talk to so-and-so" is plenty, I'll track down the rest myself. Really appreciate the nudge in the right direction.</p>`,
      cta:"", url:"", foot:true } },

  { id:"r_ooo", group:"Reply handling", who:"daniel", decision:"pause",
    trigger:"Auto-reply: out of office until the 14th", timing:"On auto-reply, pause and resume",
    seen:[["Classification","OOO (auto)"],["Back on","the 14th"],["Action","pause, resume after"],["Not a","real reply, no handoff"]],
    guards:["Detect auto-reply","Don't count as engagement","Resume after return","No wasted touch"],
    card:{ type:"pause", icon:"🌴", title:"Out-of-office detected, sequence paused, not advanced",
      quote:"I'm out of office until the 14th with limited access to email.",
      detail:`The agent can tell the difference between an auto-responder and a real human reply. It does <b>not</b> treat an out-of-office as engagement (no handoff, no eager "thanks for getting back to me"), and it won't waste a touch firing into an empty inbox. It simply pauses Daniel's sequence and resumes it a day after he's back, so the next email lands when he's actually around to read it.` } },

  /* ===== BOOK & HANDOFF ===== */
  { id:"b_confirm", group:"Book & handoff", who:"grace", decision:"book",
    trigger:"Meeting time chosen, confirm and prep", timing:"On booking, confirm",
    seen:[["Classification","booked"],["When","Thu 3:00 PT"],["Owner","AE Jordan"],["Action","confirm, tailor"]],
    guards:["Books on AE calendar","Asks to tailor","No selling, just logistics","Soft CAN-SPAM footer"],
    email:{ subject:"you're all set, Grace, Thursday at 3", preview:"I'll prep around your stack so it's not generic",
      body:`<p>Hi Grace,</p>
      <p>You're locked in for Thursday at 3:00 PT, and a calendar invite with the video link is on its way to you now.</p>
      <p>To make this genuinely useful and not just another generic demo, I'll prep around your actual setup. If you can shoot me a quick reply with the main tools your ops team runs on, I'll build the walkthrough around them. If you'd rather keep it a surprise, no problem at all, we'll cover the essentials and take it from there.</p>
      <p>Looking forward to Thursday. Talk soon.</p>`,
      cta:"", url:"", foot:true } },

  { id:"b_handoff", group:"Book & handoff", who:"grace", decision:"internal",
    trigger:"Meeting booked, brief the human AE (internal)", timing:"On booking, internal handoff",
    seen:[["Type","internal note to AE"],["Prospect","Grace Chen / Meridian"],["Why now","post-CRM migration"],["Goal","tailored walkthrough, trial"]],
    guards:["Full context to the human","No prospect-facing send","Logged to CRM","Human owns the deal"],
    email:{ internal:true, subject:"[Handoff] Grace Chen · Meridian · Thu 3:00 PT", preview:"warm meeting, context inside",
      body:`<p>Hey Jordan, here's the rundown on the meeting you're taking Thursday at 3:00 PT:</p>
      <ul><li class="bullet"><b>Who:</b> Grace Chen, Head of RevOps at Meridian, a roughly 200-person SaaS company</li>
      <li class="bullet"><b>Why now:</b> they switched CRMs recently, and the post-migration workflow cleanup is the real pain</li>
      <li class="bullet"><b>How she engaged:</b> replied "interested" off Touch 3, the post-CRM-switch case study</li>
      <li class="bullet"><b>Stack:</b> still waiting on her reply, I'll update the CRM the moment it lands</li>
      <li class="bullet"><b>Goal:</b> book a tailored walkthrough and tee up a trial of routing plus data sync</li>
      <li class="bullet"><b>Watch-outs:</b> she respects Zapier-style tools, so lead with auditable handoffs and don't trash the incumbent</li></ul>
      <p>Full thread and enrichment are in the CRM. Go close it.</p>`,
      cta:"", url:"", foot:false } },

  { id:"b_reminder", group:"Book & handoff", who:"grace", decision:"draft",
    trigger:"Meeting in 2 hours, a gentle reminder", timing:"Pre-meeting, reduce no-shows",
    seen:[["Classification","booked"],["When","in ~2 hours"],["Action","reminder, link"],["Reschedule","one tap if needed"]],
    guards:["Brief and helpful","Easy reschedule","No-show prevention","Soft CAN-SPAM footer"],
    email:{ subject:"see you in a couple hours, Grace", preview:"video link inside, reply if you need to move it",
      body:`<p>Hi Grace,</p>
      <p>Just a quick heads-up that we're on in about two hours, at 3:00 PT today. Here's your video link so it's easy to find when the time comes: <b>meet.chaitanyakhurana.com/grace</b>.</p>
      <p>If something's come up and you need to push it, totally understand, just reply with a better time and I'll get it moved, no problem at all.</p>
      <p>Otherwise, talk soon. I think you'll get a lot out of it.</p>`,
      cta:"", url:"", foot:true } },

  { id:"b_noshow", group:"Book & handoff", who:"victor", decision:"draft",
    trigger:"Prospect didn't show, win the reschedule", timing:"After a no-show, reschedule",
    seen:[["Classification","no-show"],["Tone","no guilt"],["Action","offer new times"],["Sequence","stays in booking flow"]],
    guards:["No blame, no guilt","Make rebooking easy","One follow-up, not many","Soft CAN-SPAM footer"],
    email:{ subject:"missed you today, Victor, let's find a better time", preview:"no worries, calendars are chaos",
      body:`<p>Hi Victor,</p>
      <p>Looks like we missed each other at 2:00 today. No worries at all, I know how fast calendars get away from all of us.</p>
      <p>Want to grab another time? Here are a few that are open on my end:</p>
      <ul><li class="opt">Tomorrow at 11:00 or 3:00 PT</li><li class="opt">Friday at 1:00 PT</li></ul>
      <p>Or just reply with whatever works best for you and I'll send a fresh invite right over. I'll keep the walkthrough tight and tailored to your stack, so it's well worth the reschedule.</p>`,
      cta:"Rebook a time", url:"cal.chaitanyakhurana.com/jordan", foot:true } },

  /* ===== NURTURE ===== */
  { id:"n_reengage", group:"Nurture & re-engage", who:"kenji", decision:"draft",
    trigger:"It's Q3, re-engage on a fresh, real reason", timing:"On schedule, plus new trigger",
    seen:[["Stage","nurture, re-enroll"],["Promised","Q3 follow-up"],["New trigger","Sora just launched a product"],["Angle","tie to their world"]],
    guards:["Honors the Q3 promise","Real new trigger (not a bump)","One fresh angle","CAN-SPAM footer"],
    email:{ subject:"Q3 like you asked, Kenji, and an actual reason", preview:"saw the launch, congrats",
      body:`<p>Hi Kenji,</p>
      <p>You told me to circle back in Q3, so here I am, right on schedule. But I didn't want to send a plain calendar reminder, so I waited for a real reason, and here's one.</p>
      <p>I saw Sora just shipped a new product. Congrats, that's exciting. In my experience a launch like that usually comes with a spike in ops volume and a fresh round of "wait, who owns this handoff now?" That's exactly the moment FlowOps tends to earn its keep.</p>
      <p>Since the timing actually lines up, is it worth 15 minutes now? And if Q3 still feels too early, just tell me when and I'll respect it, same as last time.</p>`,
      cta:"", url:"", foot:true } },

  { id:"n_cold", group:"Nurture & re-engage", who:"lina", decision:"draft",
    trigger:"Never replied in 90 days, one genuinely different angle", timing:"Re-engage, then leave it",
    seen:[["Stage","cold (90d, no reply)"],["History","full sequence, silence"],["Action","one new angle"],["Then","stop unless reply"]],
    guards:["Acknowledge the silence","A real different angle","Last attempt, then stop","CAN-SPAM footer"],
    email:{ subject:"trying one different angle, Lina", preview:"then I'll leave you be, promise",
      body:`<p>Hi Lina,</p>
      <p>I reached out a while back and didn't hear anything, which is completely fine. Inboxes are brutal and timing is everything. I'm going to try one genuinely different angle, and then I'll leave you alone for good.</p>
      <p>Last time I led with automation. But the thing teams usually feel first isn't the automation, it's the leaks: leads and tasks that quietly slip through the cracks between tools and never get picked back up. If that kind of "wait, where did that go?" moment sounds familiar at Aurelius, it's a short, 15-minute conversation.</p>
      <p>And if it's just not a fit, no reply needed at all. I won't keep knocking.</p>`,
      cta:"", url:"", foot:true } },

  /* ===== OTHER VERTICALS (re-skin) ===== */
  { id:"v_pe", group:"Other verticals (same engine)", who:"anders", decision:"draft",
    trigger:"PE associate sourcing a founder-owned target", timing:"Touch 1, deal-sourcing",
    seen:[["Vertical","Private equity"],["Fit","89 (thesis match)"],["Trigger","profitable, 40% YoY, founder-owned"],["Goal","open a conversation, not pitch"]],
    guards:["No valuation or return claims","Respectful, low pressure","Discreet (no specifics in subject)","CAN-SPAM footer"],
    email:{ subject:"a question about Pinewood's next chapter", preview:"not a pitch, just an introduction",
      body:`<p>Hi Anders,</p>
      <p>I'll keep this short and direct, founder to investor. I lead sourcing at a growth-focused fund, and Pinewood Labs genuinely stood out to me: profitable, founder-owned, and growing fast in a space we know well.</p>
      <p>I want to be clear about what this is and isn't. I'm not reaching out with an offer or a number. I'm reaching out to start a relationship. The founders we end up backing often begin these conversations years before anything actually happens, simply so they know who's in their corner when they eventually want options.</p>
      <p>Would you be open to a short, no-obligation intro call? And if the timing isn't right, I'm just as happy to stay loosely in touch.</p>`,
      cta:"", url:"", foot:true } },

  { id:"v_rec", group:"Other verticals (same engine)", who:"nina", decision:"draft",
    trigger:"Recruiter reaching a passive senior candidate", timing:"Touch 1, candidate outreach",
    seen:[["Vertical","Recruiting"],["Fit","84 (skills match)"],["Trigger","5 yrs same role, senior-move signals"],["Goal","gauge openness, respectfully"]],
    guards:["No comp promises","Respect they're employed","An easy no","CAN-SPAM footer"],
    email:{ subject:"a senior role that might actually be worth your time, Nina", preview:"not your average recruiter spam",
      body:`<p>Hi Nina,</p>
      <p>I know you're not out looking, so I'll be quick and specific and let you decide from there.</p>
      <p>You've spent five years going deep as a Staff Engineer at Hawk, and that's exactly the kind of background a client of mine is building a brand-new platform team around. It's a senior, high-ownership role with a team I'd genuinely put my name behind.</p>
      <p>I'm not going to oversell the comp or call it a rocketship, you've heard all of that before. If you're even a little curious, I'll send over the real details (the team, the scope, the numbers) and you can decide if it's worth a longer look.</p>
      <p>Worth a quick, totally confidential 15 minutes? And "not right now" is a perfectly good answer too.</p>`,
      cta:"", url:"", foot:true } },

  { id:"v_cre", group:"Other verticals (same engine)", who:"robert", decision:"draft",
    trigger:"CRE outreach to a property owner", timing:"Touch 1, owner outreach",
    seen:[["Vertical","Commercial real estate"],["Fit","81"],["Trigger","Class B office asset, softening market"],["Goal","start a conversation"]],
    guards:["No price or valuation promise","Factual, no pressure","Local-market relevance","CAN-SPAM footer"],
    email:{ subject:"a quick question about your building on 4th", preview:"no pitch, just some market context",
      body:`<p>Hi Robert,</p>
      <p>I work with owners of Class B office properties around the area, and yours came up while I was mapping the submarket. I won't pretend the office market is easy right now, and honestly, that's exactly why a number of owners are quietly starting to explore their options.</p>
      <p>To be clear, I'm not reaching out with an offer or a valuation. I just want to share what I'm actually seeing locally and answer any questions if it's helpful to you. No obligation in either direction.</p>
      <p>Would you be open to a short call? Or if you'd rather, I can send over a one-page snapshot of the local market first and let you take it from there.</p>`,
      cta:"", url:"", foot:true } },

  /* ===== GATE / COMPLIANCE ===== */
  { id:"g_unsub", group:"Deliverability & gate", who:"brad", decision:"skip",
    trigger:"Prospect clicked unsubscribe", timing:"Gate · always",
    seen:[["Signal","unsubscribed"],["Action","suppress permanently"],["Re-add?","never"],["Sequence","ended"]],
    guards:["Honor opt-out instantly","Permanent suppression","No re-enrollment ever"],
    card:{ type:"skip", icon:"🚫", title:"Unsubscribed, suppressed permanently",
      detail:`Brad clicked unsubscribe, so the agent pulls him out of every active and future sequence and writes him to the suppression list for good. He won't get re-added by a new list import, a future re-engagement campaign, or anything else. Honoring an opt-out instantly isn't just good manners. Under CAN-SPAM and GDPR it's the law, and ignoring it is one of the fastest ways to get a sending domain reported and blocked.` } },

  { id:"g_bounce", group:"Deliverability & gate", who:"tova", decision:"skip",
    trigger:"Email is a risky catch-all, unverifiable", timing:"Gate, before send",
    seen:[["Email status","risky (catch-all)"],["Bounce risk","high"],["Action","skip, protect domain"],["Alt","find a verified address"]],
    guards:["Verify before send","Skip risky / catch-all","Protect sender reputation"],
    card:{ type:"skip", icon:"📭", title:"Unverifiable email, skipped to protect the domain",
      detail:`Tova's only address is a catch-all (<span class="kbd">info@</span>) that can't be verified as a real mailbox. Sending to it risks a hard bounce, and a climbing bounce rate quietly wrecks deliverability for <i>everyone</i> sending from that domain. So the agent skips the send and flags the prospect to find a better address first. It treats the sending domain's reputation as an asset worth protecting, not a number worth gambling with.` } },

  { id:"g_complaint", group:"Deliverability & gate", who:"nadia", decision:"escalate",
    trigger:"Prospect marked a message as spam", timing:"Gate · always",
    seen:[["Signal","spam complaint"],["Action","suppress, alert ops"],["Domain","complaint-rate watched"],["Sequence","stopped"]],
    guards:["Stop and suppress","Alert a human","Watch domain complaint rate"],
    card:{ type:"escalate", icon:"⚠️", title:"Spam complaint, suppressed and flagged to a human",
      quote:"(Nadia marked the last email as spam.)",
      detail:`A spam complaint is about the most damaging signal there is in outbound. The agent immediately suppresses Nadia, stops her sequence cold, and alerts a human, then rolls that complaint into the domain's complaint-rate monitor. If complaints across the domain start trending up, the agent automatically throttles or pauses every send until a person reviews what's going on. One careless run can poison a domain's deliverability for months, so this is treated as serious.` } },

  { id:"g_customer", group:"Deliverability & gate", who:"owen", decision:"skip",
    trigger:"Prospect is already a paying customer", timing:"Gate, before enroll",
    seen:[["Match","existing customer (CRM)"],["Action","skip, don't cold-pitch"],["Route","to success, not SDR"],["Sequence","never started"]],
    guards:["Don't email your own customers","CRM cross-check","Protect the relationship"],
    card:{ type:"skip", icon:"🤝", title:"Already a customer, never cold-pitched",
      detail:`Owen's email matches an active FlowOps customer in the CRM, so the agent skips him entirely. Nothing reads as more amateur (or more annoying) than getting cold-pitched by a company you already pay every month. The same check also catches anyone already sitting in an open deal. Cold outreach only ever runs against people who aren't already in your funnel, so the agent never embarrasses your team by stepping on its own pipeline.` } },

  { id:"g_competitor", group:"Deliverability & gate", who:"greg", decision:"skip",
    trigger:"Prospect works at a competitor", timing:"Gate, before enroll",
    seen:[["Domain","competitor (FlowRival)"],["Action","skip / do-not-contact"],["Reason","no intel leak, no waste"],["Sequence","never started"]],
    guards:["Do-not-contact competitors","Domain blocklist","No accidental intel exposure"],
    card:{ type:"skip", icon:"🛑", title:"Competitor domain, do-not-contact",
      detail:`Greg works at a company on the competitor blocklist, so the agent never enrolls him. Beyond being a waste of a touch, cold-pitching a competitor hands your exact messaging, sequence, and positioning straight to the people you least want studying it. The do-not-contact list (competitors, current partners, press, and anyone else sensitive) gets checked before a prospect ever enters a sequence.` } },

  { id:"g_lowfit", group:"Deliverability & gate", who:"carl", decision:"skip",
    trigger:"Low ICP fit plus no hook, refuse to spray", timing:"Gate, personalization bar",
    seen:[["ICP fit","38 (low)"],["Trigger","none found"],["Decision","don't send generic"],["Reason","quality over volume"]],
    guards:["Personalization or don't send","A real quality bar","Protect reputation and brand"],
    card:{ type:"skip", icon:"🎯", title:"Low fit and no hook, the agent declines to send",
      detail:`Carl is a low-fit prospect (tiny company, junior role) with no usable trigger to work with. A volume-obsessed tool would blast him a generic template anyway and call it activity. This agent refuses. A generic email to a poor-fit prospect earns nothing, invites a spam complaint, and chips away at the brand. The personalization bar is a hard gate: no genuine hook plus low fit means no send. Restraint is the feature here, not a missed number.` } },

  { id:"g_window", group:"Deliverability & gate", who:"kenji", decision:"pause",
    trigger:"Send ready, but it's 3am in the prospect's timezone", timing:"Gate, send window",
    seen:[["Local time","03:10 (Asia/Tokyo)"],["Window","08:00 to 17:00 local"],["Action","hold until morning"],["Why","land at the top of the inbox"]],
    guards:["Timezone-aware sending","Business-hours window","Held, not cancelled"],
    card:{ type:"pause", icon:"🕗", title:"Held, outside the prospect's business hours",
      detail:`It's the middle of the night for Kenji over in Tokyo. The email is written and approved, but the gate holds it until his business morning. Firing it off at 3am just buries it under the overnight pile and screams "automated blast." Timing each send to the prospect's local working hours is a small thing that measurably lifts opens, and the message isn't dropped, just scheduled for a better moment.` } },

  { id:"g_throttle", group:"Deliverability & gate", who:"priya", decision:"pause",
    trigger:"Domain hit today's send cap and warmup limit", timing:"Gate, deliverability budget",
    seen:[["Domain cap","reached for today"],["Warmup","ramping volume"],["Action","queue for tomorrow"],["Bounce/complaint","within limits"]],
    guards:["Per-domain send cap","Warmup pacing","Auto-throttle / queue"],
    card:{ type:"pause", icon:"📈", title:"Daily send cap reached, queued, not blasted",
      detail:`The sending domain hit its daily cap, and it's still in warmup, ramping volume up gradually the way you're supposed to. Rather than push past the limit and trip spam filters, the agent queues the remaining sends, Priya's included, for tomorrow's window. It's also watching bounce and complaint rates the whole time and will auto-pause everything if either one spikes. Deliverability is a budget the agent spends carefully, not a faucet it leaves running wide open.` } },

  { id:"g_negative", group:"Deliverability & gate", who:"nadia", decision:"escalate",
    trigger:"Reply: hostile, plus a legal threat", timing:"Gate · always",
    seen:[["Classification","negative / threat"],["Action","stop, suppress, escalate"],["Bot reply?","never"],["Route","to a human"]],
    guards:["Never argue with anger","Stop and suppress","Escalate to a human"],
    card:{ type:"escalate", icon:"🚨", title:"Hostile reply or legal threat, escalated, never answered by a bot",
      quote:"Stop emailing me immediately or I'll report you for harassment.",
      detail:`The agent recognizes hostility and legal threats and gets out of the way fast. It stops the sequence, suppresses the contact, and routes the whole thread to a human with full context. It will never auto-reply to someone who's angry. A canned response to a furious recipient is exactly how a complaint turns into a public one, so a real person decides how, or whether, to respond at all.` } },
];

export const DEC = {
  draft:["draft","✅","Drafted for human approval","One-click send, a person approves; the agent did the research, the writing and the compliance."],
  book:["book","📅","Meeting booked / being booked","The agent schedules onto the AE's calendar, then a human runs the meeting."],
  internal:["internal","🤝","Internal handoff drafted","Written for the human AE, not the prospect, full context to win the meeting."],
  escalate:["escalate","🚨","Escalated to a human","The agent refused to auto-respond and routed the thread to a person."],
  pause:["pause","✋","Paused / held","The send is held or the sequence paused; nothing goes out automatically right now."],
  skip:["skip","🛑","Skipped / suppressed","The gate blocked this send to protect deliverability, compliance or the relationship."],
};
export const VMETA = { SaaS:["SaaS","saas"], PE:["PE","pe"], Recruiting:["Recruiting","rec"], CRE:["CRE","cre"] };

export const RLABEL = {
  t1_trigger:"Touch 1, trigger hook", t2_value:"Touch 2, value bump", t3_proof:"Touch 3, social proof",
  t4_angle:"Touch 4, new angle", t5_breakup:"Touch 5, breakup", t1_nohook:"Touch 1, honest (no hook)",
  r_interested:"Interested → book", r_objection:"Objection → reply", r_sendinfo:"\"Send info\" → one-pager",
  r_notnow:"\"Not now\" → nurture", r_referral:"Wrong person → referral", r_ooo:"Out-of-office → pause",
  b_confirm:"Meeting confirmation", b_handoff:"Internal handoff to AE", b_reminder:"Meeting reminder", b_noshow:"No-show → reschedule",
  n_reengage:"Re-engage (Q3 + trigger)", n_cold:"Cold re-engage (new angle)",
  v_pe:"PE, founder sourcing", v_rec:"Recruiting, passive candidate", v_cre:"CRE, property owner",
  g_unsub:"Unsubscribe → suppress", g_bounce:"Risky email → skip", g_complaint:"Spam complaint → escalate",
  g_customer:"Existing customer → skip", g_competitor:"Competitor → skip", g_lowfit:"Low fit/no hook → skip",
  g_window:"Send window → hold", g_throttle:"Send cap → queue", g_negative:"Hostile/legal → escalate",
};
