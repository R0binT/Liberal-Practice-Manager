import type { Patient } from '../../../shared/types';

/**
 * Port for patient read/write operations used by use-cases.
 */
export interface PatientRepositoryPort {
  getAllPatients(): Patient[];
}
