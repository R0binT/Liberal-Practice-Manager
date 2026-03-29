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
