import type {
  BillingSession,
  BillingSessionListPageResult,
  BillingSessionListQuery,
  CreateBillingSessionInput,
  UpdateBillingSessionInput,
} from '../../shared/types';
import type {
  MonthlyRevenueListPageResult,
  MonthlyRevenueListQuery,
} from '../../shared/types/monthly-revenue';
import type { Patient } from '../../shared/types/patient';

export const listBillingSessionsPage = async (
  query: BillingSessionListQuery
): Promise<BillingSessionListPageResult> => window.electronAPI.billing.listPage(query);

export const createBillingSession = async (
  session: CreateBillingSessionInput
): Promise<BillingSession> => window.electronAPI.billing.create(session);

export const deleteBillingSession = async (id: number): Promise<boolean> =>
  window.electronAPI.billing.delete(id);

export const getBillingSessionById = async (
  id: number
): Promise<(BillingSession & { patient: Patient }) | undefined> =>
  window.electronAPI.billing.getById(id);

export const updateBillingSession = async (
  id: number,
  session: UpdateBillingSessionInput
): Promise<BillingSession> => window.electronAPI.billing.update(id, session);

export const getBillingSessionsByPatient = async (patientId: number): Promise<BillingSession[]> =>
  window.electronAPI.billing.getByPatient(patientId);

export const listMonthlyRevenuePage = async (
  query: MonthlyRevenueListQuery
): Promise<MonthlyRevenueListPageResult> =>
  window.electronAPI.billing.listMonthlyRevenuePage(query);
