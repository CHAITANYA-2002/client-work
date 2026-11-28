# Client Work

A collection of client-facing demos and front-end builds. Each folder is an
independent, self-contained project that runs on sample data — safe to drive
live in front of a client, with no production credentials required.

### ▶︎ Live demos: **https://chaitanya-2002.github.io/client-work/**

Helix and the email agents are deployed to GitHub Pages from this repo; Aria runs on
Vercel with its own database. Open the link above and launch any of them.

## Projects

### 📊 [`helix-analytics/`](helix-analytics/) · [live ↗](https://chaitanya-2002.github.io/client-work/helix/)
**Helix Analytics** — a Revenue & Customer Intelligence dashboard (React + Vite +
Tailwind). Subscription analytics, multi-pipeline CRM, trials, invoicing, email
and live-chat ops. Runs entirely on an in-memory mock dataset — no backend, opens
already signed in. See [its README](helix-analytics/README.md).

### 💆 [`aria-frontdesk/`](aria-frontdesk/) · [live ↗](https://aria-frontdesk.vercel.app)
**Aria — AI Front Desk.** A one-stop system for dental, skin, hair and aesthetic clinics:
an agent (English, Hindi, Hinglish; chat and voice) that books into a real calendar, phones
patients who haven't confirmed, refills cancelled slots and hands over to a person; a clinic
desk (queue and tokens, prescriptions, billing with UPI, day book, stock, calls, reports); a
patient website with results and reviews; and a demo studio. Next.js 15, TypeScript, Postgres. See [its README](aria-frontdesk/README.md).

### 💶 [`finance-email-agent-demo/`](finance-email-agent-demo/) · [live ↗](https://chaitanya-2002.github.io/client-work/finance-email-agent-demo/client-demo.html)
**Northwind Finance — Lifecycle Email Agent.** An agent for the whole borrower
lifecycle (inquiry → application → servicing → collections → win-back) that drafts
regulated-safe messages behind a 10-check compliance gate and one-click human
approval. Single-file HTML demo plus a data-validation script.
See [its README](finance-email-agent-demo/README.md).

### 🤝 [`sdr-email-agent-demo/`](sdr-email-agent-demo/) · [live ↗](https://chaitanya-2002.github.io/client-work/sdr-email-agent-demo/sdr-client-demo.html)
**FlowOps — AI SDR / Cold-Outreach Agent.** An AI sales-development rep that builds
the list, researches prospects, writes personalized outreach, runs follow-ups,
classifies replies, and books meetings — with an 11-check compliance &
deliverability gate on every send. Single-file HTML demo.
See [its README](sdr-email-agent-demo/README.md).

## Run locally

| Project | Run |
| --- | --- |
| Helix Analytics | `cd helix-analytics && npm install && npm run dev` → http://localhost:5173 (opens signed in as a demo admin) |
| Aria Front Desk | `cd aria-frontdesk && npm install && npm run dev` → http://localhost:5440/studio (no database setup needed) |
| Finance email agent | open `finance-email-agent-demo/client-demo.html` in a browser |
| SDR agent | open `sdr-email-agent-demo/sdr-client-demo.html` in a browser |

The HTML demos have **no dependencies and no build step** — just open the file.

## Deployment

A GitHub Actions workflow ([`.github/workflows/deploy-pages.yml`](.github/workflows/deploy-pages.yml))
builds Helix Analytics and publishes it alongside the HTML demos to GitHub Pages on
every push to `main`. Aria needs a server, so it is deployed to Vercel (project
`aria-frontdesk`, Neon Postgres); `/aria/` on Pages redirects there.

## License

[MIT](LICENSE) — all data shown in these demos is mock/sample data.
