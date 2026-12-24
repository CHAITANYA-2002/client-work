# FlowOps — AI SDR Agent Console (Client Demo)

> *"An AI SDR that books meetings — without the spam, the burnout, or the lawsuit."*

A live, interactive console for an **AI sales-development rep**. Press **Run** and
watch the agent work a 24-prospect list across two simulated weeks: it researches
each person, writes every touch, runs each send through an **11-check compliance &
deliverability gate**, reads and classifies the replies, and books meetings on the
right AE's calendar. You sit in the human seat: approve drafts, reply as a prospect,
pause a burned domain, or try to sneak a bad email past the gate.

Nothing is pre-recorded. The prospects' replies are scripted so every scenario shows
up, but everything the agent does with them (ICP scoring, writing, gating,
classifying, booking) is computed live in the browser by an engine with its own
test suite. No backend, no API key, no email is ever really sent.

**Live:** https://chaitanya-2002.github.io/client-work/sdr-email-agent-demo/sdr-client-demo.html

> This is the original simulation. FlowOps is now a working product with real sending, replies,
> accounts and a database. Its public sample is at https://flowops-sample.vercel.app

## What you can do in it

| View | What it shows |
| --- | --- |
| **Console** | Live KPIs, the gate lighting up check by check on every send attempt, the funnel, an activity feed, and a pipeline board of all 24 prospects. |
| **Approvals** | Every draft waits for a human. Edit the subject or body freely; your edit is re-run through the gate, so "guaranteed results" or a fake `Re:` is stopped. Approve all, or reject. |
| **Inbox** | Every reply with its label, confidence, the exact phrases that decided it (highlighted), and what the agent did next. Type your own reply as any prospect to test it. |
| **Meetings** | Booked calls in hours that work for both the prospect and a regional AE (US → San Francisco, EU/APAC → London), each with the AE handoff brief. |
| **Prospects** | The live list with search and stage filters. Click anyone for a drawer with their ICP breakdown, full timeline in their own timezone, and every email sent. |
| **Deliverability** | Two sending domains with daily caps, a warm-up ramp, bounce/complaint rates, sends per day, and what's being held. "Simulate a bounce spike" auto-pauses a domain. |
| **Gate lab** | Make up any prospect (or pick a preset: catch-all email, existing customer, 3am in Tokyo, competitor…) and watch the real engine score, write and gate it. Add them to the running list. Includes a reply-classifier playground. |
| **Playbook** | The original explainer: the motion, rationale, guardrails, a hand-written scenario library, and the data model. |

Controls: **Space** runs/pauses, `1× / 4× / 12×` sets speed, `+6h` steps time,
**Human approval** toggles between approve-everything and autopilot. The run is saved
in `localStorage`, so a refresh picks up where you left off; **Reset** starts over.

## How it's built

```
sdr-client-demo.html        app shell + the Playbook markup
assets/css/                 app.css (shell, components) · views.css · playbook.css (scoped .pb)
assets/js/
  engine/                   pure, framework-free, unit-tested
    clock.js                sim time + timezone business-hours helpers (Intl)
    icp.js                  explainable ICP fit score (every point has a reason)
    gate.js                 the 11 checks + verdict priority: escalate > block > hold > send
    composer.js             touch / reply / AE-handoff writer driven by real prospect fields
    classifier.js           weighted phrase rules with negation, referral and return-date extraction
    sim.js                  the hourly simulation; every public function returns a new state
  data/prospects.js         the 24 fictional prospects, sending domains, AEs
  data/playbook.js          hand-written scenario library (Playbook tab)
  store.js                  run loop, speed, waiting-on-approval, persistence
  views/                    one module per screen
  main.js                   navigation, top bar, drawer, toasts
tests/                      Node built-in test runner, no dependencies
```

### The gate, in order

1. Suppression list (unsubscribed, bounced; a spam complaint escalates)
2. Do-not-contact (existing customer, open deal, competitor domain)
3. Email verified (catch-all / risky / invalid are skipped)
4. Personalization bar (no hook + fit < 65, or fit < 40, refuses to send)
5. Conversation lock (a human reply pauses automation)
6. Sentiment (hostile or legal → a human, never a bot reply)
7. CAN-SPAM / GDPR (opt-out + postal address, lawful basis by region)
8. Deliverability budget (daily cap, warm-up, bounce > 3% or complaints > 0.3% pause)
9. Touch cap (5 for SaaS, 3 for PE / recruiting / CRE campaigns)
10. Send window (08:00–17:00 in the prospect's timezone, weekdays)
11. Content QA (no fake `Re:`, no "as discussed", no guarantees or pressure tactics)

## Run it locally

ES modules need to be served over HTTP (opening the file directly won't load them):

```bash
cd sdr-email-agent-demo
python -m http.server 5480
# open http://localhost:5480/sdr-client-demo.html
```

Run the engine tests (Node 20+):

```bash
npm test
```

## Deploy

The repo's GitHub Pages workflow runs `npm test` here, then publishes
`sdr-client-demo.html` and `assets/` to `/client-work/sdr-email-agent-demo/`.

---

*All prospects, companies, figures and trigger events in this demo are fictional sample data.*
