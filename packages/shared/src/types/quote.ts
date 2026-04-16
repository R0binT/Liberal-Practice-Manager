/**
 * Quote domain types
 */

import type { BillingSession } from './billing';
import type { ManualRecipientInfo, RecipientDisplayFields } from './pdf';

export interface Quote {
  id?: number;
  patientId?: number;
  patientName?: string;
  manualRecipient?: ManualRecipientInfo;
  recipientDisplayFields?: RecipientDisplayFields;
  sessions: BillingSession[];
  totalAmount: number;
  totalDuration: number;
  createdAt: string;
  savedPath?: string;
  quoteValidityDays?: number;
  paymentConditions?: string;
  quoteIdentifier?: string;
}

export type CreateQuoteInput = Omit<Quote, 'id' | 'createdAt' | 'quoteIdentifier'>;
export type UpdateQuoteInput = Partial<
  Omit<Quote, 'id' | 'createdAt' | 'quoteIdentifier'>
>;

export type QuoteListQuery = {
  readonly patientNameQuery: string;
  readonly createdFrom: string;
  readonly createdTo: string;
  readonly page: number;
  readonly pageSize: number;
  /** When set, restricts results to this patient (SQL filter). */
  readonly patientId?: number;
};

export type QuoteListPageResult = {
  readonly quotes: Quote[];
  readonly totalCount: number;
  readonly patientNames: string[];
};
