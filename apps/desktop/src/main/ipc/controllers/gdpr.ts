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
  RetentionPreview,
  RopaData,
} from '../../../shared/types/gdpr';
import { DEFAULT_RETENTION_SETTINGS } from '../../../shared/types/gdpr';
import { ensureUnlocked } from '../../adapters/security';
import { gdprUseCases } from '../../composition/gdpr-use-cases-instance';
import { IPC_CHANNELS } from '../../config/constants';
import { persistence } from '../../persistence';
import { logger } from '../../utils/logger';
import { handleFromTrustedRenderer } from '../guards/trustedRenderer';

export function registerGdprHandlers(): void {
  // --- Audit log ---
  handleFromTrustedRenderer(
    IPC_CHANNELS.GDPR_GET_AUDIT_LOG,
    async (_event, filters?: AuditLogFilters) => {
      try {
        ensureUnlocked();
        await persistence.ensureInitialized();
        return gdprUseCases.getAuditLog(filters);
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
        await persistence.ensureInitialized();
        return gdprUseCases.getAuditLogCount(filters);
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
        await persistence.ensureInitialized();
        logger.info('Exporting patient data for GDPR portability', { patientId });

        const exportData = gdprUseCases.buildPatientDataExportPayload(patientId);
        if (!exportData) {
          return { success: false, error: 'Patient not found' };
        }

        const result = await dialog.showSaveDialog({
          title: 'Export patient data (GDPR)',
          defaultPath: path.join(
            app.getPath('documents'),
            `patient-data-${exportData.patient.lastName}-${exportData.patient.firstName}-${new Date().toISOString().split('T')[0]}.json`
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
        gdprUseCases.logPortabilityExport(patientId);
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
        await persistence.ensureInitialized();
        logger.info('GDPR erasure requested', { patientId });
        const outcome = gdprUseCases.erasePatientData(patientId);
        if (!outcome.success) {
          return { success: false, error: outcome.error };
        }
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
      await persistence.ensureInitialized();
      return gdprUseCases.loadRetentionSettings();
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
        await persistence.ensureInitialized();
        gdprUseCases.saveRetentionSettings(settings);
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
        await persistence.ensureInitialized();
        const settings = gdprUseCases.loadRetentionSettings();
        return gdprUseCases.getRetentionPreview(settings);
      } catch (error) {
        logger.error('Failed to get retention preview', error);
        return { expiredPatientIds: [], expiredAuditLogCount: 0 };
      }
    }
  );

  handleFromTrustedRenderer(IPC_CHANNELS.GDPR_APPLY_RETENTION, async () => {
    try {
      ensureUnlocked();
      await persistence.ensureInitialized();
      const settings = gdprUseCases.loadRetentionSettings();
      return gdprUseCases.applyRetentionCleanup(settings);
    } catch (error) {
      logger.error('Failed to apply retention', error);
      return { success: false, error: 'Retention cleanup failed' };
    }
  });

  // --- DPIA ---
  handleFromTrustedRenderer(IPC_CHANNELS.GDPR_GET_DPIA, async () => {
    try {
      ensureUnlocked();
      await persistence.ensureInitialized();
      return gdprUseCases.getDpia();
    } catch (error) {
      logger.error('Failed to get DPIA', error);
      return null;
    }
  });

  handleFromTrustedRenderer(IPC_CHANNELS.GDPR_SAVE_DPIA, async (_event, data: DpiaData) => {
    try {
      ensureUnlocked();
      await persistence.ensureInitialized();
      gdprUseCases.saveDpia(data);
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
      await persistence.ensureInitialized();
      return gdprUseCases.getRopa();
    } catch (error) {
      logger.error('Failed to get ROPA', error);
      return null;
    }
  });

  handleFromTrustedRenderer(IPC_CHANNELS.GDPR_SAVE_ROPA, async (_event, data: RopaData) => {
    try {
      ensureUnlocked();
      await persistence.ensureInitialized();
      gdprUseCases.saveRopa(data);
      return { success: true };
    } catch (error) {
      logger.error('Failed to save ROPA', error);
      return { success: false, error: 'Failed to save ROPA' };
    }
  });
}
