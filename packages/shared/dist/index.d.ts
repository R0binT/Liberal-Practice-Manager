/**
 * Patient domain types
 */
interface Patient {
    id?: number;
    firstName: string;
    lastName: string;
    dateOfBirth?: string;
    address?: string;
    city?: string;
    postalCode?: string;
    phone?: string;
    email?: string;
    socialSecurityNumber?: string;
    doctolibId?: string;
    notes?: string;
    consentGivenAt?: string;
    createdAt?: string;
    updatedAt?: string;
}
type CreatePatientInput = Omit<Patient, 'id' | 'createdAt' | 'updatedAt'>;
type UpdatePatientInput = Partial<Omit<Patient, 'id' | 'createdAt'>>;
type PatientListSortBy = 'lastname-desc' | 'lastname-asc' | 'firstname-desc' | 'firstname-asc' | 'date-desc' | 'date-asc';
type PatientListQuery = {
    readonly searchQuery: string;
    readonly sortBy: PatientListSortBy;
    readonly page: number;
    readonly pageSize: number;
};
type PatientListPageResult = {
    readonly patients: Patient[];
    readonly totalCount: number;
};

/**
 * Billing domain types
 */

declare const PaymentStatus: {
    readonly UNPAID: "unpaid";
    readonly PAID: "paid";
};
type PaymentStatus = (typeof PaymentStatus)[keyof typeof PaymentStatus];
declare const PaymentMethod: {
    readonly CASH: "cash";
    readonly CREDIT_CARD: "credit_card";
    readonly CHECK: "check";
    readonly BANK_TRANSFER: "bank_transfer";
    readonly OTHER: "other";
};
type PaymentMethod = (typeof PaymentMethod)[keyof typeof PaymentMethod];
interface BillingSession {
    id?: number;
    patientId: number;
    date: string;
    duration: number;
    price: number;
    quantity?: number;
    notes?: string;
    createdAt?: string;
    paymentStatus?: PaymentStatus;
    paymentMethod?: PaymentMethod;
    paidAt?: string;
    cancelled?: boolean;
    noShow?: boolean;
    /** Stable appointment id from a Doctolib export. Survives a reschedule. */
    doctolibAppointmentId?: string;
    /**
     * User chose to keep this session when it was absent from a Doctolib import.
     * Later imports skip it instead of asking again.
     */
    importKeep?: boolean;
}
interface BillingSessionWithPatient extends BillingSession {
    patient: {
        id: number;
        firstName: string;
        lastName: string;
    };
}
type CreateBillingSessionInput = Omit<BillingSession, 'id' | 'createdAt'>;
type UpdateBillingSessionInput = Partial<Omit<BillingSession, 'id' | 'createdAt'>>;
type BillingSessionListQuery = {
    readonly patientNameQuery: string;
    readonly dateFrom: string;
    readonly dateTo: string;
    readonly page: number;
    readonly pageSize: number;
    /** When set, restricts results to this patient (SQL filter; avoids loading all sessions for a patient). */
    readonly patientId?: number;
};
type BillingSessionListPageResult = {
    readonly sessions: (BillingSession & {
        patient: Patient;
    })[];
    readonly totalCount: number;
};

type MonthlyRevenueListQuery = {
    readonly patientNameQuery: string;
    readonly monthFilterKey: string;
    readonly page: number;
    readonly pageSize: number;
};
type MonthlyRevenuePatientSummary = {
    readonly patientId: number;
    readonly patientName: string;
    readonly totalAmount: number;
    readonly totalAppointments: number;
};
type MonthlyRevenueMonthSummary = {
    readonly monthKey: string;
    readonly total: number;
    readonly totalAppointments: number;
    readonly totalPastAmount?: number;
    readonly patients: MonthlyRevenuePatientSummary[];
};
type MonthlyRevenueMonthTotals = {
    readonly monthKey: string;
    readonly total: number;
    readonly totalAppointments: number;
    readonly totalPastAmount?: number;
};
type MonthlyRevenueListPageResult = {
    readonly months: MonthlyRevenueMonthSummary[];
    readonly monthTotals: MonthlyRevenueMonthTotals[];
    readonly totalCount: number;
    readonly patientNames: string[];
};

/**
 * Practitioner domain types
 */
interface Practitioner {
    id?: number;
    name?: string;
    title?: string;
    address?: string;
    city?: string;
    postalCode?: string;
    phone?: string;
    email?: string;
    siret?: string;
    adeli?: string;
    signaturePath?: string;
    updatedAt?: string;
}
type UpdatePractitionerInput = Partial<Omit<Practitioner, 'id'>>;
interface PractitionerInfo {
    name?: string;
    title?: string;
    address?: string;
    phone?: string;
    email?: string;
    siret?: string;
    adeli?: string;
}

/**
 * PDF generation types
 */

