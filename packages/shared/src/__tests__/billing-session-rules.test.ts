/**
 * Copy note: packages/shared is not in Jest roots yet.
 * The parent will add roots so this file is discovered.
 */
import { PaymentMethod, PaymentStatus } from '../types/billing';
import {
  isSessionCountedInRevenue,
  normalizeSessionPayment,
  paymentFieldsForReimport,
  withCancelledSessionUnpaid,
  type SessionAttendancePayment,
} from '../billing-session-rules';

describe('isSessionCountedInRevenue', () => {
  it('excludes a cancelled session', () => {
    const session: SessionAttendancePayment = {
      cancelled: true,
      noShow: false,
      paymentStatus: PaymentStatus.PAID,
    };
    expect(isSessionCountedInRevenue(session)).toBe(false);
  });

  it('counts a session that was not cancelled and was not a no-show', () => {
    expect(isSessionCountedInRevenue({})).toBe(true);
    expect(isSessionCountedInRevenue({ cancelled: false, noShow: false })).toBe(true);
  });

  it('excludes a no-show even when it is marked paid', () => {
    expect(
      isSessionCountedInRevenue({
        noShow: true,
        paymentStatus: PaymentStatus.PAID,
      })
    ).toBe(false);
    expect(
      isSessionCountedInRevenue({
        noShow: true,
        paymentStatus: PaymentStatus.UNPAID,
      })
    ).toBe(false);
    expect(isSessionCountedInRevenue({ noShow: true })).toBe(false);
  });
});

describe('withCancelledSessionUnpaid', () => {
  it('returns the same session when it is not cancelled', () => {
    const session = {
      cancelled: false,
      paymentStatus: PaymentStatus.PAID,
      paymentMethod: PaymentMethod.CASH,
      paidAt: '2026-01-01',
    };
    expect(withCancelledSessionUnpaid(session)).toBe(session);
    expect(withCancelledSessionUnpaid({})).toEqual({});
  });

  it('clears payment and no-show when the session is cancelled', () => {
    const result = withCancelledSessionUnpaid({
      cancelled: true,
      noShow: true,
      paymentStatus: PaymentStatus.PAID,
      paymentMethod: PaymentMethod.CHECK,
      paidAt: '2026-01-02',
      extra: 1,
    });
    expect(result).toEqual({
      cancelled: true,
      noShow: false,
      paymentStatus: PaymentStatus.UNPAID,
      paymentMethod: undefined,
      paidAt: undefined,
      extra: 1,
    });
  });

  it('clears payment when the session is a no-show', () => {
    const result = withCancelledSessionUnpaid({
      cancelled: false,
      noShow: true,
      paymentStatus: PaymentStatus.PAID,
      paymentMethod: PaymentMethod.CASH,
      paidAt: '2026-01-03',
    });
    expect(result).toEqual({
      cancelled: false,
      noShow: true,
      paymentStatus: PaymentStatus.UNPAID,
      paymentMethod: undefined,
      paidAt: undefined,
    });
  });
});

describe('normalizeSessionPayment', () => {
  const paidSession = {
    date: '2026-04-16T09:00:00.000Z',
    paymentStatus: PaymentStatus.PAID,
    paymentMethod: PaymentMethod.CASH,
    paidAt: '2026-04-16T09:00:00.000Z',
  };

  it('keeps payment when the appointment stays on the same day', () => {
    expect(normalizeSessionPayment(paidSession, '2026-04-16T08:00:00.000Z')).toBe(paidSession);
  });

  it('keeps payment when a date cannot be read', () => {
    const withoutDate = { ...paidSession, date: undefined };
    expect(normalizeSessionPayment(paidSession)).toBe(paidSession);
    expect(normalizeSessionPayment(withoutDate, paidSession.date)).toBe(withoutDate);
    expect(normalizeSessionPayment(paidSession, 'not-a-date')).toBe(paidSession);
    const unreadableNextDate = { ...paidSession, date: 'also-not-a-date' };
    expect(normalizeSessionPayment(unreadableNextDate, paidSession.date)).toBe(unreadableNextDate);
  });

  it('clears payment when the appointment moves to another day', () => {
    expect(normalizeSessionPayment(paidSession, '2026-04-15T09:00:00.000Z')).toEqual({
      ...paidSession,
      paymentStatus: PaymentStatus.UNPAID,
      paymentMethod: undefined,
      paidAt: undefined,
    });
  });
});

describe('paymentFieldsForReimport', () => {
  it('clears payment when the incoming session is cancelled', () => {
    expect(
      paymentFieldsForReimport(
        {
          paymentStatus: PaymentStatus.PAID,
          paymentMethod: PaymentMethod.CASH,
          paidAt: '2026-01-01',
        },
        { cancelled: true, noShow: true, paymentStatus: PaymentStatus.PAID }
      )
    ).toEqual({
      paymentStatus: PaymentStatus.UNPAID,
      paymentMethod: undefined,
      paidAt: undefined,
    });
  });

  it('clears payment when the incoming session is a no-show', () => {
    expect(
      paymentFieldsForReimport(
        {
          paymentStatus: PaymentStatus.PAID,
          paymentMethod: PaymentMethod.BANK_TRANSFER,
          paidAt: '2026-02-02',
        },
        {
          noShow: true,
          paymentStatus: PaymentStatus.PAID,
          paymentMethod: PaymentMethod.OTHER,
          paidAt: '2026-03-03',
        }
      )
    ).toEqual({
      paymentStatus: PaymentStatus.UNPAID,
      paymentMethod: undefined,
      paidAt: undefined,
    });
  });

  it('uses incoming payment fields otherwise', () => {
    const incoming: SessionAttendancePayment = {
      noShow: false,
      paymentStatus: PaymentStatus.UNPAID,
      paymentMethod: PaymentMethod.CREDIT_CARD,
      paidAt: '2026-04-04',
    };
    expect(paymentFieldsForReimport(undefined, incoming)).toEqual({
      paymentStatus: PaymentStatus.UNPAID,
      paymentMethod: PaymentMethod.CREDIT_CARD,
      paidAt: '2026-04-04',
    });
    expect(
      paymentFieldsForReimport({ paymentStatus: PaymentStatus.UNPAID }, incoming)
    ).toEqual({
      paymentStatus: PaymentStatus.UNPAID,
      paymentMethod: PaymentMethod.CREDIT_CARD,
      paidAt: '2026-04-04',
    });
    expect(
      paymentFieldsForReimport(
        {
          paymentStatus: PaymentStatus.PAID,
          paymentMethod: PaymentMethod.CASH,
          paidAt: 'kept',
        },
        {
          noShow: false,
          paymentStatus: PaymentStatus.UNPAID,
          paymentMethod: PaymentMethod.CHECK,
          paidAt: 'incoming',
        }
      )
    ).toEqual({
      paymentStatus: PaymentStatus.UNPAID,
      paymentMethod: PaymentMethod.CHECK,
      paidAt: 'incoming',
    });
  });
});
