# FlowOps — AI SDR / Cold-Outreach Agent (Client Demo)

> *"An AI SDR that books meetings — without the spam, the burnout, or the lawsuit."*

A self-contained, interactive client demo of an **AI sales-development rep**. The
agent does the tedious 80% of outbound: it builds and scores the target list,
researches each prospect, writes genuinely personalized outreach, runs the
follow-ups, classifies every reply, and books meetings — with a compliance &
deliverability gate in front of every single send.

The whole experience is a single HTML file with no dependencies, no build, and no
backend — safe to open and drive live in front of a client.

## Files

| File | Purpose |
| --- | --- |
| `sdr-client-demo.html` | The full interactive demo (UI, copy, sample data, and logic all inline). |

## Viewing the demo

Just open the HTML file in any modern browser:

```bash
# Windows
start sdr-client-demo.html
# macOS
open sdr-client-demo.html
```

No install step required.

## What's inside

The demo is organised into tabs:

- **Overview** — the outbound motion end-to-end, the rationale behind how it's
  built, and the guardrails that keep outbound safe & legal.
- **How it works** — the pipeline (build & score list → research each prospect →
  write & send personalized touches → classify replies → book meetings), the
  **11-check compliance & deliverability gate** in front of every send, and the
  full cadence map.
- **The outreach** — real moments in an outbound motion mapped to sample
  prospects: see the exact message drafted, the data researched, the guardrails
  applied, and the decision made (including when the agent refuses to send, or
  books a meeting). The last group shows the same engine re-skinned for other
  verticals.
- **Database** — the prospecting / enrichment / CRM stack the agent reads, plus the
  tables it owns for sequencing, suppression, and deliverability.
- **Sample data** — the demo prospects across the outbound funnel (freshly
  targeted, in-sequence, replied, booked, in nurture, suppressed) that the
  outreach was generated from.

---

*All prospects, companies, and figures in this demo are fictional sample data.*