interface ManualRecipientInfo {
    name?: string;
    address?: string;
    postalCode?: string;
    city?: string;
}
interface RecipientTopInfoSegment {
    text: string;
    bold?: boolean;
    color?: string;
}
interface RecipientDisplayFields {
    name?: boolean;
    address?: boolean;
    postalCodeCity?: boolean;
    phone?: boolean;
    email?: boolean;
    socialSecurityNumber?: boolean;
    dateOfBirth?: boolean;
}
declare const DEFAULT_RECIPIENT_DISPLAY_FIELDS: RecipientDisplayFields;
interface BillingInfo {
    patient?: Patient;
    manualRecipient?: ManualRecipientInfo;
    recipientTopInfoSegments?: RecipientTopInfoSegment[][];
    recipientDisplayFields?: RecipientDisplayFields;
    sessions: BillingSession[];
    totalAmount: number;
    totalDuration: number;
    periodStart?: string;
    periodEnd?: string;
    psychologistInfo?: PractitionerInfo;
    signaturePath?: string;
    invoiceId?: number;
    invoiceDate?: string;
    invoiceIdentifier?: string;
    documentType?: 'invoice' | 'quote';
    locale?: string;
    quoteValidityDays?: number;
    paymentConditions?: string;
}
interface PDFGenerationResult {
    success: boolean;
    path?: string;
    error?: string;
}

/**
 * Invoice domain types
 */

interface Invoice {
    id?: number;
    patientId?: number;
    patientName?: string;
    manualRecipient?: ManualRecipientInfo;
    recipientTopInfoSegments?: RecipientTopInfoSegment[][];
    recipientDisplayFields?: RecipientDisplayFields;
    sessions: BillingSession[];
    totalAmount: number;
    totalDuration: number;
    periodStart?: string;
    periodEnd?: string;
    createdAt: string;
    savedPath?: string;
    paymentStatus?: PaymentStatus;
    paymentMethod?: PaymentMethod;
    paidAt?: string;
    invoiceIdentifier?: string;
}
type CreateInvoiceInput = Omit<Invoice, 'id' | 'createdAt' | 'invoiceIdentifier'>;
type UpdateInvoiceInput = Partial<Omit<Invoice, 'id' | 'createdAt' | 'invoiceIdentifier'>>;
/** Filters for paginated invoice history (renderer → main). Dates: `YYYY-MM-DD`, empty = no bound. */
type InvoiceListQuery = {
    readonly patientId?: number;
    readonly patientNameQuery: string;
    readonly createdFrom: string;
    readonly createdTo: string;
    readonly page: number;
    readonly pageSize: number;
};
type InvoiceListPageResult = {
    readonly invoices: Invoice[];
    readonly totalCount: number;
};

/**
 * Quote domain types
 */

interface Quote {
    id?: number;
    patientId?: number;
    patientName?: string;
    manualRecipient?: ManualRecipientInfo;
    recipientDisplayFields?: RecipientDisplayFields;
    sessions: BillingSession[];
    totalAmount: number;
    totalDuration: number;
    createdAt: string;
    savedPath?: string;
    quoteValidityDays?: number;
    paymentConditions?: string;
    quoteIdentifier?: string;
}
type CreateQuoteInput = Omit<Quote, 'id' | 'createdAt' | 'quoteIdentifier'>;
type UpdateQuoteInput = Partial<Omit<Quote, 'id' | 'createdAt' | 'quoteIdentifier'>>;
type QuoteListQuery = {
    readonly patientNameQuery: string;
    readonly createdFrom: string;
    readonly createdTo: string;
    readonly page: number;
    readonly pageSize: number;
    /** When set, restricts results to this patient (SQL filter). */
    readonly patientId?: number;
};
type QuoteListPageResult = {
    readonly quotes: Quote[];
    readonly totalCount: number;
    readonly patientNames: string[];
};

/**
 * Common types and utilities
 */

declare const ViewName: {
    readonly PATIENTS: "patients";
    readonly PATIENT_FORM: "patient-form";
    readonly PATIENT_DETAIL: "patient-detail";
    readonly BILLING: "billing";
    readonly QUOTES: "quotes";
    readonly QUOTES_HISTORY: "quotes-history";
    readonly PRACTITIONER: "practitioner";
    readonly INVOICE_HISTORY: "invoice-history";
    readonly APPOINTMENTS: "appointments";
    readonly APPOINTMENT_FORM: "appointment-form";
    readonly SETTINGS: "settings";
    readonly SECURITY: "security";
    readonly BACKUP_RESTORE: "backup-restore";
    readonly EMAIL_CONFIG: "email-config";
    readonly REMINDERS: "reminders";
    readonly MONTHLY_REVENUE: "monthly-revenue";
    readonly GDPR: "gdpr";
};
type ViewName = (typeof ViewName)[keyof typeof ViewName];
interface ApiResponse<T = unknown> {
    success: boolean;
    data?: T;
    error?: string;
}
interface FileOperationResult {
    success: boolean;
    path?: string;
    cancelled?: boolean;
    error?: string;
}
interface MissingAppointmentFromImport {
    id: number;
    patientId: number;
    date: string;
    duration: number;
    price: number;
    patient: {
        id: number;
        firstName: string;
        lastName: string;
    };
}
interface ImportResult {
    success: boolean;
    cancelled?: boolean;
    imported?: number;
    updated?: number;
    skipped?: number;
    errors?: number;
    error?: string;
    missingFromImport?: MissingAppointmentFromImport[];
    matches?: PatientImportMatch[];
}
interface PatientImportMatch {
    importedPatient: Patient;
    existingPatient?: Patient;
    matchType: 'doctolibId' | 'name' | 'none';
}

