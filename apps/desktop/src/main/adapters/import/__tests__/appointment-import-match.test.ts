import { PaymentMethod, PaymentStatus, type Patient } from '@practice-manager/shared';

import {
  isSessionCountedInRevenue,
  paymentFieldsForReimport,
  withCancelledSessionUnpaid,
} from '../../../../../../../packages/shared/src/billing-session-rules';
import {
  getDoctolibImportPeriod,
  isDoctolibAppointmentRemovedInImport,
  isSessionMissingFromImport,
  matchImportedAppointment,
  pairUnmatchedMovedAppointments,
  rememberImportedAppointment,
  type ExistingAppointmentIdentity,
} from '../appointment-import-match';
import { importAppointmentsFromCSV } from '../doctolib';

const session = (
  id: number,
  patientId: number,
  date: string,
  doctolibAppointmentId?: string
): ExistingAppointmentIdentity => ({
  id,
  patientId,
  date,
  ...(doctolibAppointmentId ? { doctolibAppointmentId } : {}),
});

describe('matchImportedAppointment', () => {
  it('ignores an older file that would move the same Doctolib id backwards', () => {
    const actual = matchImportedAppointment(
      {
        patientId: 9,
        date: '2026-04-13T15:00:00.000Z',
        doctolibAppointmentId: '7737804780',
      },
      [session(4, 9, '2026-04-15T15:00:00.000Z', '7737804780')]
    );
    expect(actual).toEqual({ action: 'skip', sessionId: 4 });
  });

  it('updates the same Doctolib appointment when the slot moves by more than 5 minutes', () => {
    const existing = [
      session(4, 9, '2026-04-13T15:00:00.000Z', '7737804780'),
      session(5, 9, '2026-04-20T15:00:00.000Z', '8000000001'),
    ];
    const actual = matchImportedAppointment(
      {
        patientId: 9,
        date: '2026-04-15T15:00:00.000Z',
        doctolibAppointmentId: '7737804780',
      },
      existing
    );
    expect(actual).toEqual({ action: 'update', sessionId: 4 });
  });

  it('adopts a session that has no Doctolib id when the slot is within 5 minutes', () => {
    const actual = matchImportedAppointment(
      {
        patientId: 9,
        date: '2026-04-13T15:02:00.000Z',
        doctolibAppointmentId: '7737804780',
      },
      [session(4, 9, '2026-04-13T15:00:00.000Z')]
    );
    expect(actual).toEqual({ action: 'update', sessionId: 4 });
  });

  it('does not steal a session that already belongs to another Doctolib appointment', () => {
    const actual = matchImportedAppointment(
      {
        patientId: 9,
        date: '2026-04-13T15:02:00.000Z',
        doctolibAppointmentId: '7737804780',
      },
      [session(4, 9, '2026-04-13T15:00:00.000Z', '8000000001')]
    );
    expect(actual).toEqual({ action: 'create' });
  });

  it('creates a session when the same patient has no close slot and no shared id', () => {
    const actual = matchImportedAppointment(
      { patientId: 9, date: '2026-04-15T15:00:00.000Z', doctolibAppointmentId: '7737804780' },
      [session(4, 9, '2026-04-13T15:00:00.000Z')]
    );
    expect(actual).toEqual({ action: 'create' });
  });
});

describe('rememberImportedAppointment', () => {
  it('stores the Doctolib id on the matched session for the rest of the import', () => {
    const actual = rememberImportedAppointment([session(4, 9, '2026-04-13T15:00:00.000Z')], 4, {
      patientId: 9,
      date: '2026-04-15T15:00:00.000Z',
      doctolibAppointmentId: '7737804780',
    });
    expect(actual).toEqual([session(4, 9, '2026-04-15T15:00:00.000Z', '7737804780')]);
  });
});

