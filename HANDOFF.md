> **Update, 23 Nov 2026:** Aria is now a full system (v2) on Vercel at https://aria-frontdesk.vercel.app with its
> own Neon database. Everything below about Aria as a static export is history; see
> [aria-frontdesk/README.md](aria-frontdesk/README.md). Deploy with `npx vercel deploy --prod` from `aria-frontdesk/`.

# Technical Handoff — Helix / client-work / Portfolio

_Session handoff. Captures everything built across this working session, where it lives, how to
build/run/deploy, the Windows-specific gotchas, current state, and what's still pending._

---

## 0. TL;DR

- **Helix Analytics** = a self-contained, mock-data sales/revenue dashboard (no DB, no Stripe, no
  backend). It is the rebranded, demo-ready fork of the real `divine-analytics` app.
- It now lives inside the **`client-work`** GitHub Pages bundle alongside **Aria Front Desk** and two
  static email-agent demos.
- A big batch of **new features** was added to Helix this session (interactive charts, ⌘K command
  palette, Kanban boards, CSV export, bulk selection, toasts, etc.). **All committed + pushed**
  (`ff25f1a`); the GitHub Pages deploy runs automatically and will include them.
- The separate **portfolio** site was updated from the user's two résumés.

---

## 1. Repos & locations

| Thing | Path | Notes |
| --- | --- | --- |
| **client-work repo** | `D:\Divine Api\client-work` | → `github.com/CHAITANYA-2002/client-work`, deploys to GitHub Pages |
| **Helix Analytics** | `D:\Divine Api\client-work\helix-analytics` | React 18 + Vite + TS. **Uses HashRouter.** Active work happens here. |
| **Aria Front Desk** (deploy copy) | `D:\Divine Api\client-work\aria-frontdesk` | Next.js 14 **static export**, basePath `/client-work/aria` |
| Aria original (untouched) | `D:\Ck\Programming\aria-frontdesk` | full Next.js incl. `app/api/agent` route; do NOT need it for deploy |
| Original `divine-analytics` (untouched) | `D:\Divine Api\divine-analytics` | the real production app — left 100% alone |
| **Portfolio** | `D:\Ck\Programming\github\portfolio` | React + Vite; separate repo |
| Local preview bundle | `D:\helix-demos\client-work\…` | assembled output served locally (see §6) |

---

## 2. Helix Analytics — architecture

A normal Vite SPA that talks to a backend over axios — except **all network calls are intercepted**
by an in-browser mock so it runs with zero backend.

```
src/
├── main.tsx              # installHelixMocks() + seedDemoSession() run BEFORE render
├── mocks/
│   ├── catalog.ts        # Helix product catalog, people pool, seeded PRNG, date helpers
│   ├── store.ts          # one coherent in-memory dataset (contacts→subs→invoices→trials→cases→emails→chats)
│   ├── handlers.ts       # every REST endpoint → response in the app's {success,data,…} envelope
│   └── index.ts          # installs axios-mock-adapter on ALL axios instances; seeds a demo session
├── pages/                # Dashboard, Customers, Subscriptions, Trials, Invoices, Email, LiveChat,
│                         #   Cases, DailyOps, Leads, PipelineDemo, …
├── components/metrics/   # all dashboard charts/cards
└── context/, hooks/, api/  # unchanged app plumbing — works as-is behind the mock
```

- **Auth bypass:** `seedDemoSession()` seeds `localStorage.auth_token`/`auth_user` (super-admin) so the
  app opens already signed in. The Login screen still works with ANY email/password.
- **Mutations persist for the session** (add lead, log activity, send email, resolve case) because the
  mock store is mutated in memory; a hard refresh resets it.
- **Branding:** "Divine API" → **Helix**, amber → **indigo** palette (CSS variables in `index.css` +
  `ThemeContext` default), inline SVG logo (`components/Logo.tsx`, `public/favicon.svg`). Astrology
  product names were genericized to neutral developer APIs (Forecast/Vision/Geocoding/Document
  AI/Enrichment/Sentiment/Translation/Stream).

---

## 3. Features added THIS session (all in `helix-analytics`, currently uncommitted)

