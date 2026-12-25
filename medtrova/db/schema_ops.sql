-- Medtrova Enterprise demo schema (SQLite).
-- This is the portable runtime projection of the PostgreSQL OLTP model in
-- db/postgresql/001_oltp_schema.sql. It intentionally contains fewer tables.

PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS tenants (
    tenant_id INTEGER PRIMARY KEY AUTOINCREMENT,
    code TEXT NOT NULL UNIQUE,
    name TEXT NOT NULL,
    plan TEXT NOT NULL DEFAULT 'enterprise',
    status TEXT NOT NULL DEFAULT 'active',
    created_on TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS branches (
    branch_id INTEGER PRIMARY KEY AUTOINCREMENT,
    tenant_id INTEGER NOT NULL REFERENCES tenants(tenant_id),
    code TEXT NOT NULL,
    name TEXT NOT NULL,
    city TEXT NOT NULL,
    state TEXT NOT NULL,
    active INTEGER NOT NULL DEFAULT 1,
    UNIQUE (tenant_id, code)
);

CREATE TABLE IF NOT EXISTS roles (
    role_id INTEGER PRIMARY KEY AUTOINCREMENT,
    code TEXT NOT NULL UNIQUE,
    name TEXT NOT NULL,
    portal TEXT NOT NULL CHECK (portal IN ('employee','client','vendor','super_admin'))
);

CREATE TABLE IF NOT EXISTS permissions (
    permission_id INTEGER PRIMARY KEY AUTOINCREMENT,
    code TEXT NOT NULL UNIQUE,
    resource TEXT NOT NULL,
    action TEXT NOT NULL,
    description TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS role_permissions (
    role_id INTEGER NOT NULL REFERENCES roles(role_id) ON DELETE CASCADE,
    permission_id INTEGER NOT NULL REFERENCES permissions(permission_id) ON DELETE CASCADE,
    PRIMARY KEY (role_id, permission_id)
);

CREATE TABLE IF NOT EXISTS users (
    user_id INTEGER PRIMARY KEY AUTOINCREMENT,
    tenant_id INTEGER REFERENCES tenants(tenant_id),
    branch_id INTEGER REFERENCES branches(branch_id),
    username TEXT NOT NULL UNIQUE,
    pass_salt TEXT NOT NULL,
    pass_hash TEXT NOT NULL,
    password_algo TEXT NOT NULL DEFAULT 'pbkdf2_sha256',
    password_iterations INTEGER NOT NULL DEFAULT 210000,
    full_name TEXT NOT NULL,
    role TEXT NOT NULL,
    portal TEXT NOT NULL DEFAULT 'employee',
    hospital_id INTEGER,
    vendor_id INTEGER,
    department TEXT,
    designation TEXT,
    active INTEGER NOT NULL DEFAULT 1,
    last_login_on TEXT
);

CREATE TABLE IF NOT EXISTS user_permission_overrides (
    user_id INTEGER NOT NULL REFERENCES users(user_id) ON DELETE CASCADE,
    permission_id INTEGER NOT NULL REFERENCES permissions(permission_id),
    effect TEXT NOT NULL CHECK (effect IN ('allow','deny')),
    reason TEXT,
    PRIMARY KEY (user_id, permission_id)
);

CREATE TABLE IF NOT EXISTS hospitals (
    hospital_id INTEGER PRIMARY KEY AUTOINCREMENT,
    tenant_id INTEGER NOT NULL DEFAULT 1 REFERENCES tenants(tenant_id),
    account_no TEXT,
    name TEXT NOT NULL,
    city TEXT NOT NULL,
    state TEXT NOT NULL DEFAULT 'Rajasthan',
    tier TEXT NOT NULL CHECK (tier IN ('A','B','C')),
    contact_name TEXT NOT NULL,
    contact_phone TEXT NOT NULL,
    partner_since TEXT NOT NULL,
    nps_score INTEGER,
    risk_score INTEGER NOT NULL DEFAULT 20
);

CREATE TABLE IF NOT EXISTS vendors (
    vendor_id INTEGER PRIMARY KEY AUTOINCREMENT,
    tenant_id INTEGER NOT NULL REFERENCES tenants(tenant_id),
    vendor_no TEXT NOT NULL,
    name TEXT NOT NULL,
    vendor_type TEXT NOT NULL,
    city TEXT NOT NULL,
    lead_time_days INTEGER NOT NULL,
    quality_rating REAL NOT NULL,
    active INTEGER NOT NULL DEFAULT 1,
    UNIQUE (tenant_id, vendor_no)
);

CREATE TABLE IF NOT EXISTS equipment_models (
    model_id INTEGER PRIMARY KEY AUTOINCREMENT,
    vendor_id INTEGER REFERENCES vendors(vendor_id),
    model_code TEXT NOT NULL UNIQUE,
    name TEXT NOT NULL,
    category TEXT NOT NULL,
    brand TEXT NOT NULL,
    list_price REAL NOT NULL,
    warranty_months INTEGER NOT NULL DEFAULT 12
);

CREATE TABLE IF NOT EXISTS assets (
    asset_id INTEGER PRIMARY KEY AUTOINCREMENT,
    serial_no TEXT NOT NULL UNIQUE,
    model_id INTEGER NOT NULL REFERENCES equipment_models(model_id),
    hospital_id INTEGER NOT NULL REFERENCES hospitals(hospital_id),
    installed_on TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'operational'
      CHECK (status IN ('operational','under_maintenance','decommissioned')),
    health_score INTEGER NOT NULL DEFAULT 90,
    failure_risk REAL NOT NULL DEFAULT 0.05,
    last_pm_on TEXT,
    next_pm_on TEXT,
    amc_expiry TEXT
);

CREATE TABLE IF NOT EXISTS leads (
    lead_id INTEGER PRIMARY KEY AUTOINCREMENT,
    tenant_id INTEGER NOT NULL REFERENCES tenants(tenant_id),
    organization_name TEXT NOT NULL,
    source TEXT NOT NULL,
    stage TEXT NOT NULL,
    estimated_value REAL NOT NULL,
    probability INTEGER NOT NULL,
    owner_user_id INTEGER REFERENCES users(user_id),
    next_action_on TEXT,
    created_on TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS orders (
    order_id INTEGER PRIMARY KEY AUTOINCREMENT,
    hospital_id INTEGER NOT NULL REFERENCES hospitals(hospital_id),
    status TEXT NOT NULL DEFAULT 'quote'
      CHECK (status IN ('quote','confirmed','shipped','installed','closed','cancelled')),
    ordered_on TEXT NOT NULL,
    total_amount REAL NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS order_items (
    item_id INTEGER PRIMARY KEY AUTOINCREMENT,
    order_id INTEGER NOT NULL REFERENCES orders(order_id),
    model_id INTEGER NOT NULL REFERENCES equipment_models(model_id),
    qty INTEGER NOT NULL,
    unit_price REAL NOT NULL
);

CREATE TABLE IF NOT EXISTS invoices (
    invoice_id INTEGER PRIMARY KEY AUTOINCREMENT,
    order_id INTEGER NOT NULL REFERENCES orders(order_id),
    invoice_no TEXT,
    amount REAL NOT NULL,
    issued_on TEXT NOT NULL,
    due_on TEXT NOT NULL,
    paid_on TEXT
);

CREATE TABLE IF NOT EXISTS payments (
    payment_id INTEGER PRIMARY KEY AUTOINCREMENT,
    invoice_id INTEGER NOT NULL REFERENCES invoices(invoice_id),
    amount REAL NOT NULL,
    received_on TEXT NOT NULL,
    method TEXT NOT NULL,
    reference_no TEXT
);

CREATE TABLE IF NOT EXISTS amc_contracts (
    contract_id INTEGER PRIMARY KEY AUTOINCREMENT,
    contract_no TEXT NOT NULL UNIQUE,
    hospital_id INTEGER NOT NULL REFERENCES hospitals(hospital_id),
    starts_on TEXT NOT NULL,
    ends_on TEXT NOT NULL,
    annual_value REAL NOT NULL,
    status TEXT NOT NULL,
    renewal_probability INTEGER NOT NULL,
    margin_pct REAL NOT NULL
);

CREATE TABLE IF NOT EXISTS contract_assets (
    contract_id INTEGER NOT NULL REFERENCES amc_contracts(contract_id),
    asset_id INTEGER NOT NULL REFERENCES assets(asset_id),
    PRIMARY KEY (contract_id, asset_id)
);

CREATE TABLE IF NOT EXISTS pm_schedules (
    pm_schedule_id INTEGER PRIMARY KEY AUTOINCREMENT,
    asset_id INTEGER NOT NULL REFERENCES assets(asset_id),
    due_on TEXT NOT NULL,
    status TEXT NOT NULL,
    assigned_to INTEGER REFERENCES users(user_id),
    completed_on TEXT
);

CREATE TABLE IF NOT EXISTS service_tickets (
    ticket_id INTEGER PRIMARY KEY AUTOINCREMENT,
    asset_id INTEGER NOT NULL REFERENCES assets(asset_id),
    type TEXT NOT NULL CHECK (type IN ('breakdown','preventive','installation')),
    priority TEXT NOT NULL CHECK (priority IN ('critical','high','medium','low')),
    issue TEXT NOT NULL,
    opened_on TEXT NOT NULL,
    sla_hours INTEGER NOT NULL,
    assigned_to INTEGER REFERENCES users(user_id),
    status TEXT NOT NULL DEFAULT 'open'
      CHECK (status IN ('open','in_progress','resolved','closed')),
    resolved_on TEXT,
    first_time_fix INTEGER,
    satisfaction_rating INTEGER
);

CREATE TABLE IF NOT EXISTS warehouses (
    warehouse_id INTEGER PRIMARY KEY AUTOINCREMENT,
    tenant_id INTEGER NOT NULL REFERENCES tenants(tenant_id),
    branch_id INTEGER REFERENCES branches(branch_id),
    code TEXT NOT NULL,
    name TEXT NOT NULL,
    city TEXT NOT NULL,
    active INTEGER NOT NULL DEFAULT 1,
    UNIQUE (tenant_id, code)
);

CREATE TABLE IF NOT EXISTS parts (
    part_id INTEGER PRIMARY KEY AUTOINCREMENT,
    part_code TEXT NOT NULL UNIQUE,
    name TEXT NOT NULL,
    category TEXT NOT NULL,
    stock_qty INTEGER NOT NULL,
    reorder_level INTEGER NOT NULL,
    unit_cost REAL NOT NULL
);

CREATE TABLE IF NOT EXISTS inventory_transactions (
    transaction_id INTEGER PRIMARY KEY AUTOINCREMENT,
    part_id INTEGER NOT NULL REFERENCES parts(part_id),
    warehouse_id INTEGER NOT NULL REFERENCES warehouses(warehouse_id),
    transaction_type TEXT NOT NULL,
    quantity INTEGER NOT NULL,
    reference_type TEXT,
    reference_id INTEGER,
    occurred_on TEXT NOT NULL,
    performed_by INTEGER REFERENCES users(user_id)
);

CREATE TABLE IF NOT EXISTS ticket_parts (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    ticket_id INTEGER NOT NULL REFERENCES service_tickets(ticket_id),
    part_id INTEGER NOT NULL REFERENCES parts(part_id),
    qty INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS purchase_orders (
    purchase_order_id INTEGER PRIMARY KEY AUTOINCREMENT,
    po_no TEXT NOT NULL UNIQUE,
    vendor_id INTEGER NOT NULL REFERENCES vendors(vendor_id),
    warehouse_id INTEGER NOT NULL REFERENCES warehouses(warehouse_id),
    status TEXT NOT NULL,
    ordered_on TEXT NOT NULL,
    expected_on TEXT NOT NULL,
    total_amount REAL NOT NULL
);

CREATE TABLE IF NOT EXISTS customer_feedback (
    feedback_id INTEGER PRIMARY KEY AUTOINCREMENT,
    hospital_id INTEGER NOT NULL REFERENCES hospitals(hospital_id),
    ticket_id INTEGER REFERENCES service_tickets(ticket_id),
    rating INTEGER NOT NULL CHECK (rating BETWEEN 1 AND 5),
    nps_score INTEGER CHECK (nps_score BETWEEN 0 AND 10),
    comment TEXT,
    submitted_on TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS notifications (
    notification_id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER REFERENCES users(user_id),
    portal TEXT,
    severity TEXT NOT NULL,
    title TEXT NOT NULL,
    body TEXT NOT NULL,
    entity_type TEXT,
    entity_id INTEGER,
    created_on TEXT NOT NULL,
    read_on TEXT
);

CREATE TABLE IF NOT EXISTS activity_timeline (
    activity_id INTEGER PRIMARY KEY AUTOINCREMENT,
    entity_type TEXT NOT NULL,
    entity_id INTEGER NOT NULL,
    activity_type TEXT NOT NULL,
    title TEXT NOT NULL,
    detail TEXT,
    actor_user_id INTEGER REFERENCES users(user_id),
    occurred_on TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS audit_events (
    audit_id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER REFERENCES users(user_id),
    action TEXT NOT NULL,
    resource_type TEXT NOT NULL,
    resource_id INTEGER,
    detail TEXT,
    occurred_on TEXT NOT NULL
);

-- Clinical workflow. These records intentionally live outside the BI facts:
-- patient-identifiable prescription data must only be exposed to clinical
-- roles, never through the analytics endpoints.
CREATE TABLE IF NOT EXISTS prescriptions (
    prescription_id INTEGER PRIMARY KEY AUTOINCREMENT,
    prescription_no TEXT UNIQUE,
    patient_name TEXT NOT NULL,
    patient_age INTEGER NOT NULL CHECK (patient_age BETWEEN 0 AND 120),
    patient_sex TEXT NOT NULL CHECK (patient_sex IN ('Male','Female','Other')),
    patient_phone TEXT,
    symptoms TEXT NOT NULL,
    diagnosis TEXT NOT NULL,
    advice TEXT,
    doctor_id INTEGER NOT NULL REFERENCES users(user_id),
    status TEXT NOT NULL DEFAULT 'issued' CHECK (status IN ('issued')),
    visitor_id TEXT,  -- set only in the shared public demo
    issued_on TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS prescription_medicines (
    prescription_medicine_id INTEGER PRIMARY KEY AUTOINCREMENT,
    prescription_id INTEGER NOT NULL REFERENCES prescriptions(prescription_id) ON DELETE CASCADE,
    line_no INTEGER NOT NULL CHECK (line_no > 0),
    medicine_name TEXT NOT NULL,
    strength TEXT NOT NULL,
    dosage TEXT NOT NULL,
    duration TEXT NOT NULL,
    instructions TEXT,
    UNIQUE (prescription_id, line_no)
);

CREATE TABLE IF NOT EXISTS ai_usage (
    day TEXT NOT NULL,
    client TEXT NOT NULL,
    used INTEGER NOT NULL,
    PRIMARY KEY (day, client)
);

CREATE INDEX IF NOT EXISTS ix_assets_hospital ON assets(hospital_id);
CREATE INDEX IF NOT EXISTS ix_tickets_asset ON service_tickets(asset_id);
CREATE INDEX IF NOT EXISTS ix_tickets_status ON service_tickets(status, priority);
CREATE INDEX IF NOT EXISTS ix_orders_hospital ON orders(hospital_id);
CREATE INDEX IF NOT EXISTS ix_invoices_order ON invoices(order_id);
CREATE INDEX IF NOT EXISTS ix_contract_renewal ON amc_contracts(status, ends_on);
CREATE INDEX IF NOT EXISTS ix_pm_due ON pm_schedules(status, due_on);
CREATE INDEX IF NOT EXISTS ix_activity_entity ON activity_timeline(entity_type, entity_id, occurred_on);
CREATE INDEX IF NOT EXISTS ix_prescriptions_doctor ON prescriptions(doctor_id, issued_on DESC);
CREATE INDEX IF NOT EXISTS ix_prescription_medicines_prescription ON prescription_medicines(prescription_id, line_no);

CREATE VIEW IF NOT EXISTS v_ops_revenue_monthly AS
SELECT substr(issued_on, 1, 7) AS ym,
       ROUND(SUM(amount), 0) AS billed,
       ROUND(SUM(CASE WHEN paid_on IS NOT NULL THEN amount END), 0) AS collected
FROM invoices GROUP BY ym ORDER BY ym;

CREATE VIEW IF NOT EXISTS v_sla_monthly AS
SELECT substr(opened_on, 1, 7) AS ym, COUNT(*) AS tickets,
       ROUND(100.0 * SUM(CASE WHEN resolved_on IS NOT NULL
         AND (julianday(resolved_on)-julianday(opened_on))*24 <= sla_hours
         THEN 1 ELSE 0 END) / COUNT(*), 1) AS sla_pct
FROM service_tickets WHERE status IN ('resolved','closed')
GROUP BY ym ORDER BY ym;

CREATE VIEW IF NOT EXISTS v_engineer_productivity AS
SELECT u.user_id, u.full_name,
       COUNT(t.ticket_id) AS resolved_tickets,
       ROUND(AVG((julianday(t.resolved_on)-julianday(t.opened_on))*24),1) AS avg_resolution_hours,
       ROUND(100.0*AVG(COALESCE(t.first_time_fix,0)),1) AS first_time_fix_pct
FROM users u LEFT JOIN service_tickets t ON t.assigned_to=u.user_id AND t.resolved_on IS NOT NULL
WHERE u.role='technician' GROUP BY u.user_id, u.full_name;