describe('pairUnmatchedMovedAppointments', () => {
  const isMovableSession = (): boolean => true;

  it('updates the existing appointment when the slot moved by more than 5 minutes', () => {
    const actual = pairUnmatchedMovedAppointments({
      incoming: [
        { patientId: 9, date: '2026-04-15T15:00:00.000Z', doctolibAppointmentId: '7737804780' },
      ],
      unmatchedIncomingIndexes: [0],
      sessions: [session(4, 9, '2026-04-13T15:00:00.000Z')],
      matchedSessionIds: new Set<number>(),
      isMovableSession,
    });
    expect(actual).toEqual([{ incomingIndex: 0, sessionId: 4 }]);
  });

  it('follows a later slot when Doctolib replaced the appointment id', () => {
    const actual = pairUnmatchedMovedAppointments({
      incoming: [
        { patientId: 9, date: '2026-10-28T13:00:00.000Z', doctolibAppointmentId: '8250844061' },
      ],
      unmatchedIncomingIndexes: [0],
      sessions: [session(4, 9, '2026-09-30T13:00:00.000Z', '8188306868')],
      matchedSessionIds: new Set<number>(),
      isMovableSession,
    });
    expect(actual).toEqual([{ incomingIndex: 0, sessionId: 4 }]);
  });

  it('does not move an appointment backwards onto an older file', () => {
    const actual = pairUnmatchedMovedAppointments({
      incoming: [
        { patientId: 9, date: '2026-09-30T13:00:00.000Z', doctolibAppointmentId: '8188306868' },
      ],
      unmatchedIncomingIndexes: [0],
      sessions: [session(4, 9, '2026-10-28T13:00:00.000Z', '8250844061')],
      matchedSessionIds: new Set<number>(),
      isMovableSession,
    });
    expect(actual).toEqual([]);
  });

  it('does not reuse a session already matched or marked to keep', () => {
    const actual = pairUnmatchedMovedAppointments({
      incoming: [
        { patientId: 9, date: '2026-04-15T15:00:00.000Z', doctolibAppointmentId: '7737804780' },
      ],
      unmatchedIncomingIndexes: [0],
      sessions: [
        session(4, 9, '2026-04-13T15:00:00.000Z'),
        { ...session(5, 9, '2026-04-14T15:00:00.000Z'), importKeep: true },
      ],
      matchedSessionIds: new Set<number>([4]),
      isMovableSession,
    });
    expect(actual).toEqual([]);
  });
});

describe('isDoctolibAppointmentRemovedInImport', () => {
  const period = getDoctolibImportPeriod(['2026-09-07T08:00:00.000Z', '2026-10-30T16:00:00.000Z']);

  it('lists a stored Doctolib appointment whose id disappeared inside the file period', () => {
    expect(period).toBeDefined();
    if (!period) {
      return;
    }
    const actual = isDoctolibAppointmentRemovedInImport(
      {
        id: 4,
        date: '2026-09-28T14:00:00.000Z',
        doctolibAppointmentId: '8237583315',
      },
      {
        importedDoctolibIds: new Set(['8250844061']),
        period,
        matchedSessionIds: new Set<number>(),
      }
    );
    expect(actual).toBe(true);
  });

  it('keeps an appointment that is still in the file, outside the period, or not from Doctolib', () => {
    expect(period).toBeDefined();
    if (!period) {
      return;
    }
    const input = {
      importedDoctolibIds: new Set(['8250844061']),
      period,
      matchedSessionIds: new Set<number>([8]),
    };
    expect(
      isDoctolibAppointmentRemovedInImport(
        { id: 4, date: '2026-09-28T14:00:00.000Z', doctolibAppointmentId: '8250844061' },
        input
      )
    ).toBe(false);
    expect(
      isDoctolibAppointmentRemovedInImport(
        { id: 5, date: '2026-03-02T14:00:00.000Z', doctolibAppointmentId: '7712352280' },
        input
      )
    ).toBe(false);
    expect(
      isDoctolibAppointmentRemovedInImport({ id: 6, date: '2026-09-28T14:00:00.000Z' }, input)
    ).toBe(false);
    expect(
      isDoctolibAppointmentRemovedInImport(
        {
          id: 9,
          date: '2026-09-28T14:00:00.000Z',
          doctolibAppointmentId: '7712352280',
          importKeep: true,
        },
        input
      )
    ).toBe(false);
    expect(
      isDoctolibAppointmentRemovedInImport(
        {
          id: 8,
          date: '2026-09-28T14:00:00.000Z',
          doctolibAppointmentId: '8188306868',
        },
        input
      )
    ).toBe(false);
  });
});

