/**
 * IPC handlers for billing session operations
 */

import { ipcMain } from 'electron';

import type {
  BillingSessionListQuery,
  CreateBillingSessionInput,
  MonthlyRevenueListQuery,
  UpdateBillingSessionInput,
} from '../../../shared/types';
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

  ipcMain.handle(IPC_CHANNELS.BILLING_LIST_PAGE, async (_event, raw: unknown) => {
    try {
      ensureUnlocked();
      const q = raw as Partial<BillingSessionListQuery>;
      const query: BillingSessionListQuery = {
        patientNameQuery: typeof q.patientNameQuery === 'string' ? q.patientNameQuery : '',
        dateFrom: typeof q.dateFrom === 'string' ? q.dateFrom : '',
        dateTo: typeof q.dateTo === 'string' ? q.dateTo : '',
        page: typeof q.page === 'number' && Number.isFinite(q.page) ? q.page : 0,
        pageSize: typeof q.pageSize === 'number' && Number.isFinite(q.pageSize) ? q.pageSize : 25,
      };
      logger.debug('Listing billing sessions page', { page: query.page, pageSize: query.pageSize });
      auditService.log('read', 'billing_session', undefined, 'Retrieved billing session page');
      return dbManager.listBillingSessionsPage(query);
    } catch (error) {
      logger.error('Failed to list billing sessions page', error);
      throw error;
    }
  });

  ipcMain.handle(IPC_CHANNELS.BILLING_LIST_MONTHLY_REVENUE, async (_event, raw: unknown) => {
    try {
      ensureUnlocked();
      const q = raw as Partial<MonthlyRevenueListQuery>;
      const query: MonthlyRevenueListQuery = {
        patientNameQuery: typeof q.patientNameQuery === 'string' ? q.patientNameQuery : '',
        monthFilterKey: typeof q.monthFilterKey === 'string' ? q.monthFilterKey : '',
        page: typeof q.page === 'number' && Number.isFinite(q.page) ? q.page : 0,
        pageSize: typeof q.pageSize === 'number' && Number.isFinite(q.pageSize) ? q.pageSize : 25,
      };
      logger.debug('Listing monthly revenue page', {
        page: query.page,
        pageSize: query.pageSize,
        monthFilterKey: query.monthFilterKey || null,
      });
      auditService.log('read', 'billing_session', undefined, 'Retrieved monthly revenue page');
      return dbManager.listMonthlyRevenuePage(query);
    } catch (error) {
      logger.error('Failed to list monthly revenue page', error);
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
