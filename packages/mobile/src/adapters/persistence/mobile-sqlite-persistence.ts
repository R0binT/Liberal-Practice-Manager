import type {
  AppDataSnapshot,
  AuditLogInsert,
  PersistencePort,
  StoredEmailOAuth2Config,
} from '@practice-manager/application';
import {
  collectAllPatients,
  collectAllBillingSessionsWithPatient,
  collectAllInvoices,
  collectAllQuotes,
} from '@practice-manager/application';
import {
  PaymentStatus,
  isSessionCountedInRevenue,
  withCancelledSessionUnpaid,
  type AuditLogEntry,
  type AuditLogFilters,
  type BillingSession,
  type BillingSessionListPageResult,
  type BillingSessionListQuery,
  type CreatePatientInput,
  type EmailTemplates,
  type Invoice,
  type InvoiceListPageResult,
  type InvoiceListQuery,
  type ManualRecipientInfo,
  type MonthlyRevenueListPageResult,
  type MonthlyRevenueListQuery,
  type MonthlyRevenueMonthSummary,
  type MonthlyRevenuePatientSummary,
  type Patient,
  type PatientListPageResult,
  type PatientListQuery,
  type PatientListSortBy,
  type PaymentMethod,
  type Practitioner,
  type Quote,
  type QuoteListPageResult,
  type QuoteListQuery,
  type RecipientDisplayFields,
  type RecipientTopInfoSegment,
  type RemoteSyncChange,
  type SyncChangeRecord,
  type SyncEntityType,
  type SyncOperation,
  type UpdatePatientInput,
  type CreateReminderRuleInput,
  type DueReminderTask,
  ReminderChannel,
  type ReminderDeliveryLogEntry,
  type ReminderRule,
  type RecordReminderDeliveryInput,
  type UpdateReminderRuleInput,
} from '@practice-manager/shared';
import { openDatabaseSync, type SQLiteBindValue, type SQLiteDatabase } from 'expo-sqlite';

const DATABASE_NAME = 'practice-mobile.db';

const emptyInvoicePage = (): InvoiceListPageResult => ({
  invoices: [],
  totalCount: 0,
});

const emptyQuotePage = (): QuoteListPageResult => ({
  quotes: [],
  totalCount: 0,
  patientNames: [],
});

const rowToPatient = (row: Record<string, unknown>): Patient => ({
  id: row.id as number,
  firstName: (row.first_name as string) ?? '',
  lastName: (row.last_name as string) ?? '',
  dateOfBirth: (row.date_of_birth as string) ?? undefined,
  address: (row.address as string) ?? undefined,
  city: (row.city as string) ?? undefined,
  postalCode: (row.postal_code as string) ?? undefined,
  phone: (row.phone as string) ?? undefined,
  email: (row.email as string) ?? undefined,
  socialSecurityNumber: (row.social_security_number as string) ?? undefined,
  doctolibId: (row.doctolib_id as string) ?? undefined,
  notes: (row.notes as string) ?? undefined,
  consentGivenAt: (row.consent_given_at as string) ?? undefined,
  createdAt: row.created_at as string,
  updatedAt: row.updated_at as string,
});

const sortPatients = (a: Patient, b: Patient, sortBy: PatientListSortBy): number => {
  switch (sortBy) {
    case 'lastname-asc': {
      const cmp = (a.lastName ?? '').localeCompare(b.lastName ?? '', undefined, {
        sensitivity: 'base',
      });
      if (cmp !== 0) {
        return cmp;
      }
      return (a.firstName ?? '').localeCompare(b.firstName ?? '', undefined, {
        sensitivity: 'base',
      });
    }
    case 'lastname-desc': {
      const cmp = (b.lastName ?? '').localeCompare(a.lastName ?? '', undefined, {
        sensitivity: 'base',
      });
      if (cmp !== 0) {
        return cmp;
      }
      return (b.firstName ?? '').localeCompare(a.firstName ?? '', undefined, {
        sensitivity: 'base',
      });
    }
    case 'firstname-asc': {
      const cmp = (a.firstName ?? '').localeCompare(b.firstName ?? '', undefined, {
        sensitivity: 'base',
      });
      if (cmp !== 0) {
        return cmp;
      }
      return (a.lastName ?? '').localeCompare(b.lastName ?? '', undefined, {
        sensitivity: 'base',
      });
    }
    case 'firstname-desc': {
      const cmp = (b.firstName ?? '').localeCompare(a.firstName ?? '', undefined, {
        sensitivity: 'base',
      });
      if (cmp !== 0) {
        return cmp;
      }
      return (b.lastName ?? '').localeCompare(a.lastName ?? '', undefined, {
        sensitivity: 'base',
      });
    }
    case 'date-asc': {
      const aDate = a.createdAt ? new Date(a.createdAt).getTime() : 0;
      const bDate = b.createdAt ? new Date(b.createdAt).getTime() : 0;
      return aDate - bDate;
    }
    case 'date-desc': {
      const aDate = a.createdAt ? new Date(a.createdAt).getTime() : 0;
      const bDate = b.createdAt ? new Date(b.createdAt).getTime() : 0;
      return bDate - aDate;
    }
    default:
      return 0;
  }
};

const notImplemented = (feature: string): never => {
  throw new Error(`Mobile persistence: ${feature} is not implemented yet`);
};

/** Plain-text counterpart to desktop encrypted `[SUPPRIMÉ]` label (mobile DB is not field-encrypted). */
const ANONYMIZED_PATIENT_NAME = '[SUPPRIMÉ]';

const EMBEDDED_PATIENT_LIKE_KEYS: readonly string[] = [
  'patientId',
  'patient_id',
  'patientName',
  'firstName',
  'lastName',
  'dateOfBirth',
  'date_of_birth',
  'address',
  'city',
  'postalCode',
  'postal_code',
  'phone',
  'email',
  'socialSecurityNumber',
  'social_security_number',
  'doctolibId',
  'doctolib_id',
];

const anonymizeBillingSessionRecord = (session: BillingSession): BillingSession => {
  const anonymized: BillingSession = {
    ...session,
    patientId: 0,
    notes: undefined,
  };
  const record = anonymized as unknown as Record<string, unknown>;
  delete record.notes;
  for (const key of EMBEDDED_PATIENT_LIKE_KEYS) {
    if (key in record) {
      delete record[key];
    }
  }
  record.patientId = 0;
  return anonymized;
};

/**
 * Strips patient-linked fields from embedded invoice/quote session JSON (desktop parity, no crypto).
 */
const safeJsonParse = <T>(raw: string | null | undefined, fallback: T): T => {
  if (raw == null || raw === '') {
    return fallback;
  }
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
};

const parseSessionsColumn = (sessionsCell: unknown): BillingSession[] => {
  if (typeof sessionsCell !== 'string') {
    return [];
  }
  const parsed = safeJsonParse<unknown>(sessionsCell, []);
  return Array.isArray(parsed) ? (parsed as BillingSession[]) : [];
};

/** Desktop BillingView: invoice `totalAmount` / `totalDuration` = sum of line price and duration. */
const invoiceTotalsFromSessions = (
  sessions: readonly BillingSession[]
): { totalAmount: number; totalDuration: number } => {
  let totalAmount = 0;
  let totalDuration = 0;
  for (const s of sessions) {
    totalAmount += Number(s.price ?? 0);
    totalDuration += Math.floor(Number(s.duration ?? 0));
  }
  return { totalAmount, totalDuration };
};

/** Desktop QuotesView (PDF path): multiply price and duration by `(quantity || 1)`. */
const quoteTotalsFromSessions = (
  sessions: readonly BillingSession[]
): { totalAmount: number; totalDuration: number } => {
  let totalAmount = 0;
  let totalDuration = 0;
  for (const s of sessions) {
    const qtyRaw = s.quantity;
    const qty =
      qtyRaw != null && Number.isFinite(qtyRaw) && Math.floor(Number(qtyRaw)) > 0
        ? Math.floor(Number(qtyRaw))
        : 1;
    totalAmount += Number(s.price ?? 0) * qty;
    totalDuration += Math.floor(Number(s.duration ?? 0)) * qty;
  }
  return { totalAmount, totalDuration };
};

const nullableText = (value: unknown): string | undefined => {
  if (value == null) {
    return undefined;
  }
  const text = String(value);
  return text.length === 0 ? undefined : text;
};

const rowToInvoice = (row: Record<string, unknown>): Invoice => {
  const manualRecipient = row.manual_recipient
    ? safeJsonParse<ManualRecipientInfo | undefined>(row.manual_recipient as string, undefined)
    : undefined;
  const recipientTopInfoSegments = row.recipient_top_info_segments
    ? safeJsonParse<RecipientTopInfoSegment[][] | undefined>(
        row.recipient_top_info_segments as string,
        undefined
      )
    : undefined;
  const recipientDisplayFields = row.recipient_display_fields
    ? safeJsonParse<RecipientDisplayFields | undefined>(
        row.recipient_display_fields as string,
        undefined
      )
    : undefined;
  return {
    id: row.id as number,
    patientId: (row.patient_id as number | null) ?? undefined,
    patientName: nullableText(row.patient_name),
    manualRecipient: manualRecipient ?? undefined,
    recipientTopInfoSegments: recipientTopInfoSegments ?? undefined,
    recipientDisplayFields: recipientDisplayFields ?? undefined,
    sessions: parseSessionsColumn(row.sessions),
    totalAmount: Number(row.total_amount ?? 0),
    totalDuration: Math.floor(Number(row.total_duration ?? 0)),
    periodStart: nullableText(row.period_start),
    periodEnd: nullableText(row.period_end),
    createdAt: String(row.created_at ?? ''),
    savedPath: nullableText(row.saved_path),
    paymentStatus: nullableText(row.payment_status) as PaymentStatus | undefined,
    paymentMethod: nullableText(row.payment_method) as PaymentMethod | undefined,
    paidAt: nullableText(row.paid_at),
    invoiceIdentifier: nullableText(row.invoice_identifier),
  };
};

