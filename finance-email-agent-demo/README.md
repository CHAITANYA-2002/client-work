# Northwind Finance — Lifecycle Email Agent (Client Demo)

> *"One agent for the whole borrower lifecycle — and it's compliant by design."*

A self-contained, interactive client demo of a **lifecycle email agent for a
lender**. From the first loan inquiry to win-back after a closed loan, the agent
watches each borrower's data, decides whether a message is warranted, and writes
it in a clear, regulated-safe voice — with real numbers, full disclosures, and a
one-click human approval step.

The whole experience is a single HTML file with no dependencies, no build, and no
backend — safe to open and drive live in front of a client.

## Files

| File | Purpose |
| --- | --- |
| `client-demo.html` | The full interactive demo (UI, copy, sample data, and logic all inline). |
| `audit-client-demo.js` | A Node validation script that asserts the demo's embedded data is internally consistent. |

## Viewing the demo

Open the HTML file in any modern browser — or view it live (see the repo's
[GitHub Pages site](https://chaitanya-2002.github.io/client-work/)).

```bash
# Windows
start client-demo.html
# macOS
open client-demo.html
```

No install step required.

## What's inside

The demo is organised into tabs:

- **Overview** — what the client is buying, the borrower lifecycle end-to-end, the
  rationale behind the cadence, and the compliance guardrails (the actual product).
- **How it works** — the pipeline (read live loan data → derive lifecycle state →
  draft → self-check → compliance gate → human approval outbox), where it sits in
  the lender's stack, the **10-check compliance gate**, and the full cadence map.
- **The emails** — a situation command centre: pick any lifecycle state and event
  to watch the agent read the data, decide, run the policy gate, and draft the
  message.
- **Database** — the existing loan-origination / loan-management / CRM tables the
  agent reads, plus the four small tables it owns (consent, suppression,
  idempotency, escalations).
- **Sample data** — the demo borrowers across every lifecycle stage that the
  messages were generated from.
- **Value & rollout** — a four-week pilot plan, the agreed scorecard, and what's
  configurable vs. fixed.

## Validation script

`audit-client-demo.js` parses the inline demo data and asserts it is coherent —
e.g. **47 scenarios** with unique IDs, every required lifecycle situation present,
each scenario mapped to a real borrower / lifecycle group / decision, at least
3 source facts and 3 guardrails per scenario, and personalised, multi-paragraph,
emoji-free email bodies.

```bash
node audit-client-demo.js client-demo.html
```

> The script takes the HTML path as its first argument. Pass `client-demo.html`
> explicitly (the built-in default path points to an old authoring location).
> On success it prints a JSON summary (scenario / borrower / state counts); on
> failure it lists every assertion that failed and exits non-zero.

---

*All borrowers, loans, and figures in this demo are fictional sample data.*
