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
  type ImportedAppointmentIdentity,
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

  it('treats a blank Doctolib id as missing and keeps the closest same-patient slot', () => {
    const actual = matchImportedAppointment(
      { patientId: 9, date: '2026-04-13T15:04:00.000Z', doctolibAppointmentId: '   ' },
      [
        session(1, 3, '2026-04-13T15:04:00.000Z'),
        session(2, 9, 'not-a-date'),
        session(3, 9, '2026-04-13T15:00:00.000Z', '   '),
        session(4, 9, '2026-04-13T15:03:00.000Z'),
        session(8, 9, '2026-04-13T15:01:00.000Z', '8000000001'),
      ]
    );
    expect(actual).toEqual({ action: 'update', sessionId: 4 });
  });

  it('creates a session when the imported date cannot be parsed', () => {
    const actual = matchImportedAppointment(
      { patientId: 9, date: 'not-a-date', doctolibAppointmentId: '7737804780' },
      [session(4, 9, 'not-a-date', '7737804780'), session(5, 9, '2026-04-13T15:00:00.000Z')]
    );
    expect(actual.action).toBe('update');
    expect(matchImportedAppointment({ patientId: 9, date: 'not-a-date' }, [])).toEqual({
      action: 'create',
    });
  });

  it('keeps the first session when two slots are equally close', () => {
    const actual = matchImportedAppointment({ patientId: 9, date: '2026-04-13T15:02:00.000Z' }, [
      session(4, 9, '2026-04-13T15:00:00.000Z'),
      session(5, 9, '2026-04-13T15:04:00.000Z'),
    ]);
    expect(actual).toEqual({ action: 'update', sessionId: 4 });
  });
});

