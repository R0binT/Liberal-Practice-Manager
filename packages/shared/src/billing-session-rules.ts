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

const unpaidPaymentFields = {
  paymentStatus: PaymentStatus.UNPAID,
  paymentMethod: undefined,
  paidAt: undefined,
} as const;

const localCalendarDay = (value: string): string | undefined => {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return undefined;
  }
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${date.getFullYear()}-${month}-${day}`;
};

/**
 * Revenue counts a session that took place. Cancelled sessions, postponed
 * slots stored as cancelled, and absences stay out, even if a previous import
 * left them marked paid.
 */
export const isSessionCountedInRevenue = (session: SessionAttendancePayment): boolean =>
  session.cancelled !== true && session.noShow !== true;

/**
 * A cancelled session, an absence, or a slot moved to another day is unpaid.
 * Same-day edits keep a payment the user already recorded.
 */
export const normalizeSessionPayment = <T extends SessionAttendancePayment & { readonly date?: string }>(
  session: T,
  previousDate?: string
): T => {
  if (session.cancelled === true) {
    return {
      ...session,
      cancelled: true,
      noShow: false,
      ...unpaidPaymentFields,
    };
  }
  if (session.noShow === true) {
    return {
      ...session,
      noShow: true,
      ...unpaidPaymentFields,
    };
  }
  if (previousDate === undefined || session.date === undefined) {
    return session;
  }
  const previousDay = localCalendarDay(previousDate);
  const nextDay = localCalendarDay(session.date);
  if (previousDay === undefined || nextDay === undefined || previousDay === nextDay) {
    return session;
  }
  return {
    ...session,
    ...unpaidPaymentFields,
  };
};

/** A cancelled session or an absence is unpaid. A cancellation is not also a no-show. */
export const withCancelledSessionUnpaid = <T extends SessionAttendancePayment>(session: T): T =>
  normalizeSessionPayment(session);

/**
 * Re-importing a cancellation or an absence clears payment.
 * A visit that still took place keeps the payment fields from the file.
 */
export const paymentFieldsForReimport = (
  _existing: SessionAttendancePayment | undefined,
  incoming: SessionAttendancePayment
): Pick<SessionAttendancePayment, 'paymentStatus' | 'paymentMethod' | 'paidAt'> => {
  if (incoming.cancelled === true || incoming.noShow === true) {
    return { ...unpaidPaymentFields };
  }
  return {
    paymentStatus: incoming.paymentStatus,
    paymentMethod: incoming.paymentMethod,
    paidAt: incoming.paidAt,
  };
};
