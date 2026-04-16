import type { Patient, RetentionSettings } from '@practice-manager/shared';

import type { PersistencePort } from '../persistence-port';
import type { AuditPort } from '../ports/audit-port';
import type { AuditReadPort } from '../ports/audit-read-port';
import type { FileDeletionPort } from '../ports/file-deletion-port';
import { GdprUseCases } from '../use-cases/gdpr-use-cases';

describe('GdprUseCases', () => {
  const buildPersistenceStub = (): jest.Mocked<
    Pick<
      PersistencePort,
      | 'getPatientById'
      | 'listBillingSessionsPage'
      | 'listInvoicesPage'
      | 'listQuotesPage'
      | 'getInvoiceSavedPathsByPatient'
      | 'getQuoteSavedPathsByPatient'
      | 'anonymizePatientInInvoiceSessions'
      | 'anonymizePatientInQuoteSessions'
      | 'anonymizePatientInInvoices'
      | 'anonymizePatientInQuotes'
      | 'deletePatient'
      | 'getMetaValue'
      | 'setMetaValue'
      | 'getExpiredPatientIds'
      | 'getAuditLogCount'
      | 'getExpiredInvoiceRecords'
      | 'getExpiredQuoteRecords'
      | 'deleteInvoicesByIds'
      | 'deleteQuotesByIds'
      | 'purgeExpiredAuditLogs'
    >
  > => ({
    getPatientById: jest.fn(),
    listBillingSessionsPage: jest.fn(),
    listInvoicesPage: jest.fn(),
    listQuotesPage: jest.fn(),
    getInvoiceSavedPathsByPatient: jest.fn(),
    getQuoteSavedPathsByPatient: jest.fn(),
    anonymizePatientInInvoiceSessions: jest.fn(),
    anonymizePatientInQuoteSessions: jest.fn(),
    anonymizePatientInInvoices: jest.fn(),
    anonymizePatientInQuotes: jest.fn(),
    deletePatient: jest.fn(),
    getMetaValue: jest.fn(),
    setMetaValue: jest.fn(),
    getExpiredPatientIds: jest.fn(),
    getAuditLogCount: jest.fn(),
    getExpiredInvoiceRecords: jest.fn(),
    getExpiredQuoteRecords: jest.fn(),
    deleteInvoicesByIds: jest.fn(),
    deleteQuotesByIds: jest.fn(),
    purgeExpiredAuditLogs: jest.fn(),
  });

  const buildAuditStub = (): jest.Mocked<AuditPort> => ({
    log: jest.fn(),
  });

  const buildAuditReadStub = (): jest.Mocked<AuditReadPort> => ({
    getLog: jest.fn().mockReturnValue([]),
    getLogCount: jest.fn().mockReturnValue(0),
  });

  const buildFileStub = (): jest.Mocked<FileDeletionPort> => ({
    tryUnlinkIfExists: jest.fn().mockReturnValue(false),
  });

  test('buildPatientDataExportPayload returns null when patient missing', () => {
    const persistenceMethods = buildPersistenceStub();
    const persistence = persistenceMethods as unknown as PersistencePort;
    persistenceMethods.getPatientById.mockReturnValue(undefined);
    const useCases = new GdprUseCases(
      persistence,
      buildAuditStub(),
      buildAuditReadStub(),
      buildFileStub()
    );
    expect(useCases.buildPatientDataExportPayload(9)).toBeNull();
  });

  test('buildPatientDataExportPayload aggregates related data', () => {
    const persistenceMethods = buildPersistenceStub();
    const auditRead = buildAuditReadStub();
    const persistence = persistenceMethods as unknown as PersistencePort;
    const patient: Patient = { id: 1, firstName: 'A', lastName: 'B' };
    persistenceMethods.getPatientById.mockReturnValue(patient);
    persistenceMethods.listBillingSessionsPage.mockReturnValue({ sessions: [], totalCount: 0 });
    persistenceMethods.listInvoicesPage.mockReturnValue({
      invoices: [{ id: 1, patientId: 1, sessions: [], totalAmount: 0, totalDuration: 0, createdAt: 'x' }],
      totalCount: 1,
    });
    persistenceMethods.listQuotesPage.mockReturnValue({
      quotes: [{ id: 10, patientId: 1, sessions: [], totalAmount: 0, totalDuration: 0, createdAt: 'z' }],
      totalCount: 1,
      patientNames: [],
    });
    const useCases = new GdprUseCases(
      persistence,
      buildAuditStub(),
      auditRead,
      buildFileStub()
    );
    const payload = useCases.buildPatientDataExportPayload(1);
    expect(payload).not.toBeNull();
    expect(payload?.invoices).toHaveLength(1);
    expect(payload?.quotes).toHaveLength(1);
    expect(auditRead.getLog).toHaveBeenCalledWith({ entityType: 'patient', entityId: 1 });
  });

  test('erasePatientData returns error when patient missing', () => {
    const persistenceMethods = buildPersistenceStub();
    const persistence = persistenceMethods as unknown as PersistencePort;
    persistenceMethods.getPatientById.mockReturnValue(undefined);
    const useCases = new GdprUseCases(
      persistence,
      buildAuditStub(),
      buildAuditReadStub(),
      buildFileStub()
    );
    expect(useCases.erasePatientData(3)).toEqual({
      success: false,
      error: 'Patient not found',
    });
  });

  test('erasePatientData runs anonymize chain and delete', () => {
    const persistenceMethods = buildPersistenceStub();
    const audit = buildAuditStub();
    const persistence = persistenceMethods as unknown as PersistencePort;
    persistenceMethods.getPatientById.mockReturnValue({ id: 3, firstName: 'X', lastName: 'Y' });
    persistenceMethods.getInvoiceSavedPathsByPatient.mockReturnValue(['/a.pdf']);
    persistenceMethods.getQuoteSavedPathsByPatient.mockReturnValue([]);
    persistenceMethods.deletePatient.mockReturnValue(true);
    const files = buildFileStub();
    const useCases = new GdprUseCases(persistence, audit, buildAuditReadStub(), files);
    expect(useCases.erasePatientData(3)).toEqual({ success: true });
    expect(files.tryUnlinkIfExists).toHaveBeenCalledWith('/a.pdf');
    expect(persistenceMethods.anonymizePatientInInvoiceSessions).toHaveBeenCalledWith(3);
    expect(persistenceMethods.deletePatient).toHaveBeenCalledWith(3);
    expect(audit.log).toHaveBeenCalledWith(
      'erasure',
      'patient',
      3,
      'GDPR right to erasure exercised'
    );
  });

  test('applyRetentionCleanup refuses when retention disabled', () => {
    const persistenceMethods = buildPersistenceStub();
    const persistence = persistenceMethods as unknown as PersistencePort;
    const settings: RetentionSettings = {
      enabled: false,
      patientRetentionMonths: 12,
      invoiceRetentionMonths: 12,
      auditLogRetentionMonths: 12,
      autoDeleteEnabled: false,
    };
    const useCases = new GdprUseCases(
      persistence,
      buildAuditStub(),
      buildAuditReadStub(),
      buildFileStub()
    );
    expect(useCases.applyRetentionCleanup(settings)).toEqual({
      success: false,
      error: 'Retention is not enabled',
    });
  });
});
