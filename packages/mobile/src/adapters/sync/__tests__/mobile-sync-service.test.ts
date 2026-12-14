import { MobileSyncService } from '../mobile-sync-service';

class InMemoryMetaStore {
  private readonly meta = new Map<string, string>();

  public getMetaValue(key: string): string | undefined {
    return this.meta.get(key);
  }

  public setMetaValue(key: string, value: string): void {
    this.meta.set(key, value);
  }
}

describe('MobileSyncService', () => {
  it('returns not configured status when meta is empty', () => {
    const store = new InMemoryMetaStore();
    const service = new MobileSyncService(store);
    const status = service.getStatus();
    expect(status.isConfigured).toBe(false);
    expect(status.provider).toBe('none');
  });

  it('accepts local stub handshake when backend sync flag is off', async () => {
    const previousFlag = process.env.EXPO_PUBLIC_ENABLE_BACKEND_SYNC;
    process.env.EXPO_PUBLIC_ENABLE_BACKEND_SYNC = '0';
    try {
      const store = new InMemoryMetaStore();
      const service = new MobileSyncService(store);
      service.saveConfig({
        provider: 'http-backend',
        endpointUrl: 'https://sync.example.test',
        deviceId: 'mobile-1',
        authToken: 'token',
      });
      const handshake = await service.runHandshake();
      expect(handshake.accepted).toBe(true);
      expect(store.getMetaValue('sync:negotiatedProtocolVersion')).toBe('1');
    } finally {
      if (previousFlag == null) {
        delete process.env.EXPO_PUBLIC_ENABLE_BACKEND_SYNC;
      } else {
        process.env.EXPO_PUBLIC_ENABLE_BACKEND_SYNC = previousFlag;
      }
    }
  });
});