/**
 * Email domain types
 */
interface EmailConfigStatus {
    connected: boolean;
    email?: string;
    provider?: EmailProvider;
}
type EmailProvider = 'gmail' | 'microsoft' | 'icloud' | 'yahoo' | 'aol';
type EmailAuthType = 'oauth2' | 'appPassword';
interface EmailConnectionConfig {
    provider: EmailProvider;
    authType: EmailAuthType;
    email: string;
    secret: string;
}
interface ConnectEmailInput {
    provider: EmailProvider;
    email?: string;
    appPassword?: string;
}
interface SendEmailInput {
    to: string;
    subject: string;
    body: string;
    html?: string;
    attachmentPath?: string;
    attachmentName?: string;
    patientId?: number;
    patientDisplayName?: string;
    documentType?: 'invoice' | 'quote';
    documentIdentifier?: string;
    fromName?: string;
    replyTo?: string;
    strictCompatibilityMode?: boolean;
}
interface EmailResult {
    success: boolean;
    error?: string;
}
interface EmailTemplates {
    invoice?: {
        subject: string;
        body: string;
    };
    quote?: {
        subject: string;
        body: string;
    };
}

type CalendarProvider = 'gmail' | 'microsoft';
interface CalendarSyncConfig {
    enabled: boolean;
    defaultCalendarId?: string;
}
interface CalendarSyncStatus {
    configured: boolean;
    provider?: CalendarProvider;
    accountEmail?: string;
    enabled: boolean;
    defaultCalendarId?: string;
}
interface CalendarSyncResult {
    success: boolean;
    syncedCount?: number;
    error?: string;
}

/**
 * GDPR compliance types
 */

interface AuditLogEntry {
    id: number;
    timestamp: string;
    action: AuditAction;
    entityType: AuditEntityType;
    entityId?: number;
    details?: string;
    createdAt: string;
}
type AuditAction = 'create' | 'read' | 'update' | 'delete' | 'export' | 'import' | 'login' | 'logout' | 'encrypt' | 'erasure';
type AuditEntityType = 'patient' | 'billing_session' | 'invoice' | 'quote' | 'practitioner' | 'system' | 'auth';
interface AuditLogFilters {
    startDate?: string;
    endDate?: string;
    action?: AuditAction;
    entityType?: AuditEntityType;
    entityId?: number;
    limit?: number;
    offset?: number;
}
interface RetentionSettings {
    enabled: boolean;
    patientRetentionMonths: number;
    invoiceRetentionMonths: number;
    auditLogRetentionMonths: number;
    autoDeleteEnabled: boolean;
    lastCleanupDate?: string;
}
declare const DEFAULT_RETENTION_SETTINGS: RetentionSettings;
interface RetentionPreview {
    expiredPatientIds: number[];
    expiredAuditLogCount: number;
}
interface PatientDataExport {
    exportDate: string;
    patient: Patient;
    billingSessions: BillingSession[];
    invoices: Invoice[];
    quotes: Quote[];
    auditLog: AuditLogEntry[];
    consentGivenAt?: string;
}
interface DpiaData {
    lastUpdated?: string;
    controllerName?: string;
    controllerContact?: string;
    processingDescription?: string;
    processingPurposes?: string;
    legalBasis?: string;
    dataCategories?: string;
    dataSubjects?: string;
    retentionPeriods?: string;
    securityMeasures?: string;
    riskAssessment?: string;
    riskMitigation?: string;
    dpoConsulted?: boolean;
    dpoComments?: string;
}
interface RopaData {
    lastUpdated?: string;
    controllerName?: string;
    controllerAddress?: string;
    controllerContact?: string;
    dpoName?: string;
    dpoContact?: string;
    processingActivities?: RopaActivity[];
}
interface RopaActivity {
    id: string;
    name: string;
    purpose: string;
    legalBasis: string;
    dataCategories: string;
    dataSubjects: string;
    recipients: string;
    transfers: string;
    retentionPeriod: string;
    securityMeasures: string;
}

