# Demo Guide

Everything needed to present VitalView Enterprise in an interview or
portfolio review. All data is synthetic; all passwords are `demo123`.

## Demo identities

| Persona | Username | Portal | What they prove |
|---|---|---|---|
| Arjun Mehta (COO) | `arjun.mehta` | Employee | Full operating model, admin controls, audit trail |
| Priya Iyer (VP Service) | `priya.iyer` | Employee | Leadership visibility without manage rights |
| Rahul Khanna (Ops manager) | `rahul.khanna` | Employee | Day-to-day dispatch, inventory, orders |
| Sneha Rao (Finance) | `sneha.rao` | Employee | Invoices, AR aging, payment posting |
| Vikram Das (Engineer) | `vikram.das` | Employee | Ticket ownership rules ("take ticket") |
| Dr. Neha Kapoor | `hospital.portal` | Hospital client | Row-scoped to one hospital's machines |
| Sameer Bhat | `reliable.partner` | OEM vendor | Brand-scoped fleet & orders |
| Ishita Rao | `platform.owner` | Super admin | SaaS control plane |

## 60–90 second demo script

> "This is VitalView — an operating platform for a company that sells and
> services lab equipment to hospitals."

1. **Login (10s)** — point at the four portal quick-logins. "Same codebase,
   four permission-scoped portals." Sign in as **Arjun**.
2. **Command center (20s)** — fleet uptime across 1,453 machines, SLA %,
   ₹ outstanding, and the AI insight cards: "each insight has a finding,
   confidence, business impact, and a recommended action — not just a chart."
3. **Service workflow (20s)** — open Breakdown service. Assign an open ticket.
   "Every workflow is a server-side state machine — an engineer can't close
   someone else's ticket; the API returns 409, the UI just mirrors it."
4. **Row scope (20s)** — sign out, sign in as the **hospital client**.
   "Same endpoints, but the API only serves their 21 machines. Watch the
   sidebar shrink to their permissions."
5. **Proof (15s)** — open Audit & activity as Arjun: "every write lands in an
   immutable audit log — including everything I just did."

## Recruiter walkthrough (5 minutes, deeper)

1. `README.md` — architecture diagram and the business problem.
2. `docs/workflows.md` — state machines + the table mapping each business
   rule to the exact test that locks it in.
3. `tests/test_api.py` — 19 tests: lockout, ownership matrix, portal scope.
4. `db/postgresql/` — production DDL (80-table OLTP + 20-table star schema)
   vs. the portable SQLite projection actually running.
5. `CHANGELOG.md` + `SECURITY.md` — release discipline and honest limitations.
6. Live app — the 90-second script above.

## Talking points if asked "is this real?"

- "The data is synthetic and deterministic — `etl/` rebuilds the exact same
  60 hospitals and 3,600 tickets every time, which is why CI can assert on it."
- "SQLite is a deliberate portability choice; the PostgreSQL design with
  row-level security is checked in and documented as the production path."
- "Every rule I claim is enforced has a regression test with its name in
  `docs/workflows.md`."
