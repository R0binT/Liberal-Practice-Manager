import type {
  BillingSession,
  BillingSessionListPageResult,
  BillingSessionListQuery,
  Invoice,
  InvoiceListPageResult,
  InvoiceListQuery,
  Patient,
  PatientListPageResult,
  PatientListQuery,
  Quote,
  QuoteListPageResult,
  QuoteListQuery,
} from '@practice-manager/shared';

const DEFAULT_PAGE_SIZE = 100;

export const collectAllPatients = (
  listPage: (params: PatientListQuery) => PatientListPageResult,
  base: Omit<PatientListQuery, 'page' | 'pageSize'>,
  pageSize: number = DEFAULT_PAGE_SIZE
): Patient[] => {
  const out: Patient[] = [];
  let page = 0;
  let totalCount = 0;
  for (;;) {
    const result = listPage({ ...base, page, pageSize });
    totalCount = result.totalCount;
    out.push(...result.patients);
    if (out.length >= totalCount || result.patients.length === 0) {
      break;
    }
    page += 1;
  }
  return out;
};

/**
 * Fetches all pages from {@link BillingSessionListQuery} without using a single full-table load.
 * Intended for GDPR portability and other exports that must include every row for a bounded filter.
 */
export const collectAllBillingSessionsWithPatient = (
  listPage: (params: BillingSessionListQuery) => BillingSessionListPageResult,
  base: Omit<BillingSessionListQuery, 'page' | 'pageSize'>,
  pageSize: number = DEFAULT_PAGE_SIZE
): (BillingSession & { patient: Patient })[] => {
  const out: (BillingSession & { patient: Patient })[] = [];
  let page = 0;
  let totalCount = 0;
  for (;;) {
    const result = listPage({ ...base, page, pageSize });
    totalCount = result.totalCount;
    out.push(...result.sessions);
    if (out.length >= totalCount || result.sessions.length === 0) {
      break;
    }
    page += 1;
  }
  return out;
};

export const collectAllInvoices = (
  listPage: (params: InvoiceListQuery) => InvoiceListPageResult,
  base: Omit<InvoiceListQuery, 'page' | 'pageSize'>,
  pageSize: number = DEFAULT_PAGE_SIZE
): Invoice[] => {
  const out: Invoice[] = [];
  let page = 0;
  let totalCount = 0;
  for (;;) {
    const result = listPage({ ...base, page, pageSize });
    totalCount = result.totalCount;
    out.push(...result.invoices);
    if (out.length >= totalCount || result.invoices.length === 0) {
      break;
    }
    page += 1;
  }
  return out;
};

export const collectAllQuotes = (
  listPage: (params: QuoteListQuery) => QuoteListPageResult,
  base: Omit<QuoteListQuery, 'page' | 'pageSize'>,
  pageSize: number = DEFAULT_PAGE_SIZE
): Quote[] => {
  const out: Quote[] = [];
  let page = 0;
  let totalCount = 0;
  for (;;) {
    const result = listPage({ ...base, page, pageSize });
    totalCount = result.totalCount;
    out.push(...result.quotes);
    if (out.length >= totalCount || result.quotes.length === 0) {
      break;
    }
    page += 1;
  }
  return out;
};
