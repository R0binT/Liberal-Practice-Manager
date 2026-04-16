import type { SyncChangeRecord, SyncConfig } from '../../../../shared/types';
import { clearMasterKey, setMasterKey } from '../../security/context';
import { createMasterKey } from '../../security/crypto';
import { SyncService } from '../sync-service';

class InMemoryStore {
  private readonly meta = new Map<string, string>();
  private readonly changes: SyncChangeRecord[];
  public readonly failedCalls: Array<{ changeIds: number[]; errorMessage: string }> = [];

  public constructor(changes: SyncChangeRecord[] = []) {
    this.changes = changes;
  }

  public getMetaValue(key: string): string | undefined {
    return this.meta.get(key);
  }

  public setMetaValue(key: string, value: string): void {
    this.meta.set(key, value);
  }

  public listPendingSyncChanges(limit = 200): SyncChangeRecord[] {
    return this.changes.slice(0, limit);
  }

  public getPendingSyncChangesCount(): number {
    return this.changes.length;
  }

  public markSyncChangesSynced(changeIds: number[]): void {
    const ids = new Set(changeIds);
    const remaining = this.changes.filter(change => !ids.has(change.id));
    this.changes.splice(0, this.changes.length, ...remaining);
  }

  public markSyncChangesFailed(changeIds: number[], errorMessage: string): void {
    this.failedCalls.push({ changeIds, errorMessage });
  }
}

describe('SyncService', () => {
  beforeEach(() => {
    setMasterKey(createMasterKey());
  });

  afterEach(() => {
    clearMasterKey();
  });

  const config: SyncConfig = {
    provider: 'http-backend',
    endpointUrl: 'https://example.test',
    deviceId: 'desktop-1',
    authToken: 'token',
  };
  const nowIso = '2026-03-19T10:00:00.000Z';

  function createPendingChange(baseUpdatedAt?: string): SyncChangeRecord {
    return {
      id: 1,
      entityType: 'patient',
      entityId: '1',
      operation: 'update',
      occurredAt: nowIso,
      attemptCount: 0,
      baseUpdatedAt,
    };
  }

  it('returns failure when not configured', async () => {
    const store = new InMemoryStore();
    const service = new SyncService(
      store as never,
      {
        pushChanges: jest.fn(),
        pullChanges: jest.fn(async () => ({ changes: [] })),
      } as never
    );
    const result = await service.triggerSync();
    expect(result.success).toBe(false);
    expect(result.error).toContain('not configured');
  });

  it('push conflict resolved as accept_remote marks local change synced', async () => {
    const store = new InMemoryStore([createPendingChange('2026-03-19T09:00:00.000Z')]);
    const service = new SyncService(
      store as never,
      {
        pushChanges: jest.fn(async () => ({
          acceptedChangeIds: [],
          conflicts: [{ changeId: 1, serverUpdatedAt: '2026-03-19T09:30:00.000Z' }],
        })),
        pullChanges: jest.fn(async () => ({ changes: [] })),
      } as never
    );
    service.saveConfig(config);
    const result = await service.triggerSync();
    expect(result.success).toBe(true);
    expect(result.pushedChanges).toBe(1);
    expect(result.remainingPending).toBe(0);
  });

  it('push conflict resolved as keep_local leaves change pending', async () => {
    const store = new InMemoryStore([createPendingChange('2026-03-19T10:00:00.000Z')]);
    const service = new SyncService(
      store as never,
      {
        pushChanges: jest.fn(async () => ({
          acceptedChangeIds: [],
          conflicts: [{ changeId: 1, serverUpdatedAt: '2026-03-19T09:30:00.000Z' }],
        })),
        pullChanges: jest.fn(async () => ({ changes: [] })),
      } as never
    );
    service.saveConfig(config);
    const result = await service.triggerSync();
    expect(result.success).toBe(true);
    expect(result.pushedChanges).toBe(0);
    expect(result.remainingPending).toBe(1);
  });

  it('applies pulled remote changes through remoteChangeApplier', async () => {
    const store = new InMemoryStore();
    const remoteChanges = [
      {
        changeId: 'remote-1',
        entityType: 'patient',
        entityId: '1',
        operation: 'update',
        payload: { firstName: 'Alice' },
        updatedAt: nowIso,
      },
    ];
    const remoteChangeApplier = jest.fn(() => 1);
    const service = new SyncService(
      store as never,
      {
        pushChanges: jest.fn(),
        pullChanges: jest.fn(async () => ({ changes: remoteChanges })),
      } as never,
      remoteChangeApplier
    );
    service.saveConfig(config);
    const result = await service.triggerSync();
    expect(result.success).toBe(true);
    expect(result.pulledChanges).toBe(1);
    expect(remoteChangeApplier).toHaveBeenCalledWith(remoteChanges);
  });

  it('marks attempted changes failed and returns failure when push throws', async () => {
    const store = new InMemoryStore([
      createPendingChange('2026-03-19T09:00:00.000Z'),
      {
        id: 2,
        entityType: 'invoice',
        entityId: 'inv-1',
        operation: 'create',
        occurredAt: nowIso,
        attemptCount: 0,
      },
    ]);
    const service = new SyncService(
      store as never,
      {
        pushChanges: jest.fn(async () => {
          throw new Error('push unavailable');
        }),
        pullChanges: jest.fn(async () => ({ changes: [] })),
      } as never
    );
    service.saveConfig(config);
    const result = await service.triggerSync();
    expect(result.success).toBe(false);
    expect(result.error).toBe('push unavailable');
    expect(store.failedCalls).toEqual([
      {
        changeIds: [1, 2],
        errorMessage: 'push unavailable',
      },
    ]);
  });

  it('does not mark already-synced changes failed when pull throws after successful push', async () => {
    const store = new InMemoryStore([createPendingChange('2026-03-19T09:00:00.000Z')]);
    const service = new SyncService(
      store as never,
      {
        pushChanges: jest.fn(async () => ({
          acceptedChangeIds: [1],
          conflicts: [],
        })),
        pullChanges: jest.fn(async () => {
          throw new Error('pull unavailable');
        }),
      } as never
    );
    service.saveConfig(config);
    const result = await service.triggerSync();
    expect(result.success).toBe(false);
    expect(result.error).toBe('pull unavailable');
    expect(store.failedCalls).toEqual([
      {
        changeIds: [],
        errorMessage: 'pull unavailable',
      },
    ]);
  });
});
