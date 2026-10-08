import type { AppDataSnapshot } from '../types/app-data-snapshot';

import type { PersistencePort } from '../persistence-port';
import type { AuditPort } from '../ports/audit-port';
import { DataBackupUseCases } from '../use-cases/data-backup-use-cases';

describe('DataBackupUseCases', () => {
  test('exportFullSnapshot delegates to persistence', () => {
    const snapshot: AppDataSnapshot = {
      patients: [],
      billingSessions: [],
      invoices: [],
      quotes: [],
      reminderRules: [],
      reminderDeliveryLog: [],
      nextPatientId: 1,
      nextSessionId: 1,
      nextInvoiceId: 1,
      nextQuoteId: 1,
      invoiceCountersByYear: {},
      quoteCountersByYear: {},
    };
    const persistence: Pick<PersistencePort, 'exportData' | 'importData'> = {
      exportData: jest.fn().mockReturnValue(snapshot),
      importData: jest.fn(),
    };
    const audit: AuditPort = { log: jest.fn() };
    const useCases = new DataBackupUseCases(persistence as PersistencePort, audit);
    expect(useCases.exportFullSnapshot()).toBe(snapshot);
    expect(persistence.exportData).toHaveBeenCalled();
  });

  test('logFullDataImport writes audit', () => {
    const persistence: Pick<PersistencePort, 'exportData' | 'importData'> = {
      exportData: jest.fn(),
      importData: jest.fn(),
    };
    const audit: jest.Mocked<AuditPort> = { log: jest.fn() };
    const useCases = new DataBackupUseCases(persistence as PersistencePort, audit);
    useCases.logFullDataImport();
    expect(audit.log).toHaveBeenCalledWith('import', 'system', undefined, 'Full data import');
  });

  test('importFullSnapshot delegates to persistence', () => {
    const snapshot: AppDataSnapshot = {
      patients: [],
      billingSessions: [],
      invoices: [],
      quotes: [],
      reminderRules: [],
      reminderDeliveryLog: [],
      nextPatientId: 1,
      nextSessionId: 1,
      nextInvoiceId: 1,
      nextQuoteId: 1,
      invoiceCountersByYear: {},
      quoteCountersByYear: {},
    };
    const persistence: jest.Mocked<Pick<PersistencePort, 'exportData' | 'importData'>> = {
      exportData: jest.fn(),
      importData: jest.fn(),
    };
    const audit: AuditPort = { log: jest.fn() };
    const useCases = new DataBackupUseCases(persistence as unknown as PersistencePort, audit);
    useCases.importFullSnapshot(snapshot);
    expect(persistence.importData).toHaveBeenCalledWith(snapshot);
  });

  test('logFullDataExport writes audit', () => {
    const persistence: Pick<PersistencePort, 'exportData' | 'importData'> = {
      exportData: jest.fn(),
      importData: jest.fn(),
    };
    const audit: jest.Mocked<AuditPort> = { log: jest.fn() };
    const useCases = new DataBackupUseCases(persistence as PersistencePort, audit);
    useCases.logFullDataExport();
    expect(audit.log).toHaveBeenCalledWith('export', 'system', undefined, 'Full data export');
  });
});
