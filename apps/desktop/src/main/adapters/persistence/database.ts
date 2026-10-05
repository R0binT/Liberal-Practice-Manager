import fs from 'node:fs';
import path from 'node:path';

import type { AppDataSnapshot, PersistencePort } from '@practice-manager/application';
import {
  collectAllPatients,
  collectAllBillingSessionsWithPatient,
  collectAllInvoices,
  collectAllQuotes,
} from '@practice-manager/application';
import Database from 'better-sqlite3-multiple-ciphers';
import { app } from 'electron';

import {
  PaymentMethod,
  PaymentStatus,
  isSessionCountedInRevenue,
  withCancelledSessionUnpaid,
  type BillingSession,
  type BillingSessionListPageResult,
  type BillingSessionListQuery,
  type Invoice,
  type InvoiceListPageResult,
  type InvoiceListQuery,
  type QuoteListPageResult,
  type QuoteListQuery,
  type MonthlyRevenueListPageResult,
  type MonthlyRevenueListQuery,
  type MonthlyRevenueMonthSummary,
  type PatientListPageResult,
  type PatientListQuery,
  type PatientListSortBy,
  type Patient,
  type Practitioner,
  type Quote,
  type RemoteSyncChange,
  type SyncChangeRecord,
  type SyncEntityType,
  type SyncOperation,
  type CreateReminderRuleInput,
  type DueReminderTask,
  ReminderChannel,
  type ReminderDeliveryLogEntry,
  type ReminderRule,
  type RecordReminderDeliveryInput,
  type UpdateReminderRuleInput,
} from '../../../shared/types';
import type { AuditLogEntry, AuditLogFilters } from '../../../shared/types/gdpr';
import type { ManualRecipientInfo, RecipientTopInfoSegment } from '../../../shared/types/pdf';
import {
  decryptOptionalText,
  decryptText,
  encryptOptionalDeterministicText,
  encryptOptionalText,
  encryptText,
} from '../security';

import { excludeDirectoryFromBackup } from './backup-exclusion';
import { SCHEMA_SQL, SCHEMA_MIGRATIONS } from './schema';
import { deriveSqlCipherKey } from './sqlcipher-key';
import {
  applySqliteSecurityPragmas,
  restrictSqliteDbFilePermissions,
} from './sqlite-security-pragmas';

type DatabaseInstance = Database.Database;

class DatabaseManager implements PersistencePort {
  /** Resolved on each read so `main` can call `app.setPath('userData', …)` before `initialize()`. */
  private get dbPath(): string {
    return path.join(app.getPath('userData'), 'facturation.db');
  }

  private db: DatabaseInstance | null = null;
  private initializePromise: Promise<void> | null = null;
  private isSyncCaptureSuppressed = false;
  private isSqlCipherActive = false;

  // Cached sorted results (invalidated on mutations)
  private cachedSortedPatients: Patient[] | null = null;
  private cachedSortedInvoices: Invoice[] | null = null;
  private cachedSortedQuotes: Quote[] | null = null;

  private getDb(): DatabaseInstance {
    if (!this.db) {
      throw new Error('Database not initialized. Call initialize() first.');
    }
    return this.db;
  }

  private invalidateCaches(): void {
    this.cachedSortedPatients = null;
    this.cachedSortedInvoices = null;
    this.cachedSortedQuotes = null;
  }

  /**
   * Ensures the SQLite database is initialized before any reads/writes.
   * Safe to call concurrently: only one initialization runs.
   */
  async ensureInitialized(): Promise<void> {
    if (this.db) {
      return;
    }
    if (this.initializePromise) {
      return this.initializePromise;
    }
    this.initializePromise = (async () => {
      try {
        await this.initialize();
        const { bootstrapLegacyDatabaseSecurityIfNeeded } =
          await import('../security/legacy-database-security-bootstrap');
        await bootstrapLegacyDatabaseSecurityIfNeeded();
      } catch (error) {
        // If SQLite opened but legacy security bootstrap fails (e.g. transient keychain),
        // clear `db` so the next `ensureInitialized()` retries bootstrap instead of
        // returning early while auth remains uninitialized.
        if (this.db) {
          this.db.close();
          this.db = null;
        }
        throw error;
      }
    })();
    try {
      await this.initializePromise;
    } finally {
      this.initializePromise = null;
    }
  }

  private withSyncCaptureSuppressed<T>(callback: () => T): T {
    const previous = this.isSyncCaptureSuppressed;
    this.isSyncCaptureSuppressed = true;
    try {
      return callback();
    } finally {
      this.isSyncCaptureSuppressed = previous;
    }
  }

  private decryptNullableString(value: unknown): string | undefined {
    if (typeof value !== 'string') {
      return undefined;
    }
    return decryptOptionalText(value);
  }

  /** Decrypts a required patient column; never throws (returns empty string on failure). */
  private decryptPatientRequiredField(value: unknown): string {
    if (typeof value !== 'string' || value.length === 0) {
      return '';
    }
    try {
      return decryptText(value);
    } catch (error) {
      console.warn('[Persistence] Failed to decrypt required patient field:', error);
      return '';
    }
  }

  /** Decrypts an optional patient column; never throws (returns undefined on failure). */
  private decryptPatientOptionalField(value: unknown): string | undefined {
    if (typeof value !== 'string') {
      return undefined;
    }
    try {
      return decryptOptionalText(value);
    } catch (error) {
      console.warn('[Persistence] Failed to decrypt optional patient field:', error);
      return undefined;
    }
  }

  private encryptNullableString(value: string | undefined): string | null {
    return encryptOptionalText(value);
  }

  private encryptEmbeddedSessions(sessions: BillingSession[]): BillingSession[] {
    return sessions.map(session => ({
      ...session,
      notes: session.notes === undefined ? undefined : encryptText(session.notes),
    }));
  }

  private decryptEmbeddedSessions(sessions: BillingSession[]): BillingSession[] {
    return sessions.map(session => ({
      ...session,
      notes: session.notes === undefined ? undefined : decryptText(session.notes),
    }));
  }

  private encryptManualRecipient(
    recipient: ManualRecipientInfo | undefined
  ): ManualRecipientInfo | undefined {
    if (!recipient) {
      return undefined;
    }
    return {
      ...recipient,
      name: recipient.name === undefined ? undefined : encryptText(recipient.name),
      address: recipient.address === undefined ? undefined : encryptText(recipient.address),
      postalCode:
        recipient.postalCode === undefined ? undefined : encryptText(recipient.postalCode),
      city: recipient.city === undefined ? undefined : encryptText(recipient.city),
    };
  }

  private decryptManualRecipient(
    recipient: ManualRecipientInfo | undefined
  ): ManualRecipientInfo | undefined {
    if (!recipient) {
      return undefined;
    }
    return {
      ...recipient,
      name: recipient.name === undefined ? undefined : decryptText(recipient.name),
      address: recipient.address === undefined ? undefined : decryptText(recipient.address),
      postalCode:
        recipient.postalCode === undefined ? undefined : decryptText(recipient.postalCode),
      city: recipient.city === undefined ? undefined : decryptText(recipient.city),
    };
  }

  private encryptRecipientTopInfoSegments(
    segments: RecipientTopInfoSegment[][] | undefined
  ): RecipientTopInfoSegment[][] | undefined {
    if (!segments) {
      return undefined;
    }
    return segments.map(row =>
      row.map(segment => ({
        ...segment,
        text: encryptText(segment.text),
      }))
    );
  }

  private decryptRecipientTopInfoSegments(
    segments: RecipientTopInfoSegment[][] | undefined
  ): RecipientTopInfoSegment[][] | undefined {
    if (!segments) {
      return undefined;
    }
    return segments.map(row =>
      row.map(segment => ({
        ...segment,
        text: decryptText(segment.text),
      }))
    );
  }

  /**
   * Checks if the database file is SQLCipher-encrypted by examining the file header.
   * SQLite databases start with "SQLite format 3\0"; encrypted databases do not.
   */
  private isDatabaseEncrypted(): boolean {
    if (!fs.existsSync(this.dbPath)) {
      return false;
    }
    const fd = fs.openSync(this.dbPath, 'r');
    try {
      const header = Buffer.alloc(16);
      const bytesRead = fs.readSync(fd, header, 0, 16, 0);
      if (bytesRead < 16) {
        return false;
      }
      const sqliteHeader = 'SQLite format 3\0';
      return !header.toString('utf8', 0, 16).startsWith(sqliteHeader);
    } finally {
      fs.closeSync(fd);
    }
  }

  async initialize(): Promise<void> {
    try {
      const dir = path.dirname(this.dbPath);
      if (!fs.existsSync(dir)) {
        fs.mkdirSync(dir, { recursive: true });
      }

      // Only reset DB when explicitly requested via DEV_RESET_DB=true (npm run dev)
      if (process.env.DEV_RESET_DB === 'true') {
        console.log('[DEV] Resetting database to simulate first launch...');
        for (const suffix of ['', '-wal', '-shm']) {
          const file = this.dbPath + suffix;
          if (fs.existsSync(file)) {
            fs.unlinkSync(file);
          }
        }
      }

      const dbFileExists = fs.existsSync(this.dbPath);
      const dbIsEncrypted = dbFileExists && this.isDatabaseEncrypted();
      const sqlCipherKey = deriveSqlCipherKey();

      this.db = new Database(this.dbPath);

      // Configure SQLCipher cipher before any other operations
      this.db.pragma("cipher='sqlcipher'");
      this.db.pragma('cipher_compatibility = 4');

      if (dbIsEncrypted) {
        // Database is encrypted - must provide key to access
        if (!sqlCipherKey) {
          this.db.close();
          this.db = null;
          throw new Error('Database is encrypted but master key is not available.');
        }
        this.db.pragma(`key=${sqlCipherKey}`);
        this.isSqlCipherActive = true;
      } else if (sqlCipherKey && dbFileExists) {
        // Database exists but is not encrypted, and we have a key.
        // Open without key for now; encryption will be applied via migrateSensitiveDataToEncrypted.
        this.isSqlCipherActive = false;
      } else if (sqlCipherKey && !dbFileExists) {
        // New database with key available - create it encrypted from the start
        this.db.pragma(`key=${sqlCipherKey}`);
        this.isSqlCipherActive = true;
      } else {
        // No key available (first launch before security setup) - unencrypted
        this.isSqlCipherActive = false;
      }

      applySqliteSecurityPragmas(this.db);

      this.getDb().exec(SCHEMA_SQL);

      // Run schema migrations (each migration is idempotent / checks for existence)
      for (const migration of SCHEMA_MIGRATIONS) {
        try {
          this.getDb().exec(migration);
        } catch {
          // Ignore errors (e.g. column already exists)
        }
      }

      this.getDb()
        .prepare(
          `UPDATE billing_sessions
           SET payment_status = ?, payment_method = NULL, paid_at = NULL
           WHERE cancelled = 1
             AND (
               COALESCE(payment_status, '') != ?
               OR payment_method IS NOT NULL
               OR paid_at IS NOT NULL
             )`
        )
        .run(PaymentStatus.UNPAID, PaymentStatus.UNPAID);

      this.invalidateCaches();
      restrictSqliteDbFilePermissions(this.dbPath);
      excludeDirectoryFromBackup(path.dirname(this.dbPath));
    } catch (error) {
      console.error('Failed to initialize database:', error);
      if (this.db) {
        this.db.close();
        this.db = null;
      }
      throw error;
    }
  }

  // --- Patient row mapping ---
  private patientToRow(p: Patient): Record<string, unknown> {
    return {
      first_name: encryptText(p.firstName),
      last_name: encryptText(p.lastName),
      date_of_birth: this.encryptNullableString(p.dateOfBirth),
      address: this.encryptNullableString(p.address),
      city: this.encryptNullableString(p.city),
      postal_code: this.encryptNullableString(p.postalCode),
      phone: this.encryptNullableString(p.phone),
      email: this.encryptNullableString(p.email),
      social_security_number: this.encryptNullableString(p.socialSecurityNumber),
      doctolib_id: encryptOptionalDeterministicText(p.doctolibId),
      notes: this.encryptNullableString(p.notes),
      consent_given_at: p.consentGivenAt ?? null,
      created_at: p.createdAt ?? new Date().toISOString(),
      updated_at: p.updatedAt ?? new Date().toISOString(),
    };
  }

  private rowToPatient(row: Record<string, unknown>): Patient {
    return {
      id: row.id as number,
      firstName: this.decryptPatientRequiredField(row.first_name),
      lastName: this.decryptPatientRequiredField(row.last_name),
      dateOfBirth: this.decryptPatientOptionalField(row.date_of_birth),
      address: this.decryptPatientOptionalField(row.address),
      city: this.decryptPatientOptionalField(row.city),
      postalCode: this.decryptPatientOptionalField(row.postal_code),
      phone: this.decryptPatientOptionalField(row.phone),
      email: this.decryptPatientOptionalField(row.email),
      socialSecurityNumber: this.decryptPatientOptionalField(row.social_security_number),
      doctolibId: this.decryptPatientOptionalField(row.doctolib_id),
      notes: this.decryptPatientOptionalField(row.notes),
      consentGivenAt: (row.consent_given_at as string) ?? undefined,
      createdAt: row.created_at as string,
      updatedAt: row.updated_at as string,
    };
  }

  // --- Billing session row mapping ---
  private sessionToRow(s: BillingSession): Record<string, unknown> {
    return {
      patient_id: s.patientId,
      date: s.date,
      duration: s.duration,
      price: s.price,
      quantity: s.quantity ?? null,
      notes: this.encryptNullableString(s.notes),
      payment_status: s.paymentStatus ?? null,
      payment_method: s.paymentMethod ?? null,
      paid_at: s.paidAt ?? null,
      cancelled: s.cancelled ? 1 : 0,
      no_show: s.noShow ? 1 : 0,
      doctolib_appointment_id: s.doctolibAppointmentId?.trim() || null,
      import_keep: s.importKeep === true ? 1 : 0,
      created_at: s.createdAt ?? new Date().toISOString(),
    };
  }

  private rowToSession(row: Record<string, unknown>): BillingSession {
    return {
      id: row.id as number,
      patientId: row.patient_id as number,
      date: row.date as string,
      duration: row.duration as number,
      price: row.price as number,
      quantity: (row.quantity as number) ?? undefined,
      notes: this.decryptNullableString(row.notes),
      paymentStatus: (row.payment_status as PaymentStatus) ?? undefined,
      paymentMethod: (row.payment_method as PaymentMethod) ?? undefined,
      paidAt: (row.paid_at as string) ?? undefined,
      cancelled: (row.cancelled as number) === 1,
      noShow: (row.no_show as number) === 1,
      doctolibAppointmentId:
        typeof row.doctolib_appointment_id === 'string' && row.doctolib_appointment_id.length > 0
          ? row.doctolib_appointment_id
          : undefined,
      importKeep: Number(row.import_keep) === 1,
      createdAt: row.created_at as string,
    };
  }

  private rowToReminderRule(row: Record<string, unknown>): ReminderRule {
    return {
      id: row.id as number,
      isEnabled: (row.is_enabled as number) === 1,
      minutesBeforeAppointment: row.minutes_before_appointment as number,
      channel: row.channel as ReminderChannel,
      templateKind: (row.template_kind as 'generic') ?? 'generic',
      createdAt: row.created_at as string,
      updatedAt: row.updated_at as string,
    };
  }

