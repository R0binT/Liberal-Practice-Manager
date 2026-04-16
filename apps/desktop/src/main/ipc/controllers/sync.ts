import { ipcMain } from 'electron';

import type { SyncConfig } from '../../../shared/types';
import { ensureUnlocked } from '../../adapters/security';
import { syncService } from '../../adapters/sync';
import { IPC_CHANNELS } from '../../config/constants';
import { logger } from '../../utils/logger';

export function registerSyncHandlers(): void {
  ipcMain.handle(IPC_CHANNELS.SYNC_GET_STATUS, async () => {
    try {
      ensureUnlocked();
      return syncService.getStatus();
    } catch (error) {
      logger.error('Failed to get sync status', error);
      throw error;
    }
  });

  ipcMain.handle(IPC_CHANNELS.SYNC_SAVE_CONFIG, async (_event, config: SyncConfig) => {
    try {
      ensureUnlocked();
      return syncService.saveConfig(config);
    } catch (error) {
      logger.error('Failed to save sync config', error);
      throw error;
    }
  });

  ipcMain.handle(IPC_CHANNELS.SYNC_TRIGGER, async () => {
    try {
      ensureUnlocked();
      return syncService.triggerSync();
    } catch (error) {
      logger.error('Failed to trigger sync', error);
      throw error;
    }
  });
}
