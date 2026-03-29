/**
 * PDF generation types
 */

import type { PractitionerInfo } from './practitioner';
import type { Patient } from './patient';
import type { BillingSession } from './billing';

export interface ManualRecipientInfo {
  name?: string;
  address?: string;
  postalCode?: string;
  city?: string;
}

export interface RecipientTopInfoSegment {
  text: string;
  bold?: boolean;
  color?: string;
}

export interface RecipientDisplayFields {
  name?: boolean;
  address?: boolean;
  postalCodeCity?: boolean;
  phone?: boolean;
  email?: boolean;
  socialSecurityNumber?: boolean;
  dateOfBirth?: boolean;
}

export const DEFAULT_RECIPIENT_DISPLAY_FIELDS: RecipientDisplayFields = {
  name: true,
  address: true,
  postalCodeCity: true,
  phone: false,
  email: false,
  socialSecurityNumber: false,
  dateOfBirth: false,
};

export interface BillingInfo {
  patient?: Patient;
  manualRecipient?: ManualRecipientInfo;
  recipientTopInfoSegments?: RecipientTopInfoSegment[][];
  recipientDisplayFields?: RecipientDisplayFields;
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
  documentType?: 'invoice' | 'quote';
  locale?: string;
  quoteValidityDays?: number;
  paymentConditions?: string;
}

export interface PDFGenerationResult {
  success: boolean;
  path?: string;
  error?: string;
}