  private rowToReminderDeliveryLogEntry(row: Record<string, unknown>): ReminderDeliveryLogEntry {
    return {
      id: row.id as number,
      appointmentId: row.appointment_id as number,
      reminderRuleId: row.reminder_rule_id as number,
      channel: row.channel as ReminderChannel,
      recipient: row.recipient as string,
      scheduledFor: row.scheduled_for as string,
      sentAt: row.sent_at as string,
      status: row.status as 'sent' | 'failed',
      errorMessage: (row.error_message as string) ?? undefined,
      createdAt: row.created_at as string,
    };
  }

  // --- Meta (counters) ---
  private getMeta(key: string): string | undefined {
    const row = this.getDb().prepare('SELECT value FROM meta WHERE key = ?').get(key) as
      | { value: string }
      | undefined;
    return row?.value;
  }

  private setMeta(key: string, value: string): void {
    this.getDb().prepare('INSERT OR REPLACE INTO meta (key, value) VALUES (?, ?)').run(key, value);
  }

  createSyncChange(change: {
    entityType: SyncEntityType;
    entityId: string;
    operation: SyncOperation;
    payload?: Record<string, unknown>;
    baseUpdatedAt?: string;
  }): void {
    if (this.isSyncCaptureSuppressed) {
      return;
    }
    const payloadJson = change.payload ? JSON.stringify(change.payload) : undefined;
    this.getDb()
      .prepare(
        `INSERT INTO sync_changes (entity_type, entity_id, operation, payload, base_updated_at, occurred_at, status, attempt_count, last_error)
         VALUES (?, ?, ?, ?, ?, ?, 'pending', 0, NULL)`
      )
      .run(
        change.entityType,
        change.entityId,
        change.operation,
        payloadJson ? encryptText(payloadJson) : null,
        change.baseUpdatedAt ?? null,
        new Date().toISOString()
      );
  }

  private readString(payload: Record<string, unknown>, key: string): string | undefined {
    const value = payload[key];
    return typeof value === 'string' ? value : undefined;
  }

  private readNumber(payload: Record<string, unknown>, key: string): number | undefined {
    const value = payload[key];
    return typeof value === 'number' ? value : undefined;
  }

  private readBoolean(payload: Record<string, unknown>, key: string): boolean | undefined {
    const value = payload[key];
    return typeof value === 'boolean' ? value : undefined;
  }

  private readPaymentStatus(
    payload: Record<string, unknown>,
    key: string
  ): PaymentStatus | undefined {
    const value = payload[key];
    return value === PaymentStatus.PAID || value === PaymentStatus.UNPAID ? value : undefined;
  }

  private readPaymentMethod(
    payload: Record<string, unknown>,
    key: string
  ): PaymentMethod | undefined {
    const value = payload[key];
    return Object.values(PaymentMethod).includes(value as PaymentMethod)
      ? (value as PaymentMethod)
      : undefined;
  }

  private readBillingSessions(
    payload: Record<string, unknown>,
    key: string
  ): BillingSession[] | undefined {
    const value = payload[key];
    if (!Array.isArray(value)) {
      return undefined;
    }
    const sessions: BillingSession[] = [];
    for (const item of value) {
      if (!item || typeof item !== 'object') {
        return undefined;
      }
      const sessionPayload = item as Record<string, unknown>;
      const patientId = this.readNumber(sessionPayload, 'patientId');
      const date = this.readString(sessionPayload, 'date');
      const duration = this.readNumber(sessionPayload, 'duration');
      const price = this.readNumber(sessionPayload, 'price');
      if (
        patientId === undefined ||
        date === undefined ||
        duration === undefined ||
        price === undefined
      ) {
        return undefined;
      }
      sessions.push({
        id: this.readNumber(sessionPayload, 'id'),
        patientId,
        date,
        duration,
        price,
        quantity: this.readNumber(sessionPayload, 'quantity'),
        notes: this.readString(sessionPayload, 'notes'),
        createdAt: this.readString(sessionPayload, 'createdAt'),
        paymentStatus: this.readPaymentStatus(sessionPayload, 'paymentStatus'),
        paymentMethod: this.readPaymentMethod(sessionPayload, 'paymentMethod'),
        paidAt: this.readString(sessionPayload, 'paidAt'),
        cancelled: this.readBoolean(sessionPayload, 'cancelled'),
        noShow: this.readBoolean(sessionPayload, 'noShow'),
      });
    }
    return sessions;
  }

  private getIncomingUpdatedAt(change: RemoteSyncChange): string | undefined {
    const payloadUpdatedAt =
      change.payload && typeof change.payload.updatedAt === 'string'
        ? change.payload.updatedAt
        : undefined;
    return payloadUpdatedAt ?? change.updatedAt;
  }

  private shouldApplyRemoteChange(
    localUpdatedAt: string | undefined,
    incomingUpdatedAt: string
  ): boolean {
    const localTs = Date.parse(localUpdatedAt ?? '');
    const incomingTs = Date.parse(incomingUpdatedAt);
    if (Number.isNaN(incomingTs) || Number.isNaN(localTs)) {
      return true;
    }
    return incomingTs > localTs;
  }

  private getLatestLocalSyncUpdatedAt(
    entityType: SyncEntityType,
    entityId: string
  ): string | undefined {
    const row = this.getDb()
      .prepare(
        `SELECT base_updated_at
         FROM sync_changes
         WHERE entity_type = ? AND entity_id = ? AND base_updated_at IS NOT NULL
         ORDER BY occurred_at DESC
         LIMIT 1`
      )
      .get(entityType, entityId) as { base_updated_at: string } | undefined;
    return row?.base_updated_at;
  }

  private getBillingSessionByIdRaw(id: number): BillingSession | undefined {
    const row = this.getDb().prepare('SELECT * FROM billing_sessions WHERE id = ?').get(id) as
      | Record<string, unknown>
      | undefined;
    return row ? this.rowToSession(row) : undefined;
  }

  private deletePractitioner(): boolean {
    const result = this.getDb().prepare('DELETE FROM practitioner WHERE id = 1').run();
    return result.changes > 0;
  }

  private upsertPatientById(patient: Patient): Patient {
    const row = this.patientToRow(patient);
    this.getDb()
      .prepare(
        `INSERT INTO patients (id, first_name, last_name, date_of_birth, address, city, postal_code, phone, email, social_security_number, doctolib_id, notes, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(id) DO UPDATE SET
           first_name=excluded.first_name,
           last_name=excluded.last_name,
           date_of_birth=excluded.date_of_birth,
           address=excluded.address,
           city=excluded.city,
           postal_code=excluded.postal_code,
           phone=excluded.phone,
           email=excluded.email,
           social_security_number=excluded.social_security_number,
           doctolib_id=excluded.doctolib_id,
           notes=excluded.notes,
           created_at=excluded.created_at,
           updated_at=excluded.updated_at`
      )
      .run(
        patient.id,
        row.first_name,
        row.last_name,
        row.date_of_birth,
        row.address,
        row.city,
        row.postal_code,
        row.phone,
        row.email,
        row.social_security_number,
        row.doctolib_id,
        row.notes,
        row.created_at,
        row.updated_at
      );
    this.invalidateCaches();
    return patient;
  }

  private upsertBillingSessionById(session: BillingSession): BillingSession {
    const row = this.sessionToRow(session);
    this.getDb()
      .prepare(
        `INSERT INTO billing_sessions (id, patient_id, date, duration, price, quantity, notes, payment_status, payment_method, paid_at, cancelled, no_show, doctolib_appointment_id, import_keep, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(id) DO UPDATE SET
           patient_id=excluded.patient_id,
           date=excluded.date,
           duration=excluded.duration,
           price=excluded.price,
           quantity=excluded.quantity,
           notes=excluded.notes,
           payment_status=excluded.payment_status,
           payment_method=excluded.payment_method,
           paid_at=excluded.paid_at,
           cancelled=excluded.cancelled,
           no_show=excluded.no_show,
           doctolib_appointment_id=excluded.doctolib_appointment_id,
           import_keep=excluded.import_keep,
           created_at=excluded.created_at`
      )
      .run(
        session.id,
        row.patient_id,
        row.date,
        row.duration,
        row.price,
        row.quantity,
        row.notes,
        row.payment_status,
        row.payment_method,
        row.paid_at,
        row.cancelled,
        row.no_show,
        row.doctolib_appointment_id,
        row.import_keep,
        row.created_at
      );
    return session;
  }

  private upsertInvoiceById(invoice: Invoice): Invoice {
    this.getDb()
      .prepare(
        `INSERT INTO invoices (id, patient_id, patient_name, manual_recipient, recipient_top_info_segments, recipient_display_fields, sessions, total_amount, total_duration, period_start, period_end, created_at, saved_path, payment_status, payment_method, paid_at, invoice_identifier)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(id) DO UPDATE SET
           patient_id=excluded.patient_id,
           patient_name=excluded.patient_name,
           manual_recipient=excluded.manual_recipient,
           recipient_top_info_segments=excluded.recipient_top_info_segments,
           recipient_display_fields=excluded.recipient_display_fields,
           sessions=excluded.sessions,
           total_amount=excluded.total_amount,
           total_duration=excluded.total_duration,
           period_start=excluded.period_start,
           period_end=excluded.period_end,
           created_at=excluded.created_at,
           saved_path=excluded.saved_path,
           payment_status=excluded.payment_status,
           payment_method=excluded.payment_method,
           paid_at=excluded.paid_at,
           invoice_identifier=excluded.invoice_identifier`
      )
      .run(
        invoice.id,
        invoice.patientId ?? null,
        this.encryptNullableString(invoice.patientName),
        invoice.manualRecipient
          ? JSON.stringify(this.encryptManualRecipient(invoice.manualRecipient))
          : null,
        invoice.recipientTopInfoSegments
          ? JSON.stringify(this.encryptRecipientTopInfoSegments(invoice.recipientTopInfoSegments))
          : null,
        invoice.recipientDisplayFields ? JSON.stringify(invoice.recipientDisplayFields) : null,
        JSON.stringify(this.encryptEmbeddedSessions(invoice.sessions)),
        invoice.totalAmount,
        invoice.totalDuration,
        invoice.periodStart ?? null,
        invoice.periodEnd ?? null,
        invoice.createdAt,
        invoice.savedPath ?? null,
        invoice.paymentStatus ?? null,
        invoice.paymentMethod ?? null,
        invoice.paidAt ?? null,
        invoice.invoiceIdentifier ?? null
      );
    this.invalidateCaches();
    return invoice;
  }

  private upsertQuoteById(quote: Quote): Quote {
    this.getDb()
      .prepare(
        `INSERT INTO quotes (id, patient_id, patient_name, manual_recipient, recipient_display_fields, sessions, total_amount, total_duration, created_at, saved_path, quote_validity_days, payment_conditions, quote_identifier)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(id) DO UPDATE SET
           patient_id=excluded.patient_id,
           patient_name=excluded.patient_name,
           manual_recipient=excluded.manual_recipient,
           recipient_display_fields=excluded.recipient_display_fields,
           sessions=excluded.sessions,
           total_amount=excluded.total_amount,
           total_duration=excluded.total_duration,
           created_at=excluded.created_at,
           saved_path=excluded.saved_path,
           quote_validity_days=excluded.quote_validity_days,
           payment_conditions=excluded.payment_conditions,
           quote_identifier=excluded.quote_identifier`
      )
      .run(
        quote.id,
        quote.patientId ?? null,
        this.encryptNullableString(quote.patientName),
        quote.manualRecipient
          ? JSON.stringify(this.encryptManualRecipient(quote.manualRecipient))
          : null,
        quote.recipientDisplayFields ? JSON.stringify(quote.recipientDisplayFields) : null,
        JSON.stringify(this.encryptEmbeddedSessions(quote.sessions)),
        quote.totalAmount,
        quote.totalDuration,
        quote.createdAt,
        quote.savedPath ?? null,
        quote.quoteValidityDays ?? null,
        quote.paymentConditions ?? null,
        quote.quoteIdentifier ?? null
      );
    this.invalidateCaches();
    return quote;
  }

  private upsertPractitionerById(practitioner: Practitioner): Practitioner {
    const practitionerId = practitioner.id ?? 1;
    this.getDb()
      .prepare(
        `INSERT INTO practitioner (id, name, title, address, city, postal_code, phone, email, siret, adeli, signature_path, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(id) DO UPDATE SET
           name=excluded.name,
           title=excluded.title,
           address=excluded.address,
           city=excluded.city,
           postal_code=excluded.postal_code,
           phone=excluded.phone,
           email=excluded.email,
           siret=excluded.siret,
           adeli=excluded.adeli,
           signature_path=excluded.signature_path,
           updated_at=excluded.updated_at`
      )
      .run(
        practitionerId,
        this.encryptNullableString(practitioner.name),
        this.encryptNullableString(practitioner.title),
        this.encryptNullableString(practitioner.address),
        this.encryptNullableString(practitioner.city),
        this.encryptNullableString(practitioner.postalCode),
        this.encryptNullableString(practitioner.phone),
        this.encryptNullableString(practitioner.email),
        this.encryptNullableString(practitioner.siret),
        this.encryptNullableString(practitioner.adeli),
        practitioner.signaturePath ?? null,
        practitioner.updatedAt ?? null
      );
    return {
      ...practitioner,
      id: practitionerId,
    };
  }

