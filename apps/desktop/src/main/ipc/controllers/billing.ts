/**
 * IPC handlers for billing session operations
 */

import type {
  BillingSessionListQuery,
  CreateBillingSessionInput,
  MonthlyRevenueListQuery,
  UpdateBillingSessionInput,
} from '../../../shared/types';
import { ensureUnlocked } from '../../adapters/security';
import { billingUseCases } from '../../composition/billing-use-cases-instance';
import { IPC_CHANNELS } from '../../config/constants';
import { persistence } from '../../persistence';
import { rethrowIpcError } from '../../utils/errors';
import { logger } from '../../utils/logger';
import { handleFromTrustedRenderer } from '../guards/trustedRenderer';

export function registerBillingHandlers(): void {
  handleFromTrustedRenderer(
    IPC_CHANNELS.BILLING_CREATE,
    async (_event, session: CreateBillingSessionInput) => {
      try {
        ensureUnlocked();
        await persistence.ensureInitialized();
        logger.info('Creating billing session', { patientId: session.patientId });
        return billingUseCases.createBillingSession(session);
      } catch (error) {
        logger.error('Failed to create billing session', error);
        rethrowIpcError(error);
      }
    }
  );

  handleFromTrustedRenderer(IPC_CHANNELS.BILLING_GET_BY_ID, async (_event, id: number) => {
    try {
      ensureUnlocked();
      await persistence.ensureInitialized();
      logger.debug('Getting billing session by id', { id });
      return billingUseCases.getBillingSessionById(id);
    } catch (error) {
      logger.error('Failed to get billing session by id', error, { id });
      rethrowIpcError(error);
    }
  });

  handleFromTrustedRenderer(
    IPC_CHANNELS.BILLING_GET_BY_PATIENT,
    async (_event, patientId: number) => {
      try {
        ensureUnlocked();
        await persistence.ensureInitialized();
        logger.debug('Getting billing sessions by patient', { patientId });
        return billingUseCases.getBillingSessionsByPatient(patientId);
      } catch (error) {
        logger.error('Failed to get billing sessions by patient', error, { patientId });
        rethrowIpcError(error);
      }
    }
  );

  handleFromTrustedRenderer(IPC_CHANNELS.BILLING_LIST_PAGE, async (_event, raw: unknown) => {
    try {
      ensureUnlocked();
      await persistence.ensureInitialized();
      const q = raw as Partial<BillingSessionListQuery>;
      const patientId =
        typeof q.patientId === 'number' && Number.isFinite(q.patientId) && q.patientId > 0
          ? Math.floor(q.patientId)
          : undefined;
      const query: BillingSessionListQuery = {
        patientNameQuery: typeof q.patientNameQuery === 'string' ? q.patientNameQuery : '',
        dateFrom: typeof q.dateFrom === 'string' ? q.dateFrom : '',
        dateTo: typeof q.dateTo === 'string' ? q.dateTo : '',
        page: typeof q.page === 'number' && Number.isFinite(q.page) ? q.page : 0,
        pageSize: typeof q.pageSize === 'number' && Number.isFinite(q.pageSize) ? q.pageSize : 25,
        ...(patientId !== undefined ? { patientId } : {}),
      };
      logger.debug('Listing billing sessions page', {
        page: query.page,
        pageSize: query.pageSize,
        patientId: query.patientId ?? null,
      });
      return billingUseCases.listBillingSessionsPage(query);
    } catch (error) {
      logger.error('Failed to list billing sessions page', error);
      rethrowIpcError(error);
    }
  });

  handleFromTrustedRenderer(
    IPC_CHANNELS.BILLING_LIST_MONTHLY_REVENUE,
    async (_event, raw: unknown) => {
      try {
        ensureUnlocked();
        await persistence.ensureInitialized();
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
        return billingUseCases.listMonthlyRevenuePage(query);
      } catch (error) {
        logger.error('Failed to list monthly revenue page', error);
        rethrowIpcError(error);
      }
    }
  );

  handleFromTrustedRenderer(
    IPC_CHANNELS.BILLING_UPDATE,
    async (_event, id: number, session: UpdateBillingSessionInput) => {
      try {
        ensureUnlocked();
        await persistence.ensureInitialized();
        logger.info('Updating billing session', { id });
        return billingUseCases.updateBillingSession(id, session);
      } catch (error) {
        logger.error('Failed to update billing session', error, { id });
        rethrowIpcError(error);
      }
    }
  );

  handleFromTrustedRenderer(IPC_CHANNELS.BILLING_DELETE, async (_event, id: number) => {
    try {
      ensureUnlocked();
      await persistence.ensureInitialized();
      logger.info('Deleting billing session', { id });
      return billingUseCases.deleteBillingSession(id);
    } catch (error) {
      logger.error('Failed to delete billing session', error, { id });
      rethrowIpcError(error);
    }
  });
}
