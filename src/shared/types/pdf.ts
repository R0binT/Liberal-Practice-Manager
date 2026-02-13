/**
 * PDF generation types
 */

import type { PractitionerInfo } from './practitioner';

import type { Patient, BillingSession } from './index';

/**
 * Manual recipient information (for quotes)
 */
export interface ManualRecipientInfo {
  name?: string; // Single field for name (can be person or company)
  address?: string;
  postalCode?: string;
  city?: string;
}

/** Segment for WYSIWYG recipient top info (bold, color) */
export interface RecipientTopInfoSegment {
  text: string;
  bold?: boolean;
  color?: string; // hex e.g. #ff0000
}

/**
 * Billing information for PDF generation
 */
export interface BillingInfo {
  patient?: Patient;
  manualRecipient?: ManualRecipientInfo;
  /** Optional rich text under DESTINATAIRE (array of lines, each line = segments) */
  recipientTopInfoSegments?: RecipientTopInfoSegment[][];
  sessions: BillingSession[];
  totalAmount: number;
  totalDuration: number;
  periodStart?: string;
  periodEnd?: string;
  psychologistInfo?: PractitionerInfo;
  signaturePath?: string;
  invoiceId?: number;
  invoiceDate?: string;
  invoiceIdentifier?: string;
  documentType?: 'invoice' | 'quote'; // 'invoice' for FACTURE, 'quote' for DEVIS
  /** UI locale for PDF strings (e.g. 'fr', 'en'). Defaults to 'fr' */
  locale?: string;
  // Quote-specific fields
  quoteValidityDays?: number; // Quote validity period in days
  paymentConditions?: string; // Payment conditions
}

/**
 * PDF generation result
 */
export interface PDFGenerationResult {
  success: boolean;
  path?: string;
  error?: string;
}
