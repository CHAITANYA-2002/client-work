"""
Yantrabook ETL: raw CSV extracts -> SQLite star schema.

Responsibilities (in order):
  1. Parse the four inconsistent date formats the source systems emit.
  2. Drop exact duplicate rows (double-run exports).
  3. Anonymise: MRNs / employee IDs become salted SHA-256 hashes and
     surrogate integer keys. Names, DOBs and raw identifiers are NOT
     loaded — DOB is collapsed to an age band before it leaves this file.
  4. Impute missing numeric values with DEPARTMENT-level medians
     (cost per admission, worked hours per shift).
  5. Flag anomalous records (negative cost, impossible LOS, unparseable
     dates, >24h shifts) into etl_review_queue for manual review instead
     of letting them poison the KPI layer.
  6. Load dims + facts, record run statistics in etl_runs.

Usage:  python etl/run_etl.py            (expects data/raw/*.csv to exist)
"""

import hashlib
import json
import sqlite3
from datetime import datetime, timedelta
from pathlib import Path

import pandas as pd

ROOT = Path(__file__).resolve().parent.parent
RAW = ROOT / "data" / "raw"
DB_PATH = ROOT / "data" / "yantrabook.db"
SCHEMA = ROOT / "db" / "schema.sql"

# Demo salt. In production this would come from a secret store,
# never from source control.
HASH_SALT = "yantrabook-demo-salt-v1"

DATE_FORMATS = ["%Y-%m-%d %H:%M", "%d/%m/%Y %H:%M", "%m-%d-%Y %H:%M", "%b %d %Y %H:%M",
                "%Y-%m-%d", "%d/%m/%Y", "%m-%d-%Y"]

MAX_PLAUSIBLE_LOS_DAYS = 60
MAX_PLAUSIBLE_SHIFT_HOURS = 24

DEPARTMENTS = {
    # dept_name: (dept_code, dept_type, floor, bed_capacity)
    "ICU":              ("ICU", "clinical", 3, 24),
    "Emergency":        ("ER",  "clinical", 1, 40),
    "Cardiology":       ("CAR", "clinical", 4, 32),
    "Orthopedics":      ("ORT", "clinical", 5, 28),
    "Maternity":        ("MAT", "clinical", 2, 30),
    "General Medicine": ("GEN", "clinical", 2, 60),
}

PAYER_TYPES = {
    "BlueShield Plus": "private_insurance",
    "MediCare Gov": "government",
    "Self Pay": "self_pay",
}


def parse_dt(value):
    """Try every known source format; None means unparseable."""
    if value is None or (isinstance(value, float) and pd.isna(value)):
        return None
    text = str(value).strip()
    if not text:
        return None
    for fmt in DATE_FORMATS:
        try:
            return datetime.strptime(text, fmt)
        except ValueError:
            continue
    return None


def surrogate_hash(source_id: str) -> str:
    return hashlib.sha256((HASH_SALT + source_id).encode()).hexdigest()[:24]


def age_band(dob: datetime, on: datetime) -> str:
    age = (on - dob).days // 365
    for hi, band in [(17, "0-17"), (34, "18-34"), (49, "35-49"),
                     (64, "50-64"), (79, "65-79")]:
        if age <= hi:
            return band
    return "80+"


def date_key(dt: datetime) -> int:
    return dt.year * 10000 + dt.month * 100 + dt.day


class ReviewQueue:
    def __init__(self):
        self.items = []

    def flag(self, source_file, source_row, issue_type, detail, raw_row):
        self.items.append((source_file, int(source_row), issue_type, detail,
                           json.dumps({k: str(v) for k, v in raw_row.items()})))


def build_dim_date(conn, start: datetime, end: datetime):
    rows = []
    day = start
    while day <= end:
        rows.append((date_key(day), day.strftime("%Y-%m-%d"), day.year,
                     (day.month - 1) // 3 + 1, day.month, day.strftime("%B"),
                     day.day, day.strftime("%A"), 1 if day.weekday() >= 5 else 0))
        day += timedelta(days=1)
    conn.executemany("INSERT OR IGNORE INTO dim_date VALUES (?,?,?,?,?,?,?,?,?)", rows)


