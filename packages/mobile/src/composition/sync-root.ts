import { MobileSyncService } from '@/adapters/sync/mobile-sync-service';

import { getPersistenceForSync } from './sync-persistence';

let mobileSyncService: MobileSyncService | null = null;

export const getMobileSyncService = async (): Promise<MobileSyncService> => {
  if (mobileSyncService != null) {
    return mobileSyncService;
  }
  const persistence = await getPersistenceForSync();
  mobileSyncService = new MobileSyncService(persistence);
  return mobileSyncService;
};