  applyRemoteSyncChanges(changes: RemoteSyncChange[]): number {
    let applied = 0;
    this.withSyncCaptureSuppressed(() => {
      for (const change of changes) {
        const payload = change.payload ?? {};
        const incomingUpdatedAt = this.getIncomingUpdatedAt(change);
        switch (change.entityType) {
          case 'patient': {
            const id = Number.parseInt(change.entityId, 10);
            if (Number.isNaN(id)) break;
            const existing = this.getPatientById(id);
            if (
              incomingUpdatedAt &&
              existing &&
              !this.shouldApplyRemoteChange(existing.updatedAt, incomingUpdatedAt)
            ) {
              break;
            }
            if (change.operation === 'delete') {
              this.deletePatient(id);
              applied += 1;
              break;
            }
            if (!existing) {
              if (change.operation !== 'create') break;
              const firstName = payload.firstName;
              const lastName = payload.lastName;
              if (typeof firstName !== 'string' || typeof lastName !== 'string') break;
              const now = new Date().toISOString();
              this.upsertPatientById({
                id,
                firstName,
                lastName,
                dateOfBirth: this.readString(payload, 'dateOfBirth'),
                address: this.readString(payload, 'address'),
                city: this.readString(payload, 'city'),
                postalCode: this.readString(payload, 'postalCode'),
                phone: this.readString(payload, 'phone'),
                email: this.readString(payload, 'email'),
                socialSecurityNumber: this.readString(payload, 'socialSecurityNumber'),
                doctolibId: this.readString(payload, 'doctolibId'),
                notes: this.readString(payload, 'notes'),
                consentGivenAt: this.readString(payload, 'consentGivenAt'),
                createdAt: this.readString(payload, 'createdAt') ?? now,
                updatedAt: this.readString(payload, 'updatedAt') ?? incomingUpdatedAt ?? now,
              });
              applied += 1;
              break;
            }
            if (change.operation === 'update') {
              this.updatePatient(id, {
                firstName:
                  typeof payload.firstName === 'string' ? payload.firstName : existing.firstName,
                lastName:
                  typeof payload.lastName === 'string' ? payload.lastName : existing.lastName,
                dateOfBirth:
                  typeof payload.dateOfBirth === 'string'
                    ? payload.dateOfBirth
                    : existing.dateOfBirth,
                address: typeof payload.address === 'string' ? payload.address : existing.address,
                city: typeof payload.city === 'string' ? payload.city : existing.city,
                postalCode:
                  typeof payload.postalCode === 'string' ? payload.postalCode : existing.postalCode,
                phone: typeof payload.phone === 'string' ? payload.phone : existing.phone,
                email: typeof payload.email === 'string' ? payload.email : existing.email,
                socialSecurityNumber:
                  typeof payload.socialSecurityNumber === 'string'
                    ? payload.socialSecurityNumber
                    : existing.socialSecurityNumber,
                doctolibId:
                  typeof payload.doctolibId === 'string' ? payload.doctolibId : existing.doctolibId,
                notes: typeof payload.notes === 'string' ? payload.notes : existing.notes,
              });
              applied += 1;
            }
            break;
          }
          case 'billing_session': {
            const id = Number.parseInt(change.entityId, 10);
            if (Number.isNaN(id)) break;
            const existing = this.getBillingSessionByIdRaw(id);
            const localUpdatedAt = this.getLatestLocalSyncUpdatedAt(
              'billing_session',
              change.entityId
            );
            if (
              incomingUpdatedAt &&
              existing &&
              !this.shouldApplyRemoteChange(localUpdatedAt ?? existing.createdAt, incomingUpdatedAt)
            ) {
              break;
            }
            if (change.operation === 'delete') {
              this.deleteBillingSession(id);
              applied += 1;
              break;
            }
            if (!existing) {
              if (change.operation !== 'create') break;
              const patientId = this.readNumber(payload, 'patientId');
              const date = this.readString(payload, 'date');
              const duration = this.readNumber(payload, 'duration');
              const price = this.readNumber(payload, 'price');
              if (
                patientId === undefined ||
                date === undefined ||
                duration === undefined ||
                price === undefined
              ) {
                break;
              }
              const now = new Date().toISOString();
              this.upsertBillingSessionById({
                id,
                patientId,
                date,
                duration,
                price,
                quantity: this.readNumber(payload, 'quantity'),
                notes: this.readString(payload, 'notes'),
                paymentStatus: this.readPaymentStatus(payload, 'paymentStatus'),
                paymentMethod: this.readPaymentMethod(payload, 'paymentMethod'),
                paidAt: this.readString(payload, 'paidAt'),
                cancelled: this.readBoolean(payload, 'cancelled') ?? false,
                noShow: this.readBoolean(payload, 'noShow') ?? false,
                doctolibAppointmentId: this.readString(payload, 'doctolibAppointmentId'),
                importKeep: this.readBoolean(payload, 'importKeep') ?? false,
                createdAt: this.readString(payload, 'createdAt') ?? incomingUpdatedAt ?? now,
              });
              applied += 1;
              break;
            }
            if (change.operation === 'update') {
              this.updateBillingSession(id, {
                patientId: this.readNumber(payload, 'patientId') ?? existing.patientId,
                date: this.readString(payload, 'date') ?? existing.date,
                duration: this.readNumber(payload, 'duration') ?? existing.duration,
                price: this.readNumber(payload, 'price') ?? existing.price,
                quantity: this.readNumber(payload, 'quantity') ?? existing.quantity,
                notes: this.readString(payload, 'notes') ?? existing.notes,
                paymentStatus:
                  this.readPaymentStatus(payload, 'paymentStatus') ?? existing.paymentStatus,
                paymentMethod:
                  this.readPaymentMethod(payload, 'paymentMethod') ?? existing.paymentMethod,
                paidAt: this.readString(payload, 'paidAt') ?? existing.paidAt,
                cancelled: this.readBoolean(payload, 'cancelled') ?? existing.cancelled,
                noShow: this.readBoolean(payload, 'noShow') ?? existing.noShow,
                doctolibAppointmentId:
                  this.readString(payload, 'doctolibAppointmentId') ??
                  existing.doctolibAppointmentId,
                importKeep: this.readBoolean(payload, 'importKeep') ?? existing.importKeep,
              });
              applied += 1;
            }
            break;
          }
          case 'invoice': {
            const id = Number.parseInt(change.entityId, 10);
            if (Number.isNaN(id)) break;
            const existing = this.getInvoiceById(id);
            const localUpdatedAt = this.getLatestLocalSyncUpdatedAt('invoice', change.entityId);
            if (
              incomingUpdatedAt &&
              existing &&
              !this.shouldApplyRemoteChange(localUpdatedAt ?? existing.createdAt, incomingUpdatedAt)
            ) {
              break;
            }
            if (change.operation === 'delete') {
              this.deleteInvoice(id);
              applied += 1;
              break;
            }
            const sessions = this.readBillingSessions(payload, 'sessions');
            if (!existing) {
              if (change.operation !== 'create' || !sessions) break;
              const totalAmount = this.readNumber(payload, 'totalAmount');
              const totalDuration = this.readNumber(payload, 'totalDuration');
              if (totalAmount === undefined || totalDuration === undefined) {
                break;
              }
              const now = new Date().toISOString();
              this.upsertInvoiceById({
                id,
                patientId: this.readNumber(payload, 'patientId'),
                patientName: this.readString(payload, 'patientName'),
                sessions,
                totalAmount,
                totalDuration,
                periodStart: this.readString(payload, 'periodStart'),
                periodEnd: this.readString(payload, 'periodEnd'),
                savedPath: this.readString(payload, 'savedPath'),
                paymentStatus: this.readPaymentStatus(payload, 'paymentStatus'),
                paymentMethod: this.readPaymentMethod(payload, 'paymentMethod'),
                paidAt: this.readString(payload, 'paidAt'),
                manualRecipient: undefined,
                recipientTopInfoSegments: undefined,
                recipientDisplayFields: undefined,
                createdAt: this.readString(payload, 'createdAt') ?? incomingUpdatedAt ?? now,
                invoiceIdentifier: this.readString(payload, 'invoiceIdentifier'),
              });
              applied += 1;
              break;
            }
            if (change.operation === 'update') {
              this.updateInvoice(id, {
                patientId: this.readNumber(payload, 'patientId') ?? existing.patientId,
                patientName: this.readString(payload, 'patientName') ?? existing.patientName,
                sessions: sessions ?? existing.sessions,
                totalAmount: this.readNumber(payload, 'totalAmount') ?? existing.totalAmount,
                totalDuration: this.readNumber(payload, 'totalDuration') ?? existing.totalDuration,
                periodStart: this.readString(payload, 'periodStart') ?? existing.periodStart,
                periodEnd: this.readString(payload, 'periodEnd') ?? existing.periodEnd,
                savedPath: this.readString(payload, 'savedPath') ?? existing.savedPath,
                paymentStatus:
                  this.readPaymentStatus(payload, 'paymentStatus') ?? existing.paymentStatus,
                paymentMethod:
                  this.readPaymentMethod(payload, 'paymentMethod') ?? existing.paymentMethod,
                paidAt: this.readString(payload, 'paidAt') ?? existing.paidAt,
              });
              applied += 1;
            }
            break;
          }
          case 'quote': {
            const id = Number.parseInt(change.entityId, 10);
            if (Number.isNaN(id)) break;
            const existing = this.getQuoteById(id);
            const localUpdatedAt = this.getLatestLocalSyncUpdatedAt('quote', change.entityId);
            if (
              incomingUpdatedAt &&
              existing &&
              !this.shouldApplyRemoteChange(localUpdatedAt ?? existing.createdAt, incomingUpdatedAt)
            ) {
              break;
            }
            if (change.operation === 'delete') {
              this.deleteQuote(id);
              applied += 1;
              break;
            }
            const sessions = this.readBillingSessions(payload, 'sessions');
            if (!existing) {
              if (change.operation !== 'create' || !sessions) break;
              const totalAmount = this.readNumber(payload, 'totalAmount');
              const totalDuration = this.readNumber(payload, 'totalDuration');
              if (totalAmount === undefined || totalDuration === undefined) {
                break;
              }
              const now = new Date().toISOString();
              this.upsertQuoteById({
                id,
                patientId: this.readNumber(payload, 'patientId'),
                patientName: this.readString(payload, 'patientName'),
                sessions,
                totalAmount,
                totalDuration,
                savedPath: this.readString(payload, 'savedPath'),
                quoteValidityDays: this.readNumber(payload, 'quoteValidityDays'),
                paymentConditions: this.readString(payload, 'paymentConditions'),
                manualRecipient: undefined,
                recipientDisplayFields: undefined,
                createdAt: this.readString(payload, 'createdAt') ?? incomingUpdatedAt ?? now,
                quoteIdentifier: this.readString(payload, 'quoteIdentifier'),
              });
              applied += 1;
              break;
            }
            if (change.operation === 'update') {
              this.updateQuote(id, {
                patientId: this.readNumber(payload, 'patientId') ?? existing.patientId,
                patientName: this.readString(payload, 'patientName') ?? existing.patientName,
                sessions: sessions ?? existing.sessions,
                totalAmount: this.readNumber(payload, 'totalAmount') ?? existing.totalAmount,
                totalDuration: this.readNumber(payload, 'totalDuration') ?? existing.totalDuration,
                savedPath: this.readString(payload, 'savedPath') ?? existing.savedPath,
                quoteValidityDays:
                  this.readNumber(payload, 'quoteValidityDays') ?? existing.quoteValidityDays,
                paymentConditions:
                  this.readString(payload, 'paymentConditions') ?? existing.paymentConditions,
              });
              applied += 1;
            }
            break;
          }
          case 'practitioner': {
            const parsedId = Number.parseInt(change.entityId, 10);
            const practitionerId = Number.isNaN(parsedId) ? 1 : parsedId;
            const existing = this.getPractitionerById(practitionerId);
            if (
              incomingUpdatedAt &&
              existing &&
              !this.shouldApplyRemoteChange(existing.updatedAt, incomingUpdatedAt)
            ) {
              break;
            }
            if (change.operation === 'delete') {
              this.deletePractitionerById(practitionerId);
              applied += 1;
              break;
            }
            if (change.operation === 'create' || change.operation === 'update') {
              const now = new Date().toISOString();
              this.upsertPractitionerById({
                id: practitionerId,
                name: this.readString(payload, 'name'),
                title: this.readString(payload, 'title'),
                address: this.readString(payload, 'address'),
                city: this.readString(payload, 'city'),
                postalCode: this.readString(payload, 'postalCode'),
                phone: this.readString(payload, 'phone'),
                email: this.readString(payload, 'email'),
                siret: this.readString(payload, 'siret'),
                adeli: this.readString(payload, 'adeli'),
                signaturePath: this.readString(payload, 'signaturePath'),
                updatedAt: this.readString(payload, 'updatedAt') ?? incomingUpdatedAt ?? now,
              });
              applied += 1;
            }
            break;
          }
          default:
            break;
        }
      }
    });
    return applied;
  }

  listPendingSyncChanges(limit = 200): SyncChangeRecord[] {
    const rows = this.getDb()
      .prepare(
        `SELECT id, entity_type, entity_id, operation, payload, base_updated_at, occurred_at, attempt_count
         FROM sync_changes
         WHERE status = 'pending'
         ORDER BY occurred_at ASC
         LIMIT ?`
      )
      .all(limit) as Record<string, unknown>[];
    return rows.map(row => {
      const encryptedPayload = row.payload as string | null;
      const payload = encryptedPayload
        ? (JSON.parse(decryptText(encryptedPayload)) as Record<string, unknown>)
        : undefined;
      return {
        id: row.id as number,
        entityType: row.entity_type as SyncEntityType,
        entityId: row.entity_id as string,
        operation: row.operation as SyncOperation,
        payload,
        baseUpdatedAt: (row.base_updated_at as string) ?? undefined,
        occurredAt: row.occurred_at as string,
        attemptCount: row.attempt_count as number,
      };
    });
  }

  getPendingSyncChangesCount(): number {
    const row = this.getDb()
      .prepare(`SELECT COUNT(*) as count FROM sync_changes WHERE status = 'pending'`)
      .get() as { count: number };
    return row.count;
  }

  markSyncChangesSynced(changeIds: number[]): void {
    if (changeIds.length === 0) {
      return;
    }
    const placeholders = changeIds.map(() => '?').join(',');
    this.getDb()
      .prepare(
        `UPDATE sync_changes SET status = 'synced', last_error = NULL WHERE id IN (${placeholders})`
      )
      .run(...changeIds);
  }

  markSyncChangesFailed(changeIds: number[], errorMessage: string): void {
    if (changeIds.length === 0) {
      return;
    }
    const placeholders = changeIds.map(() => '?').join(',');
    this.getDb()
      .prepare(
        `UPDATE sync_changes SET attempt_count = attempt_count + 1, last_error = ?, status = 'pending' WHERE id IN (${placeholders})`
      )
      .run(errorMessage, ...changeIds);
  }

  // --- Email connection config ---
  getEmailOAuth2Config(): {
    provider: string;
    authType: 'oauth2' | 'appPassword';
    email: string;
    secret: string;
  } | null {
    const provider = this.getMeta('emailProvider');
    const authType = this.getMeta('emailAuthType') as 'oauth2' | 'appPassword' | undefined;
    const email = this.getMeta('emailOAuth2Email');
    const secret = this.decryptNullableString(this.getMeta('emailOAuth2RefreshToken'));
    if (!email || !secret) {
      return null;
    }
    return {
      provider: provider || 'gmail',
      authType: authType || 'oauth2',
      email,
      secret,
    };
  }

  saveEmailOAuth2Config(
    provider: string,
    authType: 'oauth2' | 'appPassword',
    email: string,
    secret: string
  ): void {
    this.setMeta('emailProvider', provider);
    this.setMeta('emailAuthType', authType);
    this.setMeta('emailOAuth2Email', email);
    this.setMeta('emailOAuth2RefreshToken', encryptText(secret));
  }

  clearEmailOAuth2Config(): void {
    const db = this.getDb();
    db.prepare("DELETE FROM meta WHERE key = 'emailProvider'").run();
    db.prepare("DELETE FROM meta WHERE key = 'emailAuthType'").run();
    db.prepare("DELETE FROM meta WHERE key = 'emailOAuth2Email'").run();
    db.prepare("DELETE FROM meta WHERE key = 'emailOAuth2RefreshToken'").run();
    // Also clean up old app password config if it exists
    db.prepare("DELETE FROM meta WHERE key = 'emailGmailAddress'").run();
    db.prepare("DELETE FROM meta WHERE key = 'emailGmailAppPassword'").run();
  }

  getCalendarSyncConfig(): { enabled: boolean; defaultCalendarId?: string } {
    const enabledValue = this.getMeta('calendarSyncEnabled');
    const defaultCalendarId = this.getMeta('calendarDefaultId');
    return {
      enabled: enabledValue === 'true',
      defaultCalendarId: defaultCalendarId || undefined,
    };
  }

  saveCalendarSyncConfig(config: { enabled: boolean; defaultCalendarId?: string }): void {
    this.setMeta('calendarSyncEnabled', config.enabled ? 'true' : 'false');
    if (config.defaultCalendarId?.trim()) {
      this.setMeta('calendarDefaultId', config.defaultCalendarId.trim());
      return;
    }
    this.getDb().prepare("DELETE FROM meta WHERE key = 'calendarDefaultId'").run();
  }

  getCalendarEventMapping(
    appointmentId: number,
    provider: string
  ): { remoteEventId: string; syncedAt: string } | undefined {
    const row = this.getDb()
      .prepare(
        'SELECT remote_event_id, synced_at FROM calendar_event_mappings WHERE appointment_id = ? AND provider = ?'
      )
      .get(appointmentId, provider) as { remote_event_id: string; synced_at: string } | undefined;
    if (!row) {
      return undefined;
    }
    return {
      remoteEventId: row.remote_event_id,
      syncedAt: row.synced_at,
    };
  }

