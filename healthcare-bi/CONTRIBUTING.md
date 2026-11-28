# Contributing

## Development setup

```bash
pip install -r requirements.txt
python etl/generate_raw.py && python etl/run_etl.py && python etl/seed_ops.py
python -m uvicorn api.main:app --port 8000 --reload
cd web && npm ci && npm run dev
```

The seed is deterministic — rebuilding produces identical data, so tests and
demo snapshots are reproducible.

## Before you open a PR

1. `python -m pytest -q` — all API, authorization and workflow tests must pass.
2. `cd web && npm run build` — the production bundle must compile clean.
3. If you changed any API response shape, rebake the static demo:
   `python api/export_demo.py` (commit the changed `web/public/demo/*.json`).
4. Update `CHANGELOG.md` under an *Unreleased* heading.

## Conventions

- **API**: every write endpoint takes a typed Pydantic request model, checks
  permissions via `require_permissions(...)`, enforces workflow state
  transitions, and records an `audit_events` row inside the same transaction.
- **Frontend**: data access goes through `web/src/api.js` (`apiGet`/`apiSend`)
  so the static-demo fallback keeps working; gate UI affordances with
  `hasPermission(user, 'module.action')` — the API is the real boundary.
- **Data**: all seed data must be synthetic and generated deterministically
  from `etl/`; never commit real names, phone numbers or financials.
- Commits follow Conventional Commits (`feat:`, `fix:`, `docs:`, `test:`).

## Issue labels

| Label | Meaning |
|---|---|
| `bug` | Defect in existing behavior |
| `enhancement` | New capability tied to a documented business problem |
| `security` | Vulnerability report or hardening work |
| `docs` | Documentation only |
| `good first issue` | Scoped, low-context starter task |
| `roadmap` | Tracked in the README roadmap; PRs welcome after discussion |
| `wontfix` | Deliberately out of scope for the prototype (see SECURITY.md) |

Feature requests without a stated business problem are labeled
`needs-business-case` and closed after 14 days of inactivity.
