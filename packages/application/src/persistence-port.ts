import type {
  AuditLogEntry,
  AuditLogFilters,
  BillingSession,
  BillingSessionListPageResult,
  BillingSessionListQuery,
  CreatePatientInput,
  EmailTemplates,
  Invoice,
  InvoiceListPageResult,
  InvoiceListQuery,
  MonthlyRevenueListPageResult,
  MonthlyRevenueListQuery,
  Patient,
  PatientListPageResult,
  PatientListQuery,
  Practitioner,
  Quote,
  QuoteListPageResult,
  QuoteListQuery,
  RemoteSyncChange,
  SyncChangeRecord,
  SyncEntityType,
  SyncOperation,
  UpdatePatientInput,
  CreateReminderRuleInput,
  DueReminderTask,
  RecordReminderDeliveryInput,
  ReminderDeliveryLogEntry,
  ReminderRule,
  UpdateReminderRuleInput,
} from '@practice-manager/shared';

import type { AppDataSnapshot } from './types/app-data-snapshot';
import type { AuditLogInsert } from './types/audit-insert';
import type { StoredEmailOAuth2Config } from './types/email-stored-config';

export type { AppDataSnapshot } from './types/app-data-snapshot';
export type { AuditLogInsert } from './types/audit-insert';
export type { StoredEmailOAuth2Config } from './types/email-stored-config';
export type { InvoiceListPageResult, InvoiceListQuery } from '@practice-manager/shared';

/**
 * Outbound port for all application persistence.
 * Desktop ships a SQLite adapter; mobile or a server can provide another implementation.
 */
export interface PersistencePort {
  ensureInitialized(): Promise<void>;
  close(): Promise<void>;
  migrateSensitiveDataToEncrypted(): Promise<void>;

  exportData(): AppDataSnapshot;
  importData(data: AppDataSnapshot): void;

  getMetaValue(key: string): string | undefined;
  setMetaValue(key: string, value: string): void;
  hasMeaningfulUserDataBeforeSecurityInit(): boolean;
  runRawUpdate(sql: string, params: unknown[]): number;
  /** Runs `callback` inside a single SQL transaction (rolled back if it throws). */
  runInTransaction<T>(callback: () => T): T;

  insertAuditLog(entry: AuditLogInsert): void;
  getAuditLog(filters?: AuditLogFilters): AuditLogEntry[];
  getAuditLogCount(filters?: AuditLogFilters): number;
  purgeExpiredAuditLogs(months: number): number;

  getEmailOAuth2Config(): StoredEmailOAuth2Config;
  saveEmailOAuth2Config(
    provider: string,
    authType: 'oauth2' | 'appPassword',
    email: string,
    secret: string
  ): void;
  clearEmailOAuth2Config(): void;

  getEmailTemplates(): EmailTemplates;
  saveEmailTemplates(templates: EmailTemplates): void;

  getCalendarSyncConfig(): { enabled: boolean; defaultCalendarId?: string };
  saveCalendarSyncConfig(config: { enabled: boolean; defaultCalendarId?: string }): void;
  getCalendarEventMapping(
    appointmentId: number,
    provider: string
  ): { remoteEventId: string; syncedAt: string } | undefined;
  saveCalendarEventMapping(appointmentId: number, provider: string, remoteEventId: string): void;
  deleteCalendarEventMapping(appointmentId: number, provider: string): void;
  deleteAllCalendarEventMappingsForAppointment(appointmentId: number): void;

  createSyncChange(change: {
    entityType: SyncEntityType;
    entityId: string;
    operation: SyncOperation;
    payload?: Record<string, unknown>;
    baseUpdatedAt?: string;
  }): void;
  applyRemoteSyncChanges(changes: RemoteSyncChange[]): number;
  listPendingSyncChanges(limit?: number): SyncChangeRecord[];
  getPendingSyncChangesCount(): number;
  markSyncChangesSynced(changeIds: number[]): void;
  markSyncChangesFailed(changeIds: number[], errorMessage: string): void;

