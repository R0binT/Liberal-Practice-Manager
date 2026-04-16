import type { Quote, QuoteListPageResult, QuoteListQuery } from '@practice-manager/shared';

import { getQuoteUseCases } from '@/composition/root';

export const listQuotesPage = async (query: QuoteListQuery): Promise<QuoteListPageResult> => {
  const useCases = await getQuoteUseCases();
  return useCases.listQuotesPage(query);
};

export const getQuoteById = async (id: number): Promise<Quote | undefined> => {
  const useCases = await getQuoteUseCases();
  return useCases.getQuoteById(id);
};
