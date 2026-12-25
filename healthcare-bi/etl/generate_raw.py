"""
Generate the raw source extracts for Yantrabook.

Simulates what three siloed hospital systems would export:
  data/raw/patient_intake.csv   - admissions system (has PHI: names, MRNs, DOBs)
  data/raw/billing.csv          - finance system
  data/raw/staff_schedule.csv   - workforce system

The output is deliberately dirty, the way real extracts are:
  * four different date formats mixed in the same column
  * missing costs / worked hours / discharge timestamps
  * a handful of impossible values (negative costs, 90-day "stays")
  * exact duplicate rows from a double-run export
  * a few unparseable date strings

The ETL (run_etl.py) has to earn its keep cleaning this up.
Deterministic: seeded RNG, fixed date window.
"""

import csv
import random
from datetime import datetime, timedelta
from pathlib import Path

random.seed(42)

RAW_DIR = Path(__file__).resolve().parent.parent / "data" / "raw"
RAW_DIR.mkdir(parents=True, exist_ok=True)

WINDOW_START = datetime(2025, 7, 1)
WINDOW_END = datetime(2026, 6, 30)

# (name, type, floor, beds, avg_daily_cost, base_los_days, annual_admissions)
# annual_admissions is sized so average census lands at ~70-85% of beds:
#   census = admissions * los / 365, occupancy = census / beds
DEPARTMENTS = [
    ("ICU",              "clinical", 3, 24,  4200, 6.5, 1050),
    ("Emergency",        "clinical", 1, 40,  1800, 1.2, 8500),
    ("Cardiology",       "clinical", 4, 32,  2600, 4.0, 2400),
    ("Orthopedics",      "clinical", 5, 28,  2100, 3.2, 2400),
    ("Maternity",        "clinical", 2, 30,  1500, 2.4, 3300),
    ("General Medicine", "clinical", 2, 60,  1300, 3.8, 4900),
]

# winter respiratory surge, summer lull — makes the trend lines honest
MONTH_DEMAND = {1: 1.25, 2: 1.2, 3: 1.05, 4: 0.95, 5: 0.9, 6: 0.85,
                7: 0.85, 8: 0.9, 9: 1.0, 10: 1.05, 11: 1.1, 12: 1.3}

# how hard each department actually runs its staff (worked vs scheduled)
DEPT_INTENSITY = {"ICU": 0.99, "Emergency": 0.97, "Cardiology": 0.92,
                  "Orthopedics": 0.88, "Maternity": 0.90, "General Medicine": 0.93}

PAYERS = [("BlueShield Plus", 55), ("MediCare Gov", 30), ("Self Pay", 15)]

FIRST = ["Aarav", "Neha", "Rohan", "Priya", "Vikram", "Ananya", "Karan", "Isha",
         "James", "Maria", "David", "Sarah", "Wei", "Fatima", "Luis", "Elena"]
LAST = ["Sharma", "Patel", "Iyer", "Khan", "Reddy", "Mehta", "Johnson", "Garcia",
        "Chen", "Okafor", "Silva", "Novak", "Kaur", "Bose", "Ali", "Rao"]

DATE_FORMATS = ["%Y-%m-%d %H:%M", "%d/%m/%Y %H:%M", "%m-%d-%Y %H:%M", "%b %d %Y %H:%M"]


def messy_date(dt: datetime) -> str:
    return dt.strftime(random.choice(DATE_FORMATS))


