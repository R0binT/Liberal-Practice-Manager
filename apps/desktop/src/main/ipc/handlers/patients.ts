/**
 * IPC handlers for patient operations
 */

import { ipcMain } from 'electron';

import type {
  CreatePatientInput,
  PatientListQuery,
  PatientListSortBy,
  UpdatePatientInput,
} from '../../../shared/types';
import { IPC_CHANNELS } from '../../config/constants';
import { auditService } from '../../services/audit/audit';
import { dbManager } from '../../services/data';
import { ensureUnlocked } from '../../services/security';
import { logger } from '../../utils/logger';

export function registerPatientHandlers(): void {
  ipcMain.handle(IPC_CHANNELS.PATIENTS_LIST_PAGE, async (_event, raw: unknown) => {
    try {
      ensureUnlocked();
      await dbManager.ensureInitialized();
      const q = raw as Partial<PatientListQuery>;
      const allowedSort: readonly PatientListSortBy[] = [
        'lastname-desc',
        'lastname-asc',
        'firstname-desc',
        'firstname-asc',
        'date-desc',
        'date-asc',
      ];
      const sortBy: PatientListSortBy = allowedSort.includes(q.sortBy as PatientListSortBy)
        ? (q.sortBy as PatientListSortBy)
        : 'lastname-desc';
      const query: PatientListQuery = {
        searchQuery: typeof q.searchQuery === 'string' ? q.searchQuery : '',
        sortBy,
        page: typeof q.page === 'number' && Number.isFinite(q.page) ? q.page : 0,
        pageSize: typeof q.pageSize === 'number' && Number.isFinite(q.pageSize) ? q.pageSize : 50,
      };
      logger.debug('Listing patients page', { page: query.page, pageSize: query.pageSize, sortBy });
      auditService.log('read', 'patient', undefined, 'Retrieved patient page');
      return dbManager.listPatientsPage(query);
    } catch (error) {
      logger.error('Failed to list patients page', error);
      throw error;
    }
  });

  ipcMain.handle(IPC_CHANNELS.PATIENTS_GET_BY_ID, async (_event, id: number) => {
    try {
      ensureUnlocked();
      await dbManager.ensureInitialized();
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
      await dbManager.ensureInitialized();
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
        await dbManager.ensureInitialized();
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
      await dbManager.ensureInitialized();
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
