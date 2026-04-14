export type { CreateQuoteInput, Quote, UpdateQuoteInput } from '@practice-manager/shared';

export type QuoteListQuery = {
  readonly patientNameQuery: string;
  readonly createdFrom: string;
  readonly createdTo: string;
  readonly page: number;
  readonly pageSize: number;
};

export type QuoteListPageResult = {
  readonly quotes: import('@practice-manager/shared').Quote[];
  readonly totalCount: number;
  readonly patientNames: string[];
};
