import type {
  CreatePatientInput,
  Patient,
  PatientListPageResult,
  PatientListQuery,
  UpdatePatientInput,
} from '@practice-manager/shared';

import { getPatientUseCases } from '@/composition/root';

/**
 * Patient reads for the mobile UI via application use cases + SQLite adapter.
 */
export const listPatientsPage = async (
  query: PatientListQuery
): Promise<PatientListPageResult> => {
  const useCases = await getPatientUseCases();
  return useCases.listPatientsPage(query);
};

export const createPatient = async (input: CreatePatientInput): Promise<Patient> => {
  const useCases = await getPatientUseCases();
  return useCases.createPatient(input);
};

export const getPatientById = async (id: number): Promise<Patient | undefined> => {
  const useCases = await getPatientUseCases();
  return useCases.getPatientById(id);
};

export const updatePatient = async (
  id: number,
  input: UpdatePatientInput
): Promise<Patient> => {
  const useCases = await getPatientUseCases();
  return useCases.updatePatient(id, input);
};

export const deletePatientGdprCompliant = async (id: number): Promise<boolean> => {
  const useCases = await getPatientUseCases();
  return useCases.deletePatientGdprCompliant(id);
};
