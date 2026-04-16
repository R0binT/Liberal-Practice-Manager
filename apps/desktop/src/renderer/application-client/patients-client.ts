import type { Patient, PatientListPageResult, PatientListQuery } from '../../shared/types';

export const listPatientsPage = async (query: PatientListQuery): Promise<PatientListPageResult> =>
  window.electronAPI.patients.listPage(query);

export const getPatientById = async (id: number): Promise<Patient | undefined> =>
  window.electronAPI.patients.getById(id);

export const createPatient = async (
  patient: import('../../shared/types').CreatePatientInput
): Promise<Patient> => window.electronAPI.patients.create(patient);

export const updatePatient = async (
  id: number,
  patient: import('../../shared/types').UpdatePatientInput
): Promise<Patient> => window.electronAPI.patients.update(id, patient);

export const deletePatient = async (id: number): Promise<boolean> =>
  window.electronAPI.patients.delete(id);
