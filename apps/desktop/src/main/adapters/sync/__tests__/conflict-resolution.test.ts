import type { SyncChangeRecord } from '../../../../shared/types';
import {
  countUnresolvedConflicts,
  resolveConflict,
  type SyncConflict,
} from '../conflict-resolution';

describe('resolveConflict', () => {
  const nowIso = '2026-03-19T10:00:00.000Z';

  const createChange = (baseUpdatedAt?: string): SyncChangeRecord => ({
    id: 1,
    entityType: 'patient',
    entityId: '1',
    operation: 'update',
    occurredAt: nowIso,
    attemptCount: 0,
    baseUpdatedAt,
  });

  it('keeps local when the change has no base timestamp', () => {
    const conflict: SyncConflict = { changeId: 1, serverUpdatedAt: nowIso };
    expect(resolveConflict(createChange(), conflict)).toBe('keep_local');
  });

  it('keeps local when the server timestamp is missing', () => {
    const conflict: SyncConflict = { changeId: 1 };
    expect(resolveConflict(createChange(nowIso), conflict)).toBe('keep_local');
  });

  it('keeps local when the local timestamp is not a date', () => {
    const conflict: SyncConflict = { changeId: 1, serverUpdatedAt: nowIso };
    expect(resolveConflict(createChange('not-a-date'), conflict)).toBe('keep_local');
  });

  it('keeps local when the server timestamp is not a date', () => {
    const conflict: SyncConflict = { changeId: 1, serverUpdatedAt: 'not-a-date' };
    expect(resolveConflict(createChange(nowIso), conflict)).toBe('keep_local');
  });

  it('counts unresolved conflicts as keep_local resolutions only', () => {
    const changes: SyncChangeRecord[] = [
      { ...createChange('2026-03-19T10:00:00.000Z'), id: 1 },
      { ...createChange('2026-03-19T09:00:00.000Z'), id: 2 },
    ];
    const conflicts: SyncConflict[] = [
      { changeId: 1, serverUpdatedAt: '2026-03-19T09:30:00.000Z' },
      { changeId: 2, serverUpdatedAt: '2026-03-19T09:30:00.000Z' },
    ];
    expect(countUnresolvedConflicts(changes, conflicts)).toBe(1);
  });
});
