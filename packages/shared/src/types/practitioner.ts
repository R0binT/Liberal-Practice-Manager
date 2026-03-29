/**
 * Practitioner domain types
 */

export interface Practitioner {
  id?: number;
  name?: string;
  title?: string;
  address?: string;
  city?: string;
  postalCode?: string;
  phone?: string;
  email?: string;
  siret?: string;
  adeli?: string;
  signaturePath?: string;
  updatedAt?: string;
}

export type UpdatePractitionerInput = Partial<Omit<Practitioner, 'id'>>;

export interface PractitionerInfo {
  name?: string;
  title?: string;
  address?: string;
  phone?: string;
  email?: string;
  siret?: string;
  adeli?: string;
}
