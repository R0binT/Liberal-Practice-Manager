import type {
  CreatePatientInput,
  Patient,
  PatientListPageResult,
  PatientListQuery,
  UpdatePatientInput,
} from '@practice-manager/shared';

import type { PersistencePort } from '../persistence-port';
import type { AuditPort } from '../ports/audit-port';

/**
 * Patient workflows invoked by driving adapters (IPC, HTTP, etc.).
 */
export class PatientUseCases {
  public constructor(
    private readonly persistence: PersistencePort,
    private readonly audit: AuditPort
  ) {}

  public listPatientsPage(query: PatientListQuery): PatientListPageResult {
    this.audit.log('read', 'patient', undefined, 'Retrieved patient page');
    return this.persistence.listPatientsPage(query);
  }

  public getPatientById(id: number): Patient | undefined {
    this.audit.log('read', 'patient', id, 'Retrieved patient');
    return this.persistence.getPatientById(id);
  }

  public createPatient(patient: CreatePatientInput): Patient {
    const created = this.persistence.createPatient(patient);
    this.audit.log('create', 'patient', created.id);
    return created;
  }

  public updatePatient(id: number, patient: UpdatePatientInput): Patient {
    const updated = this.persistence.updatePatient(id, patient);
    this.audit.log('update', 'patient', id);
    return updated;
  }

  /**
   * Deletes a patient after anonymizing references on invoices and quotes.
   * Order matches {@link GdprUseCases.erasePatientData} persistence steps (minus file deletion):
   * scrub embedded sessions while `patient_id` still resolves, then clear links and names.
   */
  public deletePatientGdprCompliant(id: number): boolean {
    this.persistence.anonymizePatientInInvoiceSessions(id);
    this.persistence.anonymizePatientInQuoteSessions(id);
    this.persistence.anonymizePatientInInvoices(id);
    this.persistence.anonymizePatientInQuotes(id);
    const result = this.persistence.deletePatient(id);
    if (!result) {
      return false;
    }
    this.audit.log(
      'delete',
      'patient',
      id,
      'GDPR-compliant deletion with invoice/quote anonymization'
    );
    return true;
  }
}
