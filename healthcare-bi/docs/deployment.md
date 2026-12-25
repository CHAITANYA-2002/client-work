# Deployment Guide

## Local portfolio demo

Prerequisites: Python 3.11+, Node 20+.

```bash
python -m venv .venv
# Windows: .venv\Scripts\activate
# macOS/Linux: source .venv/bin/activate
pip install -r requirements.txt

python etl/generate_raw.py
python etl/run_etl.py
python etl/seed_ops.py

python -m uvicorn api.main:app --host 0.0.0.0 --port 8000
# separate terminal
cd web && npm ci && npm run dev
```

Open `http://localhost:5173`; API documentation is `http://localhost:8000/docs`.

## Docker demo

```bash
docker compose up --build
```

The API container initializes a fresh synthetic SQLite demo volume when absent. The PostgreSQL container loads the production OLTP and analytics DDL for architecture inspection and backend migration work. The current portfolio API intentionally uses SQLite; this avoids pretending the demo adapter is already a production persistence implementation.

## PostgreSQL production initialization

```bash
psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f db/postgresql/001_oltp_schema.sql
psql "$WAREHOUSE_URL" -v ON_ERROR_STOP=1 -f db/postgresql/002_analytics_star_schema.sql
```

Use a migration tool such as Alembic in a production service. DDL must be forward-only, reviewed, backed up and tested against a production-sized copy. The API database principal must not bypass RLS. Workers and warehouse loaders use separate least-privilege principals.

## Required production configuration

| Variable | Purpose |
|---|---|
| `DATABASE_URL` | PostgreSQL OLTP connection through a pooler |
| `WAREHOUSE_URL` | reporting warehouse connection |
| `OIDC_ISSUER`, `OIDC_AUDIENCE`, `OIDC_CLIENT_ID` | enterprise identity federation |
| `YANTRABOOK_TOKEN_SECRET` | local adapter only; secret manager value |
| `REDIS_URL` | cache, rate limits and background-job coordination |
| `OBJECT_STORAGE_*` | documents, photos and signed acceptance evidence |
| `EMAIL_*`, `SMS_*`, `WHATSAPP_*` | notification providers |
| `OTEL_EXPORTER_OTLP_ENDPOINT` | traces, logs and metrics |

## CI/CD gates

1. Lint and build React.
2. Build a fresh database and run API authorization/workflow tests.
3. Validate PostgreSQL migrations on an ephemeral database.
4. Scan dependencies, secrets, container and generated SBOM.
5. Deploy immutable image to staging; run smoke and critical-path browser tests.
6. Require approval for production; migrate before rolling API replicas.
7. Verify health, error budget, queue lag and business event flow; retain rollback image.

## Backup and recovery

- Point-in-time recovery with at least 35 days of WAL; daily encrypted snapshots.
- Cross-region object-storage versioning and lifecycle policy.
- Warehouse can be rebuilt from OLTP/CDC; it does not replace OLTP backup.
- Quarterly restore drill records achieved RPO/RTO and corrective actions.

## GitHub Pages portfolio deployment

Run `python api/export_demo.py` after changing seeded API responses. The workflow in `.github/workflows/deploy.yml` builds with `VITE_DEMO=1`, so logins and scoped reads work from committed snapshots while mutations clearly identify the static-demo boundary.

