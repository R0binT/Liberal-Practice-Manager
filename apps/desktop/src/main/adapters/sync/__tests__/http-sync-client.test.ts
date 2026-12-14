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

  const secureConfig: SyncConfig = {
    ...config,
    endpointUrl: 'https://secure.example.test/',
  };

  const jsonResponse = (body: unknown, ok = true, status = 200): Response =>
    ({
      ok,
      status,
      json: async () => body,
    }) as Response;

  it('performs handshake against /sync/handshake', async () => {
    const fetchSpy = jest.spyOn(globalThis, 'fetch').mockResolvedValue(
      jsonResponse({
        protocolVersion: 1,
        serverTime: '2026-03-19T10:00:00.000Z',
        accepted: true,
        capabilities: ['push', 'pull'],
      })
    );
    const client = new HttpSyncClient(new LocalSyncReplayGuard(), () => 'handshake-req');
    const response = await client.handshake(secureConfig, {
      deviceId: secureConfig.deviceId,
      clientKind: 'desktop',
      protocolVersion: 1,
    });
    expect(response.accepted).toBe(true);
    expect(String(fetchSpy.mock.calls[0]?.[0])).toContain('/sync/handshake');
    fetchSpy.mockRestore();
  });

  it('signs push and pull with the default request id factory', async () => {
    const fetchSpy = jest.spyOn(globalThis, 'fetch').mockImplementation(async input => {
      const url = String(input);
      if (url.endsWith('/sync/push')) {
        return jsonResponse({ acceptedChangeIds: [7], conflicts: [{ changeId: 7 }] });
      }
      return jsonResponse({ changes: [] });
    });
    const client = new HttpSyncClient();
    await expect(client.pushChanges(secureConfig, [])).resolves.toEqual({
      acceptedChangeIds: [7],
      conflicts: [{ changeId: 7 }],
    });
    await expect(client.pullChanges(secureConfig, null)).resolves.toEqual({ changes: [] });
    expect(fetchSpy).toHaveBeenCalledTimes(2);
    fetchSpy.mockRestore();
  });

  it('falls back when push payload fields are not arrays', async () => {
    const fetchSpy = jest
      .spyOn(globalThis, 'fetch')
      .mockResolvedValue(jsonResponse({ acceptedChangeIds: 'nope', conflicts: { bad: true } }));
    const client = new HttpSyncClient(new LocalSyncReplayGuard(), () => 'push-non-array');
    await expect(client.pushChanges(secureConfig, [])).resolves.toEqual({
      acceptedChangeIds: [],
      conflicts: [],
    });
    fetchSpy.mockRestore();
  });

  it('throws when push responds with a non-ok status', async () => {
    const fetchSpy = jest
      .spyOn(globalThis, 'fetch')
      .mockResolvedValue(jsonResponse({}, false, 503));
    const client = new HttpSyncClient(new LocalSyncReplayGuard(), () => 'push-status');
    await expect(client.pushChanges(secureConfig, [])).rejects.toThrow(
      'Sync push failed with status 503'
    );
    fetchSpy.mockRestore();
  });

  it('throws when pull responds with a non-ok status', async () => {
    const fetchSpy = jest
      .spyOn(globalThis, 'fetch')
      .mockResolvedValue(jsonResponse({}, false, 502));
    const client = new HttpSyncClient(new LocalSyncReplayGuard(), () => 'pull-status');
    await expect(client.pullChanges(secureConfig, null)).rejects.toThrow(
      'Sync pull failed with status 502'
    );
    fetchSpy.mockRestore();
  });

  it('falls back when pulled changes are not an array', async () => {
    const fetchSpy = jest
      .spyOn(globalThis, 'fetch')
      .mockResolvedValue(jsonResponse({ changes: { unexpected: true } }));
    const client = new HttpSyncClient(new LocalSyncReplayGuard(), () => 'pull-non-array');
    await expect(client.pullChanges(secureConfig, '2026-01-01T00:00:00.000Z')).resolves.toEqual({
      changes: [],
    });
    fetchSpy.mockRestore();
  });

  it('uses the header default request id when the client factory is missing', async () => {
    const fetchSpy = jest
      .spyOn(globalThis, 'fetch')
      .mockResolvedValue(jsonResponse({ changes: [] }));
    const client = new HttpSyncClient(new LocalSyncReplayGuard(), () => 'unused-factory');
    const mutableClient = client as unknown as {
      requestIdFactory: (() => string) | undefined;
    };
    mutableClient.requestIdFactory = undefined;
    await expect(client.pullChanges(secureConfig, null)).resolves.toEqual({ changes: [] });
    const headers = fetchSpy.mock.calls[0]?.[1]?.headers as Record<string, string>;
    expect(headers['X-Request-Id'].length).toBeGreaterThan(0);
    fetchSpy.mockRestore();
  });

  const hangUntilAbort = (_input: RequestInfo | URL, init?: RequestInit): Promise<Response> =>
    new Promise<Response>((_resolve, reject) => {
      init?.signal?.addEventListener('abort', () => {
        reject(new Error('aborted'));
      });
    });

  it('aborts a push that exceeds the timeout', async () => {
    jest.useFakeTimers({ now: Date.parse('2026-03-19T10:00:00.000Z') });
    const fetchSpy = jest.spyOn(globalThis, 'fetch').mockImplementation(hangUntilAbort);
    try {
      const client = new HttpSyncClient(new LocalSyncReplayGuard(), () => 'push-timeout');
      const pending = client.pushChanges(secureConfig, []);
      const assertion = expect(pending).rejects.toThrow('aborted');
      await jest.advanceTimersByTimeAsync(15_000);
      await assertion;
    } finally {
      fetchSpy.mockRestore();
      jest.useRealTimers();
    }
  });

  it('aborts a pull that exceeds the timeout', async () => {
    jest.useFakeTimers({ now: Date.parse('2026-03-19T10:00:00.000Z') });
    const fetchSpy = jest.spyOn(globalThis, 'fetch').mockImplementation(hangUntilAbort);
    try {
      const client = new HttpSyncClient(new LocalSyncReplayGuard(), () => 'pull-timeout');
      const pending = client.pullChanges(secureConfig, null);
      const assertion = expect(pending).rejects.toThrow('aborted');
      await jest.advanceTimersByTimeAsync(15_000);
      await assertion;
    } finally {
      fetchSpy.mockRestore();
      jest.useRealTimers();
    }
  });
});
