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
  doctolibId?: string; // Doctolib ID for matching on import
  notes?: string;
  consentGivenAt?: string; // GDPR consent timestamp
  createdAt?: string;
  updatedAt?: string;
}

/**
 * Patient creation input (without auto-generated fields)
 */
export type CreatePatientInput = Omit<Patient, 'id' | 'createdAt' | 'updatedAt'>;

/**
 * Patient update input (all fields optional except id)
 */
export type UpdatePatientInput = Partial<Omit<Patient, 'id' | 'createdAt'>>;
