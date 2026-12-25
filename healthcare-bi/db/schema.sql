-- ============================================================
-- Yantrabook — Healthcare Admin & BI Dashboard
-- Star-schema warehouse (SQLite)
--
-- Design notes
--  * Patient/staff identifiers never reach this layer in raw
--    form: the ETL replaces MRNs / employee IDs with surrogate
--    integer keys + salted hashes (dim_patient.patient_hash).
--  * Facts are grain-pure: one row per admission, per invoice,
--    per staff shift. All analytics roll up from these.
--  * dim_date is pre-materialised so every date join is an
--    integer key join (YYYYMMDD), Power-BI style.
-- ============================================================

PRAGMA foreign_keys = ON;

-- ------------------------------------------------------------
-- Dimensions
-- ------------------------------------------------------------

CREATE TABLE IF NOT EXISTS dim_date (
    date_key     INTEGER PRIMARY KEY,          -- YYYYMMDD
    full_date    TEXT NOT NULL UNIQUE,         -- ISO-8601
    year         INTEGER NOT NULL,
    quarter      INTEGER NOT NULL,
    month        INTEGER NOT NULL,
    month_name   TEXT NOT NULL,
    day          INTEGER NOT NULL,
    day_of_week  TEXT NOT NULL,
    is_weekend   INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS dim_department (
    department_key INTEGER PRIMARY KEY,
    dept_code      TEXT NOT NULL UNIQUE,
    dept_name      TEXT NOT NULL,
    dept_type      TEXT NOT NULL CHECK (dept_type IN ('clinical','support')),
    floor          INTEGER NOT NULL,
    bed_capacity   INTEGER NOT NULL DEFAULT 0  -- 0 for non-bedded depts
);

-- Anonymised patient dimension: no name, DOB, MRN or address.
-- patient_hash = SHA-256(salt + source MRN), so the same patient
-- resolves to the same surrogate key across ETL runs without the
-- warehouse ever storing the identifier itself.
CREATE TABLE IF NOT EXISTS dim_patient (
    patient_key    INTEGER PRIMARY KEY AUTOINCREMENT,
    patient_hash   TEXT NOT NULL UNIQUE,
    age_band       TEXT NOT NULL,               -- '0-17','18-34','35-49','50-64','65-79','80+'
    gender         TEXT NOT NULL,
    admission_type TEXT NOT NULL CHECK (admission_type IN ('emergency','elective','transfer'))
);

CREATE TABLE IF NOT EXISTS dim_staff (
    staff_key      INTEGER PRIMARY KEY AUTOINCREMENT,
    staff_hash     TEXT NOT NULL UNIQUE,
    role           TEXT NOT NULL CHECK (role IN ('nurse','physician','technician','admin')),
    department_key INTEGER NOT NULL REFERENCES dim_department(department_key),
    fte            REAL NOT NULL DEFAULT 1.0
);

CREATE TABLE IF NOT EXISTS dim_payer (
    payer_key  INTEGER PRIMARY KEY,
    payer_name TEXT NOT NULL UNIQUE,
    payer_type TEXT NOT NULL CHECK (payer_type IN ('private_insurance','government','self_pay'))
);

-- ------------------------------------------------------------
-- Facts
-- ------------------------------------------------------------

-- Grain: one row per inpatient admission.
CREATE TABLE IF NOT EXISTS fact_admissions (
    admission_key      INTEGER PRIMARY KEY AUTOINCREMENT,
    source_admission_id TEXT NOT NULL UNIQUE,
    patient_key        INTEGER NOT NULL REFERENCES dim_patient(patient_key),
    department_key     INTEGER NOT NULL REFERENCES dim_department(department_key),
    admit_date_key     INTEGER NOT NULL REFERENCES dim_date(date_key),
    discharge_date_key INTEGER REFERENCES dim_date(date_key),   -- NULL = still admitted
    los_days           REAL,                                    -- length of stay
    total_cost         REAL NOT NULL DEFAULT 0
);

-- Grain: one row per invoice (an admission has exactly one here).
CREATE TABLE IF NOT EXISTS fact_billing (
    bill_key        INTEGER PRIMARY KEY AUTOINCREMENT,
    admission_key   INTEGER NOT NULL REFERENCES fact_admissions(admission_key),
    payer_key       INTEGER NOT NULL REFERENCES dim_payer(payer_key),
    billed_date_key INTEGER NOT NULL REFERENCES dim_date(date_key),
    paid_date_key   INTEGER REFERENCES dim_date(date_key),      -- NULL = outstanding
    amount_billed   REAL NOT NULL,
    amount_paid     REAL NOT NULL DEFAULT 0,
    cycle_days      REAL                                        -- billed -> paid
);

-- Grain: one row per staff member per scheduled shift.
CREATE TABLE IF NOT EXISTS fact_shifts (
    shift_key       INTEGER PRIMARY KEY AUTOINCREMENT,
    staff_key       INTEGER NOT NULL REFERENCES dim_staff(staff_key),
    department_key  INTEGER NOT NULL REFERENCES dim_department(department_key),
    date_key        INTEGER NOT NULL REFERENCES dim_date(date_key),
    scheduled_hours REAL NOT NULL,
    worked_hours    REAL NOT NULL
);

-- ------------------------------------------------------------
-- ETL metadata / data-quality layer
-- ------------------------------------------------------------

CREATE TABLE IF NOT EXISTS etl_runs (
    run_id       INTEGER PRIMARY KEY AUTOINCREMENT,
    started_at   TEXT NOT NULL,
    finished_at  TEXT,
    source_rows  INTEGER NOT NULL DEFAULT 0,
    loaded_rows  INTEGER NOT NULL DEFAULT 0,
    imputed_rows INTEGER NOT NULL DEFAULT 0,
    flagged_rows INTEGER NOT NULL DEFAULT 0,
    notes        TEXT
);

-- Records the ETL refused to load (or loaded with a caveat),
-- parked here for manual review instead of polluting the facts.
CREATE TABLE IF NOT EXISTS etl_review_queue (
    review_id    INTEGER PRIMARY KEY AUTOINCREMENT,
    run_id       INTEGER NOT NULL REFERENCES etl_runs(run_id),
    source_file  TEXT NOT NULL,
    source_row   INTEGER NOT NULL,
    issue_type   TEXT NOT NULL,      -- e.g. negative_cost, impossible_los, unparseable_date
    issue_detail TEXT NOT NULL,
    raw_snapshot TEXT NOT NULL,      -- JSON of the offending source row
    status       TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open','resolved','dismissed'))
);

-- ------------------------------------------------------------
-- Indexes on the common join/filter paths
-- ------------------------------------------------------------

CREATE INDEX IF NOT EXISTS ix_adm_dept   ON fact_admissions(department_key);
CREATE INDEX IF NOT EXISTS ix_adm_admit  ON fact_admissions(admit_date_key);
CREATE INDEX IF NOT EXISTS ix_bill_adm   ON fact_billing(admission_key);
CREATE INDEX IF NOT EXISTS ix_bill_date  ON fact_billing(billed_date_key);
CREATE INDEX IF NOT EXISTS ix_shift_date ON fact_shifts(date_key);
CREATE INDEX IF NOT EXISTS ix_shift_dept ON fact_shifts(department_key);

-- ------------------------------------------------------------
-- KPI views — the "calculated measures" layer.
-- Each of the five dashboard KPIs reads from one of these.
-- ------------------------------------------------------------

-- KPI 1: bed occupancy by department and day.
-- A patient occupies a bed on every date_key in [admit, discharge).
CREATE VIEW IF NOT EXISTS v_bed_occupancy AS
SELECT d.date_key,
       dep.department_key,
       dep.dept_name,
       dep.bed_capacity,
       COUNT(a.admission_key)                        AS occupied_beds,
       ROUND(100.0 * COUNT(a.admission_key) / NULLIF(dep.bed_capacity,0), 1) AS occupancy_pct
FROM dim_date d
JOIN dim_department dep ON dep.bed_capacity > 0
LEFT JOIN fact_admissions a
       ON a.department_key = dep.department_key
      AND a.admit_date_key <= d.date_key
      AND (a.discharge_date_key IS NULL OR a.discharge_date_key > d.date_key)
GROUP BY d.date_key, dep.department_key;

-- KPI 2: average discharge time (length of stay), monthly by department.
CREATE VIEW IF NOT EXISTS v_avg_los AS
SELECT dd.year, dd.month, dd.month_name,
       a.department_key, dep.dept_name,
       COUNT(*)                 AS discharges,
       ROUND(AVG(a.los_days),2) AS avg_los_days
FROM fact_admissions a
JOIN dim_date dd        ON dd.date_key = a.discharge_date_key
JOIN dim_department dep ON dep.department_key = a.department_key
WHERE a.discharge_date_key IS NOT NULL
GROUP BY dd.year, dd.month, a.department_key;

-- KPI 3: billing cycle length, monthly by payer.
CREATE VIEW IF NOT EXISTS v_billing_cycle AS
SELECT dd.year, dd.month, dd.month_name,
       p.payer_type,
       COUNT(*)                    AS invoices,
       ROUND(AVG(b.cycle_days),1)  AS avg_cycle_days,
       ROUND(SUM(b.amount_billed),2) AS billed,
       ROUND(SUM(b.amount_paid),2)   AS collected
FROM fact_billing b
JOIN dim_date dd  ON dd.date_key = b.billed_date_key
JOIN dim_payer p  ON p.payer_key = b.payer_key
WHERE b.paid_date_key IS NOT NULL
GROUP BY dd.year, dd.month, p.payer_type;

-- KPI 4: staff utilisation (worked vs scheduled hours).
CREATE VIEW IF NOT EXISTS v_staff_utilization AS
SELECT dd.year, dd.month, dd.month_name,
       s.role,
       f.department_key, dep.dept_name,
       ROUND(SUM(f.worked_hours),1)    AS worked_hours,
       ROUND(SUM(f.scheduled_hours),1) AS scheduled_hours,
       ROUND(100.0 * SUM(f.worked_hours) / NULLIF(SUM(f.scheduled_hours),0), 1) AS utilization_pct
FROM fact_shifts f
JOIN dim_staff s        ON s.staff_key = f.staff_key
JOIN dim_date dd        ON dd.date_key = f.date_key
JOIN dim_department dep ON dep.department_key = f.department_key
GROUP BY dd.year, dd.month, s.role, f.department_key;

-- KPI 5: cost per patient, monthly by department.
CREATE VIEW IF NOT EXISTS v_cost_per_patient AS
SELECT dd.year, dd.month, dd.month_name,
       a.department_key, dep.dept_name,
       COUNT(DISTINCT a.patient_key)      AS patients,
       ROUND(SUM(a.total_cost),2)         AS total_cost,
       ROUND(SUM(a.total_cost) / NULLIF(COUNT(DISTINCT a.patient_key),0), 2) AS cost_per_patient
FROM fact_admissions a
JOIN dim_date dd        ON dd.date_key = a.admit_date_key
JOIN dim_department dep ON dep.department_key = a.department_key
GROUP BY dd.year, dd.month, a.department_key;
