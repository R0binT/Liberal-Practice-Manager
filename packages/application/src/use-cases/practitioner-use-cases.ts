import type { Practitioner, UpdatePractitionerInput } from '@practice-manager/shared';

import type { PersistencePort } from '../persistence-port';
import type { AuditPort } from '../ports/audit-port';

export class PractitionerUseCases {
  public constructor(
    private readonly persistence: PersistencePort,
    private readonly audit: AuditPort
  ) {}

  public getPractitioner(): Practitioner | undefined {
    this.audit.log('read', 'practitioner', 1, 'Retrieved practitioner info');
    return this.persistence.getPractitioner();
  }

  public updatePractitioner(practitioner: UpdatePractitionerInput): Practitioner {
    const updated = this.persistence.updatePractitioner(
      practitioner as Partial<Omit<Practitioner, 'id' | 'updatedAt'>>
    );
    this.audit.log('update', 'practitioner', 1);
    return updated;
  }
}
