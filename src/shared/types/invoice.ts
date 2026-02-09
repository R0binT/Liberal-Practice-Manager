/**
 * Invoice domain types
 */

import type { BillingSession, PaymentStatus, PaymentMethod } from './billing';
import type { ManualRecipientInfo, RecipientTopInfoSegment } from './pdf';

export interface Invoice {
  id?: number;
  patientId?: number; // Optional - can be null for manual recipients
  patientName?: string; // Optional - can be manual recipient name
  manualRecipient?: ManualRecipientInfo; // For invoices with manual recipient
  /** Optional rich text under DESTINATAIRE (info above recipient), persisted for PDF regeneration */
  recipientTopInfoSegments?: RecipientTopInfoSegment[][];
  sessions: BillingSession[];
  totalAmount: number;
  totalDuration: number;
  periodStart?: string;
  periodEnd?: string;
  createdAt: string;
  savedPath?: string; // Path where the PDF was saved
  paymentStatus?: PaymentStatus;
  paymentMethod?: PaymentMethod;
  paidAt?: string; // Date when payment was received
  invoiceIdentifier?: string; // Format: "facture-YYYY-NNN" (e.g., "facture-2025-001")
}

/**
 * Invoice creation input
 */
export type CreateInvoiceInput = Omit<Invoice, 'id' | 'createdAt' | 'invoiceIdentifier'>;

/**
 * Invoice update input
 */
export type UpdateInvoiceInput = Partial<Omit<Invoice, 'id' | 'createdAt' | 'invoiceIdentifier'>>;
