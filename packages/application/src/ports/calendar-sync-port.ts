export type CalendarAppointmentSyncOperation = 'upsert' | 'delete';

/**
 * Outbound port for optional calendar mirroring of billing sessions (appointments).
 */
export type CalendarSyncPort = {
  readonly syncAfterAppointmentMutation: (
    appointmentId: number,
    operation: CalendarAppointmentSyncOperation
  ) => Promise<void>;
};