/** Wire contract for Sync 1.0 handshake, push, and pull payloads. */
declare const SYNC_PROTOCOL_VERSION: 1;
type SyncClientKind = 'desktop' | 'mobile';
type SyncProvider = 'none' | 'http-backend';
type SyncEntityType = 'patient' | 'billing_session' | 'invoice' | 'quote' | 'practitioner';
type SyncOperation = 'create' | 'update' | 'delete';
interface SyncHandshakeRequest {
    readonly deviceId: string;
    readonly clientKind: SyncClientKind;
    readonly protocolVersion: number;
}
interface SyncHandshakeResponse {
    readonly protocolVersion: number;
    readonly serverTime: string;
    readonly accepted: boolean;
    readonly capabilities?: readonly string[];
    readonly rejectionReason?: string;
}
interface SyncConflict {
    readonly changeId: number;
    readonly serverUpdatedAt?: string;
}
type SyncConflictResolution = 'keep_local' | 'accept_remote';
interface SyncChangeRecord {
    readonly id: number;
    readonly entityType: SyncEntityType;
    readonly entityId: string;
    readonly operation: SyncOperation;
    readonly payload?: Record<string, unknown>;
    readonly baseUpdatedAt?: string;
    readonly occurredAt: string;
    readonly attemptCount: number;
}
interface RemoteSyncChange {
    readonly changeId: string;
    readonly entityType: SyncEntityType;
    readonly entityId: string;
    readonly operation: SyncOperation;
    readonly payload?: Record<string, unknown>;
    readonly updatedAt?: string;
}
interface SyncStatus {
    readonly isConfigured: boolean;
    readonly provider: SyncProvider;
    readonly configSource: 'none' | 'stored' | 'env';
    readonly lastSyncAt: string | null;
    readonly lastSuccessAt: string | null;
    readonly lastFailureAt: string | null;
    readonly pendingChanges: number;
    readonly unresolvedConflicts: number;
    readonly negotiatedProtocolVersion: number | null;
    readonly state: 'idle' | 'syncing' | 'error' | 'conflict';
    readonly errorMessage?: string;
}
interface SyncConfig {
    readonly provider: Exclude<SyncProvider, 'none'>;
    readonly endpointUrl: string;
    readonly deviceId: string;
    readonly authToken: string;
}
interface TriggerSyncResult {
    readonly success: boolean;
    readonly syncedAt: string | null;
    readonly error?: string;
    readonly pushedChanges?: number;
    readonly pulledChanges?: number;
    readonly remainingPending?: number;
    readonly unresolvedConflicts?: number;
}

declare const CommercialFeatureKey: {
    readonly CORE_PATIENTS: "core-patients";
    readonly CORE_APPOINTMENTS: "core-appointments";
    readonly ADVANCED_BILLING_HISTORY: "advanced-billing-history";
    readonly ADVANCED_QUOTES_HISTORY: "advanced-quotes-history";
    readonly ADVANCED_ANALYTICS: "advanced-analytics";
    readonly ADVANCED_EXPORTS: "advanced-exports";
    readonly ADVANCED_SYNC: "advanced-sync";
};
type CommercialFeatureKey = (typeof CommercialFeatureKey)[keyof typeof CommercialFeatureKey];
declare const CommercialTier: {
    readonly FREE: "free";
    readonly PRO: "pro";
};
type CommercialTier = (typeof CommercialTier)[keyof typeof CommercialTier];
declare const CommercialPaymentModel: {
    readonly NOT_CONFIGURED: "not-configured";
    readonly SUBSCRIPTION: "subscription";
    readonly LIFETIME: "lifetime";
};
type CommercialPaymentModel = (typeof CommercialPaymentModel)[keyof typeof CommercialPaymentModel];
interface CommercialAccessSnapshot {
    readonly tier: CommercialTier;
    readonly paymentModel: CommercialPaymentModel;
    readonly isEnforcementEnabled: boolean;
    readonly entitledFeatures: readonly CommercialFeatureKey[];
    readonly licenseToken?: string;
    readonly activatedAt?: string;
    readonly lastVerifiedAt?: string;
    readonly verificationSource?: 'local-preview' | 'license-server' | 'offline-dev-key';
}
declare const VIEW_FEATURE_REQUIREMENTS: Readonly<Partial<Record<ViewName, CommercialFeatureKey>>>;

/**
 * Reminder domain types
 */
declare const ReminderChannel: {
    readonly EMAIL: "email";
};
type ReminderChannel = (typeof ReminderChannel)[keyof typeof ReminderChannel];
type ReminderTemplateKind = 'generic';
interface ReminderRule {
    readonly id?: number;
    readonly isEnabled: boolean;
    readonly minutesBeforeAppointment: number;
    readonly channel: ReminderChannel;
    readonly templateKind: ReminderTemplateKind;
    readonly createdAt?: string;
    readonly updatedAt?: string;
}
interface CreateReminderRuleInput {
    readonly isEnabled: boolean;
    readonly minutesBeforeAppointment: number;
    readonly channel: ReminderChannel;
    readonly templateKind: ReminderTemplateKind;
}
interface UpdateReminderRuleInput {
    readonly isEnabled?: boolean;
    readonly minutesBeforeAppointment?: number;
    readonly channel?: ReminderChannel;
    readonly templateKind?: ReminderTemplateKind;
}
type ReminderDeliveryStatus = 'sent' | 'failed';
interface ReminderDeliveryLogEntry {
    readonly id?: number;
    readonly appointmentId: number;
    readonly reminderRuleId: number;
    readonly channel: ReminderChannel;
    readonly recipient: string;
    readonly scheduledFor: string;
    readonly sentAt: string;
    readonly status: ReminderDeliveryStatus;
    readonly errorMessage?: string;
    readonly createdAt?: string;
}
interface RecordReminderDeliveryInput {
    readonly appointmentId: number;
    readonly reminderRuleId: number;
    readonly channel: ReminderChannel;
    readonly recipient: string;
    readonly scheduledFor: string;
    readonly sentAt: string;
    readonly status: ReminderDeliveryStatus;
    readonly errorMessage?: string;
}
interface DueReminderTask {
    readonly appointmentId: number;
    readonly reminderRuleId: number;
    readonly channel: ReminderChannel;
    readonly scheduledFor: string;
    readonly patientId: number;
    readonly patientEmail?: string;
    readonly patientFirstName: string;
    readonly patientLastName: string;
    readonly appointmentDate: string;
}
interface ReminderProcessingResult {
    readonly scannedTasks: number;
    readonly sentCount: number;
    readonly failedCount: number;
}

