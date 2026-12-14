/**
 * Meta table keys for Sync 1.0 (desktop + mobile).
 * Values are stored in SQLite `meta` via PersistencePort / adapters.
 */
export const SYNC_META_KEYS = {
  provider: 'sync:provider',
  endpointUrl: 'sync:endpointUrl',
  deviceId: 'sync:deviceId',
  authToken: 'sync:authToken',
  lastSyncAt: 'sync:lastSyncAt',
  lastSuccessAt: 'sync:lastSuccessAt',
  lastFailureAt: 'sync:lastFailureAt',
  lastError: 'sync:lastError',
  negotiatedProtocolVersion: 'sync:negotiatedProtocolVersion',
  unresolvedConflictsCount: 'sync:unresolvedConflictsCount',
} as const;

export type SyncMetaKey = (typeof SYNC_META_KEYS)[keyof typeof SYNC_META_KEYS];