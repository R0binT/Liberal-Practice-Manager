import type {
  Quote,
  QuoteListPageResult,
  QuoteListQuery,
  UpdateQuoteInput,
} from '@practice-manager/shared';

import type { PersistencePort } from '../persistence-port';
import type { AuditPort } from '../ports/audit-port';
import { QuoteUseCases } from '../use-cases/quote-use-cases';

describe('QuoteUseCases', () => {
  const buildPersistenceStub = (): jest.Mocked<
    Pick<
      PersistencePort,
      'listQuotesPage' | 'getQuoteById' | 'getNextQuoteIdentifier' | 'updateQuote' | 'deleteQuote'
    >
  > => ({
    listQuotesPage: jest.fn(),
    getQuoteById: jest.fn(),
    getNextQuoteIdentifier: jest.fn(),
    updateQuote: jest.fn(),
    deleteQuote: jest.fn(),
  });

  const buildAuditStub = (): jest.Mocked<AuditPort> => ({
    log: jest.fn(),
  });

  test('listQuotesPage audits read then lists', () => {
    const persistenceMethods = buildPersistenceStub();
    const audit = buildAuditStub();
    const persistence = persistenceMethods as unknown as PersistencePort;
    const query: QuoteListQuery = {
      patientNameQuery: '',
      createdFrom: '',
      createdTo: '',
      page: 0,
      pageSize: 10,
    };
    const page: QuoteListPageResult = { quotes: [], totalCount: 0, patientNames: [] };
    persistenceMethods.listQuotesPage.mockReturnValue(page);
    const useCases = new QuoteUseCases(persistence, audit);
    expect(useCases.listQuotesPage(query)).toBe(page);
    expect(audit.log).toHaveBeenCalledWith(
      'read',
      'quote',
      undefined,
      'Retrieved paginated quote list'
    );
  });

  test('getNextQuoteIdentifier does not audit', () => {
    const persistenceMethods = buildPersistenceStub();
    const audit = buildAuditStub();
    const persistence = persistenceMethods as unknown as PersistencePort;
    persistenceMethods.getNextQuoteIdentifier.mockReturnValue('DEV-2026-001');
    const useCases = new QuoteUseCases(persistence, audit);
    expect(useCases.getNextQuoteIdentifier()).toBe('DEV-2026-001');
    expect(audit.log).not.toHaveBeenCalled();
  });

  test('deleteQuote audits delete', () => {
    const persistenceMethods = buildPersistenceStub();
    const audit = buildAuditStub();
    const persistence = persistenceMethods as unknown as PersistencePort;
    persistenceMethods.deleteQuote.mockReturnValue(true);
    const useCases = new QuoteUseCases(persistence, audit);
    expect(useCases.deleteQuote(4)).toBe(true);
    expect(audit.log).toHaveBeenCalledWith('delete', 'quote', 4);
  });

  test('updateQuote persists then audits', () => {
    const persistenceMethods = buildPersistenceStub();
    const audit = buildAuditStub();
    const persistence = persistenceMethods as unknown as PersistencePort;
    const patch: UpdateQuoteInput = { totalAmount: 200 };
    const updated: Quote = {
      id: 2,
      sessions: [],
      totalAmount: 200,
      totalDuration: 60,
      createdAt: '2026-01-01',
    };
    persistenceMethods.updateQuote.mockReturnValue(updated);
    const useCases = new QuoteUseCases(persistence, audit);
    expect(useCases.updateQuote(2, patch)).toBe(updated);
    expect(audit.log).toHaveBeenCalledWith('update', 'quote', 2);
  });

  test('getQuoteById audits the read and returns the quote', () => {
    const persistenceMethods = buildPersistenceStub();
    const audit = buildAuditStub();
    const persistence = persistenceMethods as unknown as PersistencePort;
    const quote: Quote = {
      id: 6,
      sessions: [],
      totalAmount: 90,
      totalDuration: 45,
      createdAt: '2026-03-01',
    };
    persistenceMethods.getQuoteById.mockReturnValue(quote);
    const useCases = new QuoteUseCases(persistence, audit);
    expect(useCases.getQuoteById(6)).toBe(quote);
    expect(audit.log).toHaveBeenCalledWith('read', 'quote', 6, 'Retrieved quote');
  });
});
