import type { SyncConfig } from '../../../../shared/types';
import { HttpSyncClient } from '../http-sync-client';
import { LocalSyncReplayGuard } from '../replay-guard';

describe('HttpSyncClient', () => {
  const config: SyncConfig = {
    provider: 'http-backend',
    endpointUrl: 'http://insecure.example.test',
    deviceId: 'desktop-1',
    authToken: 'token',
  };

  it('throws when endpoint is not HTTPS', async () => {
    const fetchSpy = jest.spyOn(globalThis, 'fetch');
    const client = new HttpSyncClient();
    await expect(client.pullChanges(config, null)).rejects.toThrow('Sync endpoint must use HTTPS');
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it('rejects duplicate request id in replay window before sending', async () => {
    const secureConfig: SyncConfig = {
      ...config,
      endpointUrl: 'https://secure.example.test',
    };
    const fetchSpy = jest.spyOn(globalThis, 'fetch').mockResolvedValue({
      ok: true,
      json: async () => ({ changes: [] }),
    } as Response);
    const fixedRequestIdFactory = (): string => 'duplicate-request-id';
    const client = new HttpSyncClient(new LocalSyncReplayGuard(), fixedRequestIdFactory);
    await expect(client.pullChanges(secureConfig, null)).resolves.toEqual({ changes: [] });
    await expect(client.pullChanges(secureConfig, null)).rejects.toThrow(
      'Duplicate sync request id detected in replay window'
    );
    expect(fetchSpy).toHaveBeenCalledTimes(1);
    fetchSpy.mockRestore();
  });
});
