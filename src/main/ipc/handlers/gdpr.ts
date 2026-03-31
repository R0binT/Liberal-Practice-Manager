/**
 * IPC handlers for GDPR compliance operations
 */

import fs from 'node:fs';
import path from 'node:path';

import { dialog, app } from 'electron';

import type {
  AuditLogFilters,
  RetentionSettings,
  DpiaData,
  RopaData,
  PatientDataExport,
  RetentionPreview,
} from '../../../shared/types/gdpr';
import { DEFAULT_RETENTION_SETTINGS } from '../../../shared/types/gdpr';
import { IPC_CHANNELS } from '../../config/constants';
import { auditService } from '../../services/audit/audit';
import { dbManager } from '../../services/data';
import { ensureUnlocked } from '../../services/security';
import { logger } from '../../utils/logger';
import { handleFromTrustedRenderer } from '../guards/trustedRenderer';

const RETENTION_SETTINGS_KEY = 'retention_settings';
const DPIA_KEY = 'dpia_data';
const ROPA_KEY = 'ropa_data';

function getRetentionSettings(): RetentionSettings {
  const raw = dbManager.getMetaValue(RETENTION_SETTINGS_KEY);
  if (!raw) return { ...DEFAULT_RETENTION_SETTINGS };
  try {
    return JSON.parse(raw) as RetentionSettings;
  } catch {
    return { ...DEFAULT_RETENTION_SETTINGS };
  }
}

