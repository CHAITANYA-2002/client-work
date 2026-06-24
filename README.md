# Client Work

A collection of client-facing demos and front-end builds. Each folder is
self-contained and runs on mock/sample data — safe to drive live in front of a
client, with no production credentials required.

## Contents

| Folder | What it is |
| --- | --- |
| [`helix-analytics/`](helix-analytics/) | **Helix Analytics** — a Revenue & Customer Intelligence dashboard (React + Vite + Tailwind). Subscription analytics, multi-pipeline CRM, trials, invoicing, email and live-chat ops. Runs entirely on an in-memory mock dataset — no backend. |
| [`finance-email-agent-demo/`](finance-email-agent-demo/) | **Northwind Finance — Lifecycle Email Agent** client demo. Single-file HTML demo plus an audit script. |
| [`sdr-email-agent-demo/`](sdr-email-agent-demo/) | **FlowOps — AI SDR / Cold-Outreach Agent** client demo. Single-file HTML demo. |
| [`email-agent-demo-work/`](email-agent-demo-work/) | Lifecycle email-agent demo (HTML) with its `audit-client-demo.js` validation script. |

## Running the demos

**Helix Analytics**

```bash
cd helix-analytics
npm install
npm run dev      # http://localhost:5173 — opens signed in as a demo admin
```

**HTML email-agent demos**

Open the `.html` file directly in a browser, e.g.
`finance-email-agent-demo/email-agent-demo-work/client-demo.html` or
`sdr-email-agent-demo/sdr-client-demo.html`.

---

All data shown in these demos is mock/sample data.