| Feature | Files | What it does |
| --- | --- | --- |
| **Interactive gradient charts** | `components/metrics/MetricLineChart.tsx` | LineChart → **AreaChart** w/ gradient fill, animation, **theme-aware** axes/grid + branded hover tooltip. Used 6× on the dashboard. Fixed a real dark-mode bug. |
| **KPI sparklines** | `metrics/SummaryCard.tsx` + `pages/Dashboard.tsx` | inline gradient SVG sparkline on each KPI card + ▲▼ trend pills; `series` wired from existing hooks. |
| **Dashboard header** | `pages/Dashboard.tsx` | "Overview" title + subtitle + USD/INR pool badge. |
| **MRR Movement Bridge** | `metrics/MrrWaterfallChart.tsx` (new) + Dashboard | waterfall: New→Expansion→Contraction→Churn→Net, animated, theme-aware, legend. |
| **Trial Funnel polish** | `metrics/TrialFunnelChart.tsx` | gradient bars + theme-aware (was dark-broken). |
| **Dark-mode fixes** | `metrics/ProductMixChart.tsx`, `metrics/StatusBreakdownCard.tsx` | text/tooltip dark variants. |
| **CSV export** | `utils/exportCsv.ts` (new) + `pages/Customers.tsx`, `pages/Subscriptions.tsx` | reusable export util (proper quote-escaping, BOM) + "Export CSV" buttons. |
| **⌘K Command Palette** | `components/CommandPalette.tsx` (new) + `components/Layout.tsx` | global launcher: fuzzy search pages + actions + live customer search; Ctrl/⌘K + header button. |
| **Kanban boards (Signup + Trial)** | `pages/PipelineDemo.tsx` (`SignupBoard`, `TrialBoard`) | Table↔Board toggle on the Signup (by stage) and Trial (by status) pipelines; rich cards w/ lead score / activation, AI suggestion, channel, assignee, trial-day progress. |
| **Bulk row selection** | `pages/Subscriptions.tsx` | per-row + select-all checkboxes → "N selected" bar → Export-selected to CSV. |
| **Toast notifications** | `context/ToastContext.tsx` (new) + `App.tsx` + Customers/Subscriptions/Layout | global ToastProvider/Toaster; wired to CSV export + manual sync. |

Earlier in the session (also in Helix): the full rebrand, the mock-data layer, and the relocation
into `client-work` + HashRouter switch.

---

## 4. Build & verify (Helix)

```powershell
cd "D:\Divine Api\client-work\helix-analytics"
npx tsc --noEmit                         # strict typecheck (currently GREEN)
npx vite build --base=/client-work/helix/   # production build (currently GREEN)
```