const rowToBillingSession = (row: Record<string, unknown>): BillingSession => ({
  id: row.id as number,
  patientId: row.patient_id as number,
  date: String(row.date ?? ''),
  duration: Math.floor(Number(row.duration ?? 0)),
  price: Number(row.price ?? 0),
  quantity: row.quantity == null ? undefined : Number(row.quantity),
  notes: nullableText(row.notes),
  paymentStatus: nullableText(row.payment_status) as PaymentStatus | undefined,
  paymentMethod: nullableText(row.payment_method) as PaymentMethod | undefined,
  paidAt: nullableText(row.paid_at),
  cancelled: Number(row.cancelled) === 1,
  noShow: Number(row.no_show) === 1,
  doctolibAppointmentId:
    typeof row.doctolib_appointment_id === 'string' && row.doctolib_appointment_id.length > 0
      ? row.doctolib_appointment_id
      : undefined,
  importKeep: Number(row.import_keep) === 1,
  createdAt: String(row.created_at ?? ''),
});

const mapJoinedBillingRowToSessionWithPatient = (
  row: Record<string, unknown>
): BillingSession & { patient: Patient } => {
  const session = rowToBillingSession(row);
  const patient: Patient = {
    id: row.p_id as number,
    firstName: String(row.p_first_name ?? ''),
    lastName: String(row.p_last_name ?? ''),
  };
  return { ...session, patient };
};

const rowToPractitioner = (row: Record<string, unknown>): Practitioner => ({
  id: row.id as number,
  name: nullableText(row.name),
  title: nullableText(row.title),
  address: nullableText(row.address),
  city: nullableText(row.city),
  postalCode: nullableText(row.postal_code),
  phone: nullableText(row.phone),
  email: nullableText(row.email),
  siret: nullableText(row.siret),
  adeli: nullableText(row.adeli),
  signaturePath: nullableText(row.signature_path),
  updatedAt: nullableText(row.updated_at),
});

const rowToQuote = (row: Record<string, unknown>): Quote => {
  const manualRecipient = row.manual_recipient
    ? safeJsonParse<ManualRecipientInfo | undefined>(row.manual_recipient as string, undefined)
    : undefined;
  const recipientDisplayFields = row.recipient_display_fields
    ? safeJsonParse<RecipientDisplayFields | undefined>(
        row.recipient_display_fields as string,
        undefined
      )
    : undefined;
  return {
    id: row.id as number,
    patientId: (row.patient_id as number | null) ?? undefined,
    patientName: nullableText(row.patient_name),
    manualRecipient: manualRecipient ?? undefined,
    recipientDisplayFields: recipientDisplayFields ?? undefined,
    sessions: parseSessionsColumn(row.sessions),
    totalAmount: Number(row.total_amount ?? 0),
    totalDuration: Math.floor(Number(row.total_duration ?? 0)),
    createdAt: String(row.created_at ?? ''),
    savedPath: nullableText(row.saved_path),
    quoteValidityDays:
      row.quote_validity_days == null ? undefined : Math.floor(Number(row.quote_validity_days)),
    paymentConditions: nullableText(row.payment_conditions),
    quoteIdentifier: nullableText(row.quote_identifier),
  };
};

const toVariadicBinds = (params: readonly unknown[]): SQLiteBindValue[] =>
  params.map(param => param as SQLiteBindValue);

const quotePatientNamesFromPage = (quotes: readonly Quote[]): string[] =>
  Array.from(
    new Set(
      quotes
        .map(quote => (quote.patientName || quote.manualRecipient?.name || '').trim())
        .filter(name => name.length > 0)
    )
  )
    .sort((a, b) => a.localeCompare(b, undefined, { sensitivity: 'base' }))
    .slice(0, 10);

const anonymizeSessionsJsonPayload = (sessionsJson: string): string => {
  try {
    const parsed = JSON.parse(sessionsJson) as unknown;
    if (!Array.isArray(parsed)) {
      return '[]';
    }
    const anonymizedSessions = parsed.map((entry: unknown) => {
      if (entry == null || typeof entry !== 'object') {
        return entry;
      }
      return anonymizeBillingSessionRecord({ ...(entry as BillingSession) });
    });
    return JSON.stringify(anonymizedSessions);
  } catch (error) {
    console.error('[GDPR] Failed to parse sessions JSON for anonymization:', error);
    return '[]';
  }
};

/**
 * SQLite-backed {@link PersistencePort} for the mobile app: patients, billing sessions,
 * practitioner (read + import/export), meta, invoice/quote reads, identifiers, GDPR helpers;
 * most mutating billing paths remain unimplemented until parity grows.
 */
export class MobileSqlitePersistence implements PersistencePort {
  private db: SQLiteDatabase | null = null;

  private getDb(): SQLiteDatabase {
    if (this.db == null) {
      throw new Error('MobileSqlitePersistence: database not initialized');
    }
    return this.db;
  }

  public async ensureInitialized(): Promise<void> {
    if (this.db != null) {
      return;
    }
    this.db = openDatabaseSync(DATABASE_NAME);
    this.db.execSync(`
      PRAGMA journal_mode = WAL;
      PRAGMA foreign_keys = ON;
      PRAGMA busy_timeout = 10000;
      PRAGMA synchronous = FULL;
      PRAGMA secure_delete = ON;
      CREATE TABLE IF NOT EXISTS meta (
        key TEXT PRIMARY KEY NOT NULL,
        value TEXT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS patients (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        first_name TEXT NOT NULL DEFAULT '',
        last_name TEXT NOT NULL DEFAULT '',
        date_of_birth TEXT,
        address TEXT,
        city TEXT,
        postal_code TEXT,
        phone TEXT,
        email TEXT,
        social_security_number TEXT,
        doctolib_id TEXT,
        notes TEXT,
        consent_given_at TEXT,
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
        cancelled INTEGER DEFAULT 0,
        no_show INTEGER DEFAULT 0,
        doctolib_appointment_id TEXT,
        import_keep INTEGER NOT NULL DEFAULT 0,
        created_at TEXT NOT NULL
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
        recipient_display_fields TEXT,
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
        recipient_display_fields TEXT,
        sessions TEXT NOT NULL,
        total_amount REAL NOT NULL,
        total_duration INTEGER NOT NULL,
        created_at TEXT NOT NULL,
        saved_path TEXT,
        quote_validity_days INTEGER,
        payment_conditions TEXT,
        quote_identifier TEXT
      );
      CREATE INDEX IF NOT EXISTS idx_billing_sessions_patient_id ON billing_sessions(patient_id);
      CREATE INDEX IF NOT EXISTS idx_invoices_created_at ON invoices(created_at);
      CREATE INDEX IF NOT EXISTS idx_quotes_created_at ON quotes(created_at);
      CREATE INDEX IF NOT EXISTS idx_reminder_rules_enabled_offset ON reminder_rules(is_enabled, minutes_before_appointment);
      CREATE INDEX IF NOT EXISTS idx_reminder_delivery_log_appointment_rule ON reminder_delivery_log(appointment_id, reminder_rule_id, scheduled_for);
    `);
    try {
      this.db.execSync('PRAGMA trusted_schema = OFF;');
    } catch {
      /* Some SQLite builds reject this pragma; ignore. */
    }
    this.applyInvoiceQuoteColumnMigrations();
  }

  /**
   * Best-effort `ALTER TABLE` for DBs created before optional columns existed.
   */
  private applyInvoiceQuoteColumnMigrations(): void {
    const db = this.getDb();
    const invoiceCols = db.getAllSync<{ name: string }>('PRAGMA table_info(invoices)');
    const hasInvoiceRecipientDf = invoiceCols.some(c => c.name === 'recipient_display_fields');
    if (!hasInvoiceRecipientDf) {
      try {
        db.execSync('ALTER TABLE invoices ADD COLUMN recipient_display_fields TEXT');
      } catch {
        /* column may already exist on race */
      }
    }
    const billingSessionCols = db.getAllSync<{ name: string }>(
      'PRAGMA table_info(billing_sessions)'
    );
    const hasNoShowColumn = billingSessionCols.some(c => c.name === 'no_show');
    if (!hasNoShowColumn) {
      try {
        db.execSync('ALTER TABLE billing_sessions ADD COLUMN no_show INTEGER DEFAULT 0');
      } catch {
        /* column may already exist on race */
      }
    }
    const hasDoctolibAppointmentId = billingSessionCols.some(
      column => column.name === 'doctolib_appointment_id'
    );
    if (!hasDoctolibAppointmentId) {
      try {
        db.execSync('ALTER TABLE billing_sessions ADD COLUMN doctolib_appointment_id TEXT');
      } catch {
        /* column may already exist on race */
      }
    }
    const hasImportKeep = billingSessionCols.some(column => column.name === 'import_keep');
    if (!hasImportKeep) {
      try {
        db.execSync(
          'ALTER TABLE billing_sessions ADD COLUMN import_keep INTEGER NOT NULL DEFAULT 0'
        );
      } catch {
        /* column may already exist on race */
      }
    }
    try {
      db.execSync(
        `CREATE UNIQUE INDEX IF NOT EXISTS idx_billing_sessions_doctolib_appointment_id
         ON billing_sessions(doctolib_appointment_id)
         WHERE doctolib_appointment_id IS NOT NULL`
      );
    } catch {
      /* index is created once the appointment id column exists */
    }
    db.runSync(
      `UPDATE billing_sessions
       SET payment_status = ?, payment_method = NULL, paid_at = NULL
       WHERE cancelled = 1
         AND (
           COALESCE(payment_status, '') != ?
           OR payment_method IS NOT NULL
           OR paid_at IS NOT NULL
         )`,
      [PaymentStatus.UNPAID, PaymentStatus.UNPAID]
    );
    const reminderRuleCols = db.getAllSync<{ name: string }>('PRAGMA table_info(reminder_rules)');
    if (reminderRuleCols.length === 0) {
      try {
        db.execSync(`CREATE TABLE IF NOT EXISTS reminder_rules (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          is_enabled INTEGER NOT NULL DEFAULT 1,
          minutes_before_appointment INTEGER NOT NULL,
          channel TEXT NOT NULL,
          template_kind TEXT NOT NULL DEFAULT 'generic',
          created_at TEXT NOT NULL,
          updated_at TEXT NOT NULL
        )`);
      } catch {
        /* table may already exist on race */
      }
    }
    const reminderLogCols = db.getAllSync<{ name: string }>(
      'PRAGMA table_info(reminder_delivery_log)'
    );
    if (reminderLogCols.length === 0) {
      try {
        db.execSync(`CREATE TABLE IF NOT EXISTS reminder_delivery_log (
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
        )`);
      } catch {
        /* table may already exist on race */
      }
    }
    const quoteCols = db.getAllSync<{ name: string }>('PRAGMA table_info(quotes)');
    const hasQuoteRecipientDf = quoteCols.some(c => c.name === 'recipient_display_fields');
    if (!hasQuoteRecipientDf) {
      try {
        db.execSync('ALTER TABLE quotes ADD COLUMN recipient_display_fields TEXT');
      } catch {
        /* column may already exist on race */
      }
    }
  }