  saveCalendarEventMapping(appointmentId: number, provider: string, remoteEventId: string): void {
    const syncedAt = new Date().toISOString();
    this.getDb()
      .prepare(
        `INSERT INTO calendar_event_mappings (appointment_id, provider, remote_event_id, synced_at)
         VALUES (?, ?, ?, ?)
         ON CONFLICT(appointment_id, provider) DO UPDATE SET remote_event_id = excluded.remote_event_id, synced_at = excluded.synced_at`
      )
      .run(appointmentId, provider, remoteEventId, syncedAt);
  }

  deleteCalendarEventMapping(appointmentId: number, provider: string): void {
    this.getDb()
      .prepare('DELETE FROM calendar_event_mappings WHERE appointment_id = ? AND provider = ?')
      .run(appointmentId, provider);
  }

  deleteAllCalendarEventMappingsForAppointment(appointmentId: number): void {
    this.getDb()
      .prepare('DELETE FROM calendar_event_mappings WHERE appointment_id = ?')
      .run(appointmentId);
  }

  // --- Email templates (invoice / quote) ---
  getEmailTemplates(): {
    invoice?: { subject: string; body: string };
    quote?: { subject: string; body: string };
  } {
    const invoiceSubject = this.getMeta('emailTemplateInvoiceSubject');
    const invoiceBody = this.getMeta('emailTemplateInvoiceBody');
    const quoteSubject = this.getMeta('emailTemplateQuoteSubject');
    const quoteBody = this.getMeta('emailTemplateQuoteBody');
    const result: {
      invoice?: { subject: string; body: string };
      quote?: { subject: string; body: string };
    } = {};
    if (invoiceSubject !== undefined || invoiceBody !== undefined) {
      result.invoice = {
        subject: invoiceSubject ?? '',
        body: invoiceBody ?? '',
      };
    }
    if (quoteSubject !== undefined || quoteBody !== undefined) {
      result.quote = {
        subject: quoteSubject ?? '',
        body: quoteBody ?? '',
      };
    }
    return result;
  }

  saveEmailTemplates(templates: {
    invoice?: { subject: string; body: string };
    quote?: { subject: string; body: string };
  }): void {
    if (templates.invoice) {
      this.setMeta('emailTemplateInvoiceSubject', templates.invoice.subject);
      this.setMeta('emailTemplateInvoiceBody', templates.invoice.body);
    } else {
      this.getDb().prepare("DELETE FROM meta WHERE key = 'emailTemplateInvoiceSubject'").run();
      this.getDb().prepare("DELETE FROM meta WHERE key = 'emailTemplateInvoiceBody'").run();
    }
    if (templates.quote) {
      this.setMeta('emailTemplateQuoteSubject', templates.quote.subject);
      this.setMeta('emailTemplateQuoteBody', templates.quote.body);
    } else {
      this.getDb().prepare("DELETE FROM meta WHERE key = 'emailTemplateQuoteSubject'").run();
      this.getDb().prepare("DELETE FROM meta WHERE key = 'emailTemplateQuoteBody'").run();
    }
  }

  listReminderRules(): ReminderRule[] {
    const rows = this.getDb()
      .prepare('SELECT * FROM reminder_rules ORDER BY minutes_before_appointment DESC, id ASC')
      .all() as Record<string, unknown>[];
    return rows.map(row => this.rowToReminderRule(row));
  }

  createReminderRule(input: CreateReminderRuleInput): ReminderRule {
    const now = new Date().toISOString();
    const result = this.getDb()
      .prepare(
        `INSERT INTO reminder_rules (is_enabled, minutes_before_appointment, channel, template_kind, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?)`
      )
      .run(
        input.isEnabled ? 1 : 0,
        input.minutesBeforeAppointment,
        input.channel,
        input.templateKind,
        now,
        now
      );
    const created = this.getDb()
      .prepare('SELECT * FROM reminder_rules WHERE id = ?')
      .get(result.lastInsertRowid) as Record<string, unknown>;
    return this.rowToReminderRule(created);
  }

  updateReminderRule(id: number, input: UpdateReminderRuleInput): ReminderRule {
    const existing = this.getDb().prepare('SELECT * FROM reminder_rules WHERE id = ?').get(id) as
      | Record<string, unknown>
      | undefined;
    if (!existing) {
      throw new Error(`Reminder rule with id ${id} not found`);
    }
    const next = {
      isEnabled: input.isEnabled ?? (existing.is_enabled as number) === 1,
      minutesBeforeAppointment:
        input.minutesBeforeAppointment ?? (existing.minutes_before_appointment as number),
      channel: input.channel ?? (existing.channel as ReminderChannel),
      templateKind: input.templateKind ?? (existing.template_kind as 'generic') ?? 'generic',
    };
    const updatedAt = new Date().toISOString();
    this.getDb()
      .prepare(
        `UPDATE reminder_rules
         SET is_enabled = ?, minutes_before_appointment = ?, channel = ?, template_kind = ?, updated_at = ?
         WHERE id = ?`
      )
      .run(
        next.isEnabled ? 1 : 0,
        next.minutesBeforeAppointment,
        next.channel,
        next.templateKind,
        updatedAt,
        id
      );
    const updated = this.getDb()
      .prepare('SELECT * FROM reminder_rules WHERE id = ?')
      .get(id) as Record<string, unknown>;
    return this.rowToReminderRule(updated);
  }

  deleteReminderRule(id: number): boolean {
    const result = this.getDb().prepare('DELETE FROM reminder_rules WHERE id = ?').run(id);
    return result.changes > 0;
  }

