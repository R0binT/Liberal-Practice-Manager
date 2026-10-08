import {
  DEFAULT_RETENTION_SETTINGS,
  type AuditLogEntry,
  type DpiaData,
  type Patient,
  type RetentionSettings,
  type RopaData,
} from '@practice-manager/shared';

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
    persistenceMethods.listBillingSessionsPage.mockReturnValue({
      sessions: [
        {
          id: 5,
          patientId: 1,
          date: '2026-04-01',
          duration: 30,
          price: 40,
          patient,
        },
      ],
      totalCount: 1,
    });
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
    expect(payload?.billingSessions).toEqual([
      { id: 5, patientId: 1, date: '2026-04-01', duration: 30, price: 40 },
    ]);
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

  test('erasePatientData does not delete the patient when anonymize fails', () => {
    const persistenceMethods = buildPersistenceStub();
    const audit = buildAuditStub();
    const persistence = persistenceMethods as unknown as PersistencePort;
    persistenceMethods.getPatientById.mockReturnValue({ id: 3, firstName: 'X', lastName: 'Y' });
    persistenceMethods.getInvoiceSavedPathsByPatient.mockReturnValue(['/a.pdf']);
    persistenceMethods.getQuoteSavedPathsByPatient.mockReturnValue([]);
    persistenceMethods.anonymizePatientInQuoteSessions.mockImplementation(() => {
      throw new Error('Failed to anonymize quotes sessions for ids: 4');
    });
    const files = buildFileStub();
    const useCases = new GdprUseCases(persistence, audit, buildAuditReadStub(), files);
    expect(() => useCases.erasePatientData(3)).toThrow(
      'Failed to anonymize quotes sessions for ids: 4'
    );
    expect(persistenceMethods.deletePatient).not.toHaveBeenCalled();
    expect(files.tryUnlinkIfExists).not.toHaveBeenCalled();
    expect(audit.log).not.toHaveBeenCalled();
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

  test('getAuditLog and getAuditLogCount delegate to the read port', () => {
    const auditRead = buildAuditReadStub();
    const entries: AuditLogEntry[] = [
      {
        id: 1,
        timestamp: '2026-01-01T00:00:00.000Z',
        action: 'read',
        entityType: 'patient',
        createdAt: '2026-01-01T00:00:00.000Z',
      },
    ];
    auditRead.getLog.mockReturnValue(entries);
    auditRead.getLogCount.mockReturnValue(1);
    const useCases = new GdprUseCases(
      buildPersistenceStub() as unknown as PersistencePort,
      buildAuditStub(),
      auditRead,
      buildFileStub()
    );
    const filters = { entityType: 'patient' as const, entityId: 4 };
    expect(useCases.getAuditLog(filters)).toBe(entries);
    expect(useCases.getAuditLogCount(filters)).toBe(1);
    expect(auditRead.getLog).toHaveBeenCalledWith(filters);
    expect(auditRead.getLogCount).toHaveBeenCalledWith(filters);
  });

  test('logPortabilityExport writes the export audit', () => {
    const audit = buildAuditStub();
    const useCases = new GdprUseCases(
      buildPersistenceStub() as unknown as PersistencePort,
      audit,
      buildAuditReadStub(),
      buildFileStub()
    );
    useCases.logPortabilityExport(4);
    expect(audit.log).toHaveBeenCalledWith(
      'export',
      'patient',
      4,
      'GDPR data portability export'
    );
  });

  test('erasePatientData does not audit success when delete returns false', () => {
    const persistenceMethods = buildPersistenceStub();
    const audit = buildAuditStub();
    const persistence = persistenceMethods as unknown as PersistencePort;
    persistenceMethods.getPatientById.mockReturnValue({ id: 3, firstName: 'X', lastName: 'Y' });
    persistenceMethods.getInvoiceSavedPathsByPatient.mockReturnValue(['/a.pdf']);
    persistenceMethods.getQuoteSavedPathsByPatient.mockReturnValue(['/b.pdf']);
    persistenceMethods.deletePatient.mockReturnValue(false);
    const files = buildFileStub();
    const useCases = new GdprUseCases(persistence, audit, buildAuditReadStub(), files);
    expect(useCases.erasePatientData(3)).toEqual({
      success: false,
      error: 'Patient could not be deleted',
    });
    expect(files.tryUnlinkIfExists).toHaveBeenCalledWith('/a.pdf');
    expect(files.tryUnlinkIfExists).toHaveBeenCalledWith('/b.pdf');
    expect(audit.log).not.toHaveBeenCalled();
  });

  test('loadRetentionSettings returns defaults when meta is missing', () => {
    const persistenceMethods = buildPersistenceStub();
    persistenceMethods.getMetaValue.mockReturnValue(undefined);
    const useCases = new GdprUseCases(
      persistenceMethods as unknown as PersistencePort,
      buildAuditStub(),
      buildAuditReadStub(),
      buildFileStub()
    );
    expect(useCases.loadRetentionSettings()).toEqual(DEFAULT_RETENTION_SETTINGS);
  });

  test('loadRetentionSettings returns defaults when stored JSON is invalid', () => {
    const persistenceMethods = buildPersistenceStub();
    persistenceMethods.getMetaValue.mockReturnValue('{');
    const useCases = new GdprUseCases(
      persistenceMethods as unknown as PersistencePort,
      buildAuditStub(),
      buildAuditReadStub(),
      buildFileStub()
    );
    expect(useCases.loadRetentionSettings()).toEqual(DEFAULT_RETENTION_SETTINGS);
  });

  test('loadRetentionSettings returns stored settings', () => {
    const stored: RetentionSettings = {
      enabled: true,
      patientRetentionMonths: 12,
      invoiceRetentionMonths: 24,
      auditLogRetentionMonths: 6,
      autoDeleteEnabled: true,
    };
    const persistenceMethods = buildPersistenceStub();
    persistenceMethods.getMetaValue.mockReturnValue(JSON.stringify(stored));
    const useCases = new GdprUseCases(
      persistenceMethods as unknown as PersistencePort,
      buildAuditStub(),
      buildAuditReadStub(),
      buildFileStub()
    );
    expect(useCases.loadRetentionSettings()).toEqual(stored);
  });

  test('saveRetentionSettings persists JSON and audits', () => {
    const persistenceMethods = buildPersistenceStub();
    const audit = buildAuditStub();
    const settings: RetentionSettings = {
      enabled: true,
      patientRetentionMonths: 12,
      invoiceRetentionMonths: 24,
      auditLogRetentionMonths: 6,
      autoDeleteEnabled: false,
    };
    const useCases = new GdprUseCases(
      persistenceMethods as unknown as PersistencePort,
      audit,
      buildAuditReadStub(),
      buildFileStub()
    );
    useCases.saveRetentionSettings(settings);
    expect(persistenceMethods.setMetaValue).toHaveBeenCalledWith(
      'retention_settings',
      JSON.stringify(settings)
    );
    expect(audit.log).toHaveBeenCalledWith(
      'update',
      'system',
      undefined,
      'Retention settings updated'
    );
  });

  test('getRetentionPreview is empty when retention is disabled', () => {
    const persistenceMethods = buildPersistenceStub();
    const settings: RetentionSettings = {
      enabled: false,
      patientRetentionMonths: 12,
      invoiceRetentionMonths: 12,
      auditLogRetentionMonths: 12,
      autoDeleteEnabled: false,
    };
    const useCases = new GdprUseCases(
      persistenceMethods as unknown as PersistencePort,
      buildAuditStub(),
      buildAuditReadStub(),
      buildFileStub()
    );
    expect(useCases.getRetentionPreview(settings)).toEqual({
      expiredPatientIds: [],
      expiredAuditLogCount: 0,
    });
    expect(persistenceMethods.getExpiredPatientIds).not.toHaveBeenCalled();
  });

  test('getRetentionPreview counts expired patients and audit rows', () => {
    const persistenceMethods = buildPersistenceStub();
    persistenceMethods.getExpiredPatientIds.mockReturnValue([1, 2]);
    persistenceMethods.getAuditLogCount.mockReturnValue(5);
    const settings: RetentionSettings = {
      enabled: true,
      patientRetentionMonths: 18,
      invoiceRetentionMonths: 12,
      auditLogRetentionMonths: 6,
      autoDeleteEnabled: true,
    };
    const useCases = new GdprUseCases(
      persistenceMethods as unknown as PersistencePort,
      buildAuditStub(),
      buildAuditReadStub(),
      buildFileStub()
    );
    expect(useCases.getRetentionPreview(settings)).toEqual({
      expiredPatientIds: [1, 2],
      expiredAuditLogCount: 5,
    });
    expect(persistenceMethods.getExpiredPatientIds).toHaveBeenCalledWith(18);
    expect(persistenceMethods.getAuditLogCount).toHaveBeenCalledWith(
      expect.objectContaining({ endDate: expect.any(String) })
    );
  });

  test('applyRetentionCleanup deletes expired rows and counts unlinked files', () => {
    const persistenceMethods = buildPersistenceStub();
    const audit = buildAuditStub();
    const files = buildFileStub();
    files.tryUnlinkIfExists.mockImplementation((filePath: string) => filePath.endsWith('-ok.pdf'));
    persistenceMethods.getExpiredPatientIds.mockReturnValue([7, 8]);
    persistenceMethods.getInvoiceSavedPathsByPatient.mockImplementation((patientId: number) =>
      patientId === 7 ? ['/inv-ok.pdf', '/inv-miss.pdf'] : []
    );
    persistenceMethods.getQuoteSavedPathsByPatient.mockImplementation((patientId: number) =>
      patientId === 7 ? ['/quote-ok.pdf', '/quote-miss.pdf'] : []
    );
    persistenceMethods.deletePatient.mockImplementation((patientId: number) => patientId === 7);
    persistenceMethods.getExpiredInvoiceRecords.mockReturnValue([
      { id: 1, savedPath: '/expired-inv-ok.pdf' },
      { id: 2 },
      { id: 3, savedPath: '/expired-inv-miss.pdf' },
    ]);
    persistenceMethods.getExpiredQuoteRecords.mockReturnValue([
      { id: 4 },
      { id: 5, savedPath: '/expired-quote-ok.pdf' },
      { id: 6, savedPath: '/expired-quote-miss.pdf' },
    ]);
    persistenceMethods.deleteInvoicesByIds.mockReturnValue(3);
    persistenceMethods.deleteQuotesByIds.mockReturnValue(3);
    persistenceMethods.purgeExpiredAuditLogs.mockReturnValue(9);
    const settings: RetentionSettings = {
      enabled: true,
      patientRetentionMonths: 24,
      invoiceRetentionMonths: 36,
      auditLogRetentionMonths: 12,
      autoDeleteEnabled: true,
    };
    const useCases = new GdprUseCases(
      persistenceMethods as unknown as PersistencePort,
      audit,
      buildAuditReadStub(),
      files
    );
    const actual = useCases.applyRetentionCleanup(settings);
    expect(actual).toEqual({
      success: true,
      purgedLogs: 9,
      deletedPatientsCount: 1,
      deletedInvoicesCount: 3,
      deletedQuotesCount: 3,
      deletedInvoicePdfsCount: 2,
      deletedQuotePdfsCount: 2,
    });
    expect(persistenceMethods.deletePatient).toHaveBeenCalledWith(8);
    expect(persistenceMethods.deleteInvoicesByIds).toHaveBeenCalledWith([1, 2, 3]);
    expect(persistenceMethods.deleteQuotesByIds).toHaveBeenCalledWith([4, 5, 6]);
    expect(files.tryUnlinkIfExists).toHaveBeenCalledWith('/inv-ok.pdf');
    expect(files.tryUnlinkIfExists).not.toHaveBeenCalledWith(undefined);
    const [, rawSettings] = persistenceMethods.setMetaValue.mock.calls[0];
    const saved = JSON.parse(rawSettings) as RetentionSettings;
    expect(saved.lastCleanupDate).toEqual(expect.any(String));
    expect(audit.log).toHaveBeenCalledWith(
      'delete',
      'system',
      undefined,
      expect.stringContaining('Retention cleanup')
    );
  });

  test('getDpia returns null when nothing is stored', () => {
    const persistenceMethods = buildPersistenceStub();
    persistenceMethods.getMetaValue.mockReturnValue(undefined);
    const useCases = new GdprUseCases(
      persistenceMethods as unknown as PersistencePort,
      buildAuditStub(),
      buildAuditReadStub(),
      buildFileStub()
    );
    expect(useCases.getDpia()).toBeNull();
  });

  test('getDpia throws when stored JSON is unreadable', () => {
    const persistenceMethods = buildPersistenceStub();
    persistenceMethods.getMetaValue.mockReturnValue('{');
    const useCases = new GdprUseCases(
      persistenceMethods as unknown as PersistencePort,
      buildAuditStub(),
      buildAuditReadStub(),
      buildFileStub()
    );
    expect(() => useCases.getDpia()).toThrow('Stored DPIA is unreadable');
  });

  test('getDpia returns parsed data', () => {
    const stored: DpiaData = { controllerName: 'Cabinet' };
    const persistenceMethods = buildPersistenceStub();
    persistenceMethods.getMetaValue.mockReturnValue(JSON.stringify(stored));
    const useCases = new GdprUseCases(
      persistenceMethods as unknown as PersistencePort,
      buildAuditStub(),
      buildAuditReadStub(),
      buildFileStub()
    );
    expect(useCases.getDpia()).toEqual(stored);
  });

  test('saveDpia stamps lastUpdated and audits', () => {
    const persistenceMethods = buildPersistenceStub();
    const audit = buildAuditStub();
    const useCases = new GdprUseCases(
      persistenceMethods as unknown as PersistencePort,
      audit,
      buildAuditReadStub(),
      buildFileStub()
    );
    useCases.saveDpia({ controllerName: 'Cabinet' });
    const [, raw] = persistenceMethods.setMetaValue.mock.calls[0];
    const saved = JSON.parse(raw) as DpiaData;
    expect(persistenceMethods.setMetaValue).toHaveBeenCalledWith('dpia_data', raw);
    expect(saved.controllerName).toBe('Cabinet');
    expect(saved.lastUpdated).toEqual(expect.any(String));
    expect(audit.log).toHaveBeenCalledWith('update', 'system', undefined, 'DPIA updated');
  });

  test('getRopa returns null when nothing is stored', () => {
    const persistenceMethods = buildPersistenceStub();
    persistenceMethods.getMetaValue.mockReturnValue(undefined);
    const useCases = new GdprUseCases(
      persistenceMethods as unknown as PersistencePort,
      buildAuditStub(),
      buildAuditReadStub(),
      buildFileStub()
    );
    expect(useCases.getRopa()).toBeNull();
  });

  test('getRopa throws when stored JSON is unreadable', () => {
    const persistenceMethods = buildPersistenceStub();
    persistenceMethods.getMetaValue.mockReturnValue('{');
    const useCases = new GdprUseCases(
      persistenceMethods as unknown as PersistencePort,
      buildAuditStub(),
      buildAuditReadStub(),
      buildFileStub()
    );
    expect(() => useCases.getRopa()).toThrow('Stored ROPA is unreadable');
  });

  test('getRopa returns parsed data', () => {
    const stored: RopaData = { controllerName: 'Cabinet' };
    const persistenceMethods = buildPersistenceStub();
    persistenceMethods.getMetaValue.mockReturnValue(JSON.stringify(stored));
    const useCases = new GdprUseCases(
      persistenceMethods as unknown as PersistencePort,
      buildAuditStub(),
      buildAuditReadStub(),
      buildFileStub()
    );
    expect(useCases.getRopa()).toEqual(stored);
  });

  test('saveRopa stamps lastUpdated and audits', () => {
    const persistenceMethods = buildPersistenceStub();
    const audit = buildAuditStub();
    const useCases = new GdprUseCases(
      persistenceMethods as unknown as PersistencePort,
      audit,
      buildAuditReadStub(),
      buildFileStub()
    );
    useCases.saveRopa({ controllerName: 'Cabinet' });
    const [, raw] = persistenceMethods.setMetaValue.mock.calls[0];
    const saved = JSON.parse(raw) as RopaData;
    expect(persistenceMethods.setMetaValue).toHaveBeenCalledWith('ropa_data', raw);
    expect(saved.controllerName).toBe('Cabinet');
    expect(saved.lastUpdated).toEqual(expect.any(String));
    expect(audit.log).toHaveBeenCalledWith('update', 'system', undefined, 'ROPA updated');
  });
});
