/**
 * IPC handlers for GDPR compliance operations
 */

import fs from 'node:fs';
import path from 'node:path';

import { ipcMain, dialog, app } from 'electron';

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
import { logger } from '../../utils/logger';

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
  ipcMain.handle(IPC_CHANNELS.GDPR_GET_AUDIT_LOG, async (_event, filters?: AuditLogFilters) => {
    try {
      return auditService.getLog(filters);
    } catch (error) {
      logger.error('Failed to get audit log', error);
      return [];
    }
  });

  ipcMain.handle(
    IPC_CHANNELS.GDPR_GET_AUDIT_LOG_COUNT,
    async (_event, filters?: AuditLogFilters) => {
      try {
        return auditService.getLogCount(filters);
      } catch (error) {
        logger.error('Failed to get audit log count', error);
        return 0;
      }
    }
  );

  // --- Patient data export (Right to portability, Art. 20) ---
  ipcMain.handle(IPC_CHANNELS.GDPR_EXPORT_PATIENT_DATA, async (_event, patientId: number) => {
    try {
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
  });

  // --- Patient data erasure (Right to erasure, Art. 17) ---
  ipcMain.handle(IPC_CHANNELS.GDPR_DELETE_PATIENT_DATA, async (_event, patientId: number) => {
    try {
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
  });

  // --- Retention settings ---
  ipcMain.handle(IPC_CHANNELS.GDPR_GET_RETENTION_SETTINGS, async () => {
    try {
      return getRetentionSettings();
    } catch (error) {
      logger.error('Failed to get retention settings', error);
      return { ...DEFAULT_RETENTION_SETTINGS };
    }
  });

  ipcMain.handle(
    IPC_CHANNELS.GDPR_UPDATE_RETENTION_SETTINGS,
    async (_event, settings: RetentionSettings) => {
      try {
        dbManager.setMetaValue(RETENTION_SETTINGS_KEY, JSON.stringify(settings));
        auditService.log('update', 'system', undefined, 'Retention settings updated');
        return { success: true };
      } catch (error) {
        logger.error('Failed to update retention settings', error);
        return { success: false, error: 'Failed to save settings' };
      }
    }
  );

  ipcMain.handle(IPC_CHANNELS.GDPR_GET_RETENTION_PREVIEW, async (): Promise<RetentionPreview> => {
    try {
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
  });

  ipcMain.handle(IPC_CHANNELS.GDPR_APPLY_RETENTION, async () => {
    try {
      const settings = getRetentionSettings();
      if (!settings.enabled) {
        return { success: false, error: 'Retention is not enabled' };
      }

      // Purge expired audit logs
      const purgedLogs = dbManager.purgeExpiredAuditLogs(settings.auditLogRetentionMonths);

      // Update last cleanup date
      settings.lastCleanupDate = new Date().toISOString();
      dbManager.setMetaValue(RETENTION_SETTINGS_KEY, JSON.stringify(settings));

      auditService.log(
        'delete',
        'system',
        undefined,
        `Retention cleanup: ${purgedLogs} audit log entries purged`
      );
      return { success: true, purgedLogs };
    } catch (error) {
      logger.error('Failed to apply retention', error);
      return { success: false, error: 'Retention cleanup failed' };
    }
  });

  // --- DPIA ---
  ipcMain.handle(IPC_CHANNELS.GDPR_GET_DPIA, async () => {
    try {
      const raw = dbManager.getMetaValue(DPIA_KEY);
      return raw ? (JSON.parse(raw) as DpiaData) : null;
    } catch (error) {
      logger.error('Failed to get DPIA', error);
      return null;
    }
  });

  ipcMain.handle(IPC_CHANNELS.GDPR_SAVE_DPIA, async (_event, data: DpiaData) => {
    try {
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
  ipcMain.handle(IPC_CHANNELS.GDPR_GET_ROPA, async () => {
    try {
      const raw = dbManager.getMetaValue(ROPA_KEY);
      return raw ? (JSON.parse(raw) as RopaData) : null;
    } catch (error) {
      logger.error('Failed to get ROPA', error);
      return null;
    }
  });

  ipcMain.handle(IPC_CHANNELS.GDPR_SAVE_ROPA, async (_event, data: RopaData) => {
    try {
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
