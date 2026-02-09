/**
 * IPC handlers for patient operations
 */

import { ipcMain } from 'electron';

import type { CreatePatientInput, UpdatePatientInput } from '../../../shared/types';
import { IPC_CHANNELS } from '../../config/constants';
import { dbManager } from '../../services/data';
import { createErrorResponse } from '../../utils/errors';
import { logger } from '../../utils/logger';

export function registerPatientHandlers(): void {
  ipcMain.handle(IPC_CHANNELS.PATIENTS_GET_ALL, async () => {
    try {
      logger.debug('Getting all patients');
      return dbManager.getAllPatients();
    } catch (error) {
      logger.error('Failed to get all patients', error);
      throw error;
    }
  });

  ipcMain.handle(IPC_CHANNELS.PATIENTS_GET_BY_ID, async (_event, id: number) => {
    try {
      logger.debug('Getting patient by ID', { id });
      return dbManager.getPatientById(id);
    } catch (error) {
      logger.error('Failed to get patient by ID', error, { id });
      throw error;
    }
  });

  ipcMain.handle(IPC_CHANNELS.PATIENTS_CREATE, async (_event, patient: CreatePatientInput) => {
    try {
      logger.info('Creating patient', { firstName: patient.firstName, lastName: patient.lastName });
      return dbManager.createPatient(patient);
    } catch (error) {
      logger.error('Failed to create patient', error);
      throw error;
    }
  });

  ipcMain.handle(
    IPC_CHANNELS.PATIENTS_UPDATE,
    async (_event, id: number, patient: UpdatePatientInput) => {
      try {
        logger.info('Updating patient', { id });
        return dbManager.updatePatient(id, patient);
      } catch (error) {
        logger.error('Failed to update patient', error, { id });
        throw error;
      }
    }
  );

  ipcMain.handle(IPC_CHANNELS.PATIENTS_DELETE, async (_event, id: number) => {
    try {
      logger.info('Deleting patient', { id });
      return dbManager.deletePatient(id);
    } catch (error) {
      logger.error('Failed to delete patient', error, { id });
      throw error;
    }
  });
}
