/**
 * Audit logging service for GDPR compliance.
 *
 * Records all data access and modification events.
 * Audit log entries must NOT contain PII - use entity IDs only.
 */

import type {
  AuditAction,
  AuditEntityType,
  AuditLogEntry,
  AuditLogFilters,
} from '../../../shared/types/gdpr';
import { persistence } from '../../persistence';

const MAX_AUDIT_DETAILS_LENGTH = 300;

const EMAIL_PATTERN = /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi;

// Redacts very long digit runs often found in credentials/identifiers.
const LONG_DIGIT_SEQUENCE_PATTERN = /\b(?:\d[ -]?){9,}\d\b/g;

// Broad phone-like pattern: digit/separator groups that typically represent phone numbers.
// We'll still validate by counting digits inside the replacement callback.
const PHONE_LIKE_PATTERN = /\b\+?\d[\d\s().-]{7,}\d\b/g;

function sanitizeAuditDetails(details: string | undefined | null): string | null {
  if (!details) return null;

  let sanitized = details;

  sanitized = sanitized.replace(EMAIL_PATTERN, '[REDACTED_EMAIL]');
  sanitized = sanitized.replace(LONG_DIGIT_SEQUENCE_PATTERN, '[REDACTED_DIGITS]');
  sanitized = sanitized.replace(PHONE_LIKE_PATTERN, match => {
    const digits = match.replace(/\D/g, '');
    if (digits.length >= 9 && digits.length <= 15) {
      return '[REDACTED_PHONE]';
    }
    return '[REDACTED_DIGITS]';
  });

  if (sanitized.length > MAX_AUDIT_DETAILS_LENGTH) {
    sanitized = `${sanitized.slice(0, MAX_AUDIT_DETAILS_LENGTH)}...`;
  }

  return sanitized;
}

class AuditService {
  /**
   * Log an audit event.
   *
   * @param action - The action performed (create, read, update, delete, etc.)
   * @param entityType - The type of entity affected
   * @param entityId - The ID of the entity (optional)
   * @param details - Additional non-PII details as a string (optional)
   */
  log(action: AuditAction, entityType: AuditEntityType, entityId?: number, details?: string): void {
    try {
      const now = new Date().toISOString();
      const safeDetails = sanitizeAuditDetails(details);
      persistence.insertAuditLog({
        timestamp: now,
        action,
        entityType,
        entityId: entityId ?? null,
        details: safeDetails ?? null,
        createdAt: now,
      });
    } catch (error) {
      // Audit logging should never crash the application
      console.error('Failed to write audit log:', error);
    }
  }

  /**
   * Get audit log entries with optional filters.
   */
  getLog(filters?: AuditLogFilters): AuditLogEntry[] {
    return persistence.getAuditLog(filters);
  }

  /**
   * Get all audit log entries for a specific patient.
   */
  getLogForPatient(patientId: number): AuditLogEntry[] {
    return persistence.getAuditLog({
      entityType: 'patient',
      entityId: patientId,
    });
  }

  /**
   * Get audit log entry count for display/pagination.
   */
  getLogCount(filters?: AuditLogFilters): number {
    return persistence.getAuditLogCount(filters);
  }

  /**
   * Delete audit log entries older than the specified number of months.
   */
  purgeOldEntries(months: number): number {
    return persistence.purgeExpiredAuditLogs(months);
  }
}

export const auditService = new AuditService();
