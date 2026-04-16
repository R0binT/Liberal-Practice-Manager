import type { ImportResult, Patient } from '../../shared/types';

export const importDoctolibPatients = async (): Promise<ImportResult> =>
  window.electronAPI.doctolib.importPatients();

export const importDoctolibAppointments = async (): Promise<ImportResult> =>
  window.electronAPI.doctolib.importAppointments();

export const processDoctolibPatient = async (
  patient: Patient,
  existingPatientId: number | null,
  shouldMerge: boolean
): Promise<ImportResult> =>
  window.electronAPI.doctolib.processPatient(patient, existingPatientId, shouldMerge);
