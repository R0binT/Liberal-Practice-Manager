import type { AuditAction, AuditEntityType } from '@practice-manager/shared';

/**
 * Application port for GDPR-safe audit lines (no PII in details).
 */
export type AuditPort = {
  readonly log: (
    action: AuditAction,
    entityType: AuditEntityType,
    entityId?: number,
    details?: string
  ) => void;
};