/**
 * Meta table keys for Sync 1.0 (desktop + mobile).
 * Values are stored in SQLite `meta` via PersistencePort / adapters.
 */
declare const SYNC_META_KEYS: {
    readonly provider: "sync:provider";
    readonly endpointUrl: "sync:endpointUrl";
    readonly deviceId: "sync:deviceId";
    readonly authToken: "sync:authToken";
    readonly lastSyncAt: "sync:lastSyncAt";
    readonly lastSuccessAt: "sync:lastSuccessAt";
    readonly lastFailureAt: "sync:lastFailureAt";
    readonly lastError: "sync:lastError";
    readonly negotiatedProtocolVersion: "sync:negotiatedProtocolVersion";
    readonly unresolvedConflictsCount: "sync:unresolvedConflictsCount";
};
type SyncMetaKey = (typeof SYNC_META_KEYS)[keyof typeof SYNC_META_KEYS];

/**
 * Normalizes a handshake HTTP JSON body into {@link SyncHandshakeResponse}.
 */
declare const normalizeSyncHandshakeResponse: (raw: unknown) => SyncHandshakeResponse;

type SessionAttendancePayment = {
    readonly cancelled?: boolean;
    readonly noShow?: boolean;
    readonly paymentStatus?: PaymentStatus;
    readonly paymentMethod?: PaymentMethod;
    readonly paidAt?: string;
};
/**
 * Revenue counts a session that took place. Cancelled sessions, postponed
 * slots stored as cancelled, and absences stay out, even if a previous import
 * left them marked paid.
 */
declare const isSessionCountedInRevenue: (session: SessionAttendancePayment) => boolean;
/**
 * A cancelled session, an absence, or a slot moved to another day is unpaid.
 * Same-day edits keep a payment the user already recorded.
 */
declare const normalizeSessionPayment: <T extends SessionAttendancePayment & {
    readonly date?: string;
}>(session: T, previousDate?: string) => T;
/** A cancelled session or an absence is unpaid. A cancellation is not also a no-show. */
declare const withCancelledSessionUnpaid: <T extends SessionAttendancePayment>(session: T) => T;
/**
 * Re-importing a cancellation or an absence clears payment.
 * A visit that still took place keeps the payment fields from the file.
 */
declare const paymentFieldsForReimport: (_existing: SessionAttendancePayment | undefined, incoming: SessionAttendancePayment) => Pick<SessionAttendancePayment, "paymentStatus" | "paymentMethod" | "paidAt">;

/**
 * Cross-platform constants (Electron main, renderer, mobile).
 */
/** Minimum length for the in-app password that wraps the encryption master key. */
declare const MIN_APP_PASSWORD_LENGTH = 10;

/**
 * SQLite schema - shared between Electron and React Native.
 * Platform-specific path logic stays in each app.
 */
