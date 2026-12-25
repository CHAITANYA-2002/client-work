"""
Medtrova REST API (FastAPI + SQLite star schema).

Role-based data scoping happens HERE, not in the UI: every request
carries a role (operations / finance / leadership) and each role is
mapped to the KPI modules it may read. Asking for a module outside
your role returns 403 — the frontend hiding a card is cosmetic, the
API refusing to serve it is the actual access layer.

Run:  uvicorn api.main:app --reload --port 8000
"""

import hmac
import logging
import os
import time
from pathlib import Path

from fastapi import FastAPI, HTTPException, Query, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from api.local_env import load_local_env

load_local_env(Path(__file__).resolve().parent.parent / ".env")

from api.database import connect, connect_warehouse, database_url  # noqa: E402  (reads the env above)

API_VERSION = "1.0.0"

logging.basicConfig(level=os.getenv("MEDTROVA_LOG_LEVEL", "INFO"),
                    format="%(asctime)s %(levelname)s %(name)s %(message)s")
log = logging.getLogger("medtrova.api")

app = FastAPI(title="Medtrova API", version=API_VERSION)
app.add_middleware(
    CORSMiddleware,
    allow_origins=os.getenv(
        "MEDTROVA_CORS_ORIGINS",
        "http://localhost:5173,http://127.0.0.1:5173").split(","),
    allow_methods=["GET", "POST", "PATCH"],
    allow_headers=["*"],
)


@app.middleware("http")
async def request_log(request: Request, call_next):
    started = time.perf_counter()
    response = await call_next(request)
    elapsed_ms = (time.perf_counter() - started) * 1000
    response.headers["X-API-Version"] = API_VERSION
    log.info("%s %s -> %s (%.1fms)", request.method,
             request.url.path, response.status_code, elapsed_ms)
    return response


@app.exception_handler(Exception)
async def unhandled_error(request: Request, exc: Exception):
    """Never leak stack traces to clients; log server-side, return an envelope."""
    log.exception("unhandled error on %s %s", request.method, request.url.path)
    return JSONResponse(status_code=500,
                        content={"detail": "internal error — reference logged server-side"})


@app.get("/healthz")
def healthz():
    """Liveness + readiness: process is up AND the warehouse is reachable."""
    try:
        conn = connect()
        conn.execute("SELECT 1 FROM users LIMIT 1")
        conn.close()
        db_status = "ok"
    except Exception as exc:  # noqa: BLE001 - any failure means "not ready"
        log.exception("health check failed")
        raise HTTPException(503, "database unavailable") from exc
    return {"status": "ok", "version": API_VERSION, "database": db_status}


from api.ops import router as ops_router  # noqa: E402  (needs app + CORS first)

app.include_router(ops_router)


@app.get("/api/cron/reset-demo", include_in_schema=False)
def reset_demo(request: Request):
    """Nightly reset of the hosted demo. Only the scheduler knows the secret."""
    secret = os.getenv("CRON_SECRET", "")
    given = request.headers.get("authorization", "")
    if not secret or not hmac.compare_digest(given.encode(), f"Bearer {secret}".encode()):
        raise HTTPException(401, "not allowed")
    if not database_url():
        raise HTTPException(409, "there is no hosted database to reset")
    from api.database import _get_pool
    from api.demo_data import reset

    reset(_get_pool())
    return {"ok": True}


# ------------------------------------------------------------------
# Role -> module scoping (the "same data model, different access
# layers" piece). Leadership sees everything; ops and finance see
# their slice.
# ------------------------------------------------------------------
ROLE_MODULES = {
    "operations": {"bed_occupancy", "avg_discharge_time", "staff_utilization",
                   "review_queue"},
    "finance":    {"billing_cycle", "cost_per_patient", "payer_mix"},
    "leadership": {"bed_occupancy", "avg_discharge_time", "billing_cycle",
                   "staff_utilization", "cost_per_patient", "payer_mix",
                   "review_queue"},
}

KPI_META = {
    "bed_occupancy":      {"label": "Bed Occupancy",       "unit": "%",    "good": "≈85%"},
    "avg_discharge_time": {"label": "Avg Discharge Time",  "unit": "days", "good": "lower"},
    "billing_cycle":      {"label": "Billing Cycle",       "unit": "days", "good": "lower"},
    "staff_utilization":  {"label": "Staff Utilization",   "unit": "%",    "good": "85-95%"},
    "cost_per_patient":   {"label": "Cost per Patient",    "unit": "$",    "good": "lower"},
}


def db():
    return connect_warehouse()


def require_role(role: str) -> set:
    if role not in ROLE_MODULES:
        raise HTTPException(400, f"unknown role {role!r}; one of {sorted(ROLE_MODULES)}")
    return ROLE_MODULES[role]


