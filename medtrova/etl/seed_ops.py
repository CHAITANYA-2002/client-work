"""Build the enterprise demo dataset on top of the clinical warehouse.

The production model lives in db/postgresql. This seed keeps the public demo
portable while still exercising realistic volumes, portals, permissions and
business workflows. Every identity uses password ``demo123``.
"""

from __future__ import annotations

import hashlib
import json
import random
import secrets
import sqlite3
from datetime import date, datetime, timedelta
from pathlib import Path

random.seed(28)

ROOT = Path(__file__).resolve().parent.parent
DB = ROOT / "data" / "medtrova.db"
SCHEMA = ROOT / "db" / "schema_ops.sql"
TODAY = date(2026, 7, 2)
PASSWORD_ITERATIONS = 210_000

OPS_VIEWS = ["v_engineer_productivity", "v_sla_monthly", "v_ops_revenue_monthly"]
OPS_TABLES = [
    "ai_usage", "prescription_medicines", "prescriptions",
    "audit_events", "activity_timeline", "notifications", "customer_feedback",
    "purchase_orders", "ticket_parts", "inventory_transactions", "parts", "warehouses",
    "service_tickets", "pm_schedules", "contract_assets", "amc_contracts", "payments",
    "invoices", "order_items", "orders", "leads", "assets", "equipment_models",
    "user_permission_overrides", "role_permissions", "permissions", "roles", "users",
    "vendors", "hospitals", "branches", "tenants",
]

DEMO_USERS = [
    # username, full name, role, portal, department, designation
    ("platform.owner", "Ishita Rao", "super_admin", "super_admin", "Platform", "Platform Owner"),
    ("arjun.mehta", "Arjun Mehta", "admin", "employee", "Administration", "COO"),
    ("priya.iyer", "Priya Iyer", "leadership", "employee", "Leadership", "VP Service Operations"),
    ("rahul.khanna", "Rahul Khanna", "operations", "employee", "Operations", "Regional Operations Manager"),
    ("sneha.rao", "Sneha Rao", "finance", "employee", "Finance", "Finance Controller"),
    ("vikram.das", "Vikram Das", "technician", "employee", "Field Service", "Senior Service Engineer"),
    ("hospital.portal", "Dr. Neha Kapoor", "client_admin", "client", "Laboratory", "Lab Director"),
    ("reliable.partner", "Sameer Bhat", "vendor_admin", "vendor", "Channel Operations", "OEM Partner Manager"),
]

# Hospital-side clinical logins. Seeded last so every other id stays the same.
CLINICAL_USERS = [
    ("dr.ananya.sharma", "Dr. Ananya Sharma", "doctor", "employee", "Outpatient", "Consultant Physician"),
    ("reception.riya", "Riya Verma", "receptionist", "employee", "Front Desk", "Reception Executive"),
]

# Made-up patients, so the print desk and the static demo are not empty.
SAMPLE_PRESCRIPTIONS = [
    {
        "patient": ("Aarav Gupta", 34, "Male", ""),
        "symptoms": "Fever, sore throat and body ache for two days",
        "diagnosis": "Acute viral upper respiratory infection",
        "advice": "Rest and warm fluids. Return if the fever lasts more than three days.",
        "issued_on": "2026-07-01 05:10:00",
        "medicines": [
            ("Paracetamol", "500 mg", "1-0-1 after food", "3 days", "Take with water"),
            ("Cetirizine", "10 mg", "0-0-1 at night", "5 days", "May cause drowsiness"),
        ],
    },
    {
        "patient": ("Meera Joshi", 52, "Female", ""),
        "symptoms": "Burning sensation after meals for one week",
        "diagnosis": "Acid reflux",
        "advice": "Avoid late dinners and spicy food. Review in two weeks.",
        "issued_on": "2026-07-02 04:35:00",
        "medicines": [
            ("Pantoprazole", "40 mg", "1-0-0 before breakfast", "14 days", ""),
        ],
    },
]

ROLE_DEFS = [
    ("super_admin", "Super Administrator", "super_admin"),
    ("admin", "Tenant Administrator", "employee"),
    ("leadership", "Executive Leadership", "employee"),
    ("operations", "Operations Manager", "employee"),
    ("finance", "Finance Manager", "employee"),
    ("technician", "Field Service Engineer", "employee"),
    ("sales", "Sales Executive", "employee"),
    ("warehouse", "Warehouse Executive", "employee"),
    ("doctor", "Doctor", "employee"),
    ("receptionist", "Receptionist", "employee"),
    ("client_admin", "Hospital Portal Administrator", "client"),
    ("vendor_admin", "OEM Portal Administrator", "vendor"),
]

