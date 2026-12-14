import type { RemoteSyncChange } from '../../../../shared/types';
import { persistence } from '../../../persistence';
import { syncService } from '../index';

jest.mock('../../../persistence', () => ({
  persistence: {
    getMetaValue: jest.fn(),
    setMetaValue: jest.fn(),
    listPendingSyncChanges: jest.fn(),
    getPendingSyncChangesCount: jest.fn(),
    markSyncChangesSynced: jest.fn(),
    markSyncChangesFailed: jest.fn(),
    applyRemoteSyncChanges: jest.fn(),
  },
}));

const restoreEnvVar = (name: string, value: string | undefined): void => {
  if (value == null) {
    delete process.env[name];
    return;
  }
  process.env[name] = value;
};

describe('syncService barrel', () => {
  const remoteChange: RemoteSyncChange = {
    changeId: 'remote-1',
    entityType: 'patient',
    entityId: '1',
    operation: 'update',
    updatedAt: '2026-03-19T10:00:00.000Z',
  };

  it('applies pulled changes through the exported sync service', async () => {
    const previousProvider = process.env.PRACTICE_MANAGER_SYNC_PROVIDER;
    const previousEndpoint = process.env.PRACTICE_MANAGER_SYNC_ENDPOINT_URL;
    const previousDeviceId = process.env.PRACTICE_MANAGER_SYNC_DEVICE_ID;
    const previousToken = process.env.PRACTICE_MANAGER_SYNC_AUTH_TOKEN;
    process.env.PRACTICE_MANAGER_SYNC_PROVIDER = 'http-backend';
    process.env.PRACTICE_MANAGER_SYNC_ENDPOINT_URL = 'https://barrel-sync.example.test';
    process.env.PRACTICE_MANAGER_SYNC_DEVICE_ID = 'barrel-device';
    process.env.PRACTICE_MANAGER_SYNC_AUTH_TOKEN = 'barrel-token';
    const getMetaValue = persistence.getMetaValue as jest.MockedFunction<
      (key: string) => string | undefined
    >;
    const listPending = persistence.listPendingSyncChanges as jest.MockedFunction<
      (limit?: number) => []
    >;
    const pendingCount = persistence.getPendingSyncChangesCount as jest.MockedFunction<
      () => number
    >;
    const applyRemote = persistence.applyRemoteSyncChanges as jest.MockedFunction<
      (changes: RemoteSyncChange[]) => number
    >;
    getMetaValue.mockReturnValue(undefined);
    listPending.mockReturnValue([]);
    pendingCount.mockReturnValue(0);
    applyRemote.mockReturnValue(1);
    const fetchSpy = jest.spyOn(globalThis, 'fetch').mockImplementation(async input => {
      const url = String(input);
      if (url.includes('/sync/handshake')) {
        return {
          ok: true,
          status: 200,
          json: async () => ({
            protocolVersion: 1,
            serverTime: '2026-03-19T10:00:00.000Z',
            accepted: true,
          }),
        } as Response;
      }
      return {
        ok: true,
        status: 200,
        json: async () => ({ changes: [remoteChange] }),
      } as Response;
    });
    try {
      const result = await syncService.triggerSync();
      expect(result.success).toBe(true);
      expect(result.pulledChanges).toBe(1);
      expect(applyRemote).toHaveBeenCalledWith([remoteChange]);
    } finally {
      fetchSpy.mockRestore();
      restoreEnvVar('PRACTICE_MANAGER_SYNC_PROVIDER', previousProvider);
      restoreEnvVar('PRACTICE_MANAGER_SYNC_ENDPOINT_URL', previousEndpoint);
      restoreEnvVar('PRACTICE_MANAGER_SYNC_DEVICE_ID', previousDeviceId);
      restoreEnvVar('PRACTICE_MANAGER_SYNC_AUTH_TOKEN', previousToken);
    }
  });
});
