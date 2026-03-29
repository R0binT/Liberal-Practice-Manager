/**
 * Billing domain types
 */

export const PaymentStatus = {
  UNPAID: 'unpaid',
  PAID: 'paid',
} as const;

export type PaymentStatus = (typeof PaymentStatus)[keyof typeof PaymentStatus];

export const PaymentMethod = {
  CASH: 'cash',
  CREDIT_CARD: 'credit_card',
  CHECK: 'check',
  BANK_TRANSFER: 'bank_transfer',
  OTHER: 'other',
} as const;

export type PaymentMethod = (typeof PaymentMethod)[keyof typeof PaymentMethod];

export interface BillingSession {
  id?: number;
  patientId: number;
  date: string;
  duration: number;
  price: number;
  quantity?: number;
  notes?: string;
  createdAt?: string;
  paymentStatus?: PaymentStatus;
  paymentMethod?: PaymentMethod;
  paidAt?: string;
  cancelled?: boolean;
}

export interface BillingSessionWithPatient extends BillingSession {
  patient: {
    id: number;
    firstName: string;
    lastName: string;
  };
}

export type CreateBillingSessionInput = Omit<BillingSession, 'id' | 'createdAt'>;
export type UpdateBillingSessionInput = Partial<Omit<BillingSession, 'id' | 'createdAt'>>;