> ⚠️ **Always build via PowerShell, NOT the Bash tool** — see gotcha §7.2. `npm run lint` does not run
> (eslint isn't installed in the project); `tsc --noEmit` is the gate.

---

## 5. Deploy (GitHub Pages)

`.github/workflows/deploy-pages.yml` runs on push to `main` (Linux runner):
1. `npm install` + `npx vite build --base=/client-work/helix/` in `helix-analytics` → `dist/`
2. `npm install` + `npm run build` in `aria-frontdesk` → `out/` (Next static export)
3. Assembles `_site/` = `index.html` (landing hub) + `helix/` + `aria/` + the two email-agent HTML demos
4. Publishes to Pages → served under `…github.io/client-work/…`

Live URLs once deployed: hub `/client-work/`, Helix `/client-work/helix/`, Aria `/client-work/aria/`.

> **The deploy is correct and unaffected by the Windows gotchas** (CI is Linux). But it only reflects
> what's **committed**. The §3 feature work is NOT committed yet — `git add -A && commit && push` from
> `client-work` to deploy it.

---

## 6. Run everything locally (the demo bundle)

Because Vite dev can't run from the spaced path (§7.1), the local preview is the **built** bundle
served statically from a no-space dir:

```bash
# (re)assemble after any Helix/Aria rebuild:
ROOT=/d/helix-demos; SRC="/d/Divine Api/client-work"
rm -rf "$ROOT" && mkdir -p "$ROOT/client-work"/{helix,aria,finance-email-agent-demo,sdr-email-agent-demo}
cp "$SRC/index.html" "$ROOT/client-work/index.html"
cp -r "$SRC/helix-analytics/dist/." "$ROOT/client-work/helix/"
cp -r "$SRC/aria-frontdesk/out/." "$ROOT/client-work/aria/"
cp "$SRC/finance-email-agent-demo/client-demo.html" "$ROOT/client-work/finance-email-agent-demo/"
cp "$SRC/sdr-email-agent-demo/sdr-client-demo.html" "$ROOT/client-work/sdr-email-agent-demo/"
```

```powershell
# serve it (detached so it survives shell resets):
Start-Process python -ArgumentList '-m','http.server','4173','--directory','D:\helix-demos' -WindowStyle Hidden
```

Open **http://localhost:4173/client-work/** → hub; Helix at `/client-work/helix/`, Aria at
`/client-work/aria/`. After editing Helix: rebuild (§4) then re-run the assemble step (or just
`cp -r dist/. /d/helix-demos/client-work/helix/`).

---

## 7. Critical gotchas (these cost real time — read before touching)

1. **Vite dev server dies on the spaced path.** Running `vite`/`npm run dev` from
   `D:\Divine Api\client-work\helix-analytics` fails with `Failed to load url /src/main.tsx` (the space
   in "Divine Api"). `vite build` is fine. For live HMR dev, copy Helix to a no-space path. The local
   demo uses the **built** bundle instead.
2. **Git Bash mangles `--base`.** Running `npx vite build --base=/client-work/helix/` through the **Bash
   tool** rewrites the arg to `/Program Files/Git/client-work/helix/` (MSYS path conversion) → the built
   `index.html` 404s its assets → blank page. **Build via PowerShell.** (CI/Linux is unaffected.)
3. **HashRouter, not BrowserRouter.** Helix uses `HashRouter` so GitHub Pages routing works without a
   basename or 404.html. Don't switch it back.
4. **Aria static export.** The deploy copy removed `app/api/agent/route.ts` and calls the agent engine
   client-side (`components/ChatWidget.tsx` imports `greeting`/`respond` from `lib/agent/engine`) so it
   runs fully offline. `next.config.js` has `output:'export'`, `basePath:'/client-work/aria'`,
   `trailingSlash:true`, `images.unoptimized`.
5. **Local python server gets orphaned** when the agent's shell resets — launch it **detached** via
   `Start-Process` (§6), not a foreground/background bash job.
6. **react-datepicker** logs `defaultProps` deprecation warnings in dev console — third-party, harmless,
   gone in prod. Not a Helix bug.

---

## 8. Current state

- **Helix**: tsc + vite build GREEN. All §3 features verified rendering in the local bundle and
  **committed + pushed in `ff25f1a`** — the Pages deploy was triggered and will publish them.
- **Aria** (deploy copy): builds to static export GREEN; chat works offline.
- **Portfolio**: built GREEN; updated from résumés (3 flagship projects incl. live links to the Helix &
  client-work demos, 2 academic projects, skills, AWS cert, GPA/dates, location). Also uncommitted
  unless the user pushed it.
- **Original `divine-analytics` and original `aria-frontdesk` are untouched.**

---

## 9. Done & remaining

**Done this session** (all in `ff25f1a`):
- ✅ Trial-pipeline Kanban board (`TrialBoard`, grouped by status)
- ✅ Bulk row selection + Export-selected on Subscriptions
- ✅ Committed + pushed `client-work` → Pages deploy running

**Nice-to-have, not done** (clean follow-ups if wanted):
- Extend the Kanban board / bulk selection to more tabs (Customers, Invoices, other pipelines)
- Richer per-tab insight cards
- Push the **portfolio** repo (its résumé updates are still uncommitted in `D:\Ck\Programming\github\portfolio`)

### Loop note
This session ran a self-paced `/loop` ("keep adding features, verify each batch") that drove §3. If a
wakeup is still scheduled it may fire and continue. Say **"stop"** to end it.

---

## 10. Quick demo script (for the client)

Overview dashboard (toggle USD↔INR, gradient charts, sparklines, MRR waterfall) → press **⌘K** (jump
anywhere) → **Pipeline Demo → Signup → Board** (Kanban) → **Customers → Export CSV** (toast) →
**Email / Live Chat / Cases** for breadth. Everything is mock data and safe to click live.
