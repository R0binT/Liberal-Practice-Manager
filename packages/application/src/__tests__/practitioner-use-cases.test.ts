import type { Practitioner, UpdatePractitionerInput } from '@practice-manager/shared';

import type { PersistencePort } from '../persistence-port';
import type { AuditPort } from '../ports/audit-port';
import { PractitionerUseCases } from '../use-cases/practitioner-use-cases';

describe('PractitionerUseCases', () => {
  const buildPersistenceStub = (): jest.Mocked<
    Pick<PersistencePort, 'getPractitioner' | 'updatePractitioner'>
  > => ({
    getPractitioner: jest.fn(),
    updatePractitioner: jest.fn(),
  });

  const buildAuditStub = (): jest.Mocked<AuditPort> => ({
    log: jest.fn(),
  });

  test('getPractitioner audits read', () => {
    const persistenceMethods = buildPersistenceStub();
    const audit = buildAuditStub();
    const persistence = persistenceMethods as unknown as PersistencePort;
    const row: Practitioner = { id: 1, name: 'Dr. Who' };
    persistenceMethods.getPractitioner.mockReturnValue(row);
    const useCases = new PractitionerUseCases(persistence, audit);
    expect(useCases.getPractitioner()).toBe(row);
    expect(audit.log).toHaveBeenCalledWith('read', 'practitioner', 1, 'Retrieved practitioner info');
  });

  test('updatePractitioner persists then audits', () => {
    const persistenceMethods = buildPersistenceStub();
    const audit = buildAuditStub();
    const persistence = persistenceMethods as unknown as PersistencePort;
    const patch: UpdatePractitionerInput = { name: 'Dr. No' };
    const updated: Practitioner = { id: 1, name: 'Dr. No', updatedAt: '2026-04-16' };
    persistenceMethods.updatePractitioner.mockReturnValue(updated);
    const useCases = new PractitionerUseCases(persistence, audit);
    expect(useCases.updatePractitioner(patch)).toBe(updated);
    expect(audit.log).toHaveBeenCalledWith('update', 'practitioner', 1);
  });
});
