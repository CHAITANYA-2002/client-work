# Client Work

A collection of client-facing demos and front-end builds. Each folder is an
independent, self-contained project that runs on mock/sample data — safe to drive
live in front of a client, with no production credentials required.

## Projects

### 📊 [`helix-analytics/`](helix-analytics/)
**Helix Analytics** — a Revenue & Customer Intelligence dashboard (React + Vite +
Tailwind). Subscription analytics, multi-pipeline CRM, trials, invoicing, email
and live-chat ops. Runs entirely on an in-memory mock dataset — no backend.
→ Needs `npm install`. See [its README](helix-analytics/README.md).

### 💶 [`finance-email-agent-demo/`](finance-email-agent-demo/)
**Northwind Finance — Lifecycle Email Agent.** An agent for the whole borrower
lifecycle (inquiry → application → servicing → collections → win-back) that drafts
regulated-safe messages behind a compliance gate and one-click human approval.
Single-file HTML demo (in the `email-agent-demo-work/` subfolder) plus an audit
script. → See [its README](finance-email-agent-demo/README.md).

### 🤝 [`sdr-email-agent-demo/`](sdr-email-agent-demo/)
**FlowOps — AI SDR / Cold-Outreach Agent.** An AI sales-development rep that builds
the list, researches prospects, writes personalized outreach, runs follow-ups,
classifies replies, and books meetings — with a compliance & deliverability gate
on every send. Single-file HTML demo.
→ See [its README](sdr-email-agent-demo/README.md).

### ✉️ [`email-agent-demo-work/`](email-agent-demo-work/)
The standalone **Northwind Finance lifecycle email-agent** demo (HTML) plus its
`audit-client-demo.js` data-validation script. → See [its README](email-agent-demo-work/README.md).

> **Note:** `email-agent-demo-work/` and the copy bundled inside
> `finance-email-agent-demo/email-agent-demo-work/` are the same demo.

## Quick start

| Project | Run |
| --- | --- |
| Helix Analytics | `cd helix-analytics && npm install && npm run dev` → http://localhost:5173 (opens signed in as a demo admin) |
| Finance email agent | open `finance-email-agent-demo/email-agent-demo-work/client-demo.html` in a browser |
| SDR agent | open `sdr-email-agent-demo/sdr-client-demo.html` in a browser |
| Email agent (standalone) | open `email-agent-demo-work/client-demo.html` in a browser |

The HTML demos have **no dependencies and no build step** — just open the file.

---

All data shown in these demos is mock/sample data.