PERMISSIONS = [
    ("dashboard.view", "dashboard", "view", "View operational command center"),
    ("crm.view", "crm", "view", "View leads and opportunities"),
    ("crm.manage", "crm", "manage", "Create and progress opportunities"),
    ("clients.view", "clients", "view", "View client accounts"),
    ("clients.manage", "clients", "manage", "Manage client accounts and contacts"),
    ("vendors.view", "vendors", "view", "View OEM and supplier records"),
    ("vendors.manage", "vendors", "manage", "Manage OEM and supplier records"),
    ("sales.view", "sales", "view", "View quotations and orders"),
    ("sales.manage", "sales", "manage", "Progress quote-to-order workflow"),
    ("assets.view", "assets", "view", "View installed machines"),
    ("assets.manage", "assets", "manage", "Manage machine lifecycle"),
    ("installations.view", "installations", "view", "View installation work"),
    ("installations.manage", "installations", "manage", "Commission installed equipment"),
    ("contracts.view", "contracts", "view", "View warranty and AMC contracts"),
    ("contracts.manage", "contracts", "manage", "Manage contract renewals"),
    ("maintenance.view", "maintenance", "view", "View preventive maintenance schedule"),
    ("maintenance.manage", "maintenance", "manage", "Schedule and complete PM work"),
    ("service.view", "service", "view", "View breakdown service queue"),
    ("service.manage", "service", "manage", "Assign and resolve service work"),
    ("inventory.view", "inventory", "view", "View spare-parts inventory"),
    ("inventory.manage", "inventory", "manage", "Adjust and reserve inventory"),
    ("procurement.view", "procurement", "view", "View purchase orders"),
    ("procurement.manage", "procurement", "manage", "Approve and receive purchase orders"),
    ("finance.view", "finance", "view", "View invoices and payments"),
    ("finance.manage", "finance", "manage", "Post invoices, payments and credits"),
    ("feedback.view", "feedback", "view", "View customer feedback"),
    ("feedback.submit", "feedback", "submit", "Submit customer feedback"),
    ("notifications.view", "notifications", "view", "View notifications"),
    ("reports.view", "reports", "view", "View operational reports"),
    ("insights.view", "insights", "view", "View predictive and prescriptive insights"),
    ("audit.view", "audit", "view", "View immutable audit trail"),
    ("users.view", "users", "view", "View employee directory"),
    ("users.manage", "users", "manage", "Manage users and access"),
    ("tenants.manage", "tenants", "manage", "Manage SaaS tenants"),
    ("data.view", "data", "view", "View data quality and dictionary"),
    ("prescriptions.view", "prescriptions", "view", "View issued prescriptions"),
    ("prescriptions.create", "prescriptions", "create", "Create and issue prescriptions"),
    ("prescriptions.print", "prescriptions", "print", "Print issued prescriptions on hospital letterhead"),
]

ROLE_GRANTS = {
    "super_admin": {"*"},
    "admin": {"*"},
    "leadership": {p[0] for p in PERMISSIONS if p[2] == "view" and p[1] != "prescriptions"},
    "operations": {
        "dashboard.view", "clients.view", "vendors.view", "sales.view", "sales.manage",
        "assets.view", "assets.manage", "installations.view", "installations.manage",
        "contracts.view", "maintenance.view", "maintenance.manage", "service.view", "service.manage",
        "inventory.view", "inventory.manage", "procurement.view", "reports.view", "insights.view",
        "notifications.view", "users.view", "data.view",
    },
    "finance": {"dashboard.view", "clients.view", "sales.view", "contracts.view", "finance.view",
                "finance.manage", "reports.view", "insights.view", "notifications.view", "data.view"},
    "technician": {"dashboard.view", "assets.view", "maintenance.view", "maintenance.manage",
                   "service.view", "service.manage", "inventory.view", "notifications.view"},
    "sales": {"dashboard.view", "crm.view", "crm.manage", "clients.view", "clients.manage",
              "vendors.view", "sales.view", "sales.manage", "assets.view", "contracts.view",
              "reports.view", "notifications.view"},
    "warehouse": {"dashboard.view", "vendors.view", "inventory.view", "inventory.manage",
                  "procurement.view", "procurement.manage", "service.view", "notifications.view"},
    "doctor": {"prescriptions.view", "prescriptions.create"},
    "receptionist": {"prescriptions.view", "prescriptions.print"},
    "client_admin": {"dashboard.view", "sales.view", "finance.view", "assets.view", "installations.view", "contracts.view",
                     "maintenance.view", "service.view", "service.manage", "feedback.submit",
                     "notifications.view", "insights.view", "reports.view"},
    "vendor_admin": {"dashboard.view", "vendors.view", "sales.view", "assets.view",
                     "procurement.view", "notifications.view", "reports.view", "insights.view"},
}

HOSPITAL_BASE = [
    ("Pinkstone Diagnostics", "Jaipur", "Rajasthan", "A"),
    ("CityCare Hospital", "Jaipur", "Rajasthan", "A"),
    ("Apex Medical Centre", "Delhi", "Delhi", "A"),
    ("Sunrise Multispecialty", "Delhi", "Delhi", "B"),
    ("Nova Path Labs", "Gurugram", "Haryana", "B"),
    ("Metro Health Institute", "Mumbai", "Maharashtra", "A"),
    ("Care & Cure Clinic", "Mumbai", "Maharashtra", "C"),
    ("Global Lab Services", "Pune", "Maharashtra", "B"),
    ("LifeLine Hospital", "Ahmedabad", "Gujarat", "B"),
    ("Wellness Point Labs", "Udaipur", "Rajasthan", "C"),
    ("Rajputana Medical", "Jodhpur", "Rajasthan", "B"),
    ("Green Valley Hospital", "Kota", "Rajasthan", "C"),
    ("Prime Diagnostics", "Lucknow", "Uttar Pradesh", "B"),
    ("Sanjeevani Clinic", "Indore", "Madhya Pradesh", "C"),
    ("Marble City Hospital", "Kishangarh", "Rajasthan", "C"),
    ("Aravali Health Hub", "Ajmer", "Rajasthan", "C"),
    ("Capital Care Labs", "Delhi", "Delhi", "A"),
    ("Trident Medical Centre", "Chandigarh", "Chandigarh", "B"),
]
CITY_STATE = [
    ("Bengaluru", "Karnataka"), ("Chennai", "Tamil Nadu"), ("Hyderabad", "Telangana"),
    ("Kochi", "Kerala"), ("Surat", "Gujarat"), ("Bhopal", "Madhya Pradesh"),
    ("Nagpur", "Maharashtra"), ("Noida", "Uttar Pradesh"), ("Patna", "Bihar"),
    ("Bhubaneswar", "Odisha"), ("Ranchi", "Jharkhand"), ("Dehradun", "Uttarakhand"),
]
HOSPITAL_PREFIX = ["Unity", "Lotus", "Medistar", "Silverline", "Harmony", "Zenith", "Noble", "Meridian"]
HOSPITAL_SUFFIX = ["Hospital", "Diagnostics", "Pathology Centre", "Medical Institute", "Health Labs"]

