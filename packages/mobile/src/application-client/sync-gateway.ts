import type { SyncConfig, SyncHandshakeResponse, SyncStatus } from '@practice-manager/shared';

import { getMobileSyncService } from '@/composition/sync-root';

export const getMobileSyncStatus = async (): Promise<SyncStatus> => {
  const service = await getMobileSyncService();
  return service.getStatus();
};

export const saveMobileSyncConfig = async (config: SyncConfig): Promise<SyncStatus> => {
  const service = await getMobileSyncService();
  return service.saveConfig(config);
};

export const runMobileSyncHandshake = async (): Promise<SyncHandshakeResponse> => {
  const service = await getMobileSyncService();
  return service.runHandshake();
};

export const isMobileBackendSyncFeatureEnabled = (): boolean => {
  return (process.env.EXPO_PUBLIC_ENABLE_BACKEND_SYNC ?? '').trim() === '1';
};