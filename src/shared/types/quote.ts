/**
 * Quote domain types
 */

import type { BillingSession } from './billing';
import type { ManualRecipientInfo } from './pdf';

export interface Quote {
  id?: number;
  patientId?: number; // Optional - can be null for manual recipients
  patientName?: string; // Optional - can be manual recipient name
  manualRecipient?: ManualRecipientInfo; // For quotes with manual recipient
  sessions: BillingSession[];
  totalAmount: number;
  totalDuration: number;
  createdAt: string;
  savedPath?: string; // Path where the PDF was saved
  quoteValidityDays?: number;
  paymentConditions?: string;
  quoteIdentifier?: string; // Format: "devis-YYYY-NNN" (e.g., "devis-2025-001")
}

/**
 * Quote creation input
 */
export type CreateQuoteInput = Omit<Quote, 'id' | 'createdAt' | 'quoteIdentifier'>;

/**
 * Quote update input
 */
export type UpdateQuoteInput = Partial<Omit<Quote, 'id' | 'createdAt' | 'quoteIdentifier'>>;
