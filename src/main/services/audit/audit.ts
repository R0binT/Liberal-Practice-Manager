/**
 * Audit logging service for GDPR compliance.
 *
 * Records all data access and modification events.
 * Audit log entries must NOT contain PII - use entity IDs only.
 */

import type { AuditAction, AuditEntityType, AuditLogEntry, AuditLogFilters } from '../../../shared/types/gdpr';
import { dbManager } from '../data';

class AuditService {
  /**
   * Log an audit event.
   *
   * @param action - The action performed (create, read, update, delete, etc.)
   * @param entityType - The type of entity affected
   * @param entityId - The ID of the entity (optional)
   * @param details - Additional non-PII details as a string (optional)
   */
  log(
    action: AuditAction,
    entityType: AuditEntityType,
    entityId?: number,
    details?: string
  ): void {
    try {
      const now = new Date().toISOString();
      dbManager.insertAuditLog({
        timestamp: now,
        action,
        entityType,
        entityId: entityId ?? null,
        details: details ?? null,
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
    return dbManager.getAuditLog(filters);
  }

  /**
   * Get all audit log entries for a specific patient.
   */
  getLogForPatient(patientId: number): AuditLogEntry[] {
    return dbManager.getAuditLog({
      entityType: 'patient',
      entityId: patientId,
    });
  }

  /**
   * Get audit log entry count for display/pagination.
   */
  getLogCount(filters?: AuditLogFilters): number {
    return dbManager.getAuditLogCount(filters);
  }

  /**
   * Delete audit log entries older than the specified number of months.
   */
  purgeOldEntries(months: number): number {
    return dbManager.purgeExpiredAuditLogs(months);
  }
}

export const auditService = new AuditService();
