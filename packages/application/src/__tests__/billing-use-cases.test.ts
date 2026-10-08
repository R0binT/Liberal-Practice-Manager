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

import type { PersistencePort } from '../persistence-port';
import type { AuditPort } from '../ports/audit-port';
import type { CalendarSyncPort } from '../ports/calendar-sync-port';
import { BillingUseCases } from '../use-cases/billing-use-cases';

describe('BillingUseCases', () => {
  const buildPersistenceStub = (): jest.Mocked<
    Pick<
      PersistencePort,
      | 'createBillingSession'
      | 'getBillingSessionById'
      | 'getBillingSessionsByPatient'
      | 'listBillingSessionsPage'
      | 'listMonthlyRevenuePage'
      | 'updateBillingSession'
      | 'deleteBillingSession'
    >
  > => ({
    createBillingSession: jest.fn(),
    getBillingSessionById: jest.fn(),
    getBillingSessionsByPatient: jest.fn(),
    listBillingSessionsPage: jest.fn(),
    listMonthlyRevenuePage: jest.fn(),
    updateBillingSession: jest.fn(),
    deleteBillingSession: jest.fn(),
  });

  const buildAuditStub = (): jest.Mocked<AuditPort> => ({
    log: jest.fn(),
  });

  const buildCalendarStub = (): jest.Mocked<CalendarSyncPort> => ({
    syncAfterAppointmentMutation: jest.fn().mockResolvedValue(undefined),
  });

  test('createBillingSession syncs calendar when id is present', async () => {
    const persistenceMethods = buildPersistenceStub();
    const audit = buildAuditStub();
    const calendar = buildCalendarStub();
    const persistence = persistenceMethods as unknown as PersistencePort;
    const input: CreateBillingSessionInput = {
      patientId: 1,
      date: '2026-04-01',
      duration: 45,
      price: 80,
    };
    const created: BillingSession = { ...input, id: 99, createdAt: '2026-04-01T10:00:00.000Z' };
    persistenceMethods.createBillingSession.mockReturnValue(created);
    const useCases = new BillingUseCases(persistence, audit, calendar);
    const actual = await useCases.createBillingSession(input);
    expect(actual).toBe(created);
    expect(calendar.syncAfterAppointmentMutation).toHaveBeenCalledWith(99, 'upsert');
  });

  test('createBillingSession skips calendar when id is missing', async () => {
    const persistenceMethods = buildPersistenceStub();
    const audit = buildAuditStub();
    const calendar = buildCalendarStub();
    const persistence = persistenceMethods as unknown as PersistencePort;
    const input: CreateBillingSessionInput = {
      patientId: 1,
      date: '2026-04-01',
      duration: 45,
      price: 80,
    };
    const created: BillingSession = { ...input, createdAt: '2026-04-01T10:00:00.000Z' };
    persistenceMethods.createBillingSession.mockReturnValue(created);
    const useCases = new BillingUseCases(persistence, audit, calendar);
    await useCases.createBillingSession(input);
    expect(calendar.syncAfterAppointmentMutation).not.toHaveBeenCalled();
  });

  test('deleteBillingSession calls calendar delete on success', async () => {
    const persistenceMethods = buildPersistenceStub();
    const audit = buildAuditStub();
    const calendar = buildCalendarStub();
    const persistence = persistenceMethods as unknown as PersistencePort;
    persistenceMethods.deleteBillingSession.mockReturnValue(true);
    const useCases = new BillingUseCases(persistence, audit, calendar);
    const actual = await useCases.deleteBillingSession(5);
    expect(actual).toBe(true);
    expect(calendar.syncAfterAppointmentMutation).toHaveBeenCalledWith(5, 'delete');
  });

  test('deleteBillingSession skips calendar when delete returns false', async () => {
    const persistenceMethods = buildPersistenceStub();
    const audit = buildAuditStub();
    const calendar = buildCalendarStub();
    const persistence = persistenceMethods as unknown as PersistencePort;
    persistenceMethods.deleteBillingSession.mockReturnValue(false);
    const useCases = new BillingUseCases(persistence, audit, calendar);
    const actual = await useCases.deleteBillingSession(5);
    expect(actual).toBe(false);
    expect(calendar.syncAfterAppointmentMutation).not.toHaveBeenCalled();
  });

  test('listBillingSessionsPage delegates to persistence', () => {
    const persistenceMethods = buildPersistenceStub();
    const audit = buildAuditStub();
    const calendar = buildCalendarStub();
    const persistence = persistenceMethods as unknown as PersistencePort;
    const query: BillingSessionListQuery = {
      patientNameQuery: '',
      dateFrom: '',
      dateTo: '',
      page: 0,
      pageSize: 10,
    };
    const page: BillingSessionListPageResult = { sessions: [], totalCount: 0 };
    persistenceMethods.listBillingSessionsPage.mockReturnValue(page);
    const useCases = new BillingUseCases(persistence, audit, calendar);
    expect(useCases.listBillingSessionsPage(query)).toBe(page);
  });

  test('listMonthlyRevenuePage delegates to persistence', () => {
    const persistenceMethods = buildPersistenceStub();
    const audit = buildAuditStub();
    const calendar = buildCalendarStub();
    const persistence = persistenceMethods as unknown as PersistencePort;
    const query: MonthlyRevenueListQuery = {
      patientNameQuery: '',
      monthFilterKey: '',
      page: 0,
      pageSize: 10,
    };
    const page: MonthlyRevenueListPageResult = {
      months: [],
      monthTotals: [],
      totalCount: 0,
      patientNames: [],
    };
    persistenceMethods.listMonthlyRevenuePage.mockReturnValue(page);
    const useCases = new BillingUseCases(persistence, audit, calendar);
    expect(useCases.listMonthlyRevenuePage(query)).toBe(page);
  });

  test('getBillingSessionById returns session with patient', () => {
    const persistenceMethods = buildPersistenceStub();
    const audit = buildAuditStub();
    const calendar = buildCalendarStub();
    const persistence = persistenceMethods as unknown as PersistencePort;
    const patient: Patient = { id: 1, firstName: 'A', lastName: 'B' };
    const row: BillingSession & { patient: Patient } = {
      id: 2,
      patientId: 1,
      date: '2026-04-01',
      duration: 30,
      price: 50,
      patient,
    };
    persistenceMethods.getBillingSessionById.mockReturnValue(row);
    const useCases = new BillingUseCases(persistence, audit, calendar);
    expect(useCases.getBillingSessionById(2)).toBe(row);
  });

  test('updateBillingSession syncs upsert', async () => {
    const persistenceMethods = buildPersistenceStub();
    const audit = buildAuditStub();
    const calendar = buildCalendarStub();
    const persistence = persistenceMethods as unknown as PersistencePort;
    const patch: UpdateBillingSessionInput = { notes: 'x' };
    const updated: BillingSession = {
      id: 3,
      patientId: 1,
      date: '2026-04-01',
      duration: 30,
      price: 50,
      notes: 'x',
    };
    persistenceMethods.updateBillingSession.mockReturnValue(updated);
    const useCases = new BillingUseCases(persistence, audit, calendar);
    const actual = await useCases.updateBillingSession(3, patch);
    expect(actual).toBe(updated);
    expect(calendar.syncAfterAppointmentMutation).toHaveBeenCalledWith(3, 'upsert');
  });

  test('getBillingSessionsByPatient audits the read and returns the rows', () => {
    const persistenceMethods = buildPersistenceStub();
    const audit = buildAuditStub();
    const calendar = buildCalendarStub();
    const persistence = persistenceMethods as unknown as PersistencePort;
    const rows: BillingSession[] = [
      { id: 4, patientId: 8, date: '2026-04-02', duration: 30, price: 40 },
    ];
    persistenceMethods.getBillingSessionsByPatient.mockReturnValue(rows);
    const useCases = new BillingUseCases(persistence, audit, calendar);
    expect(useCases.getBillingSessionsByPatient(8)).toBe(rows);
    expect(audit.log).toHaveBeenCalledWith(
      'read',
      'billing_session',
      8,
      'Retrieved billing sessions for patient'
    );
  });
});
