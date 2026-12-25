# Changelog

All notable changes to Medtrova Enterprise. Format follows
[Keep a Changelog](https://keepachangelog.com); versions follow SemVer.

## [Unreleased]

- New clinical workspace: a doctor issues prescriptions and reception prints them on
  hospital letterhead. Patient data stays limited to those two roles.
- Optional AI prescription drafts for the doctor to review, written by Google Gemini.
  No patient name or phone is sent.
- The hosted demo now has a real backend on PostgreSQL, so changes save. Each visitor
  sees only their own prescriptions, and the data resets every night.
- The product is now called Medtrova. Another medical product already used the earlier name.
  The token secret variable is now `MEDTROVA_TOKEN_SECRET`.
- Replaced real hospital brand names in the sample data with made-up ones. The hospital
  demo login is now `hospital.portal`.

## [1.0.0] — 2026-07-02 · First public release

The first release published to GitHub. Everything below the pre-release line
was developed and reviewed in private iterations; v1.0.0 is their sum:

- **Four permission-scoped portals** — employee, hospital client, OEM vendor,
  SaaS super admin — over one warehouse, with granular RBAC
  (permission codes + per-user overrides) and row-level scope on reads
  **and writes**.
- **Server-enforced business workflows** — order and ticket lifecycles are
  state machines; engineer ownership rules; client-portal boundaries;
  finance guards (immutable paid invoices, no payments on cancelled orders);
  non-negative bounded inventory.
- **Security** — PBKDF2 credentials, signed expiring bearer tokens, login
  lockout, permissioned endpoints, parameterized SQL, immutable audit trail,
  no stack traces to clients, env-driven secrets and CORS.
- **Data engineering** — deterministic synthetic seed (60 hospitals,
  1,453 machines, 125 users, 3,600 tickets), Python ETL that cleans
  four date formats, imputes with department medians, and anonymizes
  identifiers before the BI layer; PostgreSQL OLTP (80 tables) + analytics
  star schema (20 tables) DDL alongside the portable SQLite runtime.
- **Enterprise shell** — command palette (Ctrl+K), permission-aware global
  search, notifications, light/dark themes, CSV exports, saved preferences,
  responsive layout.
- **Operations** — `/healthz`, structured request logging, `X-API-Version`,
  Docker Compose with healthchecks, CI (pytest + schema validation + web
  build), GitHub Pages static demo with client-side demo logins.
- **19 regression tests** covering authentication, lockout, RBAC, portal
  scope, every state machine, and the audit trail.

---

## Pre-release history

### [0.5.0] — 2026-07-02 · Release-candidate review
- Engineer ownership matrix: technicians take tickets themselves, resolve
  only their own work, never close; dispatch retains control.
- Hospital-portal users raise tickets but cannot action them.
- Payments refused against cancelled orders.
- Deactivation confirmation dialog, `aria-label`s on icon controls.
- Tests 16 → 19.

### [0.4.0] — 2026-07-02 · Production-readiness hardening
- Login throttling (lockout after repeated failures), super-admin protection,
  global exception handler, env-driven CORS.
- Typed Pydantic request contracts on every write (422s, not 500s).
- Order + ticket state machines; active-technician assignment validation;
  duplicate-ticket and decommissioned-asset guards; bounded stock deltas.
- `/healthz`, `X-API-Version`, request logging, pagination with totals.
- Readable audit trail (`GET /api/ops/audit-events`) rendered in-app.
- CSV exports, live insight badge, remembered workspace, empty states.
- CHANGELOG, CONTRIBUTING, SECURITY, `.env.example`. Tests 7 → 16.

### [0.3.0] — 2026-07-02 · Enterprise platform
- Four portals with granular RBAC and row-level scope.
- Enterprise shell: grouped sidebar, command palette, global search,
  notifications, workspace scopes, themes.
- PostgreSQL OLTP + star-schema DDL, BRD/SRS/ERD/architecture docs,
  Docker Compose, CI pipeline, enterprise-scale deterministic seed.

### [0.2.0] — 2026-07-02 · Business management platform
- Employee login with role scoping; clients, fleet, orders & billing,
  SLA-clocked service tickets, spare-parts inventory, team admin.

### [0.1.0] — 2026-07-02 · Clinical BI foundation
- Python ETL over messy multi-system extracts into an anonymized SQLite
  star schema; five role-scoped clinical KPI dashboards; static GitHub
  Pages demo mode.
