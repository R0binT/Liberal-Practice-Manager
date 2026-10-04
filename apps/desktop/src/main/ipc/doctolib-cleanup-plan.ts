export type DoctolibCleanupSelection = {
  readonly deletePatients: boolean;
  readonly deleteAppointments: boolean;
  readonly deleteInvoices: boolean;
  readonly deleteQuotes: boolean;
};

/**
 * Patients own their appointments (foreign key cascade), so deleting patients
 * always deletes appointments. Invoices and quotes are deleted only when selected.
 */
export const planDoctolibCleanup = (
  selection: DoctolibCleanupSelection
): DoctolibCleanupSelection => ({
  deletePatients: selection.deletePatients,
  deleteAppointments: selection.deleteAppointments || selection.deletePatients,
  deleteInvoices: selection.deleteInvoices,
  deleteQuotes: selection.deleteQuotes,
});

/** Tables this cleanup is allowed to empty. The practitioner profile is not one of them. */
export const DOCTOLIB_CLEANUP_DELETE_SQL = {
  calendarMappings: 'DELETE FROM calendar_event_mappings',
  reminderLogs: 'DELETE FROM reminder_delivery_log',
  appointments: 'DELETE FROM billing_sessions',
  invoices: 'DELETE FROM invoices',
  quotes: 'DELETE FROM quotes',
  patients: 'DELETE FROM patients',
} as const;

export const cleanupPreservesPractitionerProfile = (statements: readonly string[]): boolean =>
  statements.every(statement => !/practitioner/i.test(statement));
