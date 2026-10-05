/**
 * PostgreSQL DDL equivalent to {@link SCHEMA_SQL} / {@link SCHEMA_MIGRATIONS} (SQLite).
 * Use for server-side or managed Postgres; apply via `npm run db:apply-practice-postgres-schema`
 * or your migration runner. Column names match the SQLite adapter for a straightforward port.
 */

export const POSTGRES_SCHEMA_SQL = `
CREATE TABLE IF NOT EXISTS patients (
  id SERIAL PRIMARY KEY,
  first_name TEXT NOT NULL,
  last_name TEXT NOT NULL,
  date_of_birth TEXT,
  address TEXT,
  city TEXT,
  postal_code TEXT,
  phone TEXT,
  email TEXT,
  social_security_number TEXT,
  doctolib_id TEXT,
  notes TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS billing_sessions (
  id SERIAL PRIMARY KEY,
  patient_id INTEGER NOT NULL REFERENCES patients(id) ON DELETE CASCADE,
  date TEXT NOT NULL,
  duration INTEGER NOT NULL,
  price DOUBLE PRECISION NOT NULL,
  quantity INTEGER,
  notes TEXT,
  payment_status TEXT,
  payment_method TEXT,
  paid_at TEXT,
  cancelled SMALLINT DEFAULT 0,
  no_show SMALLINT DEFAULT 0,
  doctolib_appointment_id TEXT,
  import_keep INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS practitioner (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  name TEXT,
  title TEXT,
  address TEXT,
  city TEXT,
  postal_code TEXT,
  phone TEXT,
  email TEXT,
  siret TEXT,
  adeli TEXT,
  signature_path TEXT,
  updated_at TEXT
);

CREATE TABLE IF NOT EXISTS invoices (
  id SERIAL PRIMARY KEY,
  patient_id INTEGER,
  patient_name TEXT,
  manual_recipient TEXT,
  recipient_top_info_segments TEXT,
  sessions TEXT NOT NULL,
  total_amount DOUBLE PRECISION NOT NULL,
  total_duration INTEGER NOT NULL,
  period_start TEXT,
  period_end TEXT,
  created_at TEXT NOT NULL,
  saved_path TEXT,
  payment_status TEXT,
  payment_method TEXT,
  paid_at TEXT,
  invoice_identifier TEXT
);

CREATE TABLE IF NOT EXISTS quotes (
  id SERIAL PRIMARY KEY,
  patient_id INTEGER,
  patient_name TEXT,
  manual_recipient TEXT,
  sessions TEXT NOT NULL,
  total_amount DOUBLE PRECISION NOT NULL,
  total_duration INTEGER NOT NULL,
  created_at TEXT NOT NULL,
  saved_path TEXT,
  quote_validity_days INTEGER,
  payment_conditions TEXT,
  quote_identifier TEXT
);

CREATE TABLE IF NOT EXISTS meta (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS audit_log (
  id SERIAL PRIMARY KEY,
  timestamp TEXT NOT NULL,
  action TEXT NOT NULL,
  entity_type TEXT NOT NULL,
  entity_id INTEGER,
  details TEXT,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS sync_changes (
  id SERIAL PRIMARY KEY,
  entity_type TEXT NOT NULL,
  entity_id TEXT NOT NULL,
  operation TEXT NOT NULL,
  payload TEXT,
  base_updated_at TEXT,
  occurred_at TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending',
  attempt_count INTEGER NOT NULL DEFAULT 0,
  last_error TEXT
);

CREATE TABLE IF NOT EXISTS calendar_event_mappings (
  id SERIAL PRIMARY KEY,
  appointment_id INTEGER NOT NULL,
  provider TEXT NOT NULL,
  remote_event_id TEXT NOT NULL,
  synced_at TEXT NOT NULL,
  UNIQUE(appointment_id, provider)
);

CREATE INDEX IF NOT EXISTS idx_billing_sessions_patient_id ON billing_sessions(patient_id);
CREATE INDEX IF NOT EXISTS idx_billing_sessions_date ON billing_sessions(date);
CREATE INDEX IF NOT EXISTS idx_invoices_created_at ON invoices(created_at);
CREATE INDEX IF NOT EXISTS idx_quotes_created_at ON quotes(created_at);
CREATE INDEX IF NOT EXISTS idx_audit_log_timestamp ON audit_log(timestamp);
CREATE INDEX IF NOT EXISTS idx_audit_log_entity ON audit_log(entity_type, entity_id);
CREATE INDEX IF NOT EXISTS idx_sync_changes_status_occurred ON sync_changes(status, occurred_at);
CREATE TABLE IF NOT EXISTS reminder_rules (
  id SERIAL PRIMARY KEY,
  is_enabled SMALLINT NOT NULL DEFAULT 1,
  minutes_before_appointment INTEGER NOT NULL,
  channel TEXT NOT NULL,
  template_kind TEXT NOT NULL DEFAULT 'generic',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS reminder_delivery_log (
  id SERIAL PRIMARY KEY,
  appointment_id INTEGER NOT NULL,
  reminder_rule_id INTEGER NOT NULL,
  channel TEXT NOT NULL,
  recipient TEXT NOT NULL,
  scheduled_for TEXT NOT NULL,
  sent_at TEXT NOT NULL,
  status TEXT NOT NULL,
  error_message TEXT,
  created_at TEXT NOT NULL,
  UNIQUE(appointment_id, reminder_rule_id, scheduled_for)
);

CREATE INDEX IF NOT EXISTS idx_calendar_event_mappings_appointment_provider
  ON calendar_event_mappings(appointment_id, provider);
CREATE INDEX IF NOT EXISTS idx_reminder_rules_enabled_offset
  ON reminder_rules(is_enabled, minutes_before_appointment);
CREATE INDEX IF NOT EXISTS idx_reminder_delivery_log_appointment_rule
  ON reminder_delivery_log(appointment_id, reminder_rule_id, scheduled_for);
`;

