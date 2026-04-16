import type { AuditLogEntry, AuditLogFilters } from '@practice-manager/shared';

export type AuditReadPort = {
  readonly getLog: (filters?: AuditLogFilters) => AuditLogEntry[];
  readonly getLogCount: (filters?: AuditLogFilters) => number;
};
