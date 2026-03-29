/**
 * Invoice domain types
 */

import type { BillingSession, PaymentStatus, PaymentMethod } from './billing';
import type { ManualRecipientInfo, RecipientDisplayFields, RecipientTopInfoSegment } from './pdf';

export interface Invoice {
  id?: number;
  patientId?: number;
  patientName?: string;
  manualRecipient?: ManualRecipientInfo;
  recipientTopInfoSegments?: RecipientTopInfoSegment[][];
  recipientDisplayFields?: RecipientDisplayFields;
  sessions: BillingSession[];
  totalAmount: number;
  totalDuration: number;
  periodStart?: string;
  periodEnd?: string;
  createdAt: string;
  savedPath?: string;
  paymentStatus?: PaymentStatus;
  paymentMethod?: PaymentMethod;
  paidAt?: string;
  invoiceIdentifier?: string;
}

export type CreateInvoiceInput = Omit<
  Invoice,
  'id' | 'createdAt' | 'invoiceIdentifier'
>;
export type UpdateInvoiceInput = Partial<
  Omit<Invoice, 'id' | 'createdAt' | 'invoiceIdentifier'>
>;
