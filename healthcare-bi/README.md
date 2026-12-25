<div align="center">

# 🩺 Medtrova Enterprise

**The operating system for companies that sell, install and service laboratory
& diagnostic equipment for hospitals.**

*Lead → quote → order → installation → warranty → AMC → preventive maintenance
→ breakdown → engineer → parts → invoice → payment → insight — one platform.*

[![CI](https://github.com/CHAITANYA-2002/client-work/actions/workflows/healthcare-ci.yml/badge.svg)](https://github.com/CHAITANYA-2002/client-work/actions/workflows/healthcare-ci.yml)
![Python](https://img.shields.io/badge/Python-3.11-3776AB?logo=python&logoColor=white)
![FastAPI](https://img.shields.io/badge/FastAPI-0.110+-009688?logo=fastapi&logoColor=white)
![React](https://img.shields.io/badge/React-18-61DAFB?logo=react&logoColor=black)
![License](https://img.shields.io/badge/License-MIT-blue)
![Tests](https://img.shields.io/badge/tests-39%20passing-brightgreen)
![Version](https://img.shields.io/badge/release-v1.0.0-orange)

**All data is synthetic.** Every name, phone number, financial record and
service history in this repository is generated deterministically by code.

**[Open the static client demo →](https://chaitanya-2002.github.io/client-work/healthcare/)**

</div>

---

## The business problem

Equipment suppliers to hospitals run their business across silos: sales
pipelines in spreadsheets, installed machines in a register, service tickets
on WhatsApp, AMC renewal dates in someone's memory, and invoices in an
accounting tool that never hears about any of it. The result: missed
renewals, SLA breaches nobody saw coming, spare parts that run out during a
critical repair, and leadership decisions made on reconciled-last-month data.

## The solution

Medtrova connects the complete equipment lifecycle in **four
permission-scoped portals over one warehouse**:

| Portal | Who | What they see |
|---|---|---|
| **Employee** | The supplier's staff | The full operating model, scoped by granular RBAC per role |
| **Hospital client** | Lab directors at client sites | *Only their* machines, tickets, contracts and invoices (row-level scope) |
| **OEM vendor** | Manufacturing partners | *Only their branded* fleet and order flow |
| **Super admin** | Platform operator | SaaS tenant control plane |

It also has a small **clinical workspace**: a doctor issues prescriptions, and
reception prints them on hospital letterhead. Only those two roles can open
patient prescriptions; admins and leadership cannot.

## Key features

- 🔐 **Authentication & RBAC** — PBKDF2 credentials, signed expiring bearer
  tokens, login lockout, ~35 granular permission codes with per-user
  overrides. Route visibility is a convenience; **the API is the boundary**.
- ⚙️ **Server-enforced workflows** — orders and service tickets are state
  machines (illegal transitions → 409 with the allowed moves). Engineers
  take tickets themselves, resolve only their own work and can never close;
  hospital users raise tickets but never action them.
- 💰 **Finance integrity** — paid invoices are immutable, cancelled orders
  refuse payment, AR aging derives from due dates (never stored), every
  payment writes a ledger row.
- 📦 **Inventory discipline** — bounded typed adjustments, non-negative
  stock, reorder alerts, every movement recorded as an inventory transaction.
- 📊 **Decision-grade analytics** — every dashboard answers a question
  (which machines fail next, which contracts churn, which accounts owe most);
  AI insight cards carry a finding, confidence, business impact **and a
  recommended next action**.
- 🧾 **Immutable audit trail** — every write endpoint records actor, action,
  resource and detail; readable in-app behind `audit.view`.
- 🧰 **Enterprise shell** — command palette (Ctrl+K), permission-aware global
  search, notifications, light/dark themes, CSV exports of exactly the
  filtered rows on screen, remembered preferences, responsive layout.
- 🔬 **Data engineering** — Python ETL that parses four inconsistent date
  formats, imputes missing values with department medians, quarantines
  anomalies to a review queue, and anonymizes identifiers with salted
  surrogate keys before anything reaches the BI layer.

## Architecture

```mermaid
flowchart LR
    subgraph Clients
        E[Employee portal]
        H[Hospital portal]
        V[OEM portal]
        S[Super admin]
    end
    subgraph API["FastAPI"]
        A[Auth<br/>PBKDF2 + signed tokens] --> P[Permission & scope policy]
        P --> W[Workflow state machines]
        W --> AU[(Audit trail)]
    end
    subgraph Data
        DB[(SQLite demo projection)]
        PG[(PostgreSQL OLTP — 80 tables<br/>+ analytics star schema — 20 tables)]
        ETL[Deterministic ETL & seed]
    end
    E & H & V & S -->|bearer token| A
    W --> DB
    ETL --> DB
    DB -. documented production path .-> PG
    DB --> X[Static JSON snapshots] --> GH[GitHub Pages demo]
```

The checked-in demo runs on **SQLite as a portable projection** with static
JSON snapshots for GitHub Pages. The **PostgreSQL design** (80-table OLTP
with tenant row-level security + 20-table analytics star schema) is checked
in under [`db/postgresql/`](db/postgresql/) and validated by CI — the
boundary is deliberate and documented, not hidden.

## Tech stack

**Backend** Python 3.11 · FastAPI · Pydantic v2 · SQLite (demo) / PostgreSQL (design)
**Frontend** React 18 · Vite · Recharts · hand-rolled design system (no UI framework)
**Data** pandas ETL · deterministic synthetic seed · star-schema warehouse
**Ops** Docker Compose (with healthchecks) · GitHub Actions CI · GitHub Pages demo

## Repository map

```text
api/              FastAPI: auth, RBAC, portal scoping, workflow endpoints, audit
db/schema_ops.sql Portable SQLite demo schema (business layer)
db/schema.sql     Clinical BI star schema + KPI views
db/postgresql/    Production OLTP + analytics warehouse DDL (CI-validated)
etl/              Synthetic raw extracts, ETL pipeline, enterprise seed
web/              React portals: shell, 7 management modules, BI, workspaces
tests/            39 API / authorization / workflow regression tests
docs/             BRD, SRS, architecture, ERD, sequences, workflows, API,
                  database dictionary, deployment, demo guide
```

## Quickstart

**Prereqs:** Python 3.11+, Node 18+.

```bash
git clone https://github.com/CHAITANYA-2002/client-work.git
cd client-work/healthcare-bi

# one-command bootstrap (deps + deterministic database + both servers)
./scripts/bootstrap.sh          # Windows: .\scripts\bootstrap.ps1
```

<details>
<summary>…or step by step</summary>

```bash
pip install -r requirements.txt
python etl/generate_raw.py      # synthetic raw hospital extracts
python etl/run_etl.py           # ETL -> data/medtrova.db
python etl/seed_ops.py          # business layer: 60 hospitals, 1,453 machines…
python -m uvicorn api.main:app --port 8000

# second terminal
cd web && npm ci && npm run dev # -> http://localhost:5173
```
</details>

**Docker:** `docker compose up --build` (API healthcheck included; PostgreSQL
container initializes the production DDL).

**Configuration:** copy [`.env.example`](.env.example) — token secret, TTL,
lockout policy, CORS origins, log level. Sensible defaults for local dev.

**Optional AI drafts:** set `GEMINI_API_KEY` to let a doctor ask for a draft
prescription. Only age, sex, symptoms, diagnosis and allergies are sent, never the
patient's name or phone. A draft is never issued by itself: the doctor reviews and
edits every field. Without a key, everything else still works.

## Hosted demo

The same app runs at [medtrova-demo.vercel.app](https://medtrova-demo.vercel.app)
with business data in PostgreSQL. The GitHub Pages demo uses that API too, and
falls back to saved snapshots if it cannot be reached.

- `api/database.py` runs the same SQL on SQLite (local) or PostgreSQL (hosted).
- With `MEDTROVA_PUBLIC_DEMO=1`, each browser sees only the prescriptions it
  created, and prescriptions and AI drafts are capped per visitor and per day.
- A nightly job rebuilds the data and moves the sample dates forward.
- To deploy: build `data/medtrova.db` with the ETL, then run
  `npx vercel deploy --prod` in this folder.

Use made-up patients only. This is a demo, not a medical records system.

## Demo credentials

Password for every identity: **`demo123`**

| Portal | Username | Experience |
|---|---|---|
| Employee (admin) | `arjun.mehta` | Complete operating model |
| Employee (leadership) | `priya.iyer` | View-everything, manage-nothing |
| Employee (operations) | `rahul.khanna` | Dispatch, inventory, orders |
| Employee (finance) | `sneha.rao` | Invoices, AR, payment posting |
| Employee (engineer) | `vikram.das` | Ticket ownership rules in action |
| Doctor | `dr.ananya.sharma` | Issues prescriptions, sees only their own |
| Reception | `reception.riya` | Print queue on hospital letterhead |
| Hospital client | `hospital.portal` | One hospital's row-scoped world |
| OEM partner | `reliable.partner` | Brand-scoped fleet and orders |
| Super admin | `platform.owner` | SaaS control plane |

▶ **[Demo guide & 90-second presentation script](docs/DEMO.md)**

## Screenshots

> 📸 Capture pack pending — see [docs/screenshots/README.md](docs/screenshots/README.md)
> for the recommended twelve shots (login, command center in both themes,
> service queue, client & vendor portals, audit trail, AR aging, insights).

## Documentation

| Product | Engineering | Data | Operations |
|---|---|---|---|
| [Business requirements](docs/BRD.md) | [System architecture](docs/architecture.md) | [ER design](docs/ERD.md) | [Deployment guide](docs/deployment.md) |
| [Software requirements](docs/SRS.md) | [Sequence diagrams](docs/sequences.md) | [Database dictionary](docs/database-dictionary.md) | [Security policy](SECURITY.md) |
| [Demo guide](docs/DEMO.md) | [Workflow state machines](docs/workflows.md) | [Data flow](docs/data-flow.md) | [Changelog](CHANGELOG.md) |
| | [API documentation](docs/api.md) | | [Contributing](CONTRIBUTING.md) |

Interactive Swagger/OpenAPI is served at `http://localhost:8000/docs` when
the API is running.

## Testing & CI

```bash
python -m pytest -q        # 39 tests
```

Coverage focuses on what breaks businesses: authentication and lockout,
permission failures per portal, row-scope on reads **and writes**, every
state-machine rejection, the engineer-ownership matrix, finance guards, and
the audit trail. [CI](../.github/workflows/healthcare-ci.yml) rebuilds the deterministic
database from scratch, runs the suite, validates the PostgreSQL schema
inventory (80 + 20 tables), and builds the production bundle on every push.
The repository's [Pages workflow](../.github/workflows/deploy-pages.yml) deploys
the static demo with the rest of the client-work portfolio.

## Roadmap

- Approval chains (discount approvals, PO sign-off) on the existing audit spine
- File attachments on tickets and installations (S3-compatible, permission-gated)
- OIDC/SSO adapter replacing the built-in credential store
- PostgreSQL runtime cutover using the checked-in DDL + RLS policies
- Scheduled report delivery through the notification outbox

## Known limitations (honest by design)

- **SQLite runtime** — deliberate for a zero-dependency portfolio demo; the
  production data design is PostgreSQL and is checked in, not hand-waved.
- **In-process lockout & rate limiting** — correct for one API instance;
  production needs Redis or IdP policy.
- **No refresh-token rotation / MFA** — the auth module is the documented
  OIDC swap point.
- **AMC/contract mutations out of scope** — contracts are seeded, read-only.
- Full list with rationale: [SECURITY.md](SECURITY.md).

## Contributing & license

Contributions welcome — read [CONTRIBUTING.md](CONTRIBUTING.md) (conventions,
PR checklist) and the [Code of Conduct](CODE_OF_CONDUCT.md).
Released under the [MIT License](LICENSE).

## Acknowledgements

Built as a portfolio demonstration of enterprise product engineering:
requirements → data design → secured workflows → tested release. The
fictional firm "Reliable Diagnostics India" and OEM "Reliable MedTech" are
inventions; any resemblance to real companies is coincidental.
