import type {
  BillingSession,
  Invoice,
  Patient,
  Practitioner,
  Quote,
} from '@practice-manager/shared';

/**
 * Portable backup/restore payload produced by {@link PersistencePort.exportData}.
 */
export type AppDataSnapshot = {
  readonly patients: readonly Patient[];
  readonly billingSessions: readonly BillingSession[];
  readonly invoices: readonly Invoice[];
  readonly quotes: readonly Quote[];
  readonly practitioner?: Practitioner;
  readonly nextPatientId: number;
  readonly nextSessionId: number;
  readonly nextInvoiceId: number;
  readonly nextQuoteId: number;
  readonly invoiceCountersByYear: Readonly<Record<string, number>>;
  readonly quoteCountersByYear: Readonly<Record<string, number>>;
};
