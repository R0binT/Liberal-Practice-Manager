import type { Patient } from '../../shared/types';
import type { PatientRepositoryPort } from '../domain/ports/patient-repository';
import { dbManager } from '../services/data';

class PatientRepositoryAdapter implements PatientRepositoryPort {
  public getAllPatients(): Patient[] {
    return dbManager.getAllPatients();
  }
}

export const patientRepositoryAdapter: PatientRepositoryPort = new PatientRepositoryAdapter();
