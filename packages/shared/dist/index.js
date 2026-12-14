"use strict";
var __defProp = Object.defineProperty;
var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __hasOwnProp = Object.prototype.hasOwnProperty;
var __export = (target, all) => {
  for (var name in all)
    __defProp(target, name, { get: all[name], enumerable: true });
};
var __copyProps = (to, from, except, desc) => {
  if (from && typeof from === "object" || typeof from === "function") {
    for (let key of __getOwnPropNames(from))
      if (!__hasOwnProp.call(to, key) && key !== except)
        __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
  }
  return to;
};
var __toCommonJS = (mod) => __copyProps(__defProp({}, "__esModule", { value: true }), mod);

// src/index.ts
var index_exports = {};
__export(index_exports, {
  CommercialFeatureKey: () => CommercialFeatureKey,
  CommercialPaymentModel: () => CommercialPaymentModel,
  CommercialTier: () => CommercialTier,
  DB_FILENAME: () => DB_FILENAME,
  DEFAULT_RECIPIENT_DISPLAY_FIELDS: () => DEFAULT_RECIPIENT_DISPLAY_FIELDS,
  DEFAULT_RETENTION_SETTINGS: () => DEFAULT_RETENTION_SETTINGS,
  MIN_APP_PASSWORD_LENGTH: () => MIN_APP_PASSWORD_LENGTH,
  POSTGRES_SCHEMA_MIGRATIONS: () => POSTGRES_SCHEMA_MIGRATIONS,
  POSTGRES_SCHEMA_SQL: () => POSTGRES_SCHEMA_SQL,
  PaymentMethod: () => PaymentMethod,
  PaymentStatus: () => PaymentStatus,
  ReminderChannel: () => ReminderChannel,
  SCHEMA_MIGRATIONS: () => SCHEMA_MIGRATIONS,
  SCHEMA_SQL: () => SCHEMA_SQL,
  SYNC_META_KEYS: () => SYNC_META_KEYS,
  SYNC_PROTOCOL_VERSION: () => SYNC_PROTOCOL_VERSION,
  VIEW_FEATURE_REQUIREMENTS: () => VIEW_FEATURE_REQUIREMENTS,
  ViewName: () => ViewName,
  isSessionCountedInRevenue: () => isSessionCountedInRevenue,
  normalizeSessionPayment: () => normalizeSessionPayment,
  normalizeSyncHandshakeResponse: () => normalizeSyncHandshakeResponse,
  paymentFieldsForReimport: () => paymentFieldsForReimport,
  withCancelledSessionUnpaid: () => withCancelledSessionUnpaid
});
module.exports = __toCommonJS(index_exports);

// src/types/billing.ts
var PaymentStatus = {
  UNPAID: "unpaid",
  PAID: "paid"
};
var PaymentMethod = {
  CASH: "cash",
  CREDIT_CARD: "credit_card",
  CHECK: "check",
  BANK_TRANSFER: "bank_transfer",
  OTHER: "other"
};

// src/types/common.ts
var ViewName = {
  PATIENTS: "patients",
  PATIENT_FORM: "patient-form",
  PATIENT_DETAIL: "patient-detail",
  BILLING: "billing",
  QUOTES: "quotes",
  QUOTES_HISTORY: "quotes-history",
  PRACTITIONER: "practitioner",
  INVOICE_HISTORY: "invoice-history",
  APPOINTMENTS: "appointments",
  APPOINTMENT_FORM: "appointment-form",
  SETTINGS: "settings",
  SECURITY: "security",
  BACKUP_RESTORE: "backup-restore",
  EMAIL_CONFIG: "email-config",
  REMINDERS: "reminders",
  MONTHLY_REVENUE: "monthly-revenue",
  GDPR: "gdpr"
};

// src/types/gdpr.ts
var DEFAULT_RETENTION_SETTINGS = {
  enabled: false,
  patientRetentionMonths: 240,
  invoiceRetentionMonths: 120,
  auditLogRetentionMonths: 36,
  autoDeleteEnabled: false
};

