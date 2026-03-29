/**
 * Patient domain types
 */

export interface Patient {
  id?: number;
  firstName: string;
  lastName: string;
  dateOfBirth?: string;
  address?: string;
  city?: string;
  postalCode?: string;
  phone?: string;
  email?: string;
  socialSecurityNumber?: string;
  doctolibId?: string;
  notes?: string;
  consentGivenAt?: string;
  createdAt?: string;
  updatedAt?: string;
}

export type CreatePatientInput = Omit<Patient, 'id' | 'createdAt' | 'updatedAt'>;
export type UpdatePatientInput = Partial<Omit<Patient, 'id' | 'createdAt'>>;
