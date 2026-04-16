import type { Invoice, InvoiceListPageResult, InvoiceListQuery } from '@practice-manager/shared';

import { getInvoiceUseCases } from '@/composition/root';

export const listInvoicesPage = async (
  query: InvoiceListQuery
): Promise<InvoiceListPageResult> => {
  const useCases = await getInvoiceUseCases();
  return useCases.listInvoicesPage(query);
};

export const getInvoiceById = async (id: number): Promise<Invoice | undefined> => {
  const useCases = await getInvoiceUseCases();
  return useCases.getInvoiceById(id);
};
