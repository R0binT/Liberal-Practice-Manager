/** Same window as {@link findBillingSessionByPatientAndDate}. */
export const APPOINTMENT_IMPORT_MATCH_TOLERANCE_MS = 5 * 60 * 1000;

export type ImportedAppointmentIdentity = {
  readonly patientId: number;
  readonly date: string;
  readonly doctolibAppointmentId?: string;
};

export type ExistingAppointmentIdentity = {
  readonly id: number;
  readonly patientId: number;
  readonly date: string;
  readonly doctolibAppointmentId?: string;
  readonly importKeep?: boolean;
};

export type MovedAppointmentPair = {
  readonly incomingIndex: number;
  readonly sessionId: number;
};

export type AppointmentImportMatch =
  | { readonly action: 'update'; readonly sessionId: number }
  | { readonly action: 'skip'; readonly sessionId: number }
  | { readonly action: 'create' };

const normalizeExternalId = (value: string | undefined): string | undefined => {
  const trimmed = value?.trim();
  return trimmed ? trimmed : undefined;
};

const appointmentTime = (date: string): number => {
  const time = new Date(date).getTime();
  return Number.isNaN(time) ? Number.POSITIVE_INFINITY : time;
};

/**
 * An older export of the same Doctolib id must not pull a later slot backwards.
 */
const isEarlierSnapshotOfSameAppointment = (
  appointment: ImportedAppointmentIdentity,
  session: ExistingAppointmentIdentity
): boolean => {
  const sessionTime = appointmentTime(session.date);
  const incomingTime = appointmentTime(appointment.date);
  if (!Number.isFinite(sessionTime) || !Number.isFinite(incomingTime)) {
    return false;
  }
  return incomingTime + APPOINTMENT_IMPORT_MATCH_TOLERANCE_MS < sessionTime;
};

/**
 * Links a CSV row to an existing session.
 * A Doctolib appointment id wins, including when the slot moved later.
 * An older file with that same id is ignored so the later slot stays put.
 * Without an id, the closest same-patient session within 5 minutes is reused,
 * unless that session already belongs to a different Doctolib appointment.
 */
export const matchImportedAppointment = (
  appointment: ImportedAppointmentIdentity,
  existingSessions: readonly ExistingAppointmentIdentity[]
): AppointmentImportMatch => {
  const externalId = normalizeExternalId(appointment.doctolibAppointmentId);
  if (externalId) {
    const byExternalId = existingSessions.find(
      session => normalizeExternalId(session.doctolibAppointmentId) === externalId
    );
    if (byExternalId) {
      if (isEarlierSnapshotOfSameAppointment(appointment, byExternalId)) {
        return { action: 'skip', sessionId: byExternalId.id };
      }
      return { action: 'update', sessionId: byExternalId.id };
    }
  }
  const targetTime = new Date(appointment.date).getTime();
  if (Number.isNaN(targetTime)) {
    return { action: 'create' };
  }
  let closest: { readonly sessionId: number; readonly deltaMs: number } | undefined;
  for (const session of existingSessions) {
    if (session.patientId !== appointment.patientId) {
      continue;
    }
    const sessionExternalId = normalizeExternalId(session.doctolibAppointmentId);
    if (sessionExternalId && sessionExternalId !== externalId) {
      continue;
    }
    const sessionTime = new Date(session.date).getTime();
    if (Number.isNaN(sessionTime)) {
      continue;
    }
    const deltaMs = Math.abs(sessionTime - targetTime);
    if (deltaMs > APPOINTMENT_IMPORT_MATCH_TOLERANCE_MS) {
      continue;
    }
    if (!closest || deltaMs < closest.deltaMs) {
      closest = { sessionId: session.id, deltaMs };
    }
  }
  if (!closest) {
    return { action: 'create' };
  }
  return { action: 'update', sessionId: closest.sessionId };
};

/**
 * A session that already has another Doctolib id can follow a later slot.
 * An older file must not pull that appointment backwards.
 */
const canAdoptMovedSession = (
  session: ExistingAppointmentIdentity,
  appointment: ImportedAppointmentIdentity
): boolean => {
  const sessionExternalId = normalizeExternalId(session.doctolibAppointmentId);
  const incomingExternalId = normalizeExternalId(appointment.doctolibAppointmentId);
  if (!sessionExternalId || !incomingExternalId || sessionExternalId === incomingExternalId) {
    return true;
  }
  const sessionTime = appointmentTime(session.date);
  const incomingTime = appointmentTime(appointment.date);
  if (!Number.isFinite(sessionTime) || !Number.isFinite(incomingTime)) {
    return false;
  }
  return incomingTime + APPOINTMENT_IMPORT_MATCH_TOLERANCE_MS >= sessionTime;
};

/**
 * Rows that did not match an id or a ±5 minute slot.
 * Each one updates the closest remaining appointment of the same patient
 * instead of creating a duplicate and listing the old slot as missing.
 */
