# Helix Analytics

**Revenue & Customer Intelligence dashboard** — a unified workspace for subscription
analytics, multi-pipeline CRM, trials, invoicing, email and live-chat operations.

This build is a **self-contained, demo-ready front end**. It runs entirely on an in-memory
mock dataset — **no database, no Stripe, no backend required** — so it launches anywhere in
seconds and is safe to drive live in front of a client.

---

## Quick start

```bash
npm install
npm run dev
```

Open **http://localhost:5173**. The app opens already signed in as a demo admin.

> **Demo mode:** every API call is intercepted by an in-memory mock store, so all pages are
> populated with coherent sample data. You can also sign out and back in with **any** email and
> password — the login screen is fully functional.

Other scripts:

```bash
npm run build     # type-check + production build (outputs dist/)
npm run preview   # serve the production build
npm run lint      # eslint
```

---

## Suggested demo flow (≈5 minutes)

1. **Overview (Dashboard)** — MRR/volume/payments KPIs, revenue retention, trial funnel,
   customer movement. Toggle **USD ↔ INR** (top right) — every metric re-pools instantly.
2. **Pipeline Demo** — the multi-pipeline CRM concept. Switch **Founder ↔ Sales** personas and
   walk the four pipelines (Sales Inquiry, Signup, Trial, Win-back). Open a Signup or Trial to
   see the detail view, AI next-step suggestion, quality scoring and activity timeline.
3. **Customers** — unified contacts with engagement scores, products, triggers and column
   controls. Open one to see the 360° profile; click **Add Lead** — it persists for the session.
4. **Revenue → Subscriptions / Trials / Products / Invoices** — paginated, filterable, with case
   enrichment (assigned rep, follow-up dates, key dates).
5. **Operations → Daily Ops / Cases / Email / Live Chat** — the support + retention surface.
   Log an activity or resolve a case and watch the UI update live.

Everything you change (leads, activities, emails, case resolutions) sticks for the session and
resets on a hard refresh.

---

## Tech stack

- **React 18 + Vite + TypeScript**, TailwindCSS, Recharts
- **Theming** via CSS variables (default palette: Helix indigo) with light/dark mode
- **Demo data layer**: `axios-mock-adapter` over the app's axios instances

## How demo mode works

All network calls are intercepted before they leave the browser:

```
src/mocks/
├── catalog.ts    # Helix product catalog, people pool, seeded PRNG + date helpers
├── store.ts      # one coherent in-memory dataset (contacts → subs → invoices →
│                 #   trials → cases → activities → emails → chats), with mutators
├── handlers.ts   # every REST endpoint → response in the app's { success, data, … } envelope
└── index.ts      # installs the mock adapter on all axios instances + seeds a demo session
```

`src/main.tsx` calls `installHelixMocks()` and `seedDemoSession()` on boot. The rest of the app
(pages, hooks, API clients, components) is unchanged and unaware it is talking to a mock.

### Going live later

To point the app at a real backend instead of the mock layer, remove the two `installHelixMocks()`
/ `seedDemoSession()` calls in `src/main.tsx`, set `VITE_API_URL` to the API origin, and the
existing `src/api/*` clients will hit the real endpoints.