// src/types/pdf.ts
var DEFAULT_RECIPIENT_DISPLAY_FIELDS = {
  name: true,
  address: true,
  postalCodeCity: true,
  phone: false,
  email: false,
  socialSecurityNumber: false,
  dateOfBirth: false
};

// src/types/sync.ts
var SYNC_PROTOCOL_VERSION = 1;

// src/types/commercial-access.ts
var CommercialFeatureKey = {
  CORE_PATIENTS: "core-patients",
  CORE_APPOINTMENTS: "core-appointments",
  ADVANCED_BILLING_HISTORY: "advanced-billing-history",
  ADVANCED_QUOTES_HISTORY: "advanced-quotes-history",
  ADVANCED_ANALYTICS: "advanced-analytics",
  ADVANCED_EXPORTS: "advanced-exports",
  ADVANCED_SYNC: "advanced-sync"
};
var CommercialTier = {
  FREE: "free",
  PRO: "pro"
};
var CommercialPaymentModel = {
  NOT_CONFIGURED: "not-configured",
  SUBSCRIPTION: "subscription",
  LIFETIME: "lifetime"
};
var VIEW_FEATURE_REQUIREMENTS = {
  "quotes-history": CommercialFeatureKey.ADVANCED_QUOTES_HISTORY,
  "invoice-history": CommercialFeatureKey.ADVANCED_BILLING_HISTORY,
  "monthly-revenue": CommercialFeatureKey.ADVANCED_ANALYTICS,
  "email-config": CommercialFeatureKey.ADVANCED_SYNC,
  reminders: CommercialFeatureKey.ADVANCED_SYNC
};

// src/types/reminders.ts
var ReminderChannel = {
  EMAIL: "email"
};

// src/sync-meta-keys.ts
var SYNC_META_KEYS = {
  provider: "sync:provider",
  endpointUrl: "sync:endpointUrl",
  deviceId: "sync:deviceId",
  authToken: "sync:authToken",
  lastSyncAt: "sync:lastSyncAt",
  lastSuccessAt: "sync:lastSuccessAt",
  lastFailureAt: "sync:lastFailureAt",
  lastError: "sync:lastError",
  negotiatedProtocolVersion: "sync:negotiatedProtocolVersion",
  unresolvedConflictsCount: "sync:unresolvedConflictsCount"
};

// src/sync-handshake.ts
var isRecord = (value) => typeof value === "object" && value !== null && !Array.isArray(value);
var normalizeSyncHandshakeResponse = (raw) => {
  if (!isRecord(raw)) {
    return {
      protocolVersion: SYNC_PROTOCOL_VERSION,
      serverTime: (/* @__PURE__ */ new Date()).toISOString(),
      accepted: false,
      rejectionReason: "Invalid handshake payload"
    };
  }
  const protocolVersion = typeof raw.protocolVersion === "number" && Number.isFinite(raw.protocolVersion) ? raw.protocolVersion : SYNC_PROTOCOL_VERSION;
  const serverTime = typeof raw.serverTime === "string" && raw.serverTime.trim().length > 0 ? raw.serverTime : (/* @__PURE__ */ new Date()).toISOString();
  const accepted = raw.accepted === true;
  const capabilities = Array.isArray(raw.capabilities) ? raw.capabilities.filter((entry) => typeof entry === "string") : void 0;
  const rejectionReason = typeof raw.rejectionReason === "string" && raw.rejectionReason.trim().length > 0 ? raw.rejectionReason : void 0;
  return {
    protocolVersion,
    serverTime,
    accepted,
    capabilities,
    rejectionReason
  };
};