describe('isSessionMissingFromImport', () => {
  it('skips sessions matched by this import and sessions the user already kept', () => {
    const matched = new Set<number>([2]);
    expect(isSessionMissingFromImport({ id: 2, importKeep: false }, matched)).toBe(false);
    expect(isSessionMissingFromImport({ id: 3, importKeep: true }, matched)).toBe(false);
    expect(isSessionMissingFromImport({ id: 4, importKeep: false }, matched)).toBe(true);
  });
});

describe('importAppointmentsFromCSV', () => {
  const patients: Patient[] = [
    {
      id: 7,
      firstName: 'Ada',
      lastName: 'Lovelace',
      doctolibId: '4195582167',
    },
  ];

  it('reads the appointment Id column separately from the Doctolib patient id', () => {
    const csv = [
      'Id;Doctolib Patient ID;Date de début;Début;Durée du RDV;Prénom du patient;Nom du patient;Statut',
      '7737804780;4195582167;"15/04/2026";"17h00";60;"Ada";"Lovelace";"À venir"',
    ].join('\n');
    const actual = importAppointmentsFromCSV(csv, patients);
    expect(actual.appointments).toHaveLength(1);
    const appointment = actual.appointments[0];
    expect(appointment?.doctolibAppointmentId).toBe('7737804780');
    expect(appointment?.patientId).toBe(7);
    const parsed = new Date(appointment?.date ?? '');
    expect(parsed.getFullYear()).toBe(2026);
    expect(parsed.getMonth()).toBe(3);
    expect(parsed.getDate()).toBe(15);
    expect(parsed.getHours()).toBe(17);
    expect(parsed.getMinutes()).toBe(0);
    expect(appointment?.cancelled).toBe(false);
    expect(appointment?.noShow).toBe(false);
  });

  it('records Doctolib absent statuses as a patient no-show', () => {
    const csv = [
      'Id;Doctolib Patient ID;Date de début;Début;Durée du RDV;Prénom du patient;Nom du patient;Statut',
      '1;4195582167;"15/04/2026";"17h00";60;"Ada";"Lovelace";"Absent excusé"',
      '2;4195582167;"16/04/2026";"17h00";60;"Ada";"Lovelace";"Absent non excusé"',
    ].join('\n');
    const actual = importAppointmentsFromCSV(csv, patients);
    expect(actual.appointments.map(appointment => appointment.noShow)).toEqual([true, true]);
    expect(actual.appointments.map(appointment => appointment.cancelled)).toEqual([false, false]);
  });
});

describe('billing session payment rules', () => {
  it('clears payment when a session is cancelled', () => {
    const actual = withCancelledSessionUnpaid({
      cancelled: true,
      noShow: true,
      paymentStatus: PaymentStatus.PAID,
      paymentMethod: PaymentMethod.CASH,
      paidAt: '2026-04-15T15:00:00.000Z',
    });
    expect(actual).toEqual({
      cancelled: true,
      noShow: false,
      paymentStatus: PaymentStatus.UNPAID,
      paymentMethod: undefined,
      paidAt: undefined,
    });
  });

  it('keeps a paid absence when the same absence is imported again', () => {
    const actual = paymentFieldsForReimport(
      {
        paymentStatus: PaymentStatus.PAID,
        paymentMethod: PaymentMethod.CHECK,
        paidAt: '2026-04-16T10:00:00.000Z',
      },
      {
        noShow: true,
        cancelled: false,
        paymentStatus: PaymentStatus.UNPAID,
      }
    );
    expect(actual).toEqual({
      paymentStatus: PaymentStatus.PAID,
      paymentMethod: PaymentMethod.CHECK,
      paidAt: '2026-04-16T10:00:00.000Z',
    });
  });

  it('counts a paid absence and skips a cancelled session', () => {
    expect(isSessionCountedInRevenue({ noShow: true, paymentStatus: PaymentStatus.PAID })).toBe(
      true
    );
    expect(isSessionCountedInRevenue({ noShow: true, paymentStatus: PaymentStatus.UNPAID })).toBe(
      false
    );
    expect(isSessionCountedInRevenue({ cancelled: true, paymentStatus: PaymentStatus.PAID })).toBe(
      false
    );
    expect(isSessionCountedInRevenue({ paymentStatus: PaymentStatus.UNPAID })).toBe(true);
  });
});
