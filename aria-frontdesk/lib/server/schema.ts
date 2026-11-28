/**
 * Every table carries `ws` (workspace): one clinic, or one client's demo.
 * Appointment times are clinic wall-clock (day + minutes); event times are
 * epoch milliseconds on the workspace clock.
 */
export const SCHEMA: string[] = [
  `CREATE TABLE IF NOT EXISTS workspaces (
    slug TEXT PRIMARY KEY,
    config JSONB NOT NULL,
    clock_offset BIGINT NOT NULL DEFAULT 0,
    is_preset BOOLEAN NOT NULL DEFAULT FALSE,
    created_at BIGINT NOT NULL,
    last_active BIGINT NOT NULL DEFAULT 0,
    last_tick BIGINT NOT NULL DEFAULT 0,
    batch_day TEXT NOT NULL DEFAULT ''
  )`,
  `CREATE TABLE IF NOT EXISTS staff (
    id TEXT NOT NULL, ws TEXT NOT NULL, name TEXT NOT NULL, role TEXT NOT NULL,
    provider_id TEXT, pin_hash TEXT NOT NULL,
    PRIMARY KEY (ws, id)
  )`,
  `CREATE TABLE IF NOT EXISTS services (
    id TEXT NOT NULL, ws TEXT NOT NULL, pos INT NOT NULL DEFAULT 0, data JSONB NOT NULL,
    PRIMARY KEY (ws, id)
  )`,
  `CREATE TABLE IF NOT EXISTS providers (
    id TEXT NOT NULL, ws TEXT NOT NULL, pos INT NOT NULL DEFAULT 0, data JSONB NOT NULL,
    PRIMARY KEY (ws, id)
  )`,
  `CREATE TABLE IF NOT EXISTS patients (
    id TEXT NOT NULL, ws TEXT NOT NULL,
    name TEXT NOT NULL, phone TEXT NOT NULL DEFAULT '', phone_key TEXT NOT NULL DEFAULT '', email TEXT NOT NULL DEFAULT '',
    status TEXT NOT NULL DEFAULT 'active', source TEXT NOT NULL DEFAULT '', interest TEXT,
    notes TEXT NOT NULL DEFAULT '', opted_out BOOLEAN NOT NULL DEFAULT FALSE,
    last_outreach BIGINT NOT NULL DEFAULT 0, created_at BIGINT NOT NULL,
    PRIMARY KEY (ws, id)
  )`,
  `CREATE UNIQUE INDEX IF NOT EXISTS patients_phone ON patients (ws, phone_key) WHERE phone_key <> ''`,
  `CREATE TABLE IF NOT EXISTS appointments (
    id TEXT NOT NULL, ws TEXT NOT NULL, code TEXT NOT NULL, token TEXT NOT NULL UNIQUE,
    patient_id TEXT NOT NULL, service_id TEXT NOT NULL, provider_id TEXT NOT NULL,
    day TEXT NOT NULL, start_min INT NOT NULL, end_min INT NOT NULL,
    status TEXT NOT NULL DEFAULT 'booked', source TEXT NOT NULL, channel TEXT NOT NULL DEFAULT 'web',
    by_aria BOOLEAN NOT NULL DEFAULT FALSE, after_hours BOOLEAN NOT NULL DEFAULT FALSE,
    price INT NOT NULL DEFAULT 0, note TEXT NOT NULL DEFAULT '',
    reminded24 BOOLEAN NOT NULL DEFAULT FALSE, reminded2 BOOLEAN NOT NULL DEFAULT FALSE,
    reviewed BOOLEAN NOT NULL DEFAULT FALSE, recalled BOOLEAN NOT NULL DEFAULT FALSE,
    saved BOOLEAN NOT NULL DEFAULT FALSE, rating INT,
    created_at BIGINT NOT NULL, updated_at BIGINT NOT NULL,
    PRIMARY KEY (ws, id)
  )`,
  `CREATE UNIQUE INDEX IF NOT EXISTS appointments_code ON appointments (ws, code)`,
  `CREATE INDEX IF NOT EXISTS appointments_day ON appointments (ws, day)`,
  `CREATE INDEX IF NOT EXISTS appointments_patient ON appointments (ws, patient_id)`,
  // One row per occupied 15-minute cell. The primary key makes a double booking impossible.
  `ALTER TABLE appointments ADD COLUMN IF NOT EXISTS reminded_at BIGINT NOT NULL DEFAULT 0`,
  `ALTER TABLE appointments ADD COLUMN IF NOT EXISTS calls INT NOT NULL DEFAULT 0`,
  `ALTER TABLE appointments ADD COLUMN IF NOT EXISTS called_at_ms BIGINT NOT NULL DEFAULT 0`,
  `ALTER TABLE appointments ADD COLUMN IF NOT EXISTS token_no INT`,
  `ALTER TABLE appointments ADD COLUMN IF NOT EXISTS checkin_at BIGINT NOT NULL DEFAULT 0`,
  `ALTER TABLE appointments ADD COLUMN IF NOT EXISTS room_at BIGINT NOT NULL DEFAULT 0`,
  `ALTER TABLE appointments ADD COLUMN IF NOT EXISTS via TEXT NOT NULL DEFAULT 'direct'`,
  `CREATE UNIQUE INDEX IF NOT EXISTS appointments_token_no ON appointments (ws, day, token_no) WHERE token_no IS NOT NULL`,
  `CREATE TABLE IF NOT EXISTS slot_locks (
    ws TEXT NOT NULL, provider_id TEXT NOT NULL, day TEXT NOT NULL, cell INT NOT NULL, appt_id TEXT NOT NULL,
    PRIMARY KEY (ws, provider_id, day, cell)
  )`,
  `CREATE INDEX IF NOT EXISTS slot_locks_appt ON slot_locks (ws, appt_id)`,
  `CREATE TABLE IF NOT EXISTS conversations (
    id TEXT NOT NULL, ws TEXT NOT NULL, patient_id TEXT, channel TEXT NOT NULL,
    visitor TEXT, state JSONB NOT NULL, ai_on BOOLEAN NOT NULL DEFAULT TRUE,
    status TEXT NOT NULL DEFAULT 'open', reason TEXT NOT NULL DEFAULT '', urgent BOOLEAN NOT NULL DEFAULT FALSE,
    unread INT NOT NULL DEFAULT 0, campaign TEXT NOT NULL DEFAULT '',
    created_at BIGINT NOT NULL, last_at BIGINT NOT NULL,
    PRIMARY KEY (ws, id)
  )`,
  `ALTER TABLE conversations ADD COLUMN IF NOT EXISTS busy_until BIGINT NOT NULL DEFAULT 0`,
  `CREATE INDEX IF NOT EXISTS conversations_last ON conversations (ws, last_at DESC)`,
  `CREATE UNIQUE INDEX IF NOT EXISTS conversations_visitor ON conversations (ws, visitor) WHERE visitor IS NOT NULL`,
  `ALTER TABLE conversations ADD COLUMN IF NOT EXISTS via TEXT NOT NULL DEFAULT 'direct'`,
  `CREATE TABLE IF NOT EXISTS calls (
    id TEXT NOT NULL, ws TEXT NOT NULL, patient_id TEXT, conv_id TEXT, appt_id TEXT,
    direction TEXT NOT NULL, purpose TEXT NOT NULL, via TEXT NOT NULL, status TEXT NOT NULL,
    outcome TEXT NOT NULL DEFAULT '', ring_until BIGINT NOT NULL DEFAULT 0,
    started_at BIGINT NOT NULL, ended_at BIGINT NOT NULL DEFAULT 0,
    PRIMARY KEY (ws, id)
  )`,
  `CREATE INDEX IF NOT EXISTS calls_ws ON calls (ws, started_at DESC)`,
  `CREATE TABLE IF NOT EXISTS records (
    id TEXT NOT NULL, ws TEXT NOT NULL, patient_id TEXT NOT NULL, appt_id TEXT NOT NULL, provider_id TEXT NOT NULL, day TEXT NOT NULL,
    data JSONB NOT NULL, created_at BIGINT NOT NULL, updated_at BIGINT NOT NULL,
    PRIMARY KEY (ws, id)
  )`,
  `CREATE UNIQUE INDEX IF NOT EXISTS records_appt ON records (ws, appt_id)`,
  `CREATE TABLE IF NOT EXISTS invoices (
    id TEXT NOT NULL, ws TEXT NOT NULL, number TEXT NOT NULL, patient_id TEXT NOT NULL, appt_id TEXT, day TEXT NOT NULL,
    items JSONB NOT NULL, discount INT NOT NULL DEFAULT 0, tax INT NOT NULL DEFAULT 0, total INT NOT NULL, paid INT NOT NULL DEFAULT 0,
    void BOOLEAN NOT NULL DEFAULT FALSE, created_at BIGINT NOT NULL,
    PRIMARY KEY (ws, id)
  )`,
  `CREATE UNIQUE INDEX IF NOT EXISTS invoices_no ON invoices (ws, number)`,
  `CREATE INDEX IF NOT EXISTS invoices_day ON invoices (ws, day)`,
  `CREATE UNIQUE INDEX IF NOT EXISTS invoices_one_per_visit ON invoices (ws, appt_id) WHERE appt_id IS NOT NULL AND void = FALSE`,
  `CREATE TABLE IF NOT EXISTS payments (
    id TEXT NOT NULL, ws TEXT NOT NULL, invoice_id TEXT NOT NULL, amount INT NOT NULL, method TEXT NOT NULL, day TEXT NOT NULL,
    by_name TEXT NOT NULL DEFAULT '', created_at BIGINT NOT NULL,
    PRIMARY KEY (ws, id)
  )`,
  `CREATE INDEX IF NOT EXISTS payments_day ON payments (ws, day)`,
  `CREATE TABLE IF NOT EXISTS packages (
    id TEXT NOT NULL, ws TEXT NOT NULL, patient_id TEXT NOT NULL, service_id TEXT NOT NULL, total INT NOT NULL, used INT NOT NULL DEFAULT 0,
    created_at BIGINT NOT NULL,
    PRIMARY KEY (ws, id)
  )`,
  `CREATE TABLE IF NOT EXISTS stock (
    id TEXT NOT NULL, ws TEXT NOT NULL, name TEXT NOT NULL, unit TEXT NOT NULL, qty INT NOT NULL, min_qty INT NOT NULL,
    expiry TEXT NOT NULL DEFAULT '', updated_at BIGINT NOT NULL,
    PRIMARY KEY (ws, id)
  )`,
  `CREATE TABLE IF NOT EXISTS expenses (
    id TEXT NOT NULL, ws TEXT NOT NULL, day TEXT NOT NULL, category TEXT NOT NULL, note TEXT NOT NULL DEFAULT '', amount INT NOT NULL,
    method TEXT NOT NULL, by_name TEXT NOT NULL DEFAULT '', created_at BIGINT NOT NULL,
    PRIMARY KEY (ws, id)
  )`,
  `CREATE TABLE IF NOT EXISTS tasks (
    id TEXT NOT NULL, ws TEXT NOT NULL, title TEXT NOT NULL, who TEXT NOT NULL, due TEXT NOT NULL, done BOOLEAN NOT NULL DEFAULT FALSE, created_at BIGINT NOT NULL,
    PRIMARY KEY (ws, id)
  )`,
  `CREATE TABLE IF NOT EXISTS cases (
    id TEXT NOT NULL, ws TEXT NOT NULL, pos INT NOT NULL DEFAULT 0, data JSONB NOT NULL, before_img TEXT NOT NULL DEFAULT '', after_img TEXT NOT NULL DEFAULT '',
    published BOOLEAN NOT NULL DEFAULT TRUE, created_at BIGINT NOT NULL,
    PRIMARY KEY (ws, id)
  )`,
  `CREATE TABLE IF NOT EXISTS testimonials (
    id TEXT NOT NULL, ws TEXT NOT NULL, name TEXT NOT NULL, body TEXT NOT NULL, body_dv TEXT NOT NULL DEFAULT '', rating INT NOT NULL, service_id TEXT,
    source TEXT NOT NULL DEFAULT 'visit', published BOOLEAN NOT NULL DEFAULT FALSE, created_at BIGINT NOT NULL,
    PRIMARY KEY (ws, id)
  )`,
  `CREATE TABLE IF NOT EXISTS messages (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY, ws TEXT NOT NULL, conv_id TEXT NOT NULL,
    author TEXT NOT NULL, body TEXT NOT NULL, meta JSONB NOT NULL DEFAULT '{}', created_at BIGINT NOT NULL
  )`,
  `CREATE INDEX IF NOT EXISTS messages_conv ON messages (ws, conv_id, id)`,
  `CREATE TABLE IF NOT EXISTS waitlist (
    id TEXT NOT NULL, ws TEXT NOT NULL, patient_id TEXT NOT NULL, service_id TEXT NOT NULL, day TEXT,
    status TEXT NOT NULL DEFAULT 'waiting', created_at BIGINT NOT NULL,
    PRIMARY KEY (ws, id)
  )`,
  `CREATE TABLE IF NOT EXISTS offers (
    id TEXT NOT NULL, ws TEXT NOT NULL, service_id TEXT NOT NULL, provider_id TEXT NOT NULL,
    day TEXT NOT NULL, start_min INT NOT NULL, end_min INT NOT NULL, price INT NOT NULL DEFAULT 0,
    status TEXT NOT NULL DEFAULT 'open', from_appt TEXT, current_patient TEXT, current_waitlist TEXT,
    offered_at BIGINT NOT NULL DEFAULT 0, tried JSONB NOT NULL DEFAULT '[]', created_at BIGINT NOT NULL,
    PRIMARY KEY (ws, id)
  )`,
  `CREATE TABLE IF NOT EXISTS events (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY, ws TEXT NOT NULL, kind TEXT NOT NULL,
    body TEXT NOT NULL, meta JSONB NOT NULL DEFAULT '{}', amount INT NOT NULL DEFAULT 0, created_at BIGINT NOT NULL
  )`,
  `CREATE INDEX IF NOT EXISTS events_ws ON events (ws, id DESC)`,
  `CREATE TABLE IF NOT EXISTS unanswered (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY, ws TEXT NOT NULL, body TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'new', created_at BIGINT NOT NULL
  )`,
];

/** Everything except workspaces and staff, cleared on a demo reset. */
export const DATA_TABLES = [
  "calls", "records", "payments", "invoices", "packages", "stock", "expenses", "tasks", "cases", "testimonials",
  "slot_locks", "messages", "conversations", "offers", "waitlist", "events", "unanswered", "appointments", "patients", "services", "providers",
] as const;