VENDORS = [
    ("OEM-001", "Reliable MedTech", "OEM", "Jaipur", 12, 4.8),
    ("OEM-002", "Medix Imaging", "OEM", "Mumbai", 21, 4.4),
    ("OEM-003", "LabOrbit Systems", "OEM", "Bengaluru", 16, 4.5),
    ("SUP-004", "Precision Components India", "Parts", "Pune", 8, 4.2),
    ("SUP-005", "ColdChain Scientific", "Parts", "Ahmedabad", 11, 4.3),
    ("LOG-006", "HealthRoute Logistics", "Logistics", "Delhi", 5, 4.1),
]

MODELS = [
    (1, "RH-300", "Reliable HemaCount 300", "Hematology Analyzer", "Reliable MedTech", 1450000, 24),
    (1, "RB-500", "Reliable BioChem 500", "Biochemistry Analyzer", "Reliable MedTech", 2250000, 24),
    (1, "RG-8", "Reliable GasPro 8", "Blood Gas Analyzer", "Reliable MedTech", 1150000, 18),
    (1, "RP-96", "Reliable ThermoCycle 96", "PCR Thermocycler", "Reliable MedTech", 850000, 18),
    (1, "RC-15", "Reliable SpinMax 15", "Centrifuge", "Reliable MedTech", 220000, 12),
    (1, "RM-40", "Reliable OptiView 40", "Microscope", "Reliable MedTech", 180000, 12),
    (1, "RA-50", "Reliable SteriClave 50", "Autoclave", "Reliable MedTech", 340000, 12),
    (1, "RI-20", "Reliable IncuSafe 20", "Incubator", "Reliable MedTech", 290000, 12),
    (1, "RS-400", "Reliable ColdChain 400", "Refrigerated Storage", "Reliable MedTech", 520000, 18),
    (1, "RAU-12", "Reliable AutoUrine 12", "Urine Analyzer", "Reliable MedTech", 460000, 18),
    (2, "MX-2", "MedixRay Compact 2", "X-Ray Unit", "Medix Imaging", 2800000, 24),
    (2, "MX-D7", "MedixRay Digital 7", "Digital Radiography", "Medix Imaging", 4100000, 24),
    (2, "MU-9", "Medix SonoScan 9", "Ultrasound", "Medix Imaging", 3200000, 24),
    (2, "MC-16", "Medix CT Compact 16", "CT Scanner", "Medix Imaging", 12800000, 36),
    (3, "LB-12", "LabOrbit ECG 12", "ECG Machine", "LabOrbit Systems", 160000, 12),
    (3, "LE-4", "LabOrbit Electrolyte 4", "Electrolyte Analyzer", "LabOrbit Systems", 640000, 18),
    (3, "LI-200", "LabOrbit Immuno 200", "Immunoassay Analyzer", "LabOrbit Systems", 1850000, 24),
    (3, "LC-8", "LabOrbit Coag 8", "Coagulation Analyzer", "LabOrbit Systems", 780000, 18),
]

PARTS = [
    ("FLT-01", "HEPA filter cartridge", "Filtration", 480), ("TUB-02", "Peristaltic pump tubing", "Fluidics", 260),
    ("LMP-03", "Halogen lamp assembly", "Optics", 1450), ("PCB-04", "Main controller board", "Electronics", 18500),
    ("SNS-05", "Temperature sensor", "Electronics", 2100), ("ROT-06", "Centrifuge rotor seal", "Mechanical", 950),
    ("VLV-07", "Solenoid valve", "Fluidics", 1700), ("PSU-08", "Power supply unit", "Electronics", 7400),
    ("PRB-09", "Sample probe needle", "Fluidics", 3200), ("BLT-10", "Drive belt", "Mechanical", 420),
    ("CMP-11", "Compressor unit", "Cooling", 15600), ("GSK-12", "Autoclave door gasket", "Mechanical", 880),
    ("CAL-13", "Calibration standard kit", "Consumable", 5200), ("RGT-14", "Reagent dispenser nozzle", "Fluidics", 1150),
    ("FAN-15", "Cooling fan module", "Cooling", 640), ("LCD-16", "Display panel", "Electronics", 5900),
    ("KEY-17", "Membrane keypad", "Electronics", 1300), ("BAT-18", "Backup battery pack", "Electronics", 2400),
    ("ORG-19", "O-ring set", "Mechanical", 180), ("XTB-20", "X-ray tube", "Imaging", 96000),
    ("TRN-21", "Transducer probe", "Imaging", 41000), ("FLW-22", "Flow cell", "Optics", 8800),
    ("WST-23", "Waste pump", "Fluidics", 2900), ("SFT-24", "Safety interlock switch", "Electronics", 760),
    ("LAS-25", "Laser diode module", "Optics", 12800), ("MTR-26", "Stepper motor", "Mechanical", 4600),
    ("NET-27", "Network interface board", "Electronics", 9200), ("UPS-28", "Online UPS module", "Power", 22400),
    ("RCK-29", "Sample rack assembly", "Mechanical", 3600), ("PMP-30", "Vacuum pump", "Fluidics", 11900),
]