export const pairUnmatchedMovedAppointments = (input: {
  readonly incoming: readonly ImportedAppointmentIdentity[];
  readonly unmatchedIncomingIndexes: readonly number[];
  readonly sessions: readonly ExistingAppointmentIdentity[];
  readonly matchedSessionIds: ReadonlySet<number>;
  readonly isMovableSession: (session: ExistingAppointmentIdentity) => boolean;
}): readonly MovedAppointmentPair[] => {
  const movableByPatient = new Map<number, ExistingAppointmentIdentity[]>();
  for (const session of input.sessions) {
    if (input.matchedSessionIds.has(session.id) || session.importKeep === true) {
      continue;
    }
    if (!input.isMovableSession(session)) {
      continue;
    }
    const sessionsForPatient = movableByPatient.get(session.patientId) ?? [];
    sessionsForPatient.push(session);
    movableByPatient.set(session.patientId, sessionsForPatient);
  }
  const incomingByPatient = new Map<number, number[]>();
  for (const incomingIndex of input.unmatchedIncomingIndexes) {
    const appointment = input.incoming[incomingIndex];
    if (!appointment) {
      continue;
    }
    const indexes = incomingByPatient.get(appointment.patientId) ?? [];
    indexes.push(incomingIndex);
    incomingByPatient.set(appointment.patientId, indexes);
  }
  const pairs: MovedAppointmentPair[] = [];
  for (const [patientId, incomingIndexes] of incomingByPatient) {
    const available = [...(movableByPatient.get(patientId) ?? [])];
    const pending = [...incomingIndexes];
    while (available.length > 0 && pending.length > 0) {
      let best:
        | {
            readonly incomingIndex: number;
            readonly sessionIndex: number;
            readonly deltaMs: number;
          }
        | undefined;
      for (const incomingIndex of pending) {
        const appointment = input.incoming[incomingIndex];
        if (!appointment) {
          continue;
        }
        const targetTime = appointmentTime(appointment.date);
        available.forEach((session, sessionIndex) => {
          if (!canAdoptMovedSession(session, appointment)) {
            return;
          }
          const deltaMs = Math.abs(appointmentTime(session.date) - targetTime);
          if (!Number.isFinite(deltaMs)) {
            return;
          }
          if (!best || deltaMs < best.deltaMs) {
            best = { incomingIndex, sessionIndex, deltaMs };
          }
        });
      }
      if (!best) {
        break;
      }
      const session = available[best.sessionIndex];
      if (!session) {
        break;
      }
      pairs.push({ incomingIndex: best.incomingIndex, sessionId: session.id });
      available.splice(best.sessionIndex, 1);
      const pendingIndex = pending.indexOf(best.incomingIndex);
      if (pendingIndex >= 0) {
        pending.splice(pendingIndex, 1);
      }
    }
  }
  return pairs;
};

/**
 * Reflects a create or update in the in-memory list used for the rest of the import.
 */
export const rememberImportedAppointment = (
  sessions: readonly ExistingAppointmentIdentity[],
  sessionId: number,
  appointment: ImportedAppointmentIdentity
): ExistingAppointmentIdentity[] => {
  const current = sessions.find(session => session.id === sessionId);
  const doctolibAppointmentId =
    normalizeExternalId(appointment.doctolibAppointmentId) ??
    normalizeExternalId(current?.doctolibAppointmentId);
  const next: ExistingAppointmentIdentity = {
    id: sessionId,
    patientId: appointment.patientId,
    date: appointment.date,
    ...(doctolibAppointmentId ? { doctolibAppointmentId } : {}),
  };
  const index = sessions.findIndex(session => session.id === sessionId);
  if (index < 0) {
    return [...sessions, next];
  }
  return sessions.map((session, sessionIndex) => (sessionIndex === index ? next : session));
};

export type DoctolibImportPeriod = {
  readonly startMs: number;
  readonly endMs: number;
};

/** Inclusive local-day span of the dates present in the imported file. */
export const getDoctolibImportPeriod = (
  dateIsos: readonly string[]
): DoctolibImportPeriod | undefined => {
  let startMs = Number.POSITIVE_INFINITY;
  let endMs = Number.NEGATIVE_INFINITY;
  for (const dateIso of dateIsos) {
    const date = new Date(dateIso);
    if (Number.isNaN(date.getTime())) {
      continue;
    }
    const dayStart = new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();
    const dayEnd = new Date(
      date.getFullYear(),
      date.getMonth(),
      date.getDate(),
      23,
      59,
      59,
      999
    ).getTime();
    if (dayStart < startMs) {
      startMs = dayStart;
    }
    if (dayEnd > endMs) {
      endMs = dayEnd;
    }
  }
  if (!Number.isFinite(startMs) || !Number.isFinite(endMs)) {
    return undefined;
  }
  return { startMs, endMs };
};

/**
 * A previously imported Doctolib appointment was cancelled or deleted when its
 * id is missing from a new file that covers the same dates.
 */
export const isDoctolibAppointmentRemovedInImport = (
  session: {
    readonly id?: number;
    readonly date: string;
    readonly doctolibAppointmentId?: string;
    readonly importKeep?: boolean;
  },
  input: {
    readonly importedDoctolibIds: ReadonlySet<string>;
    readonly period: DoctolibImportPeriod;
    readonly matchedSessionIds: ReadonlySet<number>;
  }
): boolean => {
  const id = session.id;
  if (id === undefined || !Number.isFinite(id) || id <= 0) {
    return false;
  }
  if (input.matchedSessionIds.has(id) || session.importKeep === true) {
    return false;
  }
  const externalId = session.doctolibAppointmentId?.trim();
  if (!externalId || input.importedDoctolibIds.has(externalId)) {
    return false;
  }
  const time = new Date(session.date).getTime();
  if (Number.isNaN(time)) {
    return false;
  }
  return time >= input.period.startMs && time <= input.period.endMs;
};

/**
 * A session is offered for manual review when this import did not match it
 * and the user has not already chosen to keep it.
 */
export const isSessionMissingFromImport = (
  session: { readonly id?: number; readonly importKeep?: boolean },
  matchedSessionIds: ReadonlySet<number>
): boolean => {
  const id = session.id;
  if (id === undefined || !Number.isFinite(id) || id <= 0) {
    return false;
  }
  if (session.importKeep === true) {
    return false;
  }
  return !matchedSessionIds.has(id);
};
