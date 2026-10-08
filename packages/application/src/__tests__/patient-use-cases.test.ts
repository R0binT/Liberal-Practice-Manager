import type {
  CreatePatientInput,
  Patient,
  PatientListPageResult,
  PatientListQuery,
  UpdatePatientInput,
} from '@practice-manager/shared';

import type { PersistencePort } from '../persistence-port';
import type { AuditPort } from '../ports/audit-port';
import { PatientUseCases } from '../use-cases/patient-use-cases';

describe('PatientUseCases', () => {
  const buildPersistenceStub = (): jest.Mocked<
    Pick<
      PersistencePort,
      | 'listPatientsPage'
      | 'getPatientById'
      | 'createPatient'
      | 'updatePatient'
      | 'anonymizePatientInInvoiceSessions'
      | 'anonymizePatientInQuoteSessions'
      | 'anonymizePatientInInvoices'
      | 'anonymizePatientInQuotes'
      | 'deletePatient'
    >
  > => ({
    listPatientsPage: jest.fn(),
    getPatientById: jest.fn(),
    createPatient: jest.fn(),
    updatePatient: jest.fn(),
    anonymizePatientInInvoiceSessions: jest.fn(),
    anonymizePatientInQuoteSessions: jest.fn(),
    anonymizePatientInInvoices: jest.fn(),
    anonymizePatientInQuotes: jest.fn(),
    deletePatient: jest.fn(),
  });

  const buildAuditStub = (): jest.Mocked<AuditPort> => ({
    log: jest.fn(),
  });

  test('listPatientsPage reads through persistence and writes audit', () => {
    const persistenceMethods = buildPersistenceStub();
    const audit = buildAuditStub();
    const persistence = persistenceMethods as unknown as PersistencePort;
    const query: PatientListQuery = {
      searchQuery: '',
      sortBy: 'lastname-asc',
      page: 0,
      pageSize: 20,
    };
    const page: PatientListPageResult = {
      patients: [],
      totalCount: 0,
    };
    persistenceMethods.listPatientsPage.mockReturnValue(page);
    const useCases = new PatientUseCases(persistence, audit);
    const actual = useCases.listPatientsPage(query);
    expect(actual).toBe(page);
    expect(persistenceMethods.listPatientsPage).toHaveBeenCalledWith(query);
    expect(audit.log).toHaveBeenCalledWith(
      'read',
      'patient',
      undefined,
      'Retrieved patient page'
    );
  });

  test('createPatient persists then audits with new id', () => {
    const persistenceMethods = buildPersistenceStub();
    const audit = buildAuditStub();
    const persistence = persistenceMethods as unknown as PersistencePort;
    const input: CreatePatientInput = {
      firstName: 'Ada',
      lastName: 'Lovelace',
      email: 'ada@example.com',
    };
    const created: Patient = {
      id: 7,
      firstName: input.firstName,
      lastName: input.lastName,
      email: input.email,
      createdAt: '2026-01-01T00:00:00.000Z',
      updatedAt: '2026-01-01T00:00:00.000Z',
    };
    persistenceMethods.createPatient.mockReturnValue(created);
    const useCases = new PatientUseCases(persistence, audit);
    const actual = useCases.createPatient(input);
    expect(actual).toBe(created);
    expect(persistenceMethods.createPatient).toHaveBeenCalledWith(input);
    expect(audit.log).toHaveBeenCalledWith('create', 'patient', 7);
  });

  test('deletePatientGdprCompliant anonymizes sessions, invoices, quotes, then deletes', () => {
    const persistenceMethods = buildPersistenceStub();
    const audit = buildAuditStub();
    const persistence = persistenceMethods as unknown as PersistencePort;
    persistenceMethods.deletePatient.mockReturnValue(true);
    const useCases = new PatientUseCases(persistence, audit);
    const actual = useCases.deletePatientGdprCompliant(42);
    expect(actual).toBe(true);
    expect(persistenceMethods.anonymizePatientInInvoiceSessions).toHaveBeenCalledWith(42);
    expect(persistenceMethods.anonymizePatientInQuoteSessions).toHaveBeenCalledWith(42);
    expect(persistenceMethods.anonymizePatientInInvoices).toHaveBeenCalledWith(42);
    expect(persistenceMethods.anonymizePatientInQuotes).toHaveBeenCalledWith(42);
    expect(persistenceMethods.deletePatient).toHaveBeenCalledWith(42);
    const orderInvoiceSessions =
      persistenceMethods.anonymizePatientInInvoiceSessions.mock.invocationCallOrder[0];
    const orderQuoteSessions =
      persistenceMethods.anonymizePatientInQuoteSessions.mock.invocationCallOrder[0];
    const orderInvoices = persistenceMethods.anonymizePatientInInvoices.mock.invocationCallOrder[0];
    const orderQuotes = persistenceMethods.anonymizePatientInQuotes.mock.invocationCallOrder[0];
    const orderDelete = persistenceMethods.deletePatient.mock.invocationCallOrder[0];
    expect(orderInvoiceSessions).toBeLessThan(orderInvoices);
    expect(orderQuoteSessions).toBeLessThan(orderInvoices);
    expect(orderInvoices).toBeLessThan(orderQuotes);
    expect(orderQuotes).toBeLessThan(orderDelete);
    expect(audit.log).toHaveBeenCalledWith(
      'delete',
      'patient',
      42,
      'GDPR-compliant deletion with invoice/quote anonymization'
    );
  });

  test('deletePatientGdprCompliant does not delete or audit when anonymize fails', () => {
    const persistenceMethods = buildPersistenceStub();
    const audit = buildAuditStub();
    const persistence = persistenceMethods as unknown as PersistencePort;
    persistenceMethods.anonymizePatientInInvoiceSessions.mockImplementation(() => {
      throw new Error('Failed to anonymize invoice sessions for ids: 9');
    });
    const useCases = new PatientUseCases(persistence, audit);
    expect(() => useCases.deletePatientGdprCompliant(42)).toThrow(
      'Failed to anonymize invoice sessions for ids: 9'
    );
    expect(persistenceMethods.deletePatient).not.toHaveBeenCalled();
    expect(audit.log).not.toHaveBeenCalled();
  });

  test('updatePatient persists then audits', () => {
    const persistenceMethods = buildPersistenceStub();
    const audit = buildAuditStub();
    const persistence = persistenceMethods as unknown as PersistencePort;
    const patch: UpdatePatientInput = { firstName: 'Grace' };
    const updated: Patient = {
      id: 3,
      firstName: 'Grace',
      lastName: 'Hopper',
      email: 'g@example.com',
      createdAt: '2026-01-01T00:00:00.000Z',
      updatedAt: '2026-01-02T00:00:00.000Z',
    };
    persistenceMethods.updatePatient.mockReturnValue(updated);
    const useCases = new PatientUseCases(persistence, audit);
    const actual = useCases.updatePatient(3, patch);
    expect(actual).toBe(updated);
    expect(persistenceMethods.updatePatient).toHaveBeenCalledWith(3, patch);
    expect(audit.log).toHaveBeenCalledWith('update', 'patient', 3);
  });

  test('getPatientById audits the read and returns the patient', () => {
    const persistenceMethods = buildPersistenceStub();
    const audit = buildAuditStub();
    const persistence = persistenceMethods as unknown as PersistencePort;
    const found: Patient = { id: 4, firstName: 'Ada', lastName: 'Lovelace' };
    persistenceMethods.getPatientById.mockReturnValue(found);
    const useCases = new PatientUseCases(persistence, audit);
    expect(useCases.getPatientById(4)).toBe(found);
    expect(audit.log).toHaveBeenCalledWith('read', 'patient', 4, 'Retrieved patient');
  });

  test('deletePatientGdprCompliant returns false without an audit when delete fails', () => {
    const persistenceMethods = buildPersistenceStub();
    const audit = buildAuditStub();
    const persistence = persistenceMethods as unknown as PersistencePort;
    persistenceMethods.deletePatient.mockReturnValue(false);
    const useCases = new PatientUseCases(persistence, audit);
    expect(useCases.deletePatientGdprCompliant(42)).toBe(false);
    expect(persistenceMethods.deletePatient).toHaveBeenCalledWith(42);
    expect(audit.log).not.toHaveBeenCalled();
  });
});