def require_module(role: str, module: str):
    if module not in require_role(role):
        raise HTTPException(403, f"role {role!r} is not scoped to module {module!r}")


def anchor_keys(conn):
    """Latest 30 days of data vs the 30 days before that."""
    latest = conn.execute(
        "SELECT MAX(admit_date_key) AS k FROM fact_admissions").fetchone()["k"]
    row = conn.execute(
        "SELECT full_date FROM dim_date WHERE date_key = ?", (latest,)).fetchone()
    cur = conn.execute("""
        SELECT MIN(date_key) AS lo FROM (
            SELECT date_key FROM dim_date WHERE date_key <= ?
            ORDER BY date_key DESC LIMIT 30)""", (latest,)).fetchone()["lo"]
    prev = conn.execute("""
        SELECT MIN(date_key) AS lo FROM (
            SELECT date_key FROM dim_date WHERE date_key < ?
            ORDER BY date_key DESC LIMIT 30)""", (cur,)).fetchone()["lo"]
    return {"latest": latest, "cur_lo": cur, "prev_lo": prev, "as_of": row["full_date"]}


# ------------------------------------------------------------------
# KPI computations: each returns (current, previous) for delta arrows.
# ------------------------------------------------------------------

def kpi_bed_occupancy(conn, a):
    q = """SELECT ROUND(AVG(occupancy_pct),1) AS v FROM v_bed_occupancy
           WHERE date_key BETWEEN ? AND ?"""
    return (conn.execute(q, (a["cur_lo"], a["latest"])).fetchone()["v"],
            conn.execute(q, (a["prev_lo"], a["cur_lo"] - 1)).fetchone()["v"])


def kpi_avg_discharge_time(conn, a):
    q = """SELECT ROUND(AVG(los_days),2) AS v FROM fact_admissions
           WHERE discharge_date_key BETWEEN ? AND ?"""
    return (conn.execute(q, (a["cur_lo"], a["latest"])).fetchone()["v"],
            conn.execute(q, (a["prev_lo"], a["cur_lo"] - 1)).fetchone()["v"])


def kpi_billing_cycle(conn, a):
    # anchored on PAID date: anchoring on billed date would only count
    # invoices settled quickly (survivorship bias) and understate the cycle
    q = """SELECT ROUND(AVG(cycle_days),1) AS v FROM fact_billing
           WHERE paid_date_key BETWEEN ? AND ?"""
    return (conn.execute(q, (a["cur_lo"], a["latest"])).fetchone()["v"],
            conn.execute(q, (a["prev_lo"], a["cur_lo"] - 1)).fetchone()["v"])


def kpi_staff_utilization(conn, a):
    q = """SELECT ROUND(100.0*SUM(worked_hours)/NULLIF(SUM(scheduled_hours),0),1) AS v
           FROM fact_shifts WHERE date_key BETWEEN ? AND ?"""
    return (conn.execute(q, (a["cur_lo"], a["latest"])).fetchone()["v"],
            conn.execute(q, (a["prev_lo"], a["cur_lo"] - 1)).fetchone()["v"])


def kpi_cost_per_patient(conn, a):
    q = """SELECT ROUND(SUM(total_cost)/NULLIF(COUNT(DISTINCT patient_key),0),0) AS v
           FROM fact_admissions WHERE admit_date_key BETWEEN ? AND ?"""
    return (conn.execute(q, (a["cur_lo"], a["latest"])).fetchone()["v"],
            conn.execute(q, (a["prev_lo"], a["cur_lo"] - 1)).fetchone()["v"])


KPI_FN = {
    "bed_occupancy": kpi_bed_occupancy,
    "avg_discharge_time": kpi_avg_discharge_time,
    "billing_cycle": kpi_billing_cycle,
    "staff_utilization": kpi_staff_utilization,
    "cost_per_patient": kpi_cost_per_patient,
}


@app.get("/api/roles")
def roles():
    return {r: sorted(m) for r, m in ROLE_MODULES.items()}


@app.get("/api/kpis")
def kpis(role: str = Query(...)):
    modules = require_role(role)
    conn = db()
    a = anchor_keys(conn)
    out = []
    for key, fn in KPI_FN.items():
        if key not in modules:
            continue
        cur, prev = fn(conn, a)
        delta = None
        if cur is not None and prev not in (None, 0):
            delta = round(100.0 * (cur - prev) / prev, 1)
        out.append({"key": key, **KPI_META[key], "value": cur,
                    "previous": prev, "delta_pct": delta})
    conn.close()
    return {"role": role, "as_of": a["as_of"], "window_days": 30, "kpis": out}