export function registerGdprHandlers(): void {
  // --- Audit log ---
  handleFromTrustedRenderer(
    IPC_CHANNELS.GDPR_GET_AUDIT_LOG,
    async (_event, filters?: AuditLogFilters) => {
      try {
        ensureUnlocked();
        return auditService.getLog(filters);
      } catch (error) {
        logger.error('Failed to get audit log', error);
        return [];
      }
    }
  );

  handleFromTrustedRenderer(
    IPC_CHANNELS.GDPR_GET_AUDIT_LOG_COUNT,
    async (_event, filters?: AuditLogFilters) => {
      try {
        ensureUnlocked();
        return auditService.getLogCount(filters);
      } catch (error) {
        logger.error('Failed to get audit log count', error);
        return 0;
      }
    }
  );

  // --- Patient data export (Right to portability, Art. 20) ---
  handleFromTrustedRenderer(
    IPC_CHANNELS.GDPR_EXPORT_PATIENT_DATA,
    async (_event, patientId: number) => {
      try {
        ensureUnlocked();
        logger.info('Exporting patient data for GDPR portability', { patientId });

        const patient = dbManager.getPatientById(patientId);
        if (!patient) {
          return { success: false, error: 'Patient not found' };
        }

        const billingSessions = dbManager.getBillingSessionsByPatient(patientId);
        const allInvoices = dbManager.getAllInvoices();
        const invoices = allInvoices.filter(i => i.patientId === patientId);
        const allQuotes = dbManager.getAllQuotes();
        const quotes = allQuotes.filter(q => q.patientId === patientId);
        const auditLog = auditService.getLog({ entityType: 'patient', entityId: patientId });

        const exportData: PatientDataExport = {
          exportDate: new Date().toISOString(),
          patient,
          billingSessions,
          invoices,
          quotes,
          auditLog,
          consentGivenAt: patient.consentGivenAt,
        };

        const result = await dialog.showSaveDialog({
          title: 'Export patient data (GDPR)',
          defaultPath: path.join(
            app.getPath('documents'),
            `patient-data-${patient.lastName}-${patient.firstName}-${new Date().toISOString().split('T')[0]}.json`
          ),
          filters: [
            { name: 'JSON', extensions: ['json'] },
            { name: 'All files', extensions: ['*'] },
          ],
        });

        if (result.canceled || !result.filePath) {
          return { success: false, cancelled: true };
        }

        fs.writeFileSync(result.filePath, JSON.stringify(exportData, null, 2), 'utf-8');
        auditService.log('export', 'patient', patientId, 'GDPR data portability export');
        logger.info('Patient data exported successfully');
        return { success: true, path: result.filePath };
      } catch (error) {
        logger.error('Failed to export patient data', error);
        return { success: false, error: 'Export failed' };
      }
    }
  );

  // --- Patient data erasure (Right to erasure, Art. 17) ---
  handleFromTrustedRenderer(
    IPC_CHANNELS.GDPR_DELETE_PATIENT_DATA,
    async (_event, patientId: number) => {
      try {
        ensureUnlocked();
        logger.info('GDPR erasure requested', { patientId });

        const patient = dbManager.getPatientById(patientId);
        if (!patient) {
          return { success: false, error: 'Patient not found' };
        }

        // Delete PDF files associated with this patient's invoices and quotes
        const invoicePaths = dbManager.getInvoiceSavedPathsByPatient(patientId);
        const quotePaths = dbManager.getQuoteSavedPathsByPatient(patientId);
        for (const filePath of [...invoicePaths, ...quotePaths]) {
          try {
            if (fs.existsSync(filePath)) {
              fs.unlinkSync(filePath);
            }
          } catch {
            // Best-effort file deletion
          }
        }

        // Anonymize patient data in invoices and quotes (retain for legal obligations)
        dbManager.anonymizePatientInInvoiceSessions(patientId);
        dbManager.anonymizePatientInQuoteSessions(patientId);
        dbManager.anonymizePatientInInvoices(patientId);
        dbManager.anonymizePatientInQuotes(patientId);

        // Delete patient (cascades to billing_sessions)
        dbManager.deletePatient(patientId);

        // Log the erasure
        auditService.log('erasure', 'patient', patientId, 'GDPR right to erasure exercised');

        logger.info('GDPR erasure completed');
        return { success: true };
      } catch (error) {
        logger.error('Failed to perform GDPR erasure', error);
        return { success: false, error: 'Erasure failed' };
      }
    }
  );

  // --- Retention settings ---
  handleFromTrustedRenderer(IPC_CHANNELS.GDPR_GET_RETENTION_SETTINGS, async () => {
    try {
      ensureUnlocked();
      return getRetentionSettings();
    } catch (error) {
      logger.error('Failed to get retention settings', error);
      return { ...DEFAULT_RETENTION_SETTINGS };
    }
  });

  handleFromTrustedRenderer(
    IPC_CHANNELS.GDPR_UPDATE_RETENTION_SETTINGS,
    async (_event, settings: RetentionSettings) => {
      try {
        ensureUnlocked();
        dbManager.setMetaValue(RETENTION_SETTINGS_KEY, JSON.stringify(settings));
        auditService.log('update', 'system', undefined, 'Retention settings updated');
        return { success: true };
      } catch (error) {
        logger.error('Failed to update retention settings', error);
        return { success: false, error: 'Failed to save settings' };
      }
    }
  );

  handleFromTrustedRenderer(
    IPC_CHANNELS.GDPR_GET_RETENTION_PREVIEW,
    async (): Promise<RetentionPreview> => {
      try {
        ensureUnlocked();
        const settings = getRetentionSettings();
        if (!settings.enabled) {
          return { expiredPatientIds: [], expiredAuditLogCount: 0 };
        }
        const expiredPatientIds = dbManager.getExpiredPatientIds(settings.patientRetentionMonths);
        const cutoffDate = new Date();
        cutoffDate.setMonth(cutoffDate.getMonth() - settings.auditLogRetentionMonths);
        const expiredAuditLogCount = dbManager.getAuditLogCount({
          endDate: cutoffDate.toISOString(),
        });
        return { expiredPatientIds, expiredAuditLogCount };
      } catch (error) {
        logger.error('Failed to get retention preview', error);
        return { expiredPatientIds: [], expiredAuditLogCount: 0 };
      }
    }
  );

  handleFromTrustedRenderer(IPC_CHANNELS.GDPR_APPLY_RETENTION, async () => {
    try {
      ensureUnlocked();
      const settings = getRetentionSettings();
      if (!settings.enabled) {
        return { success: false, error: 'Retention is not enabled' };
      }

      // Compute expirations using configured retention periods
      const expiredPatientIds = dbManager.getExpiredPatientIds(settings.patientRetentionMonths);

      let deletedPatientsCount = 0;
      let deletedInvoicePdfsCount = 0;
      let deletedQuotePdfsCount = 0;

      // Expire patient data by:
      // 1) deleting the patient record (billing sessions cascade)
      // 2) expiring patient-identifying data inside invoices/quotes that must be kept
      //    for legal obligations (anonymize + delete saved PDFs)
      for (const patientId of expiredPatientIds) {
        // Delete PDF files associated with this patient's invoices and quotes.
        // PDFs may still contain patient personal data, so they should be removed
        // as soon as the patient record is retired by retention.
        const invoicePaths = dbManager.getInvoiceSavedPathsByPatient(patientId);
        const quotePaths = dbManager.getQuoteSavedPathsByPatient(patientId);
        for (const filePath of invoicePaths) {
          try {
            if (fs.existsSync(filePath)) {
              fs.unlinkSync(filePath);
              deletedInvoicePdfsCount += 1;
            }
          } catch {
            // Best-effort file deletion (PDF might already be removed)
          }
        }

        for (const filePath of quotePaths) {
          try {
            if (fs.existsSync(filePath)) {
              fs.unlinkSync(filePath);
              deletedQuotePdfsCount += 1;
            }
          } catch {
            // Best-effort file deletion (PDF might already be removed)
          }
        }

        // Anonymize patient data inside invoices and quotes while keeping the records.
        dbManager.anonymizePatientInInvoiceSessions(patientId);
        dbManager.anonymizePatientInQuoteSessions(patientId);
        dbManager.anonymizePatientInInvoices(patientId);
        dbManager.anonymizePatientInQuotes(patientId);

        // Delete patient (cascades to billing_sessions)
        const deleted = dbManager.deletePatient(patientId);
        if (deleted) deletedPatientsCount += 1;
      }

      // Delete expired invoices and quotes (and best-effort delete remaining PDFs)
      const expiredInvoices = dbManager.getExpiredInvoiceRecords(settings.invoiceRetentionMonths);
      const expiredQuotes = dbManager.getExpiredQuoteRecords(settings.invoiceRetentionMonths);

      for (const invoice of expiredInvoices) {
        if (!invoice.savedPath) continue;
        try {
          if (fs.existsSync(invoice.savedPath)) {
            fs.unlinkSync(invoice.savedPath);
            deletedInvoicePdfsCount += 1;
          }
        } catch {
          // Best-effort file deletion (PDF might already be removed)
        }
      }

      for (const quote of expiredQuotes) {
        if (!quote.savedPath) continue;
        try {
          if (fs.existsSync(quote.savedPath)) {
            fs.unlinkSync(quote.savedPath);
            deletedQuotePdfsCount += 1;
          }
        } catch {
          // Best-effort file deletion (PDF might already be removed)
        }
      }

      const deletedInvoicesCount = dbManager.deleteInvoicesByIds(expiredInvoices.map(i => i.id));
      const deletedQuotesCount = dbManager.deleteQuotesByIds(expiredQuotes.map(q => q.id));

      // Purge expired audit logs
      const purgedLogs = dbManager.purgeExpiredAuditLogs(settings.auditLogRetentionMonths);

      // Update last cleanup date
      const updatedSettings: RetentionSettings = {
        ...settings,
        lastCleanupDate: new Date().toISOString(),
      };
      dbManager.setMetaValue(RETENTION_SETTINGS_KEY, JSON.stringify(updatedSettings));

      auditService.log(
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
    } catch (error) {
      logger.error('Failed to apply retention', error);
      return { success: false, error: 'Retention cleanup failed' };
    }
  });

  // --- DPIA ---
  handleFromTrustedRenderer(IPC_CHANNELS.GDPR_GET_DPIA, async () => {
    try {
      ensureUnlocked();
      const raw = dbManager.getMetaValue(DPIA_KEY);
      return raw ? (JSON.parse(raw) as DpiaData) : null;
    } catch (error) {
      logger.error('Failed to get DPIA', error);
      return null;
    }
  });

  handleFromTrustedRenderer(IPC_CHANNELS.GDPR_SAVE_DPIA, async (_event, data: DpiaData) => {
    try {
      ensureUnlocked();
      data.lastUpdated = new Date().toISOString();
      dbManager.setMetaValue(DPIA_KEY, JSON.stringify(data));
      auditService.log('update', 'system', undefined, 'DPIA updated');
      return { success: true };
    } catch (error) {
      logger.error('Failed to save DPIA', error);
      return { success: false, error: 'Failed to save DPIA' };
    }
  });

  // --- ROPA ---
  handleFromTrustedRenderer(IPC_CHANNELS.GDPR_GET_ROPA, async () => {
    try {
      ensureUnlocked();
      const raw = dbManager.getMetaValue(ROPA_KEY);
      return raw ? (JSON.parse(raw) as RopaData) : null;
    } catch (error) {
      logger.error('Failed to get ROPA', error);
      return null;
    }
  });

  handleFromTrustedRenderer(IPC_CHANNELS.GDPR_SAVE_ROPA, async (_event, data: RopaData) => {
    try {
      ensureUnlocked();
      data.lastUpdated = new Date().toISOString();
      dbManager.setMetaValue(ROPA_KEY, JSON.stringify(data));
      auditService.log('update', 'system', undefined, 'ROPA updated');
      return { success: true };
    } catch (error) {
      logger.error('Failed to save ROPA', error);
      return { success: false, error: 'Failed to save ROPA' };
    }
  });
}
