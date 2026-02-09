/**
 * GDPR compliance types
 */

import type { Patient } from './patient';
import type { BillingSession } from './billing';
import type { Invoice } from './invoice';
import type { Quote } from './quote';

/**
 * Audit log entry
 */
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

/**
 * Audit log query filters
 */
export interface AuditLogFilters {
  startDate?: string;
  endDate?: string;
  action?: AuditAction;
  entityType?: AuditEntityType;
  entityId?: number;
  limit?: number;
  offset?: number;
}

/**
 * Data retention settings
 */
export interface RetentionSettings {
  enabled: boolean;
  patientRetentionMonths: number;    // default: 240 (20 years for medical)
  invoiceRetentionMonths: number;    // default: 120 (10 years for tax/legal)
  auditLogRetentionMonths: number;   // default: 36 (3 years)
  autoDeleteEnabled: boolean;        // default: false (manual review first)
  lastCleanupDate?: string;
}

/**
 * Default retention settings
 */
export const DEFAULT_RETENTION_SETTINGS: RetentionSettings = {
  enabled: false,
  patientRetentionMonths: 240,
  invoiceRetentionMonths: 120,
  auditLogRetentionMonths: 36,
  autoDeleteEnabled: false,
};

/**
 * Retention preview - what would be cleaned up
 */
export interface RetentionPreview {
  expiredPatientIds: number[];
  expiredAuditLogCount: number;
}

/**
 * Full patient data export for GDPR portability (Art. 20)
 */
export interface PatientDataExport {
  exportDate: string;
  patient: Patient;
  billingSessions: BillingSession[];
  invoices: Invoice[];
  quotes: Quote[];
  auditLog: AuditLogEntry[];
  consentGivenAt?: string;
}

/**
 * DPIA (Data Protection Impact Assessment) form data
 */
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

/**
 * ROPA (Record of Processing Activities) form data
 */
export interface RopaData {
  lastUpdated?: string;
  controllerName?: string;
  controllerAddress?: string;
  controllerContact?: string;
  dpoName?: string;
  dpoContact?: string;
  processingActivities?: RopaActivity[];
}

/**
 * Individual processing activity for ROPA
 */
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
