import type {
  BillingSession,
  BillingSessionListPageResult,
  BillingSessionListQuery,
  CreateBillingSessionInput,
  MonthlyRevenueListPageResult,
  MonthlyRevenueListQuery,
  Patient,
  UpdateBillingSessionInput,
} from '@practice-manager/shared';

import { getBillingUseCases } from '@/composition/root';

export const getBillingSessionById = async (
  id: number
): Promise<(BillingSession & { patient: Patient }) | undefined> => {
  const useCases = await getBillingUseCases();
  return useCases.getBillingSessionById(id);
};

export const listBillingSessionsPage = async (
  query: BillingSessionListQuery
): Promise<BillingSessionListPageResult> => {
  const useCases = await getBillingUseCases();
  return useCases.listBillingSessionsPage(query);
};

export const listMonthlyRevenuePage = async (
  query: MonthlyRevenueListQuery
): Promise<MonthlyRevenueListPageResult> => {
  const useCases = await getBillingUseCases();
  return useCases.listMonthlyRevenuePage(query);
};

export const createBillingSession = async (
  session: CreateBillingSessionInput
): Promise<BillingSession> => {
  const useCases = await getBillingUseCases();
  return useCases.createBillingSession(session);
};

export const updateBillingSession = async (
  id: number,
  session: UpdateBillingSessionInput
): Promise<BillingSession> => {
  const useCases = await getBillingUseCases();
  return useCases.updateBillingSession(id, session);
};

export const deleteBillingSession = async (id: number): Promise<boolean> => {
  const useCases = await getBillingUseCases();
  return useCases.deleteBillingSession(id);
};
