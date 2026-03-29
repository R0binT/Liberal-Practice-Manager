import type { Patient } from '../../../../shared/types';
import { executeGetAllPatientsUseCase } from '../get-all-patients';

describe('executeGetAllPatientsUseCase', () => {
  it('returns patients from the injected repository port', () => {
    const expectedPatients: Patient[] = [
      {
        id: 1,
        firstName: 'Jane',
        lastName: 'Doe',
        dateOfBirth: undefined,
        address: undefined,
        city: undefined,
        postalCode: undefined,
        phone: undefined,
        email: undefined,
        socialSecurityNumber: undefined,
        doctolibId: undefined,
        notes: undefined,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      },
    ];
    const actualPatients = executeGetAllPatientsUseCase({
      patientRepository: {
        getAllPatients: () => expectedPatients,
      },
    });

    expect(actualPatients).toEqual(expectedPatients);
  });
});
