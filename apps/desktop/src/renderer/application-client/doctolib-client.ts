import type { ImportResult, Patient } from '../../shared/types';

export const importDoctolibPatients = async (): Promise<ImportResult> =>
  window.electronAPI.doctolib.importPatients();

export const importDoctolibAppointments = async (): Promise<ImportResult> =>
  window.electronAPI.doctolib.importAppointments();

export const keepMissingDoctolibAppointments = async (
  ids: readonly number[]
): Promise<{ success: boolean; kept?: number; error?: string }> =>
  window.electronAPI.doctolib.keepMissingAppointments(ids);

export const processDoctolibPatient = async (
  patient: Patient,
  existingPatientId: number | null,
  shouldMerge: boolean
): Promise<ImportResult> =>
  window.electronAPI.doctolib.processPatient(patient, existingPatientId, shouldMerge);

export interface DoctolibCleanupOptions {
  deletePatients?: boolean;
  deleteAppointments?: boolean;
  deleteInvoices?: boolean;
  deleteQuotes?: boolean;
}

export interface DoctolibCleanupResult {
  success: boolean;
  deletedPatients: number;
  deletedAppointments: number;
  deletedInvoices: number;
  deletedQuotes: number;
  error?: string;
}

export const cleanupDoctolibImport = async (
  options?: DoctolibCleanupOptions
): Promise<DoctolibCleanupResult> => window.electronAPI.doctolib.cleanupImport(options);
