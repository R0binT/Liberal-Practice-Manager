import { PaymentStatus, type BillingSession, type Patient } from '@practice-manager/shared';

import type { PersistencePort } from '../persistence-port';
import { MonthlyRevenueExportUseCases } from '../use-cases/monthly-revenue-export-use-cases';

const session = (
  id: number,
  price: number,
  flags: { readonly cancelled?: boolean; readonly noShow?: boolean; readonly paid?: boolean }
): BillingSession & { patient: Patient } => ({
  id,
  patientId: 1,
  date: '2026-04-15T10:00:00.000Z',
  duration: 60,
  price,
  cancelled: flags.cancelled === true,
  noShow: flags.noShow === true,
  paymentStatus: flags.paid === true ? PaymentStatus.PAID : PaymentStatus.UNPAID,
  patient: { id: 1, firstName: 'Ada', lastName: 'Lovelace' },
});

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

  test('counts a paid absence and skips an unpaid absence', () => {
    const persistence: Pick<PersistencePort, 'listBillingSessionsPage' | 'listInvoicesPage'> = {
      listBillingSessionsPage: jest.fn().mockReturnValue({
        sessions: [
          session(1, 60, { noShow: true }),
          session(2, 40, { noShow: true, paid: true }),
          session(3, 80, { cancelled: true, paid: true }),
        ],
        totalCount: 3,
      }),
      listInvoicesPage: jest.fn().mockReturnValue({ invoices: [], totalCount: 0 }),
    };
    const useCases = new MonthlyRevenueExportUseCases(persistence as PersistencePort);
    const actual = useCases.buildExportPlan(['2026-04'], '');
    expect(actual.ok).toBe(true);
    if (!actual.ok) {
      return;
    }
    const grandTotal = actual.summaryRows.find(row => row.kind === 'grand_total');
    expect(grandTotal).toEqual({ kind: 'grand_total', appointments: 1, amount: '40.00' });
  });
});
