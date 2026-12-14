jest.mock('../../guards/trustedRenderer', () => {
  const capture = jest.requireActual('./capture-handlers') as typeof import('./capture-handlers');
  return {
    handleFromTrustedRenderer: (channel: string, handler: IpcHandler): void => {
      capture.recordHandler(channel, handler);
    },
  };
});

jest.mock('../../../adapters/security', () => ({
  ensureUnlocked: jest.fn(),
  ensureEntitled: jest.fn(),
}));

jest.mock('../../../adapters/sync', () => ({
  syncService: {
    getStatus: jest.fn(),
    saveConfig: jest.fn(),
    triggerSync: jest.fn(),
  },
}));

jest.mock('../../../utils/logger', () => ({
  logger: { debug: jest.fn(), info: jest.fn(), warn: jest.fn(), error: jest.fn() },
}));

import { ensureUnlocked } from '../../../adapters/security';
import { syncService } from '../../../adapters/sync';
import { IPC_CHANNELS } from '../../../config/constants';
import { registerSyncHandlers } from '../sync';

import { invokeHandler, mockedFn, type IpcHandler } from './capture-handlers';

registerSyncHandlers();

const ensureUnlockedMock = mockedFn(ensureUnlocked);
const getStatus = mockedFn(syncService.getStatus);
const saveConfig = mockedFn(syncService.saveConfig);
const triggerSync = mockedFn(syncService.triggerSync);

const config = { serverUrl: 'https://sync.example', enabled: true };

describe('sync IPC handlers', () => {
  beforeEach(() => {
    ensureUnlockedMock.mockImplementation(() => undefined);
    getStatus.mockReturnValue({ enabled: false });
    saveConfig.mockReturnValue({ enabled: true });
    triggerSync.mockReturnValue({ started: true });
  });

  it('returns sync status', async () => {
    await expect(invokeHandler(IPC_CHANNELS.SYNC_GET_STATUS)).resolves.toEqual({ enabled: false });
  });

  it('rethrows when sync status fails', async () => {
    ensureUnlockedMock.mockImplementation(() => {
      throw new Error('locked');
    });
    await expect(invokeHandler(IPC_CHANNELS.SYNC_GET_STATUS)).rejects.toThrow('locked');
  });

  it('saves sync config', async () => {
    await expect(invokeHandler(IPC_CHANNELS.SYNC_SAVE_CONFIG, config)).resolves.toEqual({
      enabled: true,
    });
    expect(saveConfig).toHaveBeenCalledWith(config);
  });

  it('rethrows when saving sync config fails', async () => {
    saveConfig.mockImplementation(() => {
      throw new Error('save failed');
    });
    await expect(invokeHandler(IPC_CHANNELS.SYNC_SAVE_CONFIG, config)).rejects.toThrow(
      'save failed'
    );
  });

  it('triggers sync', async () => {
    await expect(invokeHandler(IPC_CHANNELS.SYNC_TRIGGER)).resolves.toEqual({ started: true });
  });

  it('rethrows when triggering sync fails', async () => {
    triggerSync.mockImplementation(() => {
      throw new Error('trigger failed');
    });
    await expect(invokeHandler(IPC_CHANNELS.SYNC_TRIGGER)).rejects.toThrow('trigger failed');
  });
});
