/**
 * Common types and utilities
 */

import type { Patient } from './patient';

export const ViewName = {
  PATIENTS: 'patients',
  PATIENT_FORM: 'patient-form',
  PATIENT_DETAIL: 'patient-detail',
  BILLING: 'billing',
  QUOTES: 'quotes',
  QUOTES_HISTORY: 'quotes-history',
  PRACTITIONER: 'practitioner',
  INVOICE_HISTORY: 'invoice-history',
  APPOINTMENTS: 'appointments',
  APPOINTMENT_FORM: 'appointment-form',
  SETTINGS: 'settings',
  SECURITY: 'security',
  BACKUP_RESTORE: 'backup-restore',
  EMAIL_CONFIG: 'email-config',
  REMINDERS: 'reminders',
  MONTHLY_REVENUE: 'monthly-revenue',
  GDPR: 'gdpr',
} as const;

export type ViewName = (typeof ViewName)[keyof typeof ViewName];

export interface ApiResponse<T = unknown> {
  success: boolean;
  data?: T;
  error?: string;
}

export interface FileOperationResult {
  success: boolean;
  path?: string;
  cancelled?: boolean;
  error?: string;
}

export interface MissingAppointmentFromImport {
  id: number;
  patientId: number;
  date: string;
  duration: number;
  price: number;
  patient: { id: number; firstName: string; lastName: string };
}

export interface ImportResult {
  success: boolean;
  cancelled?: boolean;
  imported?: number;
  updated?: number;
  skipped?: number;
  errors?: number;
  error?: string;
  missingFromImport?: MissingAppointmentFromImport[];
  matches?: PatientImportMatch[];
}

export interface PatientImportMatch {
  importedPatient: Patient;
  existingPatient?: Patient;
  matchType: 'doctolibId' | 'name' | 'none';
}