declare const DB_FILENAME = "facturation.db";
declare const SCHEMA_SQL = "\nCREATE TABLE IF NOT EXISTS patients (\n  id INTEGER PRIMARY KEY AUTOINCREMENT,\n  first_name TEXT NOT NULL,\n  last_name TEXT NOT NULL,\n  date_of_birth TEXT,\n  address TEXT,\n  city TEXT,\n  postal_code TEXT,\n  phone TEXT,\n  email TEXT,\n  social_security_number TEXT,\n  doctolib_id TEXT,\n  notes TEXT,\n  created_at TEXT NOT NULL,\n  updated_at TEXT NOT NULL\n);\n\nCREATE TABLE IF NOT EXISTS billing_sessions (\n  id INTEGER PRIMARY KEY AUTOINCREMENT,\n  patient_id INTEGER NOT NULL,\n  date TEXT NOT NULL,\n  duration INTEGER NOT NULL,\n  price REAL NOT NULL,\n  quantity INTEGER,\n  notes TEXT,\n  payment_status TEXT,\n  payment_method TEXT,\n  paid_at TEXT,\n  no_show INTEGER DEFAULT 0,\n  cancelled INTEGER DEFAULT 0,\n  doctolib_appointment_id TEXT,\n  import_keep INTEGER NOT NULL DEFAULT 0,\n  created_at TEXT NOT NULL,\n  FOREIGN KEY (patient_id) REFERENCES patients(id) ON DELETE CASCADE\n);\n\nCREATE TABLE IF NOT EXISTS practitioner (\n  id INTEGER PRIMARY KEY CHECK (id = 1),\n  name TEXT,\n  title TEXT,\n  address TEXT,\n  city TEXT,\n  postal_code TEXT,\n  phone TEXT,\n  email TEXT,\n  siret TEXT,\n  adeli TEXT,\n  signature_path TEXT,\n  updated_at TEXT\n);\n\nCREATE TABLE IF NOT EXISTS invoices (\n  id INTEGER PRIMARY KEY AUTOINCREMENT,\n  patient_id INTEGER,\n  patient_name TEXT,\n  manual_recipient TEXT,\n  recipient_top_info_segments TEXT,\n  sessions TEXT NOT NULL,\n  total_amount REAL NOT NULL,\n  total_duration INTEGER NOT NULL,\n  period_start TEXT,\n  period_end TEXT,\n  created_at TEXT NOT NULL,\n  saved_path TEXT,\n  payment_status TEXT,\n  payment_method TEXT,\n  paid_at TEXT,\n  invoice_identifier TEXT\n);\n\nCREATE TABLE IF NOT EXISTS quotes (\n  id INTEGER PRIMARY KEY AUTOINCREMENT,\n  patient_id INTEGER,\n  patient_name TEXT,\n  manual_recipient TEXT,\n  sessions TEXT NOT NULL,\n  total_amount REAL NOT NULL,\n  total_duration INTEGER NOT NULL,\n  created_at TEXT NOT NULL,\n  saved_path TEXT,\n  quote_validity_days INTEGER,\n  payment_conditions TEXT,\n  quote_identifier TEXT\n);\n\nCREATE TABLE IF NOT EXISTS meta (\n  key TEXT PRIMARY KEY,\n  value TEXT NOT NULL\n);\n\nCREATE TABLE IF NOT EXISTS audit_log (\n  id INTEGER PRIMARY KEY AUTOINCREMENT,\n  timestamp TEXT NOT NULL,\n  action TEXT NOT NULL,\n  entity_type TEXT NOT NULL,\n  entity_id INTEGER,\n  details TEXT,\n  created_at TEXT NOT NULL\n);\n\nCREATE TABLE IF NOT EXISTS sync_changes (\n  id INTEGER PRIMARY KEY AUTOINCREMENT,\n  entity_type TEXT NOT NULL,\n  entity_id TEXT NOT NULL,\n  operation TEXT NOT NULL,\n  payload TEXT,\n  base_updated_at TEXT,\n  occurred_at TEXT NOT NULL,\n  status TEXT NOT NULL DEFAULT 'pending',\n  attempt_count INTEGER NOT NULL DEFAULT 0,\n  last_error TEXT\n);\n\nCREATE TABLE IF NOT EXISTS calendar_event_mappings (\n  id INTEGER PRIMARY KEY AUTOINCREMENT,\n  appointment_id INTEGER NOT NULL,\n  provider TEXT NOT NULL,\n  remote_event_id TEXT NOT NULL,\n  synced_at TEXT NOT NULL,\n  UNIQUE(appointment_id, provider)\n);\n\nCREATE TABLE IF NOT EXISTS reminder_rules (\n  id INTEGER PRIMARY KEY AUTOINCREMENT,\n  is_enabled INTEGER NOT NULL DEFAULT 1,\n  minutes_before_appointment INTEGER NOT NULL,\n  channel TEXT NOT NULL,\n  template_kind TEXT NOT NULL DEFAULT 'generic',\n  created_at TEXT NOT NULL,\n  updated_at TEXT NOT NULL\n);\n\nCREATE TABLE IF NOT EXISTS reminder_delivery_log (\n  id INTEGER PRIMARY KEY AUTOINCREMENT,\n  appointment_id INTEGER NOT NULL,\n  reminder_rule_id INTEGER NOT NULL,\n  channel TEXT NOT NULL,\n  recipient TEXT NOT NULL,\n  scheduled_for TEXT NOT NULL,\n  sent_at TEXT NOT NULL,\n  status TEXT NOT NULL,\n  error_message TEXT,\n  created_at TEXT NOT NULL,\n  UNIQUE(appointment_id, reminder_rule_id, scheduled_for)\n);\n\nCREATE INDEX IF NOT EXISTS idx_billing_sessions_patient_id ON billing_sessions(patient_id);\nCREATE INDEX IF NOT EXISTS idx_billing_sessions_date ON billing_sessions(date);\nCREATE INDEX IF NOT EXISTS idx_invoices_created_at ON invoices(created_at);\nCREATE INDEX IF NOT EXISTS idx_quotes_created_at ON quotes(created_at);\nCREATE INDEX IF NOT EXISTS idx_audit_log_timestamp ON audit_log(timestamp);\nCREATE INDEX IF NOT EXISTS idx_audit_log_entity ON audit_log(entity_type, entity_id);\nCREATE INDEX IF NOT EXISTS idx_sync_changes_status_occurred ON sync_changes(status, occurred_at);\nCREATE INDEX IF NOT EXISTS idx_calendar_event_mappings_appointment_provider ON calendar_event_mappings(appointment_id, provider);\nCREATE INDEX IF NOT EXISTS idx_reminder_rules_enabled_offset ON reminder_rules(is_enabled, minutes_before_appointment);\nCREATE INDEX IF NOT EXISTS idx_reminder_delivery_log_appointment_rule ON reminder_delivery_log(appointment_id, reminder_rule_id, scheduled_for);\n";
declare const SCHEMA_MIGRATIONS: string[];

