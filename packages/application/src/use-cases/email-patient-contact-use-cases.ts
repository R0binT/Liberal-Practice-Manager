import type { PersistencePort } from '../persistence-port';
import type { AuditPort } from '../ports/audit-port';

export class EmailPatientContactUseCases {
  public constructor(
    private readonly persistence: PersistencePort,
    private readonly audit: AuditPort
  ) {}

  public persistRecipientEmailIfPatientHasNoEmail(
    patientId: number,
    toAddress: string
  ): boolean {
    const trimmed = toAddress.trim();
    if (!trimmed) {
      return false;
    }
    const patient = this.persistence.getPatientById(patientId);
    if (!patient || patient.email?.trim()) {
      return false;
    }
    this.persistence.updatePatient(patientId, { email: trimmed });
    this.audit.log('update', 'patient', patientId, 'Email saved from send');
    return true;
  }
}