ISSUES = [
    "Reagent aspiration failure", "Sample tray jammed", "Calibration drift beyond tolerance",
    "Cooling unit not holding temperature", "Display unresponsive", "Abnormal rotor noise",
    "Power module tripping", "QC results outside accepted range", "Barcode reader not detecting samples",
    "Intermittent communication with LIS", "Leak detected in fluidics path", "Startup self-test failed",
]


def rdate(start: date, end: date) -> date:
    if end <= start:
        return start
    return start + timedelta(days=random.randrange((end - start).days + 1))


def hash_pw(password: str, salt: str) -> str:
    return hashlib.pbkdf2_hmac("sha256", password.encode(), salt.encode(), PASSWORD_ITERATIONS).hex()


def add_user(conn: sqlite3.Connection, row: tuple, branch_id: int = 1) -> int:
    username, name, role, portal, department, designation = row
    salt = secrets.token_hex(16)
    cur = conn.execute(
        """INSERT INTO users
        (tenant_id,branch_id,username,pass_salt,pass_hash,password_algo,password_iterations,
         full_name,role,portal,department,designation)
        VALUES (1,?,?,?,?,?,?,?,?,?,?,?)""",
        (branch_id, username, salt, hash_pw("demo123", salt), "pbkdf2_sha256",
         PASSWORD_ITERATIONS, name, role, portal, department, designation),
    )
    return cur.lastrowid


def seed_clinical(conn: sqlite3.Connection) -> None:
    """Add the doctor and reception logins with two sample prescriptions."""
    ids = {row[0]: add_user(conn, row) for row in CLINICAL_USERS}
    doctor_id = ids["dr.ananya.sharma"]
    for number, sample in enumerate(SAMPLE_PRESCRIPTIONS, start=1):
        issued_day = sample["issued_on"][:10].replace("-", "")
        cur = conn.execute(
            """INSERT INTO prescriptions
               (prescription_no,patient_name,patient_age,patient_sex,patient_phone,
                symptoms,diagnosis,advice,doctor_id,issued_on)
               VALUES (?,?,?,?,?,?,?,?,?,?)""",
            (f"RX-{issued_day}-{number:05d}", *sample["patient"], sample["symptoms"],
             sample["diagnosis"], sample["advice"], doctor_id, sample["issued_on"]),
        )
        conn.executemany(
            """INSERT INTO prescription_medicines
               (prescription_id,line_no,medicine_name,strength,dosage,duration,instructions)
               VALUES (?,?,?,?,?,?,?)""",
            [(cur.lastrowid, line, *medicine) for line, medicine in enumerate(sample["medicines"], start=1)],
        )