/**
 * PostgreSQL DDL equivalent to {@link SCHEMA_SQL} / {@link SCHEMA_MIGRATIONS} (SQLite).
 * Use for server-side or managed Postgres; apply via `npm run db:apply-practice-postgres-schema`
 * or your migration runner. Column names match the SQLite adapter for a straightforward port.
 */
declare const POSTGRES_SCHEMA_SQL = "\nCREATE TABLE IF NOT EXISTS patients (\n  id SERIAL PRIMARY KEY,\n  first_name TEXT NOT NULL,\n  last_name TEXT NOT NULL,\n  date_of_birth TEXT,\n  address TEXT,\n  city TEXT,\n  postal_code TEXT,\n  phone TEXT,\n  email TEXT,\n  social_security_number TEXT,\n  doctolib_id TEXT,\n  notes TEXT,\n  created_at TEXT NOT NULL,\n  updated_at TEXT NOT NULL\n);\n\nCREATE TABLE IF NOT EXISTS billing_sessions (\n  id SERIAL PRIMARY KEY,\n  patient_id INTEGER NOT NULL REFERENCES patients(id) ON DELETE CASCADE,\n  date TEXT NOT NULL,\n  duration INTEGER NOT NULL,\n  price DOUBLE PRECISION NOT NULL,\n  quantity INTEGER,\n  notes TEXT,\n  payment_status TEXT,\n  payment_method TEXT,\n  paid_at TEXT,\n  cancelled SMALLINT DEFAULT 0,\n  no_show SMALLINT DEFAULT 0,\n  doctolib_appointment_id TEXT,\n  import_keep INTEGER NOT NULL DEFAULT 0,\n  created_at TEXT NOT NULL\n);\n\nCREATE TABLE IF NOT EXISTS practitioner (\n  id INTEGER PRIMARY KEY CHECK (id = 1),\n  name TEXT,\n  title TEXT,\n  address TEXT,\n  city TEXT,\n  postal_code TEXT,\n  phone TEXT,\n  email TEXT,\n  siret TEXT,\n  adeli TEXT,\n  signature_path TEXT,\n  updated_at TEXT\n);\n\nCREATE TABLE IF NOT EXISTS invoices (\n  id SERIAL PRIMARY KEY,\n  patient_id INTEGER,\n  patient_name TEXT,\n  manual_recipient TEXT,\n  recipient_top_info_segments TEXT,\n  sessions TEXT NOT NULL,\n  total_amount DOUBLE PRECISION NOT NULL,\n  total_duration INTEGER NOT NULL,\n  period_start TEXT,\n  period_end TEXT,\n  created_at TEXT NOT NULL,\n  saved_path TEXT,\n  payment_status TEXT,\n  payment_method TEXT,\n  paid_at TEXT,\n  invoice_identifier TEXT\n);\n\nCREATE TABLE IF NOT EXISTS quotes (\n  id SERIAL PRIMARY KEY,\n  patient_id INTEGER,\n  patient_name TEXT,\n  manual_recipient TEXT,\n  sessions TEXT NOT NULL,\n  total_amount DOUBLE PRECISION NOT NULL,\n  total_duration INTEGER NOT NULL,\n  created_at TEXT NOT NULL,\n  saved_path TEXT,\n  quote_validity_days INTEGER,\n  payment_conditions TEXT,\n  quote_identifier TEXT\n);\n\nCREATE TABLE IF NOT EXISTS meta (\n  key TEXT PRIMARY KEY,\n  value TEXT NOT NULL\n);\n\nCREATE TABLE IF NOT EXISTS audit_log (\n  id SERIAL PRIMARY KEY,\n  timestamp TEXT NOT NULL,\n  action TEXT NOT NULL,\n  entity_type TEXT NOT NULL,\n  entity_id INTEGER,\n  details TEXT,\n  created_at TEXT NOT NULL\n);\n\nCREATE TABLE IF NOT EXISTS sync_changes (\n  id SERIAL PRIMARY KEY,\n  entity_type TEXT NOT NULL,\n  entity_id TEXT NOT NULL,\n  operation TEXT NOT NULL,\n  payload TEXT,\n  base_updated_at TEXT,\n  occurred_at TEXT NOT NULL,\n  status TEXT NOT NULL DEFAULT 'pending',\n  attempt_count INTEGER NOT NULL DEFAULT 0,\n  last_error TEXT\n);\n\nCREATE TABLE IF NOT EXISTS calendar_event_mappings (\n  id SERIAL PRIMARY KEY,\n  appointment_id INTEGER NOT NULL,\n  provider TEXT NOT NULL,\n  remote_event_id TEXT NOT NULL,\n  synced_at TEXT NOT NULL,\n  UNIQUE(appointment_id, provider)\n);\n\nCREATE INDEX IF NOT EXISTS idx_billing_sessions_patient_id ON billing_sessions(patient_id);\nCREATE INDEX IF NOT EXISTS idx_billing_sessions_date ON billing_sessions(date);\nCREATE INDEX IF NOT EXISTS idx_invoices_created_at ON invoices(created_at);\nCREATE INDEX IF NOT EXISTS idx_quotes_created_at ON quotes(created_at);\nCREATE INDEX IF NOT EXISTS idx_audit_log_timestamp ON audit_log(timestamp);\nCREATE INDEX IF NOT EXISTS idx_audit_log_entity ON audit_log(entity_type, entity_id);\nCREATE INDEX IF NOT EXISTS idx_sync_changes_status_occurred ON sync_changes(status, occurred_at);\nCREATE TABLE IF NOT EXISTS reminder_rules (\n  id SERIAL PRIMARY KEY,\n  is_enabled SMALLINT NOT NULL DEFAULT 1,\n  minutes_before_appointment INTEGER NOT NULL,\n  channel TEXT NOT NULL,\n  template_kind TEXT NOT NULL DEFAULT 'generic',\n  created_at TEXT NOT NULL,\n  updated_at TEXT NOT NULL\n);\n\nCREATE TABLE IF NOT EXISTS reminder_delivery_log (\n  id SERIAL PRIMARY KEY,\n  appointment_id INTEGER NOT NULL,\n  reminder_rule_id INTEGER NOT NULL,\n  channel TEXT NOT NULL,\n  recipient TEXT NOT NULL,\n  scheduled_for TEXT NOT NULL,\n  sent_at TEXT NOT NULL,\n  status TEXT NOT NULL,\n  error_message TEXT,\n  created_at TEXT NOT NULL,\n  UNIQUE(appointment_id, reminder_rule_id, scheduled_for)\n);\n\nCREATE INDEX IF NOT EXISTS idx_calendar_event_mappings_appointment_provider\n  ON calendar_event_mappings(appointment_id, provider);\nCREATE INDEX IF NOT EXISTS idx_reminder_rules_enabled_offset\n  ON reminder_rules(is_enabled, minutes_before_appointment);\nCREATE INDEX IF NOT EXISTS idx_reminder_delivery_log_appointment_rule\n  ON reminder_delivery_log(appointment_id, reminder_rule_id, scheduled_for);\n";
declare const POSTGRES_SCHEMA_MIGRATIONS: readonly string[];

