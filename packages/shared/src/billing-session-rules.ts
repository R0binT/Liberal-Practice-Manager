import {
  PaymentStatus,
  type PaymentMethod,
  type PaymentStatus as PaymentStatusValue,
} from './types/billing';

export type SessionAttendancePayment = {
  readonly cancelled?: boolean;
  readonly noShow?: boolean;
  readonly paymentStatus?: PaymentStatusValue;
  readonly paymentMethod?: PaymentMethod;
  readonly paidAt?: string;
};

/**
 * Revenue and invoice totals count a session that took place, or a no-show the
 * user marked as paid. Cancelled sessions and unpaid absences stay out.
 */
export const isSessionCountedInRevenue = (session: SessionAttendancePayment): boolean =>
  session.cancelled !== true &&
  (session.noShow !== true || session.paymentStatus === PaymentStatus.PAID);

/** A cancelled session is unpaid and is not also a no-show. */
export const withCancelledSessionUnpaid = <T extends SessionAttendancePayment>(session: T): T => {
  if (session.cancelled !== true) {
    return session;
  }
  return {
    ...session,
    cancelled: true,
    noShow: false,
    paymentStatus: PaymentStatus.UNPAID,
    paymentMethod: undefined,
    paidAt: undefined,
  };
};

/**
 * Re-importing an absence must not wipe a payment the user set on the form.
 * A cancellation still clears payment.
 */
export const paymentFieldsForReimport = (
  existing: SessionAttendancePayment | undefined,
  incoming: SessionAttendancePayment
): Pick<SessionAttendancePayment, 'paymentStatus' | 'paymentMethod' | 'paidAt'> => {
  if (incoming.cancelled === true) {
    return {
      paymentStatus: PaymentStatus.UNPAID,
      paymentMethod: undefined,
      paidAt: undefined,
    };
  }
  if (incoming.noShow === true && existing?.paymentStatus === PaymentStatus.PAID) {
    return {
      paymentStatus: PaymentStatus.PAID,
      paymentMethod: existing.paymentMethod,
      paidAt: existing.paidAt,
    };
  }
  return {
    paymentStatus: incoming.paymentStatus,
    paymentMethod: incoming.paymentMethod,
    paidAt: incoming.paidAt,
  };
};
