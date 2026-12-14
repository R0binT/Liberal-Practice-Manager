import type { SyncChangeRecord, SyncConfig } from '../../../../shared/types';
import { clearMasterKey, setMasterKey } from '../../security/context';
import { createMasterKey } from '../../security/crypto';
import { SyncService } from '../sync-service';

const restoreEnvVar = (name: string, value: string | undefined): void => {
  if (value == null) {
    delete process.env[name];
    return;
  }
  process.env[name] = value;
};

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
    delete process.env.PRACTICE_MANAGER_SYNC_PROVIDER;
    delete process.env.PRACTICE_MANAGER_SYNC_ENDPOINT_URL;
    delete process.env.PRACTICE_MANAGER_SYNC_DEVICE_ID;
    delete process.env.PRACTICE_MANAGER_SYNC_AUTH_TOKEN;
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

  const mockAcceptedHandshake = async () => ({
    protocolVersion: 1,
    serverTime: nowIso,
    accepted: true,
  });

  const createSyncClientStub = (
    overrides: Partial<{
      handshake: jest.Mock;
      pushChanges: jest.Mock;
      pullChanges: jest.Mock;
    }> = {}
  ) => ({
    handshake: jest.fn(mockAcceptedHandshake),
    pushChanges: jest.fn(),
    pullChanges: jest.fn(async () => ({ changes: [] })),
    ...overrides,
  });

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
    const service = new SyncService(store as never, createSyncClientStub() as never);
    const result = await service.triggerSync();
    expect(result.success).toBe(false);
    expect(result.error).toContain('not configured');
  });

  it('reads sync configuration from environment when store is empty', async () => {
    const previousProvider = process.env.PRACTICE_MANAGER_SYNC_PROVIDER;
    const previousEndpoint = process.env.PRACTICE_MANAGER_SYNC_ENDPOINT_URL;
    const previousDeviceId = process.env.PRACTICE_MANAGER_SYNC_DEVICE_ID;
    const previousToken = process.env.PRACTICE_MANAGER_SYNC_AUTH_TOKEN;
    process.env.PRACTICE_MANAGER_SYNC_PROVIDER = 'http-backend';
    process.env.PRACTICE_MANAGER_SYNC_ENDPOINT_URL = 'https://env-sync.example.test';
    process.env.PRACTICE_MANAGER_SYNC_DEVICE_ID = 'env-desktop-01';
    process.env.PRACTICE_MANAGER_SYNC_AUTH_TOKEN = 'env-token';
    try {
      const store = new InMemoryStore();
      const pullChanges = jest.fn(async () => ({ changes: [] }));
      const service = new SyncService(
        store as never,
        createSyncClientStub({ pullChanges }) as never
      );
      const status = service.getStatus();
      expect(status.isConfigured).toBe(true);
      expect(status.provider).toBe('http-backend');
      expect(status.configSource).toBe('env');
      const result = await service.triggerSync();
      expect(result.success).toBe(true);
      expect(pullChanges).toHaveBeenCalledWith(
        expect.objectContaining({
          endpointUrl: 'https://env-sync.example.test',
          deviceId: 'env-desktop-01',
          authToken: 'env-token',
        }),
        null
      );
    } finally {
      restoreEnvVar('PRACTICE_MANAGER_SYNC_PROVIDER', previousProvider);
      restoreEnvVar('PRACTICE_MANAGER_SYNC_ENDPOINT_URL', previousEndpoint);
      restoreEnvVar('PRACTICE_MANAGER_SYNC_DEVICE_ID', previousDeviceId);
      restoreEnvVar('PRACTICE_MANAGER_SYNC_AUTH_TOKEN', previousToken);
    }
  });

  it('prefers saved sync configuration over environment values', async () => {
    const previousProvider = process.env.PRACTICE_MANAGER_SYNC_PROVIDER;
    const previousEndpoint = process.env.PRACTICE_MANAGER_SYNC_ENDPOINT_URL;
    const previousDeviceId = process.env.PRACTICE_MANAGER_SYNC_DEVICE_ID;
    const previousToken = process.env.PRACTICE_MANAGER_SYNC_AUTH_TOKEN;
    process.env.PRACTICE_MANAGER_SYNC_PROVIDER = 'http-backend';
    process.env.PRACTICE_MANAGER_SYNC_ENDPOINT_URL = 'https://env-sync.example.test';
    process.env.PRACTICE_MANAGER_SYNC_DEVICE_ID = 'env-device';
    process.env.PRACTICE_MANAGER_SYNC_AUTH_TOKEN = 'env-token';
    try {
      const store = new InMemoryStore();
      const pullChanges = jest.fn(async () => ({ changes: [] }));
      const service = new SyncService(
        store as never,
        createSyncClientStub({ pullChanges }) as never
      );
      service.saveConfig(config);
      const status = service.getStatus();
      expect(status.configSource).toBe('stored');
      const result = await service.triggerSync();
      expect(result.success).toBe(true);
      expect(pullChanges).toHaveBeenCalledWith(
        expect.objectContaining({
          endpointUrl: config.endpointUrl,
          deviceId: config.deviceId,
          authToken: config.authToken,
        }),
        null
      );
    } finally {
      restoreEnvVar('PRACTICE_MANAGER_SYNC_PROVIDER', previousProvider);
      restoreEnvVar('PRACTICE_MANAGER_SYNC_ENDPOINT_URL', previousEndpoint);
      restoreEnvVar('PRACTICE_MANAGER_SYNC_DEVICE_ID', previousDeviceId);
      restoreEnvVar('PRACTICE_MANAGER_SYNC_AUTH_TOKEN', previousToken);
    }
  });

  it('ignores environment configuration when provider is unsupported', () => {
    process.env.PRACTICE_MANAGER_SYNC_PROVIDER = 'custom-backend';
    process.env.PRACTICE_MANAGER_SYNC_ENDPOINT_URL = 'https://env-sync.example.test';
    process.env.PRACTICE_MANAGER_SYNC_DEVICE_ID = 'env-device';
    process.env.PRACTICE_MANAGER_SYNC_AUTH_TOKEN = 'env-token';
    const store = new InMemoryStore();
    const service = new SyncService(store as never, createSyncClientStub() as never);
    const status = service.getStatus();
    expect(status.isConfigured).toBe(false);
    expect(status.provider).toBe('none');
    expect(status.configSource).toBe('none');
  });

  it('ignores environment configuration when required values are missing', () => {
    process.env.PRACTICE_MANAGER_SYNC_PROVIDER = 'http-backend';
    process.env.PRACTICE_MANAGER_SYNC_ENDPOINT_URL = 'https://env-sync.example.test';
    process.env.PRACTICE_MANAGER_SYNC_DEVICE_ID = 'env-device';
    const store = new InMemoryStore();
    const service = new SyncService(store as never, createSyncClientStub() as never);
    const status = service.getStatus();
    expect(status.isConfigured).toBe(false);
    expect(status.provider).toBe('none');
    expect(status.configSource).toBe('none');
  });

  it('treats whitespace-only environment values as missing', () => {
    process.env.PRACTICE_MANAGER_SYNC_PROVIDER = '   ';
    process.env.PRACTICE_MANAGER_SYNC_ENDPOINT_URL = '   ';
    process.env.PRACTICE_MANAGER_SYNC_DEVICE_ID = '   ';
    process.env.PRACTICE_MANAGER_SYNC_AUTH_TOKEN = '   ';
    const store = new InMemoryStore();
    const service = new SyncService(store as never, createSyncClientStub() as never);
    const status = service.getStatus();
    expect(status.isConfigured).toBe(false);
    expect(status.provider).toBe('none');
    expect(status.configSource).toBe('none');
  });

  it('push conflict resolved as accept_remote marks local change synced', async () => {
    const store = new InMemoryStore([createPendingChange('2026-03-19T09:00:00.000Z')]);
    const service = new SyncService(
      store as never,
      createSyncClientStub({
        pushChanges: jest.fn(async () => ({
          acceptedChangeIds: [],
          conflicts: [{ changeId: 1, serverUpdatedAt: '2026-03-19T09:30:00.000Z' }],
        })),
      }) as never
    );
    service.saveConfig(config);
    const result = await service.triggerSync();
    expect(result.success).toBe(true);
    expect(result.pushedChanges).toBe(1);
    expect(result.remainingPending).toBe(0);
    expect(result.unresolvedConflicts).toBe(0);
  });

  it('push conflict resolved as keep_local leaves change pending', async () => {
    const store = new InMemoryStore([createPendingChange('2026-03-19T10:00:00.000Z')]);
    const service = new SyncService(
      store as never,
      createSyncClientStub({
        pushChanges: jest.fn(async () => ({
          acceptedChangeIds: [],
          conflicts: [{ changeId: 1, serverUpdatedAt: '2026-03-19T09:30:00.000Z' }],
        })),
      }) as never
    );
    service.saveConfig(config);
    const result = await service.triggerSync();
    expect(result.success).toBe(true);
    expect(result.pushedChanges).toBe(0);
    expect(result.remainingPending).toBe(1);
    expect(result.unresolvedConflicts).toBe(1);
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
      createSyncClientStub({
        pullChanges: jest.fn(async () => ({ changes: remoteChanges })),
      }) as never,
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
      createSyncClientStub({
        pushChanges: jest.fn(async () => {
          throw new Error('push unavailable');
        }),
      }) as never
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
      createSyncClientStub({
        pushChanges: jest.fn(async () => ({
          acceptedChangeIds: [1],
          conflicts: [],
        })),
        pullChanges: jest.fn(async () => {
          throw new Error('pull unavailable');
        }),
      }) as never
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

  it('reports an error state when the last sync error is stored', () => {
    const store = new InMemoryStore();
    store.setMetaValue('sync:lastError', 'previous failure');
    const service = new SyncService(store as never, createSyncClientStub() as never);
    const status = service.getStatus();
    expect(status.state).toBe('error');
    expect(status.errorMessage).toBe('previous failure');
  });

  it('skips conflicts that do not match a pending local change', async () => {
    const store = new InMemoryStore([createPendingChange('2026-03-19T09:00:00.000Z')]);
    const service = new SyncService(
      store as never,
      createSyncClientStub({
        pushChanges: jest.fn(async () => ({
          acceptedChangeIds: [],
          conflicts: [{ changeId: 404, serverUpdatedAt: '2026-03-19T12:00:00.000Z' }],
        })),
      }) as never
    );
    service.saveConfig(config);
    const result = await service.triggerSync();
    expect(result.success).toBe(true);
    expect(result.pushedChanges).toBe(0);
    expect(result.remainingPending).toBe(1);
  });

  it('treats a push response without conflicts as an empty conflict list', async () => {
    const store = new InMemoryStore([createPendingChange('2026-03-19T09:00:00.000Z')]);
    const service = new SyncService(
      store as never,
      createSyncClientStub({
        pushChanges: jest.fn(async () => ({
          acceptedChangeIds: [1],
        })),
      }) as never
    );
    service.saveConfig(config);
    const result = await service.triggerSync();
    expect(result.success).toBe(true);
    expect(result.pushedChanges).toBe(1);
    expect(result.remainingPending).toBe(0);
  });

  it('returns a generic message when sync throws a non-error', async () => {
    const store = new InMemoryStore([createPendingChange()]);
    const service = new SyncService(
      store as never,
      createSyncClientStub({
        pushChanges: jest.fn(async (): Promise<never> => {
          throw 'upstream unavailable';
        }),
      }) as never
    );
    service.saveConfig(config);
    const result = await service.triggerSync();
    expect(result.success).toBe(false);
    expect(result.error).toBe('Unknown sync error');
    expect(store.failedCalls[0]?.errorMessage).toBe('Unknown sync error');
  });

  it('uses the default remote applier when pulled changes are non-empty', async () => {
    const store = new InMemoryStore();
    const service = new SyncService(
      store as never,
      createSyncClientStub({
        pullChanges: jest.fn(async () => ({
          changes: [
            {
              changeId: 'remote-default',
              entityType: 'patient',
              entityId: '1',
              operation: 'update',
              updatedAt: nowIso,
            },
          ],
        })),
      }) as never
    );
    service.saveConfig(config);
    const result = await service.triggerSync();
    expect(result.success).toBe(true);
    expect(result.pulledChanges).toBe(0);
  });

  it('records last success and clears error after a successful sync', async () => {
    const store = new InMemoryStore();
    const service = new SyncService(store as never, createSyncClientStub() as never);
    service.saveConfig(config);
    const result = await service.triggerSync();
    expect(result.success).toBe(true);
    expect(store.getMetaValue('sync:lastSuccessAt')).toBeTruthy();
    expect(store.getMetaValue('sync:lastError')).toBe('');
    expect(store.getMetaValue('sync:negotiatedProtocolVersion')).toBe('1');
  });

  it('records last failure when handshake is rejected', async () => {
    const store = new InMemoryStore();
    const service = new SyncService(
      store as never,
      createSyncClientStub({
        handshake: jest.fn(async () => ({
          protocolVersion: 1,
          serverTime: nowIso,
          accepted: false,
          rejectionReason: 'device not bound',
        })),
      }) as never
    );
    service.saveConfig(config);
    const result = await service.triggerSync();
    expect(result.success).toBe(false);
    expect(result.error).toContain('device not bound');
    expect(store.getMetaValue('sync:lastFailureAt')).toBeTruthy();
  });

  it('reports conflict state when unresolved conflicts are stored', () => {
    const store = new InMemoryStore();
    store.setMetaValue('sync:unresolvedConflictsCount', '2');
    const service = new SyncService(store as never, createSyncClientStub() as never);
    const status = service.getStatus();
    expect(status.state).toBe('conflict');
    expect(status.unresolvedConflicts).toBe(2);
  });
});