@app.get("/api/trends/monthly")
def monthly_trends(role: str = Query(...)):
    """Monthly series for every KPI the role can see."""
    modules = require_role(role)
    conn = db()
    series = {}
    if "bed_occupancy" in modules:
        series["bed_occupancy"] = [dict(r) for r in conn.execute("""
            SELECT date_key/100 AS ym, ROUND(AVG(occupancy_pct),1) AS value
            FROM v_bed_occupancy WHERE date_key <= 20260630
            GROUP BY ym ORDER BY ym""")]
    if "avg_discharge_time" in modules:
        series["avg_discharge_time"] = [dict(r) for r in conn.execute("""
            SELECT discharge_date_key/100 AS ym, ROUND(AVG(los_days),2) AS value
            FROM fact_admissions WHERE discharge_date_key IS NOT NULL
            GROUP BY ym ORDER BY ym""")]
    if "billing_cycle" in modules:
        series["billing_cycle"] = [dict(r) for r in conn.execute("""
            SELECT paid_date_key/100 AS ym, ROUND(AVG(cycle_days),1) AS value
            FROM fact_billing WHERE paid_date_key IS NOT NULL
              AND paid_date_key <= 20260630
            GROUP BY ym ORDER BY ym""")]
    if "staff_utilization" in modules:
        series["staff_utilization"] = [dict(r) for r in conn.execute("""
            SELECT date_key/100 AS ym,
                   ROUND(100.0*SUM(worked_hours)/SUM(scheduled_hours),1) AS value
            FROM fact_shifts GROUP BY ym ORDER BY ym""")]
    if "cost_per_patient" in modules:
        series["cost_per_patient"] = [dict(r) for r in conn.execute("""
            SELECT admit_date_key/100 AS ym,
                   ROUND(SUM(total_cost)/COUNT(DISTINCT patient_key),0) AS value
            FROM fact_admissions GROUP BY ym ORDER BY ym""")]
    conn.close()
    return {"role": role, "series": series}


@app.get("/api/occupancy/departments")
def dept_occupancy(role: str = Query(...)):
    require_module(role, "bed_occupancy")
    conn = db()
    a = anchor_keys(conn)
    rows = [dict(r) for r in conn.execute("""
        SELECT dept_name, bed_capacity,
               ROUND(AVG(occupancy_pct),1) AS occupancy_pct,
               ROUND(AVG(occupied_beds),1) AS avg_census
        FROM v_bed_occupancy WHERE date_key BETWEEN ? AND ?
        GROUP BY department_key ORDER BY occupancy_pct DESC""",
        (a["cur_lo"], a["latest"]))]
    daily = [dict(r) for r in conn.execute("""
        SELECT date_key, ROUND(AVG(occupancy_pct),1) AS occupancy_pct
        FROM v_bed_occupancy WHERE date_key BETWEEN ? AND ?
        GROUP BY date_key ORDER BY date_key""",
        (a["prev_lo"], a["latest"]))]
    conn.close()
    return {"as_of": a["as_of"], "departments": rows, "daily": daily}


@app.get("/api/discharge/departments")
def dept_los(role: str = Query(...)):
    require_module(role, "avg_discharge_time")
    conn = db()
    a = anchor_keys(conn)
    rows = [dict(r) for r in conn.execute("""
        SELECT dep.dept_name, COUNT(*) AS discharges,
               ROUND(AVG(a.los_days),2) AS avg_los_days
        FROM fact_admissions a
        JOIN dim_department dep ON dep.department_key = a.department_key
        WHERE a.discharge_date_key BETWEEN ? AND ?
        GROUP BY a.department_key ORDER BY avg_los_days DESC""",
        (a["cur_lo"], a["latest"]))]
    conn.close()
    return {"departments": rows}


@app.get("/api/staffing/utilization")
def staffing(role: str = Query(...)):
    require_module(role, "staff_utilization")
    conn = db()
    a = anchor_keys(conn)
    by_dept = [dict(r) for r in conn.execute("""
        SELECT dep.dept_name,
               ROUND(SUM(f.worked_hours),0) AS worked,
               ROUND(SUM(f.scheduled_hours),0) AS scheduled,
               ROUND(100.0*SUM(f.worked_hours)/SUM(f.scheduled_hours),1) AS utilization_pct
        FROM fact_shifts f JOIN dim_department dep USING (department_key)
        WHERE f.date_key BETWEEN ? AND ?
        GROUP BY f.department_key ORDER BY utilization_pct DESC""",
        (a["cur_lo"], a["latest"]))]
    by_role = [dict(r) for r in conn.execute("""
        SELECT s.role,
               ROUND(100.0*SUM(f.worked_hours)/SUM(f.scheduled_hours),1) AS utilization_pct
        FROM fact_shifts f JOIN dim_staff s USING (staff_key)
        WHERE f.date_key BETWEEN ? AND ?
        GROUP BY s.role ORDER BY utilization_pct DESC""",
        (a["cur_lo"], a["latest"]))]
    conn.close()
    return {"by_department": by_dept, "by_role": by_role}


