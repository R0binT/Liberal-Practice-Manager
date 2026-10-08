import type { Patient } from '@practice-manager/shared';

import type { PersistencePort } from '../persistence-port';
import type { AuditPort } from '../ports/audit-port';
import { EmailPatientContactUseCases } from '../use-cases/email-patient-contact-use-cases';

describe('EmailPatientContactUseCases', () => {
  test('returns false when patient already has email', () => {
    const persistence: jest.Mocked<Pick<PersistencePort, 'getPatientById' | 'updatePatient'>> = {
      getPatientById: jest.fn().mockReturnValue({ id: 1, firstName: 'A', lastName: 'B', email: 'x@y.z' }),
      updatePatient: jest.fn(),
    };
    const audit: AuditPort = { log: jest.fn() };
    const useCases = new EmailPatientContactUseCases(
      persistence as unknown as PersistencePort,
      audit
    );
    expect(useCases.persistRecipientEmailIfPatientHasNoEmail(1, 'new@example.com')).toBe(false);
    expect(persistence.updatePatient).not.toHaveBeenCalled();
  });

  test('updates patient and audits when email was empty', () => {
    const patient: Patient = { id: 2, firstName: 'C', lastName: 'D' };
    const persistence: jest.Mocked<Pick<PersistencePort, 'getPatientById' | 'updatePatient'>> = {
      getPatientById: jest.fn().mockReturnValue(patient),
      updatePatient: jest.fn(),
    };
    const audit: jest.Mocked<AuditPort> = { log: jest.fn() };
    const useCases = new EmailPatientContactUseCases(
      persistence as unknown as PersistencePort,
      audit
    );
    expect(useCases.persistRecipientEmailIfPatientHasNoEmail(2, '  e@f.com  ')).toBe(true);
    expect(persistence.updatePatient).toHaveBeenCalledWith(2, { email: 'e@f.com' });
    expect(audit.log).toHaveBeenCalledWith('update', 'patient', 2, 'Email saved from send');
  });

  test('returns false when the address is blank', () => {
    const persistence: jest.Mocked<Pick<PersistencePort, 'getPatientById' | 'updatePatient'>> = {
      getPatientById: jest.fn(),
      updatePatient: jest.fn(),
    };
    const audit: AuditPort = { log: jest.fn() };
    const useCases = new EmailPatientContactUseCases(
      persistence as unknown as PersistencePort,
      audit
    );
    expect(useCases.persistRecipientEmailIfPatientHasNoEmail(1, '   ')).toBe(false);
    expect(persistence.getPatientById).not.toHaveBeenCalled();
  });

  test('returns false when the patient is missing', () => {
    const persistence: jest.Mocked<Pick<PersistencePort, 'getPatientById' | 'updatePatient'>> = {
      getPatientById: jest.fn().mockReturnValue(undefined),
      updatePatient: jest.fn(),
    };
    const audit: AuditPort = { log: jest.fn() };
    const useCases = new EmailPatientContactUseCases(
      persistence as unknown as PersistencePort,
      audit
    );
    expect(useCases.persistRecipientEmailIfPatientHasNoEmail(9, 'a@b.c')).toBe(false);
    expect(persistence.updatePatient).not.toHaveBeenCalled();
  });
});