// src/billing-session-rules.ts
var unpaidPaymentFields = {
  paymentStatus: PaymentStatus.UNPAID,
  paymentMethod: void 0,
  paidAt: void 0
};
var localCalendarDay = (value) => {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return void 0;
  }
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${date.getFullYear()}-${month}-${day}`;
};
var isSessionCountedInRevenue = (session) => session.cancelled !== true && session.noShow !== true;
var normalizeSessionPayment = (session, previousDate) => {
  if (session.cancelled === true) {
    return {
      ...session,
      cancelled: true,
      noShow: false,
      ...unpaidPaymentFields
    };
  }
  if (session.noShow === true) {
    return {
      ...session,
      noShow: true,
      ...unpaidPaymentFields
    };
  }
  if (previousDate === void 0 || session.date === void 0) {
    return session;
  }
  const previousDay = localCalendarDay(previousDate);
  const nextDay = localCalendarDay(session.date);
  if (previousDay === void 0 || nextDay === void 0 || previousDay === nextDay) {
    return session;
  }
  return {
    ...session,
    ...unpaidPaymentFields
  };
};
var withCancelledSessionUnpaid = (session) => normalizeSessionPayment(session);
var paymentFieldsForReimport = (_existing, incoming) => {
  if (incoming.cancelled === true || incoming.noShow === true) {
    return { ...unpaidPaymentFields };
  }
  return {
    paymentStatus: incoming.paymentStatus,
    paymentMethod: incoming.paymentMethod,
    paidAt: incoming.paidAt
  };
};

// src/constants.ts
var MIN_APP_PASSWORD_LENGTH = 10;

// src/schema.ts
var DB_FILENAME = "facturation.db";
var SCHEMA_SQL = `
CREATE TABLE IF NOT EXISTS patients (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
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
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  patient_id INTEGER NOT NULL,
  date TEXT NOT NULL,
  duration INTEGER NOT NULL,
  price REAL NOT NULL,
  quantity INTEGER,
  notes TEXT,
  payment_status TEXT,
  payment_method TEXT,
  paid_at TEXT,
  no_show INTEGER DEFAULT 0,
  cancelled INTEGER DEFAULT 0,
  doctolib_appointment_id TEXT,
  import_keep INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  FOREIGN KEY (patient_id) REFERENCES patients(id) ON DELETE CASCADE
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
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  patient_id INTEGER,
  patient_name TEXT,
  manual_recipient TEXT,
  recipient_top_info_segments TEXT,
  sessions TEXT NOT NULL,
  total_amount REAL NOT NULL,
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
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  patient_id INTEGER,
  patient_name TEXT,
  manual_recipient TEXT,
  sessions TEXT NOT NULL,
  total_amount REAL NOT NULL,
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
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  timestamp TEXT NOT NULL,
  action TEXT NOT NULL,
  entity_type TEXT NOT NULL,
  entity_id INTEGER,
  details TEXT,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS sync_changes (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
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
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  appointment_id INTEGER NOT NULL,
  provider TEXT NOT NULL,
  remote_event_id TEXT NOT NULL,
  synced_at TEXT NOT NULL,
  UNIQUE(appointment_id, provider)
);

CREATE TABLE IF NOT EXISTS reminder_rules (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  is_enabled INTEGER NOT NULL DEFAULT 1,
  minutes_before_appointment INTEGER NOT NULL,
  channel TEXT NOT NULL,
  template_kind TEXT NOT NULL DEFAULT 'generic',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS reminder_delivery_log (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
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

CREATE INDEX IF NOT EXISTS idx_billing_sessions_patient_id ON billing_sessions(patient_id);
CREATE INDEX IF NOT EXISTS idx_billing_sessions_date ON billing_sessions(date);
CREATE INDEX IF NOT EXISTS idx_invoices_created_at ON invoices(created_at);
CREATE INDEX IF NOT EXISTS idx_quotes_created_at ON quotes(created_at);
CREATE INDEX IF NOT EXISTS idx_audit_log_timestamp ON audit_log(timestamp);
CREATE INDEX IF NOT EXISTS idx_audit_log_entity ON audit_log(entity_type, entity_id);
CREATE INDEX IF NOT EXISTS idx_sync_changes_status_occurred ON sync_changes(status, occurred_at);
CREATE INDEX IF NOT EXISTS idx_calendar_event_mappings_appointment_provider ON calendar_event_mappings(appointment_id, provider);
CREATE INDEX IF NOT EXISTS idx_reminder_rules_enabled_offset ON reminder_rules(is_enabled, minutes_before_appointment);
CREATE INDEX IF NOT EXISTS idx_reminder_delivery_log_appointment_rule ON reminder_delivery_log(appointment_id, reminder_rule_id, scheduled_for);
`;
var SCHEMA_MIGRATIONS = [
  `ALTER TABLE patients ADD COLUMN consent_given_at TEXT`,
  `ALTER TABLE invoices ADD COLUMN recipient_display_fields TEXT`,
  `ALTER TABLE quotes ADD COLUMN recipient_display_fields TEXT`,
  `ALTER TABLE billing_sessions ADD COLUMN no_show INTEGER DEFAULT 0`,
  `CREATE TABLE IF NOT EXISTS sync_changes (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    entity_type TEXT NOT NULL,
    entity_id TEXT NOT NULL,
    operation TEXT NOT NULL,
    payload TEXT,
    base_updated_at TEXT,
    occurred_at TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'pending',
    attempt_count INTEGER NOT NULL DEFAULT 0,
    last_error TEXT
  )`,
  `CREATE INDEX IF NOT EXISTS idx_sync_changes_status_occurred ON sync_changes(status, occurred_at)`,
  `CREATE TABLE IF NOT EXISTS calendar_event_mappings (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    appointment_id INTEGER NOT NULL,
    provider TEXT NOT NULL,
    remote_event_id TEXT NOT NULL,
    synced_at TEXT NOT NULL,
    UNIQUE(appointment_id, provider)
  )`,
  `CREATE INDEX IF NOT EXISTS idx_calendar_event_mappings_appointment_provider ON calendar_event_mappings(appointment_id, provider)`,
  `CREATE TABLE IF NOT EXISTS reminder_rules (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    is_enabled INTEGER NOT NULL DEFAULT 1,
    minutes_before_appointment INTEGER NOT NULL,
    channel TEXT NOT NULL,
    template_kind TEXT NOT NULL DEFAULT 'generic',
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS reminder_delivery_log (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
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
  `CREATE INDEX IF NOT EXISTS idx_reminder_rules_enabled_offset ON reminder_rules(is_enabled, minutes_before_appointment)`,
  `CREATE INDEX IF NOT EXISTS idx_reminder_delivery_log_appointment_rule ON reminder_delivery_log(appointment_id, reminder_rule_id, scheduled_for)`,
  `ALTER TABLE billing_sessions ADD COLUMN doctolib_appointment_id TEXT`,
  `ALTER TABLE billing_sessions ADD COLUMN import_keep INTEGER NOT NULL DEFAULT 0`,
  `CREATE UNIQUE INDEX IF NOT EXISTS idx_billing_sessions_doctolib_appointment_id
    ON billing_sessions(doctolib_appointment_id)
    WHERE doctolib_appointment_id IS NOT NULL`
];

// src/postgres-schema.ts
var POSTGRES_SCHEMA_SQL = `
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
var POSTGRES_SCHEMA_MIGRATIONS = [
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
    ON reminder_delivery_log(appointment_id, reminder_rule_id, scheduled_for)`
];
// Annotate the CommonJS export names for ESM import in node:
0 && (module.exports = {
  CommercialFeatureKey,
  CommercialPaymentModel,
  CommercialTier,
  DB_FILENAME,
  DEFAULT_RECIPIENT_DISPLAY_FIELDS,
  DEFAULT_RETENTION_SETTINGS,
  MIN_APP_PASSWORD_LENGTH,
  POSTGRES_SCHEMA_MIGRATIONS,
  POSTGRES_SCHEMA_SQL,
  PaymentMethod,
  PaymentStatus,
  ReminderChannel,
  SCHEMA_MIGRATIONS,
  SCHEMA_SQL,
  SYNC_META_KEYS,
  SYNC_PROTOCOL_VERSION,
  VIEW_FEATURE_REQUIREMENTS,
  ViewName,
  isSessionCountedInRevenue,
  normalizeSessionPayment,
  normalizeSyncHandshakeResponse,
  paymentFieldsForReimport,
  withCancelledSessionUnpaid
});