def rand_datetime(start: datetime, end: datetime) -> datetime:
    span = int((end - start).total_seconds() // 60)
    return start + timedelta(minutes=random.randrange(max(span, 1)))


def weighted_choice(pairs):
    names = [p[0] for p in pairs]
    weights = [p[-1] for p in pairs]
    return random.choices(names, weights=weights, k=1)[0]


def seasonal_date() -> datetime:
    """Random admit datetime in the window, weighted by monthly demand."""
    while True:
        dt = rand_datetime(WINDOW_START, WINDOW_END - timedelta(days=2))
        if random.random() < MONTH_DEMAND[dt.month] / 1.3:
            return dt


def main() -> None:
    # --- patient pool (identities exist ONLY in this raw layer) ---
    patients = []
    for i in range(15000):
        dob = datetime(1935, 1, 1) + timedelta(days=random.randrange(90 * 365))
        patients.append({
            "mrn": f"MRN{100000 + i}",
            "name": f"{random.choice(FIRST)} {random.choice(LAST)}",
            "dob": dob.strftime("%Y-%m-%d"),
            "gender": random.choice(["F", "M", "F", "M", "Other"]),
        })

    # --- admissions ---
    intake_rows = []
    admissions = []  # kept clean in memory so billing can reference them
    dept_plan = [(dept, dept[6]) for dept in DEPARTMENTS]
    plan = [dept for dept, n in dept_plan for _ in range(n)]
    random.shuffle(plan)
    for i, dept in enumerate(plan):
        p = random.choice(patients)
        admit = seasonal_date()
        los = max(0.15, random.gauss(dept[5], dept[5] * 0.45))
        discharge = admit + timedelta(days=los)
        still_admitted = discharge > WINDOW_END and random.random() < 0.7
        cost = round(los * dept[4] * random.uniform(0.75, 1.35), 2)
        adm_id = f"ADM-{20250000 + i}"

        row = {
            "admission_id": adm_id,
            "mrn": p["mrn"],
            "patient_name": p["name"],
            "dob": p["dob"],
            "gender": p["gender"],
            "admission_type": random.choices(
                ["emergency", "elective", "transfer"], weights=[55, 35, 10], k=1)[0],
            "department": dept[0],
            "admit_datetime": messy_date(admit),
            "discharge_datetime": "" if still_admitted else messy_date(discharge),
            "total_cost": f"{cost:.2f}",
            "notes": "",
        }

        # inject dirt
        r = random.random()
        if r < 0.04:                       # missing cost -> ETL imputes dept median
            row["total_cost"] = ""
        elif r < 0.055:                    # negative cost -> review queue
            row["total_cost"] = f"-{cost:.2f}"
        elif r < 0.07:                     # impossible stay -> review queue
            row["discharge_datetime"] = messy_date(admit + timedelta(days=random.uniform(70, 120)))
        elif r < 0.085 and not still_admitted:  # unparseable date -> review queue
            row["discharge_datetime"] = random.choice(["13/13/2025 25:00", "N/A", "pending-review"])

        intake_rows.append(row)
        admissions.append({"admission_id": adm_id, "discharge": None if still_admitted else discharge,
                           "admit": admit, "cost": cost})
        if random.random() < 0.01:         # duplicate export row
            intake_rows.append(dict(row))

    # --- billing (one invoice per discharged admission) ---
    billing_rows = []
    for j, adm in enumerate(a for a in admissions if a["discharge"] is not None):
        billed = adm["discharge"] + timedelta(days=random.uniform(1, 6))
        payer = weighted_choice(PAYERS)
        cycle = {"BlueShield Plus": 28, "MediCare Gov": 45, "Self Pay": 60}[payer]
        paid = billed + timedelta(days=max(2, random.gauss(cycle, cycle * 0.4)))
        outstanding = paid > WINDOW_END or random.random() < 0.08
        amount = round(adm["cost"] * random.uniform(0.98, 1.10), 2)
        row = {
            "invoice_id": f"INV-{700000 + j}",
            "admission_id": adm["admission_id"],
            "payer": payer,
            "billed_date": messy_date(billed),
            "paid_date": "" if outstanding else messy_date(paid),
            "amount_billed": f"{amount:.2f}",
            "amount_paid": "0.00" if outstanding else f"{round(amount * random.uniform(0.85, 1.0), 2):.2f}",
        }
        if random.random() < 0.015:        # missing billed amount -> review queue
            row["amount_billed"] = ""
        billing_rows.append(row)

    # --- staff + shifts ---
    staff = []
    sid = 0
    for dept in DEPARTMENTS:
        n_staff = max(8, dept[3] // 2)
        for _ in range(n_staff):
            sid += 1
            staff.append({
                "employee_id": f"EMP{3000 + sid}",
                "employee_name": f"{random.choice(FIRST)} {random.choice(LAST)}",
                "role": random.choices(["nurse", "physician", "technician", "admin"],
                                       weights=[50, 20, 20, 10], k=1)[0],
                "department": dept[0],
            })

    shift_rows = []
    day = WINDOW_START
    k = 0
    while day <= WINDOW_END:
        for s in staff:
            if random.random() < 0.62:     # works ~4.3 days/week
                k += 1
                sched = random.choice([8.0, 8.0, 8.0, 12.0])
                intensity = DEPT_INTENSITY[s["department"]] * MONTH_DEMAND[day.month] ** 0.25
                worked = max(0.0, random.gauss(sched * min(intensity, 1.08), 0.9))
                row = {
                    "shift_id": f"SH-{k}",
                    "employee_id": s["employee_id"],
                    "employee_name": s["employee_name"],
                    "role": s["role"],
                    "department": s["department"],
                    "shift_date": day.strftime(random.choice(["%Y-%m-%d", "%d/%m/%Y", "%m-%d-%Y"])),
                    "scheduled_hours": f"{sched:.1f}",
                    "worked_hours": f"{min(worked, sched * 1.25):.1f}",
                }
                r = random.random()
                if r < 0.02:               # missing worked hours -> impute dept median
                    row["worked_hours"] = ""
                elif r < 0.024:            # impossible hours -> review queue
                    row["worked_hours"] = "31.0"
                shift_rows.append(row)
        day += timedelta(days=1)

    for name, rows in [("patient_intake.csv", intake_rows),
                       ("billing.csv", billing_rows),
                       ("staff_schedule.csv", shift_rows)]:
        path = RAW_DIR / name
        with open(path, "w", newline="", encoding="utf-8") as f:
            writer = csv.DictWriter(f, fieldnames=rows[0].keys())
            writer.writeheader()
            writer.writerows(rows)
        print(f"wrote {len(rows):>7,} rows -> {path.name}")


if __name__ == "__main__":
    main()
