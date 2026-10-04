/**
 * Import services
 *
 * This module exports data import functions from various sources
 */

export {
  importPatientsFromCSV,
  importAppointmentsFromCSV,
  getDoctolibAppointmentImportCutoffDate,
  isAppointmentDateInDoctolibImportWindow,
  detectCSVType,
  validateCSVType,
  type DoctolibCSVType,
  type CSVTypeDetectionResult,
  type CSVValidationResult,
} from './doctolib';
export {
  getDoctolibImportPeriod,
  isDoctolibAppointmentRemovedInImport,
  isSessionMissingFromImport,
  matchImportedAppointment,
  pairUnmatchedMovedAppointments,
  rememberImportedAppointment,
  type ExistingAppointmentIdentity,
  type ImportedAppointmentIdentity,
} from './appointment-import-match';
