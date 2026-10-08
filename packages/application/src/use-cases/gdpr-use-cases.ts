import type {
  AuditLogFilters,
  DpiaData,
  PatientDataExport,
  RetentionPreview,
  RetentionSettings,
  RopaData,
} from '@practice-manager/shared';
import { DEFAULT_RETENTION_SETTINGS } from '@practice-manager/shared';

import {
  collectAllBillingSessionsWithPatient,
  collectAllInvoices,
  collectAllQuotes,
} from '../lib/collect-paged-results';
import type { PersistencePort } from '../persistence-port';
import type { AuditPort } from '../ports/audit-port';
import type { AuditReadPort } from '../ports/audit-read-port';
import type { FileDeletionPort } from '../ports/file-deletion-port';

const RETENTION_SETTINGS_KEY = 'retention_settings';
const DPIA_KEY = 'dpia_data';
const ROPA_KEY = 'ropa_data';

export type GdprRetentionCleanupResult =
  | {
      readonly success: true;
      readonly purgedLogs: number;
      readonly deletedPatientsCount: number;
      readonly deletedInvoicesCount: number;
      readonly deletedQuotesCount: number;
      readonly deletedInvoicePdfsCount: number;
      readonly deletedQuotePdfsCount: number;
    }
  | { readonly success: false; readonly error: string };

export type GdprPatientErasureResult =
  | { readonly success: true }
  | { readonly success: false; readonly error: string };

export class GdprUseCases {
  public constructor(
    private readonly persistence: PersistencePort,
    private readonly audit: AuditPort,
    private readonly auditRead: AuditReadPort,
    private readonly files: FileDeletionPort
  ) {}

  public getAuditLog(filters?: AuditLogFilters) {
    return this.auditRead.getLog(filters);
  }

  public getAuditLogCount(filters?: AuditLogFilters): number {
    return this.auditRead.getLogCount(filters);
  }

  public buildPatientDataExportPayload(patientId: number): PatientDataExport | null {
    const patient = this.persistence.getPatientById(patientId);
    if (!patient) {
      return null;
    }
    const billingSessionsRaw = collectAllBillingSessionsWithPatient(
      (params) => this.persistence.listBillingSessionsPage(params),
      {
        patientId,
        patientNameQuery: '',
        dateFrom: '',
        dateTo: '',
      }
    );
    const billingSessions = billingSessionsRaw.map(
      ({ patient: _ignored, ...session }) => session
    );
    const invoices = collectAllInvoices((params) => this.persistence.listInvoicesPage(params), {
      patientId,
      patientNameQuery: '',
      createdFrom: '',
      createdTo: '',
    });
    const quotes = collectAllQuotes((params) => this.persistence.listQuotesPage(params), {
      patientId,
      patientNameQuery: '',
      createdFrom: '',
      createdTo: '',
    });
    const auditLog = this.auditRead.getLog({ entityType: 'patient', entityId: patientId });
    return {
      exportDate: new Date().toISOString(),
      patient,
      billingSessions,
      invoices,
      quotes,
      auditLog,
      consentGivenAt: patient.consentGivenAt,
    };
  }

  public logPortabilityExport(patientId: number): void {
    this.audit.log('export', 'patient', patientId, 'GDPR data portability export');
  }

  public erasePatientData(patientId: number): GdprPatientErasureResult {
    const patient = this.persistence.getPatientById(patientId);
    if (!patient) {
      return { success: false, error: 'Patient not found' };
    }
    const invoicePaths = this.persistence.getInvoiceSavedPathsByPatient(patientId);
    const quotePaths = this.persistence.getQuoteSavedPathsByPatient(patientId);
    this.persistence.anonymizePatientInInvoiceSessions(patientId);
    this.persistence.anonymizePatientInQuoteSessions(patientId);
    this.persistence.anonymizePatientInInvoices(patientId);
    this.persistence.anonymizePatientInQuotes(patientId);
    for (const filePath of [...invoicePaths, ...quotePaths]) {
      this.files.tryUnlinkIfExists(filePath);
    }
    const deleted = this.persistence.deletePatient(patientId);
    if (!deleted) {
      return { success: false, error: 'Patient could not be deleted' };
    }
    this.audit.log('erasure', 'patient', patientId, 'GDPR right to erasure exercised');
    return { success: true };
  }

  public loadRetentionSettings(): RetentionSettings {
    const raw = this.persistence.getMetaValue(RETENTION_SETTINGS_KEY);
    if (!raw) {
      return { ...DEFAULT_RETENTION_SETTINGS };
    }
    try {
      return JSON.parse(raw) as RetentionSettings;
    } catch {
      return { ...DEFAULT_RETENTION_SETTINGS };
    }
  }

  public saveRetentionSettings(settings: RetentionSettings): void {
    this.persistence.setMetaValue(RETENTION_SETTINGS_KEY, JSON.stringify(settings));
    this.audit.log('update', 'system', undefined, 'Retention settings updated');
  }

