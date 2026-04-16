import type {
  Quote,
  QuoteListPageResult,
  QuoteListQuery,
  UpdateQuoteInput,
} from '@practice-manager/shared';

import type { PersistencePort } from '../persistence-port';
import type { AuditPort } from '../ports/audit-port';

export class QuoteUseCases {
  public constructor(
    private readonly persistence: PersistencePort,
    private readonly audit: AuditPort
  ) {}

  public listQuotesPage(params: QuoteListQuery): QuoteListPageResult {
    this.audit.log('read', 'quote', undefined, 'Retrieved paginated quote list');
    return this.persistence.listQuotesPage(params);
  }

  public getQuoteById(id: number): Quote | undefined {
    this.audit.log('read', 'quote', id, 'Retrieved quote');
    return this.persistence.getQuoteById(id);
  }

  public getNextQuoteIdentifier(): string {
    return this.persistence.getNextQuoteIdentifier();
  }

  public updateQuote(id: number, quote: UpdateQuoteInput): Quote {
    const updated = this.persistence.updateQuote(id, quote);
    this.audit.log('update', 'quote', id);
    return updated;
  }

  public deleteQuote(id: number): boolean {
    const result = this.persistence.deleteQuote(id);
    this.audit.log('delete', 'quote', id);
    return result;
  }
}
