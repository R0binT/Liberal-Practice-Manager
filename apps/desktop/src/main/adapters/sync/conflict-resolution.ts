import type { SyncChangeRecord, SyncConflict, SyncConflictResolution } from '../../../shared/types';

export type { SyncConflict };
export type ConflictResolution = SyncConflictResolution;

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

export function countUnresolvedConflicts(
  changes: readonly SyncChangeRecord[],
  conflicts: readonly SyncConflict[]
): number {
  const changeById = new Map(changes.map(change => [change.id, change]));
  let unresolved = 0;
  for (const conflict of conflicts) {
    const local = changeById.get(conflict.changeId);
    if (!local) {
      continue;
    }
    if (resolveConflict(local, conflict) === 'keep_local') {
      unresolved += 1;
    }
  }
  return unresolved;
}