export { type ApiResponse, type AuditAction, type AuditEntityType, type AuditLogEntry, type AuditLogFilters, type BillingInfo, type BillingSession, type BillingSessionListPageResult, type BillingSessionListQuery, type BillingSessionWithPatient, type CalendarProvider, type CalendarSyncConfig, type CalendarSyncResult, type CalendarSyncStatus, type CommercialAccessSnapshot, CommercialFeatureKey, CommercialPaymentModel, CommercialTier, type ConnectEmailInput, type CreateBillingSessionInput, type CreateInvoiceInput, type CreatePatientInput, type CreateQuoteInput, type CreateReminderRuleInput, DB_FILENAME, DEFAULT_RECIPIENT_DISPLAY_FIELDS, DEFAULT_RETENTION_SETTINGS, type DpiaData, type DueReminderTask, type EmailAuthType, type EmailConfigStatus, type EmailConnectionConfig, type EmailProvider, type EmailResult, type EmailTemplates, type FileOperationResult, type ImportResult, type Invoice, type InvoiceListPageResult, type InvoiceListQuery, MIN_APP_PASSWORD_LENGTH, type ManualRecipientInfo, type MissingAppointmentFromImport, type MonthlyRevenueListPageResult, type MonthlyRevenueListQuery, type MonthlyRevenueMonthSummary, type MonthlyRevenueMonthTotals, type MonthlyRevenuePatientSummary, type PDFGenerationResult, POSTGRES_SCHEMA_MIGRATIONS, POSTGRES_SCHEMA_SQL, type Patient, type PatientDataExport, type PatientImportMatch, type PatientListPageResult, type PatientListQuery, type PatientListSortBy, PaymentMethod, PaymentStatus, type Practitioner, type PractitionerInfo, type Quote, type QuoteListPageResult, type QuoteListQuery, type RecipientDisplayFields, type RecipientTopInfoSegment, type RecordReminderDeliveryInput, ReminderChannel, type ReminderDeliveryLogEntry, type ReminderDeliveryStatus, type ReminderProcessingResult, type ReminderRule, type ReminderTemplateKind, type RemoteSyncChange, type RetentionPreview, type RetentionSettings, type RopaActivity, type RopaData, SCHEMA_MIGRATIONS, SCHEMA_SQL, SYNC_META_KEYS, SYNC_PROTOCOL_VERSION, type SendEmailInput, type SessionAttendancePayment, type SyncChangeRecord, type SyncClientKind, type SyncConfig, type SyncConflict, type SyncConflictResolution, type SyncEntityType, type SyncHandshakeRequest, type SyncHandshakeResponse, type SyncMetaKey, type SyncOperation, type SyncProvider, type SyncStatus, type TriggerSyncResult, type UpdateBillingSessionInput, type UpdateInvoiceInput, type UpdatePatientInput, type UpdatePractitionerInput, type UpdateQuoteInput, type UpdateReminderRuleInput, VIEW_FEATURE_REQUIREMENTS, ViewName, isSessionCountedInRevenue, normalizeSessionPayment, normalizeSyncHandshakeResponse, paymentFieldsForReimport, withCancelledSessionUnpaid };