def main() -> None:
    DB.parent.mkdir(parents=True, exist_ok=True)
    conn = sqlite3.connect(DB)
    conn.execute("PRAGMA foreign_keys=OFF")
    for view in OPS_VIEWS:
        conn.execute(f"DROP VIEW IF EXISTS {view}")
    for table in OPS_TABLES:
        conn.execute(f"DROP TABLE IF EXISTS {table}")
    conn.execute("PRAGMA foreign_keys=ON")
    conn.executescript(SCHEMA.read_text(encoding="utf-8"))

    # SaaS tenants, branches, warehouses and OEM partners.
    conn.executemany("INSERT INTO tenants(code,name,plan,status,created_on) VALUES (?,?,?,?,?)", [
        ("RELIABLE-IN", "Reliable Diagnostics India", "enterprise", "active", "2020-01-15"),
        ("NORTHLAB", "NorthLab Equipment Services", "growth", "active", "2024-04-01"),
        ("DEMO-SBX", "Medtrova Demonstration Sandbox", "sandbox", "active", "2026-01-01"),
    ])
    branches = [
        (1, "HQ-JAI", "Jaipur Headquarters", "Jaipur", "Rajasthan", 1),
        (1, "NCR", "NCR Regional Office", "Gurugram", "Haryana", 1),
        (1, "WEST", "West India Service Hub", "Mumbai", "Maharashtra", 1),
        (1, "SOUTH", "South India Service Hub", "Bengaluru", "Karnataka", 1),
        (1, "CENTRAL", "Central India Branch", "Indore", "Madhya Pradesh", 1),
        (1, "EAST", "East India Branch", "Kolkata", "West Bengal", 1),
    ]
    conn.executemany("INSERT INTO branches(tenant_id,code,name,city,state,active) VALUES (?,?,?,?,?,?)", branches)
    for vendor in VENDORS:
        conn.execute("""INSERT INTO vendors(tenant_id,vendor_no,name,vendor_type,city,lead_time_days,quality_rating)
                        VALUES (1,?,?,?,?,?,?)""", vendor)

    # Permission catalogue and role grants.
    for code, name, portal in ROLE_DEFS:
        conn.execute("INSERT INTO roles(code,name,portal) VALUES (?,?,?)", (code, name, portal))
    for row in PERMISSIONS:
        conn.execute("INSERT INTO permissions(code,resource,action,description) VALUES (?,?,?,?)", row)
    role_ids = dict(conn.execute("SELECT code,role_id FROM roles"))
    permission_ids = dict(conn.execute("SELECT code,permission_id FROM permissions"))
    for role, grants in ROLE_GRANTS.items():
        codes = permission_ids if "*" in grants else grants
        conn.executemany("INSERT INTO role_permissions(role_id,permission_id) VALUES (?,?)",
                         [(role_ids[role], permission_ids[code]) for code in codes])

    # 125 employees/users including portal identities.
    demo_ids = {row[0]: add_user(conn, row, (idx % 6) + 1) for idx, row in enumerate(DEMO_USERS)}
    first = ["Aarav", "Aditi", "Akash", "Ananya", "Deepak", "Diya", "Gaurav", "Isha", "Kabir", "Kavya",
             "Manish", "Meera", "Mohan", "Naina", "Neeraj", "Pooja", "Raghav", "Riya", "Rohan", "Sanjay",
             "Shreya", "Tanvi", "Varun", "Yash"]
    last = ["Agarwal", "Bansal", "Bhat", "Chauhan", "Desai", "Gill", "Gupta", "Jain", "Joshi", "Kapoor",
            "Khanna", "Kulkarni", "Menon", "Nair", "Patel", "Pillai", "Rao", "Saxena", "Shah", "Sharma", "Singh", "Verma"]
    role_pool = (["technician"] * 46 + ["operations"] * 18 + ["sales"] * 20 + ["finance"] * 9 +
                 ["warehouse"] * 12 + ["leadership"] * 5 + ["admin"] * 7)
    for i, role in enumerate(role_pool, start=1):
        name = f"{random.choice(first)} {random.choice(last)}"
        username = f"employee.{i:03d}"
        department = {"technician": "Field Service", "operations": "Operations", "sales": "Sales",
                      "finance": "Finance", "warehouse": "Supply Chain", "leadership": "Leadership",
                      "admin": "Administration"}[role]
        add_user(conn, (username, name, role, "employee", department, role.replace("_", " ").title()), (i % 6) + 1)

    # 60 client hospitals and diagnostic centres.
    hospitals = list(HOSPITAL_BASE)
    i = 0
    while len(hospitals) < 60:
        city, state = CITY_STATE[i % len(CITY_STATE)]
        name = f"{HOSPITAL_PREFIX[i % len(HOSPITAL_PREFIX)]} {HOSPITAL_SUFFIX[(i // len(HOSPITAL_PREFIX)) % len(HOSPITAL_SUFFIX)]} {i // 40 + 1}"
        tier = random.choices(["A", "B", "C"], [20, 45, 35])[0]
        hospitals.append((name, city, state, tier))
        i += 1
    for hid, (name, city, state, tier) in enumerate(hospitals, start=1):
        conn.execute("""INSERT INTO hospitals
          (hospital_id,tenant_id,account_no,name,city,state,tier,contact_name,contact_phone,partner_since,nps_score,risk_score)
          VALUES (?,?,?,?,?,?,?,?,?,?,?,?)""",
          (hid, 1, f"CLI-{hid:04d}", name, city, state, tier, f"Dr. {random.choice(last)}",
           f"+91 9{random.randrange(10**8, 10**9)}", rdate(date(2018, 1, 1), date(2025, 6, 1)).isoformat(),
           random.randrange(5, 11), random.randrange(8, 78)))
    conn.execute("UPDATE users SET hospital_id=1 WHERE username='hospital.portal'")
    conn.execute("UPDATE users SET vendor_id=1 WHERE username='reliable.partner'")

    for mid, row in enumerate(MODELS, start=1):
        conn.execute("INSERT INTO equipment_models VALUES (?,?,?,?,?,?,?,?)", (mid, *row))

    # CRM pipeline with genuine weighted-value semantics.
    sales_ids = [r[0] for r in conn.execute("SELECT user_id FROM users WHERE role='sales'")]
    stages = [("qualified", 20), ("discovery", 35), ("proposal", 55), ("negotiation", 75), ("won", 100), ("lost", 0)]
    for lead_id in range(1, 281):
        stage, probability = random.choices(stages, [20, 18, 24, 18, 14, 6])[0]
        created = rdate(date(2024, 1, 1), TODAY)
        conn.execute("""INSERT INTO leads VALUES (?,?,?,?,?,?,?,?,?,?)""",
          (lead_id, 1, f"{random.choice(HOSPITAL_PREFIX)} Healthcare Group {lead_id}",
           random.choice(["Referral", "OEM", "Website", "Conference", "Tender"]), stage,
           random.randrange(250_000, 12_000_000), probability, random.choice(sales_ids),
           (TODAY + timedelta(days=random.randrange(1, 45))).isoformat(), created.isoformat()))

    # Quote -> order -> invoice -> payment; installed orders generate assets.
    asset_id = 0
    for order_id in range(1, 651):
        hid = random.randrange(1, 61)
        ordered = rdate(date(2021, 1, 1), TODAY - timedelta(days=4))
        age = (TODAY - ordered).days
        if age > 150:
            status = random.choices(["closed", "installed", "cancelled"], [72, 22, 6])[0]
        elif age > 45:
            status = random.choices(["installed", "shipped", "confirmed", "cancelled"], [48, 22, 24, 6])[0]
        else:
            status = random.choices(["quote", "confirmed", "shipped"], [35, 42, 23])[0]
        line_count = random.choices([1, 2, 3, 4], [38, 34, 20, 8])[0]
        lines, total = [], 0
        for _ in range(line_count):
            mid = random.randrange(1, len(MODELS) + 1)
            qty = random.choices([1, 2, 3], [72, 23, 5])[0]
            unit = round(MODELS[mid - 1][5] * random.uniform(0.90, 1.0), 0)
            lines.append((mid, qty, unit))
            total += unit * qty
        conn.execute("INSERT INTO orders VALUES (?,?,?,?,?)", (order_id, hid, status, ordered.isoformat(), total))
        for mid, qty, unit in lines:
            conn.execute("INSERT INTO order_items(order_id,model_id,qty,unit_price) VALUES (?,?,?,?)", (order_id, mid, qty, unit))
        if status in {"shipped", "installed", "closed"}:
            issued = ordered + timedelta(days=random.randrange(2, 15))
            due = issued + timedelta(days=random.choice([30, 45, 60]))
            paid = None
            if status == "closed" or random.random() < 0.42:
                paid = min(TODAY, issued + timedelta(days=random.randrange(12, 100)))
            cur = conn.execute("INSERT INTO invoices(order_id,invoice_no,amount,issued_on,due_on,paid_on) VALUES (?,?,?,?,?,?)",
                               (order_id, f"INV-{issued.year}-{order_id:05d}", total, issued.isoformat(), due.isoformat(),
                                paid.isoformat() if paid else None))
            if paid:
                conn.execute("INSERT INTO payments(invoice_id,amount,received_on,method,reference_no) VALUES (?,?,?,?,?)",
                             (cur.lastrowid, total, paid.isoformat(), random.choice(["NEFT", "RTGS", "UPI", "Cheque"]), f"UTR{random.randrange(10**9,10**10)}"))
        if status in {"installed", "closed"}:
            installed = min(TODAY - timedelta(days=1), ordered + timedelta(days=random.randrange(16, 60)))
            for mid, qty, _ in lines:
                for _ in range(qty):
                    asset_id += 1
                    status_asset = random.choices(["operational", "under_maintenance", "decommissioned"], [91, 6, 3])[0]
                    health = max(28, min(99, int(random.gauss(87, 12))))
                    risk = round(max(0.01, min(0.96, (100 - health) / 100 + random.uniform(-0.05, 0.12))), 2)
                    last_pm = min(TODAY, installed + timedelta(days=random.randrange(90, max(91, (TODAY-installed).days + 1))))
                    next_pm = last_pm + timedelta(days=random.choice([90, 120, 180]))
                    amc = TODAY + timedelta(days=random.randrange(-240, 540))
                    conn.execute("""INSERT INTO assets
                      (asset_id,serial_no,model_id,hospital_id,installed_on,status,health_score,failure_risk,last_pm_on,next_pm_on,amc_expiry)
                      VALUES (?,?,?,?,?,?,?,?,?,?,?)""",
                      (asset_id, f"{MODELS[mid-1][1]}-{installed.year}-{asset_id:05d}", mid, hid, installed.isoformat(),
                       status_asset, health, risk, last_pm.isoformat(), next_pm.isoformat(), amc.isoformat()))

    # Imported installed base ensures enterprise-scale demo volume.
    while asset_id < 1125:
        asset_id += 1
        mid, hid = random.randrange(1, len(MODELS) + 1), random.randrange(1, 61)
        installed = rdate(date(2019, 1, 1), date(2025, 12, 31))
        health = max(30, min(99, int(random.gauss(84, 14))))
        risk = round(max(0.01, min(0.96, (100 - health) / 100 + random.uniform(-0.05, 0.15))), 2)
        amc = TODAY + timedelta(days=random.randrange(-240, 540))
        conn.execute("""INSERT INTO assets
          (asset_id,serial_no,model_id,hospital_id,installed_on,status,health_score,failure_risk,last_pm_on,next_pm_on,amc_expiry)
          VALUES (?,?,?,?,?,?,?,?,?,?,?)""",
          (asset_id, f"LEG-{MODELS[mid-1][1]}-{asset_id:05d}", mid, hid, installed.isoformat(),
           random.choices(["operational", "under_maintenance", "decommissioned"], [90, 7, 3])[0],
           health, risk, (TODAY-timedelta(days=random.randrange(20,170))).isoformat(),
           (TODAY+timedelta(days=random.randrange(-25,180))).isoformat(), amc.isoformat()))

    # Contracts cover most installed assets, with an explicit renewal pipeline.
    contract_id = 0
    for hid in range(1, 61):
        hospital_assets = [r[0] for r in conn.execute("SELECT asset_id FROM assets WHERE hospital_id=? AND status!='decommissioned'", (hid,))]
        if not hospital_assets:
            continue
        for _ in range(random.choice([1, 2, 2, 3])):
            contract_id += 1
            starts = rdate(date(2023, 1, 1), date(2026, 1, 1))
            ends = starts + timedelta(days=random.choice([365, 730, 1095]))
            status = "active" if starts <= TODAY <= ends else "expired" if ends < TODAY else "pending"
            value = random.randrange(180_000, 2_800_000)
            renewal = max(12, min(96, random.randrange(48, 94) - (18 if status == "expired" else 0)))
            conn.execute("INSERT INTO amc_contracts VALUES (?,?,?,?,?,?,?,?,?)",
                         (contract_id, f"AMC-{starts.year}-{contract_id:04d}", hid, starts.isoformat(), ends.isoformat(),
                          value, status, renewal, round(random.uniform(22, 58), 1)))
            sample = random.sample(hospital_assets, min(len(hospital_assets), random.randrange(2, min(14, len(hospital_assets)) + 1)))
            conn.executemany("INSERT OR IGNORE INTO contract_assets VALUES (?,?)", [(contract_id, aid) for aid in sample])

    tech_ids = [r[0] for r in conn.execute("SELECT user_id FROM users WHERE role='technician'")]
    asset_rows = [tuple(r) for r in conn.execute("SELECT asset_id,installed_on FROM assets")]
    # 3,600 historical service tickets, spanning installation, PM and breakdown.
    for tid in range(1, 3601):
        aid, installed_iso = random.choice(asset_rows)
        installed = date.fromisoformat(installed_iso)
        opened = rdate(max(installed, date(2022, 1, 1)), TODAY - timedelta(days=1))
        ttype = random.choices(["breakdown", "preventive", "installation"], [62, 34, 4])[0]
        priority = random.choices(["critical", "high", "medium", "low"], [12, 31, 39, 18])[0] if ttype == "breakdown" else random.choice(["medium", "low"])
        sla = {"critical": 8, "high": 24, "medium": 48, "low": 72}[priority]
        old = (TODAY - opened).days > 12
        if old or random.random() < 0.72:
            within = random.random() < 0.884
            hours = random.uniform(1.5, sla * 0.86) if within else random.uniform(sla * 1.05, sla * 2.8)
            resolved = datetime.combine(opened, datetime.min.time()) + timedelta(hours=hours)
            status = random.choice(["resolved", "closed"])
            tech = random.choice(tech_ids)
            ftf = 1 if random.random() < 0.82 else 0
            satisfaction = random.choices([3, 4, 5], [10, 38, 52])[0]
        else:
            resolved, ftf, satisfaction = None, None, None
            status = random.choices(["open", "in_progress"], [38, 62])[0]
            tech = random.choice(tech_ids) if status == "in_progress" else None
        issue = (random.choice(ISSUES) if ttype == "breakdown" else
                 "Scheduled preventive maintenance and calibration" if ttype == "preventive" else
                 "Installation, commissioning and operator training")
        conn.execute("""INSERT INTO service_tickets
          (ticket_id,asset_id,type,priority,issue,opened_on,sla_hours,assigned_to,status,resolved_on,first_time_fix,satisfaction_rating)
          VALUES (?,?,?,?,?,?,?,?,?,?,?,?)""",
          (tid, aid, ttype, priority, issue, opened.isoformat(), sla, tech, status,
           resolved.isoformat(timespec="seconds") if resolved else None, ftf, satisfaction))

    # PM schedule: visible backlog and next-quarter capacity planning.
    for sid, (aid,) in enumerate(conn.execute("SELECT asset_id FROM assets WHERE status!='decommissioned'"), start=1):
        due = TODAY + timedelta(days=random.randrange(-35, 150))
        if due < TODAY - timedelta(days=5):
            status = random.choices(["completed", "overdue"], [74, 26])[0]
        else:
            status = "scheduled"
        conn.execute("INSERT INTO pm_schedules VALUES (?,?,?,?,?,?)",
                     (sid, aid, due.isoformat(), status, random.choice(tech_ids),
                      (due + timedelta(days=random.randrange(-4, 8))).isoformat() if status == "completed" else None))

    for wid, (code, name, city, branch_id) in enumerate([
        ("WH-JAI", "Jaipur Central Warehouse", "Jaipur", 1),
        ("WH-NCR", "NCR Spare Parts Hub", "Gurugram", 2),
        ("WH-MUM", "Mumbai Service Stock", "Mumbai", 3),
        ("WH-BLR", "Bengaluru Service Stock", "Bengaluru", 4),
        ("WH-IND", "Indore Regional Stock", "Indore", 5),
    ], start=1):
        conn.execute("INSERT INTO warehouses VALUES (?,?,?,?,?,?,1)", (wid, 1, branch_id, code, name, city))
    for pid, (code, name, category, cost) in enumerate(PARTS, start=1):
        reorder = random.choice([8, 10, 12, 15, 20])
        stock = random.randrange(0, reorder) if random.random() < 0.23 else random.randrange(reorder + 3, reorder * 5)
        conn.execute("INSERT INTO parts VALUES (?,?,?,?,?,?,?)", (pid, code, name, category, stock, reorder, cost))
    for txid in range(1, 2201):
        pid, wid = random.randrange(1, len(PARTS)+1), random.randrange(1, 6)
        tx_type = random.choices(["receipt", "issue", "adjustment", "transfer"], [34, 50, 6, 10])[0]
        qty = random.randrange(1, 8) * (-1 if tx_type == "issue" else 1)
        conn.execute("INSERT INTO inventory_transactions VALUES (?,?,?,?,?,?,?,?,?)",
                     (txid, pid, wid, tx_type, qty, random.choice(["work_order", "purchase_order", "cycle_count"]),
                      random.randrange(1, 3601), rdate(date(2024,1,1), TODAY).isoformat(), random.choice(tech_ids)))
    resolved_breakdowns = [r[0] for r in conn.execute("SELECT ticket_id FROM service_tickets WHERE type='breakdown' AND resolved_on IS NOT NULL")]
    for tid in random.sample(resolved_breakdowns, min(1400, len(resolved_breakdowns))):
        conn.execute("INSERT INTO ticket_parts(ticket_id,part_id,qty) VALUES (?,?,?)",
                     (tid, random.randrange(1, len(PARTS)+1), random.choice([1,1,1,2,3])))

    for poid in range(1, 181):
        ordered = rdate(date(2024,1,1), TODAY)
        conn.execute("INSERT INTO purchase_orders VALUES (?,?,?,?,?,?,?,?)",
                     (poid, f"PO-{ordered.year}-{poid:04d}", random.randrange(1,7), random.randrange(1,6),
                      random.choices(["draft", "approved", "in_transit", "received", "delayed"], [8,16,22,48,6])[0],
                      ordered.isoformat(), (ordered+timedelta(days=random.randrange(5,28))).isoformat(),
                      random.randrange(45_000, 2_400_000)))

    # Feedback, activities, notifications and audit evidence.
    completed = [tuple(r) for r in conn.execute("SELECT ticket_id,asset_id,resolved_on,satisfaction_rating FROM service_tickets WHERE resolved_on IS NOT NULL LIMIT 1200")]
    for fid, (tid, aid, resolved, rating) in enumerate(random.sample(completed, min(720, len(completed))), start=1):
        hid = conn.execute("SELECT hospital_id FROM assets WHERE asset_id=?", (aid,)).fetchone()[0]
        nps = random.choices(range(0,11), [1,1,1,2,2,3,4,6,10,18,22])[0]
        conn.execute("INSERT INTO customer_feedback VALUES (?,?,?,?,?,?,?)",
                     (fid, hid, tid, rating or 4, nps, random.choice(["Quick resolution", "Professional engineer", "Parts took longer than expected", "Good communication", None]), resolved[:10]))
    actors = [r[0] for r in conn.execute("SELECT user_id FROM users WHERE portal='employee' LIMIT 80")]
    activity_templates = [
        ("service_ticket", "work_order_completed", "Work order completed", "Engineer captured resolution and customer sign-off"),
        ("sales_order", "order_approved", "Sales order approved", "Commercial and credit checks passed"),
        ("contract", "renewal_started", "AMC renewal initiated", "Renewal task assigned to account owner"),
        ("machine", "health_alert", "Machine health alert raised", "Failure-risk threshold exceeded"),
        ("invoice", "payment_received", "Payment received", "Receipt allocated to outstanding invoice"),
    ]
    for i in range(1, 241):
        entity_type, event, title, detail = random.choice(activity_templates)
        conn.execute("INSERT INTO activity_timeline VALUES (?,?,?,?,?,?,?,?)",
                     (i, entity_type, random.randrange(1, 650), event, title, detail, random.choice(actors),
                      (datetime(2026,7,2,11,30)-timedelta(minutes=i*37)).isoformat(timespec="minutes")))
    notif_templates = [
        ("critical", "SLA breach risk", "A critical breakdown ticket has less than two hours remaining."),
        ("warning", "AMC renewal due", "A high-value contract enters its 60-day renewal window."),
        ("warning", "Stockout predicted", "Flow cell inventory may run out before the next confirmed receipt."),
        ("info", "Installation accepted", "Client acceptance and commissioning readings are complete."),
        ("success", "Payment received", "A customer payment was matched and allocated automatically."),
    ]
    for i in range(1, 31):
        severity, title, body = notif_templates[(i-1) % len(notif_templates)]
        conn.execute("INSERT INTO notifications VALUES (?,?,?,?,?,?,?,?,?,?)",
                     (i, demo_ids["arjun.mehta"] if i < 12 else None, "employee", severity, title, body,
                      random.choice(["ticket", "contract", "part", "installation", "invoice"]), random.randrange(1,500),
                      (datetime(2026,7,2,11,25)-timedelta(hours=i*3)).isoformat(timespec="minutes"), None if i < 9 else "2026-07-02T11:30"))
    for i in range(1, 301):
        conn.execute("INSERT INTO audit_events VALUES (?,?,?,?,?,?,?)",
                     (i, random.choice(actors), random.choice(["create", "update", "approve", "assign", "export"]),
                      random.choice(["ticket", "asset", "invoice", "contract", "user"]), random.randrange(1,700),
                      json.dumps({"source": "demo", "correlation_id": f"corr-{i:05d}"}),
                      (datetime(2026,7,2,11,30)-timedelta(minutes=i*19)).isoformat(timespec="minutes")))

    # Keep asset operational state aligned with active breakdowns.
    conn.execute("""UPDATE assets SET status='under_maintenance'
                    WHERE asset_id IN (SELECT asset_id FROM service_tickets
                    WHERE type='breakdown' AND status IN ('open','in_progress'))
                    AND status!='decommissioned'""")
    seed_clinical(conn)
    conn.commit()

    checks = {
        "tenants": 3, "branches": 6, "users": 125, "hospitals": 60,
        "vendors": 6, "assets": 1125, "service_tickets": 3600,
    }
    counts = {table: conn.execute(f"SELECT COUNT(*) FROM {table}").fetchone()[0] for table in checks}
    conn.close()
    print("Medtrova Enterprise demo seeded")
    for table, expected in checks.items():
        actual = counts[table]
        print(f"  {table:<20} {actual:>7,}  {'OK' if actual >= expected else 'LOW'}")
    print('  password             "demo123"')


if __name__ == "__main__":
    main()