  listPatientsPage(params: PatientListQuery): PatientListPageResult;
  getPatientById(id: number): Patient | undefined;
  findPatientByDoctolibId(doctolibId: string): Patient | undefined;
  getAllPatients(): Patient[];
  createPatient(patient: CreatePatientInput): Patient;
  updatePatient(id: number, patient: UpdatePatientInput): Patient;
  deletePatient(id: number): boolean;
  anonymizePatientInInvoices(patientId: number): void;
  anonymizePatientInQuotes(patientId: number): void;
  anonymizePatientInInvoiceSessions(patientId: number): void;
  anonymizePatientInQuoteSessions(patientId: number): void;

  getInvoiceSavedPathsByPatient(patientId: number): string[];
  getQuoteSavedPathsByPatient(patientId: number): string[];
  getExpiredPatientIds(retentionMonths: number): number[];
  getExpiredInvoiceRecords(retentionMonths: number): { id: number; savedPath?: string }[];
  getExpiredQuoteRecords(retentionMonths: number): { id: number; savedPath?: string }[];
  deleteInvoicesByIds(invoiceIds: number[]): number;
  deleteQuotesByIds(quoteIds: number[]): number;

  createBillingSession(session: Omit<BillingSession, 'id' | 'createdAt'>): BillingSession;
  getBillingSessionsByPatient(patientId: number): BillingSession[];
  findBillingSessionByPatientAndDate(patientId: number, date: string): BillingSession | undefined;
  /**
   * Remembers that the user kept these sessions when they were absent from a Doctolib import.
   * Returns how many rows changed.
   */
  markBillingSessionsKeptFromImport(ids: readonly number[]): number;
  getBillingSessionById(id: number): (BillingSession & { patient: Patient }) | undefined;
  getAllBillingSessions(): (BillingSession & { patient: Patient })[];
  listBillingSessionsPage(params: BillingSessionListQuery): BillingSessionListPageResult;
  listMonthlyRevenuePage(params: MonthlyRevenueListQuery): MonthlyRevenueListPageResult;
  updateBillingSession(
    id: number,
    session: Partial<Omit<BillingSession, 'id' | 'createdAt'>>
  ): BillingSession;
  deleteBillingSession(id: number): boolean;

  listReminderRules(): ReminderRule[];
  createReminderRule(input: CreateReminderRuleInput): ReminderRule;
  updateReminderRule(id: number, input: UpdateReminderRuleInput): ReminderRule;
  deleteReminderRule(id: number): boolean;
  listDueReminderTasks(atIso: string): DueReminderTask[];
  hasReminderDeliveryLogEntry(
    appointmentId: number,
    reminderRuleId: number,
    scheduledFor: string
  ): boolean;
  recordReminderDeliveryLogEntry(input: RecordReminderDeliveryInput): ReminderDeliveryLogEntry;

  getPractitioner(): Practitioner | undefined;
  updatePractitioner(practitioner: Partial<Omit<Practitioner, 'id' | 'updatedAt'>>): Practitioner;

  listInvoicesPage(params: InvoiceListQuery): InvoiceListPageResult;
  getNextInvoiceIdentifier(): string;
  getInvoiceById(id: number): Invoice | undefined;
  createInvoice(invoice: Omit<Invoice, 'id' | 'createdAt' | 'invoiceIdentifier'>): Invoice;
  updateInvoice(id: number, invoice: Partial<Invoice>): Invoice;
  deleteInvoice(id: number): boolean;

  listQuotesPage(params: QuoteListQuery): QuoteListPageResult;
  getNextQuoteIdentifier(): string;
  getQuoteById(id: number): Quote | undefined;
  createQuote(quote: Omit<Quote, 'id' | 'createdAt' | 'quoteIdentifier'>): Quote;
  updateQuote(id: number, quote: Partial<Quote>): Quote;
  deleteQuote(id: number): boolean;

  getAllInvoices(): Invoice[];
  getAllQuotes(): Quote[];
}
