/**
 * Common types and utilities
 */

/**
 * Application view names
 */
export enum ViewName {
  PATIENTS = 'patients',
  PATIENT_FORM = 'patient-form',
  PATIENT_DETAIL = 'patient-detail',
  BILLING = 'billing',
  QUOTES = 'quotes',
  QUOTES_HISTORY = 'quotes-history',
  PRACTITIONER = 'practitioner',
  INVOICE_HISTORY = 'invoice-history',
  APPOINTMENTS = 'appointments',
  APPOINTMENT_FORM = 'appointment-form',
  SETTINGS = 'settings',
  MONTHLY_REVENUE = 'monthly-revenue',
  GDPR = 'gdpr',
  LOCK_SCREEN = 'lock-screen',
}

/**
 * API Response wrapper
 */
export interface ApiResponse<T = unknown> {
  success: boolean;
  data?: T;
  error?: string;
}

/**
 * File operation result
 */
export interface FileOperationResult {
  success: boolean;
  path?: string;
  cancelled?: boolean;
  error?: string;
}

/**
 * Appointment not present in Doctolib import (existing in app only)
 */
export interface MissingAppointmentFromImport {
  id: number;
  patientId: number;
  date: string;
  duration: number;
  price: number;
  patient: { id: number; firstName: string; lastName: string };
}

/**
 * Import result
 */
export interface ImportResult {
  success: boolean;
  cancelled?: boolean;
  imported?: number;
  updated?: number;
  errors?: number;
  error?: string;
  /** Appointments that exist in the app but were not in the Doctolib import */
  missingFromImport?: MissingAppointmentFromImport[];
  /** Patient import matches (Doctolib patients import - for interactive processing) */
  matches?: PatientImportMatch[];
}

/**
 * Patient import with potential match
 */
export interface PatientImportMatch {
  importedPatient: import('./patient').Patient;
  existingPatient?: import('./patient').Patient;
  matchType: 'doctolibId' | 'name' | 'none';
}