export const POSTGRES_SCHEMA_MIGRATIONS: readonly string[] = [
  `ALTER TABLE patients ADD COLUMN IF NOT EXISTS consent_given_at TEXT`,
  `ALTER TABLE invoices ADD COLUMN IF NOT EXISTS recipient_display_fields TEXT`,
  `ALTER TABLE quotes ADD COLUMN IF NOT EXISTS recipient_display_fields TEXT`,
  `ALTER TABLE billing_sessions ADD COLUMN IF NOT EXISTS no_show SMALLINT DEFAULT 0`,
  `ALTER TABLE billing_sessions ADD COLUMN IF NOT EXISTS doctolib_appointment_id TEXT`,
  `ALTER TABLE billing_sessions ADD COLUMN IF NOT EXISTS import_keep INTEGER NOT NULL DEFAULT 0`,
  `CREATE UNIQUE INDEX IF NOT EXISTS idx_billing_sessions_doctolib_appointment_id
    ON billing_sessions (doctolib_appointment_id)
    WHERE doctolib_appointment_id IS NOT NULL`,
  `CREATE TABLE IF NOT EXISTS reminder_rules (
    id SERIAL PRIMARY KEY,
    is_enabled SMALLINT NOT NULL DEFAULT 1,
    minutes_before_appointment INTEGER NOT NULL,
    channel TEXT NOT NULL,
    template_kind TEXT NOT NULL DEFAULT 'generic',
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS reminder_delivery_log (
    id SERIAL PRIMARY KEY,
    appointment_id INTEGER NOT NULL,
    reminder_rule_id INTEGER NOT NULL,
    channel TEXT NOT NULL,
    recipient TEXT NOT NULL,
    scheduled_for TEXT NOT NULL,
    sent_at TEXT NOT NULL,
    status TEXT NOT NULL,
    error_message TEXT,
    created_at TEXT NOT NULL,
    UNIQUE(appointment_id, reminder_rule_id, scheduled_for)
  )`,
  `CREATE INDEX IF NOT EXISTS idx_reminder_rules_enabled_offset
    ON reminder_rules(is_enabled, minutes_before_appointment)`,
  `CREATE INDEX IF NOT EXISTS idx_reminder_delivery_log_appointment_rule
    ON reminder_delivery_log(appointment_id, reminder_rule_id, scheduled_for)`,
];
