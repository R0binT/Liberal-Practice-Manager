/**
 * Billing domain types
 */

/**
 * Payment status enumeration
 */
export enum PaymentStatus {
  UNPAID = 'unpaid',
  PAID = 'paid',
}

/**
 * Payment method enumeration
 */
export enum PaymentMethod {
  CASH = 'cash',
  CREDIT_CARD = 'credit_card',
  CHECK = 'check',
  BANK_TRANSFER = 'bank_transfer',
  OTHER = 'other',
}

export interface BillingSession {
  id?: number;
  patientId: number;
  date: string;
  duration: number;
  price: number;
  /** Quantity for quote line items (default 1) */
  quantity?: number;
  notes?: string;
  createdAt?: string;
  paymentStatus?: PaymentStatus;
  paymentMethod?: PaymentMethod;
  paidAt?: string;
  cancelled?: boolean;
}

/**
 * Billing session with patient information
 */
export interface BillingSessionWithPatient extends BillingSession {
  patient: {
    id: number;
    firstName: string;
    lastName: string;
  };
}

/**
 * Billing session creation input
 */
export type CreateBillingSessionInput = Omit<BillingSession, 'id' | 'createdAt'>;

/**
 * Billing session update input
 */
export type UpdateBillingSessionInput = Partial<Omit<BillingSession, 'id' | 'createdAt'>>;
