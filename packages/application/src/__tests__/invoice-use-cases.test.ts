import type {
  Invoice,
  InvoiceListPageResult,
  InvoiceListQuery,
  UpdateInvoiceInput,
} from '@practice-manager/shared';

import type { PersistencePort } from '../persistence-port';
import type { AuditPort } from '../ports/audit-port';
import { InvoiceUseCases } from '../use-cases/invoice-use-cases';

describe('InvoiceUseCases', () => {
  const buildPersistenceStub = (): jest.Mocked<
    Pick<
      PersistencePort,
      'listInvoicesPage' | 'getInvoiceById' | 'getNextInvoiceIdentifier' | 'updateInvoice' | 'deleteInvoice'
    >
  > => ({
    listInvoicesPage: jest.fn(),
    getInvoiceById: jest.fn(),
    getNextInvoiceIdentifier: jest.fn(),
    updateInvoice: jest.fn(),
    deleteInvoice: jest.fn(),
  });

  const buildAuditStub = (): jest.Mocked<AuditPort> => ({
    log: jest.fn(),
  });

  test('listInvoicesPage audits read then lists', () => {
    const persistenceMethods = buildPersistenceStub();
    const audit = buildAuditStub();
    const persistence = persistenceMethods as unknown as PersistencePort;
    const query: InvoiceListQuery = {
      patientNameQuery: '',
      createdFrom: '',
      createdTo: '',
      page: 0,
      pageSize: 10,
    };
    const page: InvoiceListPageResult = { invoices: [], totalCount: 0 };
    persistenceMethods.listInvoicesPage.mockReturnValue(page);
    const useCases = new InvoiceUseCases(persistence, audit);
    expect(useCases.listInvoicesPage(query)).toBe(page);
    expect(audit.log).toHaveBeenCalledWith(
      'read',
      'invoice',
      undefined,
      'Retrieved paginated invoice list'
    );
    expect(persistenceMethods.listInvoicesPage).toHaveBeenCalledWith(query);
  });

  test('getNextInvoiceIdentifier does not audit', () => {
    const persistenceMethods = buildPersistenceStub();
    const audit = buildAuditStub();
    const persistence = persistenceMethods as unknown as PersistencePort;
    persistenceMethods.getNextInvoiceIdentifier.mockReturnValue('FAC-2026-001');
    const useCases = new InvoiceUseCases(persistence, audit);
    expect(useCases.getNextInvoiceIdentifier()).toBe('FAC-2026-001');
    expect(audit.log).not.toHaveBeenCalled();
  });

  test('updateInvoice persists then audits', () => {
    const persistenceMethods = buildPersistenceStub();
    const audit = buildAuditStub();
    const persistence = persistenceMethods as unknown as PersistencePort;
    const patch: UpdateInvoiceInput = { totalAmount: 100 };
    const updated: Invoice = {
      id: 1,
      sessions: [],
      totalAmount: 100,
      totalDuration: 60,
      createdAt: '2026-01-01',
    };
    persistenceMethods.updateInvoice.mockReturnValue(updated);
    const useCases = new InvoiceUseCases(persistence, audit);
    expect(useCases.updateInvoice(1, patch)).toBe(updated);
    expect(persistenceMethods.updateInvoice).toHaveBeenCalledWith(1, patch);
    expect(audit.log).toHaveBeenCalledWith('update', 'invoice', 1);
  });

  test('getInvoiceById audits the read and returns the invoice', () => {
    const persistenceMethods = buildPersistenceStub();
    const audit = buildAuditStub();
    const persistence = persistenceMethods as unknown as PersistencePort;
    const invoice: Invoice = {
      id: 9,
      sessions: [],
      totalAmount: 40,
      totalDuration: 30,
      createdAt: '2026-02-01',
    };
    persistenceMethods.getInvoiceById.mockReturnValue(invoice);
    const useCases = new InvoiceUseCases(persistence, audit);
    expect(useCases.getInvoiceById(9)).toBe(invoice);
    expect(audit.log).toHaveBeenCalledWith('read', 'invoice', 9, 'Retrieved invoice');
  });

  test('deleteInvoice audits the delete and returns the persistence result', () => {
    const persistenceMethods = buildPersistenceStub();
    const audit = buildAuditStub();
    const persistence = persistenceMethods as unknown as PersistencePort;
    persistenceMethods.deleteInvoice.mockReturnValue(false);
    const useCases = new InvoiceUseCases(persistence, audit);
    expect(useCases.deleteInvoice(9)).toBe(false);
    expect(persistenceMethods.deleteInvoice).toHaveBeenCalledWith(9);
    expect(audit.log).toHaveBeenCalledWith('delete', 'invoice', 9);
  });
});
