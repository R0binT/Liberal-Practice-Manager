/**
 * IPC handlers for billing session operations
 */

import { ipcMain } from 'electron';

import type { CreateBillingSessionInput, UpdateBillingSessionInput } from '../../../shared/types';
import { IPC_CHANNELS } from '../../config/constants';
import { auditService } from '../../services/audit/audit';
import { calendarSyncService } from '../../services/calendar/calendar-sync';
import { dbManager } from '../../services/data';
import { ensureUnlocked } from '../../services/security';
import { logger } from '../../utils/logger';

export function registerBillingHandlers(): void {
  ipcMain.handle(
    IPC_CHANNELS.BILLING_CREATE,
    async (_event, session: CreateBillingSessionInput) => {
      try {
        ensureUnlocked();
        logger.info('Creating billing session', { patientId: session.patientId });
        const created = dbManager.createBillingSession(session);
        auditService.log('create', 'billing_session', created.id);
        if (created.id) {
          await calendarSyncService.syncAfterAppointmentMutation(created.id, 'upsert');
        }
        return created;
      } catch (error) {
        logger.error('Failed to create billing session', error);
        throw error;
      }
    }
  );

  ipcMain.handle(IPC_CHANNELS.BILLING_GET_BY_ID, async (_event, id: number) => {
    try {
      ensureUnlocked();
      logger.debug('Getting billing session by id', { id });
      auditService.log('read', 'billing_session', id, 'Retrieved billing session');
      return dbManager.getBillingSessionById(id);
    } catch (error) {
      logger.error('Failed to get billing session by id', error, { id });
      throw error;
    }
  });

  ipcMain.handle(IPC_CHANNELS.BILLING_GET_BY_PATIENT, async (_event, patientId: number) => {
    try {
      ensureUnlocked();
      logger.debug('Getting billing sessions by patient', { patientId });
      auditService.log(
        'read',
        'billing_session',
        patientId,
        'Retrieved billing sessions for patient'
      );
      return dbManager.getBillingSessionsByPatient(patientId);
    } catch (error) {
      logger.error('Failed to get billing sessions by patient', error, { patientId });
      throw error;
    }
  });

  ipcMain.handle(IPC_CHANNELS.BILLING_GET_ALL, async () => {
    try {
      ensureUnlocked();
      logger.debug('Getting all billing sessions');
      auditService.log('read', 'billing_session', undefined, 'Retrieved all billing sessions');
      return dbManager.getAllBillingSessions();
    } catch (error) {
      logger.error('Failed to get all billing sessions', error);
      throw error;
    }
  });

  ipcMain.handle(
    IPC_CHANNELS.BILLING_UPDATE,
    async (_event, id: number, session: UpdateBillingSessionInput) => {
      try {
        ensureUnlocked();
        logger.info('Updating billing session', { id });
        const updated = dbManager.updateBillingSession(id, session);
        auditService.log('update', 'billing_session', id);
        await calendarSyncService.syncAfterAppointmentMutation(id, 'upsert');
        return updated;
      } catch (error) {
        logger.error('Failed to update billing session', error, { id });
        throw error;
      }
    }
  );

  ipcMain.handle(IPC_CHANNELS.BILLING_DELETE, async (_event, id: number) => {
    try {
      ensureUnlocked();
      logger.info('Deleting billing session', { id });
      const result = dbManager.deleteBillingSession(id);
      auditService.log('delete', 'billing_session', id);
      if (result) {
        await calendarSyncService.syncAfterAppointmentMutation(id, 'delete');
      }
      return result;
    } catch (error) {
      logger.error('Failed to delete billing session', error, { id });
      throw error;
    }
  });
}
