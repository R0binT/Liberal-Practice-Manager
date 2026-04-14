import type { Invoice } from '@practice-manager/shared';

export type { CreateInvoiceInput, Invoice, UpdateInvoiceInput } from '@practice-manager/shared';

/** Filters for paginated invoice history (renderer → main). Dates: `YYYY-MM-DD`, empty = no bound. */
export type InvoiceListQuery = {
  readonly patientId?: number;
  readonly patientNameQuery: string;
  readonly createdFrom: string;
  readonly createdTo: string;
  readonly page: number;
  readonly pageSize: number;
};

export type InvoiceListPageResult = {
  readonly invoices: Invoice[];
  readonly totalCount: number;
};
