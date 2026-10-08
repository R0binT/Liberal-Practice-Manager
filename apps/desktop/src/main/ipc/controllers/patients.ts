/**
 * IPC handlers for patient operations
 */

import type {
  CreatePatientInput,
  PatientListQuery,
  PatientListSortBy,
  UpdatePatientInput,
} from '../../../shared/types';
import { ensureUnlocked } from '../../adapters/security';
import { patientUseCases } from '../../composition/patient-use-cases-instance';
import { IPC_CHANNELS } from '../../config/constants';
import { persistence } from '../../persistence';
import { rethrowIpcError } from '../../utils/errors';
import { logger } from '../../utils/logger';
import { handleFromTrustedRenderer } from '../guards/trustedRenderer';

export function registerPatientHandlers(): void {
  handleFromTrustedRenderer(IPC_CHANNELS.PATIENTS_LIST_PAGE, async (_event, raw: unknown) => {
    try {
      ensureUnlocked();
      await persistence.ensureInitialized();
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
      return patientUseCases.listPatientsPage(query);
    } catch (error) {
      logger.error('Failed to list patients page', error);
      rethrowIpcError(error);
    }
  });

  handleFromTrustedRenderer(IPC_CHANNELS.PATIENTS_GET_BY_ID, async (_event, id: number) => {
    try {
      ensureUnlocked();
      await persistence.ensureInitialized();
      logger.debug('Getting patient by ID', { id });
      return patientUseCases.getPatientById(id);
    } catch (error) {
      logger.error('Failed to get patient by ID', error, { id });
      rethrowIpcError(error);
    }
  });

  handleFromTrustedRenderer(
    IPC_CHANNELS.PATIENTS_CREATE,
    async (_event, patient: CreatePatientInput) => {
      try {
        ensureUnlocked();
        await persistence.ensureInitialized();
        logger.info('Creating patient');
        return patientUseCases.createPatient(patient);
      } catch (error) {
        logger.error('Failed to create patient', error);
        rethrowIpcError(error);
      }
    }
  );

  handleFromTrustedRenderer(
    IPC_CHANNELS.PATIENTS_UPDATE,
    async (_event, id: number, patient: UpdatePatientInput) => {
      try {
        ensureUnlocked();
        await persistence.ensureInitialized();
        logger.info('Updating patient', { id });
        return patientUseCases.updatePatient(id, patient);
      } catch (error) {
        logger.error('Failed to update patient', error, { id });
        rethrowIpcError(error);
      }
    }
  );

  handleFromTrustedRenderer(IPC_CHANNELS.PATIENTS_DELETE, async (_event, id: number) => {
    try {
      ensureUnlocked();
      await persistence.ensureInitialized();
      logger.info('Deleting patient (GDPR-compliant)', { id });
      return patientUseCases.deletePatientGdprCompliant(id);
    } catch (error) {
      logger.error('Failed to delete patient', error, { id });
      rethrowIpcError(error);
    }
  });
}