  listDueReminderTasks(atIso: string): DueReminderTask[] {
    const rows = this.getDb()
      .prepare(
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
         WHERE s.cancelled != 1
           AND COALESCE(s.no_show, 0) != 1
           AND datetime(s.date, '-' || rr.minutes_before_appointment || ' minutes') <= datetime(?)
           AND datetime(s.date) >= datetime(?)`
      )
      .all(atIso, atIso) as Record<string, unknown>[];

    return rows
      .map(row => ({
        appointmentId: row.appointment_id as number,
        reminderRuleId: row.reminder_rule_id as number,
        channel: row.channel as ReminderChannel,
        scheduledFor: new Date(`${row.scheduled_for as string}Z`).toISOString(),
        patientId: row.patient_id as number,
        patientEmail: this.decryptNullableString(row.patient_email),
        patientFirstName: decryptText(row.patient_first_name as string),
        patientLastName: decryptText(row.patient_last_name as string),
        appointmentDate: row.appointment_date as string,
      }))
      .filter(task => task.patientEmail && task.patientEmail.trim().length > 0);
  }

  hasReminderDeliveryLogEntry(
    appointmentId: number,
    reminderRuleId: number,
    scheduledFor: string
  ): boolean {
    const row = this.getDb()
      .prepare(
        `SELECT id FROM reminder_delivery_log
         WHERE appointment_id = ? AND reminder_rule_id = ? AND scheduled_for = ?
         LIMIT 1`
      )
      .get(appointmentId, reminderRuleId, scheduledFor) as { id: number } | undefined;
    return row !== undefined;
  }

  recordReminderDeliveryLogEntry(input: RecordReminderDeliveryInput): ReminderDeliveryLogEntry {
    const createdAt = new Date().toISOString();
    const result = this.getDb()
      .prepare(
        `INSERT OR REPLACE INTO reminder_delivery_log (
           appointment_id, reminder_rule_id, channel, recipient, scheduled_for, sent_at, status, error_message, created_at
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        input.appointmentId,
        input.reminderRuleId,
        input.channel,
        this.encryptNullableString(input.recipient) ?? '',
        input.scheduledFor,
        input.sentAt,
        input.status,
        input.errorMessage ?? null,
        createdAt
      );
    const row = this.getDb()
      .prepare('SELECT * FROM reminder_delivery_log WHERE id = ?')
      .get(result.lastInsertRowid) as Record<string, unknown>;
    return this.rowToReminderDeliveryLogEntry({
      ...row,
      recipient: decryptText(row.recipient as string),
    });
  }

  // --- Public meta accessors (used by auth/gdpr handlers) ---
  getMetaValue(key: string): string | undefined {
    return this.getMeta(key);
  }

  setMetaValue(key: string, value: string): void {
    this.setMeta(key, value);
  }

  /**
   * Row counts / practitioner row only — no decryption. Used when upgrading DBs that
   * existed before app security was initialized.
   */
  hasMeaningfulUserDataBeforeSecurityInit(): boolean {
    const db = this.getDb();
    const aggregate = db
      .prepare(
        `SELECT
          (SELECT COUNT(*) FROM patients) +
          (SELECT COUNT(*) FROM billing_sessions) +
          (SELECT COUNT(*) FROM invoices) +
          (SELECT COUNT(*) FROM quotes) +
          (SELECT COUNT(*) FROM calendar_event_mappings) AS total`
      )
      .get() as { total: number };
    if (aggregate.total > 0) {
      return true;
    }
    const practitioner = db
      .prepare(
        `SELECT 1 AS ok FROM practitioner WHERE id = 1 AND name IS NOT NULL AND TRIM(name) != '' LIMIT 1`
      )
      .get() as { ok: number } | undefined;
    return practitioner !== undefined;
  }

  // --- Raw SQL helpers ---
  runRawUpdate(sql: string, params: unknown[]): number {
    const result = this.getDb()
      .prepare(sql)
      .run(...params);
    this.invalidateCaches();
    return result.changes;
  }

  runInTransaction<T>(callback: () => T): T {
    const transaction = this.getDb().transaction(callback);
    return transaction();
  }

  // --- Audit log ---
  insertAuditLog(entry: {
    timestamp: string;
    action: string;
    entityType: string;
    entityId: number | null;
    details: string | null;
    createdAt: string;
  }): void {
    this.getDb()
      .prepare(
        'INSERT INTO audit_log (timestamp, action, entity_type, entity_id, details, created_at) VALUES (?, ?, ?, ?, ?, ?)'
      )
      .run(
        entry.timestamp,
        entry.action,
        entry.entityType,
        entry.entityId,
        entry.details,
        entry.createdAt
      );
  }

  getAuditLog(filters?: AuditLogFilters): AuditLogEntry[] {
    let sql = 'SELECT * FROM audit_log WHERE 1=1';
    const params: unknown[] = [];

    if (filters?.startDate) {
      sql += ' AND timestamp >= ?';
      params.push(filters.startDate);
    }
    if (filters?.endDate) {
      sql += ' AND timestamp <= ?';
      params.push(filters.endDate);
    }
    if (filters?.action) {
      sql += ' AND action = ?';
      params.push(filters.action);
    }
    if (filters?.entityType) {
      sql += ' AND entity_type = ?';
      params.push(filters.entityType);
    }
    if (filters?.entityId !== undefined) {
      sql += ' AND entity_id = ?';
      params.push(filters.entityId);
    }

    sql += ' ORDER BY timestamp DESC, id DESC';

    if (filters?.limit) {
      sql += ' LIMIT ?';
      params.push(filters.limit);
    }
    if (filters?.offset) {
      sql += ' OFFSET ?';
      params.push(filters.offset);
    }

    const rows = this.getDb()
      .prepare(sql)
      .all(...params) as Record<string, unknown>[];
    return rows.map(r => ({
      id: r.id as number,
      timestamp: r.timestamp as string,
      action: r.action as AuditLogEntry['action'],
      entityType: r.entity_type as AuditLogEntry['entityType'],
      entityId: (r.entity_id as number) ?? undefined,
      details: (r.details as string) ?? undefined,
      createdAt: r.created_at as string,
    }));
  }

  getAuditLogCount(filters?: AuditLogFilters): number {
    let sql = 'SELECT COUNT(*) as c FROM audit_log WHERE 1=1';
    const params: unknown[] = [];

    if (filters?.startDate) {
      sql += ' AND timestamp >= ?';
      params.push(filters.startDate);
    }
    if (filters?.endDate) {
      sql += ' AND timestamp <= ?';
      params.push(filters.endDate);
    }
    if (filters?.action) {
      sql += ' AND action = ?';
      params.push(filters.action);
    }
    if (filters?.entityType) {
      sql += ' AND entity_type = ?';
      params.push(filters.entityType);
    }
    if (filters?.entityId !== undefined) {
      sql += ' AND entity_id = ?';
      params.push(filters.entityId);
    }

    const row = this.getDb()
      .prepare(sql)
      .get(...params) as { c: number };
    return row.c;
  }

  purgeExpiredAuditLogs(months: number): number {
    const cutoff = new Date();
    cutoff.setMonth(cutoff.getMonth() - months);
    const result = this.getDb()
      .prepare('DELETE FROM audit_log WHERE timestamp < ?')
      .run(cutoff.toISOString());
    return result.changes;
  }

  // --- GDPR helpers ---
  getInvoiceSavedPathsByPatient(patientId: number): string[] {
    const rows = this.getDb()
      .prepare('SELECT saved_path FROM invoices WHERE patient_id = ? AND saved_path IS NOT NULL')
      .all(patientId) as { saved_path: string }[];
    return rows.map(r => r.saved_path);
  }

  getQuoteSavedPathsByPatient(patientId: number): string[] {
    const rows = this.getDb()
      .prepare('SELECT saved_path FROM quotes WHERE patient_id = ? AND saved_path IS NOT NULL')
      .all(patientId) as { saved_path: string }[];
    return rows.map(r => r.saved_path);
  }

  anonymizePatientInInvoices(patientId: number): void {
    this.getDb()
      .prepare('UPDATE invoices SET patient_name = ?, patient_id = NULL WHERE patient_id = ?')
      .run(encryptText('[SUPPRIMÉ]'), patientId);
    this.invalidateCaches();
  }

  anonymizePatientInQuotes(patientId: number): void {
    this.getDb()
      .prepare('UPDATE quotes SET patient_name = ?, patient_id = NULL WHERE patient_id = ?')
      .run(encryptText('[SUPPRIMÉ]'), patientId);
    this.invalidateCaches();
  }

  anonymizePatientInInvoiceSessions(patientId: number): void {
    const rows = this.getDb()
      .prepare('SELECT id, sessions FROM invoices WHERE patient_id = ?')
      .all(patientId) as { id: number; sessions: string }[];
    if (rows.length === 0) return;

    const updateStmt = this.getDb().prepare('UPDATE invoices SET sessions=? WHERE id=?');
    for (const row of rows) {
      try {
        const parsed = this.decryptEmbeddedSessions(JSON.parse(row.sessions) as BillingSession[]);
        if (!Array.isArray(parsed)) continue;

        const anonymizedSessions: BillingSession[] = parsed.map(s => {
          const anonymizedSession: BillingSession = {
            ...s,
            // Neutralize patient identifiers and sensitive session notes.
            patientId: 0,
            notes: undefined,
          };

          // Defensive cleanup: older/invalid data may include patient-like fields
          // inside embedded sessions JSON. Remove them to avoid re-identification.
          const record = anonymizedSession as unknown as Record<string, unknown>;
          delete record.notes;

          const embeddedPatientLikeKeys: readonly string[] = [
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
          for (const key of embeddedPatientLikeKeys) {
            if (key in record) delete record[key];
          }

          // Ensure the BillingSession shape remains compatible for downstream consumers.
          record.patientId = 0;
          return anonymizedSession;
        });

        updateStmt.run(JSON.stringify(this.encryptEmbeddedSessions(anonymizedSessions)), row.id);
      } catch (error) {
        console.error(`[GDPR] Failed to anonymize invoice sessions for invoice ${row.id}:`, error);
      }
    }
    this.invalidateCaches();
  }

  anonymizePatientInQuoteSessions(patientId: number): void {
    const rows = this.getDb()
      .prepare('SELECT id, sessions FROM quotes WHERE patient_id = ?')
      .all(patientId) as { id: number; sessions: string }[];
    if (rows.length === 0) return;

    const updateStmt = this.getDb().prepare('UPDATE quotes SET sessions=? WHERE id=?');
    for (const row of rows) {
      try {
        const parsed = this.decryptEmbeddedSessions(JSON.parse(row.sessions) as BillingSession[]);
        if (!Array.isArray(parsed)) continue;

        const anonymizedSessions: BillingSession[] = parsed.map(s => {
          const anonymizedSession: BillingSession = {
            ...s,
            // Neutralize patient identifiers and sensitive session notes.
            patientId: 0,
            notes: undefined,
          };

          // Defensive cleanup: older/invalid data may include patient-like fields
          // inside embedded sessions JSON. Remove them to avoid re-identification.
          const record = anonymizedSession as unknown as Record<string, unknown>;
          delete record.notes;

          const embeddedPatientLikeKeys: readonly string[] = [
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
          for (const key of embeddedPatientLikeKeys) {
            if (key in record) delete record[key];
          }

          // Ensure the BillingSession shape remains compatible for downstream consumers.
          record.patientId = 0;
          return anonymizedSession;
        });

        updateStmt.run(JSON.stringify(this.encryptEmbeddedSessions(anonymizedSessions)), row.id);
      } catch (error) {
        console.error(`[GDPR] Failed to anonymize quote sessions for quote ${row.id}:`, error);
      }
    }
    this.invalidateCaches();
  }

  getExpiredPatientIds(retentionMonths: number): number[] {
    const cutoff = new Date();
    cutoff.setMonth(cutoff.getMonth() - retentionMonths);
    const cutoffStr = cutoff.toISOString();

    // A patient is "expired" if:
    // - Their updated_at is older than the cutoff
    // - They have no billing sessions newer than the cutoff
    const rows = this.getDb()
      .prepare(
        `SELECT p.id FROM patients p
         WHERE p.updated_at < ?
         AND NOT EXISTS (
           SELECT 1 FROM billing_sessions bs
           WHERE bs.patient_id = p.id AND bs.date > ?
         )`
      )
      .all(cutoffStr, cutoffStr) as { id: number }[];
    return rows.map(r => r.id);
  }

  getExpiredInvoiceRecords(retentionMonths: number): { id: number; savedPath?: string }[] {
    const cutoff = new Date();
    cutoff.setMonth(cutoff.getMonth() - retentionMonths);
    const cutoffStr = cutoff.toISOString();

    const rows = this.getDb()
      .prepare('SELECT id, saved_path FROM invoices WHERE created_at < ?')
      .all(cutoffStr) as { id: number; saved_path: string | null }[];

    return rows.map(r => ({ id: r.id, savedPath: r.saved_path ?? undefined }));
  }

  getExpiredQuoteRecords(retentionMonths: number): { id: number; savedPath?: string }[] {
    const cutoff = new Date();
    cutoff.setMonth(cutoff.getMonth() - retentionMonths);
    const cutoffStr = cutoff.toISOString();

    const rows = this.getDb()
      .prepare('SELECT id, saved_path FROM quotes WHERE created_at < ?')
      .all(cutoffStr) as { id: number; saved_path: string | null }[];

    return rows.map(r => ({ id: r.id, savedPath: r.saved_path ?? undefined }));
  }

  deleteInvoicesByIds(invoiceIds: number[]): number {
    if (invoiceIds.length === 0) return 0;
    const placeholders = invoiceIds.map(() => '?').join(',');
    const stmt = this.getDb().prepare(`DELETE FROM invoices WHERE id IN (${placeholders})`);
    const result = stmt.run(...invoiceIds);
    this.invalidateCaches();
    return result.changes;
  }

  deleteQuotesByIds(quoteIds: number[]): number {
    if (quoteIds.length === 0) return 0;
    const placeholders = quoteIds.map(() => '?').join(',');
    const stmt = this.getDb().prepare(`DELETE FROM quotes WHERE id IN (${placeholders})`);
    const result = stmt.run(...quoteIds);
    this.invalidateCaches();
    return result.changes;
  }

  // --- Patient CRUD ---
  getAllPatients(): Patient[] {
    if (this.cachedSortedPatients) return this.cachedSortedPatients;
    const rows = this.getDb()
      .prepare('SELECT * FROM patients ORDER BY last_name ASC, first_name ASC')
      .all() as Record<string, unknown>[];
    this.cachedSortedPatients = rows.map(r => this.rowToPatient(r));
    return this.cachedSortedPatients;
  }

  listPatientsPage(params: PatientListQuery): PatientListPageResult {
    const pageSize = Math.min(100, Math.max(1, Math.floor(params.pageSize)));
    const page = Math.max(0, Math.floor(params.page));
    const offset = page * pageSize;
    const searchQuery = params.searchQuery.trim().toLowerCase();
    const sortBy: PatientListSortBy = params.sortBy;
    const rows = this.getDb().prepare('SELECT * FROM patients').all() as Record<string, unknown>[];
    let filtered = rows.map(row => this.rowToPatient(row));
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
    const sorted = [...filtered].sort((a, b) => {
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
    });
    const totalCount = sorted.length;
    return { patients: sorted.slice(offset, offset + pageSize), totalCount };
  }

  getPatientById(id: number): Patient | undefined {
    const row = this.getDb().prepare('SELECT * FROM patients WHERE id = ?').get(id) as
      | Record<string, unknown>
      | undefined;
    return row ? this.rowToPatient(row) : undefined;
  }

  findPatientByName(firstName: string, lastName: string): Patient | undefined {
    const normalize = (str: string) =>
      str
        .toLowerCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .trim();
    const nFirst = normalize(firstName);
    const nLast = normalize(lastName);
    const rows = this.getDb().prepare('SELECT * FROM patients').all() as Record<string, unknown>[];
    return rows
      .map(r => this.rowToPatient(r))
      .find(p => normalize(p.firstName) === nFirst && normalize(p.lastName) === nLast);
  }

  findPatientByDoctolibId(doctolibId: string): Patient | undefined {
    if (!doctolibId) return undefined;
    const rows = this.getDb().prepare('SELECT * FROM patients').all() as Record<string, unknown>[];
    return rows.map(r => this.rowToPatient(r)).find(p => p.doctolibId === doctolibId);
  }

  createPatient(patient: Omit<Patient, 'id' | 'createdAt' | 'updatedAt'>): Patient {
    const now = new Date().toISOString();
    const p: Patient = { ...patient, createdAt: now, updatedAt: now };
    const row = this.patientToRow(p);
    const stmt = this.getDb().prepare(
      `INSERT INTO patients (first_name, last_name, date_of_birth, address, city, postal_code, phone, email, social_security_number, doctolib_id, notes, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    );
    const result = stmt.run(
      row.first_name,
      row.last_name,
      row.date_of_birth,
      row.address,
      row.city,
      row.postal_code,
      row.phone,
      row.email,
      row.social_security_number,
      row.doctolib_id,
      row.notes,
      row.created_at,
      row.updated_at
    );
    const newPatient: Patient = {
      ...patient,
      id: result.lastInsertRowid as number,
      createdAt: now,
      updatedAt: now,
    };
    this.createSyncChange({
      entityType: 'patient',
      entityId: String(newPatient.id),
      operation: 'create',
      payload: {
        firstName: newPatient.firstName,
        lastName: newPatient.lastName,
        updatedAt: newPatient.updatedAt,
      },
      baseUpdatedAt: newPatient.updatedAt,
    });
    this.invalidateCaches();
    return newPatient;
  }

  updatePatient(id: number, patient: Partial<Omit<Patient, 'id' | 'createdAt'>>): Patient {
    const existing = this.getPatientById(id);
    if (!existing) throw new Error(`Patient with id ${id} not found`);
    const updated: Patient = {
      ...existing,
      ...patient,
      id: existing.id,
      createdAt: existing.createdAt,
      updatedAt: new Date().toISOString(),
    };
    const row = this.patientToRow(updated);
    this.getDb()
      .prepare(
        `UPDATE patients SET first_name=?, last_name=?, date_of_birth=?, address=?, city=?, postal_code=?, phone=?, email=?, social_security_number=?, doctolib_id=?, notes=?, updated_at=? WHERE id=?`
      )
      .run(
        row.first_name,
        row.last_name,
        row.date_of_birth,
        row.address,
        row.city,
        row.postal_code,
        row.phone,
        row.email,
        row.social_security_number,
        row.doctolib_id,
        row.notes,
        row.updated_at,
        id
      );
    this.createSyncChange({
      entityType: 'patient',
      entityId: String(id),
      operation: 'update',
      payload: { updatedAt: updated.updatedAt },
      baseUpdatedAt: updated.updatedAt,
    });
    this.invalidateCaches();
    return updated;
  }

  deletePatient(id: number): boolean {
    const existing = this.getPatientById(id);
    const result = this.getDb().prepare('DELETE FROM patients WHERE id = ?').run(id);
    if (result.changes === 0) return false;
    this.createSyncChange({
      entityType: 'patient',
      entityId: String(id),
      operation: 'delete',
      baseUpdatedAt: existing?.updatedAt,
    });
    this.invalidateCaches();
    return true;
  }

  // --- Billing session CRUD ---
  createBillingSession(session: Omit<BillingSession, 'id' | 'createdAt'>): BillingSession {
    const patientId = session.patientId;
    if (!Number.isInteger(patientId) || patientId <= 0) {
      throw new Error('Billing session requires a valid patient ID');
    }
    if (!this.getPatientById(patientId)) {
      throw new Error(`Patient with id ${patientId} not found`);
    }
    const now = new Date().toISOString();
    const normalized = withCancelledSessionUnpaid(session);
    const s: BillingSession = { ...normalized, createdAt: now };
    const row = this.sessionToRow(s);
    const stmt = this.getDb().prepare(
      `INSERT INTO billing_sessions (patient_id, date, duration, price, quantity, notes, payment_status, payment_method, paid_at, cancelled, no_show, doctolib_appointment_id, import_keep, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    );
    const res = stmt.run(
      row.patient_id,
      row.date,
      row.duration,
      row.price,
      row.quantity,
      row.notes,
      row.payment_status,
      row.payment_method,
      row.paid_at,
      row.cancelled,
      row.no_show,
      row.doctolib_appointment_id,
      row.import_keep,
      row.created_at
    );
    const newSession: BillingSession = {
      ...normalized,
      id: res.lastInsertRowid as number,
      createdAt: now,
    };
    this.createSyncChange({
      entityType: 'billing_session',
      entityId: String(newSession.id),
      operation: 'create',
      payload: { updatedAt: newSession.createdAt },
      baseUpdatedAt: newSession.createdAt,
    });
    return newSession;
  }

  getBillingSessionsByPatient(patientId: number): BillingSession[] {
    const rows = this.getDb()
      .prepare('SELECT * FROM billing_sessions WHERE patient_id = ? ORDER BY date DESC')
      .all(patientId) as Record<string, unknown>[];
    return rows.map(r => this.rowToSession(r));
  }

  findBillingSessionByPatientAndDate(patientId: number, date: string): BillingSession | undefined {
    const targetDate = new Date(date);
    const toleranceMs = 5 * 60 * 1000;
    const rows = this.getDb()
      .prepare('SELECT * FROM billing_sessions WHERE patient_id = ?')
      .all(patientId) as Record<string, unknown>[];
    const found = rows.find(r => {
      const sessionDate = new Date(r.date as string);
      return Math.abs(sessionDate.getTime() - targetDate.getTime()) <= toleranceMs;
    });
    return found ? this.rowToSession(found) : undefined;
  }

  markBillingSessionsKeptFromImport(ids: readonly number[]): number {
    const uniqueIds = [...new Set(ids.filter(id => Number.isInteger(id) && id > 0))];
    if (uniqueIds.length === 0) {
      return 0;
    }
    const update = this.getDb().prepare(
      `UPDATE billing_sessions
       SET import_keep = 1
       WHERE id = ? AND COALESCE(import_keep, 0) != 1`
    );
    let updatedCount = 0;
    const markKept = this.getDb().transaction((sessionIds: readonly number[]) => {
      for (const id of sessionIds) {
        const result = update.run(id);
        if (result.changes <= 0) {
          continue;
        }
        updatedCount += 1;
        const updatedAt = new Date().toISOString();
        this.createSyncChange({
          entityType: 'billing_session',
          entityId: String(id),
          operation: 'update',
          payload: { importKeep: true, updatedAt },
          baseUpdatedAt: updatedAt,
        });
      }
    });
    markKept(uniqueIds);
    return updatedCount;
  }

  getBillingSessionById(id: number): (BillingSession & { patient: Patient }) | undefined {
    const row = this.getDb()
      .prepare(
        `SELECT s.*, p.id as p_id, p.first_name as p_first_name, p.last_name as p_last_name
         FROM billing_sessions s JOIN patients p ON s.patient_id = p.id WHERE s.id = ?`
      )
      .get(id) as Record<string, unknown> | undefined;
    if (!row) return undefined;
    const session = this.rowToSession(row);
    const patient: Patient = {
      id: row.p_id as number,
      firstName: decryptText(row.p_first_name as string),
      lastName: decryptText(row.p_last_name as string),
    };
    return { ...session, patient };
  }

  getAllBillingSessions(): (BillingSession & { patient: Patient })[] {
    const rows = this.getDb()
      .prepare(
        `SELECT s.*, p.id as p_id, p.first_name as p_first_name, p.last_name as p_last_name
         FROM billing_sessions s JOIN patients p ON s.patient_id = p.id ORDER BY s.date DESC`
      )
      .all() as Record<string, unknown>[];
    return rows.map(r => {
      const session = this.rowToSession(r);
      const patient: Patient = {
        id: r.p_id as number,
        firstName: decryptText(r.p_first_name as string),
        lastName: decryptText(r.p_last_name as string),
      };
      return { ...session, patient };
    });
  }

  listBillingSessionsPage(params: BillingSessionListQuery): BillingSessionListPageResult {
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
      const countRow = this.getDb()
        .prepare(
          `SELECT COUNT(*) as c
           FROM billing_sessions s
           JOIN patients p ON s.patient_id = p.id
           WHERE ${whereSql}`
        )
        .get(...values) as { c: number };
      const totalCount = countRow.c;
      const rows = this.getDb()
        .prepare(
          `SELECT s.*, p.id as p_id, p.first_name as p_first_name, p.last_name as p_last_name
           FROM billing_sessions s
           JOIN patients p ON s.patient_id = p.id
           WHERE ${whereSql}
           ORDER BY datetime(s.date) DESC
           LIMIT ? OFFSET ?`
        )
        .all(...values, pageSize, offset) as Record<string, unknown>[];
      const sessions = rows.map(r => {
        const session = this.rowToSession(r);
        const patient: Patient = {
          id: r.p_id as number,
          firstName: decryptText(r.p_first_name as string),
          lastName: decryptText(r.p_last_name as string),
        };
        return { ...session, patient };
      });
      return { sessions, totalCount };
    }

    const rows = this.getDb()
      .prepare(
        `SELECT s.*, p.id as p_id, p.first_name as p_first_name, p.last_name as p_last_name
         FROM billing_sessions s
         JOIN patients p ON s.patient_id = p.id
         WHERE ${whereSql}
         ORDER BY datetime(s.date) DESC`
      )
      .all(...values) as Record<string, unknown>[];
    const decrypted = rows.map(r => {
      const session = this.rowToSession(r);
      const patient: Patient = {
        id: r.p_id as number,
        firstName: decryptText(r.p_first_name as string),
        lastName: decryptText(r.p_last_name as string),
      };
      return { ...session, patient };
    });
    const filtered = decrypted.filter(entry =>
      `${entry.patient.firstName} ${entry.patient.lastName}`.toLowerCase().includes(nameQ)
    );
    const totalCount = filtered.length;
    return { sessions: filtered.slice(offset, offset + pageSize), totalCount };
  }

  listMonthlyRevenuePage(params: MonthlyRevenueListQuery): MonthlyRevenueListPageResult {
    const pageSize = Math.min(100, Math.max(1, Math.floor(params.pageSize)));
    const page = Math.max(0, Math.floor(params.page));
    const offset = page * pageSize;
    const patientNameQuery = params.patientNameQuery.trim().toLowerCase();
    const monthFilterKey = params.monthFilterKey.trim();

    const whereParts: string[] = [
      's.cancelled != 1',
      "(COALESCE(s.no_show, 0) != 1 OR COALESCE(s.payment_status, '') = ?)",
    ];
    const values: unknown[] = [PaymentStatus.PAID];
    if (monthFilterKey.length > 0) {
      whereParts.push("strftime('%Y-%m', s.date) = ?");
      values.push(monthFilterKey);
    }

    const rows = this.getDb()
      .prepare(
        `SELECT
           s.patient_id AS patient_id,
           s.date AS date,
           s.price AS price,
           p.first_name AS p_first_name,
           p.last_name AS p_last_name
         FROM billing_sessions s
         JOIN patients p ON s.patient_id = p.id
         WHERE ${whereParts.join(' AND ')}
         ORDER BY s.date DESC`
      )
      .all(...values) as {
      patient_id: number;
      date: string;
      price: number;
      p_first_name: string;
      p_last_name: string;
    }[];

    const filteredRows =
      patientNameQuery.length === 0
        ? rows
        : rows.filter(row => {
            const fullName =
              `${decryptText(row.p_first_name)} ${decryptText(row.p_last_name)}`.toLowerCase();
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
      const patientName = `${decryptText(row.p_first_name)} ${decryptText(row.p_last_name)}`;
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
      const patients = Array.from(monthEntry.patientMap.values()).sort((a, b) =>
        a.patientName.localeCompare(b.patientName)
      );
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

  updateBillingSession(
    id: number,
    session: Partial<Omit<BillingSession, 'id' | 'createdAt'>>
  ): BillingSession {
    const existingRow = this.getDb()
      .prepare('SELECT * FROM billing_sessions WHERE id = ?')
      .get(id) as Record<string, unknown> | undefined;
    if (!existingRow) throw new Error(`Billing session with id ${id} not found`);
    const existing = this.rowToSession(existingRow);
    const updated: BillingSession = withCancelledSessionUnpaid({
      ...existing,
      ...session,
      id: existing.id,
      createdAt: existing.createdAt,
    });
    const updatedAt = new Date().toISOString();
    const row = this.sessionToRow(updated);
    this.getDb()
      .prepare(
        `UPDATE billing_sessions SET patient_id=?, date=?, duration=?, price=?, quantity=?, notes=?, payment_status=?, payment_method=?, paid_at=?, cancelled=?, no_show=?, doctolib_appointment_id=?, import_keep=?, created_at=? WHERE id=?`
      )
      .run(
        row.patient_id,
        row.date,
        row.duration,
        row.price,
        row.quantity,
        row.notes,
        row.payment_status,
        row.payment_method,
        row.paid_at,
        row.cancelled,
        row.no_show,
        row.doctolib_appointment_id,
        row.import_keep,
        row.created_at,
        id
      );
    this.createSyncChange({
      entityType: 'billing_session',
      entityId: String(id),
      operation: 'update',
      payload: { updatedAt },
      baseUpdatedAt: updatedAt,
    });
    this.updateInvoiceStatusBasedOnSessions(id);
    return updated;
  }

  private updateInvoiceStatusBasedOnSessions(sessionId: number): void {
    const invoices = this.getDb().prepare('SELECT * FROM invoices').all() as Record<
      string,
      unknown
    >[];
    for (const inv of invoices) {
      const sessions = this.decryptEmbeddedSessions(
        JSON.parse(inv.sessions as string) as BillingSession[]
      );
      if (!sessions.some(s => s.id === sessionId)) continue;
      const updatedSessions = sessions.map(s => {
        if (s.id === sessionId) {
          const row = this.getDb()
            .prepare('SELECT * FROM billing_sessions WHERE id = ?')
            .get(sessionId) as Record<string, unknown> | undefined;
          return row ? this.rowToSession(row) : s;
        }
        return s;
      });
      const billableSessions = updatedSessions.filter(session =>
        isSessionCountedInRevenue(session)
      );
      const allPaid =
        billableSessions.length > 0 &&
        billableSessions.every(s => s.paymentStatus === PaymentStatus.PAID);
      let paymentStatus = inv.payment_status as string;
      let paymentMethod = inv.payment_method as string | null;
      let paidAt = inv.paid_at as string | null;
      if (allPaid && paymentStatus !== PaymentStatus.PAID) {
        paymentStatus = PaymentStatus.PAID;
        paidAt = new Date().toISOString();
        const methods = billableSessions.map(s => s.paymentMethod).filter(Boolean);
        if (methods.length > 0 && new Set(methods).size === 1) paymentMethod = methods[0] as string;
      } else if (!allPaid && paymentStatus === PaymentStatus.PAID) {
        paymentStatus = PaymentStatus.UNPAID;
        paymentMethod = null;
        paidAt = null;
      }
      this.getDb()
        .prepare(
          'UPDATE invoices SET sessions=?, payment_status=?, payment_method=?, paid_at=? WHERE id=?'
        )
        .run(
          JSON.stringify(this.encryptEmbeddedSessions(updatedSessions)),
          paymentStatus,
          paymentMethod,
          paidAt,
          inv.id
        );
    }
    this.invalidateCaches();
  }

  deleteBillingSession(id: number): boolean {
    const result = this.getDb().prepare('DELETE FROM billing_sessions WHERE id = ?').run(id);
    if (result.changes > 0) {
      this.createSyncChange({
        entityType: 'billing_session',
        entityId: String(id),
        operation: 'delete',
      });
    }
    return result.changes > 0;
  }

  // --- Practitioner ---
  getPractitionerById(id: number): Practitioner | undefined {
    const row = this.getDb().prepare('SELECT * FROM practitioner WHERE id = ?').get(id) as
      | Record<string, unknown>
      | undefined;
    if (!row) return undefined;
    return {
      id,
      name: this.decryptNullableString(row.name),
      title: this.decryptNullableString(row.title),
      address: this.decryptNullableString(row.address),
      city: this.decryptNullableString(row.city),
      postalCode: this.decryptNullableString(row.postal_code),
      phone: this.decryptNullableString(row.phone),
      email: this.decryptNullableString(row.email),
      siret: this.decryptNullableString(row.siret),
      adeli: this.decryptNullableString(row.adeli),
      signaturePath: row.signature_path as string | undefined,
      updatedAt: row.updated_at as string | undefined,
    };
  }

  getPractitioner(): Practitioner | undefined {
    const row = this.getDb().prepare('SELECT * FROM practitioner ORDER BY id ASC LIMIT 1').get() as
      | Record<string, unknown>
      | undefined;
    if (!row) return undefined;
    return {
      id: row.id as number,
      name: this.decryptNullableString(row.name),
      title: this.decryptNullableString(row.title),
      address: this.decryptNullableString(row.address),
      city: this.decryptNullableString(row.city),
      postalCode: this.decryptNullableString(row.postal_code),
      phone: this.decryptNullableString(row.phone),
      email: this.decryptNullableString(row.email),
      siret: this.decryptNullableString(row.siret),
      adeli: this.decryptNullableString(row.adeli),
      signaturePath: row.signature_path as string | undefined,
      updatedAt: row.updated_at as string | undefined,
    };
  }

  deletePractitionerById(id: number): boolean {
    const result = this.getDb().prepare('DELETE FROM practitioner WHERE id = ?').run(id);
    return result.changes > 0;
  }

  updatePractitioner(practitioner: Partial<Omit<Practitioner, 'id' | 'updatedAt'>>): Practitioner {
    const now = new Date().toISOString();
    const existing = this.getPractitioner();
    const merged = existing
      ? { ...existing, ...practitioner, id: 1, updatedAt: now }
      : ({ ...practitioner, id: 1, updatedAt: now } as Practitioner);
    this.upsertPractitionerById(merged);
    this.createSyncChange({
      entityType: 'practitioner',
      entityId: '1',
      operation: 'update',
      payload: { updatedAt: merged.updatedAt },
      baseUpdatedAt: merged.updatedAt,
    });
    return merged;
  }

  // --- Invoice ---
  private rowToInvoice(row: Record<string, unknown>): Invoice {
    const manualRecipientRaw = row.manual_recipient
      ? (JSON.parse(row.manual_recipient as string) as ManualRecipientInfo)
      : undefined;
    const recipientTopInfoSegmentsRaw = row.recipient_top_info_segments
      ? (JSON.parse(row.recipient_top_info_segments as string) as RecipientTopInfoSegment[][])
      : undefined;
    const sessionsRaw = JSON.parse(row.sessions as string) as BillingSession[];
    return {
      id: row.id as number,
      patientId: (row.patient_id as number) ?? undefined,
      patientName: this.decryptNullableString(row.patient_name),
      manualRecipient: this.decryptManualRecipient(manualRecipientRaw),
      recipientTopInfoSegments: this.decryptRecipientTopInfoSegments(recipientTopInfoSegmentsRaw),
      recipientDisplayFields: row.recipient_display_fields
        ? (JSON.parse(row.recipient_display_fields as string) as Invoice['recipientDisplayFields'])
        : undefined,
      sessions: this.decryptEmbeddedSessions(sessionsRaw),
      totalAmount: row.total_amount as number,
      totalDuration: row.total_duration as number,
      periodStart: (row.period_start as string) ?? undefined,
      periodEnd: (row.period_end as string) ?? undefined,
      createdAt: row.created_at as string,
      savedPath: (row.saved_path as string) ?? undefined,
      paymentStatus: (row.payment_status as PaymentStatus) ?? undefined,
      paymentMethod: (row.payment_method as PaymentMethod) ?? undefined,
      paidAt: (row.paid_at as string) ?? undefined,
      invoiceIdentifier: (row.invoice_identifier as string) ?? undefined,
    };
  }

  createInvoice(invoice: Omit<Invoice, 'id' | 'createdAt' | 'invoiceIdentifier'>): Invoice {
    const now = new Date().toISOString();
    const year = new Date(now).getFullYear().toString();
    const countersJson = this.getMeta('invoiceCountersByYear') ?? '{}';
    const counters: { [y: string]: number } = JSON.parse(countersJson);
    counters[year] = (counters[year] ?? 0) + 1;
    this.setMeta('invoiceCountersByYear', JSON.stringify(counters));
    const num = counters[year];
    const invoiceIdentifier = `facture-${year}-${num.toString().padStart(3, '0')}`;

    this.getDb()
      .prepare(
        `INSERT INTO invoices (patient_id, patient_name, manual_recipient, recipient_top_info_segments, recipient_display_fields, sessions, total_amount, total_duration, period_start, period_end, created_at, saved_path, payment_status, payment_method, paid_at, invoice_identifier)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        invoice.patientId ?? null,
        this.encryptNullableString(invoice.patientName),
        invoice.manualRecipient
          ? JSON.stringify(this.encryptManualRecipient(invoice.manualRecipient))
          : null,
        invoice.recipientTopInfoSegments
          ? JSON.stringify(this.encryptRecipientTopInfoSegments(invoice.recipientTopInfoSegments))
          : null,
        invoice.recipientDisplayFields ? JSON.stringify(invoice.recipientDisplayFields) : null,
        JSON.stringify(this.encryptEmbeddedSessions(invoice.sessions)),
        invoice.totalAmount,
        invoice.totalDuration,
        invoice.periodStart ?? null,
        invoice.periodEnd ?? null,
        now,
        invoice.savedPath ?? null,
        invoice.paymentStatus ?? null,
        invoice.paymentMethod ?? null,
        invoice.paidAt ?? null,
        invoiceIdentifier
      );
    const id = this.getDb().prepare('SELECT last_insert_rowid() as id').get() as { id: number };
    this.invalidateCaches();
    const createdInvoice = {
      ...invoice,
      id: id.id,
      createdAt: now,
      invoiceIdentifier,
    };
    this.createSyncChange({
      entityType: 'invoice',
      entityId: String(createdInvoice.id),
      operation: 'create',
      payload: {
        invoiceIdentifier: createdInvoice.invoiceIdentifier,
        updatedAt: createdInvoice.createdAt,
      },
      baseUpdatedAt: createdInvoice.createdAt,
    });
    return createdInvoice;
  }

  /**
   * Paths and numbers already stored, without decrypting invoice bodies.
   * Used to skip invoice PDFs that are already in the app.
   */
  listInvoiceImportKeys(): ReadonlyArray<{ savedPath?: string; invoiceIdentifier?: string }> {
    const rows = this.getDb()
      .prepare('SELECT saved_path, invoice_identifier FROM invoices')
      .all() as { saved_path: string | null; invoice_identifier: string | null }[];
    return rows.map(row => ({
      ...(row.saved_path ? { savedPath: row.saved_path } : {}),
      ...(row.invoice_identifier ? { invoiceIdentifier: row.invoice_identifier } : {}),
    }));
  }

  /**
   * Inserts an invoice that already exists as a PDF on disk.
   * Keeps the file date and, when the PDF contains one, its invoice number.
   */
  createImportedInvoice(
    invoice: Omit<Invoice, 'id' | 'invoiceIdentifier'> & { invoiceIdentifier?: string }
  ): Invoice {
    const invoiceIdentifier =
      invoice.invoiceIdentifier ?? this.allocateInvoiceIdentifier(invoice.createdAt);
    if (invoice.invoiceIdentifier) {
      const taken = this.getDb()
        .prepare('SELECT id FROM invoices WHERE invoice_identifier = ? COLLATE NOCASE')
        .get(invoiceIdentifier) as { id: number } | undefined;
      if (taken) {
        throw new Error(`Invoice identifier already exists: ${invoiceIdentifier}`);
      }
      this.rememberInvoiceCounter(invoiceIdentifier);
    }
    this.getDb()
      .prepare(
        `INSERT INTO invoices (patient_id, patient_name, manual_recipient, recipient_top_info_segments, recipient_display_fields, sessions, total_amount, total_duration, period_start, period_end, created_at, saved_path, payment_status, payment_method, paid_at, invoice_identifier)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        invoice.patientId ?? null,
        this.encryptNullableString(invoice.patientName),
        invoice.manualRecipient
          ? JSON.stringify(this.encryptManualRecipient(invoice.manualRecipient))
          : null,
        invoice.recipientTopInfoSegments
          ? JSON.stringify(this.encryptRecipientTopInfoSegments(invoice.recipientTopInfoSegments))
          : null,
        invoice.recipientDisplayFields ? JSON.stringify(invoice.recipientDisplayFields) : null,
        JSON.stringify(this.encryptEmbeddedSessions(invoice.sessions)),
        invoice.totalAmount,
        invoice.totalDuration,
        invoice.periodStart ?? null,
        invoice.periodEnd ?? null,
        invoice.createdAt,
        invoice.savedPath ?? null,
        invoice.paymentStatus ?? null,
        invoice.paymentMethod ?? null,
        invoice.paidAt ?? null,
        invoiceIdentifier
      );
    const id = this.getDb().prepare('SELECT last_insert_rowid() as id').get() as { id: number };
    this.invalidateCaches();
    const createdInvoice = {
      ...invoice,
      id: id.id,
      createdAt: invoice.createdAt,
      invoiceIdentifier,
    };
    this.createSyncChange({
      entityType: 'invoice',
      entityId: String(createdInvoice.id),
      operation: 'create',
      payload: {
        invoiceIdentifier: createdInvoice.invoiceIdentifier,
        updatedAt: createdInvoice.createdAt,
      },
      baseUpdatedAt: createdInvoice.createdAt,
    });
    return createdInvoice;
  }

  private allocateInvoiceIdentifier(createdAt: string): string {
    const year = this.invoiceYear(createdAt);
    const counters = this.readInvoiceCounters();
    counters[year] = (counters[year] ?? 0) + 1;
    this.setMeta('invoiceCountersByYear', JSON.stringify(counters));
    const serial = counters[year] ?? 1;
    return `facture-${year}-${serial.toString().padStart(3, '0')}`;
  }

  private rememberInvoiceCounter(invoiceIdentifier: string): void {
    const match = /^facture-(\d{4})-(\d+)$/i.exec(invoiceIdentifier);
    if (!match) {
      return;
    }
    const counters = this.readInvoiceCounters();
    const year = match[1] ?? '';
    const serial = Number.parseInt(match[2] ?? '0', 10);
    counters[year] = Math.max(counters[year] ?? 0, serial);
    this.setMeta('invoiceCountersByYear', JSON.stringify(counters));
  }

  private readInvoiceCounters(): { [year: string]: number } {
    const countersJson = this.getMeta('invoiceCountersByYear') ?? '{}';
    return JSON.parse(countersJson) as { [year: string]: number };
  }

  private invoiceYear(createdAt: string): string {
    const parsed = new Date(createdAt);
    if (Number.isNaN(parsed.getTime())) {
      return new Date().getUTCFullYear().toString();
    }
    return parsed.getUTCFullYear().toString();
  }

  getAllInvoices(): Invoice[] {
    if (this.cachedSortedInvoices) return this.cachedSortedInvoices;
    const rows = this.getDb()
      .prepare('SELECT * FROM invoices ORDER BY created_at DESC')
      .all() as Record<string, unknown>[];
    this.cachedSortedInvoices = rows.map(r => this.rowToInvoice(r));
    return this.cachedSortedInvoices;
  }

  /**
   * Paginated invoice history with optional creation-date bounds.
   * Patient name is matched in memory (encrypted in DB). Without a name query, SQL LIMIT applies.
   */
  listInvoicesPage(params: InvoiceListQuery): InvoiceListPageResult {
    const pageSize = Math.min(100, Math.max(1, Math.floor(params.pageSize)));
    const page = Math.max(0, Math.floor(params.page));
    const offset = page * pageSize;
    const patientId = typeof params.patientId === 'number' ? params.patientId : undefined;
    const nameQ = params.patientNameQuery.trim().toLowerCase();
    const from = params.createdFrom.trim();
    const to = params.createdTo.trim();

    const whereParts: string[] = ['1 = 1'];
    const values: unknown[] = [];
    if (typeof patientId === 'number') {
      whereParts.push('patient_id = ?');
      values.push(patientId);
    }
    if (from.length > 0) {
      whereParts.push('date(created_at) >= date(?)');
      values.push(from);
    }
    if (to.length > 0) {
      whereParts.push('date(created_at) <= date(?)');
      values.push(to);
    }
    const whereSql = whereParts.join(' AND ');

    if (nameQ.length === 0) {
      const countRow = this.getDb()
        .prepare(`SELECT COUNT(*) as c FROM invoices WHERE ${whereSql}`)
        .get(...values) as { c: number };
      const totalCount = countRow.c;
      const rows = this.getDb()
        .prepare(
          `SELECT * FROM invoices WHERE ${whereSql} ORDER BY datetime(created_at) DESC LIMIT ? OFFSET ?`
        )
        .all(...values, pageSize, offset) as Record<string, unknown>[];
      return { invoices: rows.map(r => this.rowToInvoice(r)), totalCount };
    }

    const rows = this.getDb()
      .prepare(`SELECT * FROM invoices WHERE ${whereSql} ORDER BY datetime(created_at) DESC`)
      .all(...values) as Record<string, unknown>[];
    const decrypted = rows.map(r => this.rowToInvoice(r));
    const filtered = decrypted.filter(inv => {
      const displayName = (inv.patientName || inv.manualRecipient?.name || '').toLowerCase();
      return displayName.includes(nameQ);
    });
    const totalCount = filtered.length;
    const invoices = filtered.slice(offset, offset + pageSize);
    return { invoices, totalCount };
  }

  getNextInvoiceIdentifier(): string {
    const year = new Date().getFullYear().toString();
    const countersJson = this.getMeta('invoiceCountersByYear') ?? '{}';
    const counters: { [y: string]: number } = JSON.parse(countersJson);
    const next = (counters[year] ?? 0) + 1;
    return `facture-${year}-${next.toString().padStart(3, '0')}`;
  }

  getInvoiceById(id: number): Invoice | undefined {
    const row = this.getDb().prepare('SELECT * FROM invoices WHERE id = ?').get(id) as
      | Record<string, unknown>
      | undefined;
    return row ? this.rowToInvoice(row) : undefined;
  }

  updateInvoice(id: number, invoice: Partial<Invoice>): Invoice {
    const existing = this.getInvoiceById(id);
    if (!existing) throw new Error(`Invoice with id ${id} not found`);
    const updated: Invoice = {
      ...existing,
      ...invoice,
      id: existing.id,
      createdAt: existing.createdAt,
      invoiceIdentifier: existing.invoiceIdentifier,
    };
    const updatedAt = new Date().toISOString();
    this.getDb()
      .prepare(
        `UPDATE invoices SET patient_id=?, patient_name=?, manual_recipient=?, recipient_top_info_segments=?, recipient_display_fields=?, sessions=?, total_amount=?, total_duration=?, period_start=?, period_end=?, saved_path=?, payment_status=?, payment_method=?, paid_at=? WHERE id=?`
      )
      .run(
        updated.patientId ?? null,
        this.encryptNullableString(updated.patientName),
        updated.manualRecipient
          ? JSON.stringify(this.encryptManualRecipient(updated.manualRecipient))
          : null,
        updated.recipientTopInfoSegments
          ? JSON.stringify(this.encryptRecipientTopInfoSegments(updated.recipientTopInfoSegments))
          : null,
        updated.recipientDisplayFields ? JSON.stringify(updated.recipientDisplayFields) : null,
        JSON.stringify(this.encryptEmbeddedSessions(updated.sessions)),
        updated.totalAmount,
        updated.totalDuration,
        updated.periodStart ?? null,
        updated.periodEnd ?? null,
        updated.savedPath ?? null,
        updated.paymentStatus ?? null,
        updated.paymentMethod ?? null,
        updated.paidAt ?? null,
        id
      );
    this.createSyncChange({
      entityType: 'invoice',
      entityId: String(id),
      operation: 'update',
      payload: { updatedAt },
      baseUpdatedAt: updatedAt,
    });
    this.invalidateCaches();
    return updated;
  }

  deleteInvoice(id: number): boolean {
    const result = this.getDb().prepare('DELETE FROM invoices WHERE id = ?').run(id);
    if (result.changes === 0) return false;
    this.createSyncChange({
      entityType: 'invoice',
      entityId: String(id),
      operation: 'delete',
    });
    this.invalidateCaches();
    return true;
  }

  // --- Quote ---
  private rowToQuote(row: Record<string, unknown>): Quote {
    const manualRecipientRaw = row.manual_recipient
      ? (JSON.parse(row.manual_recipient as string) as ManualRecipientInfo)
      : undefined;
    const sessionsRaw = JSON.parse(row.sessions as string) as BillingSession[];
    return {
      id: row.id as number,
      patientId: (row.patient_id as number) ?? undefined,
      patientName: this.decryptNullableString(row.patient_name),
      manualRecipient: this.decryptManualRecipient(manualRecipientRaw),
      recipientDisplayFields: row.recipient_display_fields
        ? (JSON.parse(row.recipient_display_fields as string) as Quote['recipientDisplayFields'])
        : undefined,
      sessions: this.decryptEmbeddedSessions(sessionsRaw),
      totalAmount: row.total_amount as number,
      totalDuration: row.total_duration as number,
      createdAt: row.created_at as string,
      savedPath: (row.saved_path as string) ?? undefined,
      quoteValidityDays: (row.quote_validity_days as number) ?? undefined,
      paymentConditions: (row.payment_conditions as string) ?? undefined,
      quoteIdentifier: (row.quote_identifier as string) ?? undefined,
    };
  }

  createQuote(quote: Omit<Quote, 'id' | 'createdAt' | 'quoteIdentifier'>): Quote {
    const now = new Date().toISOString();
    const year = new Date(now).getFullYear().toString();
    const countersJson = this.getMeta('quoteCountersByYear') ?? '{}';
    const counters: { [y: string]: number } = JSON.parse(countersJson);
    counters[year] = (counters[year] ?? 0) + 1;
    this.setMeta('quoteCountersByYear', JSON.stringify(counters));
    const num = counters[year];
    const quoteIdentifier = `devis-${year}-${num.toString().padStart(3, '0')}`;

    this.getDb()
      .prepare(
        `INSERT INTO quotes (patient_id, patient_name, manual_recipient, recipient_display_fields, sessions, total_amount, total_duration, created_at, saved_path, quote_validity_days, payment_conditions, quote_identifier)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        quote.patientId ?? null,
        this.encryptNullableString(quote.patientName),
        quote.manualRecipient
          ? JSON.stringify(this.encryptManualRecipient(quote.manualRecipient))
          : null,
        quote.recipientDisplayFields ? JSON.stringify(quote.recipientDisplayFields) : null,
        JSON.stringify(this.encryptEmbeddedSessions(quote.sessions)),
        quote.totalAmount,
        quote.totalDuration,
        now,
        quote.savedPath ?? null,
        quote.quoteValidityDays ?? null,
        quote.paymentConditions ?? null,
        quoteIdentifier
      );
    const id = this.getDb().prepare('SELECT last_insert_rowid() as id').get() as { id: number };
    this.invalidateCaches();
    const createdQuote = {
      ...quote,
      id: id.id,
      createdAt: now,
      quoteIdentifier,
    };
    this.createSyncChange({
      entityType: 'quote',
      entityId: String(createdQuote.id),
      operation: 'create',
      payload: { quoteIdentifier: createdQuote.quoteIdentifier, updatedAt: createdQuote.createdAt },
      baseUpdatedAt: createdQuote.createdAt,
    });
    return createdQuote;
  }

  getAllQuotes(): Quote[] {
    if (this.cachedSortedQuotes) return this.cachedSortedQuotes;
    const rows = this.getDb()
      .prepare('SELECT * FROM quotes ORDER BY created_at DESC')
      .all() as Record<string, unknown>[];
    this.cachedSortedQuotes = rows.map(r => this.rowToQuote(r));
    return this.cachedSortedQuotes;
  }

  listQuotesPage(params: QuoteListQuery): QuoteListPageResult {
    const pageSize = Math.min(100, Math.max(1, Math.floor(params.pageSize)));
    const page = Math.max(0, Math.floor(params.page));
    const offset = page * pageSize;
    const nameQ = params.patientNameQuery.trim().toLowerCase();
    const from = params.createdFrom.trim();
    const to = params.createdTo.trim();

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
    if (from.length > 0) {
      whereParts.push('date(created_at) >= date(?)');
      values.push(from);
    }
    if (to.length > 0) {
      whereParts.push('date(created_at) <= date(?)');
      values.push(to);
    }
    const whereSql = whereParts.join(' AND ');

    if (nameQ.length === 0) {
      const countRow = this.getDb()
        .prepare(`SELECT COUNT(*) as c FROM quotes WHERE ${whereSql}`)
        .get(...values) as { c: number };
      const totalCount = countRow.c;
      const rows = this.getDb()
        .prepare(
          `SELECT * FROM quotes WHERE ${whereSql} ORDER BY datetime(created_at) DESC LIMIT ? OFFSET ?`
        )
        .all(...values, pageSize, offset) as Record<string, unknown>[];
      const quotes = rows.map(r => this.rowToQuote(r));
      const patientNames = Array.from(
        new Set(
          quotes
            .map(quote => (quote.patientName || quote.manualRecipient?.name || '').trim())
            .filter(Boolean)
        )
      )
        .sort((a, b) => a.localeCompare(b))
        .slice(0, 10);
      return { quotes, totalCount, patientNames };
    }

    const rows = this.getDb()
      .prepare(`SELECT * FROM quotes WHERE ${whereSql} ORDER BY datetime(created_at) DESC`)
      .all(...values) as Record<string, unknown>[];
    const decrypted = rows.map(r => this.rowToQuote(r));
    const filtered = decrypted.filter(quote => {
      const displayName = (quote.patientName || quote.manualRecipient?.name || '').toLowerCase();
      return displayName.includes(nameQ);
    });
    const totalCount = filtered.length;
    const quotes = filtered.slice(offset, offset + pageSize);
    const patientNames = Array.from(
      new Set(
        quotes
          .map(quote => (quote.patientName || quote.manualRecipient?.name || '').trim())
          .filter(Boolean)
      )
    )
      .sort((a, b) => a.localeCompare(b))
      .slice(0, 10);
    return { quotes, totalCount, patientNames };
  }

  getNextQuoteIdentifier(): string {
    const year = new Date().getFullYear().toString();
    const countersJson = this.getMeta('quoteCountersByYear') ?? '{}';
    const counters: { [y: string]: number } = JSON.parse(countersJson);
    const next = (counters[year] ?? 0) + 1;
    return `devis-${year}-${next.toString().padStart(3, '0')}`;
  }

  getQuoteById(id: number): Quote | undefined {
    const row = this.getDb().prepare('SELECT * FROM quotes WHERE id = ?').get(id) as
      | Record<string, unknown>
      | undefined;
    return row ? this.rowToQuote(row) : undefined;
  }

  updateQuote(id: number, quote: Partial<Quote>): Quote {
    const existing = this.getQuoteById(id);
    if (!existing) throw new Error(`Quote with id ${id} not found`);
    const updated: Quote = {
      ...existing,
      ...quote,
      id: existing.id,
      createdAt: existing.createdAt,
      quoteIdentifier: existing.quoteIdentifier,
    };
    const updatedAt = new Date().toISOString();
    this.getDb()
      .prepare(
        `UPDATE quotes SET patient_id=?, patient_name=?, manual_recipient=?, recipient_display_fields=?, sessions=?, total_amount=?, total_duration=?, saved_path=?, quote_validity_days=?, payment_conditions=? WHERE id=?`
      )
      .run(
        updated.patientId ?? null,
        this.encryptNullableString(updated.patientName),
        updated.manualRecipient
          ? JSON.stringify(this.encryptManualRecipient(updated.manualRecipient))
          : null,
        updated.recipientDisplayFields ? JSON.stringify(updated.recipientDisplayFields) : null,
        JSON.stringify(this.encryptEmbeddedSessions(updated.sessions)),
        updated.totalAmount,
        updated.totalDuration,
        updated.savedPath ?? null,
        updated.quoteValidityDays ?? null,
        updated.paymentConditions ?? null,
        id
      );
    this.createSyncChange({
      entityType: 'quote',
      entityId: String(id),
      operation: 'update',
      payload: { updatedAt },
      baseUpdatedAt: updatedAt,
    });
    this.invalidateCaches();
    return updated;
  }

  deleteQuote(id: number): boolean {
    const result = this.getDb().prepare('DELETE FROM quotes WHERE id = ?').run(id);
    if (result.changes === 0) return false;
    this.createSyncChange({
      entityType: 'quote',
      entityId: String(id),
      operation: 'delete',
    });
    this.invalidateCaches();
    return true;
  }

  // --- Export / Import (same shape as before for compatibility) ---
  exportData(): AppDataSnapshot {
    const patients = collectAllPatients(params => this.listPatientsPage(params), {
      searchQuery: '',
      sortBy: 'lastname-asc',
    });
    const billingSessionsJoined = collectAllBillingSessionsWithPatient(
      params => this.listBillingSessionsPage(params),
      { patientNameQuery: '', dateFrom: '', dateTo: '' }
    );
    const billingSessions = billingSessionsJoined.map(
      ({ patient: _ignored, ...session }) => session
    );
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
    const reminderDeliveryLog = this.getDb()
      .prepare('SELECT * FROM reminder_delivery_log ORDER BY datetime(created_at) DESC')
      .all() as Record<string, unknown>[];
    const nextPatientId = Math.max(1, ...patients.map(p => p.id ?? 0)) + 1;
    const nextSessionId = Math.max(1, ...billingSessions.map(s => s.id ?? 0)) + 1;
    const nextInvoiceId = Math.max(1, ...invoices.map(i => i.id ?? 0)) + 1;
    const nextQuoteId = Math.max(1, ...quotes.map(q => q.id ?? 0)) + 1;
    const invoiceCountersByYear = JSON.parse(this.getMeta('invoiceCountersByYear') ?? '{}') as {
      [year: string]: number;
    };
    const quoteCountersByYear = JSON.parse(this.getMeta('quoteCountersByYear') ?? '{}') as {
      [year: string]: number;
    };

    return {
      patients,
      billingSessions,
      invoices,
      quotes,
      practitioner,
      reminderRules,
      reminderDeliveryLog: reminderDeliveryLog.map(row =>
        this.rowToReminderDeliveryLogEntry({
          ...row,
          recipient: decryptText(row.recipient as string),
        })
      ),
      nextPatientId,
      nextSessionId,
      nextInvoiceId,
      nextQuoteId,
      invoiceCountersByYear,
      quoteCountersByYear,
    };
  }

  importData(data: AppDataSnapshot): void {
    if (!data || typeof data !== 'object') throw new Error('Invalid data format');

    const db = this.getDb();
    const currentSecurityEncrypted = this.getMeta('security:encrypted');
    const currentSecurityMasterKey = this.getMeta('security:masterKey');
    db.exec('BEGIN');
    try {
      db.prepare('DELETE FROM patients').run();
      db.prepare('DELETE FROM billing_sessions').run();
      db.prepare('DELETE FROM invoices').run();
      db.prepare('DELETE FROM quotes').run();
      db.prepare('DELETE FROM practitioner').run();
      db.prepare('DELETE FROM reminder_delivery_log').run();
      db.prepare('DELETE FROM reminder_rules').run();
      db.prepare('DELETE FROM meta').run();

      const insPatient = db.prepare(
        `INSERT INTO patients (id, first_name, last_name, date_of_birth, address, city, postal_code, phone, email, social_security_number, doctolib_id, notes, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      );
      for (const p of data.patients ?? []) {
        const r = this.patientToRow(p);
        insPatient.run(
          p.id,
          r.first_name,
          r.last_name,
          r.date_of_birth,
          r.address,
          r.city,
          r.postal_code,
          r.phone,
          r.email,
          r.social_security_number,
          r.doctolib_id,
          r.notes,
          r.created_at,
          r.updated_at
        );
      }

      const insSession = db.prepare(
        `INSERT INTO billing_sessions (id, patient_id, date, duration, price, quantity, notes, payment_status, payment_method, paid_at, cancelled, no_show, doctolib_appointment_id, import_keep, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      );
      for (const s of data.billingSessions ?? []) {
        const r = this.sessionToRow(s);
        insSession.run(
          s.id,
          r.patient_id,
          r.date,
          r.duration,
          r.price,
          r.quantity,
          r.notes,
          r.payment_status,
          r.payment_method,
          r.paid_at,
          r.cancelled,
          r.no_show,
          r.doctolib_appointment_id,
          r.import_keep,
          r.created_at
        );
      }

      if (data.practitioner) {
        const pr = data.practitioner;
        db.prepare(
          `INSERT INTO practitioner (id, name, title, address, city, postal_code, phone, email, siret, adeli, signature_path, updated_at) VALUES (1, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
        ).run(
          this.encryptNullableString(pr.name),
          this.encryptNullableString(pr.title),
          this.encryptNullableString(pr.address),
          this.encryptNullableString(pr.city),
          this.encryptNullableString(pr.postalCode),
          this.encryptNullableString(pr.phone),
          this.encryptNullableString(pr.email),
          this.encryptNullableString(pr.siret),
          this.encryptNullableString(pr.adeli),
          pr.signaturePath ?? null,
          pr.updatedAt ?? null
        );
      }

      const insInvoice = db.prepare(
        `INSERT INTO invoices (id, patient_id, patient_name, manual_recipient, recipient_top_info_segments, recipient_display_fields, sessions, total_amount, total_duration, period_start, period_end, created_at, saved_path, payment_status, payment_method, paid_at, invoice_identifier) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      );
      for (const i of data.invoices ?? []) {
        insInvoice.run(
          i.id,
          i.patientId ?? null,
          this.encryptNullableString(i.patientName),
          i.manualRecipient ? JSON.stringify(this.encryptManualRecipient(i.manualRecipient)) : null,
          i.recipientTopInfoSegments
            ? JSON.stringify(this.encryptRecipientTopInfoSegments(i.recipientTopInfoSegments))
            : null,
          i.recipientDisplayFields ? JSON.stringify(i.recipientDisplayFields) : null,
          JSON.stringify(this.encryptEmbeddedSessions(i.sessions)),
          i.totalAmount,
          i.totalDuration,
          i.periodStart ?? null,
          i.periodEnd ?? null,
          i.createdAt,
          i.savedPath ?? null,
          i.paymentStatus ?? null,
          i.paymentMethod ?? null,
          i.paidAt ?? null,
          i.invoiceIdentifier ?? null
        );
      }

      const insQuote = db.prepare(
        `INSERT INTO quotes (id, patient_id, patient_name, manual_recipient, recipient_display_fields, sessions, total_amount, total_duration, created_at, saved_path, quote_validity_days, payment_conditions, quote_identifier) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      );
      for (const q of data.quotes ?? []) {
        insQuote.run(
          q.id,
          q.patientId ?? null,
          this.encryptNullableString(q.patientName),
          q.manualRecipient ? JSON.stringify(this.encryptManualRecipient(q.manualRecipient)) : null,
          q.recipientDisplayFields ? JSON.stringify(q.recipientDisplayFields) : null,
          JSON.stringify(this.encryptEmbeddedSessions(q.sessions)),
          q.totalAmount,
          q.totalDuration,
          q.createdAt,
          q.savedPath ?? null,
          q.quoteValidityDays ?? null,
          q.paymentConditions ?? null,
          q.quoteIdentifier ?? null
        );
      }

      const insReminderRule = db.prepare(
        `INSERT INTO reminder_rules (id, is_enabled, minutes_before_appointment, channel, template_kind, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?)`
      );
      for (const rule of data.reminderRules ?? []) {
        insReminderRule.run(
          rule.id,
          rule.isEnabled ? 1 : 0,
          rule.minutesBeforeAppointment,
          rule.channel,
          rule.templateKind,
          rule.createdAt ?? new Date().toISOString(),
          rule.updatedAt ?? new Date().toISOString()
        );
      }

      const insReminderLog = db.prepare(
        `INSERT INTO reminder_delivery_log (appointment_id, reminder_rule_id, channel, recipient, scheduled_for, sent_at, status, error_message, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
      );
      for (const entry of data.reminderDeliveryLog ?? []) {
        insReminderLog.run(
          entry.appointmentId,
          entry.reminderRuleId,
          entry.channel,
          this.encryptNullableString(entry.recipient) ?? '',
          entry.scheduledFor,
          entry.sentAt,
          entry.status,
          entry.errorMessage ?? null,
          entry.createdAt ?? new Date().toISOString()
        );
      }

      this.setMeta('invoiceCountersByYear', JSON.stringify(data.invoiceCountersByYear ?? {}));
      this.setMeta('quoteCountersByYear', JSON.stringify(data.quoteCountersByYear ?? {}));
      if (currentSecurityEncrypted) {
        this.setMeta('security:encrypted', currentSecurityEncrypted);
      }
      if (currentSecurityMasterKey) {
        this.setMeta('security:masterKey', currentSecurityMasterKey);
      }

      // Update sqlite_sequence so next AUTOINCREMENT ids don't conflict after import
      const maxPatientId = db.prepare('SELECT COALESCE(MAX(id), 0) as m FROM patients').get() as {
        m: number;
      };
      const maxSessionId = db
        .prepare('SELECT COALESCE(MAX(id), 0) as m FROM billing_sessions')
        .get() as { m: number };
      const maxInvoiceId = db.prepare('SELECT COALESCE(MAX(id), 0) as m FROM invoices').get() as {
        m: number;
      };
      const maxQuoteId = db.prepare('SELECT COALESCE(MAX(id), 0) as m FROM quotes').get() as {
        m: number;
      };
      db.prepare("INSERT OR REPLACE INTO sqlite_sequence (name, seq) VALUES ('patients', ?)").run(
        maxPatientId.m
      );
      db.prepare(
        "INSERT OR REPLACE INTO sqlite_sequence (name, seq) VALUES ('billing_sessions', ?)"
      ).run(maxSessionId.m);
      db.prepare("INSERT OR REPLACE INTO sqlite_sequence (name, seq) VALUES ('invoices', ?)").run(
        maxInvoiceId.m
      );
      db.prepare("INSERT OR REPLACE INTO sqlite_sequence (name, seq) VALUES ('quotes', ?)").run(
        maxQuoteId.m
      );

      db.exec('COMMIT');
      this.invalidateCaches();
    } catch (e) {
      db.exec('ROLLBACK');
      throw e;
    }
  }

  async close(): Promise<void> {
    if (this.db) {
      restrictSqliteDbFilePermissions(this.dbPath);
      this.db.close();
      this.db = null;
    }
  }

  async migrateSensitiveDataToEncrypted(): Promise<void> {
    const db = this.getDb();
    db.exec('BEGIN');
    try {
      const patientRows = db.prepare('SELECT * FROM patients').all() as Record<string, unknown>[];
      const patientUpdate = db.prepare(
        `UPDATE patients SET first_name=?, last_name=?, date_of_birth=?, address=?, city=?, postal_code=?, phone=?, email=?, social_security_number=?, doctolib_id=?, notes=? WHERE id=?`
      );
      for (const row of patientRows) {
        patientUpdate.run(
          encryptText(row.first_name as string),
          encryptText(row.last_name as string),
          this.encryptNullableString((row.date_of_birth as string | null) ?? undefined),
          this.encryptNullableString((row.address as string | null) ?? undefined),
          this.encryptNullableString((row.city as string | null) ?? undefined),
          this.encryptNullableString((row.postal_code as string | null) ?? undefined),
          this.encryptNullableString((row.phone as string | null) ?? undefined),
          this.encryptNullableString((row.email as string | null) ?? undefined),
          this.encryptNullableString((row.social_security_number as string | null) ?? undefined),
          encryptOptionalDeterministicText((row.doctolib_id as string | null) ?? undefined),
          this.encryptNullableString((row.notes as string | null) ?? undefined),
          row.id
        );
      }

      const billingRows = db.prepare('SELECT id, notes FROM billing_sessions').all() as {
        id: number;
        notes: string | null;
      }[];
      const billingUpdate = db.prepare('UPDATE billing_sessions SET notes=? WHERE id=?');
      for (const row of billingRows) {
        billingUpdate.run(this.encryptNullableString(row.notes ?? undefined), row.id);
      }

      const practitionerRow = db.prepare('SELECT * FROM practitioner WHERE id = 1').get() as
        | Record<string, unknown>
        | undefined;
      if (practitionerRow) {
        db.prepare(
          `UPDATE practitioner SET name=?, title=?, address=?, city=?, postal_code=?, phone=?, email=?, siret=?, adeli=? WHERE id=1`
        ).run(
          this.encryptNullableString((practitionerRow.name as string | null) ?? undefined),
          this.encryptNullableString((practitionerRow.title as string | null) ?? undefined),
          this.encryptNullableString((practitionerRow.address as string | null) ?? undefined),
          this.encryptNullableString((practitionerRow.city as string | null) ?? undefined),
          this.encryptNullableString((practitionerRow.postal_code as string | null) ?? undefined),
          this.encryptNullableString((practitionerRow.phone as string | null) ?? undefined),
          this.encryptNullableString((practitionerRow.email as string | null) ?? undefined),
          this.encryptNullableString((practitionerRow.siret as string | null) ?? undefined),
          this.encryptNullableString((practitionerRow.adeli as string | null) ?? undefined)
        );
      }

      const invoiceRows = db.prepare('SELECT * FROM invoices').all() as Record<string, unknown>[];
      const invoiceUpdate = db.prepare(
        'UPDATE invoices SET patient_name=?, manual_recipient=?, recipient_top_info_segments=?, sessions=? WHERE id=?'
      );
      for (const row of invoiceRows) {
        const manualRecipient = row.manual_recipient
          ? this.encryptManualRecipient(
              JSON.parse(row.manual_recipient as string) as ManualRecipientInfo
            )
          : undefined;
        const recipientSegments = row.recipient_top_info_segments
          ? this.encryptRecipientTopInfoSegments(
              JSON.parse(row.recipient_top_info_segments as string) as RecipientTopInfoSegment[][]
            )
          : undefined;
        const sessions = this.encryptEmbeddedSessions(
          JSON.parse(row.sessions as string) as BillingSession[]
        );
        invoiceUpdate.run(
          this.encryptNullableString((row.patient_name as string | null) ?? undefined),
          manualRecipient ? JSON.stringify(manualRecipient) : null,
          recipientSegments ? JSON.stringify(recipientSegments) : null,
          JSON.stringify(sessions),
          row.id
        );
      }

      const quoteRows = db.prepare('SELECT * FROM quotes').all() as Record<string, unknown>[];
      const quoteUpdate = db.prepare(
        'UPDATE quotes SET patient_name=?, manual_recipient=?, sessions=? WHERE id=?'
      );
      for (const row of quoteRows) {
        const manualRecipient = row.manual_recipient
          ? this.encryptManualRecipient(
              JSON.parse(row.manual_recipient as string) as ManualRecipientInfo
            )
          : undefined;
        const sessions = this.encryptEmbeddedSessions(
          JSON.parse(row.sessions as string) as BillingSession[]
        );
        quoteUpdate.run(
          this.encryptNullableString((row.patient_name as string | null) ?? undefined),
          manualRecipient ? JSON.stringify(manualRecipient) : null,
          JSON.stringify(sessions),
          row.id
        );
      }

      db.exec('COMMIT');
      this.invalidateCaches();
    } catch (error) {
      db.exec('ROLLBACK');
      throw error;
    }

    // Apply SQLCipher full-database encryption if not already encrypted
    if (!this.isSqlCipherActive) {
      const sqlCipherKey = deriveSqlCipherKey();
      if (sqlCipherKey) {
        try {
          // PRAGMA rekey encrypts an unencrypted database in-place
          db.pragma(`rekey=${sqlCipherKey}`);
          this.isSqlCipherActive = true;
        } catch (rekeyError) {
          console.error('Failed to apply SQLCipher encryption:', rekeyError);
          // Non-fatal: field-level encryption is still active
        }
      }
    }
  }
}

export const dbManager = new DatabaseManager();
