import type { SyncConfig, SyncStatus, TriggerSyncResult } from '../../shared/types';

export const getSyncStatus = async (): Promise<SyncStatus> => window.electronAPI.sync.getStatus();

export const saveSyncConfig = async (config: SyncConfig): Promise<SyncStatus> =>
  window.electronAPI.sync.saveConfig(config);

export const triggerSync = async (): Promise<TriggerSyncResult> =>
  window.electronAPI.sync.trigger();
