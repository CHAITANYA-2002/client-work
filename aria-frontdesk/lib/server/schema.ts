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
  "slot_locks", "messages", "conversations", "offers", "waitlist", "events", "unanswered", "appointments", "patients", "services", "providers",
] as const;