describe('rememberImportedAppointment', () => {
  it('stores the Doctolib id on the matched session for the rest of the import', () => {
    const actual = rememberImportedAppointment(
      [session(4, 9, '2026-04-13T15:00:00.000Z'), session(5, 2, '2026-04-01T10:00:00.000Z')],
      4,
      {
        patientId: 9,
        date: '2026-04-15T15:00:00.000Z',
        doctolibAppointmentId: '7737804780',
      }
    );
    expect(actual).toEqual([
      session(4, 9, '2026-04-15T15:00:00.000Z', '7737804780'),
      session(5, 2, '2026-04-01T10:00:00.000Z'),
    ]);
  });

  it('keeps the stored id when the incoming id is blank and appends an unknown session', () => {
    const kept = rememberImportedAppointment(
      [session(4, 9, '2026-04-13T15:00:00.000Z', '7737804780')],
      4,
      { patientId: 9, date: '2026-04-15T15:00:00.000Z', doctolibAppointmentId: '  ' }
    );
    expect(kept).toEqual([session(4, 9, '2026-04-15T15:00:00.000Z', '7737804780')]);
    const appended = rememberImportedAppointment([], 8, {
      patientId: 2,
      date: '2026-05-01T10:00:00.000Z',
    });
    expect(appended).toEqual([session(8, 2, '2026-05-01T10:00:00.000Z')]);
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

  it('ignores unknown rows, immovable sessions, and slots whose time cannot be parsed', () => {
    const actual = pairUnmatchedMovedAppointments({
      incoming: [
        { patientId: 9, date: 'not-a-date', doctolibAppointmentId: '111' },
        { patientId: 3, date: '2026-04-15T15:00:00.000Z' },
      ],
      unmatchedIncomingIndexes: [5, 0, 1],
      sessions: [session(4, 9, 'not-a-date', '999'), session(6, 3, '2026-04-01T15:00:00.000Z')],
      matchedSessionIds: new Set<number>(),
      isMovableSession: sessionRow => sessionRow.id !== 6,
    });
    expect(actual).toEqual([]);
  });

  it('pairs the closer later slot and leaves an earlier different id behind', () => {
    const actual = pairUnmatchedMovedAppointments({
      incoming: [
        { patientId: 9, date: '2026-04-20T15:00:00.000Z', doctolibAppointmentId: '222' },
        { patientId: 3, date: '2026-05-02T09:00:00.000Z' },
      ],
      unmatchedIncomingIndexes: [0, 1],
      sessions: [
        session(4, 9, '2026-04-01T15:00:00.000Z', '111'),
        session(5, 9, '2026-04-18T15:00:00.000Z', '333'),
        session(7, 9, '2026-04-10T15:00:00.000Z', '444'),
        session(6, 3, '2026-05-01T09:00:00.000Z'),
      ],
      matchedSessionIds: new Set<number>(),
      isMovableSession,
    });
    expect(actual).toEqual([
      { incomingIndex: 0, sessionId: 5 },
      { incomingIndex: 1, sessionId: 6 },
    ]);
  });

  it('does not pair a row whose time cannot be parsed', () => {
    const actual = pairUnmatchedMovedAppointments({
      incoming: [{ patientId: 9, date: 'not-a-date' }],
      unmatchedIncomingIndexes: [0],
      sessions: [session(4, 9, '2026-04-01T15:00:00.000Z')],
      matchedSessionIds: new Set<number>(),
      isMovableSession,
    });
    expect(actual).toEqual([]);
  });

  it('adopts a same id even when one of the stored times cannot be parsed', () => {
    const actual = pairUnmatchedMovedAppointments({
      incoming: [{ patientId: 9, date: '2026-04-15T15:00:00.000Z', doctolibAppointmentId: '111' }],
      unmatchedIncomingIndexes: [0],
      sessions: [session(4, 9, '2026-04-01T15:00:00.000Z', '111')],
      matchedSessionIds: new Set<number>(),
      isMovableSession,
    });
    expect(actual).toEqual([{ incomingIndex: 0, sessionId: 4 }]);
  });

  it('skips a row that disappears before it can be paired', () => {
    const row: ImportedAppointmentIdentity = {
      patientId: 9,
      date: '2026-04-20T15:00:00.000Z',
    };
    let reads = 0;
    const incoming = new Proxy([row], {
      get(target, property, receiver) {
        if (property === '0') {
          reads += 1;
          if (reads > 1) {
            return undefined;
          }
        }
        return Reflect.get(target, property, receiver);
      },
    });
    const actual = pairUnmatchedMovedAppointments({
      incoming,
      unmatchedIncomingIndexes: [0],
      sessions: [session(4, 9, '2026-04-01T15:00:00.000Z')],
      matchedSessionIds: new Set<number>(),
      isMovableSession,
    });
    expect(actual).toEqual([]);
  });

  it('stops when the closest session index is no longer in the movable list', () => {
    const originalForEach = Array.prototype.forEach;
    Array.prototype.forEach = function patchedForEach<Item>(
      this: Item[],
      callback: (value: Item, index: number, array: Item[]) => void,
      thisArg?: unknown
    ): void {
      const first = this[0] as { id?: number } | undefined;
      if (this.length === 1 && first?.id === 4) {
        callback.call(thisArg, this[0] as Item, 5, this);
        return;
      }
      originalForEach.call(this, callback, thisArg);
    };
    try {
      const actual = pairUnmatchedMovedAppointments({
        incoming: [{ patientId: 9, date: '2026-04-20T15:00:00.000Z' }],
        unmatchedIncomingIndexes: [0],
        sessions: [session(4, 9, '2026-04-01T15:00:00.000Z')],
        matchedSessionIds: new Set<number>(),
        isMovableSession,
      });
      expect(actual).toEqual([]);
    } finally {
      Array.prototype.forEach = originalForEach;
    }
  });

  it('leaves the incoming row queued when it is no longer in the pending list', () => {
    const originalIndexOf = Array.prototype.indexOf;
    Array.prototype.indexOf = function patchedIndexOf<Item>(
      this: Item[],
      searchElement: Item,
      fromIndex?: number
    ): number {
      if (this.length === 1 && searchElement === 0) {
        return -1;
      }
      return originalIndexOf.call(this, searchElement, fromIndex);
    };
    try {
      const actual = pairUnmatchedMovedAppointments({
        incoming: [{ patientId: 9, date: '2026-04-20T15:00:00.000Z' }],
        unmatchedIncomingIndexes: [0],
        sessions: [session(4, 9, '2026-04-01T15:00:00.000Z')],
        matchedSessionIds: new Set<number>(),
        isMovableSession,
      });
      expect(actual).toEqual([{ incomingIndex: 0, sessionId: 4 }]);
    } finally {
      Array.prototype.indexOf = originalIndexOf;
    }
  });
});

describe('getDoctolibImportPeriod', () => {
  it('returns undefined when every date is missing or invalid', () => {
    expect(getDoctolibImportPeriod([])).toBeUndefined();
    expect(getDoctolibImportPeriod(['not-a-date', ''])).toBeUndefined();
  });

  it('uses the earliest and latest local days in the file', () => {
    const period = getDoctolibImportPeriod([
      'not-a-date',
      '2026-04-15T15:00:00.000Z',
      '2026-04-10T08:00:00.000Z',
      '2026-04-12T08:00:00.000Z',
    ]);
    const early = new Date(2026, 3, 10, 0, 0, 0, 0).getTime();
    const late = new Date(2026, 3, 15, 23, 59, 59, 999).getTime();
    expect(period).toEqual({ startMs: early, endMs: late });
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
    expect(
      isDoctolibAppointmentRemovedInImport(
        { date: '2026-09-28T14:00:00.000Z', doctolibAppointmentId: '1' },
        input
      )
    ).toBe(false);
    expect(
      isDoctolibAppointmentRemovedInImport(
        { id: Number.NaN, date: '2026-09-28T14:00:00.000Z', doctolibAppointmentId: '1' },
        input
      )
    ).toBe(false);
    expect(
      isDoctolibAppointmentRemovedInImport(
        { id: 0, date: '2026-09-28T14:00:00.000Z', doctolibAppointmentId: '1' },
        input
      )
    ).toBe(false);
    expect(
      isDoctolibAppointmentRemovedInImport(
        { id: 11, date: 'not-a-date', doctolibAppointmentId: '1' },
        input
      )
    ).toBe(false);
    expect(
      isDoctolibAppointmentRemovedInImport(
        { id: 12, date: '2026-09-28T14:00:00.000Z', doctolibAppointmentId: '   ' },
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
    expect(isSessionMissingFromImport({}, matched)).toBe(false);
    expect(isSessionMissingFromImport({ id: Number.NaN }, matched)).toBe(false);
    expect(isSessionMissingFromImport({ id: 0 }, matched)).toBe(false);
    expect(isSessionMissingFromImport({ id: -3 }, matched)).toBe(false);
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
