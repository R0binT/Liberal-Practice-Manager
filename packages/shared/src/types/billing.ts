/**
 * Billing domain types
 */

import type { Patient } from './patient';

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
  noShow?: boolean;
  /** Stable appointment id from a Doctolib export. Survives a reschedule. */
  doctolibAppointmentId?: string;
  /**
   * User chose to keep this session when it was absent from a Doctolib import.
   * Later imports skip it instead of asking again.
   */
  importKeep?: boolean;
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

export type BillingSessionListQuery = {
  readonly patientNameQuery: string;
  readonly dateFrom: string;
  readonly dateTo: string;
  readonly page: number;
  readonly pageSize: number;
  /** When set, restricts results to this patient (SQL filter; avoids loading all sessions for a patient). */
  readonly patientId?: number;
};

export type BillingSessionListPageResult = {
  readonly sessions: (BillingSession & { patient: Patient })[];
  readonly totalCount: number;
};
