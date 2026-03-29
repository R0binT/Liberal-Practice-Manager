/**
 * IPC handlers for patient operations
 */

import { ipcMain } from 'electron';

import type { CreatePatientInput, UpdatePatientInput } from '../../../shared/types';
import { patientRepositoryAdapter } from '../../adapters/patient-repository-adapter';
import { IPC_CHANNELS } from '../../config/constants';
import { auditService } from '../../services/audit/audit';
import { dbManager } from '../../services/data';
import { ensureUnlocked } from '../../services/security';
import { executeGetAllPatientsUseCase } from '../../use-cases/patients/get-all-patients';
import { logger } from '../../utils/logger';

export function registerPatientHandlers(): void {
  ipcMain.handle(IPC_CHANNELS.PATIENTS_GET_ALL, async () => {
    try {
      ensureUnlocked();
      logger.debug('Getting all patients');
      auditService.log('read', 'patient', undefined, 'Retrieved all patients');
      return executeGetAllPatientsUseCase({ patientRepository: patientRepositoryAdapter });
    } catch (error) {
      logger.error('Failed to get all patients', error);
      throw error;
    }
  });

  ipcMain.handle(IPC_CHANNELS.PATIENTS_GET_BY_ID, async (_event, id: number) => {
    try {
      ensureUnlocked();
      logger.debug('Getting patient by ID', { id });
      auditService.log('read', 'patient', id, 'Retrieved patient');
      return dbManager.getPatientById(id);
    } catch (error) {
      logger.error('Failed to get patient by ID', error, { id });
      throw error;
    }
  });

  ipcMain.handle(IPC_CHANNELS.PATIENTS_CREATE, async (_event, patient: CreatePatientInput) => {
    try {
      ensureUnlocked();
      logger.info('Creating patient');
      const created = dbManager.createPatient(patient);
      auditService.log('create', 'patient', created.id);
      return created;
    } catch (error) {
      logger.error('Failed to create patient', error);
      throw error;
    }
  });

  ipcMain.handle(
    IPC_CHANNELS.PATIENTS_UPDATE,
    async (_event, id: number, patient: UpdatePatientInput) => {
      try {
        ensureUnlocked();
        logger.info('Updating patient', { id });
        const updated = dbManager.updatePatient(id, patient);
        auditService.log('update', 'patient', id);
        return updated;
      } catch (error) {
        logger.error('Failed to update patient', error, { id });
        throw error;
      }
    }
  );

  ipcMain.handle(IPC_CHANNELS.PATIENTS_DELETE, async (_event, id: number) => {
    try {
      ensureUnlocked();
      logger.info('Deleting patient (GDPR-compliant)', { id });
      // GDPR-compliant deletion: anonymize patient data in invoices/quotes before deleting
      dbManager.anonymizePatientInInvoices(id);
      dbManager.anonymizePatientInQuotes(id);
      const result = dbManager.deletePatient(id);
      auditService.log(
        'delete',
        'patient',
        id,
        'GDPR-compliant deletion with invoice/quote anonymization'
      );
      return result;
    } catch (error) {
      logger.error('Failed to delete patient', error, { id });
      throw error;
    }
  });
}
