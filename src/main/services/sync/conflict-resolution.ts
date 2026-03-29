import type { SyncChangeRecord } from '../../../shared/types';

export interface SyncConflict {
  readonly changeId: number;
  readonly serverUpdatedAt?: string;
}

export type ConflictResolution = 'keep_local' | 'accept_remote';

export function resolveConflict(
  change: SyncChangeRecord,
  conflict: SyncConflict
): ConflictResolution {
  if (!change.baseUpdatedAt || !conflict.serverUpdatedAt) {
    return 'keep_local';
  }
  const localTime = new Date(change.baseUpdatedAt).getTime();
  const serverTime = new Date(conflict.serverUpdatedAt).getTime();
  if (Number.isNaN(localTime) || Number.isNaN(serverTime)) {
    return 'keep_local';
  }
  return localTime > serverTime ? 'keep_local' : 'accept_remote';
}
