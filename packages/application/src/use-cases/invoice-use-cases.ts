import type {
  Invoice,
  InvoiceListPageResult,
  InvoiceListQuery,
  UpdateInvoiceInput,
} from '@practice-manager/shared';

import type { PersistencePort } from '../persistence-port';
import type { AuditPort } from '../ports/audit-port';

export class InvoiceUseCases {
  public constructor(
    private readonly persistence: PersistencePort,
    private readonly audit: AuditPort
  ) {}

  public listInvoicesPage(params: InvoiceListQuery): InvoiceListPageResult {
    this.audit.log('read', 'invoice', undefined, 'Retrieved paginated invoice list');
    return this.persistence.listInvoicesPage(params);
  }

  public getInvoiceById(id: number): Invoice | undefined {
    this.audit.log('read', 'invoice', id, 'Retrieved invoice');
    return this.persistence.getInvoiceById(id);
  }

  public getNextInvoiceIdentifier(): string {
    return this.persistence.getNextInvoiceIdentifier();
  }

  public updateInvoice(id: number, invoice: UpdateInvoiceInput): Invoice {
    const updated = this.persistence.updateInvoice(id, invoice);
    this.audit.log('update', 'invoice', id);
    return updated;
  }

  public deleteInvoice(id: number): boolean {
    const result = this.persistence.deleteInvoice(id);
    this.audit.log('delete', 'invoice', id);
    return result;
  }
}