@app.get("/api/billing/payer-mix")
def payer_mix(role: str = Query(...)):
    require_module(role, "payer_mix")
    conn = db()
    a = anchor_keys(conn)
    rows = [dict(r) for r in conn.execute("""
        SELECT p.payer_name, p.payer_type,
               COUNT(*) AS invoices,
               ROUND(SUM(b.amount_billed),0) AS billed,
               ROUND(SUM(b.amount_paid),0) AS collected,
               ROUND(AVG(b.cycle_days),1) AS avg_cycle_days
        FROM fact_billing b JOIN dim_payer p USING (payer_key)
        WHERE b.billed_date_key BETWEEN ? AND ?
        GROUP BY b.payer_key ORDER BY billed DESC""",
        (a["prev_lo"], a["latest"]))]
    monthly = [dict(r) for r in conn.execute("""
        SELECT billed_date_key/100 AS ym,
               ROUND(SUM(amount_billed),0) AS billed,
               ROUND(SUM(amount_paid),0) AS collected
        FROM fact_billing GROUP BY ym ORDER BY ym""")]
    outstanding = conn.execute("""
        SELECT COUNT(*) AS invoices, ROUND(SUM(amount_billed),0) AS amount
        FROM fact_billing WHERE paid_date_key IS NULL""").fetchone()
    conn.close()
    return {"payers": rows, "monthly": monthly, "outstanding": dict(outstanding)}


@app.get("/api/cost/departments")
def dept_cost(role: str = Query(...)):
    require_module(role, "cost_per_patient")
    conn = db()
    a = anchor_keys(conn)
    rows = [dict(r) for r in conn.execute("""
        SELECT dep.dept_name,
               COUNT(DISTINCT a.patient_key) AS patients,
               ROUND(SUM(a.total_cost),0) AS total_cost,
               ROUND(SUM(a.total_cost)/COUNT(DISTINCT a.patient_key),0) AS cost_per_patient
        FROM fact_admissions a JOIN dim_department dep USING (department_key)
        WHERE a.admit_date_key BETWEEN ? AND ?
        GROUP BY a.department_key ORDER BY cost_per_patient DESC""",
        (a["cur_lo"], a["latest"]))]
    conn.close()
    return {"departments": rows}


@app.get("/api/review-queue")
def review_queue(role: str = Query(...), status: str = "open", limit: int = 100):
    require_module(role, "review_queue")
    conn = db()
    rows = [dict(r) for r in conn.execute("""
        SELECT review_id, source_file, source_row, issue_type, issue_detail, status
        FROM etl_review_queue WHERE status = ? ORDER BY review_id LIMIT ?""",
        (status, limit))]
    summary = [dict(r) for r in conn.execute("""
        SELECT issue_type, COUNT(*) AS n FROM etl_review_queue
        GROUP BY issue_type ORDER BY n DESC""")]
    run = conn.execute("SELECT * FROM etl_runs ORDER BY run_id DESC LIMIT 1").fetchone()
    conn.close()
    return {"latest_run": dict(run) if run else None,
            "summary": summary, "items": rows}


@app.get("/api/data-dictionary")
def data_dictionary():
    """Self-documenting warehouse: schema + KPI definitions, straight
    from the database catalogue (the Confluence-page equivalent)."""
    conn = db()
    tables = {}
    for t in conn.execute("""
        SELECT name, type FROM sqlite_master
        WHERE type IN ('table','view') AND name NOT LIKE 'sqlite_%'
        ORDER BY type, name"""):
        cols = [{"name": c["name"], "type": c["type"] or "expr"}
                for c in conn.execute(f"PRAGMA table_info({t['name']})")]
        tables[t["name"]] = {"object_type": t["type"], "columns": cols}
    conn.close()
    kpi_defs = {
        "bed_occupancy": "AVG occupied beds / bed capacity per department-day (v_bed_occupancy). A patient occupies a bed on every calendar day in [admit, discharge).",
        "avg_discharge_time": "AVG(los_days) over admissions discharged in the period (fact_admissions).",
        "billing_cycle": "AVG(cycle_days) = paid_date - billed_date over invoices billed in the period (fact_billing).",
        "staff_utilization": "SUM(worked_hours) / SUM(scheduled_hours) over shifts in the period (fact_shifts).",
        "cost_per_patient": "SUM(total_cost) / COUNT(DISTINCT patient_key) over admissions in the period (fact_admissions).",
    }
    privacy = ("dim_patient carries only a salted SHA-256 surrogate hash, age band, "
               "gender and admission type. Names, MRNs, DOBs and addresses never "
               "leave the raw layer — the ETL collapses DOB to an age band and "
               "hashes the MRN before load.")
    return {"tables": tables, "kpi_definitions": kpi_defs, "privacy_note": privacy}
