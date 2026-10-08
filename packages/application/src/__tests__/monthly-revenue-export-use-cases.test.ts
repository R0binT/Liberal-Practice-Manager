import {
  PaymentMethod,
  PaymentStatus,
  type BillingSession,
  type BillingSessionListQuery,
  type Invoice,
  type InvoiceListQuery,
  type Patient,
} from '@practice-manager/shared';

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

  test('builds summary and detail rows across pages, filters, and payment methods', () => {
    const ada: Patient = { id: 1, firstName: 'Ada', lastName: 'Lovelace' };
    const grace: Patient = { id: 2, firstName: 'Grace', lastName: 'Hopper' };
    const makeSession = (
      id: number,
      date: string,
      price: number,
      owner: Patient,
      cancelled = false
    ): BillingSession & { patient: Patient } => ({
      id,
      patientId: owner.id ?? 0,
      date,
      duration: 60,
      price,
      cancelled,
      paymentStatus: PaymentStatus.PAID,
      patient: owner,
    });
    const sessionsPage0: (BillingSession & { patient: Patient })[] = [
      makeSession(1, '2026-04-10T10:00:00.000Z', 0, ada),
      makeSession(2, '2026-04-11T10:00:00.000Z', 50, ada),
      makeSession(3, '2026-04-12T10:00:00.000Z', 20, grace),
      makeSession(4, '2026-05-12T10:00:00.000Z', 99, ada),
      makeSession(5, '2026-06-02T10:00:00.000Z', 0, ada),
      makeSession(6, '2026-04-13T10:00:00.000Z', 70, ada, true),
    ];
    const listBillingSessionsPage = jest.fn((query: BillingSessionListQuery) => {
      if (query.page === 0) {
        return { sessions: sessionsPage0, totalCount: 150 };
      }
      return { sessions: [], totalCount: 150 };
    });
    const invoicesPage0: Invoice[] = [
      {
        id: 1,
        patientName: 'Ada Lovelace',
        sessions: [],
        totalAmount: 10,
        totalDuration: 60,
        periodEnd: '2026-04-20',
        createdAt: '2026-04-01',
        paymentStatus: PaymentStatus.PAID,
        paymentMethod: PaymentMethod.CASH,
        invoiceIdentifier: 'FAC-1',
      },
      {
        id: 2,
        patientName: 'Ada Lovelace',
        sessions: [],
        totalAmount: 0,
        totalDuration: 0,
        periodStart: '2026-04-02',
        createdAt: '2026-03-01',
        paymentStatus: PaymentStatus.UNPAID,
        paymentMethod: PaymentMethod.CREDIT_CARD,
      },
      {
        id: 3,
        patientName: 'Ada Lovelace',
        sessions: [],
        totalAmount: 5,
        totalDuration: 30,
        createdAt: '2026-04-05',
        paymentMethod: PaymentMethod.CHECK,
        invoiceIdentifier: '',
      },
      {
        id: 4,
        patientName: 'Ada Lovelace',
        sessions: [],
        totalAmount: 4,
        totalDuration: 30,
        periodEnd: '2026-04-18',
        createdAt: '2026-04-01',
        paymentMethod: PaymentMethod.BANK_TRANSFER,
        invoiceIdentifier: 'FAC-BANK',
      },
      {
        id: 5,
        patientName: 'Ada Lovelace',
        sessions: [],
        totalAmount: 7,
        totalDuration: 30,
        periodEnd: '2026-05-01',
        createdAt: '2026-05-01',
        paymentMethod: PaymentMethod.OTHER,
        invoiceIdentifier: 'FAC-MAY',
      },
      {
        id: 6,
        patientName: 'Ada Lovelace',
        sessions: [],
        totalAmount: 12,
        totalDuration: 45,
        periodEnd: '2026-06-15',
        createdAt: '2026-06-01',
        paymentStatus: PaymentStatus.PAID,
        paymentMethod: PaymentMethod.OTHER,
        invoiceIdentifier: 'FAC-JUN',
      },
      {
        id: 7,
        patientName: 'Ada Lovelace',
        sessions: [],
        totalAmount: 3,
        totalDuration: 30,
        periodEnd: '2026-04-08',
        createdAt: '2026-04-01',
        invoiceIdentifier: 'FAC-NONE',
      },
      {
        id: 10,
        sessions: [],
        totalAmount: 1,
        totalDuration: 15,
        periodEnd: '2026-04-21',
        createdAt: '2026-04-01',
        invoiceIdentifier: 'FAC-NONAME',
      },
      {
        id: 9,
        patientName: 'Grace Hopper',
        sessions: [],
        totalAmount: 80,
        totalDuration: 60,
        periodEnd: '2026-04-19',
        createdAt: '2026-04-01',
        invoiceIdentifier: 'FAC-G',
      },
    ];
    const extraInvoice: Invoice = {
      id: 8,
      patientName: 'Ada Lovelace',
      sessions: [],
      totalAmount: 1,
      totalDuration: 15,
      createdAt: '2026-06-20',
      paymentStatus: PaymentStatus.UNPAID,
      invoiceIdentifier: 'FAC-LATE',
    };
    const listInvoicesPage = jest.fn((query: InvoiceListQuery) => {
      if (query.page === 0) {
        return { invoices: invoicesPage0, totalCount: 150 };
      }
      return { invoices: [extraInvoice], totalCount: 150 };
    });
    const persistence: Pick<PersistencePort, 'listBillingSessionsPage' | 'listInvoicesPage'> = {
      listBillingSessionsPage,
      listInvoicesPage,
    };
    const useCases = new MonthlyRevenueExportUseCases(persistence as PersistencePort);
    const actual = useCases.buildExportPlan(['2026-06', '2026-04'], '  ADA ');
    expect(listBillingSessionsPage).toHaveBeenCalledWith(
      expect.objectContaining({
        dateFrom: '2026-04-01',
        dateTo: '2026-06-30',
        page: 0,
        pageSize: 100,
      })
    );
    expect(listBillingSessionsPage).toHaveBeenCalledWith(expect.objectContaining({ page: 1 }));
    expect(listInvoicesPage).toHaveBeenCalledWith(expect.objectContaining({ page: 1 }));
    expect(actual.ok).toBe(true);
    if (!actual.ok) {
      return;
    }
    expect(actual.summaryRows).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          kind: 'patient',
          patientName: 'Ada Lovelace',
          appointments: 2,
          amount: '50.00',
        }),
        expect.objectContaining({ kind: 'subtotal', appointments: 2, amount: '50.00' }),
        expect.objectContaining({
          kind: 'patient',
          patientName: 'Ada Lovelace',
          appointments: 1,
          amount: '0.00',
        }),
        expect.objectContaining({ kind: 'subtotal', appointments: 1, amount: '0.00' }),
        expect.objectContaining({ kind: 'spacer' }),
        expect.objectContaining({ kind: 'grand_total', appointments: 3, amount: '50.00' }),
      ])
    );
    expect(actual.detailRows).toHaveLength(7);
    expect(actual.detailRows.map(row => row.identifier)).toEqual([
      '-',
      '-',
      'FAC-NONE',
      'FAC-BANK',
      'FAC-1',
      'FAC-JUN',
      'FAC-LATE',
    ]);
    expect(actual.detailRows.map(row => row.paymentMethod)).toEqual([
      'Credit card',
      'Check',
      '-',
      'Bank transfer',
      'Cash',
      'Other',
      '-',
    ]);
    expect(actual.detailRows.map(row => row.status)).toEqual([
      'Pending',
      'Pending',
      'Pending',
      'Pending',
      'Paid',
      'Paid',
      'Pending',
    ]);
    expect(actual.detailRows.map(row => row.amount)).toEqual([
      '0.00',
      '5.00',
      '3.00',
      '4.00',
      '10.00',
      '12.00',
      '1.00',
    ]);
    expect(actual.detailRows.every(row => row.patient === 'Ada Lovelace')).toBe(true);
  });

  test('includes invoices with a missing patient name when the query is empty', () => {
    const persistence: Pick<PersistencePort, 'listBillingSessionsPage' | 'listInvoicesPage'> = {
      listBillingSessionsPage: jest.fn().mockReturnValue({
        sessions: [session(1, 0, { paid: true })],
        totalCount: 1,
      }),
      listInvoicesPage: jest.fn().mockReturnValue({
        invoices: [
          {
            id: 1,
            sessions: [],
            totalAmount: 0,
            totalDuration: 0,
            createdAt: '2026-04-03',
            paymentStatus: PaymentStatus.UNPAID,
          },
          {
            id: 2,
            patientName: 'Other',
            sessions: [],
            totalAmount: 9,
            totalDuration: 30,
            periodEnd: '2026-05-01',
            createdAt: '2026-05-01',
            invoiceIdentifier: 'OUT',
          },
        ],
        totalCount: 2,
      }),
    };
    const useCases = new MonthlyRevenueExportUseCases(persistence as PersistencePort);
    const actual = useCases.buildExportPlan(['2026-04'], '   ');
    expect(actual.ok).toBe(true);
    if (!actual.ok) {
      return;
    }
    expect(actual.detailRows).toEqual([
      expect.objectContaining({
        identifier: '-',
        patient: undefined,
        amount: '0.00',
        status: 'Pending',
        paymentMethod: '-',
      }),
    ]);
    const grandTotal = actual.summaryRows.find(row => row.kind === 'grand_total');
    expect(grandTotal).toEqual({ kind: 'grand_total', appointments: 1, amount: '0.00' });
  });
});
