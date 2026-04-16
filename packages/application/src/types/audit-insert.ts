/**
 * Row written by {@link PersistencePort.insertAuditLog}.
 */
export type AuditLogInsert = {
  readonly timestamp: string;
  readonly action: string;
  readonly entityType: string;
  readonly entityId: number | null;
  readonly details: string | null;
  readonly createdAt: string;
};
