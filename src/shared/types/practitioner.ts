/**
 * Practitioner domain types
 */

export interface Practitioner {
  id?: number;
  name?: string;
  title?: string; // e.g., "Psychologue Clinicienne"
  address?: string;
  city?: string;
  postalCode?: string;
  phone?: string;
  email?: string;
  siret?: string;
  adeli?: string; // N°ADELI
  signaturePath?: string;
  updatedAt?: string;
}

/**
 * Practitioner update input
 */
export type UpdatePractitionerInput = Partial<Omit<Practitioner, 'id'>>;

/**
 * Practitioner info for PDF generation
 */
export interface PractitionerInfo {
  name?: string;
  title?: string;
  address?: string;
  phone?: string;
  email?: string;
  siret?: string;
  adeli?: string;
}
