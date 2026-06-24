# Finance Email Agent — Demo

A client demo of a **lifecycle email agent for a lender** (branded *Northwind
Finance*). From the first loan inquiry to win-back after a closed loan, the agent
watches each borrower's data, decides whether a message is warranted, and drafts
it in a regulated-safe voice — real numbers, full disclosures, and a one-click
human approval step.

## Where the demo lives

The demo and its validation script are in the [`email-agent-demo-work/`](email-agent-demo-work/)
subfolder:

```
finance-email-agent-demo/
└── email-agent-demo-work/
    ├── client-demo.html        # the full interactive demo
    └── audit-client-demo.js    # data-consistency validation script
```

## Viewing the demo

Open the HTML file in any modern browser — no build, no dependencies, no backend:

```bash
# Windows
start email-agent-demo-work/client-demo.html
# macOS
open email-agent-demo-work/client-demo.html
```

See [`email-agent-demo-work/README.md`](email-agent-demo-work/README.md) for the
full breakdown of the tabs (Overview, How it works, The emails, Database, Sample
data, Value & rollout), the 10-check compliance gate, the cadence map, and how to
run the audit script.

---

*All borrowers, loans, and figures in this demo are fictional sample data.*