  public getRetentionPreview(settings: RetentionSettings): RetentionPreview {
    if (!settings.enabled) {
      return { expiredPatientIds: [], expiredAuditLogCount: 0 };
    }
    const expiredPatientIds = this.persistence.getExpiredPatientIds(settings.patientRetentionMonths);
    const cutoffDate = new Date();
    cutoffDate.setMonth(cutoffDate.getMonth() - settings.auditLogRetentionMonths);
    const expiredAuditLogCount = this.persistence.getAuditLogCount({
      endDate: cutoffDate.toISOString(),
    });
    return { expiredPatientIds, expiredAuditLogCount };
  }

  public applyRetentionCleanup(settings: RetentionSettings): GdprRetentionCleanupResult {
    if (!settings.enabled) {
      return { success: false, error: 'Retention is not enabled' };
    }
    const expiredPatientIds = this.persistence.getExpiredPatientIds(settings.patientRetentionMonths);
    let deletedPatientsCount = 0;
    let deletedInvoicePdfsCount = 0;
    let deletedQuotePdfsCount = 0;
    for (const patientId of expiredPatientIds) {
      const invoicePaths = this.persistence.getInvoiceSavedPathsByPatient(patientId);
      const quotePaths = this.persistence.getQuoteSavedPathsByPatient(patientId);
      this.persistence.anonymizePatientInInvoiceSessions(patientId);
      this.persistence.anonymizePatientInQuoteSessions(patientId);
      this.persistence.anonymizePatientInInvoices(patientId);
      this.persistence.anonymizePatientInQuotes(patientId);
      for (const filePath of invoicePaths) {
        if (this.files.tryUnlinkIfExists(filePath)) {
          deletedInvoicePdfsCount += 1;
        }
      }
      for (const filePath of quotePaths) {
        if (this.files.tryUnlinkIfExists(filePath)) {
          deletedQuotePdfsCount += 1;
        }
      }
      const deleted = this.persistence.deletePatient(patientId);
      if (deleted) {
        deletedPatientsCount += 1;
      }
    }
    const expiredInvoices = this.persistence.getExpiredInvoiceRecords(settings.invoiceRetentionMonths);
    const expiredQuotes = this.persistence.getExpiredQuoteRecords(settings.invoiceRetentionMonths);
    for (const invoice of expiredInvoices) {
      if (!invoice.savedPath) {
        continue;
      }
      if (this.files.tryUnlinkIfExists(invoice.savedPath)) {
        deletedInvoicePdfsCount += 1;
      }
    }
    for (const quote of expiredQuotes) {
      if (!quote.savedPath) {
        continue;
      }
      if (this.files.tryUnlinkIfExists(quote.savedPath)) {
        deletedQuotePdfsCount += 1;
      }
    }
    const deletedInvoicesCount = this.persistence.deleteInvoicesByIds(expiredInvoices.map(i => i.id));
    const deletedQuotesCount = this.persistence.deleteQuotesByIds(expiredQuotes.map(q => q.id));
    const purgedLogs = this.persistence.purgeExpiredAuditLogs(settings.auditLogRetentionMonths);
    const updatedSettings: RetentionSettings = {
      ...settings,
      lastCleanupDate: new Date().toISOString(),
    };
    this.persistence.setMetaValue(RETENTION_SETTINGS_KEY, JSON.stringify(updatedSettings));
    this.audit.log(
      'delete',
      'system',
      undefined,
      `Retention cleanup: deleted ${deletedPatientsCount} patients, ` +
        `${deletedInvoicesCount} invoices, ${deletedQuotesCount} quotes; ` +
        `purged ${purgedLogs} audit log entries; PDFs deleted: ` +
        `invoices=${deletedInvoicePdfsCount}, quotes=${deletedQuotePdfsCount}`
    );
    return {
      success: true,
      purgedLogs,
      deletedPatientsCount,
      deletedInvoicesCount,
      deletedQuotesCount,
      deletedInvoicePdfsCount,
      deletedQuotePdfsCount,
    };
  }

  public getDpia(): DpiaData | null {
    const raw = this.persistence.getMetaValue(DPIA_KEY);
    if (!raw) {
      return null;
    }
    try {
      return JSON.parse(raw) as DpiaData;
    } catch {
      throw new Error('Stored DPIA is unreadable');
    }
  }

  public saveDpia(data: DpiaData): void {
    const next: DpiaData = { ...data, lastUpdated: new Date().toISOString() };
    this.persistence.setMetaValue(DPIA_KEY, JSON.stringify(next));
    this.audit.log('update', 'system', undefined, 'DPIA updated');
  }

  public getRopa(): RopaData | null {
    const raw = this.persistence.getMetaValue(ROPA_KEY);
    if (!raw) {
      return null;
    }
    try {
      return JSON.parse(raw) as RopaData;
    } catch {
      throw new Error('Stored ROPA is unreadable');
    }
  }

  public saveRopa(data: RopaData): void {
    const next: RopaData = { ...data, lastUpdated: new Date().toISOString() };
    this.persistence.setMetaValue(ROPA_KEY, JSON.stringify(next));
    this.audit.log('update', 'system', undefined, 'ROPA updated');
  }
}
