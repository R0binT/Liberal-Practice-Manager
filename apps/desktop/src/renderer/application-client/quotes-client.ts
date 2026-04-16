import type {
  Quote,
  QuoteListPageResult,
  QuoteListQuery,
  UpdateQuoteInput,
} from '../../shared/types';
import type { PDFGenerationResult } from '../../shared/types/pdf';

export const getNextQuoteIdentifier = async (): Promise<string> =>
  window.electronAPI.quotes.getNextIdentifier();

export const listQuotesPage = async (query: QuoteListQuery): Promise<QuoteListPageResult> =>
  window.electronAPI.quotes.listPage(query);

export const getQuoteById = async (id: number): Promise<Quote | undefined> =>
  window.electronAPI.quotes.getById(id);

export const updateQuote = async (id: number, quote: UpdateQuoteInput): Promise<Quote> =>
  window.electronAPI.quotes.update(id, quote);

export const deleteQuote = async (id: number): Promise<boolean> =>
  window.electronAPI.quotes.delete(id);

export const regenerateQuote = async (quoteId: number): Promise<PDFGenerationResult> =>
  window.electronAPI.quotes.regenerate(quoteId);
