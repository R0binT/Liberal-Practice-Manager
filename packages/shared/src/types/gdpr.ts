/**
 * GDPR compliance types
 */

import type { BillingSession } from './billing';
import type { Invoice } from './invoice';
import type { Patient } from './patient';
import type { Quote } from './quote';

export interface AuditLogEntry {
  id: number;
  timestamp: string;
  action: AuditAction;
  entityType: AuditEntityType;
  entityId?: number;
  details?: string;
  createdAt: string;
}

export type AuditAction =
  | 'create'
  | 'read'
  | 'update'
  | 'delete'
  | 'export'
  | 'import'
  | 'login'
  | 'logout'
  | 'encrypt'
  | 'erasure';

export type AuditEntityType =
  | 'patient'
  | 'billing_session'
  | 'invoice'
  | 'quote'
  | 'practitioner'
  | 'system'
  | 'auth';

export interface AuditLogFilters {
  startDate?: string;
  endDate?: string;
  action?: AuditAction;
  entityType?: AuditEntityType;
  entityId?: number;
  limit?: number;
  offset?: number;
}

export interface RetentionSettings {
  enabled: boolean;
  patientRetentionMonths: number;
  invoiceRetentionMonths: number;
  auditLogRetentionMonths: number;
  autoDeleteEnabled: boolean;
  lastCleanupDate?: string;
}

export const DEFAULT_RETENTION_SETTINGS: RetentionSettings = {
  enabled: false,
  patientRetentionMonths: 240,
  invoiceRetentionMonths: 120,
  auditLogRetentionMonths: 36,
  autoDeleteEnabled: false,
};

export interface RetentionPreview {
  expiredPatientIds: number[];
  expiredAuditLogCount: number;
}

export interface PatientDataExport {
  exportDate: string;
  patient: Patient;
  billingSessions: BillingSession[];
  invoices: Invoice[];
  quotes: Quote[];
  auditLog: AuditLogEntry[];
  consentGivenAt?: string;
}

export interface DpiaData {
  lastUpdated?: string;
  controllerName?: string;
  controllerContact?: string;
  processingDescription?: string;
  processingPurposes?: string;
  legalBasis?: string;
  dataCategories?: string;
  dataSubjects?: string;
  retentionPeriods?: string;
  securityMeasures?: string;
  riskAssessment?: string;
  riskMitigation?: string;
  dpoConsulted?: boolean;
  dpoComments?: string;
}

export interface RopaData {
  lastUpdated?: string;
  controllerName?: string;
  controllerAddress?: string;
  controllerContact?: string;
  dpoName?: string;
  dpoContact?: string;
  processingActivities?: RopaActivity[];
}

export interface RopaActivity {
  id: string;
  name: string;
  purpose: string;
  legalBasis: string;
  dataCategories: string;
  dataSubjects: string;
  recipients: string;
  transfers: string;
  retentionPeriod: string;
  securityMeasures: string;
}
