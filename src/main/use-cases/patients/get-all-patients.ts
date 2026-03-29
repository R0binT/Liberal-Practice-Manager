import type { Patient } from '../../../shared/types';
import type { PatientRepositoryPort } from '../../domain/ports/patient-repository';

interface ExecuteGetAllPatientsUseCaseInput {
  readonly patientRepository: PatientRepositoryPort;
}

export function executeGetAllPatientsUseCase(input: ExecuteGetAllPatientsUseCaseInput): Patient[] {
  return input.patientRepository.getAllPatients();
}
