import type { PersistencePort } from '../persistence-port';
import { MonthlyRevenueExportUseCases } from '../use-cases/monthly-revenue-export-use-cases';

describe('MonthlyRevenueExportUseCases', () => {
  test('returns error when no months selected', () => {
    const persistence = {} as PersistencePort;
    const useCases = new MonthlyRevenueExportUseCases(persistence);
    const actual = useCases.buildExportPlan([], '');
    expect(actual).toEqual({ ok: false, error: 'No months selected' });
  });

  test('returns error when no appointments match', () => {
    const persistence: Pick<PersistencePort, 'listBillingSessionsPage' | 'listInvoicesPage'> = {
      listBillingSessionsPage: jest.fn().mockReturnValue({ sessions: [], totalCount: 0 }),
      listInvoicesPage: jest.fn().mockReturnValue({ invoices: [], totalCount: 0 }),
    };
    const useCases = new MonthlyRevenueExportUseCases(persistence as PersistencePort);
    const actual = useCases.buildExportPlan(['2026-04'], '');
    expect(actual).toEqual({ ok: false, error: 'No appointments found for selected months' });
  });
});