  private parseYearCounters(metaKey: string): Record<string, number> {
    const raw = this.getMetaValue(metaKey);
    if (raw == null || raw === '') {
      return {};
    }
    try {
      const parsed = JSON.parse(raw) as unknown;
      if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
        return {};
      }
      const out: Record<string, number> = {};
      for (const [year, value] of Object.entries(parsed)) {
        if (typeof value === 'number' && Number.isFinite(value)) {
          out[year] = value;
        }
      }
      return out;
    } catch {
      return {};
    }
  }

  public async close(): Promise<void> {
    if (this.db != null) {
      this.db.closeSync();
      this.db = null;
    }
  }

  public async migrateSensitiveDataToEncrypted(): Promise<void> {}

  public exportData(): AppDataSnapshot {
    const patients = collectAllPatients(params => this.listPatientsPage(params), {
      searchQuery: '',
      sortBy: 'lastname-asc',
    });
    const billingJoined = collectAllBillingSessionsWithPatient(
      params => this.listBillingSessionsPage(params),
      { patientNameQuery: '', dateFrom: '', dateTo: '' }
    );
    const billingSessions = billingJoined.map(({ patient: _ignored, ...session }) => session);
    const invoices = collectAllInvoices(params => this.listInvoicesPage(params), {
      patientNameQuery: '',
      createdFrom: '',
      createdTo: '',
    });
    const quotes = collectAllQuotes(params => this.listQuotesPage(params), {
      patientNameQuery: '',
      createdFrom: '',
      createdTo: '',
    });
    const practitioner = this.getPractitioner();
    const reminderRules = this.listReminderRules();
    const reminderDeliveryRows = this.getDb().getAllSync<Record<string, unknown>>(
      'SELECT * FROM reminder_delivery_log ORDER BY datetime(created_at) DESC'
    );
    const nextPatientId = Math.max(1, ...patients.map(patient => patient.id ?? 0)) + 1;
    const nextSessionId = Math.max(1, ...billingSessions.map(session => session.id ?? 0)) + 1;
    const nextInvoiceId = Math.max(1, ...invoices.map(invoice => invoice.id ?? 0)) + 1;
    const nextQuoteId = Math.max(1, ...quotes.map(quote => quote.id ?? 0)) + 1;
    return {
      patients,
      billingSessions,
      invoices,
      quotes,
      practitioner,
      reminderRules,
      reminderDeliveryLog: reminderDeliveryRows.map(row => ({
        id: row.id as number,
        appointmentId: row.appointment_id as number,
        reminderRuleId: row.reminder_rule_id as number,
        channel: row.channel as ReminderChannel,
        recipient: String(row.recipient ?? ''),
        scheduledFor: String(row.scheduled_for ?? ''),
        sentAt: String(row.sent_at ?? ''),
        status: row.status as 'sent' | 'failed',
        errorMessage: (row.error_message as string) ?? undefined,
        createdAt: String(row.created_at ?? ''),
      })),
      nextPatientId,
      nextSessionId,
      nextInvoiceId,
      nextQuoteId,
      invoiceCountersByYear: this.parseYearCounters('invoiceCountersByYear'),
      quoteCountersByYear: this.parseYearCounters('quoteCountersByYear'),
    };
  }

  public importData(data: AppDataSnapshot): void {
    if (data == null || typeof data !== 'object') {
      throw new Error('Invalid data format');
    }
    const db = this.getDb();
    db.runSync('BEGIN IMMEDIATE');
    try {
      db.runSync('DELETE FROM invoices');
      db.runSync('DELETE FROM quotes');
      db.runSync('DELETE FROM billing_sessions');
      db.runSync('DELETE FROM practitioner');
      db.runSync('DELETE FROM reminder_delivery_log');
      db.runSync('DELETE FROM reminder_rules');
      db.runSync('DELETE FROM patients');
      db.runSync('DELETE FROM meta');

      for (const patient of data.patients ?? []) {
        if (typeof patient.id !== 'number') {
          throw new Error(
            'Mobile import: each patient must include a numeric id. Export a full backup JSON from the desktop app (données / sauvegarde), not a raw facturation.db file.'
          );
        }
        db.runSync(
          `INSERT INTO patients (
            id, first_name, last_name, date_of_birth, address, city, postal_code, phone, email,
            social_security_number, doctolib_id, notes, consent_given_at, created_at, updated_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            patient.id,
            patient.firstName ?? '',
            patient.lastName ?? '',
            patient.dateOfBirth ?? null,
            patient.address ?? null,
            patient.city ?? null,
            patient.postalCode ?? null,
            patient.phone ?? null,
            patient.email ?? null,
            patient.socialSecurityNumber ?? null,
            patient.doctolibId ?? null,
            patient.notes ?? null,
            patient.consentGivenAt ?? null,
            patient.createdAt ?? new Date().toISOString(),
            patient.updatedAt ?? new Date().toISOString(),
          ]
        );
      }

      if (data.practitioner != null) {
        const pr = data.practitioner;
        db.runSync(
          `INSERT INTO practitioner (
            id, name, title, address, city, postal_code, phone, email, siret, adeli, signature_path, updated_at
          ) VALUES (1, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            pr.name ?? null,
            pr.title ?? null,
            pr.address ?? null,
            pr.city ?? null,
            pr.postalCode ?? null,
            pr.phone ?? null,
            pr.email ?? null,
            pr.siret ?? null,
            pr.adeli ?? null,
            pr.signaturePath ?? null,
            pr.updatedAt ?? null,
          ]
        );
      }

      for (const session of data.billingSessions ?? []) {
        if (typeof session.id !== 'number') {
          throw new Error('Mobile import: each billing session must include a numeric id.');
        }
        db.runSync(
          `INSERT INTO billing_sessions (
            id, patient_id, date, duration, price, quantity, notes, payment_status, payment_method, paid_at, cancelled, no_show, doctolib_appointment_id, import_keep, created_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            session.id,
            session.patientId,
            session.date,
            session.duration,
            session.price,
            session.quantity ?? null,
            session.notes ?? null,
            session.paymentStatus ?? null,
            session.paymentMethod ?? null,
            session.paidAt ?? null,
            session.cancelled === true ? 1 : 0,
            session.noShow === true ? 1 : 0,
            session.doctolibAppointmentId?.trim() || null,
            session.importKeep === true ? 1 : 0,
            session.createdAt ?? new Date().toISOString(),
          ]
        );
      }

      for (const invoice of data.invoices ?? []) {
        if (typeof invoice.id !== 'number') {
          throw new Error('Mobile import: each invoice must include a numeric id.');
        }
        db.runSync(
          `INSERT INTO invoices (
            id, patient_id, patient_name, manual_recipient, recipient_top_info_segments,
            recipient_display_fields, sessions, total_amount, total_duration, period_start, period_end,
            created_at, saved_path, payment_status, payment_method, paid_at, invoice_identifier
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            invoice.id,
            invoice.patientId ?? null,
            invoice.patientName ?? null,
            invoice.manualRecipient ? JSON.stringify(invoice.manualRecipient) : null,
            invoice.recipientTopInfoSegments
              ? JSON.stringify(invoice.recipientTopInfoSegments)
              : null,
            invoice.recipientDisplayFields ? JSON.stringify(invoice.recipientDisplayFields) : null,
            JSON.stringify(invoice.sessions ?? []),
            invoice.totalAmount,
            invoice.totalDuration,
            invoice.periodStart ?? null,
            invoice.periodEnd ?? null,
            invoice.createdAt,
            invoice.savedPath ?? null,
            invoice.paymentStatus ?? null,
            invoice.paymentMethod ?? null,
            invoice.paidAt ?? null,
            invoice.invoiceIdentifier ?? null,
          ]
        );
      }

      for (const quote of data.quotes ?? []) {
        if (typeof quote.id !== 'number') {
          throw new Error('Mobile import: each quote must include a numeric id.');
        }
        db.runSync(
          `INSERT INTO quotes (
            id, patient_id, patient_name, manual_recipient, recipient_display_fields, sessions,
            total_amount, total_duration, created_at, saved_path, quote_validity_days,
            payment_conditions, quote_identifier
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            quote.id,
            quote.patientId ?? null,
            quote.patientName ?? null,
            quote.manualRecipient ? JSON.stringify(quote.manualRecipient) : null,
            quote.recipientDisplayFields ? JSON.stringify(quote.recipientDisplayFields) : null,
            JSON.stringify(quote.sessions ?? []),
            quote.totalAmount,
            quote.totalDuration,
            quote.createdAt,
            quote.savedPath ?? null,
            quote.quoteValidityDays ?? null,
            quote.paymentConditions ?? null,
            quote.quoteIdentifier ?? null,
          ]
        );
      }

      for (const rule of data.reminderRules ?? []) {
        db.runSync(
          `INSERT INTO reminder_rules (id, is_enabled, minutes_before_appointment, channel, template_kind, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?)`,
          [
            rule.id ?? null,
            rule.isEnabled ? 1 : 0,
            rule.minutesBeforeAppointment,
            rule.channel,
            rule.templateKind,
            rule.createdAt ?? new Date().toISOString(),
            rule.updatedAt ?? new Date().toISOString(),
          ]
        );
      }

      for (const entry of data.reminderDeliveryLog ?? []) {
        db.runSync(
          `INSERT INTO reminder_delivery_log (appointment_id, reminder_rule_id, channel, recipient, scheduled_for, sent_at, status, error_message, created_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            entry.appointmentId,
            entry.reminderRuleId,
            entry.channel,
            entry.recipient,
            entry.scheduledFor,
            entry.sentAt,
            entry.status,
            entry.errorMessage ?? null,
            entry.createdAt ?? new Date().toISOString(),
          ]
        );
      }

      this.setMetaValue('invoiceCountersByYear', JSON.stringify(data.invoiceCountersByYear ?? {}));
      this.setMetaValue('quoteCountersByYear', JSON.stringify(data.quoteCountersByYear ?? {}));

      const maxPatient = db.getFirstSync<{ m: number }>(
        'SELECT COALESCE(MAX(id), 0) as m FROM patients'
      );
      const maxSession = db.getFirstSync<{ m: number }>(
        'SELECT COALESCE(MAX(id), 0) as m FROM billing_sessions'
      );
      const maxInvoice = db.getFirstSync<{ m: number }>(
        'SELECT COALESCE(MAX(id), 0) as m FROM invoices'
      );
      const maxQuote = db.getFirstSync<{ m: number }>(
        'SELECT COALESCE(MAX(id), 0) as m FROM quotes'
      );
      db.runSync("INSERT OR REPLACE INTO sqlite_sequence (name, seq) VALUES ('patients', ?)", [
        maxPatient?.m ?? 0,
      ]);
      db.runSync(
        "INSERT OR REPLACE INTO sqlite_sequence (name, seq) VALUES ('billing_sessions', ?)",
        [maxSession?.m ?? 0]
      );
      db.runSync("INSERT OR REPLACE INTO sqlite_sequence (name, seq) VALUES ('invoices', ?)", [
        maxInvoice?.m ?? 0,
      ]);
      db.runSync("INSERT OR REPLACE INTO sqlite_sequence (name, seq) VALUES ('quotes', ?)", [
        maxQuote?.m ?? 0,
      ]);

      db.runSync('COMMIT');
    } catch (error) {
      try {
        db.runSync('ROLLBACK');
      } catch {
        /* ignore rollback errors */
      }
      throw error;
    }
  }

  public getMetaValue(key: string): string | undefined {
    const row = this.getDb().getFirstSync<{ value: string }>(
      'SELECT value FROM meta WHERE key = ?',
      key
    );
    return row?.value;
  }

  public setMetaValue(key: string, value: string): void {
    this.getDb().runSync('INSERT OR REPLACE INTO meta (key, value) VALUES (?, ?)', [key, value]);
  }

  public listReminderRules(): ReminderRule[] {
    const rows = this.getDb().getAllSync<Record<string, unknown>>(
      'SELECT * FROM reminder_rules ORDER BY minutes_before_appointment DESC, id ASC'
    );
    return rows.map(row => ({
      id: row.id as number,
      isEnabled: Number(row.is_enabled) === 1,
      minutesBeforeAppointment: Number(row.minutes_before_appointment ?? 0),
      channel: row.channel as ReminderChannel,
      templateKind: (row.template_kind as 'generic') ?? 'generic',
      createdAt: String(row.created_at ?? ''),
      updatedAt: String(row.updated_at ?? ''),
    }));
  }

  public createReminderRule(input: CreateReminderRuleInput): ReminderRule {
    const now = new Date().toISOString();
    const result = this.getDb().runSync(
      `INSERT INTO reminder_rules (is_enabled, minutes_before_appointment, channel, template_kind, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [
        input.isEnabled ? 1 : 0,
        input.minutesBeforeAppointment,
        input.channel,
        input.templateKind,
        now,
        now,
      ]
    );
    const id = Number(result.lastInsertRowId);
    const row = this.getDb().getFirstSync<Record<string, unknown>>(
      'SELECT * FROM reminder_rules WHERE id = ?',
      id
    );
    if (!row) {
      throw new Error('Failed to create reminder rule');
    }
    return {
      id: row.id as number,
      isEnabled: Number(row.is_enabled) === 1,
      minutesBeforeAppointment: Number(row.minutes_before_appointment ?? 0),
      channel: row.channel as ReminderChannel,
      templateKind: (row.template_kind as 'generic') ?? 'generic',
      createdAt: String(row.created_at ?? ''),
      updatedAt: String(row.updated_at ?? ''),
    };
  }

  public updateReminderRule(id: number, input: UpdateReminderRuleInput): ReminderRule {
    const existing = this.getDb().getFirstSync<Record<string, unknown>>(
      'SELECT * FROM reminder_rules WHERE id = ?',
      id
    );
    if (!existing) {
      throw new Error(`Reminder rule with id ${id} not found`);
    }
    const now = new Date().toISOString();
    const next = {
      isEnabled: input.isEnabled ?? Number(existing.is_enabled) === 1,
      minutesBeforeAppointment:
        input.minutesBeforeAppointment ?? Number(existing.minutes_before_appointment ?? 0),
      channel: input.channel ?? (existing.channel as ReminderChannel),
      templateKind: input.templateKind ?? (existing.template_kind as 'generic') ?? 'generic',
    };
    this.getDb().runSync(
      `UPDATE reminder_rules
       SET is_enabled = ?, minutes_before_appointment = ?, channel = ?, template_kind = ?, updated_at = ?
       WHERE id = ?`,
      [
        next.isEnabled ? 1 : 0,
        next.minutesBeforeAppointment,
        next.channel,
        next.templateKind,
        now,
        id,
      ]
    );
    const row = this.getDb().getFirstSync<Record<string, unknown>>(
      'SELECT * FROM reminder_rules WHERE id = ?',
      id
    );
    if (!row) {
      throw new Error(`Reminder rule with id ${id} not found after update`);
    }
    return {
      id: row.id as number,
      isEnabled: Number(row.is_enabled) === 1,
      minutesBeforeAppointment: Number(row.minutes_before_appointment ?? 0),
      channel: row.channel as ReminderChannel,
      templateKind: (row.template_kind as 'generic') ?? 'generic',
      createdAt: String(row.created_at ?? ''),
      updatedAt: String(row.updated_at ?? ''),
    };
  }

  public deleteReminderRule(id: number): boolean {
    const result = this.getDb().runSync('DELETE FROM reminder_rules WHERE id = ?', id);
    return (result.changes ?? 0) > 0;
  }

  public listDueReminderTasks(atIso: string): DueReminderTask[] {
    const rows = this.getDb().getAllSync<Record<string, unknown>>(
      `SELECT
         s.id AS appointment_id,
         rr.id AS reminder_rule_id,
         rr.channel AS channel,
         datetime(s.date, '-' || rr.minutes_before_appointment || ' minutes') AS scheduled_for,
         s.patient_id AS patient_id,
         p.email AS patient_email,
         p.first_name AS patient_first_name,
         p.last_name AS patient_last_name,
         s.date AS appointment_date
       FROM billing_sessions s
       JOIN reminder_rules rr ON rr.is_enabled = 1
       JOIN patients p ON p.id = s.patient_id
       WHERE COALESCE(s.cancelled, 0) != 1
         AND COALESCE(s.no_show, 0) != 1
         AND datetime(s.date, '-' || rr.minutes_before_appointment || ' minutes') <= datetime(?)
         AND datetime(s.date) >= datetime(?)`,
      atIso,
      atIso
    );

    return rows
      .map(row => ({
        appointmentId: Number(row.appointment_id),
        reminderRuleId: Number(row.reminder_rule_id),
        channel: row.channel as ReminderChannel,
        scheduledFor: new Date(`${String(row.scheduled_for)}Z`).toISOString(),
        patientId: Number(row.patient_id),
        patientEmail: String(row.patient_email ?? ''),
        patientFirstName: String(row.patient_first_name ?? ''),
        patientLastName: String(row.patient_last_name ?? ''),
        appointmentDate: String(row.appointment_date ?? ''),
      }))
      .filter(task => task.patientEmail.trim().length > 0);
  }

  public hasReminderDeliveryLogEntry(
    appointmentId: number,
    reminderRuleId: number,
    scheduledFor: string
  ): boolean {
    const row = this.getDb().getFirstSync<Record<string, unknown>>(
      `SELECT id FROM reminder_delivery_log
       WHERE appointment_id = ? AND reminder_rule_id = ? AND scheduled_for = ?
       LIMIT 1`,
      appointmentId,
      reminderRuleId,
      scheduledFor
    );
    return row != null;
  }

  public recordReminderDeliveryLogEntry(
    input: RecordReminderDeliveryInput
  ): ReminderDeliveryLogEntry {
    const createdAt = new Date().toISOString();
    const result = this.getDb().runSync(
      `INSERT OR REPLACE INTO reminder_delivery_log (
         appointment_id, reminder_rule_id, channel, recipient, scheduled_for, sent_at, status, error_message, created_at
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        input.appointmentId,
        input.reminderRuleId,
        input.channel,
        input.recipient,
        input.scheduledFor,
        input.sentAt,
        input.status,
        input.errorMessage ?? null,
        createdAt,
      ]
    );
    const id = Number(result.lastInsertRowId);
    const row = this.getDb().getFirstSync<Record<string, unknown>>(
      'SELECT * FROM reminder_delivery_log WHERE id = ?',
      id
    );
    if (!row) {
      throw new Error('Failed to write reminder delivery log entry');
    }
    return {
      id: row.id as number,
      appointmentId: Number(row.appointment_id),
      reminderRuleId: Number(row.reminder_rule_id),
      channel: row.channel as ReminderChannel,
      recipient: String(row.recipient ?? ''),
      scheduledFor: String(row.scheduled_for ?? ''),
      sentAt: String(row.sent_at ?? ''),
      status: row.status as 'sent' | 'failed',
      errorMessage: (row.error_message as string) ?? undefined,
      createdAt: String(row.created_at ?? ''),
    };
  }

  public hasMeaningfulUserDataBeforeSecurityInit(): boolean {
    const row = this.getDb().getFirstSync<{ c: number }>('SELECT COUNT(*) as c FROM patients');
    return (row?.c ?? 0) > 0;
  }

  public runRawUpdate(_sql: string, _params: unknown[]): number {
    notImplemented('runRawUpdate');
    return 0;
  }

  public runInTransaction<T>(callback: () => T): T {
    let result: T | undefined;
    this.getDb().withTransactionSync(() => {
      result = callback();
    });
    return result as T;
  }

  public insertAuditLog(_entry: AuditLogInsert): void {}

  public getAuditLog(_filters?: AuditLogFilters): AuditLogEntry[] {
    return [];
  }

  public getAuditLogCount(_filters?: AuditLogFilters): number {
    return 0;
  }

  public purgeExpiredAuditLogs(_months: number): number {
    return 0;
  }

  public getEmailOAuth2Config(): StoredEmailOAuth2Config {
    return null;
  }

  public saveEmailOAuth2Config(
    _provider: string,
    _authType: 'oauth2' | 'appPassword',
    _email: string,
    _secret: string
  ): void {}

  public clearEmailOAuth2Config(): void {}

  public getEmailTemplates(): EmailTemplates {
    return {};
  }

  public saveEmailTemplates(_templates: EmailTemplates): void {}

  public getCalendarSyncConfig(): { enabled: boolean; defaultCalendarId?: string } {
    return { enabled: false };
  }

  public saveCalendarSyncConfig(_config: { enabled: boolean; defaultCalendarId?: string }): void {}

  public getCalendarEventMapping(
    _appointmentId: number,
    _provider: string
  ): { remoteEventId: string; syncedAt: string } | undefined {
    return undefined;
  }

  public saveCalendarEventMapping(
    _appointmentId: number,
    _provider: string,
    _remoteEventId: string
  ): void {}

  public deleteCalendarEventMapping(_appointmentId: number, _provider: string): void {}

  public deleteAllCalendarEventMappingsForAppointment(_appointmentId: number): void {}

  public createSyncChange(_change: {
    entityType: SyncEntityType;
    entityId: string;
    operation: SyncOperation;
    payload?: Record<string, unknown>;
    baseUpdatedAt?: string;
  }): void {}

  public applyRemoteSyncChanges(_changes: RemoteSyncChange[]): number {
    return 0;
  }

  public listPendingSyncChanges(_limit?: number): SyncChangeRecord[] {
    return [];
  }

  public getPendingSyncChangesCount(): number {
    return 0;
  }

  public markSyncChangesSynced(_changeIds: number[]): void {}

  public markSyncChangesFailed(_changeIds: number[], _errorMessage: string): void {}

  public listPatientsPage(params: PatientListQuery): PatientListPageResult {
    const pageSize = Math.min(100, Math.max(1, Math.floor(params.pageSize)));
    const page = Math.max(0, Math.floor(params.page));
    const offset = page * pageSize;
    const searchQuery = params.searchQuery.trim().toLowerCase();
    const rows = this.getDb().getAllSync<Record<string, unknown>>('SELECT * FROM patients');
    let filtered = rows.map(row => rowToPatient(row));
    if (searchQuery.length > 0) {
      filtered = filtered.filter(patient => {
        const fullName = `${patient.firstName} ${patient.lastName}`.toLowerCase();
        const phone = patient.phone?.toLowerCase() ?? '';
        const email = patient.email?.toLowerCase() ?? '';
        const city = patient.city?.toLowerCase() ?? '';
        const address = patient.address?.toLowerCase() ?? '';
        return (
          fullName.includes(searchQuery) ||
          phone.includes(searchQuery) ||
          email.includes(searchQuery) ||
          city.includes(searchQuery) ||
          address.includes(searchQuery)
        );
      });
    }
    const sorted = [...filtered].sort((a, b) => sortPatients(a, b, params.sortBy));
    const totalCount = sorted.length;
    return { patients: sorted.slice(offset, offset + pageSize), totalCount };
  }

  public getPatientById(id: number): Patient | undefined {
    const row = this.getDb().getFirstSync<Record<string, unknown>>(
      'SELECT * FROM patients WHERE id = ?',
      id
    );
    return row ? rowToPatient(row) : undefined;
  }

  public findPatientByDoctolibId(doctolibId: string): Patient | undefined {
    if (!doctolibId) {
      return undefined;
    }
    const rows = this.getDb().getAllSync<Record<string, unknown>>('SELECT * FROM patients');
    return rows.map(r => rowToPatient(r)).find(p => p.doctolibId === doctolibId);
  }

  public getAllPatients(): Patient[] {
    const rows = this.getDb().getAllSync<Record<string, unknown>>(
      'SELECT * FROM patients ORDER BY last_name ASC, first_name ASC'
    );
    return rows.map(r => rowToPatient(r));
  }

  public createPatient(patient: CreatePatientInput): Patient {
    const now = new Date().toISOString();
    const result = this.getDb().runSync(
      `INSERT INTO patients (
        first_name, last_name, date_of_birth, address, city, postal_code, phone, email,
        social_security_number, doctolib_id, notes, consent_given_at, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        patient.firstName,
        patient.lastName,
        patient.dateOfBirth ?? null,
        patient.address ?? null,
        patient.city ?? null,
        patient.postalCode ?? null,
        patient.phone ?? null,
        patient.email ?? null,
        patient.socialSecurityNumber ?? null,
        patient.doctolibId ?? null,
        patient.notes ?? null,
        patient.consentGivenAt ?? null,
        now,
        now,
      ]
    );
    const id = Number(result.lastInsertRowId);
    const created: Patient = {
      ...patient,
      id,
      createdAt: now,
      updatedAt: now,
    };
    return created;
  }

  public updatePatient(id: number, patient: UpdatePatientInput): Patient {
    const existing = this.getPatientById(id);
    if (!existing) {
      throw new Error(`Patient with id ${id} not found`);
    }
    const updated: Patient = {
      ...existing,
      ...patient,
      id: existing.id,
      createdAt: existing.createdAt,
      updatedAt: new Date().toISOString(),
    };
    this.getDb().runSync(
      `UPDATE patients SET
        first_name = ?, last_name = ?, date_of_birth = ?, address = ?, city = ?, postal_code = ?,
        phone = ?, email = ?, social_security_number = ?, doctolib_id = ?, notes = ?,
        consent_given_at = ?, updated_at = ?
      WHERE id = ?`,
      [
        updated.firstName ?? '',
        updated.lastName ?? '',
        updated.dateOfBirth ?? null,
        updated.address ?? null,
        updated.city ?? null,
        updated.postalCode ?? null,
        updated.phone ?? null,
        updated.email ?? null,
        updated.socialSecurityNumber ?? null,
        updated.doctolibId ?? null,
        updated.notes ?? null,
        updated.consentGivenAt ?? null,
        updated.updatedAt ?? new Date().toISOString(),
        id,
      ]
    );
    return updated;
  }

  public deletePatient(id: number): boolean {
    this.getDb().runSync('DELETE FROM billing_sessions WHERE patient_id = ?', id);
    const result = this.getDb().runSync('DELETE FROM patients WHERE id = ?', id);
    return result.changes > 0;
  }

  public anonymizePatientInInvoices(patientId: number): void {
    this.getDb().runSync(
      'UPDATE invoices SET patient_name = ?, patient_id = NULL WHERE patient_id = ?',
      [ANONYMIZED_PATIENT_NAME, patientId]
    );
  }

  public anonymizePatientInQuotes(patientId: number): void {
    this.getDb().runSync(
      'UPDATE quotes SET patient_name = ?, patient_id = NULL WHERE patient_id = ?',
      [ANONYMIZED_PATIENT_NAME, patientId]
    );
  }

  public anonymizePatientInInvoiceSessions(patientId: number): void {
    const rows = this.getDb().getAllSync<{ id: number; sessions: string }>(
      'SELECT id, sessions FROM invoices WHERE patient_id = ?',
      patientId
    );
    for (const row of rows) {
      try {
        const nextSessions = anonymizeSessionsJsonPayload(row.sessions);
        this.getDb().runSync('UPDATE invoices SET sessions = ? WHERE id = ?', [
          nextSessions,
          row.id,
        ]);
      } catch (error) {
        console.error(`[GDPR] Failed to anonymize invoice sessions for invoice ${row.id}:`, error);
      }
    }
  }

  public anonymizePatientInQuoteSessions(patientId: number): void {
    const rows = this.getDb().getAllSync<{ id: number; sessions: string }>(
      'SELECT id, sessions FROM quotes WHERE patient_id = ?',
      patientId
    );
    for (const row of rows) {
      try {
        const nextSessions = anonymizeSessionsJsonPayload(row.sessions);
        this.getDb().runSync('UPDATE quotes SET sessions = ? WHERE id = ?', [nextSessions, row.id]);
      } catch (error) {
        console.error(`[GDPR] Failed to anonymize quote sessions for quote ${row.id}:`, error);
      }
    }
  }

  public getInvoiceSavedPathsByPatient(patientId: number): string[] {
    const rows = this.getDb().getAllSync<{ saved_path: string }>(
      'SELECT saved_path FROM invoices WHERE patient_id = ? AND saved_path IS NOT NULL',
      patientId
    );
    return rows.map(r => r.saved_path);
  }

  public getQuoteSavedPathsByPatient(patientId: number): string[] {
    const rows = this.getDb().getAllSync<{ saved_path: string }>(
      'SELECT saved_path FROM quotes WHERE patient_id = ? AND saved_path IS NOT NULL',
      patientId
    );
    return rows.map(r => r.saved_path);
  }

  public getExpiredPatientIds(_retentionMonths: number): number[] {
    return [];
  }

  public getExpiredInvoiceRecords(_retentionMonths: number): { id: number; savedPath?: string }[] {
    return [];
  }

  public getExpiredQuoteRecords(_retentionMonths: number): { id: number; savedPath?: string }[] {
    return [];
  }

  public deleteInvoicesByIds(_invoiceIds: number[]): number {
    return 0;
  }

  public deleteQuotesByIds(_quoteIds: number[]): number {
    return 0;
  }

  public createBillingSession(session: Omit<BillingSession, 'id' | 'createdAt'>): BillingSession {
    const now = new Date().toISOString();
    const normalized = withCancelledSessionUnpaid(session);
    const result = this.getDb().runSync(
      `INSERT INTO billing_sessions (
        patient_id, date, duration, price, quantity, notes, payment_status, payment_method, paid_at, cancelled, no_show, doctolib_appointment_id, import_keep, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        normalized.patientId,
        normalized.date,
        normalized.duration,
        normalized.price,
        normalized.quantity ?? null,
        normalized.notes ?? null,
        normalized.paymentStatus ?? null,
        normalized.paymentMethod ?? null,
        normalized.paidAt ?? null,
        normalized.cancelled === true ? 1 : 0,
        normalized.noShow === true ? 1 : 0,
        normalized.doctolibAppointmentId?.trim() || null,
        normalized.importKeep === true ? 1 : 0,
        now,
      ]
    );
    const id = Number(result.lastInsertRowId);
    return { ...normalized, id, createdAt: now };
  }

  public getBillingSessionsByPatient(patientId: number): BillingSession[] {
    const rows = this.getDb().getAllSync<Record<string, unknown>>(
      'SELECT * FROM billing_sessions WHERE patient_id = ? ORDER BY date DESC',
      patientId
    );
    return rows.map(row => rowToBillingSession(row));
  }

  public markBillingSessionsKeptFromImport(ids: readonly number[]): number {
    const uniqueIds = [...new Set(ids.filter(id => Number.isInteger(id) && id > 0))];
    let updatedCount = 0;
    for (const id of uniqueIds) {
      const result = this.getDb().runSync(
        `UPDATE billing_sessions
         SET import_keep = 1
         WHERE id = ? AND COALESCE(import_keep, 0) != 1`,
        id
      );
      updatedCount += result.changes ?? 0;
    }
    return updatedCount;
  }

  public findBillingSessionByPatientAndDate(
    patientId: number,
    date: string
  ): BillingSession | undefined {
    const targetDate = new Date(date);
    const toleranceMs = 5 * 60 * 1000;
    const rows = this.getDb().getAllSync<Record<string, unknown>>(
      'SELECT * FROM billing_sessions WHERE patient_id = ?',
      patientId
    );
    const found = rows.find(row => {
      const sessionDate = new Date(row.date as string);
      return Math.abs(sessionDate.getTime() - targetDate.getTime()) <= toleranceMs;
    });
    return found ? rowToBillingSession(found) : undefined;
  }

  public getBillingSessionById(id: number): (BillingSession & { patient: Patient }) | undefined {
    const row = this.getDb().getFirstSync<Record<string, unknown>>(
      `SELECT s.*, p.id as p_id, p.first_name as p_first_name, p.last_name as p_last_name
       FROM billing_sessions s
       JOIN patients p ON s.patient_id = p.id
       WHERE s.id = ?`,
      id
    );
    return row ? mapJoinedBillingRowToSessionWithPatient(row) : undefined;
  }

  public getAllBillingSessions(): (BillingSession & { patient: Patient })[] {
    const rows = this.getDb().getAllSync<Record<string, unknown>>(
      `SELECT s.*, p.id as p_id, p.first_name as p_first_name, p.last_name as p_last_name
       FROM billing_sessions s
       JOIN patients p ON s.patient_id = p.id
       ORDER BY s.date DESC`
    );
    return rows.map(row => mapJoinedBillingRowToSessionWithPatient(row));
  }

  public listBillingSessionsPage(params: BillingSessionListQuery): BillingSessionListPageResult {
    const pageSize = Math.min(100, Math.max(1, Math.floor(params.pageSize)));
    const page = Math.max(0, Math.floor(params.page));
    const offset = page * pageSize;
    const nameQ = params.patientNameQuery.trim().toLowerCase();
    const from = params.dateFrom.trim();
    const to = params.dateTo.trim();
    const whereParts: string[] = ['1 = 1'];
    const values: unknown[] = [];
    if (from.length > 0) {
      whereParts.push('date(s.date) >= date(?)');
      values.push(from);
    }
    if (to.length > 0) {
      whereParts.push('date(s.date) <= date(?)');
      values.push(to);
    }
    const patientIdFilter =
      typeof params.patientId === 'number' &&
      Number.isFinite(params.patientId) &&
      params.patientId > 0
        ? Math.floor(params.patientId)
        : undefined;
    if (patientIdFilter !== undefined) {
      whereParts.push('s.patient_id = ?');
      values.push(patientIdFilter);
    }
    const whereSql = whereParts.join(' AND ');
    if (nameQ.length === 0) {
      const binds = toVariadicBinds(values);
      const countRow = this.getDb().getFirstSync<{ c: number }>(
        `SELECT COUNT(*) as c
         FROM billing_sessions s
         JOIN patients p ON s.patient_id = p.id
         WHERE ${whereSql}`,
        ...binds
      );
      const totalCount = countRow?.c ?? 0;
      const rows = this.getDb().getAllSync<Record<string, unknown>>(
        `SELECT s.*, p.id as p_id, p.first_name as p_first_name, p.last_name as p_last_name
         FROM billing_sessions s
         JOIN patients p ON s.patient_id = p.id
         WHERE ${whereSql}
         ORDER BY datetime(s.date) DESC
         LIMIT ? OFFSET ?`,
        ...binds,
        pageSize,
        offset
      );
      const sessions = rows.map(row => mapJoinedBillingRowToSessionWithPatient(row));
      return { sessions, totalCount };
    }
    const rows = this.getDb().getAllSync<Record<string, unknown>>(
      `SELECT s.*, p.id as p_id, p.first_name as p_first_name, p.last_name as p_last_name
       FROM billing_sessions s
       JOIN patients p ON s.patient_id = p.id
       WHERE ${whereSql}
       ORDER BY datetime(s.date) DESC`,
      ...toVariadicBinds(values)
    );
    const decrypted = rows.map(row => mapJoinedBillingRowToSessionWithPatient(row));
    const filtered = decrypted.filter(entry =>
      `${entry.patient.firstName} ${entry.patient.lastName}`.toLowerCase().includes(nameQ)
    );
    const totalCount = filtered.length;
    return { sessions: filtered.slice(offset, offset + pageSize), totalCount };
  }

  public listMonthlyRevenuePage(params: MonthlyRevenueListQuery): MonthlyRevenueListPageResult {
    const pageSize = Math.min(100, Math.max(1, Math.floor(params.pageSize)));
    const page = Math.max(0, Math.floor(params.page));
    const offset = page * pageSize;
    const patientNameQuery = params.patientNameQuery.trim().toLowerCase();
    const monthFilterKey = params.monthFilterKey.trim();
    const whereParts: string[] = [
      'COALESCE(s.cancelled, 0) != 1',
      "(COALESCE(s.no_show, 0) != 1 OR COALESCE(s.payment_status, '') = ?)",
    ];
    const values: unknown[] = [PaymentStatus.PAID];
    if (monthFilterKey.length > 0) {
      whereParts.push("strftime('%Y-%m', s.date) = ?");
      values.push(monthFilterKey);
    }
    const rows = this.getDb().getAllSync<{
      patient_id: number;
      date: string;
      price: number;
      p_first_name: string;
      p_last_name: string;
    }>(
      `SELECT
         s.patient_id AS patient_id,
         s.date AS date,
         s.price AS price,
         p.first_name AS p_first_name,
         p.last_name AS p_last_name
       FROM billing_sessions s
       JOIN patients p ON s.patient_id = p.id
       WHERE ${whereParts.join(' AND ')}
       ORDER BY s.date DESC`,
      ...toVariadicBinds(values)
    );
    const filteredRows =
      patientNameQuery.length === 0
        ? rows
        : rows.filter(row => {
            const fullName =
              `${String(row.p_first_name ?? '')} ${String(row.p_last_name ?? '')}`.toLowerCase();
            return fullName.includes(patientNameQuery);
          });
    type MutableMonthlyRevenuePatientAccumulator = {
      patientId: number;
      patientName: string;
      totalAmount: number;
      totalAppointments: number;
    };
    const monthMap = new Map<
      string,
      {
        monthKey: string;
        total: number;
        totalAppointments: number;
        totalPastAmount?: number;
        patientMap: Map<string, MutableMonthlyRevenuePatientAccumulator>;
      }
    >();
    const patientNameSet = new Set<string>();
    filteredRows.forEach(row => {
      const date = new Date(row.date);
      const monthKey = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
      const patientName = `${String(row.p_first_name ?? '')} ${String(row.p_last_name ?? '')}`;
      patientNameSet.add(patientName);
      const monthEntry = monthMap.get(monthKey) ?? {
        monthKey,
        total: 0,
        totalAppointments: 0,
        patientMap: new Map<string, MutableMonthlyRevenuePatientAccumulator>(),
      };
      monthEntry.total += row.price;
      monthEntry.totalAppointments += 1;
      const patientMapKey = `${row.patient_id}-${patientName}`;
      const patientEntry = monthEntry.patientMap.get(patientMapKey) ?? {
        patientId: row.patient_id,
        patientName,
        totalAmount: 0,
        totalAppointments: 0,
      };
      patientEntry.totalAmount += row.price;
      patientEntry.totalAppointments += 1;
      monthEntry.patientMap.set(patientMapKey, patientEntry);
      monthMap.set(monthKey, monthEntry);
    });
    const sortedMonthKeys = Array.from(monthMap.keys()).sort((a, b) => b.localeCompare(a));
    const mostRecentMonthKey = sortedMonthKeys[0];
    if (mostRecentMonthKey) {
      const startOfToday = new Date();
      startOfToday.setHours(0, 0, 0, 0);
      let totalPast = 0;
      filteredRows.forEach(row => {
        const date = new Date(row.date);
        const monthKey = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
        if (monthKey === mostRecentMonthKey && date < startOfToday) {
          totalPast += row.price;
        }
      });
      const monthEntry = monthMap.get(mostRecentMonthKey);
      if (monthEntry) {
        monthEntry.totalPastAmount = totalPast;
      }
    }
    const monthTotals = sortedMonthKeys.map(monthKey => {
      const monthEntry = monthMap.get(monthKey)!;
      return {
        monthKey,
        total: monthEntry.total,
        totalAppointments: monthEntry.totalAppointments,
        totalPastAmount: monthEntry.totalPastAmount,
      };
    });
    const pagedMonthKeys = sortedMonthKeys.slice(offset, offset + pageSize);
    const months: MonthlyRevenueMonthSummary[] = pagedMonthKeys.map(monthKey => {
      const monthEntry = monthMap.get(monthKey)!;
      const patients: MonthlyRevenuePatientSummary[] = Array.from(
        monthEntry.patientMap.values()
      ).sort((a, b) => a.patientName.localeCompare(b.patientName));
      return {
        monthKey,
        total: monthEntry.total,
        totalAppointments: monthEntry.totalAppointments,
        totalPastAmount: monthEntry.totalPastAmount,
        patients,
      };
    });
    return {
      months,
      monthTotals,
      totalCount: sortedMonthKeys.length,
      patientNames: Array.from(patientNameSet).sort((a, b) => a.localeCompare(b)),
    };
  }

  public updateBillingSession(
    id: number,
    session: Partial<Omit<BillingSession, 'id' | 'createdAt'>>
  ): BillingSession {
    const existingRow = this.getDb().getFirstSync<Record<string, unknown>>(
      'SELECT * FROM billing_sessions WHERE id = ?',
      id
    );
    if (!existingRow) {
      throw new Error(`Billing session with id ${id} not found`);
    }
    const existing = rowToBillingSession(existingRow);
    const updated: BillingSession = withCancelledSessionUnpaid({
      ...existing,
      ...session,
      id: existing.id,
      createdAt: existing.createdAt,
    });
    const createdAtForRow = updated.createdAt ?? existing.createdAt ?? '';
    this.getDb().runSync(
      `UPDATE billing_sessions SET
        patient_id = ?, date = ?, duration = ?, price = ?, quantity = ?, notes = ?,
        payment_status = ?, payment_method = ?, paid_at = ?, cancelled = ?, no_show = ?,
        doctolib_appointment_id = ?, import_keep = ?, created_at = ?
      WHERE id = ?`,
      [
        updated.patientId,
        updated.date,
        updated.duration,
        updated.price,
        updated.quantity ?? null,
        updated.notes ?? null,
        updated.paymentStatus ?? null,
        updated.paymentMethod ?? null,
        updated.paidAt ?? null,
        updated.cancelled === true ? 1 : 0,
        updated.noShow === true ? 1 : 0,
        updated.doctolibAppointmentId?.trim() || null,
        updated.importKeep === true ? 1 : 0,
        createdAtForRow,
        id,
      ]
    );
    this.updateInvoiceStatusBasedOnSessions(id);
    this.updateQuoteEmbeddedSessionsFromBillingSession(id);
    return updated;
  }

  /**
   * Persists embedded invoice sessions and aligns payment fields with their payment state.
   */
  private syncInvoicePaymentAfterSessionsChange(
    inv: Record<string, unknown>,
    updatedSessions: BillingSession[]
  ): void {
    const { totalAmount, totalDuration } = invoiceTotalsFromSessions(updatedSessions);
    const billableSessions = updatedSessions.filter(session => isSessionCountedInRevenue(session));
    const allPaid =
      billableSessions.length > 0 &&
      billableSessions.every(s => s.paymentStatus === PaymentStatus.PAID);
    let paymentStatus = String(inv.payment_status ?? '');
    let paymentMethod: string | null =
      inv.payment_method == null ? null : String(inv.payment_method);
    let paidAt: string | null = inv.paid_at == null ? null : String(inv.paid_at);
    if (allPaid && paymentStatus !== PaymentStatus.PAID) {
      paymentStatus = PaymentStatus.PAID;
      paidAt = new Date().toISOString();
      const methods = billableSessions.map(s => s.paymentMethod).filter(Boolean);
      if (methods.length > 0 && new Set(methods).size === 1) {
        paymentMethod = methods[0] as string;
      }
    } else if (!allPaid && paymentStatus === PaymentStatus.PAID) {
      paymentStatus = PaymentStatus.UNPAID;
      paymentMethod = null;
      paidAt = null;
    }
    this.getDb().runSync(
      `UPDATE invoices SET sessions = ?, payment_status = ?, payment_method = ?, paid_at = ?,
        total_amount = ?, total_duration = ? WHERE id = ?`,
      [
        JSON.stringify(updatedSessions),
        paymentStatus,
        paymentMethod,
        paidAt,
        totalAmount,
        totalDuration,
        inv.id as number,
      ]
    );
  }

  /**
   * When a billing session row changes, refresh embedded copies inside invoices and align
   * invoice payment fields with session payment state (desktop parity; plaintext JSON on mobile).
   */
  private updateInvoiceStatusBasedOnSessions(sessionId: number): void {
    const invoices = this.getDb().getAllSync<Record<string, unknown>>('SELECT * FROM invoices');
    for (const inv of invoices) {
      const sessions = parseSessionsColumn(inv.sessions);
      if (!sessions.some(s => s.id === sessionId)) {
        continue;
      }
      const updatedSessions = sessions.map(s => {
        if (s.id === sessionId) {
          const row = this.getDb().getFirstSync<Record<string, unknown>>(
            'SELECT * FROM billing_sessions WHERE id = ?',
            sessionId
          );
          return row ? rowToBillingSession(row) : s;
        }
        return s;
      });
      this.syncInvoicePaymentAfterSessionsChange(inv, updatedSessions);
    }
  }

  private syncQuoteRowSessionsAndTotals(
    quote: Record<string, unknown>,
    updatedSessions: BillingSession[]
  ): void {
    const { totalAmount, totalDuration } = quoteTotalsFromSessions(updatedSessions);
    this.getDb().runSync(
      'UPDATE quotes SET sessions = ?, total_amount = ?, total_duration = ? WHERE id = ?',
      [JSON.stringify(updatedSessions), totalAmount, totalDuration, quote.id as number]
    );
  }

  /**
   * When a billing session row changes, refresh embedded copies inside quotes and recompute totals.
   */
  private updateQuoteEmbeddedSessionsFromBillingSession(sessionId: number): void {
    const quotes = this.getDb().getAllSync<Record<string, unknown>>('SELECT * FROM quotes');
    for (const quote of quotes) {
      const sessions = parseSessionsColumn(quote.sessions);
      if (!sessions.some(s => s.id === sessionId)) {
        continue;
      }
      const updatedSessions = sessions.map(s => {
        if (s.id === sessionId) {
          const row = this.getDb().getFirstSync<Record<string, unknown>>(
            'SELECT * FROM billing_sessions WHERE id = ?',
            sessionId
          );
          return row ? rowToBillingSession(row) : s;
        }
        return s;
      });
      this.syncQuoteRowSessionsAndTotals(quote, updatedSessions);
    }
  }

  /**
   * After a billing session row is removed, drop it from invoice/quote embedded session JSON and
   * recompute invoice payment fields from the remaining sessions.
   */
  private removeDeletedBillingSessionFromEmbeddedDocuments(deletedSessionId: number): void {
    const invoices = this.getDb().getAllSync<Record<string, unknown>>('SELECT * FROM invoices');
    for (const inv of invoices) {
      const sessions = parseSessionsColumn(inv.sessions);
      if (!sessions.some(s => s.id === deletedSessionId)) {
        continue;
      }
      const updatedSessions = sessions.filter(s => s.id !== deletedSessionId);
      this.syncInvoicePaymentAfterSessionsChange(inv, updatedSessions);
    }
    const quotes = this.getDb().getAllSync<Record<string, unknown>>('SELECT * FROM quotes');
    for (const quote of quotes) {
      const sessions = parseSessionsColumn(quote.sessions);
      if (!sessions.some(s => s.id === deletedSessionId)) {
        continue;
      }
      const updatedSessions = sessions.filter(s => s.id !== deletedSessionId);
      this.syncQuoteRowSessionsAndTotals(quote, updatedSessions);
    }
  }

  public deleteBillingSession(id: number): boolean {
    const result = this.getDb().runSync('DELETE FROM billing_sessions WHERE id = ?', id);
    if (result.changes > 0) {
      this.removeDeletedBillingSessionFromEmbeddedDocuments(id);
    }
    return result.changes > 0;
  }

  public getPractitioner(): Practitioner | undefined {
    const row = this.getDb().getFirstSync<Record<string, unknown>>(
      'SELECT * FROM practitioner ORDER BY id ASC LIMIT 1'
    );
    return row ? rowToPractitioner(row) : undefined;
  }

  public updatePractitioner(
    practitioner: Partial<Omit<Practitioner, 'id' | 'updatedAt'>>
  ): Practitioner {
    const now = new Date().toISOString();
    const existing = this.getPractitioner();
    const merged: Practitioner = existing
      ? { ...existing, ...practitioner, id: existing.id ?? 1, updatedAt: now }
      : { ...practitioner, id: 1, updatedAt: now };
    const practitionerId = merged.id ?? 1;
    this.getDb().runSync(
      `INSERT INTO practitioner (id, name, title, address, city, postal_code, phone, email, siret, adeli, signature_path, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(id) DO UPDATE SET
         name = excluded.name,
         title = excluded.title,
         address = excluded.address,
         city = excluded.city,
         postal_code = excluded.postal_code,
         phone = excluded.phone,
         email = excluded.email,
         siret = excluded.siret,
         adeli = excluded.adeli,
         signature_path = excluded.signature_path,
         updated_at = excluded.updated_at`,
      [
        practitionerId,
        merged.name ?? null,
        merged.title ?? null,
        merged.address ?? null,
        merged.city ?? null,
        merged.postalCode ?? null,
        merged.phone ?? null,
        merged.email ?? null,
        merged.siret ?? null,
        merged.adeli ?? null,
        merged.signaturePath ?? null,
        merged.updatedAt ?? now,
      ]
    );
    return { ...merged, id: practitionerId };
  }

  public listInvoicesPage(params: InvoiceListQuery): InvoiceListPageResult {
    const pageSize = Math.min(100, Math.max(1, Math.floor(params.pageSize)));
    const page = Math.max(0, Math.floor(params.page));
    const offset = page * pageSize;
    const patientId = typeof params.patientId === 'number' ? params.patientId : undefined;
    const nameQuery = params.patientNameQuery.trim().toLowerCase();
    const createdFrom = params.createdFrom.trim();
    const createdTo = params.createdTo.trim();
    const whereParts: string[] = ['1 = 1'];
    const values: unknown[] = [];
    if (typeof patientId === 'number') {
      whereParts.push('patient_id = ?');
      values.push(patientId);
    }
    if (createdFrom.length > 0) {
      whereParts.push('date(created_at) >= date(?)');
      values.push(createdFrom);
    }
    if (createdTo.length > 0) {
      whereParts.push('date(created_at) <= date(?)');
      values.push(createdTo);
    }
    const whereSql = whereParts.join(' AND ');
    if (nameQuery.length === 0) {
      const binds = toVariadicBinds(values);
      const countRow = this.getDb().getFirstSync<{ c: number }>(
        `SELECT COUNT(*) as c FROM invoices WHERE ${whereSql}`,
        ...binds
      );
      const totalCount = countRow?.c ?? 0;
      const rows = this.getDb().getAllSync<Record<string, unknown>>(
        `SELECT * FROM invoices WHERE ${whereSql} ORDER BY datetime(created_at) DESC LIMIT ? OFFSET ?`,
        ...binds,
        pageSize,
        offset
      );
      return { invoices: rows.map(row => rowToInvoice(row)), totalCount };
    }
    const rows = this.getDb().getAllSync<Record<string, unknown>>(
      `SELECT * FROM invoices WHERE ${whereSql} ORDER BY datetime(created_at) DESC`,
      ...toVariadicBinds(values)
    );
    const decrypted = rows.map(row => rowToInvoice(row));
    const filtered = decrypted.filter(invoice => {
      const displayName = (
        invoice.patientName ||
        invoice.manualRecipient?.name ||
        ''
      ).toLowerCase();
      return displayName.includes(nameQuery);
    });
    const totalCount = filtered.length;
    const invoices = filtered.slice(offset, offset + pageSize);
    return { invoices, totalCount };
  }

  public getNextInvoiceIdentifier(): string {
    const year = new Date().getFullYear().toString();
    const counters = this.parseYearCounters('invoiceCountersByYear');
    const next = (counters[year] ?? 0) + 1;
    return `facture-${year}-${next.toString().padStart(3, '0')}`;
  }

  public getInvoiceById(id: number): Invoice | undefined {
    const row = this.getDb().getFirstSync<Record<string, unknown>>(
      'SELECT * FROM invoices WHERE id = ?',
      id
    );
    return row ? rowToInvoice(row) : undefined;
  }

  public createInvoice(_invoice: Omit<Invoice, 'id' | 'createdAt' | 'invoiceIdentifier'>): Invoice {
    return notImplemented('createInvoice');
  }

  public updateInvoice(_id: number, _invoice: Partial<Invoice>): Invoice {
    return notImplemented('updateInvoice');
  }

  public deleteInvoice(_id: number): boolean {
    return false;
  }

  public listQuotesPage(params: QuoteListQuery): QuoteListPageResult {
    const pageSize = Math.min(100, Math.max(1, Math.floor(params.pageSize)));
    const page = Math.max(0, Math.floor(params.page));
    const offset = page * pageSize;
    const nameQuery = params.patientNameQuery.trim().toLowerCase();
    const createdFrom = params.createdFrom.trim();
    const createdTo = params.createdTo.trim();
    const whereParts: string[] = ['1 = 1'];
    const values: unknown[] = [];
    const quotePatientIdFilter =
      typeof params.patientId === 'number' &&
      Number.isFinite(params.patientId) &&
      params.patientId > 0
        ? Math.floor(params.patientId)
        : undefined;
    if (quotePatientIdFilter !== undefined) {
      whereParts.push('patient_id = ?');
      values.push(quotePatientIdFilter);
    }
    if (createdFrom.length > 0) {
      whereParts.push('date(created_at) >= date(?)');
      values.push(createdFrom);
    }
    if (createdTo.length > 0) {
      whereParts.push('date(created_at) <= date(?)');
      values.push(createdTo);
    }
    const whereSql = whereParts.join(' AND ');
    if (nameQuery.length === 0) {
      const binds = toVariadicBinds(values);
      const countRow = this.getDb().getFirstSync<{ c: number }>(
        `SELECT COUNT(*) as c FROM quotes WHERE ${whereSql}`,
        ...binds
      );
      const totalCount = countRow?.c ?? 0;
      const rows = this.getDb().getAllSync<Record<string, unknown>>(
        `SELECT * FROM quotes WHERE ${whereSql} ORDER BY datetime(created_at) DESC LIMIT ? OFFSET ?`,
        ...binds,
        pageSize,
        offset
      );
      const quotes = rows.map(row => rowToQuote(row));
      return { quotes, totalCount, patientNames: quotePatientNamesFromPage(quotes) };
    }
    const rows = this.getDb().getAllSync<Record<string, unknown>>(
      `SELECT * FROM quotes WHERE ${whereSql} ORDER BY datetime(created_at) DESC`,
      ...toVariadicBinds(values)
    );
    const decrypted = rows.map(row => rowToQuote(row));
    const filtered = decrypted.filter(quote => {
      const displayName = (quote.patientName || quote.manualRecipient?.name || '').toLowerCase();
      return displayName.includes(nameQuery);
    });
    const totalCount = filtered.length;
    const quotes = filtered.slice(offset, offset + pageSize);
    return { quotes, totalCount, patientNames: quotePatientNamesFromPage(quotes) };
  }

  public getNextQuoteIdentifier(): string {
    const year = new Date().getFullYear().toString();
    const counters = this.parseYearCounters('quoteCountersByYear');
    const next = (counters[year] ?? 0) + 1;
    return `devis-${year}-${next.toString().padStart(3, '0')}`;
  }

  public getQuoteById(id: number): Quote | undefined {
    const row = this.getDb().getFirstSync<Record<string, unknown>>(
      'SELECT * FROM quotes WHERE id = ?',
      id
    );
    return row ? rowToQuote(row) : undefined;
  }

  public createQuote(_quote: Omit<Quote, 'id' | 'createdAt' | 'quoteIdentifier'>): Quote {
    return notImplemented('createQuote');
  }

  public updateQuote(_id: number, _quote: Partial<Quote>): Quote {
    return notImplemented('updateQuote');
  }

  public deleteQuote(_id: number): boolean {
    return false;
  }

  public getAllInvoices(): Invoice[] {
    const rows = this.getDb().getAllSync<Record<string, unknown>>(
      'SELECT * FROM invoices ORDER BY datetime(created_at) DESC'
    );
    return rows.map(row => rowToInvoice(row));
  }

  public getAllQuotes(): Quote[] {
    const rows = this.getDb().getAllSync<Record<string, unknown>>(
      'SELECT * FROM quotes ORDER BY datetime(created_at) DESC'
    );
    return rows.map(row => rowToQuote(row));
  }
}