def main() -> None:
    started = datetime.now().isoformat(timespec="seconds")
    DB_PATH.parent.mkdir(parents=True, exist_ok=True)
    if DB_PATH.exists():
        DB_PATH.unlink()  # full rebuild each run; incremental loads are out of scope

    conn = sqlite3.connect(DB_PATH)
    conn.executescript(SCHEMA.read_text(encoding="utf-8"))

    # dim_date first: facts carry FK references into it
    build_dim_date(conn, datetime(2025, 7, 1), datetime(2026, 9, 30))

    review = ReviewQueue()
    stats = {"source_rows": 0, "loaded_rows": 0, "imputed_rows": 0}

    # keep_default_na=False: pandas would otherwise coerce junk like "N/A"
    # to NaN, silently turning an unparseable discharge date into a
    # "patient still admitted" — a phantom bed occupant. We want to SEE
    # the junk and route it to the review queue.
    intake = pd.read_csv(RAW / "patient_intake.csv", dtype=str, keep_default_na=False)
    billing = pd.read_csv(RAW / "billing.csv", dtype=str, keep_default_na=False)
    shifts = pd.read_csv(RAW / "staff_schedule.csv", dtype=str, keep_default_na=False)
    stats["source_rows"] = len(intake) + len(billing) + len(shifts)

    # ---- dedupe double-run exports -------------------------------------
    before = len(intake)
    intake = intake.drop_duplicates()
    dupes_dropped = before - len(intake)

    # ---- dimensions -----------------------------------------------------
    dept_keys = {}
    for i, (name, (code, dtype, floor, beds)) in enumerate(DEPARTMENTS.items(), start=1):
        conn.execute("INSERT INTO dim_department VALUES (?,?,?,?,?,?)",
                     (i, code, name, dtype, floor, beds))
        dept_keys[name] = i

    payer_keys = {}
    for i, (name, ptype) in enumerate(PAYER_TYPES.items(), start=1):
        conn.execute("INSERT INTO dim_payer VALUES (?,?,?)", (i, name, ptype))
        payer_keys[name] = i

    # ---- pass 1: parse + validate admissions ---------------------------
    parsed = []
    for idx, row in intake.iterrows():
        admit = parse_dt(row["admit_datetime"])
        if admit is None:
            review.flag("patient_intake.csv", idx, "unparseable_date",
                        f"admit_datetime={row['admit_datetime']!r}", row)
            continue

        discharge_raw = row["discharge_datetime"]
        has_discharge = isinstance(discharge_raw, str) and discharge_raw.strip() != ""
        discharge = parse_dt(discharge_raw) if has_discharge else None
        if has_discharge and discharge is None:
            review.flag("patient_intake.csv", idx, "unparseable_date",
                        f"discharge_datetime={discharge_raw!r}", row)
            continue

        los = None
        if discharge is not None:
            los = (discharge - admit).total_seconds() / 86400
            if los < 0:
                review.flag("patient_intake.csv", idx, "negative_los",
                            f"discharge precedes admit ({los:.1f}d)", row)
                continue
            if los > MAX_PLAUSIBLE_LOS_DAYS:
                review.flag("patient_intake.csv", idx, "impossible_los",
                            f"length of stay {los:.1f}d exceeds {MAX_PLAUSIBLE_LOS_DAYS}d cap", row)
                continue

        cost_raw = row["total_cost"]
        cost = None
        if isinstance(cost_raw, str) and cost_raw.strip():
            cost = float(cost_raw)
            if cost < 0:
                review.flag("patient_intake.csv", idx, "negative_cost",
                            f"total_cost={cost:.2f}", row)
                continue

        dob = parse_dt(row["dob"])
        parsed.append({"row": row, "admit": admit, "discharge": discharge,
                       "los": los, "cost": cost, "dob": dob})

    # ---- department-median cost imputation ------------------------------
    cost_by_dept = {}
    for p in parsed:
        if p["cost"] is not None:
            cost_by_dept.setdefault(p["row"]["department"], []).append(p["cost"])
    dept_median_cost = {d: float(pd.Series(v).median()) for d, v in cost_by_dept.items()}

    # ---- load patients + admissions -------------------------------------
    patient_keys = {}  # hash -> surrogate key
    for p in parsed:
        row = p["row"]
        if p["cost"] is None:
            p["cost"] = dept_median_cost[row["department"]]
            stats["imputed_rows"] += 1

        ph = surrogate_hash(row["mrn"])
        if ph not in patient_keys:
            cur = conn.execute(
                "INSERT INTO dim_patient (patient_hash, age_band, gender, admission_type) "
                "VALUES (?,?,?,?)",
                (ph, age_band(p["dob"], p["admit"]), row["gender"], row["admission_type"]))
            patient_keys[ph] = cur.lastrowid

        conn.execute(
            "INSERT INTO fact_admissions (source_admission_id, patient_key, department_key,"
            " admit_date_key, discharge_date_key, los_days, total_cost)"
            " VALUES (?,?,?,?,?,?,?)",
            (row["admission_id"], patient_keys[ph], dept_keys[row["department"]],
             date_key(p["admit"]),
             date_key(p["discharge"]) if p["discharge"] else None,
             round(p["los"], 2) if p["los"] is not None else None,
             round(p["cost"], 2)))
        stats["loaded_rows"] += 1

    admission_keys = {sid: key for key, sid in conn.execute(
        "SELECT admission_key, source_admission_id FROM fact_admissions")}

    # ---- billing ---------------------------------------------------------
    for idx, row in billing.iterrows():
        adm_key = admission_keys.get(row["admission_id"])
        if adm_key is None:
            review.flag("billing.csv", idx, "orphan_invoice",
                        f"admission {row['admission_id']} not in warehouse "
                        "(source row was rejected upstream)", row)
            continue
        billed = parse_dt(row["billed_date"])
        if billed is None:
            review.flag("billing.csv", idx, "unparseable_date",
                        f"billed_date={row['billed_date']!r}", row)
            continue
        amount_raw = row["amount_billed"]
        if not (isinstance(amount_raw, str) and amount_raw.strip()):
            review.flag("billing.csv", idx, "missing_amount",
                        "amount_billed is empty", row)
            continue
        paid = parse_dt(row["paid_date"])
        cycle = (paid - billed).total_seconds() / 86400 if paid else None
        conn.execute(
            "INSERT INTO fact_billing (admission_key, payer_key, billed_date_key,"
            " paid_date_key, amount_billed, amount_paid, cycle_days)"
            " VALUES (?,?,?,?,?,?,?)",
            (adm_key, payer_keys[row["payer"]], date_key(billed),
             date_key(paid) if paid else None,
             float(amount_raw), float(row["amount_paid"]),
             round(cycle, 1) if cycle is not None else None))
        stats["loaded_rows"] += 1

    # ---- staff + shifts ---------------------------------------------------
    worked = pd.to_numeric(shifts["worked_hours"], errors="coerce")
    dept_median_hours = shifts.assign(worked=worked).groupby("department")["worked"].median()

    staff_keys = {}
    for idx, row in shifts.iterrows():
        day = parse_dt(row["shift_date"])
        if day is None:
            review.flag("staff_schedule.csv", idx, "unparseable_date",
                        f"shift_date={row['shift_date']!r}", row)
            continue
        wh_raw = row["worked_hours"]
        if isinstance(wh_raw, str) and wh_raw.strip():
            wh = float(wh_raw)
            if wh > MAX_PLAUSIBLE_SHIFT_HOURS:
                review.flag("staff_schedule.csv", idx, "impossible_hours",
                            f"worked_hours={wh} exceeds {MAX_PLAUSIBLE_SHIFT_HOURS}h", row)
                continue
        else:
            wh = float(dept_median_hours[row["department"]])
            stats["imputed_rows"] += 1

        sh = surrogate_hash(row["employee_id"])
        if sh not in staff_keys:
            cur = conn.execute(
                "INSERT INTO dim_staff (staff_hash, role, department_key) VALUES (?,?,?)",
                (sh, row["role"], dept_keys[row["department"]]))
            staff_keys[sh] = cur.lastrowid

        conn.execute(
            "INSERT INTO fact_shifts (staff_key, department_key, date_key,"
            " scheduled_hours, worked_hours) VALUES (?,?,?,?,?)",
            (staff_keys[sh], dept_keys[row["department"]], date_key(day),
             float(row["scheduled_hours"]), round(wh, 1)))
        stats["loaded_rows"] += 1

    # ---- run metadata ------------------------------------------------------
    cur = conn.execute(
        "INSERT INTO etl_runs (started_at, finished_at, source_rows, loaded_rows,"
        " imputed_rows, flagged_rows, notes) VALUES (?,?,?,?,?,?,?)",
        (started, datetime.now().isoformat(timespec="seconds"),
         stats["source_rows"], stats["loaded_rows"], stats["imputed_rows"],
         len(review.items), f"deduped {dupes_dropped} duplicate intake rows"))
    run_id = cur.lastrowid
    conn.executemany(
        "INSERT INTO etl_review_queue (run_id, source_file, source_row, issue_type,"
        " issue_detail, raw_snapshot) VALUES (?,?,?,?,?,?)",
        [(run_id, *item) for item in review.items])

    conn.commit()
    conn.close()

    print(f"ETL complete -> {DB_PATH.name}")
    print(f"  source rows : {stats['source_rows']:,}")
    print(f"  loaded rows : {stats['loaded_rows']:,}")
    print(f"  imputed     : {stats['imputed_rows']:,} (department-median fill)")
    print(f"  flagged     : {len(review.items):,} -> etl_review_queue")
    print(f"  deduped     : {dupes_dropped} exact duplicates")


if __name__ == "__main__":
    main()
